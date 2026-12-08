/**
 * Migration runner.
 *
 * Takes the smallest possible database surface — `exec` and `prepare` — so the same runner
 * drives node:sqlite in tests and expo-sqlite on device. The cipher is a property of the
 * driver, not of this code (see design/decisions/encryption.md).
 *
 * Version tracking uses `PRAGMA user_version`, which travels inside the database file and
 * survives backup and restore without a bookkeeping table.
 */
import { MIGRATIONS, type Migration } from './sql/migrations';

export interface Statement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

export interface SqliteLike {
  exec(sql: string): void;
  prepare(sql: string): Statement;
}

/**
 * The migration list is validated at module load, not only in the test suite: a merge that
 * duplicates or reorders a version should fail loudly the moment the app boots, because by
 * then it is already too late to notice it in review.
 */
function validateMigrations(list: readonly Migration[]): void {
  const seen = new Set<number>();
  let previous = 0;
  for (const migration of list) {
    if (!Number.isInteger(migration.version) || migration.version < 1) {
      throw new Error(`Migration version must be a positive integer: ${String(migration.version)}`);
    }
    if (seen.has(migration.version)) {
      throw new Error(`Duplicate migration version ${migration.version} (${migration.name})`);
    }
    if (migration.version <= previous) {
      throw new Error(
        `Migrations must ascend by version: ${migration.name} (v${migration.version}) follows v${previous}`,
      );
    }
    seen.add(migration.version);
    previous = migration.version;
  }
}

validateMigrations(MIGRATIONS);

export const LATEST_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0);

export function currentVersion(db: SqliteLike): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined;
  return row?.user_version ?? 0;
}

export interface ApplyOptions {
  /** Stop after this version. Used by tests to simulate an older installed app. */
  target?: number;
}

export function applyMigrations(db: SqliteLike, options: ApplyOptions = {}): number {
  const target = options.target ?? LATEST_VERSION;
  if (!Number.isInteger(target) || target < 0) {
    throw new Error(`Migration target must be a non-negative integer, got ${String(target)}`);
  }

  const from = currentVersion(db);
  if (from > LATEST_VERSION) {
    throw new Error(
      `Database is newer than this build: schema v${from}, code knows v${LATEST_VERSION}. ` +
        'Refusing to downgrade and risk data loss. Update the app.',
    );
  }

  const pending = MIGRATIONS.filter((m) => m.version > from && m.version <= target).sort(
    (a, b) => a.version - b.version,
  );

  if (pending.length === 0) return from;

  for (const migration of pending) {
    applyOne(db, migration);
  }

  const applied = currentVersion(db);
  if (applied !== target && target === LATEST_VERSION) {
    throw new Error(`Migrations finished at v${applied}, expected v${target}`);
  }
  return applied;
}

function applyOne(db: SqliteLike, migration: Migration): void {
  db.exec('BEGIN');
  try {
    for (const statement of migration.statements) {
      db.exec(statement);
    }
    // A PRAGMA cannot take a bound parameter. The value is an integer literal from our own
    // migrations array, re-checked by assertVersion() on the way in.
    // sql-interpolation-allow: guarded integer from source, never user input
    db.exec(`PRAGMA user_version = ${assertVersion(migration.version)}`);
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // A failed statement can close the transaction already; the original error is the news.
    }
    throw new Error(
      `Migration v${migration.version} (${migration.name}) failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function assertVersion(version: number): number {
  if (!Number.isInteger(version) || version < 1) {
    throw new Error(`Refusing to write a non-integer schema version: ${String(version)}`);
  }
  return version;
}
