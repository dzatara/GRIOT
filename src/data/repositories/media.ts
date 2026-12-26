import type { RepoDeps } from '../records';

/**
 * Photos attached to an entry.
 *
 * The table has existed since the first schema and has never held a row: a journal that records a voice and
 * then cannot show the room it was recorded in is missing the half of memory that is not words.
 *
 * Two rules from the schema are enforced here rather than trusted to the screen:
 *
 * - `rel_path` and `thumb_rel_path` are relative. An absolute path in the database is a path that stops
 *   working the day the app's sandbox moves, which on iOS it does with every update.
 * - The pair is written together, in one statement, so a row can never name a file that was not stored.
 */

export interface MediaRecord {
  id: string;
  entryId: string;
  kind: 'image' | 'video';
  relPath: string;
  thumbRelPath: string;
  width: number;
  height: number;
  bytes: number;
  capturedAt: number;
  sortIndex: number;
  exifStripped: boolean;
}

export interface NewMedia {
  kind: 'image' | 'video';
  relPath: string;
  thumbRelPath: string;
  width: number;
  height: number;
  bytes: number;
  capturedAt?: number;
  /** False when the file was stored as the camera wrote it; the flag exists so the app cannot pretend. */
  exifStripped: boolean;
}

export interface MediaRepo {
  add(entryId: string, media: NewMedia): MediaRecord;
  listByEntry(entryId: string): MediaRecord[];
  countByEntry(entryId: string): number;
  remove(id: string): void;
}

interface Row {
  id: string;
  entry_id: string;
  kind: 'image' | 'video';
  rel_path: string;
  thumb_rel_path: string;
  width: number;
  height: number;
  bytes: number;
  captured_at: number;
  sort_index: number;
  exif_stripped: number;
}

export interface MediaDb {
  prepare(sql: string): {
    run(...params: unknown[]): unknown;
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
  };
}

function toRecord(row: Row): MediaRecord {
  return {
    id: row.id,
    entryId: row.entry_id,
    kind: row.kind,
    relPath: row.rel_path,
    thumbRelPath: row.thumb_rel_path,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    capturedAt: row.captured_at,
    sortIndex: row.sort_index,
    exifStripped: row.exif_stripped === 1,
  };
}

export function createMediaRepo(db: MediaDb, deps: RepoDeps): MediaRepo {
  function nextIndex(entryId: string): number {
    const row = db
      .prepare('SELECT COALESCE(MAX(sort_index), -1) + 1 AS next FROM entry_media WHERE entry_id = ?')
      .get(entryId) as { next: number } | undefined;
    return row?.next ?? 0;
  }

  return {
    add(entryId, media) {
      const id = deps.newId();
      const capturedAt = media.capturedAt ?? deps.now();
      // Relative paths only: the screen resolves them against the sandbox, it never stores one.
      if (media.relPath.startsWith('/') || media.thumbRelPath.startsWith('/')) {
        throw new Error('media paths must be relative');
      }

      db.prepare(
        `INSERT INTO entry_media
           (id, entry_id, kind, rel_path, thumb_rel_path, width, height, bytes, captured_at, sort_index, exif_stripped)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        entryId,
        media.kind,
        media.relPath,
        media.thumbRelPath,
        media.width,
        media.height,
        media.bytes,
        capturedAt,
        nextIndex(entryId),
        media.exifStripped ? 1 : 0,
      );

      return toRecord(
        db.prepare('SELECT * FROM entry_media WHERE id = ?').get(id) as Row,
      );
    },

    listByEntry(entryId) {
      const rows = db
        .prepare('SELECT * FROM entry_media WHERE entry_id = ? ORDER BY sort_index ASC')
        .all(entryId) as Row[];
      return rows.map(toRecord);
    },

    countByEntry(entryId) {
      const row = db
        .prepare('SELECT COUNT(*) AS total FROM entry_media WHERE entry_id = ?')
        .get(entryId) as { total: number } | undefined;
      return row?.total ?? 0;
    },

    remove(id) {
      db.prepare('DELETE FROM entry_media WHERE id = ?').run(id);
    },
  };
}
