import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createAiLogRepo } from '../src/data/repositories/aiLog';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createJobsRepo } from '../src/data/repositories/jobs';
import { BACKOFF_MS, runOrganiseJobs } from '../src/jobs/organiseWorker';
import { createOrganiseChain } from '../src/ai/organise/chain';
import { createBasicEngine } from '../src/ai/organise/basicEngine';
import type { AIEngine, OrganiseResult } from '../src/ai/organise/types';

/**
 * T18's acceptance is one sentence: **offline entry organises after reconnect.**
 *
 * Everything here runs against a real SQLite database and a controllable clock, because the parts
 * that break in production are the SQL and the timing: a partial unique index, a backoff that has to
 * wait, an attempt that must not be consumed while the radio is off.
 */

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  let counter = 0;
  const deps = { now: () => 1_000 + counter, newId: () => `id${++counter}` };

  const days = createDaysRepo(db, deps);
  const entries = createEntriesRepo(db, deps);
  const items = createItemsRepo(db, deps);
  const jobs = createJobsRepo(db, deps);
  const aiLog = createAiLogRepo(db, deps);

  const day = days.getOrCreate('2026-12-09');
  const entry = entries.create({ dayId: day.id, type: 'morning' });
  entries.setTranscript(entry.id, {
    text: 'Call Kofi at 9 about the studio quote.',
    source: 'speech',
  });

  return { db, days, entries, items, jobs, aiLog, day, entry, deps };
}

/** An engine that answers instantly — or degrades, when the test says so. */
function engine(id: 'cloud' | 'own' | 'basic', behaviour: { degrade?: boolean; title?: string } = {}): AIEngine {
  return {
    id,
    async organise(): Promise<OrganiseResult> {
      if (behaviour.degrade) {
        return {
          items: [{ kind: 'note', title: 'kept', start: null, duration_min: null, amount: null, currency: null, tags: [], confidence: 1, source_span: 'x' }],
          mood_words: [],
          summary: '',
          engine: id,
          degraded: true,
        };
      }
      return {
        items: [
          {
            kind: 'task',
            title: behaviour.title ?? 'Call Kofi about the studio quote',
            start: 540,
            duration_min: null,
            amount: null,
            currency: null,
            tags: [],
            confidence: 0.9,
            source_span: 'Call Kofi at 9 about the studio quote.',
          },
        ],
        mood_words: [],
        summary: '',
        engine: id,
      };
    },
  };
}

const buildWorker = (ctx: ReturnType<typeof setup>, overrides: {
  online?: () => boolean;
  now?: () => number;
  chain?: AIEngine[];
  basic?: AIEngine;
  cloudCapPerDay?: number;
} = {}) =>
  runOrganiseJobs({
    jobs: ctx.jobs,
    entries: ctx.entries,
    items: ctx.items,
    aiLog: ctx.aiLog,
    chain: createOrganiseChain(overrides.chain ?? [engine('cloud')]),
    basic: overrides.basic ?? createBasicEngine(),
    isOnline: overrides.online ?? (() => true),
    now: overrides.now ?? (() => 1_000_000),
    cloudCapPerDay: overrides.cloudCapPerDay,
  });

describe('the acceptance case: an offline entry organises after reconnect', () => {
  it('does not touch the job while offline, then completes it on reconnect', async () => {
    const ctx = setup();
    const job = ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 1_000 });

    let online = false;
    const offlineRun = await buildWorker(ctx, { online: () => online });
    expect(offlineRun.offline).toBe(true);

    // Untouched: still queued, still zero attempts. A retry burned on a dead radio is a lost entry.
    expect(ctx.jobs.byEntry(ctx.entry.id)[0]!.status).toBe('queued');
    expect(ctx.jobs.byEntry(ctx.entry.id)[0]!.attempts).toBe(0);
    expect(ctx.items.listByEntry(ctx.entry.id)).toHaveLength(0);

    online = true;
    const onlineRun = await buildWorker(ctx, { online: () => online });

    expect(onlineRun.organised).toBe(1);
    const items = ctx.items.listByEntry(ctx.entry.id);
    expect(items).toHaveLength(1);
    expect(items[0]!.title).toContain('Kofi');
    expect(items[0]!.startMin).toBe(540);
    expect(ctx.entries.byId(ctx.entry.id)!.status).toBe('organised');
    expect(ctx.jobs.byEntry(ctx.entry.id)[0]!.status).toBe('done');
    expect(job.attempts).toBe(0);
  });
});

