/**
 * SQLite driver for the app runtime.
 *
 * Wraps expo-sqlite behind the same tiny surface the migration code and repositories use:
 * exec + prepare. The choice of driver is the only place encryption is decided, so an
 * encryption-capable driver (SQLCipher build) can replace this file without touching a
 * single query. See design/decisions/encryption.md — the switch is not made yet because the
 * T04 spike that picks the module is blocked on the native toolchain.
 *
 * Note: expo-sqlite in Expo Go is NOT encrypted. Nothing here should be described as
 * encrypted until the driver is swapped.
 */
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import type { SqliteLike, Statement } from '../migrate';

export interface DatabaseHandle extends SqliteLike {
  close(): void;
  /** True only when the underlying driver encrypts at rest. */
  readonly encrypted: boolean;
}

function wrap(db: SQLiteDatabase): DatabaseHandle {
  return {
    exec(sql: string) {
      db.execSync(sql);
    },
    prepare(sql: string) {
      // SDK 58 prepares statements for async use only; the sync shorthands take the SQL
      // directly. The interface stays the same for callers and for node:sqlite in tests.
      return {
        get: (...params: unknown[]) => db.getFirstSync(sql, ...(params as never[])),
        all: (...params: unknown[]) => db.getAllSync(sql, ...(params as never[])),
        run: (...params: unknown[]) => db.runSync(sql, ...(params as never[])),
      } satisfies Statement;
    },
    close() {
      db.closeSync();
    },
    encrypted: false,
  };
}

/** Opens (or creates) the app database. Returns a handle whose `encrypted` is honest. */
export function openDatabase(name = 'griot.db'): DatabaseHandle {
  const db = openDatabaseSync(name, { enableChangeListener: false });
  db.execSync('PRAGMA journal_mode = WAL');
  db.execSync('PRAGMA foreign_keys = ON');
  return wrap(db);
}
