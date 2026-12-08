import type { SqliteLike } from '../migrate';
import type { RepoDeps, TagRecord } from '../records';
import { defaultDeps } from './deps';

interface TagRow {
  id: string;
  name: string;
}

export interface TagsRepo {
  ensure(name: string): TagRecord;
  all(): TagRecord[];
  attach(entryId: string, tagId: string): void;
  detach(entryId: string, tagId: string): void;
  listForEntry(entryId: string): TagRecord[];
  listForEntries(entryIds: string[]): Map<string, TagRecord[]>;
}

export function createTagsRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): TagsRepo {
  return {
    ensure(name) {
      const trimmed = name.trim();
      if (trimmed.length === 0) throw new Error('Tag name must not be empty');
      const existing = db
        .prepare('SELECT * FROM tags WHERE name = ? COLLATE NOCASE')
        .get(trimmed) as TagRow | undefined;
      if (existing) return existing;

      const record: TagRecord = { id: deps.newId(), name: trimmed };
      db.prepare('INSERT INTO tags (id, name) VALUES (?, ?)').run(record.id, record.name);
      return record;
    },

    all() {
      return db.prepare('SELECT * FROM tags ORDER BY name ASC').all() as TagRow[];
    },

    attach(entryId, tagId) {
      db.prepare('INSERT OR IGNORE INTO entry_tags (entry_id, tag_id) VALUES (?, ?)').run(
        entryId,
        tagId,
      );
    },

    detach(entryId, tagId) {
      db.prepare('DELETE FROM entry_tags WHERE entry_id = ? AND tag_id = ?').run(entryId, tagId);
    },

    listForEntry(entryId) {
      return db
        .prepare(
          `SELECT t.* FROM tags t
             JOIN entry_tags et ON et.tag_id = t.id
            WHERE et.entry_id = ?
            ORDER BY t.name ASC`,
        )
        .all(entryId) as TagRow[];
    },

    listForEntries(entryIds) {
      const grouped = new Map<string, TagRecord[]>();
      if (entryIds.length === 0) return grouped;
      // Only the *number* of binds is interpolated, never a value. Keep batches well under
      // SQLite's variable limit (see docs/security/assessment-log.md, F-14).
      // sql-interpolation-allow: '?' repeat count derived from an array length
      const placeholders = entryIds.map(() => '?').join(', ');
      const rows = db
        .prepare(
          `SELECT et.entry_id AS entry_id, t.id AS id, t.name AS name
             FROM entry_tags et
             JOIN tags t ON t.id = et.tag_id
            WHERE et.entry_id IN (${placeholders})
            ORDER BY t.name ASC`,
        )
        .all(...entryIds) as Array<{ entry_id: string; id: string; name: string }>;
      for (const row of rows) {
        const list = grouped.get(row.entry_id) ?? [];
        list.push({ id: row.id, name: row.name });
        grouped.set(row.entry_id, list);
      }
      return grouped;
    },
  };
}
