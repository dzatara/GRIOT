import type { CheckInType } from './common';

export type CheckInPhase = 'ready' | 'recording' | 'processing' | 'review' | 'saved' | 'error';

export interface CheckInItemVM {
  id: string;
  title: string;
  kindLabel: string;
  timeLabel?: string;
  lowConfidence: boolean;
}

export interface CheckInVM {
  type: CheckInType;
  phase: CheckInPhase;
  prompt: string;
  recordLabel: string;
  stopLabel: string;
  typeInsteadLabel: string;
  processingLabel: string;
  savedLabel: string;
  draftLabel: string;
  resumeLabel: string;
  sheetTitle: string;
  /** Live level, 0..1, one sample per animation frame window. */
  level: number;
  elapsedLabel: string;
  /** Up to four items shown in the quick review step. */
  items: CheckInItemVM[];
  canSave: boolean;
}

export interface CheckInCommands {
  startRecording(): void;
  stopRecording(): void;
  pauseRecording(): void;
  resumeRecording(): void;
  typeInstead(): void;
  save(): void;
  openFullReview(): void;
  dismiss(): void;
  resumeDraft(): void;
}
