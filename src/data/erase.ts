import { Directory, Paths } from 'expo-file-system';

/**
 * Erasing the journal.
 *
 * Two things make a journal: the rows that describe it and the recordings behind those rows. Erasing means
 * both, or the promise on the confirmation screen is false — a "delete everything" that leaves audio in the
 * sandbox is the worst kind of lie, because it cannot be seen.
 *
 * Settings go too: the language, the privacy switch, the provider choice. After this the app is as it was on
 * first launch, which is what the button says.
 */

/** Every table the journal owns. Order matters only without FK enforcement, which is turned off here. */
const TABLES = [
  'entry_tags',
  'entry_media',
  'search_docs',
  'items',
  'entries',
  'jobs',
  'days',
  'ai_log',
  'settings',
  'tags',
] as const;

export interface ErasableDatabase {
  exec(sql: string): void;
}

/**
 * Empties every journal table.
 *
 * `PRAGMA foreign_keys` is switched off around the deletes because the tables reference each other and an
 * order that satisfies every constraint is a maintenance trap: one new table and the sequence is wrong. The
 * pragma is restored afterwards, and it is not a security decision — it is a bulk delete.
 *
 * The database file is left in place. Deleting it while the app holds it open is how a process ends up with a
 * working screen and no storage behind it.
 */
export function eraseJournalTables(db: ErasableDatabase): void {
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const table of TABLES) {
      // sql-interpolation-allow: the interpolated value is a table name from the frozen TABLES list above,
      // never user input, a parameter or a value. There is no such thing as a bound table name, and the
      // alternative - ten literal statements - drifts the moment a table is added.
      db.exec(`DELETE FROM ${table}`);
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

/**
 * Removes the recordings and their manifests.
 *
 * Best-effort by design: a file that cannot be deleted must not stop the rows from being erased, and the
 * caller still learns that something was left behind. It returns the number of paths that survived.
 */
export function eraseAudioFiles(subdirectory = 'audio'): number {
  try {
    const root = new Directory(Paths.document, subdirectory);
    if (!root.exists) return 0;
    root.delete();
    return 0;
  } catch {
    // One retry: a transient lock (a player still holding a file) is the usual cause, and a second attempt a
    // moment later usually succeeds. The count is honest either way.
    try {
      const root = new Directory(Paths.document, subdirectory);
      if (root.exists) root.delete();
      return 0;
    } catch {
      return 1;
    }
  }
}
