import type { SqliteLike } from '../migrate';

/**
 * Backup, dump and restore.
 *
 * A backup that cannot be restored is a file, not a backup. So this lives in the data layer, where the
 * same statements can write and read, and the round trip is tested against a real database: dump →
 * empty database → restore → compare every row.
 *
 * What is deliberately **not** dumped: `search_docs` (derived from entries and items, and the triggers
 * rebuild it) and `jobs` (transient work). Restoring either would resurrect stale state that the app
 * would then have to reconcile.
 */

export interface BackupTable {
  days: Array<Record<string, unknown>>;
  entries: Array<Record<string, unknown>>;
  entry_media: Array<Record<string, unknown>>;
  items: Array<Record<string, unknown>>;
  tags: Array<Record<string, unknown>>;
  entry_tags: Array<Record<string, unknown>>;
  settings: Array<Record<string, unknown>>;
  ai_log: Array<Record<string, unknown>>;
}

export interface BackupPayload {
  /** Bumped when the shape changes; restore refuses what it does not understand. */
  format: 1;
  exportedAt: number;
  /** Row counts, so a restore can be checked against what the file claims. */
  counts: Record<keyof BackupTable, number>;
  tables: BackupTable;
}

const TABLES: Array<keyof BackupTable> = [
  'days',
  'entries',
  'entry_media',
  'items',
  'tags',
  'entry_tags',
  'settings',
  'ai_log',
];

/*
 * One literal statement per table, never one built from the file's own keys.
 *
 * The obvious implementation assembles the INSERT from whatever columns the backup contains — which
 * hands a crafted file the choice of column names, and the security gate is right to refuse it. Here a
 * backup may only fill columns this schema already has; anything else in the file is ignored.
 */
const SELECTS: Record<keyof BackupTable, string> = {
  days: 'SELECT * FROM days',
  entries: 'SELECT * FROM entries',
  entry_media: 'SELECT * FROM entry_media',
  items: 'SELECT * FROM items',
  tags: 'SELECT * FROM tags',
  entry_tags: 'SELECT * FROM entry_tags',
  settings: 'SELECT * FROM settings',
  ai_log: 'SELECT * FROM ai_log',
};

const DELETES: Record<keyof BackupTable, string> = {
  days: 'DELETE FROM days',
  entries: 'DELETE FROM entries',
  entry_media: 'DELETE FROM entry_media',
  items: 'DELETE FROM items',
  tags: 'DELETE FROM tags',
  entry_tags: 'DELETE FROM entry_tags',
  settings: 'DELETE FROM settings',
  ai_log: 'DELETE FROM ai_log',
};

const INSERTS: Record<keyof BackupTable, string> = {
  days: 'INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)',
  entries:
    'INSERT INTO entries (id, day_id, type, status, raw_text, transcript, transcript_src, audio_path, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  entry_media:
    'INSERT INTO entry_media (id, entry_id, kind, rel_path, thumb_rel_path, width, height, bytes, captured_at, sort_index, exif_stripped) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  items:
    'INSERT INTO items (id, entry_id, day_id, kind, title, status, start_min, duration_min, confidence, planned_item_id, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  tags: 'INSERT INTO tags (id, name) VALUES (?, ?)',
  entry_tags: 'INSERT INTO entry_tags (entry_id, tag_id) VALUES (?, ?)',
  settings: 'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
  ai_log: 'INSERT INTO ai_log (id, entry_id, provider, sent_at, chars_sent) VALUES (?, ?, ?, ?, ?)',
};

const COLUMNS: Record<keyof BackupTable, string[]> = {
  days: ['id', 'date', 'created_at'],
  entries: [
    'id', 'day_id', 'type', 'status', 'raw_text', 'transcript', 'transcript_src', 'audio_path',
    'created_at', 'updated_at', 'deleted_at',
  ],
  entry_media: [
    'id', 'entry_id', 'kind', 'rel_path', 'thumb_rel_path', 'width', 'height', 'bytes',
    'captured_at', 'sort_index', 'exif_stripped',
  ],
  items: [
    'id', 'entry_id', 'day_id', 'kind', 'title', 'status', 'start_min', 'duration_min',
    'confidence', 'planned_item_id', 'data', 'created_at',
  ],
  tags: ['id', 'name'],
  entry_tags: ['entry_id', 'tag_id'],
  settings: ['key', 'value', 'updated_at'],
  ai_log: ['id', 'entry_id', 'provider', 'sent_at', 'chars_sent'],
};

/**
 * A portable integrity check. FNV-1a 32-bit, not a cryptographic hash: it detects a truncated or
 * corrupted file, and it says nothing about tampering — which is the honest thing to claim, because a
 * checksum in the same file cannot defend against someone editing both.
 */
export function checksumOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}:${text.length}`;
}

export function dumpAll(db: SqliteLike, exportedAt: number): BackupPayload {
  const tables = {} as BackupTable;

  for (const table of TABLES) {
    tables[table] = db.prepare(SELECTS[table]).all() as Array<Record<string, unknown>>;
  }

  const counts = Object.fromEntries(
    TABLES.map((table) => [table, (tables[table] as unknown[]).length]),
  ) as Record<keyof BackupTable, number>;

  return { format: 1, exportedAt, counts, tables };
}

export interface RestoreReport {
  ok: boolean;
  problem?: string;
  restored: Partial<Record<keyof BackupTable, number>>;
}

/**
 * Replaces the database's contents with the backup's.
 *
 * Replace, not merge: a restore is "put my journal back", and merging two histories silently produces
 * a third that neither person wrote. Everything happens in one transaction, so a failure halfway
 * leaves the existing data untouched rather than half-overwritten.
 */
export function restoreAll(db: SqliteLike, payload: BackupPayload): BackupPayload {
  if (payload.format !== 1) {
    throw new Error(`Unsupported backup format: ${String(payload.format)}`);
  }

  // Child tables first: foreign keys are enforced, and `entries` cannot go while `items` point at it.
  const deleteOrder = [...TABLES].reverse();

  db.exec('BEGIN');
  try {
    for (const table of deleteOrder) db.prepare(DELETES[table]).run();

    // Parent tables first on the way back in.
    for (const table of TABLES) {
      for (const row of payload.tables[table]) insertRow(db, table, row);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return payload;
}

function insertRow(db: SqliteLike, table: keyof BackupTable, row: Record<string, unknown>) {
  const columns = COLUMNS[table];
  db.prepare(INSERTS[table]).run(...columns.map((column) => (row[column] ?? null) as never));
}
