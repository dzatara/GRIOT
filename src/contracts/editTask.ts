import type { Importance } from '../data/records';

/**
 * The task properties sheet.
 *
 * A task's own facts - how important it is, how long it needs, what it is tagged with, and which day it
 * belongs to - belong to the task, not to the entry that produced it. The sheet edits those four things and
 * nothing else: renaming is a different act (it changes what the recording produced), and it stays out of a
 * properties sheet.
 */
export interface EditTaskVM {
  title: string;
  importance: Importance;
  importanceLabel: string;
  importanceOptions: { value: Importance; label: string }[];
  duration: number | null;
  durationLabel: string;
  /** Minutes offered as chips. Free text invites "45 minutes-ish", which is not a number. */
  durationOptions: number[];
  noneLabel: string;
  tags: string;
  tagsLabel: string;
  tagsPlaceholder: string;
  /** Says which day the task is on now, when it is not today. */
  carriedFrom: string | null;
  moveTodayLabel: string;
  moveTomorrowLabel: string;
  saveLabel: string;
  cancelLabel: string;
}

export interface EditTaskCommands {
  setImportance(value: Importance): void;
  setDuration(minutes: number | null): void;
  setTags(tags: string): void;
  /** Persist what is on screen. */
  save(): void;
  /** Move the task to another day: +0 today, +1 tomorrow. */
  moveTo(offsetDays: number): void;
  close(): void;
}

export const DURATION_OPTIONS = [15, 30, 60, 90] as const;
