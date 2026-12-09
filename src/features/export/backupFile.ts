import { checksumOf, type BackupPayload } from '../../data/repositories/backup';

/**
 * The file on disk: a manifest, a checksum and the payload.
 *
 * A bare JSON array is not a backup — it cannot say what it is, when it was written, or whether it
 * arrived intact. So the file carries its own description, and `decode` refuses rather than guesses.
 */

export interface BackupFile {
  app: 'griot';
  format: 1;
  exportedAt: number;
  counts: Record<string, number>;
  checksum: string;
  tables: BackupPayload['tables'];
}

export type DecodeResult =
  | { ok: true; payload: BackupPayload }
  | { ok: false; problem: 'not-json' | 'not-a-griot-backup' | 'unsupported-format' | 'checksum-mismatch' | 'incomplete' };

/** What actually gets written: the manifest, then the payload it describes. */
export function encodeBackup(payload: BackupPayload): string {
  const body = JSON.stringify(payload.tables);
  const file: BackupFile = {
    app: 'griot',
    format: payload.format,
    exportedAt: payload.exportedAt,
    counts: payload.counts,
    checksum: checksumOf(body),
    tables: payload.tables,
  };
  return JSON.stringify(file);
}

/**
 * Reads a backup back. Refuses anything it does not fully understand: a restore that half-works is
 * worse than one that says no, because the user has already overwritten their journal by then.
 */
export function decodeBackup(text: string): DecodeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'not-json' };
  }

  const file = parsed as Partial<BackupFile>;
  if (!file || file.app !== 'griot') return { ok: false, problem: 'not-a-griot-backup' };
  if (file.format !== 1) return { ok: false, problem: 'unsupported-format' };
  if (!file.tables || typeof file.checksum !== 'string') return { ok: false, problem: 'incomplete' };

  // Recomputed from the tables actually present, not trusted from the header.
  if (checksumOf(JSON.stringify(file.tables)) !== file.checksum) {
    return { ok: false, problem: 'checksum-mismatch' };
  }

  const counts = Object.fromEntries(
    Object.entries(file.tables).map(([table, rows]) => [table, Array.isArray(rows) ? rows.length : 0]),
  );

  return {
    ok: true,
    payload: {
      format: 1,
      exportedAt: file.exportedAt ?? 0,
      counts: counts as BackupPayload['counts'],
      tables: file.tables as BackupPayload['tables'],
    },
  };
}
