import type { SqliteLike } from '../migrate';
import type { RepoDeps } from '../records';
import { defaultDeps } from './deps';

export interface SettingsRepo {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  all(): Record<string, string>;
  getBoolean(key: string, fallback: boolean): boolean;
  getNumber(key: string, fallback: number): number;
}

export function createSettingsRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): SettingsRepo {
  return {
    get(key) {
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
        | { value: string }
        | undefined;
      return row ? row.value : null;
    },

    set(key, value) {
      db.prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).run(key, value, deps.now());
    },

    remove(key) {
      db.prepare('DELETE FROM settings WHERE key = ?').run(key);
    },

    all() {
      const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
        key: string;
        value: string;
      }>;
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },

    getBoolean(key, fallback) {
      const raw = this.get(key);
      if (raw === null) return fallback;
      return raw === 'true' || raw === '1';
    },

    getNumber(key, fallback) {
      const raw = this.get(key);
      if (raw === null) return fallback;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : fallback;
    },
  };
}
