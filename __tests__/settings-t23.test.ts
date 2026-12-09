import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createAiLogRepo } from '../src/data/repositories/aiLog';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createJobsRepo } from '../src/data/repositories/jobs';
import { createSettingsRepo } from '../src/data/repositories/settings';
import { runOrganiseJobs } from '../src/jobs/organiseWorker';
import { createOrganiseChain } from '../src/ai/organise/chain';
import { createBasicEngine } from '../src/ai/organise/basicEngine';
import { deleteEverything, mayUseRemote, toActivityRows } from '../src/features/settings/policy';
import type { AIEngine, OrganiseResult } from '../src/ai/organise/types';

/**
 * T23's acceptance: **an excluded kind never reaches the proxy.**
 *
 * The only convincing form of that test is: run the worker with a cloud engine available, have a
 * setting exclude the kind the transcript contains, and assert that the cloud engine was never called
 * AND the ai_log is empty. "It wasn't used after being called" would not be a pass.
 */

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);
  let counter = 0;
  const d = { now: () => 1_700_000_000_000, newId: () => `id${++counter}` };

  const days = createDaysRepo(db, d);
  const entries = createEntriesRepo(db, d);
  const items = createItemsRepo(db, d);
  const jobs = createJobsRepo(db, d);
  const aiLog = createAiLogRepo(db, d);
  const settings = createSettingsRepo(db, d);

  const day = days.getOrCreate('2026-12-09');
  const entry = entries.create({ dayId: day.id, type: 'evening' });
  entries.setTranscript(entry.id, { text: 'Spent 40 cedis on lunch at noon.', source: 'speech' });

  return { db, day, entry, days, entries, items, jobs, aiLog, settings, d };
}

function spyCloud(): { engine: AIEngine; calls: () => number } {
  let count = 0;
  return {
    calls: () => count,
    engine: {
      id: 'cloud',
      async organise(): Promise<OrganiseResult> {
        count += 1;
        return {
          items: [
            {
              kind: 'expense', title: 'Lunch', start: 720, duration_min: null, amount: 40,
              currency: 'GHS', tags: [], confidence: 0.9, source_span: 'Spent 40 cedis on lunch at noon.',
            },
          ],
          mood_words: [], summary: '', engine: 'cloud',
        };
      },
    },
  };
}

async function run(ctx: ReturnType<typeof setup>, cloud: ReturnType<typeof spyCloud>, excluded: string[]) {
  ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise' });
  return runOrganiseJobs({
    jobs: ctx.jobs,
    entries: ctx.entries,
    items: ctx.items,
    aiLog: ctx.aiLog,
    chain: createOrganiseChain([cloud.engine]),
    basic: createBasicEngine(),
    isOnline: () => true,
    now: () => 1_700_000_000_000,
    cloudCapPerDay: 5,
    mayUseRemote: (kinds) => mayUseRemote({ level: 'assisted', privateEntry: false, excludedKinds: excluded as never, localKinds: kinds }).allow,
  });
}

describe('an excluded kind never reaches the proxy', () => {
  it('does not call the cloud, and writes nothing to ai_log', async () => {
    const ctx = setup();
    const cloud = spyCloud();

    // The transcript is an expense — the basic engine sees it locally, and the user has excluded
    // expenses from AI.
    await run(ctx, cloud, ['expense']);

    expect(cloud.calls()).toBe(0);
    expect(ctx.aiLog.countSince(0)).toBe(0);
    // It still got organised, locally. The rule restricts where, not whether.
    expect(ctx.items.listByEntry(ctx.entry.id).length).toBeGreaterThan(0);
  });

  it('does call the cloud when the kind is not excluded', async () => {
    const ctx = setup();
    const cloud = spyCloud();
    await run(ctx, cloud, ['dream']);

    expect(cloud.calls()).toBe(1);
    expect(ctx.aiLog.countSince(0)).toBe(1);
  });
});

describe('the decision itself', () => {
  it('reports the most specific reason it can', () => {
    expect(mayUseRemote({ level: 'basic', privateEntry: true, excludedKinds: [], localKinds: ['task'] }))
      .toEqual({ allow: false, reason: 'private' });
    expect(mayUseRemote({ level: 'basic', privateEntry: false, excludedKinds: [], localKinds: ['task'] }))
      .toEqual({ allow: false, reason: 'level-basic' });
    expect(mayUseRemote({ level: 'assisted', privateEntry: false, excludedKinds: ['idea'], localKinds: ['task', 'idea'] }))
      .toEqual({ allow: false, reason: 'excluded-kind', blockedBy: 'idea' });
    expect(mayUseRemote({ level: 'assisted', privateEntry: false, excludedKinds: [], localKinds: ['task'] }))
      .toEqual({ allow: true, reason: 'allowed' });
  });
});

describe('delete everything', () => {
  it('empties every table and asks for the files too', async () => {
    const ctx = setup();
    let filesWiped = false;

    const result = await deleteEverything({
      db: ctx.db,
      wipeFiles: () => {
        filesWiped = true;
      },
    });

    expect(result.wiped).toBe(true);
    expect(filesWiped).toBe(true);
    // Rows gone, settings included — a "delete everything" that keeps preferences is not everything.
    for (const table of ['days', 'entries', 'items', 'settings', 'ai_log']) {
      const count = (ctx.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
      expect(count).toBe(0);
    }
  });
});

describe('the activity log reads as rows, not transcripts', () => {
  it('maps a log entry to what the screen shows', () => {
    const rows = toActivityRows(
      [{ id: 'a1', entryId: 'e1', provider: 'cloud', sentAt: Date.UTC(2026, 11, 9, 14, 5), charsSent: 412 }],
      (key, params) => `${key}:${String(params?.count)}`,
    );

    expect(rows[0]!.providerLabel).toBe('cloud');
    expect(rows[0]!.sizeLabel).toBe('settings.activity.chars:412');
    expect(rows[0]!.sentLabel).toContain('2026-12-09');
    expect(rows[0]).not.toHaveProperty('entryId');
  });
});
