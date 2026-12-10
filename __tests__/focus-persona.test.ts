import { computeFocus, MIN_EVIDENCE, WINDOW_DAYS } from '../src/features/focus/persona';
import type { ItemKind } from '../src/contracts/common';

/**
 * T26: persona scoring. The failure mode worth guarding is a confident horoscope - announcing a focus from
 * two entries, or from a single stray one. These tests are mostly about when the app should say nothing.
 */

const NOW = Date.UTC(2026, 11, 9, 12);
const day = 86_400_000;
const items = (kind: ItemKind, count: number, ageDays = 0) =>
  Array.from({ length: count }, () => ({ kind, createdAt: NOW - ageDays * day }));

describe('it says nothing until the evidence earns it', () => {
  it('is mixed with no items at all', () => {
    const result = computeFocus([], NOW);
    expect(result.kind).toBe('mixed');
    if (result.kind === 'mixed') expect(result.reason).toBe('none');
  });

  it('is mixed when there are too few items to characterise anyone', () => {
    const result = computeFocus(items('task', MIN_EVIDENCE - 1), NOW);
    expect(result.kind).toBe('mixed');
    if (result.kind === 'mixed') expect(result.reason).toBe('thin');
  });

  it('ignores notes, dreams and thoughts - they describe a moment, not a life', () => {
    const result = computeFocus(
      [...items('note', 20), ...items('dream', 20), ...items('thought', 20), ...items('task', 6)],
      NOW,
    );
    expect(result.kind).toBe('focus');
    if (result.kind === 'focus') expect(result.focus).toBe('task');
    // The ignored kinds do not even appear as evidence.
    expect(result.evidence.map((row) => row.kind)).toEqual(['task']);
  });
});

describe('it names a focus when one kind dominates', () => {
  it('picks the dominant kind', () => {
    const result = computeFocus([...items('activity', 9), ...items('task', 2)], NOW);
    expect(result.kind).toBe('focus');
    if (result.kind === 'focus') expect(result.focus).toBe('activity');
  });

  it('prefers what is happening now over what used to happen', () => {
    // Twelve tasks a fortnight ago, six activities this week: the present wins.
    const result = computeFocus([...items('task', 12, WINDOW_DAYS - 1), ...items('activity', 6, 1)], NOW);
    expect(result.kind).toBe('focus');
    if (result.kind === 'focus') expect(result.focus).toBe('activity');
  });

  it('calls a close race a split, not a winner', () => {
    const result = computeFocus([...items('task', 6), ...items('activity', 6)], NOW);
    expect(result.kind).toBe('mixed');
    if (result.kind === 'mixed') expect(result.reason).toBe('split');
  });
});

describe('the window means old evidence stops counting', () => {
  it('ignores anything outside the fortnight', () => {
    const result = computeFocus([...items('activity', 30, WINDOW_DAYS + 5), ...items('task', 6)], NOW);
    expect(result.kind).toBe('focus');
    if (result.kind === 'focus') expect(result.focus).toBe('task');
  });

  it('is deterministic for the same input', () => {
    const input = [...items('win', 7), ...items('task', 3, 3)];
    expect(computeFocus(input, NOW)).toEqual(computeFocus(input, NOW));
  });
});
