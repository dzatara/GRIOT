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
 * Translation hook. Returns a function (key, vars?) -> string.
 * Missing keys throw in dev so no user-facing string can be invented inline.
 */
export function useT(locale: Locale = 'en') {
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
