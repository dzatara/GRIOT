import type { SqliteLike } from '../migrate';
import type { DayRecord, RepoDeps } from '../records';
import { defaultDeps } from './deps';

interface DayRow {
  id: string;
  date: string;
  created_at: number;
}

function toDay(row: DayRow): DayRecord {
  return { id: row.id, date: row.date, createdAt: row.created_at };
}

export interface DaysRepo {
  getOrCreate(date: string): DayRecord;
  byId(id: string): DayRecord | null;
  byDate(date: string): DayRecord | null;
  recent(limit?: number): DayRecord[];
  count(): number;
}

export function createDaysRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): DaysRepo {
  return {
    getOrCreate(date) {
      const existing = db.prepare('SELECT * FROM days WHERE date = ?').get(date) as DayRow | undefined;
      if (existing) return toDay(existing);

      const record: DayRecord = { id: deps.newId(), date, createdAt: deps.now() };
      db.prepare('INSERT INTO days (id, date, created_at) VALUES (?, ?, ?)').run(
        record.id,
        record.date,
        record.createdAt,
      );
      return record;
    },

    byId(id) {
      const row = db.prepare('SELECT * FROM days WHERE id = ?').get(id) as DayRow | undefined;
      return row ? toDay(row) : null;
    },

    byDate(date) {
      const row = db.prepare('SELECT * FROM days WHERE date = ?').get(date) as DayRow | undefined;
      return row ? toDay(row) : null;
    },

    recent(limit = 30) {
      const rows = db
        .prepare('SELECT * FROM days ORDER BY date DESC LIMIT ?')
        .all(limit) as DayRow[];
      return rows.map(toDay);
    },

    count() {
      const row = db.prepare('SELECT COUNT(*) AS n FROM days').get() as { n: number };
      return row.n;
    },
  };
}
