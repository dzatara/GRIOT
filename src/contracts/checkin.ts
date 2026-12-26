import type { CheckInType } from './common';

export type CheckInPhase = 'ready' | 'recording' | 'processing' | 'typing' | 'review' | 'saved' | 'error';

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
  typedPlaceholder: string;
  submitLabel: string;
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
  /**
   * Set when part of the recording could not be transcribed, so the screen can say the transcript is
   * partial instead of letting a gap pass as a complete entry.
   */
  partialLabel?: string;
  /**
   * Why the last attempt failed, in the engine's own terms. The sheet used to show a fixed line about the
   * words being saved, which was both vague and untrue when nothing had been transcribed; a person
   * reporting a problem needs the reason, and so does anyone reading a bug report.
   */
  errorMessage?: string;
  canSave: boolean;
}

export interface CheckInCommands {
  startRecording(): void;
  stopRecording(): void;
  pauseRecording(): void;
  resumeRecording(): void;
  typeInstead(): void;
  /** Files a typed check-in. The words are the entry; there is no audio behind them. */
  submitText(text: string): void;
  save(): void;
  openFullReview(): void;
  dismiss(): void;
  resumeDraft(): void;
}
