import type { ItemKind } from '../../contracts/common';

/**
 * The organiser contract, as specified: an engine turns a transcript into items.
 *
 * Everything crossing this boundary is validated — an engine is the one place in the app where
 * something probabilistic produces structured data, so "it returned JSON" is not the same as "it
 * returned our shape".
 */
export type OrganiseInput = {
  text: string;
  kind: 'morning' | 'evening' | 'note';
  locale: 'en' | 'fr';
  timezone: string;
  todayISO: string;
};

export type OrganiseItem = {
  kind: ItemKind;
  title: string;
  /** Minutes from midnight in the user's day, when a time was said. */
  start: number | null;
  duration_min: number | null;
  amount: number | null;
  currency: string | null;
  tags: string[];
  confidence: number;
  /** The words this item came from, so a correction can be traced. */
  source_span: string;
};

export type OrganiseResult = {
  items: OrganiseItem[];
  mood_words: string[];
  summary: string;
  engine: 'basic' | 'cloud' | 'own';
  /**
   * True when this is a placeholder: the engine failed and the transcript was kept as one note.
   * The chain uses it to try the next engine instead of accepting a degraded answer.
   */
  degraded?: boolean;
};

export interface AIEngine {
  id: 'basic' | 'cloud' | 'own';
  organise(input: OrganiseInput): Promise<OrganiseResult>;
}

export const KINDS: readonly ItemKind[] = [
  'task',
  'activity',
  'thought',
  'idea',
  'dream',
  'expense',
  'win',
  'note',
] as const;
