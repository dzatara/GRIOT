import en from '../../../design/copy/en.json';
import fr from '../../../design/copy/fr.json';

export type Locale = 'en' | 'fr';

/**
 * Translation as a plain function, so it can be used outside React.
 *
 * The check-in sheet is built by a runtime graph, not a component tree, so it cannot call a hook to get its
 * strings - and for a while it did the lazy thing: `t: (key) => key`, which renders "checkin.typeInstead"
 * on screen. The phone found it. This module is the one place a key becomes words, and both the hook and the
 * runtime use it.
 */

const packs: Record<Locale, unknown> = { en, fr };

function lookup(pack: unknown, key: string): string | undefined {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, pack) as string | undefined;
}

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const raw = lookup(packs[locale], key) ?? lookup(packs.en, key);

  // Missing keys throw: no user-facing string may be invented at the call site. A fallback to the key
  // itself is what made the placeholder translator look fine in review and wrong on the phone.
  if (typeof raw !== 'string') {
    throw new Error(`Missing translation key: ${key}`);
  }

  if (!vars) return raw;
  return raw.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(vars[name] ?? ''));
}

/** The locale the UI is currently in. Set by the provider; defaults to English before it mounts. */
let active: Locale = 'en';

export function setActiveLocale(locale: Locale): void {
  active = locale;
}

export function activeLocale(): Locale {
  return active;
}

/**
 * The translator the runtime hands to the feature layer.
 *
 * Unlike the hook, this cannot throw: it runs inside render paths that have no error boundary. A missing
 * key falls back to the key itself and is announced, so the defect is visible in logs rather than silently
 * swallowed - which is what the placeholder deserved but did not have.
 */
export function translateSafely(key: string, vars?: Record<string, string | number>): string {
  try {
    return translate(active, key, vars);
  } catch (cause) {
    console.warn('i18n: missing key', key, cause instanceof Error ? cause.message : cause);
    return key;
  }
}
