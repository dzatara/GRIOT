import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createSearchRepo } from '../src/data/repositories/search';

/**
 * Search has to work for the two languages the product ships in, which means accents must
 * be ignorable in both directions: typing "reunion" must find "réunion", and typing the
 * accented form must find the unaccented text.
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
  const search = createSearchRepo(db);
  return { db, days, entries, items, search };
}

describe('search index maintenance', () => {
  it('indexes an entry as soon as it is written', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'Call Kofi about the studio quote' });

    const hits = search.query('studio');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.kind).toBe('entry');
    expect(hits[0]?.dayId).toBe(day.id);
  });

  it('re-indexes when the transcript replaces the raw text', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning', rawText: 'garbled audio' });
    entries.setTranscript(entry.id, { text: 'Call Kofi about the studio quote', source: 'speech' });

    expect(search.query('garbled')).toHaveLength(0);
    expect(search.query('studio')).toHaveLength(1);
  });

  it('indexes items by title', () => {
    const { days, entries, items, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    items.insertMany(entry.id, day.id, [{ kind: 'activity', title: 'Gym in the evening' }]);

    const hits = search.query('gym');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.kind).toBe('item');
  });

  it('drops a document when its entry is hard deleted', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning', rawText: 'studio quote' });
    expect(search.query('studio')).toHaveLength(1);

    entries.hardDelete(entry.id);
    expect(search.query('studio')).toHaveLength(0);
  });

  it('hides soft-deleted entries but keeps them indexed', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning', rawText: 'studio quote' });
    entries.softDelete(entry.id);

    expect(search.query('studio')).toHaveLength(0);
    expect(search.query('studio', { includeDeleted: true })).toHaveLength(1);
  });
});

describe('search matching', () => {
  it('ignores accents in both directions', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'evening', rawText: 'Réunion à Genève avec Kofi' });

    expect(search.query('reunion').length).toBeGreaterThan(0);
    expect(search.query('geneve').length).toBeGreaterThan(0);
    expect(search.query('réunion').length).toBeGreaterThan(0);
    expect(search.query('Genève').length).toBeGreaterThan(0);
  });

  it('ignores case', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'Devis studio' });
    expect(search.query('DEVIS')).toHaveLength(1);
    expect(search.query('devis')).toHaveLength(1);
  });

  it('matches every word of a multi-word query', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'Call Kofi about the studio quote' });
    entries.create({ dayId: day.id, type: 'quick', rawText: 'Buy milk' });

    expect(search.query('kofi studio')).toHaveLength(1);
    expect(search.query('kofi milk')).toHaveLength(0);
  });

  it('survives quotes, parentheses and stray operators instead of throwing', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: "Kofi's studio (the good one) AND more" });

    for (const query of ['kofi\'s', '(the good one)', 'AND', '"unbalanced', 'NEAR(', '*', '-']) {
      expect(() => search.query(query)).not.toThrow();
    }
    expect(search.query("kofi's")).toHaveLength(1);
  });

  it('returns nothing for an empty or whitespace query', () => {
    const { search } = setup();
    expect(search.query('')).toEqual([]);
    expect(search.query('   ')).toEqual([]);
  });

  it('returns a snippet and a rank, best match first', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'The studio quote from Kofi' });
    entries.create({ dayId: day.id, type: 'quick', rawText: 'Studio. Studio. Studio all day.' });

    const hits = search.query('studio');
    expect(hits.length).toBeGreaterThan(1);
    expect(typeof hits[0]?.snippet).toBe('string');
    expect(hits[0]?.snippet.length).toBeGreaterThan(0);
    expect(hits[0]?.rank).toBeLessThanOrEqual(hits[1]!.rank);
  });

  it('limits results', () => {
    const { days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    for (let i = 0; i < 5; i += 1) {
      entries.create({ dayId: day.id, type: 'quick', rawText: `studio note ${i}` });
    }
    expect(search.query('studio', { limit: 2 })).toHaveLength(2);
  });
});

describe('search index repair', () => {
  it('rebuilds the index from the source tables', () => {
    const { db, days, entries, search } = setup();
    const day = days.getOrCreate('2026-12-08');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'studio quote' });

    db.exec("INSERT INTO search_fts(search_fts) VALUES('delete-all')");
    expect(search.query('studio')).toHaveLength(0);

    search.rebuild();
    expect(search.query('studio')).toHaveLength(1);
  });

  it('backfills rows that existed before the index migration', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON');
    applyMigrations(db, { target: 2 });

    const deps = { now: () => 5, newId: () => 'pre1' };
    const days = createDaysRepo(db, deps);
    const entries = createEntriesRepo(db, deps);
    const day = days.getOrCreate('2026-11-01');
    entries.create({ dayId: day.id, type: 'morning', rawText: 'ancient studio note' });

    applyMigrations(db);
    const search = createSearchRepo(db);
    expect(search.query('ancient')).toHaveLength(1);
  });
});
