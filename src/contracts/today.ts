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
}

export interface NextCheckInVM {
  type: CheckInType;
  timeLabel: string;
}

export interface TodayVM {
  dateLabel: string;
  greeting: string;
  plan: TimelineItemVM[];
  log: TimelineItemVM[];
  anytime: TimelineItemVM[];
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
  openEntry(id: string): void;
  refresh(): void;
}
