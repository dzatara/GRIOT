/**
 * Full-text search over entries and items.
 *
 * Two decisions worth knowing before changing anything here:
 *
 * 1. The index is FTS5 with external content (`search_docs`), not a contentless table —
 *    so `snippet()` can read the original text and deletes are ordinary rows.
 * 2. User input never reaches the MATCH expression as syntax. Every term is quoted and
 *    internal quotes are doubled, which turns "kofi's (the good one)" into three harmless
 *    phrases instead of a syntax error or an operator the user did not mean.
 */
import type { SqliteLike } from '../migrate';

export type SearchKind = 'entry' | 'item';

export interface SearchHit {
  docId: string;
  kind: SearchKind;
  entryId: string;
  dayId: string;
  snippet: string;
  /** bm25 score; lower is a better match, as SQLite returns it. */
  rank: number;
}

export interface SearchOptions {
  limit?: number;
  /** Include entries the user moved to the recycle bin. */
  includeDeleted?: boolean;
  kind?: SearchKind;
}

export interface SearchRepo {
  query(text: string, options?: SearchOptions): SearchHit[];
  rebuild(): void;
  /** Number of indexed documents; used by tests and diagnostics. */
  size(): number;
}

interface HitRow {
  doc_id: string;
  kind: SearchKind;
  entry_id: string;
  day_id: string;
  snippet: string;
  rank: number;
}

/**
 * Turns free text into a safe FTS5 expression: each whitespace-separated term becomes a
 * quoted phrase, and a term that is only punctuation is dropped rather than handed to the
 * tokenizer as an operator.
 */
export function toMatchExpression(text: string): string | null {
  const terms = text
    .trim()
    .split(/\s+/)
    .map((term) => term.replace(/"/g, '""').trim())
    .filter((term) => /[\p{L}\p{N}]/u.test(term));

  if (terms.length === 0) return null;
  return terms.map((term) => `"${term}"`).join(' ');
}

export function createSearchRepo(db: SqliteLike): SearchRepo {
  return {
    query(text, options = {}) {
      const match = toMatchExpression(text);
      if (!match) return [];

      const limit = options.limit ?? 50;
      // One fixed statement with nullable predicates, rather than assembling clauses.
      // The gate forbids interpolated SQL, and a reviewer should not have to decide
      // case by case whether an interpolation is safe.
      const rows = db
        .prepare(
          `SELECT d.doc_id, d.kind, d.entry_id, d.day_id,
                  snippet(search_fts, 1, '[', ']', '…', 12) AS snippet,
                  bm25(search_fts) AS rank
             FROM search_fts
             JOIN search_docs d ON d.rowid = search_fts.rowid
             JOIN entries e ON e.id = d.entry_id
            WHERE search_fts MATCH ?
              AND (? = 1 OR e.deleted_at IS NULL)
              AND (? IS NULL OR d.kind = ?)
            ORDER BY rank ASC
            LIMIT ?`,
        )
        .all(
          match,
          options.includeDeleted ? 1 : 0,
          options.kind ?? null,
          options.kind ?? null,
          limit,
        ) as HitRow[];

      return rows.map((row) => ({
        docId: row.doc_id,
        kind: row.kind,
        entryId: row.entry_id,
        dayId: row.day_id,
        snippet: row.snippet,
        rank: row.rank,
      }));
    },

    rebuild() {
      db.prepare("INSERT INTO search_fts(search_fts) VALUES('rebuild')").run();
    },

    size() {
      const row = db.prepare('SELECT COUNT(*) AS n FROM search_docs').get() as { n: number };
      return row.n;
    },
  };
}
