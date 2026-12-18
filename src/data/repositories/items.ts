import type { SqliteLike } from '../migrate';
import type { Importance, ItemKind, ItemRecord, ItemStatus, RepoDeps } from '../records';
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
  importance: number;
  created_at: number;
}

/** The CHECK lives here rather than in the schema: SQLite refuses a CHECK on ADD COLUMN. */
function clampImportance(value: number): Importance {
  if (value <= 0) return 0;
  if (value >= 2) return 2;
  return 1;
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
    importance: clampImportance(row.importance),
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
  importance?: Importance;
}

/** What a task's properties can be changed to. Absent means "leave it alone". */
export interface ItemPropertiesPatch {
  importance?: Importance;
  startMin?: number | null;
  durationMin?: number | null;
  /** Replaces the tag list inside the item's JSON extras. */
  tags?: string[];
  /** Moving a task to another day: it stops being carried and becomes that day's work. */
  dayId?: string;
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
  /** Change a task's own properties. One statement, one row, no cascade. */
  setProperties(id: string, patch: ItemPropertiesPatch): ItemRecord;
  /**
   * Open tasks from days before `dateISO`, oldest first, with the day they belong to.
   *
   * This is what makes a task carry: the row still lives on the day it was written, and Today asks for what
   * is still open rather than copying rows forward (a copy would fork the task's history on every day).
   */
  listOpenBefore(dateISO: string): (ItemRecord & { dayDate: string })[];
}

/** Extras are written by the organiser; an unreadable blob must not break an edit. */
function parseExtras(data: string | null): Record<string, unknown> {
  if (!data) return {};
  try {
    const parsed = JSON.parse(data) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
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
          importance: clampImportance(item.importance ?? 1),
          createdAt: deps.now(),
        };
        db.prepare(
          `INSERT INTO items
             (id, entry_id, day_id, kind, title, status, start_min, duration_min, confidence,
              planned_item_id, data, importance, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          record.importance,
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

    setProperties(id, patch) {
      const row = requireRow(id);

      if (patch.importance !== undefined) {
        db.prepare('UPDATE items SET importance = ? WHERE id = ?').run(clampImportance(patch.importance), id);
      }
      if (patch.startMin !== undefined) {
        db.prepare('UPDATE items SET start_min = ? WHERE id = ?').run(patch.startMin, id);
      }
      if (patch.durationMin !== undefined) {
        db.prepare('UPDATE items SET duration_min = ? WHERE id = ?').run(patch.durationMin, id);
      }
      if (patch.dayId !== undefined) {
        db.prepare('UPDATE items SET day_id = ? WHERE id = ?').run(patch.dayId, id);
      }
      if (patch.tags !== undefined) {
        // Tags live in the JSON extras; merge rather than replace the whole blob, which also holds the
        // amount, currency and source span the organiser wrote.
        const extras = parseExtras(row.data);
        const cleaned = patch.tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0);
        const next = { ...extras, tags: cleaned };
        db.prepare('UPDATE items SET data = ? WHERE id = ?').run(JSON.stringify(next), id);
      }

      return toItem(requireRow(id));
    },

    listOpenBefore(dateISO) {
      // Ordered by the day they were written, so the oldest promise is the first one you see.
      const rows = db
        .prepare(
          `SELECT items.*, days.date AS day_date
             FROM items
             JOIN days ON days.id = items.day_id
            WHERE items.kind = 'task'
              AND items.status IN ('planned','partial')
              AND days.date < ?
            ORDER BY days.date ASC, items.created_at ASC`,
        )
        .all(dateISO) as (ItemRow & { day_date: string })[];
      return rows.map((row) => ({ ...toItem(row), dayDate: row.day_date }));
    },
  };
}
