export type Locale = 'en' | 'fr';
export type CheckInType = 'morning' | 'evening' | 'quick';
export type ItemKind =
  | 'task' | 'activity' | 'thought' | 'idea' | 'dream' | 'expense' | 'win' | 'note';
export type ItemStatus = 'planned' | 'done' | 'partial' | 'skipped';

/** Display-ready label pair. The VM never carries raw database rows. */
export interface Labeled {
  label: string;
}

export interface ScreenState {
  status: 'loading' | 'error' | 'ready';
  errorMessage?: string;
}
