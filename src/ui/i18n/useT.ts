import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';

import en from '../../../design/copy/en.json';
import fr from '../../../design/copy/fr.json';

export type Locale = 'en' | 'fr';

const packs = { en, fr } as const;

function lookup(pack: unknown, key: string): string | undefined {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, pack) as string | undefined;
}

/**
 * The locale the app is showing.
 *
 * A context rather than a prop drilled through every screen: the value is genuinely global, and a screen
 * that had to be told its language would eventually be told the wrong one. Screens keep calling `useT()`
 * with no argument and get whatever the provider holds.
 */
const LocaleContext = createContext<Locale>('en');

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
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
  return useMemo(() => translate(locale), [locale]);
}

function translate(locale: Locale) {
  const pack = packs[locale];
  return (key: string, vars?: Record<string, string | number>): string => {
    const raw = lookup(pack, key);
    if (typeof raw !== 'string') {
      throw new Error(`Missing translation key: ${key}`);
    }
    if (!vars) return raw;
    return raw.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(vars[name] ?? ''));
  };
}
