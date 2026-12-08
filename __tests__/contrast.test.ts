import { tokens } from '../src/ui/tokens.generated';

/**
 * Contrast floor, asserted rather than eyeballed.
 *
 * "Verified in light and dark" is not a screenshot — it is a ratio. Tertiary text in this
 * design carries real information (day labels, counts, placeholders), so it is held to the
 * normal-text floor, not the large-text one.
 */
type Hex = string;

function luminance(hex: Hex): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: Hex, b: Hex): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const TEXT_PAIRS: Array<[keyof typeof tokens.color.light, keyof typeof tokens.color.light]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['textSecondary', 'surface'],
  ['textSecondary', 'bg'],
  ['textTertiary', 'surface'],
  ['textTertiary', 'bg'],
  ['accent', 'surface'],
  ['accent', 'bg'],
  ['onAccent', 'accent'],
];

describe('colour contrast', () => {
  for (const scheme of ['light', 'dark'] as const) {
    describe(scheme, () => {
      for (const [fg, bg] of TEXT_PAIRS) {
        it(`${fg} on ${bg} meets 4.5:1 (WCAG AA, normal text)`, () => {
          const ratio = contrast(tokens.color[scheme][fg], tokens.color[scheme][bg]);
          if (ratio < 4.5) {
            throw new Error(`${scheme}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, below 4.5:1`);
          }
          expect(ratio).toBeGreaterThanOrEqual(4.5);
        });
      }

      it('recording meets 3:1 as a graphical object', () => {
        expect(contrast(tokens.color[scheme].recording, tokens.color[scheme].surface)).toBeGreaterThanOrEqual(3);
      });

      it('keeps body text well clear of the floor', () => {
        expect(contrast(tokens.color[scheme].text, tokens.color[scheme].bg)).toBeGreaterThanOrEqual(12);
      });
    });
  }
});
