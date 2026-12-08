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
  /** Day label: 'Today', 'Yesterday', or a formatted date. */
  dayLabel: string;
  /** Date number or short date shown top-right. */
  dateLabel: string;
  /** One entry's own words, trimmed to three lines. Never a generated summary. */
  preview: string;
  /** Up to two kind labels for the footer chips. */
  kindLabels: string[];
  hasAudio: boolean;
  itemCount: number;
  media: MediaRefVM[];
  /** Number of further photos not shown in the card. */
  moreMedia: number;
  isToday: boolean;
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
  hasMore: boolean;
}

export interface EntriesCommands {
  search(query: string): void;
  openDay(dayId: string): void;
  openMedia(mediaId: string): void;
  loadMore(): void;
  retry(): void;
  startRecording(): void;
}
