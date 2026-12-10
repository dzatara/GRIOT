import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { EntryCardVM, EntriesVM } from '../src/contracts/entries';
import { entriesFull } from '../src/contracts/fixtures/entries';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { Entries } from '../src/ui/screens/Entries';

/**
 * What a long journal actually costs to draw.
 *
 * The entries screen renders its cards inside a ScrollView, so every card is mounted whether or not it is
 * on screen. That is fine at forty entries and wrong at four hundred, and the honest way to say so is to
 * measure it rather than to guess. This is a ceiling, not a target: it fails if rendering becomes
 * catastrophically slower, and it prints the number so the cost is visible in the log.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function manyCards(count: number): EntryCardVM[] {
  return Array.from({ length: count }, (_unused, index) => {
    const base = entriesFull.cards[index % entriesFull.cards.length] as EntryCardVM;
    return { ...base, id: `card-${index}`, isFeature: false, isToday: false };
  });
}

function withCards(count: number): EntriesVM {
  return { ...entriesFull, cards: manyCards(count), hasMore: false };
}

const commands = new Proxy({}, { get: () => () => undefined }) as never;

async function draw(count: number) {
  const started = performance.now();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <Entries vm={withCards(count)} cmd={commands} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return performance.now() - started;
}

describe('a long list of entries', () => {
  it('renders four hundred entries within a sane budget', async () => {
    const forty = await draw(40);
    const fourHundred = await draw(400);

    // The ratio is the interesting number: it should stay near-linear because nothing is virtualised.
    console.log(`entries: 40 cards ${forty.toFixed(0)}ms, 400 cards ${fourHundred.toFixed(0)}ms`);

    expect(forty).toBeGreaterThanOrEqual(0);
    // Not a performance target, a tripwire: the current implementation takes well under this, and a
    // regression that made drawing quadratic would blow through it.
    expect(fourHundred).toBeLessThan(4000);
  });

  it('mounts a card for every entry, which is why the count above matters', async () => {
    const view = await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <Entries vm={withCards(400)} cmd={commands} />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    // Card ids are unique per card, so counting them counts mounted cards - all 400 of them, on a screen
    // that shows about six. Virtualising the list is the fix; this assertion is what will change when it
    // is done, which is why it is written down rather than left as a surprise.
    const mounted = view.queryAllByTestId(/^entry-card-/).length;
    // Today this is 400: every card is mounted, on a screen that shows about six. When the list is
    // virtualised this number drops, and this assertion is the thing that will need changing.
    expect(mounted).toBe(400);
  });
});
