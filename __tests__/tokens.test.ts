import { tokens, type ThemeColor, type ColorScheme } from '../src/ui/tokens.generated';

/**
 * The token contract. Every screen in the app depends on these guarantees, so they
 * are asserted rather than assumed.
 */
describe('design tokens', () => {
  const lightKeys = Object.keys(tokens.color.light).sort();
  const darkKeys = Object.keys(tokens.color.dark).sort();

  it('defines the same colour roles in light and dark', () => {
    expect(darkKeys).toEqual(lightKeys);
  });

  it('defines every colour as a usable hex value', () => {
    for (const scheme of ['light', 'dark'] as ColorScheme[]) {
      for (const [role, value] of Object.entries(tokens.color[scheme])) {
        expect(value).toMatch(/^#[0-9A-Fa-f]{6}$/);
        expect(role.length).toBeGreaterThan(0);
      }
    }
  });

  it('keeps a monotonic spacing scale starting at zero', () => {
    expect(tokens.space[0]).toBe(0);
    const values = Object.values(tokens.space);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it('never sets body text below the readable minimum', () => {
    expect(tokens.type.body.size).toBeGreaterThanOrEqual(16);
    expect(tokens.type.caption.size).toBeGreaterThanOrEqual(12);
  });

  it('keeps touch targets at or above 44 points', () => {
    expect(tokens.size.touchTarget).toBeGreaterThanOrEqual(44);
  });

  it('exposes a width-agnostic colour type so both schemes share one signature', () => {
    const widen = (colour: ThemeColor): string => colour.text;
    expect(widen(tokens.color.light)).toBe(tokens.color.light.text);
    expect(widen(tokens.color.dark)).toBe(tokens.color.dark.text);
  });
});
