import type { ItemKind } from '../../contracts/common';

/**
 * What kind of thing an entry is, decided by the words in it.
 *
 * A day's entries are not all one sort of writing: one is a passing thought, one is an idea worth chasing, one
 * is a dream, one is a win. The check-in type ("morning", "quick") says when it was recorded and nothing about
 * what it holds, so the label under each entry comes from the entry itself.
 *
 * Keywords, not a model: this has to work offline, instantly, and the same way twice. Both languages are
 * scanned because an entry can be written in either regardless of the app's locale, and a word that is a key
 * for one category is not a key for another - the scores are compared, never combined.
 */

/** Weighted keys. A phrase is worth more than a single word because it is less likely to appear by accident. */
interface CategoryRule {
  kind: ItemKind;
  /** Multi-word phrases: strong evidence. */
  phrases: readonly string[];
  /** Single words: weak evidence, counted one each. */
  words: readonly string[];
}

const RULES: readonly CategoryRule[] = [
  {
    kind: 'dream',
    phrases: ['i dreamt', "i dreamed", 'had a dream', "j'ai rêvé", 'j ai reve', 'un rêve'],
    words: ['dream', 'dreamt', 'dreamed', 'nightmare', 'rêve', 'rêvé', 'reve', 'cauchemar'],
  },
  {
    kind: 'win',
    phrases: ['i finished', 'i shipped', "it's done", 'i finally', "j'ai terminé", 'enfin fini'],
    words: ['won', 'proud', 'achieved', 'shipped', 'gagné', 'gagne', 'fier', 'réussi', 'reussi'],
  },
  {
    kind: 'idea',
    phrases: ['what if', 'we could', 'maybe we should', 'idea for', 'et si', 'on pourrait'],
    words: ['idea', 'concept', 'idée', 'idee', 'brainwave'],
  },
  {
    kind: 'thought',
    phrases: ['i think', 'i feel', 'i wonder', 'i realised', 'i realized', 'je pense', "j'ai l'impression"],
    words: ['think', 'thinking', 'thought', 'wonder', 'wondering', 'feel', 'feeling', 'felt', 'pensé', 'pense', 'réfléchi', 'reflechi'],
  },
];

const PHRASE_WEIGHT = 3;
const WORD_WEIGHT = 1;

export interface EntryCategory {
  kind: ItemKind;
  /** Why: the words that decided it, so a surprising label can be explained rather than argued about. */
  matched: string[];
}

/**
 * Reads an entry and returns the strongest category.
 *
 * Ties resolve to `thought`: an entry that reads equally like an idea and a thought is, in practice, someone
 * thinking out loud. An entry with no keys at all is a `note` - it was written down, and saying more than that
 * would be inventing.
 */
export function categoriseEntry(text: string): EntryCategory {
  const haystack = ` ${text.toLowerCase().replace(/[’`]/g, "'")} `;
  if (haystack.trim() === '') return { kind: 'note', matched: [] };

  let best: EntryCategory = { kind: 'note', matched: [] };
  let bestScore = 0;

  for (const rule of RULES) {
    const matched: string[] = [];
    let score = 0;

    for (const phrase of rule.phrases) {
      if (haystack.includes(phrase)) {
        score += PHRASE_WEIGHT;
        matched.push(phrase);
      }
    }
    for (const word of rule.words) {
      // Whole words only: "idea" must not fire on "ideal", and "won" must not fire on "wonder".
      if (new RegExp(`(^|[^a-zà-ÿ])${word}([^a-zà-ÿ]|$)`, 'u').test(haystack)) {
        score += WORD_WEIGHT;
        matched.push(word);
      }
    }

    // Strictly greater: on a tie the earlier rule keeps it, and `thought` precedes `note` by construction.
    if (score > bestScore) {
      bestScore = score;
      best = { kind: rule.kind, matched };
    }
  }

  return best;
}
