/**
 * Schema migrations.
 *
 * Each entry is one forward step, applied once, in order, recorded in `PRAGMA user_version`.
 * Plain SQL rather than a migration framework: six tables and two steps do not justify a
 * dependency, and the strings stay readable in a diff.
 *
 * Rules that come with them:
 * - never edit a shipped migration, add a new one — a device in the field is running the old text;
 * - paths are relative to the app's data directory, and the schema refuses absolute ones;
 * - CHECK constraints carry the enums, so a bad value from the AI layer cannot reach disk.
 */

export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'core',
    statements: [
      `CREATE TABLE days (
         id         TEXT PRIMARY KEY,
         date       TEXT NOT NULL UNIQUE,
         created_at INTEGER NOT NULL
       )`,

      `CREATE TABLE entries (
         id             TEXT PRIMARY KEY,
         day_id         TEXT NOT NULL REFERENCES days(id) ON DELETE CASCADE,
         type           TEXT NOT NULL CHECK (type IN ('morning','evening','quick')),
         status         TEXT NOT NULL CHECK (status IN ('recorded','transcribed','organised','reviewed','failed')),
         raw_text       TEXT,
         transcript     TEXT,
         transcript_src TEXT CHECK (transcript_src IN ('speech','typed')),
         audio_path     TEXT,
         created_at     INTEGER NOT NULL,
         updated_at     INTEGER NOT NULL,
         deleted_at     INTEGER
       )`,

      `CREATE INDEX idx_entries_day ON entries(day_id, created_at)`,

      `CREATE TABLE items (
         id              TEXT PRIMARY KEY,
         entry_id        TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
         day_id          TEXT NOT NULL REFERENCES days(id) ON DELETE CASCADE,
         kind            TEXT NOT NULL CHECK (kind IN ('task','activity','thought','idea','dream','expense','win','note')),
         title           TEXT NOT NULL,
         status          TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','done','partial','skipped')),
         start_min       INTEGER CHECK (start_min IS NULL OR (start_min >= 0 AND start_min < 1440)),
         duration_min    INTEGER CHECK (duration_min IS NULL OR duration_min >= 0),
         confidence      REAL NOT NULL DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),
         planned_item_id TEXT REFERENCES items(id) ON DELETE SET NULL,
         data            TEXT,
         created_at      INTEGER NOT NULL
       )`,

      `CREATE INDEX idx_items_entry ON items(entry_id)`,
      `CREATE INDEX idx_items_day ON items(day_id)`,

      `CREATE TABLE tags (
         id   TEXT PRIMARY KEY,
         name TEXT NOT NULL UNIQUE COLLATE NOCASE
       )`,

      `CREATE TABLE entry_tags (
         entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
         tag_id   TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
         PRIMARY KEY (entry_id, tag_id)
       )`,

      `CREATE TABLE settings (
         key        TEXT PRIMARY KEY,
         value      TEXT NOT NULL,
         updated_at INTEGER NOT NULL
       )`,
    ],
  },
  {
    version: 2,
    name: 'entry_media',
    statements: [
      `CREATE TABLE entry_media (
         id             TEXT PRIMARY KEY,
         entry_id       TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
         kind           TEXT NOT NULL CHECK (kind IN ('image','video')),
         rel_path       TEXT NOT NULL CHECK (rel_path NOT LIKE '/%'),
         thumb_rel_path TEXT NOT NULL CHECK (thumb_rel_path NOT LIKE '/%'),
         width          INTEGER NOT NULL CHECK (width > 0),
         height         INTEGER NOT NULL CHECK (height > 0),
         bytes          INTEGER NOT NULL CHECK (bytes >= 0),
         captured_at    INTEGER NOT NULL,
         sort_index     INTEGER NOT NULL DEFAULT 0,
         exif_stripped  INTEGER NOT NULL DEFAULT 0 CHECK (exif_stripped IN (0,1))
       )`,

      `CREATE INDEX idx_entry_media_entry ON entry_media(entry_id, sort_index)`,
    ],
  },
];