describe('retry with the backoff the spec names', () => {
  it('waits 1 minute, then 5, then gives up and keeps the transcript as a note', async () => {
    const ctx = setup();
    ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 0 });
    const degrading = [engine('cloud', { degrade: true })];

    let now = 1_000_000;
    // The daily cap is raised out of the way: this test is about backoff, and a spent allowance
    // would (correctly) hand the third attempt to the rules engine instead.
    const run = () => buildWorker(ctx, { chain: degrading, now: () => now, cloudCapPerDay: 10 });

    await run();
    let job = ctx.jobs.byEntry(ctx.entry.id)[0]!;
    expect(job.attempts).toBe(1);
    expect(job.nextAttemptAt).toBe(now + BACKOFF_MS[0]);
    expect(ctx.items.listByEntry(ctx.entry.id)).toHaveLength(0);

    // Before the delay has passed, the job is not due — a retry loop must not hammer the provider.
    now += BACKOFF_MS[0] - 1;
    expect(ctx.jobs.due(now)).toHaveLength(0);

    now += 1;
    await run();
    job = ctx.jobs.byEntry(ctx.entry.id)[0]!;
    expect(job.attempts).toBe(2);
    expect(job.nextAttemptAt).toBe(now + BACKOFF_MS[1]);

    now += BACKOFF_MS[1];
    await run();
    job = ctx.jobs.byEntry(ctx.entry.id)[0]!;
    expect(job.attempts).toBe(3);
    expect(job.status).toBe('failed');

    // The words are still there, as one note, and the entry is not left empty.
    const items = ctx.items.listByEntry(ctx.entry.id);
    expect(items).toHaveLength(1);
    expect(items[0]!.kind).toBe('note');
    expect(items[0]!.title).toBe(ctx.entries.byId(ctx.entry.id)!.transcript);
    expect(ctx.entries.byId(ctx.entry.id)!.status).toBe('organised');
  });
});

describe('the queue refuses to duplicate work', () => {
  it('returns the open job instead of creating a second one', () => {
    const ctx = setup();
    const first = ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 10 });
    const second = ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 20 });

    expect(second.id).toBe(first.id);
    expect(ctx.jobs.byEntry(ctx.entry.id)).toHaveLength(1);
  });

  it('allows a new job once the previous one is finished', () => {
    const ctx = setup();
    const first = ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 10 });
    ctx.jobs.complete(first.id, 11);
    const second = ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 20 });

    expect(second.id).not.toBe(first.id);
    expect(ctx.jobs.byEntry(ctx.entry.id)).toHaveLength(2);
  });
});

describe('ai_log records the call, never the content', () => {
  it('writes provider, time and size for a cloud call', async () => {
    const ctx = setup();
    ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 0 });
    await buildWorker(ctx, { chain: [engine('cloud')], now: () => 5_000 });

    const rows = ctx.aiLog.list();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.provider).toBe('cloud');
    expect(rows[0]!.charsSent).toBe('Call Kofi at 9 about the studio quote.'.length);
    expect(rows[0]!.sentAt).toBe(5_000);
  });

  it('has no column that could hold a transcript', () => {
    const ctx = setup();
    const columns = (ctx.db.prepare('PRAGMA table_info(ai_log)').all() as { name: string }[]).map(
      (column) => column.name,
    );

    expect(columns).toEqual(['id', 'entry_id', 'provider', 'sent_at', 'chars_sent']);
    // If this list ever grows a text column, the privacy promise has quietly changed.
    expect(columns.some((name) => /text|content|transcript|body/i.test(name))).toBe(false);
  });
});

describe('the daily cloud cap is respected before the request', () => {
  it('uses the rules engine once the allowance is spent', async () => {
    const ctx = setup();
    const today = 1_700_000_000_000; // arbitrary fixed instant
    ctx.aiLog.record({ provider: 'cloud', charsSent: 10, at: today });
    ctx.aiLog.record({ provider: 'cloud', charsSent: 10, at: today });

    ctx.jobs.enqueue({ entryId: ctx.entry.id, kind: 'organise', at: 0 });
    await buildWorker(ctx, { chain: [engine('cloud')], now: () => today, cloudCapPerDay: 2 });

    // Two calls already made today: the third must not leave the device.
    expect(ctx.aiLog.list()).toHaveLength(2);
    expect(ctx.items.listByEntry(ctx.entry.id)).toHaveLength(1);
    expect(ctx.jobs.byEntry(ctx.entry.id)[0]!.status).toBe('done');
  });
});

describe('jobs with nothing to organise do not retry three times', () => {
  it('closes the job immediately when the entry has no transcript', async () => {
    const ctx = setup();
    const typedless = ctx.entries.create({ dayId: ctx.day.id, type: 'quick' });
    ctx.jobs.enqueue({ entryId: typedless.id, kind: 'organise', at: 0 });

    const report = await buildWorker(ctx);
    expect(report.abandoned).toBe(1);
    expect(ctx.jobs.byEntry(typedless.id)[0]!.status).toBe('failed');
    expect(ctx.jobs.byEntry(typedless.id)[0]!.attempts).toBe(0);
  });
});
