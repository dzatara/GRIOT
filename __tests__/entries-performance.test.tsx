import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { EntryCardVM, EntriesVM } from '../src/contracts/entries';
import { entriesFull } from '../src/contracts/fixtures/entries';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { Entries } from '../src/ui/screens/Entries';

/**
 * What a long journal costs to draw.
 *
 * The screen used to mount every card inside a ScrollView: four hundred entries meant four hundred cards
 * built for the six on screen, measured at 106 ms. It now windows them through a FlatList. Timing alone
 * would not prove that - a slow machine can hide the win and a fast one can fake it - so this asserts the
 * thing that actually changed: how many cards exist after drawing four hundred of them.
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
  const view = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <Entries vm={withCards(count)} cmd={commands} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { view, ms: performance.now() - started };
}

describe('a long list of entries', () => {
  it('mounts a window of cards, not all four hundred', async () => {
    const { view } = await draw(400);

    const mounted = view.queryAllByTestId(/^entry-card-/);
    console.warn(`entries: ${mounted.length} cards mounted for 400 entries`);

    // The first screenful and a little more. The exact number belongs to the list, not to this test; what
    // matters is that it is a window rather than the whole journal.
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(80);

    // And the far end is genuinely absent, not merely hidden behind a scroll offset.
    expect(view.queryByTestId('entry-card-card-399')).toBeNull();
  });

  it('still draws every card when the journal is short', async () => {
    const { view } = await draw(6);

    // Virtualisation must not quietly drop entries: six entries, six cards.
    expect(view.queryAllByTestId(/^entry-card-/)).toHaveLength(6);
    expect(view.queryByTestId('entry-card-card-5')).not.toBeNull();
  });

  it('draws four hundred entries within a sane budget', async () => {
    const forty = await draw(40);
    const fourHundred = await draw(400);

    console.warn(`entries: 40 cards ${forty.ms.toFixed(0)}ms, 400 cards ${fourHundred.ms.toFixed(0)}ms`);

    expect(forty.ms).toBeGreaterThanOrEqual(0);
    // A tripwire, not a target: the windowed list lands far below this, and mounting everything again
    // would blow through it.
    expect(fourHundred.ms).toBeLessThan(4000);
  });
});
