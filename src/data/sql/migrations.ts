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
  {
    version: 3,
    name: 'search_index',
    /*
     * FTS5 with EXTERNAL CONTENT, not a contentless table.
     *
     * The obvious `content=''` form cannot return column values, cannot highlight, and
     * cannot delete a row without a special command — which breaks the moment a user
     * deletes an entry. Pointing `content` at `search_docs` keeps one copy of the text,
     * lets `snippet()` read it, and makes deletes ordinary.
     *
     * `remove_diacritics 2` is what makes "reunion" find "réunion" and vice versa; the
     * product ships in English and French, so this is a requirement, not a nicety.
     */
    statements: [
      `CREATE TABLE search_docs (
         doc_id     TEXT PRIMARY KEY,
         kind       TEXT NOT NULL CHECK (kind IN ('entry','item')),
         entry_id   TEXT NOT NULL,
         day_id     TEXT NOT NULL,
         title      TEXT NOT NULL DEFAULT '',
         body       TEXT NOT NULL DEFAULT '',
         updated_at INTEGER NOT NULL
       )`,

      `CREATE INDEX idx_search_docs_entry ON search_docs(entry_id)`,

      `CREATE VIRTUAL TABLE search_fts USING fts5(
         title,
         body,
         content='search_docs',
         content_rowid='rowid',
         tokenize="unicode61 remove_diacritics 2"
       )`,

      // Backfill rows that already exist, before any trigger can double-insert them.
      `INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
       SELECT 'e:' || id, 'entry', id, day_id, '',
              COALESCE(transcript, raw_text, ''), updated_at
         FROM entries`,

      `INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
       SELECT 'i:' || id, 'item', entry_id, day_id, title, '', created_at
         FROM items`,

      `INSERT INTO search_fts(search_fts) VALUES('rebuild')`,

      // Source tables keep the documents current, so search cannot drift from storage.
      `CREATE TRIGGER search_entries_ai AFTER INSERT ON entries BEGIN
         INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
         VALUES ('e:' || new.id, 'entry', new.id, new.day_id, '',
                 COALESCE(new.transcript, new.raw_text, ''), new.updated_at);
       END`,

      `CREATE TRIGGER search_entries_au
         AFTER UPDATE OF raw_text, transcript, day_id, updated_at ON entries BEGIN
         INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
         VALUES ('e:' || new.id, 'entry', new.id, new.day_id, '',
                 COALESCE(new.transcript, new.raw_text, ''), new.updated_at)
         ON CONFLICT(doc_id) DO UPDATE SET
           day_id = excluded.day_id, body = excluded.body, updated_at = excluded.updated_at;
       END`,

      `CREATE TRIGGER search_entries_ad AFTER DELETE ON entries BEGIN
         DELETE FROM search_docs WHERE doc_id = 'e:' || old.id;
       END`,

      `CREATE TRIGGER search_items_ai AFTER INSERT ON items BEGIN
         INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
         VALUES ('i:' || new.id, 'item', new.entry_id, new.day_id, new.title, '', new.created_at);
       END`,

      `CREATE TRIGGER search_items_au AFTER UPDATE OF title ON items BEGIN
         INSERT INTO search_docs (doc_id, kind, entry_id, day_id, title, body, updated_at)
         VALUES ('i:' || new.id, 'item', new.entry_id, new.day_id, new.title, '', new.created_at)
         ON CONFLICT(doc_id) DO UPDATE SET
           title = excluded.title, day_id = excluded.day_id;
       END`,

      `CREATE TRIGGER search_items_ad AFTER DELETE ON items BEGIN
         DELETE FROM search_docs WHERE doc_id = 'i:' || old.id;
       END`,

      // The standard external-content sync: FTS holds the tokens, search_docs holds the text.
      `CREATE TRIGGER search_docs_ai AFTER INSERT ON search_docs BEGIN
         INSERT INTO search_fts(rowid, title, body) VALUES (new.rowid, new.title, new.body);
       END`,

      `CREATE TRIGGER search_docs_ad AFTER DELETE ON search_docs BEGIN
         INSERT INTO search_fts(search_fts, rowid, title, body)
         VALUES ('delete', old.rowid, old.title, old.body);
       END`,

      `CREATE TRIGGER search_docs_au AFTER UPDATE ON search_docs BEGIN
         INSERT INTO search_fts(search_fts, rowid, title, body)
         VALUES ('delete', old.rowid, old.title, old.body);
         INSERT INTO search_fts(rowid, title, body) VALUES (new.rowid, new.title, new.body);
       END`,
    ],
  },
];
