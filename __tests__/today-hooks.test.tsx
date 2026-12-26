import { DatabaseSync } from 'node:sqlite';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { useToday, type TodayDeps } from '../src/features/today/useToday';
import { planLogLinks, type LinkableItem } from '../src/features/today/link';

/**
 * T20's acceptance: **plan vs log links by `planned_item_id`.**
 *
 * The linking rule is tested as a pure function first (a wrong link silently rewrites history, so the
 * refusals matter more than the matches), then through the hook against a real database, which is where
 * the id actually gets written.
 */

const item = (over: Partial<LinkableItem> & { id: string }): LinkableItem => ({
  kind: 'activity',
  title: 'Gym',
  startMin: 1080,
  plannedItemId: null,
  ...over,
});

describe('the link rule: what it refuses matters more than what it accepts', () => {
  it('links a logged session to the planned one at the same time with a shared word', () => {
    const links = planLogLinks(
      [item({ id: 'p1', title: 'Gym at the studio' })],
      [item({ id: 'l1', title: 'Went to the gym' })],
    );

    expect(links).toEqual([{ logId: 'l1', plannedId: 'p1', reason: 'time-and-title' }]);
  });

  it('refuses a match when the times disagree, because the plan said something else', () => {
    const links = planLogLinks(
      [item({ id: 'p1', startMin: 1080 })],
      [item({ id: 'l1', startMin: 540 })],
    );
    expect(links).toEqual([]);
  });

  it('refuses a different kind even when the words and time match', () => {
    const links = planLogLinks(
      [item({ id: 'p1', kind: 'task', title: 'Gym membership renewal' })],
      [item({ id: 'l1', kind: 'expense', title: 'Gym membership renewal' })],
    );
    expect(links).toEqual([]);
  });

  it('never links two log rows to the same plan item', () => {
    const links = planLogLinks(
      [item({ id: 'p1' })],
      [item({ id: 'l1', startMin: 1080 }), item({ id: 'l2', startMin: 1085 })],
    );

    expect(links).toHaveLength(1);
    expect(links[0]!.logId).toBe('l1'); // earliest wins, deterministically
  });

  it('leaves an already-linked row alone', () => {
    const links = planLogLinks(
      [item({ id: 'p1' })],
      [item({ id: 'l1', plannedItemId: 'other' })],
    );
    expect(links).toEqual([]);
  });

  it('links on the title alone when only one side has a time', () => {
    const links = planLogLinks(
      [item({ id: 'p1', kind: 'task', startMin: null, title: 'Call Kofi about the studio quote' })],
      [item({ id: 'l1', kind: 'task', title: 'Called Kofi about the quote', startMin: 600 })],
    );

    expect(links).toEqual([{ logId: 'l1', plannedId: 'p1', reason: 'title-only' }]);
  });

  it('tolerates a few minutes of drift, and the accent difference between languages', () => {
    const links = planLogLinks(
      [item({ id: 'p1', startMin: 1080, title: 'Réunion client' })],
      [item({ id: 'l1', startMin: 1093, title: 'reunion with the client' })],
    );
    expect(links).toHaveLength(1);
  });
});

const CONTRACT_KEYS = [
  'activities',
  'activitiesLabel',
  'carried',
  'carriedLabel',
  'anytime',
  'dateLabel',
  'emptyAction',
  'emptyBody',
  'emptyTitle',
  'greeting',
  'isRefreshing',
  'log',
  'nextCheckIn',
  'plan',
  'recordLabel',
].sort();

function harness() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  applyMigrations(raw);

  let counter = 0;
  const deps = { now: () => 1_000 + counter, newId: () => `id${++counter}` };
  const days = createDaysRepo(raw, deps);
  const entries = createEntriesRepo(raw, deps);
  const items = createItemsRepo(raw, deps);

  const day = days.getOrCreate('2026-12-09');
  const morning = entries.create({ dayId: day.id, type: 'morning' });
  const evening = entries.create({ dayId: day.id, type: 'evening' });

  const hookDeps: TodayDeps = {
    days,
    entries,
    items,
    t: (key) => key,
    now: () => new Date('2026-12-09T09:00:00Z').getTime(),
    todayISO: () => '2026-12-09',
    locale: 'en',
    onStartCheckIn: () => undefined,
    onOpenEntry: () => undefined,
  };

  return { raw, day, morning, evening, entries, items, hookDeps };
}

