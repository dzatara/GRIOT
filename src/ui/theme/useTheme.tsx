import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { tokens, type ColorScheme, type ThemeColor } from '../tokens.generated';

export type Theme = {
  color: ThemeColor;
  space: typeof tokens.space;
  radius: typeof tokens.radius;
  type: typeof tokens.type;
  motion: typeof tokens.motion;
  sheet: typeof tokens.sheet;
  size: typeof tokens.size;
  opacity: typeof tokens.opacity;
  scheme: ColorScheme;
};

const ThemeContext = createContext<Theme | null>(null);

/** 'system' follows the OS, which is the right default: a phone set to dark at night should
 * not flash white when the morning check-in opens. */
export type SchemePreference = ColorScheme | 'system';

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/** The scheme actually drawn, never the preference — use this for status bar decisions. */
export function useScheme(): ColorScheme {
  return useTheme().scheme;
}

export function ThemeProvider(props: { scheme?: SchemePreference; children: ReactNode }) {
  const system = useColorScheme();
  const preference = props.scheme ?? 'system';
  const resolved: ColorScheme =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<Theme>(
    () => ({
      color: tokens.color[resolved],
      space: tokens.space,
      radius: tokens.radius,
      type: tokens.type,
      motion: tokens.motion,
      sheet: tokens.sheet,
      size: tokens.size,
      opacity: tokens.opacity,
      scheme: resolved,
    }),
    [resolved],
  );
  return <ThemeContext.Provider value={value}>{props.children}</ThemeContext.Provider>;
}
