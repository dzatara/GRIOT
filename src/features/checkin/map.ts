import type { CheckInItemVM } from '../../contracts/checkin';
import type { ItemRecord } from '../../data/records';

/**
 * Rows to contract. The only place a database record becomes something a screen can see, which is what
 * keeps `ItemRecord` (and its `plannedItemId`, `data` JSON and timestamps) out of the UI.
 */

const timeLabel = (startMin: number | null): string | undefined => {
  if (startMin === null) return undefined;
  const hours = Math.floor(startMin / 60);
  const minutes = startMin % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

/** Below this, the item is shown as uncertain rather than quietly presented as fact. */
export const LOW_CONFIDENCE = 0.6;

export function toCheckInItems(rows: ItemRecord[], t: (key: string) => string, limit = 4): CheckInItemVM[] {
  return rows.slice(0, limit).map((row) => ({
    id: row.id,
    title: row.title,
    kindLabel: t(`kind.${row.kind}`),
    timeLabel: timeLabel(row.startMin),
    lowConfidence: row.confidence < LOW_CONFIDENCE,
  }));
}
