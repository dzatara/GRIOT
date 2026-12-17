import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { assemble, type AssemblyOptions } from '../src/app/assemble';
import { createAiLogRepo } from '../src/data/repositories/aiLog';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import type { RecorderManifest } from '../src/audio/types';

/**
 * The assembly exercised the way the app uses it: a real database, the real queue, the real exclusion
 * guard, and only the two ports a test must fake (microphone and recogniser).
 *
 * This is the test that catches "everything passes but nothing is connected" — the characteristic
 * failure of a project built task by task with each layer proven in isolation.
 */

const MANIFEST: RecorderManifest = {
  version: 1,
  sessionId: 's1',
  createdAt: 0,
  closed: true,
  segments: [{ index: 0, file: 's1/seg-1.m4a', startedAt: 0, durationMs: 9_000, bytes: 72_000 }],
};

const NOW = 1_700_000_000_000;
const TEXT = 'Spent 40 cedis on lunch at noon.';

function setup(overrides: Partial<AssemblyOptions> = {}, state = { calls: 0 }) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  const options: AssemblyOptions = {
    db,
    t: (key) => key,
    locale: 'en',
    now: () => NOW,
    todayISO: () => '2026-12-09',
    recorder: {
      start: async () => undefined,
      stop: async () => MANIFEST,
      pause: () => undefined,
      resume: () => undefined,
      level: () => 0.4,
    tick: async () => undefined,
    },
    transcriber: { transcribe: async () => ({ text: TEXT, engine: 'device:mlkit' }) },
    isOnline: () => true,
    level: 'assisted',
    excludedKinds: [],
    onOpenDay: () => undefined,
    onOpenMedia: () => undefined,
    onExport: () => undefined,
    onStartRecording: () => undefined,
    ...overrides,
  };

  const assembled = assemble(options);

  let n = 0;
  const d = { now: () => NOW, newId: () => `r${(n += 1)}` };
  const days = createDaysRepo(db, d);
  const entries = createEntriesRepo(db, d);
  const items = createItemsRepo(db, d);
  const aiLog = createAiLogRepo(db, d);

  /** Mirrors what the check-in hook does: entry with its audio, transcript, then a queued organise. */
  async function recordAndOrganise() {
    const day = days.getOrCreate('2026-12-09');
    const entry = entries.create({ dayId: day.id, type: 'morning', audioPath: MANIFEST.segments[0]!.file });
    entries.setTranscript(entry.id, { text: TEXT, source: 'speech' });
    assembled.checkIn('morning').jobs.enqueue({ entryId: entry.id, kind: 'organise' });
    await assembled.runQueue();
    return entry;
  }

  return { db, assembled, days, entries, items, aiLog, recordAndOrganise, state };
}

const endpoint = (state: { calls: number }) => ({
  provider: 'own' as const,
  endpoint: {
    baseUrl: 'https://api.example.test/v1',
    apiKey: 'sk-test',
    transcribeModel: 'whisper-1',
    organiseModel: 'chat-model',
  },
  fetchImpl: (async () => {
    state.calls += 1;
    // A failing answer is enough here: the question is whether a request left the device.
    return { ok: false, status: 500, text: async () => 'nope', json: async () => ({}) } as unknown as Response;
  }) as never,
});

describe('the assembled app runs a check-in end to end', () => {
  it('organises locally when no remote engine is configured', async () => {
    const ctx = setup();
    const entry = await ctx.recordAndOrganise();

    const organised = ctx.items.listByEntry(entry.id);
    expect(organised.length).toBeGreaterThan(0);
    expect(organised[0]!.kind).toBe('expense');
    expect(ctx.entries.byId(entry.id)!.status).toBe('organised');
    // Nothing left the device, so nothing is logged.
    expect(ctx.aiLog.list()).toHaveLength(0);
  });

  it('keeps an excluded kind off the network even with an endpoint configured', async () => {
    const state = { calls: 0 };
    const ctx = setup({ excludedKinds: ['expense'], organiser: endpoint(state) }, state);

    const entry = await ctx.recordAndOrganise();

    expect(state.calls).toBe(0);
    expect(ctx.aiLog.list()).toHaveLength(0);
    // Still organised, locally: the rule restricts where, not whether.
    expect(ctx.items.listByEntry(entry.id).length).toBeGreaterThan(0);
  });

  it('calls the endpoint and logs the call when nothing is excluded', async () => {
    const state = { calls: 0 };
    const ctx = setup({ organiser: endpoint(state) }, state);

    await ctx.recordAndOrganise();

    expect(state.calls).toBe(1);
    expect(ctx.aiLog.list()).toHaveLength(1);
    expect(ctx.aiLog.list()[0]!.provider).toBe('own');
    expect(ctx.assembled.activity()).toHaveLength(1);
  });
});
