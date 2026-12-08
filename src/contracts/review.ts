import type { ItemKind } from './common';

export interface ReviewRowVM {
  id: string;
  title: string;
  kind: ItemKind;
  kindLabel: string;
  startLabel?: string;
  durationLabel?: string;
  lowConfidence: boolean;
  editing: boolean;
}

export interface ReviewVM {
  title: string;
  transcriptLabel: string;
  transcript: string;
  transcriptEdited: boolean;
  itemsLabel: string;
  rows: ReviewRowVM[];
  saveLabel: string;
  editLaterLabel: string;
  emptyTitle: string;
  emptyBody: string;
  errorTitle?: string;
  errorBody?: string;
  autoSaveSeconds?: number;
  status: 'loading' | 'ready' | 'error';
}

export interface ReviewCommands {
  setTranscript(text: string): void;
  editRow(id: string): void;
  setRowTitle(id: string, title: string): void;
  setRowKind(id: string, kind: ItemKind): void;
  save(): void;
  editLater(): void;
  retry(): void;
}