describe('the hook links the evening to the morning and shows both', () => {
  it('writes planned_item_id on the log row', async () => {
    const ctx = harness();

    const planned = ctx.items.insertMany(ctx.morning.id, ctx.day.id, [
      { kind: 'activity', title: 'Gym', startMin: 1080, confidence: 0.9 },
      { kind: 'task', title: 'Email the accountant', startMin: 630, confidence: 0.9 },
    ]);
    const logged = ctx.items.insertMany(ctx.evening.id, ctx.day.id, [
      { kind: 'activity', title: 'Went to the gym', startMin: 1080, confidence: 0.8 },
    ]);

    const { result } = await renderHook(() => useToday(ctx.hookDeps));
    await waitFor(() => expect(ctx.items.byId(logged[0]!.id)!.plannedItemId).toBe(planned[0]!.id));

    // The plan row is untouched: it stays the plan.
    expect(ctx.items.byId(planned[0]!.id)!.plannedItemId).toBeNull();
    expect(ctx.items.byId(planned[1]!.id)!.plannedItemId).toBeNull();
    expect(result.current.vm.plan).toHaveLength(2);
    expect(result.current.vm.log).toHaveLength(1);
  });

  it('returns only the contract’s keys, and puts only tasks in "Today\u2019s tasks"', async () => {
    const ctx = harness();
    ctx.items.insertMany(ctx.morning.id, ctx.day.id, [
      { kind: 'task', title: 'Call Kofi', startMin: 540, confidence: 0.9 },
      { kind: 'task', title: 'Sweep the studio', startMin: null, confidence: 0.9 },
      { kind: 'note', title: 'Idea: voice onboarding', startMin: null, confidence: 0.9 },
    ]);

    const { result } = await renderHook(() => useToday(ctx.hookDeps));

    expect(Object.keys(result.current.vm).sort()).toEqual(CONTRACT_KEYS);
    expect(result.current.vm.plan).toHaveLength(1);
    // The section is called "Today's tasks", so an untimed note must not land there: it would be a heading
    // that misdescribes its own contents. Notes stay in the entry they came from.
    expect(result.current.vm.anytime).toHaveLength(1);
    expect(result.current.vm.anytime[0]!.title).toBe('Sweep the studio');
    expect(result.current.vm.anytime.map((row) => row.kind)).toEqual(['task']);
    expect(result.current.vm.plan[0]!.startLabel).toBe('09:00');
    expect(result.current.vm.plan[0]!.kindLabel).toBe('kind.task');
    expect(result.current.vm.dateLabel).toBe('today.dateLabel');

    // Rows do not travel: the plan item is a view-model, not an ItemRecord.
    expect(result.current.vm.plan[0]).not.toHaveProperty('plannedItemId');
    expect(result.current.vm.plan[0]).not.toHaveProperty('entryId');
  });

  it('marks completion from the status, not from the link', async () => {
    const ctx = harness();
    const planned = ctx.items.insertMany(ctx.morning.id, ctx.day.id, [
      { kind: 'task', title: 'Call Kofi', startMin: 540, confidence: 0.9 },
    ]);

    const { result } = await renderHook(() => useToday(ctx.hookDeps));
    expect(result.current.vm.plan[0]!.complete).toBe(false);

    await act(async () => {
      result.current.commands.setItemStatus(planned[0]!.id, 'done');
    });

    await waitFor(() => expect(result.current.vm.plan[0]!.complete).toBe(true));
    expect(result.current.vm.plan[0]!.statusLabel).toBe('status.done');
  });
});
