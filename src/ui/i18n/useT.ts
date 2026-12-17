import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';

import { setActiveLocale, translate, type Locale } from './translate';

export type { Locale };

/**
 * The locale the app is showing.
 *
 * A context rather than a prop drilled through every screen: the value is genuinely global, and a screen
 * that had to be told its language would eventually be told the wrong one. Screens keep calling `useT()`
 * with no argument and get whatever the provider holds.
 */
const LocaleContext = createContext<Locale>('en');

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  // Non-React callers - the runtime graph the check-in sheet is built from - read this instead of a hook.
  setActiveLocale(locale);
  return createElement(LocaleContext.Provider, { value: locale }, children);
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/**
 * Translation hook. Returns a function (key, vars?) -> string.
 *
 * Missing keys throw in dev so no user-facing string can be invented inline. Pass a locale explicitly only
 * when translating something other than the current one (a preview, an export).
 */
export function useT(explicit?: Locale) {
  const current = useLocale();
  const locale = explicit ?? current;
  return useMemo(
    () => (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
    [locale],
  );
}

