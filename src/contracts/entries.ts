import type { ItemKind } from './common';

/** One photo or video attachment on a day. Present only when the day has media. */
export interface MediaRefVM {
  id: string;
  kind: 'photo' | 'video';
  /** Rendered size in points; the component reserves this space before load. */
  width: number;
  height: number;
  /** Local file uri. Empty in fixtures, so the block renders as a placeholder. */
  uri?: string;
}

export interface EntryCardVM {
  id: string;
  /** Day label: 'Today', 'Yesterday', or a weekday. */
  dayLabel: string;
  /** Hero numeral: the day of the month, e.g. '24'. */
  dateNumber: string;
  /** Short month label under the numeral, e.g. 'DEC'. */
  monthLabel: string;
  /** Creation time of the day's entry, e.g. '4:10am'. */
  createdTimeLabel: string;
  /** One entry's own words, single line. Never a generated summary. */
  preview: string;
  /**
   * The card's subtext: what is inside this day, as tags. Item kinds first, then the media it carries
   * (audio, photo, video), deduplicated and capped for the space available. Derived from the entry's own
   * records - never a generated summary.
   */
  tagLabels: string[];
  hasAudio: boolean;
  itemCount: number;
  media: MediaRefVM[];
  /** Number of further photos not shown in the card. */
  moreMedia: number;
  isToday: boolean;
  /** First card of the list renders full width, per the adopted card system. */
  isFeature: boolean;
}

/** The month grid. A dot, not a heatmap: "there is something here". */
export interface CalendarMonthVM {
  label: string;
  days: Array<{ date: string; day: number; hasEntries: boolean }>;
  selectedDate: string | null;
}

export interface EntriesVM {
  title: string;
  searchPlaceholder: string;
  cards: EntryCardVM[];
  emptyTitle: string;
  emptyBody: string;
  itemsLabel: string;
  photosLabel: string;
  status: 'loading' | 'ready' | 'error';
  errorMessage?: string;
  /**
   * Days is the masonry; Calendar is the same data as a month grid. One screen, two layouts — Archive
   * was a second screen that began with the same search bar, which asked the user to choose between
   * two identical doors.
   */
  activeTab: 'days' | 'calendar';
  daysTabLabel: string;
  calendarTabLabel: string;
  month: CalendarMonthVM;
  /** null means every kind. */
  filterKind: ItemKind | null;
  filterLabel: string;
  exportLabel: string;
  hasMore: boolean;
}

export interface EntriesCommands {
  search(query: string): void;
  setTab(tab: 'days' | 'calendar'): void;
  selectDate(date: string): void;
  filterByKind(kind: ItemKind | null): void;
  exportEntries(): void;
  openDay(dayId: string): void;
  openMedia(mediaId: string): void;
  loadMore(): void;
  retry(): void;
  startRecording(): void;
}
