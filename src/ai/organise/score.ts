import type { OrganiseItem } from './types';
import type { GoldenSample } from './golden';

/**
 * The scorer for T15's acceptance criterion.
 *
 * Deliberately blunt: a time block is correct when an item exists at the same start minute whose
 * title contains one of the expected keywords. No partial credit, no fuzzy "mostly right" — a
 * schedule that is 70% right is a schedule someone has to fix, and the point of the number is to
 * know how often that happens.
 */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export interface SampleScore {
  id: string;
  expected: number;
  correct: number;
  misses: string[];
}

export interface ScoreCard {
  expected: number;
  correct: number;
  accuracy: number;
  samples: SampleScore[];
}

export function scoreSample(sample: GoldenSample, items: OrganiseItem[]): SampleScore {
  let correct = 0;
  const misses: string[] = [];

  for (const block of sample.expected) {
    const hit = items.find(
      (item) =>
        item.start === block.start &&
        block.keywords.some((keyword) => fold(item.title).includes(fold(keyword))),
    );

    if (hit) {
      correct += 1;
    } else {
      const atStart = items.filter((item) => item.start === block.start);
      misses.push(
        `${block.start}:${block.keywords.join('|')} -> ${
          atStart.length ? atStart.map((item) => item.title).join(' / ') : 'no item at that time'
        }`,
      );
    }
  }

  return { id: sample.id, expected: sample.expected.length, correct, misses };
}

export function scoreSet(samples: GoldenSample[], itemsBySample: Map<string, OrganiseItem[]>): ScoreCard {
  const scores = samples.map((sample) => scoreSample(sample, itemsBySample.get(sample.id) ?? []));
  const expected = scores.reduce((sum, score) => sum + score.expected, 0);
  const correct = scores.reduce((sum, score) => sum + score.correct, 0);

  return {
    expected,
    correct,
    accuracy: expected === 0 ? 1 : correct / expected,
    samples: scores,
  };
}

/** Human-readable card, used by the test and by anyone who wants the number without the suite. */
export function formatScoreCard(label: string, card: ScoreCard): string {
  const lines = [`${label}: ${card.correct}/${card.expected} = ${(card.accuracy * 100).toFixed(1)}%`];
  for (const sample of card.samples) {
    if (sample.misses.length === 0) continue;
    for (const miss of sample.misses) lines.push(`  ${sample.id}: ${miss}`);
  }
  return lines.join('\n');
}
