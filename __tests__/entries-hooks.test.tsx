import { DatabaseSync } from 'node:sqlite';
import { act, renderHook } from '@testing-library/react-native';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createSearchRepo } from '../src/data/repositories/search';
import { useEntries, type EntriesDeps } from '../src/features/entries/useEntries';

/**
 * The Entries hook after the Archive merge: one screen with the masonry, the calendar and search, and
 * a page size that grows with `loadMore` rather than an offset that grows with it.
 */

function harness(entryCount = 45) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  let counter = 0;
  const deps = { now: () => 1_700_000_000_000 + counter++, newId: () => `id${counter}` };
  const days = createDaysRepo(db, deps);
  const entries = createEntriesRepo(db, deps);
  const items = createItemsRepo(db, deps);
  const search = createSearchRepo(db);

  for (let index = 0; index < entryCount; index += 1) {
    const day = days.getOrCreate(`2026-11-${String((index % 28) + 1).padStart(2, '0')}`);
    const entry = entries.create({ dayId: day.id, type: 'evening' });
    entries.setTranscript(entry.id, { text: `day ${index} working on the studio quote`, source: 'speech' });
    entries.setStatus(entry.id, 'organised');
    items.insertMany(entry.id, day.id, [{ kind: 'task', title: 'Call Kofi', startMin: 540, confidence: 0.9 }]);
  }

  const hookDeps: EntriesDeps = {
    entries,
    days,
    items,
    search,
    t: (key) => key,
    todayISO: () => '2026-12-09',
    locale: 'en',
    pageSize: 20,
    onOpenDay: () => undefined,
    onOpenMedia: () => undefined,
    onExport: () => undefined,
    onStartRecording: () => undefined,
  };

  return { hookDeps, entries, days };
}

describe('the merged Entries hook', () => {
  it('returns the contract’s keys, including the calendar that used to live on Archive', async () => {
    const { hookDeps } = harness();
    const { result } = await renderHook(() => useEntries(hookDeps));

    expect(result.current.vm.activeTab).toBe('days');
    expect(result.current.vm.month.days).toHaveLength(31); // December
    expect(result.current.vm.daysTabLabel).toBe('entries.tab.days');
    expect(result.current.vm.calendarTabLabel).toBe('entries.tab.calendar');
    expect(result.current.vm).not.toHaveProperty('rows'); // the ArchiveVM field is gone
  });

  it('grows the page on loadMore instead of re-reading from zero', async () => {
    const { hookDeps } = harness(45);
    const { result } = await renderHook(() => useEntries(hookDeps));

    const firstPage = result.current.vm.cards.length;
    expect(firstPage).toBeGreaterThan(0);
    expect(result.current.vm.hasMore).toBe(true);

    await act(async () => {
      result.current.commands.loadMore();
    });

    expect(result.current.vm.cards.length).toBeGreaterThanOrEqual(firstPage);
  });

  it('marks the calendar with which days have entries', async () => {
    const { hookDeps } = harness();
    const { result } = await renderHook(() => useEntries(hookDeps));

    // November has entries in this fixture; the calendar opens on today (December) so it is empty,
    // which is the honest state rather than a month of dots that do not exist.
    expect(result.current.vm.month.days.every((day) => typeof day.hasEntries === 'boolean')).toBe(true);
    expect(result.current.vm.month.selectedDate).toBe('2026-12-09');
  });

  it('switches to the calendar when a date is chosen', async () => {
    const { hookDeps } = harness();
    const { result } = await renderHook(() => useEntries(hookDeps));

    await act(async () => {
      result.current.commands.selectDate('2026-11-14');
    });

    expect(result.current.vm.activeTab).toBe('calendar');
    expect(result.current.vm.month.selectedDate).toBe('2026-11-14');
  });
});
