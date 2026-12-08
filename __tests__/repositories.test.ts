import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createSettingsRepo } from '../src/data/repositories/settings';
import { createTagsRepo } from '../src/data/repositories/tags';
import { createDaysRepo } from '../src/data/repositories/days';
import { defaultDeps } from '../src/data/repositories/deps';

/**
 * Repositories against a real SQLite. No mocks: the point of the layer is the SQL.
 * The device runs identical statements through expo-sqlite.
 */
function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);
  let counter = 0;
  const deps = {
    now: () => 1_000 + counter,
    newId: () => `id${++counter}`,
  };
  return {
    db,
    days: createDaysRepo(db, deps),
    entries: createEntriesRepo(db, deps),
    items: createItemsRepo(db, deps),
    tags: createTagsRepo(db, deps),
    settings: createSettingsRepo(db, deps),
  };
}

describe('days repository', () => {
  it('creates a day and returns it on a repeat call', () => {
    const { days } = setup();
    const first = days.getOrCreate('2026-12-08');
    const second = days.getOrCreate('2026-12-08');
    expect(second.id).toBe(first.id);
    expect(days.count()).toBe(1);
    expect(first.date).toBe('2026-12-08');
  });

  it('finds by id and by date, and returns null when absent', () => {
    const { days } = setup();
    const day = days.getOrCreate('2026-12-07');
    expect(days.byId(day.id)?.date).toBe('2026-12-07');
    expect(days.byDate('2026-12-07')?.id).toBe(day.id);
    expect(days.byDate('2020-01-01')).toBeNull();
    expect(days.byId('nope')).toBeNull();
  });

  it('lists recent days newest first', () => {
    const { days } = setup();
    days.getOrCreate('2026-12-01');
    days.getOrCreate('2026-12-08');
    days.getOrCreate('2026-12-05');
    expect(days.recent(2).map((d) => d.date)).toEqual(['2026-12-08', '2026-12-05']);
  });
});

describe('entries repository', () => {
  it('starts a new entry as recorded and finds it again', () => {
    const { days, entries } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning', rawText: 'Call Kofi' });
    expect(entry.status).toBe('recorded');
    expect(entries.byId(entry.id)?.rawText).toBe('Call Kofi');
  });

  it('moves through statuses and stamps updated_at', () => {
    const { days, entries } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    const later = entries.setStatus(entry.id, 'organised');
    expect(later.status).toBe('organised');
    expect(later.updatedAt).toBeGreaterThan(entry.updatedAt);
  });

  it('records a transcript with its source', () => {
    const { days, entries } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'quick' });
    const updated = entries.setTranscript(entry.id, { text: 'Bonjour', source: 'speech' });
    expect(entries.byId(updated.id)?.transcript).toBe('Bonjour');
    expect(entries.byId(updated.id)?.transcriptSource).toBe('speech');
  });

  it('hides soft-deleted entries from the day list and restores them', () => {
    const { days, entries } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'evening' });
    entries.softDelete(entry.id);
    expect(entries.listByDay(day.id)).toHaveLength(0);
    expect(entries.listByDay(day.id, { includeDeleted: true })).toHaveLength(1);
    entries.restore(entry.id);
    expect(entries.listByDay(day.id)).toHaveLength(1);
  });

  it('hard deletes an entry and its items', () => {
    const { days, entries, items } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    items.insertMany(entry.id, day.id, [{ kind: 'task', title: 'Call Kofi' }]);
    entries.hardDelete(entry.id);
    expect(entries.byId(entry.id)).toBeNull();
    expect(items.listByEntry(entry.id)).toHaveLength(0);
  });

  it('rejects an unknown entry type at the write, not later', () => {
    const { days, entries } = setup();
    const day = days.getOrCreate('2026-12-08');
    expect(() =>
      entries.create({ dayId: day.id, type: 'noon' as never }),
    ).toThrow(/CHECK/i);
  });
});

describe('items repository', () => {
  it('inserts several items for one entry and reads them back in order', () => {
    const { days, entries, items } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    const created = items.insertMany(entry.id, day.id, [
      { kind: 'task', title: 'Call Kofi', startMin: 540, durationMin: 30 },
      { kind: 'activity', title: 'Gym', startMin: 1080, confidence: 0.4 },
    ]);
    expect(created).toHaveLength(2);
    const listed = items.listByEntry(entry.id);
    expect(listed.map((i) => i.title)).toEqual(['Call Kofi', 'Gym']);
    expect(listed[1]?.confidence).toBeCloseTo(0.4);
  });

  it('marks status and links a logged item back to the plan it fulfils', () => {
    const { days, entries, items } = setup();
    const day = days.getOrCreate('2026-12-08');
    const plan = entries.create({ dayId: day.id, type: 'morning' });
    const log = entries.create({ dayId: day.id, type: 'evening' });
    const [planned] = items.insertMany(plan.id, day.id, [{ kind: 'task', title: 'Call Kofi' }]);
    const [logged] = items.insertMany(log.id, day.id, [{ kind: 'activity', title: 'Called Kofi' }]);

    items.setStatus(planned!.id, 'done');
    const linked = items.linkToPlanned(logged!.id, planned!.id);
    expect(linked.plannedItemId).toBe(planned!.id);
    expect(items.byId(planned!.id)?.status).toBe('done');
  });

  it('lists a day across entries', () => {
    const { days, entries, items } = setup();
    const day = days.getOrCreate('2026-12-08');
    const a = entries.create({ dayId: day.id, type: 'morning' });
    const b = entries.create({ dayId: day.id, type: 'quick' });
    items.insertMany(a.id, day.id, [{ kind: 'task', title: 'One' }]);
    items.insertMany(b.id, day.id, [{ kind: 'idea', title: 'Two' }]);
    expect(items.listByDay(day.id)).toHaveLength(2);
  });

  it('refuses confidence outside 0..1', () => {
    const { days, entries, items } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    expect(() =>
      items.insertMany(entry.id, day.id, [{ kind: 'task', title: 'Bad', confidence: 1.4 }]),
    ).toThrow(/CHECK/i);
  });
});

