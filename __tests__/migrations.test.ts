import { DatabaseSync } from 'node:sqlite';

import { applyMigrations, currentVersion, LATEST_VERSION } from '../src/data/migrate';
import { MIGRATIONS } from '../src/data/sql/migrations';

/**
 * Migration behaviour, proved against a real SQLite (node:sqlite), not a mock.
 * The device runs the same SQL through expo-sqlite; only the driver differs.
 */
function openDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

function tableNames(db: DatabaseSync): string[] {
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as Array<{ name: string }>;
  return rows.map((r) => r.name);
}

describe('migrations', () => {
  it('numbers migrations once each, in ascending order starting at 1', () => {
    const versions = MIGRATIONS.map((m) => m.version);
    expect([...versions].sort((a, b) => a - b)).toEqual(versions);
    expect(new Set(versions).size).toBe(versions.length);
    expect(versions[0]).toBe(1);
    expect(LATEST_VERSION).toBe(versions[versions.length - 1]);
  });

  it('brings an empty database to the latest version', () => {
    const db = openDb();
    applyMigrations(db);
    expect(currentVersion(db)).toBe(LATEST_VERSION);

    const tables = tableNames(db);
    for (const required of ['days', 'entries', 'items', 'tags', 'entry_tags', 'settings']) {
      expect(tables).toContain(required);
    }
  });

  it('is idempotent: a second run changes nothing', () => {
    const db = openDb();
    applyMigrations(db);
    const before = tableNames(db);
    applyMigrations(db);
    expect(currentVersion(db)).toBe(LATEST_VERSION);
    expect(tableNames(db)).toEqual(before);
  });

  it('upgrades from a prior version without losing data', () => {
    const db = openDb();
    // Stop at version 1, write data the later migration must not disturb.
    applyMigrations(db, { target: 1 });
    expect(currentVersion(db)).toBe(1);
    expect(tableNames(db)).not.toContain('entry_media');

    const now = Date.UTC(2026, 11, 8, 8, 2);
    db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)').run('d1', '2026-12-08', now);
    db.prepare(
      `INSERT INTO entries (id, day_id, type, status, created_at, updated_at)
       VALUES (?, ?, 'morning', 'organised', ?, ?)`,
    ).run('e1', 'd1', now, now);

    applyMigrations(db);

    expect(currentVersion(db)).toBe(LATEST_VERSION);
    expect(tableNames(db)).toContain('entry_media');
    const survived = db.prepare('SELECT id FROM entries').all() as Array<{ id: string }>;
    expect(survived).toEqual([{ id: 'e1' }]);
  });

  it('refuses to run against a database newer than the code', () => {
    const db = openDb();
    db.exec(`PRAGMA user_version = ${LATEST_VERSION + 5}`);
    expect(() => applyMigrations(db)).toThrow(/newer/i);
  });

  it('enforces foreign keys so a stray item cannot exist', () => {
    const db = openDb();
    applyMigrations(db);
    const now = Date.UTC(2026, 11, 8);
    expect(() =>
      db
        .prepare(
          `INSERT INTO items (id, entry_id, day_id, kind, title, created_at)
           VALUES ('i1', 'missing', 'missing', 'task', 'orphan', ?)`,
        )
        .run(now),
    ).toThrow(/FOREIGN KEY/i);
  });

  it('cascades deletes from a day down to items and media', () => {
    const db = openDb();
    applyMigrations(db);
    const now = Date.UTC(2026, 11, 8);
    db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)').run('d1', '2026-12-08', now);
    db.prepare(
      `INSERT INTO entries (id, day_id, type, status, created_at, updated_at)
       VALUES ('e1', 'd1', 'morning', 'organised', ?, ?)`,
    ).run(now, now);
    db.prepare(
      `INSERT INTO items (id, entry_id, day_id, kind, title, created_at)
       VALUES ('i1', 'e1', 'd1', 'task', 'Call Kofi', ?)`,
    ).run(now);
    db.prepare(
      `INSERT INTO entry_media (id, entry_id, kind, rel_path, thumb_rel_path, width, height, bytes, captured_at)
       VALUES ('m1', 'e1', 'image', 'a.jpg', 'a-thumb.jpg', 100, 100, 1000, ?)`,
    ).run(now);

    db.prepare('DELETE FROM days WHERE id = ?').run('d1');

    expect(db.prepare('SELECT COUNT(*) AS n FROM entries').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM items').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM entry_media').get()).toEqual({ n: 0 });
  });

  it('constrains closed vocabularies at the schema level', () => {
    const db = openDb();
    applyMigrations(db);
    const now = Date.UTC(2026, 11, 8);
    db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)').run('d1', '2026-12-08', now);
    expect(() =>
      db
        .prepare(
          `INSERT INTO entries (id, day_id, type, status, created_at, updated_at)
           VALUES ('e1', 'd1', 'not-a-type', 'organised', ?, ?)`,
        )
        .run(now, now),
    ).toThrow(/CHECK/i);
  });

  it('stores settings as key/value with an update timestamp', () => {
    const db = openDb();
    applyMigrations(db);
    db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)').run(
      'ai.level',
      'assisted',
      1,
    );
    db.prepare('UPDATE settings SET value = ?, updated_at = ? WHERE key = ?').run('basic', 2, 'ai.level');
    expect(db.prepare('SELECT value FROM settings WHERE key = ?').get('ai.level')).toEqual({
      value: 'basic',
    });
  });

  it('stores media paths relative, never absolute', () => {
    const db = openDb();
    applyMigrations(db);
    const now = Date.UTC(2026, 11, 8);
    db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)').run('d1', '2026-12-08', now);
    db.prepare(
      `INSERT INTO entries (id, day_id, type, status, created_at, updated_at)
       VALUES ('e1', 'd1', 'morning', 'organised', ?, ?)`,
    ).run(now, now);
    expect(() =>
      db
        .prepare(
          `INSERT INTO entry_media (id, entry_id, kind, rel_path, thumb_rel_path, width, height, bytes, captured_at)
           VALUES ('m1', 'e1', 'image', '/absolute/a.jpg', 'b.jpg', 1, 1, 1, ?)`,
        )
        .run(now),
    ).toThrow(/CHECK/i);
  });
});
