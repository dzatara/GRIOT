import type { ItemKind } from './common';

export interface ArchiveRowVM {
  id: string;
  dateLabel: string;
  firstLine: string;
  kindLabels: string[];
}

export interface ArchiveVM {
  title: string;
  listTabLabel: string;
  calendarTabLabel: string;
  searchPlaceholder: string;
  rows: ArchiveRowVM[];
  emptyTitle: string;
  emptyBody: string;
  activeTab: 'list' | 'calendar';
  status: 'loading' | 'ready' | 'error';
  hasMore: boolean;
}

export interface ArchiveCommands {
  setTab(tab: 'list' | 'calendar'): void;
  search(query: string): void;
  filterByKind(kind: ItemKind | null): void;
  openEntry(id: string): void;
  loadMore(): void;
}
