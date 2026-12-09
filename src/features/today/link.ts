import type { ItemKind } from '../../contracts/common';

/**
 * Plan vs log linking.
 *
 * A morning check-in writes a plan; an evening check-in reports what happened. Without a link the same
 * gym session is two unrelated rows, and the product cannot answer its own central question — did the
 * day match the plan?
 *
 * The rule is deliberately conservative: **a wrong link silently rewrites history**, so a missing link
 * (two visible rows, which a person can merge) is much cheaper than a false one. A pair needs the same
 * kind, a shared significant word, and either a matching time (within tolerance) or no time on one side
 * with exactly one candidate.
 */

export interface LinkableItem {
  id: string;
  kind: ItemKind;
  title: string;
  startMin: number | null;
  /** Set once the row is already attached to a plan item. */
  plannedItemId: string | null;
}

export interface Link {
  logId: string;
  plannedId: string;
  reason: 'time-and-title' | 'title-only';
}

/** Twenty minutes of slop: people say "at nine" for 09:05, and a recogniser rounds times. */
export const TIME_TOLERANCE_MIN = 20;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'about', 'from', 'that', 'this', 'was', 'were', 'had', 'has',
  'le', 'la', 'les', 'des', 'une', 'aux', 'avec', 'pour', 'dans', 'sur', 'est', 'etait',
]);

export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Meaningful words only: filler is dropped so "call about the quote" matches "call Kofi". */
export function significantWords(title: string): string[] {
  return fold(title)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}

function sharesWord(a: LinkableItem, b: LinkableItem): boolean {
  const left = new Set(significantWords(a.title));
  return significantWords(b.title).some((word) => left.has(word));
}

/**
 * The links worth making. Pure, so the rule can be tested without a database and replayed if it
 * changes; persisting them is the caller's job.
 */
export function planLogLinks(planned: LinkableItem[], logged: LinkableItem[]): Link[] {
  const candidates = planned.filter((item) => item.plannedItemId === null);

  // A planned item can be completed once. Two log rows pointing at the same plan double-count the day.
  const claimed = new Set<string>();

  const unlinkedLogs = logged
    .filter((item) => item.plannedItemId === null)
    .sort((a, b) => (a.startMin ?? Number.MAX_SAFE_INTEGER) - (b.startMin ?? Number.MAX_SAFE_INTEGER));

  const links: Link[] = [];

  for (const log of unlinkedLogs) {
    const matching = candidates.filter(
      (plan) => plan.kind === log.kind && !claimed.has(plan.id) && sharesWord(plan, log),
    );
    if (matching.length === 0) continue;

    const timed = matching.filter(
      (plan) =>
        plan.startMin !== null &&
        log.startMin !== null &&
        Math.abs(plan.startMin - log.startMin) <= TIME_TOLERANCE_MIN,
    );

    if (timed.length > 0) {
      const closest = timed.reduce((best, plan) =>
        Math.abs(plan.startMin! - log.startMin!) < Math.abs(best.startMin! - log.startMin!) ? plan : best,
      );
      claimed.add(closest.id);
      links.push({ logId: log.id, plannedId: closest.id, reason: 'time-and-title' });
      continue;
    }

    // Both sides have times that disagree: the plan said 18:00 and it happened at 09:00. That is not
    // the same thing, and linking it would quietly rewrite the plan.
    const bothTimed = matching.every((plan) => plan.startMin !== null) && log.startMin !== null;
    if (bothTimed) continue;

    // One side has no time at all and there is exactly one plausible row: the title is the evidence.
    if (matching.length === 1) {
      claimed.add(matching[0]!.id);
      links.push({ logId: log.id, plannedId: matching[0]!.id, reason: 'title-only' });
    }
  }

  return links;
}
