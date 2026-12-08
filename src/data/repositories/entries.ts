import type { SqliteLike } from '../migrate';
import type { EntryRecord, EntryStatus, EntryType, RepoDeps, TranscriptSource } from '../records';
import { defaultDeps } from './deps';

interface EntryRow {
  id: string;
  day_id: string;
  type: EntryType;
  status: EntryStatus;
  raw_text: string | null;
  transcript: string | null;
  transcript_src: TranscriptSource | null;
  audio_path: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

function toEntry(row: EntryRow): EntryRecord {
  return {
    id: row.id,
    dayId: row.day_id,
    type: row.type,
    status: row.status,
    rawText: row.raw_text,
    transcript: row.transcript,
    transcriptSource: row.transcript_src,
    audioPath: row.audio_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export interface NewEntry {
  dayId: string;
  type: EntryType;
  rawText?: string;
  audioPath?: string;
}

export interface EntriesRepo {
  create(input: NewEntry): EntryRecord;
  byId(id: string): EntryRecord | null;
  listByDay(dayId: string, options?: { includeDeleted?: boolean }): EntryRecord[];
  setStatus(id: string, status: EntryStatus): EntryRecord;
  setTranscript(id: string, input: { text: string; source: TranscriptSource }): EntryRecord;
  softDelete(id: string): void;
  restore(id: string): void;
  hardDelete(id: string): void;
}

export function createEntriesRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): EntriesRepo {
  function requireRow(id: string): EntryRow {
    const row = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as EntryRow | undefined;
    if (!row) throw new Error(`Entry not found: ${id}`);
    return row;
  }

  return {
    create(input) {
      const now = deps.now();
      const record: EntryRecord = {
        id: deps.newId(),
        dayId: input.dayId,
        type: input.type,
        status: 'recorded',
        rawText: input.rawText ?? null,
        transcript: null,
        transcriptSource: null,
        audioPath: input.audioPath ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      db.prepare(
        `INSERT INTO entries
           (id, day_id, type, status, raw_text, transcript, transcript_src, audio_path,
            created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      ).run(
        record.id,
        record.dayId,
        record.type,
        record.status,
        record.rawText,
        record.transcript,
        record.transcriptSource,
        record.audioPath,
        record.createdAt,
        record.updatedAt,
      );
      return record;
    },

    byId(id) {
      const row = db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as EntryRow | undefined;
      return row ? toEntry(row) : null;
    },

    listByDay(dayId, options) {
      const sql = options?.includeDeleted
        ? 'SELECT * FROM entries WHERE day_id = ? ORDER BY created_at ASC'
        : 'SELECT * FROM entries WHERE day_id = ? AND deleted_at IS NULL ORDER BY created_at ASC';
      return (db.prepare(sql).all(dayId) as EntryRow[]).map(toEntry);
    },

    setStatus(id, status) {
      requireRow(id);
      const now = deps.now();
      db.prepare('UPDATE entries SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
      return toEntry(requireRow(id));
    },

    setTranscript(id, input) {
      requireRow(id);
      const now = deps.now();
      db.prepare(
        'UPDATE entries SET transcript = ?, transcript_src = ?, updated_at = ? WHERE id = ?',
      ).run(input.text, input.source, now, id);
      return toEntry(requireRow(id));
    },

    softDelete(id) {
      requireRow(id);
      const now = deps.now();
      db.prepare('UPDATE entries SET deleted_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
    },

    restore(id) {
      requireRow(id);
      const now = deps.now();
      db.prepare('UPDATE entries SET deleted_at = NULL, updated_at = ? WHERE id = ?').run(now, id);
    },

    hardDelete(id) {
      db.prepare('DELETE FROM entries WHERE id = ?').run(id);
    },
  };
}
