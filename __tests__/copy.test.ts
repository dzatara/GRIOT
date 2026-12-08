import en from '../design/copy/en.json';
import fr from '../design/copy/fr.json';

/**
 * Copy dictionaries are addressed by dotted path ('entries.card.items'). A key stored
 * *literally containing a dot* flattens to the same string it is looked up by, so a
 * naive parity check between locales passes while every render throws
 * "Missing translation key". These assertions check the paths actually resolve.
 */
type Dict = { [key: string]: unknown };

const PACKS: Array<[string, Dict]> = [
  ['en', en as Dict],
  ['fr', fr as Dict],
];

function lookup(pack: Dict, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Dict)) {
      return (acc as Dict)[part];
    }
    return undefined;
  }, pack);
}

/** Leaf paths reached by dot-joining nested keys. */
function leafPaths(node: Dict, prefix = ''): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? leafPaths(value as Dict, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

/** Keys *as stored*, so a dotted literal key can be detected. */
function storedKeys(node: Dict, prefix = ''): string[] {
  return Object.entries(node).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? storedKeys(value as Dict, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('copy dictionaries', () => {
  it('stores no key that itself contains a dot', () => {
    for (const [locale, pack] of PACKS) {
      for (const stored of storedKeys(pack)) {
        const segment = stored.split('.').pop() ?? '';
        expect({ locale, stored, hasDot: segment.includes('.') }).toEqual({
          locale,
          stored,
          hasDot: false,
        });
      }
    }
  });

  it('resolves every leaf path in every locale', () => {
    for (const [locale, pack] of PACKS) {
      for (const path of leafPaths(pack)) {
        expect({ locale, path, value: typeof lookup(pack, path) }).toEqual({
          locale,
          path,
          value: 'string',
        });
      }
    }
  });

  it('has the same leaf paths in both locales', () => {
    const [enPaths, frPaths] = PACKS.map(([, pack]) => leafPaths(pack).sort());
    expect(frPaths).toEqual(enPaths);
  });

  it('inflects the singular and plural variants differently', () => {
    expect(lookup(en as Dict, 'entries.card.item_one')).toContain('item');
    expect(lookup(en as Dict, 'entries.card.item_other')).toContain('items');
    expect(lookup(en as Dict, 'entries.card.item_one')).not.toEqual(
      lookup(en as Dict, 'entries.card.item_other'),
    );
  });

  it('resolves every key the Entries screen calls', () => {
    const used = [
      'entries.title',
      'entries.empty.title',
      'entries.empty.body',
      'entries.card.item_one',
      'entries.card.item_other',
      'entries.card.photo_one',
      'entries.card.photo_other',
      'entries.a11y.card',
      'entries.a11y.audio',
    ];
    for (const [locale, pack] of PACKS) {
      for (const key of used) {
        expect({ locale, key, value: typeof lookup(pack, key) }).toEqual({
          locale,
          key,
          value: 'string',
        });
      }
    }
  });
});
