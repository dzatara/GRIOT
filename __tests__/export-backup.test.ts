import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { dumpAll, restoreAll, checksumOf } from '../src/data/repositories/backup';
import { buildJson, buildMarkdown, buildPrintHtml } from '../src/features/export/formats';
import { decodeBackup, encodeBackup } from '../src/features/export/backupFile';

/**
 * T22's acceptance: **Markdown, PDF and JSON export; restore reproduces data.**
 *
 * "Reproduces data" is the claim worth testing, and the only honest test is a round trip through a real
 * database: fill one, dump it, restore into an empty one, and compare every row — including the
 * `planned_item_id` link, which is the field most likely to be quietly dropped.
 */

function filled() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  let counter = 0;
  const deps = { now: () => 1_700_000_000_000 + counter++, newId: () => `id${counter}` };
  const days = createDaysRepo(db, deps);
  const entries = createEntriesRepo(db, deps);
  const items = createItemsRepo(db, deps);

  const today = days.getOrCreate('2026-12-09');
  const yesterday = days.getOrCreate('2026-12-08');

  const morning = entries.create({ dayId: today.id, type: 'morning' });
  entries.setTranscript(morning.id, { text: 'Call Kofi at 9 about the studio quote.', source: 'speech' });

  const planned = items.insertMany(morning.id, today.id, [
    { kind: 'task', title: 'Call Kofi about the studio quote', startMin: 540, confidence: 0.92 },
    { kind: 'note', title: 'Idea: voice-first onboarding', confidence: 0.55 },
  ]);

  const evening = entries.create({ dayId: today.id, type: 'evening' });
  entries.setTranscript(evening.id, { text: 'Called Kofi, then dinner.', source: 'speech' });
  const logged = items.insertMany(evening.id, today.id, [
    { kind: 'task', title: 'Called Kofi about the quote', startMin: 545, confidence: 0.8 },
  ]);

  // The link that makes plan-vs-log real; a restore that drops it has lost the point of the schema.
  items.linkToPlanned(logged[0]!.id, planned[0]!.id);

  const older = entries.create({ dayId: yesterday.id, type: 'quick' });
  entries.setTranscript(older.id, { text: 'Quiet day.', source: 'typed' });

  return { db, days, entries, items };
}

describe('restore reproduces the database', () => {
  it('round-trips every row, including the plan/log link', () => {
    const source = filled();
    const payload = dumpAll(source.db, 1_760_000_000_000);

    const target = new DatabaseSync(':memory:');
    target.exec('PRAGMA foreign_keys = ON');
    applyMigrations(target);

    restoreAll(target, payload);

    for (const table of ['days', 'entries', 'items', 'entry_tags', 'settings'] as const) {
      const before = source.db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
      const after = target.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
      expect(after).toEqual(before);
    }

    // Stated explicitly, because it is the field whose loss would be invisible in a count.
    const links = target.prepare('SELECT planned_item_id FROM items WHERE planned_item_id IS NOT NULL').all();
    expect(links).toHaveLength(1);
  });

  it('replaces rather than merges, so a restore is a restore', () => {
    const source = filled();
    const payload = dumpAll(source.db, 1_760_000_000_000);

    const target = new DatabaseSync(':memory:');
    applyMigrations(target);

    // Target already has a day of its own; after restore it must be gone, not blended in.
    target.prepare("INSERT INTO days (id, date, created_at) VALUES ('x', '2020-01-01', 1)").run();
    restoreAll(target, payload);

    const dates = (target.prepare('SELECT date FROM days').all() as { date: string }[]).map((row) => row.date);
    expect(dates).not.toContain('2020-01-01');
    expect(dates).toHaveLength(2);
  });

  it('leaves the database untouched when the file is from a future format', () => {
    const source = filled();
    const payload = { ...dumpAll(source.db, 1), format: 2 as unknown as 1 };

    const target = new DatabaseSync(':memory:');
    applyMigrations(target);
    target.prepare("INSERT INTO days (id, date, created_at) VALUES ('keep', '2026-01-01', 1)").run();

    expect(() => restoreAll(target, payload)).toThrow(/Unsupported backup format/);
    expect((target.prepare('SELECT count(*) AS n FROM days').get() as { n: number }).n).toBe(1);
  });
});

describe('the backup file describes itself and refuses corruption', () => {
  it('round-trips through encode and decode', () => {
    const { db } = filled();
    const payload = dumpAll(db, 1_760_000_000_000);
    const decoded = decodeBackup(encodeBackup(payload));

    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.payload.counts.items).toBe(3);
    expect(decoded.payload.tables.items).toEqual(payload.tables.items);
  });

  it('detects a truncated file', () => {
    const { db } = filled();
    const text = encodeBackup(dumpAll(db, 1));

    const cut = text.slice(0, Math.floor(text.length / 2));
    const decoded = decodeBackup(cut);
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.problem).toBe('not-json');
  });

  it('detects a payload edited after the checksum was written', () => {
    const { db } = filled();
    const file = JSON.parse(encodeBackup(dumpAll(db, 1)));
    file.tables.items[0].title = 'edited by hand';

    const decoded = decodeBackup(JSON.stringify(file));
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.problem).toBe('checksum-mismatch');
  });

  it('refuses a JSON file that is not ours', () => {
    const decoded = decodeBackup(JSON.stringify({ hello: 'world' }));
    expect(decoded.ok).toBe(false);
    if (decoded.ok) return;
    expect(decoded.problem).toBe('not-a-griot-backup');
  });

  it('states what its checksum does and does not prove', () => {
    // Same input, same value; different input, different value. Truncation and corruption are caught;
    // tampering is not, and the code says so instead of implying a signature.
    expect(checksumOf('abc')).toBe(checksumOf('abc'));
    expect(checksumOf('abc')).not.toBe(checksumOf('abd'));
    expect(checksumOf('abc')).toContain(':3');
  });
});

describe('Markdown, JSON and print-ready HTML', () => {
  it('writes days, entries and items a person can read', () => {
    const { db } = filled();
    const markdown = buildMarkdown(dumpAll(db, 1));

    expect(markdown).toContain('## 2026-12-09');
    expect(markdown).toContain('Call Kofi at 9 about the studio quote.');
    expect(markdown).toContain('09:00 **Call Kofi about the studio quote** — _task, planned_');
    expect(markdown).toContain('09:05 **Called Kofi about the quote**');
    // Newest day first, and a count so truncation is obvious.
    expect(markdown.indexOf('## 2026-12-09')).toBeLessThan(markdown.indexOf('## 2026-12-08'));
    expect(markdown).toContain('Entries: 3 · Items: 3');
  });

  it('produces JSON that parses back to the same counts', () => {
    const { db } = filled();
    const parsed = JSON.parse(buildJson(dumpAll(db, 1)));
    expect(parsed.counts.entries).toBe(3);
    expect(parsed.tables.items).toHaveLength(3);
  });

  it('escapes the transcript in the print document', () => {
    const { db } = filled();
    const payload = dumpAll(db, 1);
    payload.tables.entries[0]!.transcript = 'Kofi said <script>alert("x")</script> & left';

    const html = buildPrintHtml(payload);
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp; left');
    // The PDF is the platform's renderer, so the document has to be a complete one.
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<h2>2026-12-09</h2>');
  });
});
