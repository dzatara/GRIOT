/**
 * Row shapes returned by the data layer.
 *
 * Deliberately separate from `src/contracts`: those are view models with display strings
 * already resolved, these are storage rows with raw values. Keeping them apart is what stops
 * a screen from quietly depending on a column name.
 */
export type EntryType = 'morning' | 'evening' | 'quick';
export type EntryStatus = 'recorded' | 'transcribed' | 'organised' | 'reviewed' | 'failed';
export type TranscriptSource = 'speech' | 'typed';
export type ItemKind = 'task' | 'activity' | 'thought' | 'idea' | 'dream' | 'expense' | 'win' | 'note';
export type ItemStatus = 'planned' | 'done' | 'partial' | 'skipped';

export interface DayRecord {
  id: string;
  date: string;
  createdAt: number;
}

export interface EntryRecord {
  id: string;
  dayId: string;
  type: EntryType;
  status: EntryStatus;
  rawText: string | null;
  transcript: string | null;
  transcriptSource: TranscriptSource | null;
  audioPath: string | null;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface ItemRecord {
  id: string;
  entryId: string;
  dayId: string;
  kind: ItemKind;
  title: string;
  status: ItemStatus;
  startMin: number | null;
  durationMin: number | null;
  /** 0 low, 1 normal, 2 high. A column rather than JSON extras, so Today can sort and colour by it. */
  importance: Importance;
  confidence: number;
  plannedItemId: string | null;
  data: string | null;
  createdAt: number;
}

/** Three levels, not five: a five-point scale invites a decision nobody can make consistently. */
export type Importance = 0 | 1 | 2;

export interface TagRecord {
  id: string;
  name: string;
}

export interface RepoDeps {
  now(): number;
  newId(): string;
}
