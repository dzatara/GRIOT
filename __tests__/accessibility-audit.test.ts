import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Every tappable thing is named, and nothing opts out of the system font size.
 *
 * This is a source rule rather than a rendered-tree rule on purpose: a rendered audit only sees the states
 * a test happens to render, while the gap that matters - a control with no label in one branch - lives in
 * the file. The scan reads each `<Pressable`/`<TextInput` tag with a brace-aware scanner, because a naive
 * regex stops at the first `>` and happily "passes" a tag it never finished reading.
 */

const ROOT = join(__dirname, '..', 'src', 'ui');
const TAGS = ['Pressable', 'TextInput', 'TouchableOpacity'];
const NAMING = ['accessibilityLabel', 'accessibilityRole', 'accessibilityHint', 'aria-label'];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return walk(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

/** Reads one JSX opening tag, respecting braces and quotes, so `onPress={() => x}` cannot end it. */
function openingTags(source: string, name: string): { attributes: string; line: number }[] {
  const found: { attributes: string; line: number }[] = [];
  const pattern = new RegExp(`<${name}\\b`, 'g');

  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    let index = match.index + match[0].length;
    let depth = 0;
    let quote: string | null = null;
    const start = index;

    while (index < source.length) {
      const char = source[index];
      if (quote) {
        if (char === quote && source[index - 1] !== '\\') quote = null;
      } else if (char === '"' || char === "'" || char === '`') {
        quote = char;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth = Math.max(0, depth - 1);
      } else if (char === '>' && depth === 0) {
        break;
      }
      index += 1;
    }

    found.push({
      attributes: source.slice(start, index),
      line: source.slice(0, match.index).split('\n').length,
    });
  }

  return found;
}

describe('accessibility rules the UI must keep', () => {
  const files = walk(ROOT);

  it('finds the screens and components it is supposed to audit', () => {
    // A silent zero would mean the walk broke, not that the UI is perfect.
    expect(files.length).toBeGreaterThan(30);
  });

  it('names every interactive element', () => {
    const unnamed: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const tag of TAGS) {
        for (const { attributes, line } of openingTags(source, tag)) {
          if (!NAMING.some((key) => attributes.includes(key))) {
            unnamed.push(`${file.replace(ROOT, 'src/ui')}:${line} <${tag}>`);
          }
        }
      }
    }

    expect(unnamed).toEqual([]);
  });

  it('never opts text out of the system font size', () => {
    const offenders = files.filter((file) => /allowFontScaling=\{?false/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('keeps every button at least 44pt tall in the token set', () => {
    const tokens = JSON.parse(readFileSync(join(__dirname, '..', 'design', 'tokens.json'), 'utf8'));
    expect(tokens.size.touchTarget).toBeGreaterThanOrEqual(44);
  });
});
