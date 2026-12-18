import { DatabaseSync } from 'node:sqlite';

import { renderHook } from '@testing-library/react-native';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { applyMigrations } from '../src/data/migrate';
import { useToday } from '../src/features/today/useToday';

/**
 * T32: a task that outlives its day, and a task whose own properties can be changed.
 *
 * The design decision worth testing is that a carried task is not copied. The row stays on the day it was
 * written and Today asks for what is still open - a copy would fork the task's history on every day it
 * carried, and completing it on Wednesday would leave Tuesday's copy unfinished forever.
 */
const noop = () => {};
function item0(row: { title: string }) {
  return row.title;
}
let db: DatabaseSync | null = null;

function graph(todayISO = '2026-12-09'): AssembledDeps {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);
  return assemble({
    db,
    t: (key) => key,
    locale: 'en',
    now: () => 1_700_000_000_000,
    todayISO: () => todayISO,
    recorder: {
      start: async () => undefined,
      stop: async () => ({ version: 1, sessionId: 's1', createdAt: 0, closed: true, segments: [] }),
      pause: noop,
      resume: noop,
      level: () => 0,
      tick: async () => undefined,
    },
    transcriber: { transcribe: async () => ({ text: '', engine: 'device:mlkit' }) },
    isOnline: () => true,
    level: 'assisted',
    excludedKinds: [],
    onOpenDay: noop,
    onOpenMedia: noop,
    onExport: noop,
    onStartRecording: noop,
  });
}

function taskOn(deps: AssembledDeps, dateISO: string, title: string, status: 'planned' | 'done' = 'planned') {
  const day = deps.today.days.getOrCreate(dateISO);
  const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
  const [item] = deps.today.items.insertMany(entry.id, day.id, [{ kind: 'task', title, status }]);
  return item!;
}

describe('the migration', () => {
  it('gives every existing item a normal importance', () => {
    const deps = graph();
    const item = taskOn(deps, '2026-12-09', 'Call the bank');
    expect(item.importance).toBe(1);
  });

  it('clamps importance at the storage boundary', () => {
    const deps = graph();
    const item = taskOn(deps, '2026-12-09', 'Call the bank');
    // The schema has no CHECK on this column (SQLite refuses one on ADD COLUMN), so the repository is the
    // gate. A bad value from anywhere must land at 0 or 2, never at 7 or -1. Cast on purpose.
    expect(deps.today.items.setProperties(item.id, { importance: 9 as never }).importance).toBe(2);
    expect(deps.today.items.setProperties(item.id, { importance: -4 as never }).importance).toBe(0);
  });
});

describe('carrying over', () => {
  it('shows an open task from an earlier day, and says which day', async () => {
    const deps = graph('2026-12-09');
    taskOn(deps, '2026-12-08', 'Send the studio quote');

    const { result } = await renderHook(() => useToday(deps.today));

    expect(result.current.vm.carried).toHaveLength(1);
    expect(result.current.vm.carried[0]!.title).toBe('Send the studio quote');
    // The label is the day it came from, in the active language.
    expect(result.current.vm.carried[0]!.carriedFrom).toContain('8');
    // And it is not duplicated into today's own lists.
    expect(result.current.vm.plan.map((row) => item0(row))).not.toContain('Send the studio quote');
  });

  it('leaves a finished task on its own day', async () => {
    const deps = graph('2026-12-09');
    taskOn(deps, '2026-12-08', 'Already done', 'done');

    const { result } = await renderHook(() => useToday(deps.today));

    expect(result.current.vm.carried).toHaveLength(0);
  });

  it('stops carrying once the task is completed on a later day', async () => {
    const deps = graph('2026-12-09');
    const item = taskOn(deps, '2026-12-08', 'Send the studio quote');

    const { result } = await renderHook(() => useToday(deps.today));
    expect(result.current.vm.carried).toHaveLength(1);

    // Completing it changes one row, on its own day. There is no copy to leave behind.
    deps.today.items.setStatus(item.id, 'done');
    result.current.commands.refresh();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(deps.today.items.listOpenBefore('2026-12-09')).toHaveLength(0);
  });
});

describe('the properties', () => {
  it('stores importance, duration and tags', () => {
    const deps = graph();
    const item = taskOn(deps, '2026-12-09', 'Call Kofi');

    deps.today.items.setProperties(item.id, { importance: 2, durationMin: 30, tags: ['studio', ' money '] });

    const stored = deps.today.items.byId(item.id)!;
    expect(stored.importance).toBe(2);
    expect(stored.durationMin).toBe(30);
    // Trimmed, and the organiser's own extras survive alongside them.
    expect(JSON.parse(stored.data!).tags).toEqual(['studio', 'money']);
  });

  it('moves a task to another day without touching its entry', () => {
    const deps = graph();
    const item = taskOn(deps, '2026-12-09', 'Call Kofi');
    const tomorrow = deps.today.days.getOrCreate('2026-12-10');

    deps.today.items.setProperties(item.id, { dayId: tomorrow.id });

    const stored = deps.today.items.byId(item.id)!;
    expect(stored.dayId).toBe(tomorrow.id);
    // The entry it came from is unchanged: the words are still the words.
    expect(deps.today.entries.byId(stored.entryId)).not.toBeNull();
  });
});
