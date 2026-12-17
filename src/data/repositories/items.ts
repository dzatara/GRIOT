import type { SqliteLike } from '../migrate';
import type { ItemKind, ItemRecord, ItemStatus, RepoDeps } from '../records';
import { defaultDeps } from './deps';

interface ItemRow {
  id: string;
  entry_id: string;
  day_id: string;
  kind: ItemKind;
  title: string;
  status: ItemStatus;
  start_min: number | null;
  duration_min: number | null;
  confidence: number;
  planned_item_id: string | null;
  data: string | null;
  created_at: number;
}

function toItem(row: ItemRow): ItemRecord {
  return {
    id: row.id,
    entryId: row.entry_id,
    dayId: row.day_id,
    kind: row.kind,
    title: row.title,
    status: row.status,
    startMin: row.start_min,
    durationMin: row.duration_min,
    confidence: row.confidence,
    plannedItemId: row.planned_item_id,
    data: row.data,
    createdAt: row.created_at,
  };
}

export interface NewItem {
  kind: ItemKind;
  title: string;
  status?: ItemStatus;
  startMin?: number | null;
  durationMin?: number | null;
  confidence?: number;
  plannedItemId?: string | null;
  data?: string | null;
}

export interface ItemsRepo {
  insertMany(entryId: string, dayId: string, items: NewItem[]): ItemRecord[];
  byId(id: string): ItemRecord | null;
  listByEntry(entryId: string): ItemRecord[];
  listByDay(dayId: string): ItemRecord[];
  setStatus(id: string, status: ItemStatus): ItemRecord;
  linkToPlanned(id: string, plannedItemId: string): ItemRecord;
  deleteByEntry(entryId: string): void;
  /** Hard delete of a single row. The swipe offers it; items carry no soft-delete column. */
  remove(id: string): void;
}

export function createItemsRepo(db: SqliteLike, deps: RepoDeps = defaultDeps): ItemsRepo {
  function requireRow(id: string): ItemRow {
    const row = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined;
    if (!row) throw new Error(`Item not found: ${id}`);
    return row;
  }

  return {
    insertMany(entryId, dayId, items) {
      const created: ItemRecord[] = [];
      for (const item of items) {
        const record: ItemRecord = {
          id: deps.newId(),
          entryId,
          dayId,
          kind: item.kind,
          title: item.title,
          status: item.status ?? 'planned',
          startMin: item.startMin ?? null,
          durationMin: item.durationMin ?? null,
          confidence: item.confidence ?? 1,
          plannedItemId: item.plannedItemId ?? null,
          data: item.data ?? null,
          createdAt: deps.now(),
        };
        db.prepare(
          `INSERT INTO items
             (id, entry_id, day_id, kind, title, status, start_min, duration_min, confidence,
              planned_item_id, data, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          record.id,
          record.entryId,
          record.dayId,
          record.kind,
          record.title,
          record.status,
          record.startMin,
          record.durationMin,
          record.confidence,
          record.plannedItemId,
          record.data,
          record.createdAt,
        );
        created.push(record);
      }
      return created;
    },

    byId(id) {
      const row = db.prepare('SELECT * FROM items WHERE id = ?').get(id) as ItemRow | undefined;
      return row ? toItem(row) : null;
    },

    listByEntry(entryId) {
      const rows = db
        .prepare('SELECT * FROM items WHERE entry_id = ? ORDER BY created_at ASC, rowid ASC')
        .all(entryId) as ItemRow[];
      return rows.map(toItem);
    },

    listByDay(dayId) {
      const rows = db
        .prepare('SELECT * FROM items WHERE day_id = ? ORDER BY created_at ASC, rowid ASC')
        .all(dayId) as ItemRow[];
      return rows.map(toItem);
    },

    setStatus(id, status) {
      requireRow(id);
      db.prepare('UPDATE items SET status = ? WHERE id = ?').run(status, id);
      return toItem(requireRow(id));
    },

    linkToPlanned(id, plannedItemId) {
      requireRow(id);
      db.prepare('UPDATE items SET planned_item_id = ? WHERE id = ?').run(plannedItemId, id);
      return toItem(requireRow(id));
    },

    deleteByEntry(entryId) {
      db.prepare('DELETE FROM items WHERE entry_id = ?').run(entryId);
    },
    remove(id) {
      // Parameterised, like every other statement here; the id comes from a row, not from input.
      db.prepare('DELETE FROM items WHERE id = ?').run(id);
    },
  };
}
