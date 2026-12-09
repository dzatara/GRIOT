import type { TimelineItemVM } from './today';

export interface EntryMediaVM {
  id: string;
  kind: 'photo' | 'audio';
  /** Already a human label: "2 photos", "Recording 0:38". */
  label: string;
}

export interface EntryDetailVM {
  id: string;
  dateLabel: string;
  title: string;
  transcriptLabel: string;
  transcript: string;
  itemsLabel: string;
  items: TimelineItemVM[];
  mediaLabel: string;
  media: EntryMediaVM[];
  tagsLabel: string;
  tags: string[];
  playLabel: string;
  pauseLabel: string;
  playing: boolean;
  exportLabel: string;
  deleteLabel: string;
  emptyTitle: string;
  emptyBody: string;
  status: 'loading' | 'ready' | 'error';
}

export interface EntryDetailCommands {
  play(): void;
  pause(): void;
  exportEntry(): void;
  remove(): void;
  retry(): void;
}
