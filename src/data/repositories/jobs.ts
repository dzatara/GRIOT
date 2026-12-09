import type { SqliteLike } from '../migrate';
import type { RepoDeps } from '../records';
import { defaultDeps } from './deps';

/**
 * The job queue as a table, not as a promise in memory.
 *
 * An entry is written first and the organiser work becomes a row, so being offline, backgrounded or
 * killed between check-in and organising costs nothing: the job is still there when the app returns.
 *
 * Two rules are enforced in SQL rather than in TypeScript, because they are the ones that break under
 * concurrency: one *open* job per (entry, kind), and due jobs found by index rather than by scanning.
 */

export type JobKind = 'transcribe' | 'organise';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface JobRecord {
  id: string;
  entryId: string;
  kind: JobKind;
  status: JobStatus;
  attempts: number;
  nextAttemptAt: number;
  lastError: string | null;
  createdAt: number;
  updatedAt: number;
}

interface JobRow {
  id: string;
  entry_id: string;
  kind: JobKind;
  status: JobStatus;
  attempts: number;
  next_attempt_at: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
}

function toJob(row: JobRow): JobRecord {
  return {
    id: row.id,
    entryId: row.entry_id,
    kind: row.kind,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface JobsRepo {
  /** Queues work, or returns the one already open for this entry and kind. */
  enqueue(input: { entryId: string; kind: JobKind; at?: number }): JobRecord;
  due(now: number, limit?: number): JobRecord[];
  byEntry(entryId: string): JobRecord[];
  markRunning(id: string, now: number): JobRecord;
  complete(id: string, now: number): JobRecord;
  /** Records a failed attempt and when to try again. */
  reschedule(id: string, input: { attempts: number; nextAttemptAt: number; error: string; now: number }): JobRecord;
  /** Gives up: the entry keeps its transcript, the job stops being retried. */
  fail(id: string, input: { error: string; now: number; attempts?: number }): JobRecord;
}

export function createJobsRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): JobsRepo {
  function requireRow(id: string): JobRow {
    const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as JobRow | undefined;
    if (!row) throw new Error(`Job not found: ${id}`);
    return row;
  }

  return {
    enqueue({ entryId, kind, at }) {
      const now = at ?? deps.now();

      const open = db
        .prepare(`SELECT * FROM jobs WHERE entry_id = ? AND kind = ? AND status IN ('queued','running')`)
        .get(entryId, kind) as JobRow | undefined;
      if (open) return toJob(open);

      const id = deps.newId();
      db.prepare(
        `INSERT INTO jobs (id, entry_id, kind, status, attempts, next_attempt_at, last_error,
           created_at, updated_at)
         VALUES (?, ?, ?, 'queued', 0, ?, NULL, ?, ?)`,
      ).run(id, entryId, kind, now, now, now);

      return toJob(requireRow(id));
    },

    due(now, limit = 10) {
      const rows = db
        .prepare(
          `SELECT * FROM jobs
           WHERE status IN ('queued','running') AND next_attempt_at <= ?
           ORDER BY next_attempt_at ASC
           LIMIT ?`,
        )
        .all(now, limit) as JobRow[];
      return rows.map(toJob);
    },

    byEntry(entryId) {
      const rows = db
        .prepare('SELECT * FROM jobs WHERE entry_id = ? ORDER BY created_at ASC')
        .all(entryId) as JobRow[];
      return rows.map(toJob);
    },

    markRunning(id, now) {
      db.prepare("UPDATE jobs SET status = 'running', updated_at = ? WHERE id = ?").run(now, id);
      return toJob(requireRow(id));
    },

    complete(id, now) {
      db.prepare("UPDATE jobs SET status = 'done', last_error = NULL, updated_at = ? WHERE id = ?").run(now, id);
      return toJob(requireRow(id));
    },

    reschedule(id, { attempts, nextAttemptAt, error, now }) {
      db.prepare(
        `UPDATE jobs
         SET status = 'queued', attempts = ?, next_attempt_at = ?, last_error = ?, updated_at = ?
         WHERE id = ?`,
      ).run(attempts, nextAttemptAt, error.slice(0, 300), now, id);
      return toJob(requireRow(id));
    },

    fail(id, { error, now, attempts }) {
      // The attempt that gave up still counts: otherwise the record says a job failed after two
      // tries when it actually took three, and nobody can reconstruct what happened.
      if (attempts === undefined) {
        db.prepare("UPDATE jobs SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?").run(
          error.slice(0, 300),
          now,
          id,
        );
      } else {
        db.prepare(
          `UPDATE jobs SET status = 'failed', attempts = ?, last_error = ?, updated_at = ?
           WHERE id = ?`,
        ).run(attempts, error.slice(0, 300), now, id);
      }
      return toJob(requireRow(id));
    },
  };
}
