import type { ItemKind } from '../../contracts/common';
import type { SqliteLike } from '../../data/migrate';
import { restoreAll, type BackupPayload } from '../../data/repositories/backup';
import type { AiLogEntry } from '../../data/repositories/aiLog';

/**
 * T23's three pieces of logic: what may leave the device, what "delete everything" actually deletes, and
 * how the AI activity log reads.
 *
 * The acceptance criterion is "excluded kind never reaches the proxy". That cannot be checked after the
 * fact — once a transcript is sent it is sent — so the decision is made *before* the request, using the
 * rules engine locally to see what the entry would be classified as.
 */

export type AiLevel = 'basic' | 'assisted';

export interface RemotenessInput {
  level: AiLevel;
  /** The user marked this entry private: it is theirs alone, whatever the level says. */
  privateEntry: boolean;
  excludedKinds: readonly ItemKind[];
  /** Kinds the local engine sees in this transcript. Computed before any network call. */
  localKinds: readonly ItemKind[];
}

export type RemotenessReason = 'level-basic' | 'private' | 'excluded-kind' | 'allowed';

export interface RemotenessDecision {
  allow: boolean;
  reason: RemotenessReason;
  /** The kind that stopped it, so the settings screen can say which rule fired. */
  blockedBy?: ItemKind;
}

/**
 * May this entry be organised by a remote engine?
 *
 * Order matters for the explanation, not the outcome: the first rule that denies is the one reported, so
 * the user is told the most specific reason ("this is a private entry") rather than the vaguest.
 */
export function mayUseRemote(input: RemotenessInput): RemotenessDecision {
  if (input.privateEntry) return { allow: false, reason: 'private' };
  if (input.level === 'basic') return { allow: false, reason: 'level-basic' };

  const blocked = input.localKinds.find((kind) => input.excludedKinds.includes(kind));
  if (blocked) return { allow: false, reason: 'excluded-kind', blockedBy: blocked };

  return { allow: true, reason: 'allowed' };
}

/** A backup payload with nothing in it — restore is replace, so restoring nothing is deleting. */
function emptyPayload(): BackupPayload {
  return {
    format: 1,
    exportedAt: 0,
    counts: {
      days: 0, entries: 0, entry_media: 0, items: 0, tags: 0, entry_tags: 0, settings: 0, ai_log: 0,
    },
    tables: {
      days: [], entries: [], entry_media: [], items: [], tags: [], entry_tags: [], settings: [], ai_log: [],
    },
  };
}

export interface DeleteEverythingResult {
  clearedTables: number;
  wiped: boolean;
}

/**
 * Delete everything: rows first, then the files.
 *
 * Rows go in one transaction (the same code path a restore uses, so there is one way to empty the
 * database, not two). Files are the caller's port, because audio lives in a directory the data layer
 * does not own — and a wipe that removes the database but leaves the recordings lying in cache is the
 * exact failure this function exists to avoid.
 */
export async function deleteEverything(args: {
  db: SqliteLike;
  wipeFiles: () => Promise<void> | void;
}): Promise<DeleteEverythingResult> {
  const payload = emptyPayload();
  restoreAll(args.db, payload);
  await args.wipeFiles();

  return { clearedTables: Object.keys(payload.counts).length, wiped: true };
}

export interface ActivityRow {
  id: string;
  providerLabel: string;
  sentLabel: string;
  sizeLabel: string;
}

/**
 * The AI activity screen reads rows, not transcripts: the log has no column that could hold one, and
 * this mapper is where that stays true.
 */
export function toActivityRows(
  entries: readonly AiLogEntry[],
  t: (key: string, params?: Record<string, string | number>) => string,
): ActivityRow[] {
  return entries.map((entry) => ({
    id: entry.id,
    providerLabel: entry.provider,
    sentLabel: new Date(entry.sentAt).toISOString().replace('T', ' ').slice(0, 16),
    sizeLabel: t('settings.activity.chars', { count: entry.charsSent }),
  }));
}
