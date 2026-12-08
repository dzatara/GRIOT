import { createContext, useContext, useMemo, type ReactNode } from 'react';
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

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

export function ThemeProvider(props: { scheme: ColorScheme; children: ReactNode }) {
  const value = useMemo<Theme>(
    () => ({
      color: tokens.color[props.scheme],
      space: tokens.space,
      radius: tokens.radius,
      type: tokens.type,
      motion: tokens.motion,
      sheet: tokens.sheet,
      size: tokens.size,
      opacity: tokens.opacity,
      scheme: props.scheme,
    }),
    [props.scheme],
  );
  return <ThemeContext.Provider value={value}>{props.children}</ThemeContext.Provider>;
}
