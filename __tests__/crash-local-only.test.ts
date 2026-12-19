import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Crash reports stay on the device (P5, decided).
 *
 * The owner chose on-device only: a crash is written locally and leaves the phone only when a person taps
 * share. This test exists because that decision has no visible symptom — a later change could add a reporter
 * and nothing would look different until a journal had already been sent somewhere. A test is the only place
 * the promise can be checked without reading every file.
 */
const NETWORK = /\b(fetch|XMLHttpRequest|WebSocket|sentry|Sentry\.|bugsnag|crashlytics)\b/;

const CRASH_FILES = [
  'src/app/crashRecording.ts',
  'src/app/shareCrash.ts',
  'src/app/ErrorBoundary.tsx',
];

const DIAGNOSTICS_DIR = 'src/features/diagnostics';

/**
 * Comments are not calls. A doc comment that says "a one-time network fetch" describes a download the user
 * starts, and stripping comments is what keeps the test about behaviour rather than about vocabulary.
 */
function stripComments(source: string): string {
  // A line filter rather than a regex: comment markers inside a regex literal are exactly the kind of
  // escaping that silently stops working, and a stripped comment is easier to reason about than a pattern.
  let inBlock = false;
  const kept: string[] = [];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (inBlock) {
      if (trimmed.includes('*/')) inBlock = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlock = true;
      continue;
    }
    if (trimmed.startsWith('//')) continue;
    kept.push(line);
  }
  return kept.join('\n');
}

function filesIn(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...filesIn(path));
    else out.push(path);
  }
  return out;
}

describe('crash reports', () => {
  it('never ship a network call from the crash or diagnostics code', () => {
    const files = [...CRASH_FILES, ...filesIn(DIAGNOSTICS_DIR)].filter((path) => /\.tsx?$/.test(path));

    const offenders = files.filter((path) => {
      // Comments are not calls: a doc comment that mentions "a network fetch" describes something the person
      // starts themselves, not something the app does behind them.
      const code = stripComments(readFileSync(path, 'utf8'));
      return NETWORK.test(code);
    });

    expect(offenders).toEqual([]);
  });

  it('would catch a reporter if one were ever added', () => {
    // A guard that cannot fail is not a guard, so the pattern is exercised on both sides.
    expect(NETWORK.test(stripComments("const sent = await fetch('https://example.test/crash');"))).toBe(true);
    expect(NETWORK.test(stripComments('// we used to call fetch here'))).toBe(false);
    expect(NETWORK.test(stripComments('/** mentions fetch in prose */'))).toBe(false);
  });
});
