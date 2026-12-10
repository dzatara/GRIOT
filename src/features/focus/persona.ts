import type { ItemKind } from '../../contracts/common';

/**
 * "Your focus" — the persona line.
 *
 * The claim this makes has to be earned: a journal that announces "You are a builder" after two entries is
 * a horoscope. So the rule is deliberately shy. It needs recent evidence, it ignores kinds that cannot
 * carry a focus (a note, a stray dream), and it says "Mixed" rather than guessing when the evidence is thin
 * or split.
 *
 * Recent items weigh more than old ones, because a focus is a present-tense claim, not a lifetime average.
 */

export interface FocusItem {
  kind: ItemKind;
  createdAt: number;
}

export interface FocusEvidence {
  kind: ItemKind;
  /** Weighted count, rounded for display. */
  score: number;
}

export type FocusResult =
  | { kind: 'mixed'; reason: 'none' | 'thin' | 'split'; total: number; evidence: FocusEvidence[] }
  | { kind: 'focus'; focus: ItemKind; total: number; evidence: FocusEvidence[] };

/** A fortnight is long enough to show a pattern, short enough to follow a change. */
export const WINDOW_DAYS = 14;
/** Below this many items the app has no business characterising anyone. */
export const MIN_EVIDENCE = 5;
/** Two kinds within this share of each other are a tie, not a focus. */
export const TIE_MARGIN = 0.2;

/** Kinds that describe a mood or a fragment rather than what someone spends their days on. */
const IGNORED: ReadonlySet<ItemKind> = new Set<ItemKind>(['note', 'dream', 'thought']);

const DAY_MS = 86_400_000;

export function computeFocus(items: readonly FocusItem[], now: number): FocusResult {
  const windowStart = now - WINDOW_DAYS * DAY_MS;

  const scores = new Map<ItemKind, number>();
  for (const item of items) {
    if (item.createdAt < windowStart || item.createdAt > now) continue;
    if (IGNORED.has(item.kind)) continue;

    // Linear recency weight: today counts 1.0, two weeks ago counts ~0. A focus is about now.
    const age = (now - item.createdAt) / (WINDOW_DAYS * DAY_MS);
    const weight = Math.max(0, 1 - age);
    scores.set(item.kind, (scores.get(item.kind) ?? 0) + weight);
  }

  const evidence = [...scores.entries()]
    .map(([kind, score]) => ({ kind, score: Math.round(score * 10) / 10 }))
    .sort((a, b) => b.score - a.score);

  const total = evidence.reduce((sum, row) => sum + row.score, 0);

  if (evidence.length === 0) return { kind: 'mixed', reason: 'none', total: 0, evidence };
  if (total < MIN_EVIDENCE) return { kind: 'mixed', reason: 'thin', total, evidence };

  const [first, second] = evidence;
  if (!first) return { kind: 'mixed', reason: 'none', total, evidence };

  if (second && second.score >= first.score * (1 - TIE_MARGIN)) {
    return { kind: 'mixed', reason: 'split', total, evidence };
  }

  return { kind: 'focus', focus: first.kind, total, evidence };
}