describe('tags repository', () => {
  it('creates a tag once regardless of case', () => {
    const { tags } = setup();
    const first = tags.ensure('Studio');
    const second = tags.ensure('studio');
    expect(second.id).toBe(first.id);
    expect(tags.all()).toHaveLength(1);
  });

  it('attaches tags to an entry idempotently and lists them', () => {
    const { days, entries, tags } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    const studio = tags.ensure('studio');
    tags.attach(entry.id, studio.id);
    tags.attach(entry.id, studio.id);
    expect(tags.listForEntry(entry.id).map((t) => t.name)).toEqual(['studio']);
  });

  it('groups tags for many entries at once', () => {
    const { days, entries, tags } = setup();
    const day = days.getOrCreate('2026-12-08');
    const a = entries.create({ dayId: day.id, type: 'morning' });
    const b = entries.create({ dayId: day.id, type: 'evening' });
    const t1 = tags.ensure('work');
    const t2 = tags.ensure('faith');
    tags.attach(a.id, t1.id);
    tags.attach(a.id, t2.id);
    tags.attach(b.id, t1.id);
    const grouped = tags.listForEntries([a.id, b.id]);
    expect(grouped.get(a.id)?.map((t) => t.name).sort()).toEqual(['faith', 'work']);
    expect(grouped.get(b.id)?.map((t) => t.name)).toEqual(['work']);
  });
});

describe('settings repository', () => {
  it('round-trips a value and overwrites it', () => {
    const { settings } = setup();
    expect(settings.get('ai.level')).toBeNull();
    settings.set('ai.level', 'assisted');
    expect(settings.get('ai.level')).toBe('assisted');
    settings.set('ai.level', 'basic');
    expect(settings.get('ai.level')).toBe('basic');
  });

  it('lists everything and removes a key', () => {
    const { settings } = setup();
    settings.set('a', '1');
    settings.set('b', '2');
    expect(settings.all()).toEqual({ a: '1', b: '2' });
    settings.remove('a');
    expect(settings.all()).toEqual({ b: '2' });
  });

  it('reads typed helpers without throwing on absence', () => {
    const { settings } = setup();
    expect(settings.getBoolean('notify', true)).toBe(true);
    settings.set('notify', 'false');
    expect(settings.getBoolean('notify', true)).toBe(false);
    expect(settings.getNumber('quiet.from', 22)).toBe(22);
  });
});

describe('edge cases the screens will hit', () => {
  it('returns null for an item that does not exist', () => {
    const { items } = setup();
    expect(items.byId('nope')).toBeNull();
  });

  it('throws a named error when updating an entry that is gone', () => {
    const { entries } = setup();
    expect(() => entries.setStatus('nope', 'organised')).toThrow(/Entry not found/);
  });

  it('detaches a tag without touching the others', () => {
    const { days, entries, tags } = setup();
    const day = days.getOrCreate('2026-12-08');
    const entry = entries.create({ dayId: day.id, type: 'morning' });
    const work = tags.ensure('work');
    const faith = tags.ensure('faith');
    tags.attach(entry.id, work.id);
    tags.attach(entry.id, faith.id);
    tags.detach(entry.id, work.id);
    expect(tags.listForEntry(entry.id).map((t) => t.name)).toEqual(['faith']);
  });

  it('returns an empty map when asked for tags of no entries', () => {
    const { tags } = setup();
    expect(tags.listForEntries([]).size).toBe(0);
  });

  it('refuses an empty tag name', () => {
    const { tags } = setup();
    expect(() => tags.ensure('   ')).toThrow(/must not be empty/);
  });

  it('falls back when a numeric setting is not a number', () => {
    const { settings } = setup();
    settings.set('quiet.from', 'late');
    expect(settings.getNumber('quiet.from', 22)).toBe(22);
  });

  it('generates an id even where crypto.randomUUID is missing', () => {
    const original = globalThis.crypto;
    // Simulate a runtime without randomUUID (older Hermes builds).
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
    try {
      const id = defaultDeps.newId();
      expect(typeof id).toBe('string');
      expect(id.length).toBeGreaterThan(8);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });
});
