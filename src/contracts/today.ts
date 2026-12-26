import type { ItemKind, ItemStatus, CheckInType } from './common';

export interface TimelineItemVM {
  id: string;
  title: string;
  kind: ItemKind;
  kindLabel: string;
  status: ItemStatus;
  statusLabel: string;
  startLabel?: string;
  durationLabel?: string;
  lowConfidence: boolean;
  complete: boolean;
  /** True when the item was phrased as a reminder ("remind me", "don't forget"). */
  reminder: boolean;
  /** 0 low, 1 normal, 2 high. Absent means normal. */
  importance?: 0 | 1 | 2;
  /**
   * Set when the task was written on an earlier day and is still open. The row keeps living on its own day;
   * Today shows it because a promise that quietly disappeared at midnight is worse than one that nags.
   */
  carriedFrom?: string | null;
}

export interface NextCheckInVM {
  type: CheckInType;
  timeLabel: string;
}

/**
 * One check-in of the day, as a row beneath the tasks.
 *
 * Distinct from TimelineItemVM on purpose: an item is something the day contained (a task, an idea), an
 * activity is the record itself - the recording or typed note it came from. A check-in that produced no
 * items still happened, and Today has to show that it did.
 */
export interface TodayActivityVM {
  id: string;
  /** When it was recorded, e.g. '20:27'. */
  timeLabel: string;
  /** Its own first line, never a generated summary. Empty when the entry has no words yet. */
  preview: string;
  /**
   * Everything the entry says. Journal entries are long, and the row is an accordion: the preview is what
   * shows while collapsed, and this is what opens. Truncating here would be a storage decision made in a
   * view-model, which is the wrong place for it.
   */
  body: string;
  /**
   * What kind of writing the entry holds - Thought, Idea, Dream, Win, Note - read from its keywords. The
   * check-in type said when it was recorded, which is not what a person wants under the words.
   */
  categoryLabel: string;
  /** True when the words are still pending (queued transcription), so the row can say so. */
  pending: boolean;
}

export interface TodayVM {
  dateLabel: string;
  greeting: string;
  plan: TimelineItemVM[];
  /** Open tasks from earlier days, oldest first. */
  carried: TimelineItemVM[];
  carriedLabel: string;
  log: TimelineItemVM[];
  anytime: TimelineItemVM[];
  /** The day's check-ins, newest first. Empty when the day has none. */
  activities: TodayActivityVM[];
  activitiesLabel: string;
  nextCheckIn?: NextCheckInVM;
  emptyTitle: string;
  emptyBody: string;
  emptyAction: string;
  recordLabel: string;
  isRefreshing: boolean;
}

export interface TodayCommands {
  startCheckIn(type: CheckInType): void;
  setItemStatus(id: string, status: ItemStatus): void;
  /** Removes one item for good. The swipe offers it, so the sheet it replaces never had to ask. */
  deleteItem(id: string): void;
  openEntry(id: string): void;
  refresh(): void;
}
