import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createSearchRepo } from '../src/data/repositories/search';

/**
 * T21's acceptance: **pagination over 10,000 entries stays smooth.**
 *
 * "Smooth" has to mean a number, so these tests seed 10,000 real rows into a real SQLite database and
 * assert on both the measured time and the query plan. A timing test that only checks the clock can
 * pass by accident on a fast machine; checking the plan for a full scan cannot.
 */

const COUNT = 10_000;

function seed(count = COUNT) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  let counter = 0;
  const deps = { now: () => 1_700_000_000_000 + counter, newId: () => `id${++counter}` };
  const days = createDaysRepo(db, deps);
  const entries = createEntriesRepo(db, deps);

  // One transaction, or 10,000 inserts take minutes instead of a second.
  db.exec('BEGIN');
  for (let index = 0; index < count; index += 1) {
    const dayNumber = (index % 28) + 1;
    const month = Math.floor(index / 28) % 12;
    const year = 2020 + Math.floor(index / 336);
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
    const day = days.getOrCreate(date);
    const entry = createEntry(day.id, index);
    void entry;
  }
  db.exec('COMMIT');

  return { db, days, entries };

  function createEntry(dayId: string, index: number) {
    db.prepare(
      `INSERT INTO entries (id, day_id, type, status, transcript, created_at, updated_at)
       VALUES (?, ?, 'morning', 'organised', ?, ?, ?)`,
    ).run(`e${index}`, dayId, `entry number ${index} about the contract`, 1_000_000 + index, 1_000_000 + index);
  }
}

function time<T>(fn: () => T): { ms: number; value: T } {
  const start = process.hrtime.bigint();
  const value = fn();
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  return { ms, value };
}

describe('ten thousand entries', () => {
  const ctx = seed();
  const { entries, db } = ctx;

  it('serves the first page from the index, not by sorting the table', () => {
    const plan = (
      db
        .prepare(
          `EXPLAIN QUERY PLAN
           SELECT * FROM entries WHERE deleted_at IS NULL
           ORDER BY created_at DESC, id DESC LIMIT 21`,
        )
        .all() as { detail: string }[]
    ).map((row) => row.detail);

    const joined = plan.join(' | ');
    expect(joined).toContain('idx_entries_page');
    // A scan-and-sort would mean every page costs the whole table; that is the failure this index exists
    // to prevent, so the absence is asserted explicitly.
    expect(joined).not.toMatch(/SCAN entries(?! USING INDEX)/);
    expect(joined).not.toContain('TEMP B-TREE');
  });

  it('pages through the whole archive without duplicates and without slowing down', () => {
    const first = time(() => entries.pageNewest({ limit: 20 }));
    expect(first.value.rows).toHaveLength(20);
    expect(first.value.hasMore).toBe(true);

    const seen = new Set<string>();
    let cursor: { createdAt: number; id: string } | undefined;
    let pages = 0;
    const timings: number[] = [];
    let previous = first.value.rows;

    for (let guard = 0; guard < 600; guard += 1) {
      for (const row of previous) {
        expect(seen.has(row.id)).toBe(false); // no row appears twice
        seen.add(row.id);
      }
      pages += 1;

      const last = previous[previous.length - 1];
      if (!last) break;
      cursor = { createdAt: last.createdAt, id: last.id };

      const page = time(() => entries.pageNewest({ limit: 100, before: cursor }));
      timings.push(page.ms);
      previous = page.value.rows;
      if (!page.value.hasMore) {
        for (const row of previous) seen.add(row.id);
        pages += 1;
        break;
      }
    }

    expect(seen.size).toBe(COUNT);
    expect(pages).toBeGreaterThan(100); // 20 + 100 pages: it really paged

    // The last page must be as cheap as the first: that is what keyset pagination buys.
    const lastPage = timings[timings.length - 1] ?? 0;
    expect(lastPage).toBeLessThan(25);
    console.warn(
      `[T21] first page ${first.ms.toFixed(1)}ms · last page ${lastPage.toFixed(1)}ms · ${pages} pages · ${seen.size} rows`,
    );
  });

  it('keeps every page under a frame budget', () => {
    const page = time(() => entries.pageNewest({ limit: 20 }));
    // 16ms is one frame at 60fps; the query alone must leave room for rendering on top of it.
    expect(page.ms).toBeLessThan(16);
  });
});

describe('searching ten thousand entries', () => {
  it('answers a full-text query from the index, quickly', () => {
    const db = new DatabaseSync(':memory:');
    applyMigrations(db);
    const search = createSearchRepo(db);

    // Entries, not search_docs: the triggers own the index, so seeding through the table they watch is
    // also the only way to test that the index is actually wired up. The search query joins `entries`
    // (deleted rows are excluded), so a document with no entry is correctly unfindable.
    db.exec("INSERT INTO days (id, date, created_at) VALUES ('d1', '2026-12-09', 1)");
    db.prepare(`INSERT INTO entries (id, day_id, type, status, transcript, created_at, updated_at)
                VALUES ('e0', 'd1', 'morning', 'organised', 'seed', 0, 0)`).run();

    db.exec('BEGIN');
    for (let index = 0; index < COUNT; index += 1) {
      db.prepare(
        `INSERT INTO entries (id, day_id, type, status, transcript, created_at, updated_at)
         VALUES (?, 'd1', 'morning', 'organised', ?, ?, ?)`,
      ).run(
        `s${index}`,
        index % 500 === 0 ? 'the studio quote meeting' : `ordinary note ${index}`,
        1_000_000 + index,
        1_000_000 + index,
      );
    }
    db.exec('COMMIT');

    expect(search.size()).toBeGreaterThanOrEqual(COUNT);

    const found = time(() => search.query('studio quote', { limit: 20 }));
    expect(found.value.length).toBe(20);
    expect(found.ms).toBeLessThan(50);
    console.warn(`[T21] search over ${COUNT} docs ${found.ms.toFixed(1)}ms`);
  });
});
