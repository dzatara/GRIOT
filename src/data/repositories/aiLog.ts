import type { SqliteLike } from '../migrate';
import type { RepoDeps } from '../records';
import { defaultDeps } from './deps';

/**
 * `ai_log`: proof that a request left the phone, and nothing more.
 *
 * The columns are the whole privacy story — entry, provider, when, how many characters. There is no
 * column that could hold the transcript, so a future feature cannot accidentally start storing what
 * someone said in a table the user can export. The report screen reads this; "delete everything"
 * clears it.
 */

export interface AiLogEntry {
  id: string;
  entryId: string | null;
  provider: string;
  sentAt: number;
  charsSent: number;
}

interface AiLogRow {
  id: string;
  entry_id: string | null;
  provider: string;
  sent_at: number;
  chars_sent: number;
}

const toEntry = (row: AiLogRow): AiLogEntry => ({
  id: row.id,
  entryId: row.entry_id,
  provider: row.provider,
  sentAt: row.sent_at,
  charsSent: row.chars_sent,
});

export interface AiLogRepo {
  record(input: { entryId?: string | null; provider: string; charsSent: number; at?: number }): AiLogEntry;
  /** Newest first, for the AI activity screen. */
  list(limit?: number): AiLogEntry[];
  /** How many calls went out at or after `since` — this is what the daily cap counts. */
  countSince(since: number): number;
  clear(): void;
}

export function createAiLogRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): AiLogRepo {
  return {
    record({ entryId = null, provider, charsSent, at }) {
      const id = deps.newId();
      const sentAt = at ?? deps.now();
      db.prepare(
        'INSERT INTO ai_log (id, entry_id, provider, sent_at, chars_sent) VALUES (?, ?, ?, ?, ?)',
      ).run(id, entryId, provider, sentAt, Math.max(0, Math.round(charsSent)));

      return { id, entryId, provider, sentAt, charsSent };
    },

    list(limit = 100) {
      const rows = db
        .prepare('SELECT * FROM ai_log ORDER BY sent_at DESC LIMIT ?')
        .all(limit) as AiLogRow[];
      return rows.map(toEntry);
    },

    countSince(since) {
      const row = db.prepare('SELECT COUNT(*) AS n FROM ai_log WHERE sent_at >= ?').get(since) as
        | { n: number }
        | undefined;
      return row?.n ?? 0;
    },

    clear() {
      db.prepare('DELETE FROM ai_log').run();
    },
  };
}
