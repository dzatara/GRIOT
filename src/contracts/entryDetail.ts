import type { TimelineItemVM } from './today';

export interface EntryMediaVM {
  id: string;
  kind: 'photo' | 'audio';
  /** Already a human label: "2 photos", "Recording 0:38". */
  label: string;
  /** Only photos: the thumbnail's URI, resolved by the shell so the screen imports no file system. */
  uri?: string;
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
  addPhotoLabel: string;
  emptyTitle: string;
  emptyBody: string;
  status: 'loading' | 'ready' | 'error';
}

export interface EntryDetailCommands {
  play(): void;
  pause(): void;
  /** Takes a photo from the library or the camera and attaches it to this entry. */
  addPhoto(source: 'library' | 'camera'): void;
  exportEntry(): void;
  remove(): void;
  retry(): void;
}
