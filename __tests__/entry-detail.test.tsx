import { DatabaseSync } from 'node:sqlite';

import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { LiveEntryDetail } from '../src/app/LiveEntryDetail';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The entry detail screen (T36), rendered directly.
 *
 * It used to be reached by pressing a row on Today. That turned out to be the wrong design and the owner
 * said so: Today's rows are a drawer, not a doorway. The screen is still reachable from the archive, and it
 * is exercised here on its own — which is also the honest unit: one entry, its words, its items, its actions.
 */
const noop = () => {};
const METRICS_FRAME = { x: 0, y: 0, width: 390, height: 844 };
let db: DatabaseSync | null = null;

function graph(): AssembledDeps {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applyMigrations(db);

  return assemble({
    db,
    t: (key) => key,
    locale: 'en',
    now: () => 1_700_000_000_000,
    todayISO: () => '2026-12-09',
    recorder: {
      start: async () => undefined,
      stop: async () => ({ version: 1, sessionId: 's1', createdAt: 0, closed: true, segments: [] }),
      pause: noop,
      resume: noop,
      level: () => 0,
      tick: async () => undefined,
    },
    transcriber: {
      transcribe: async () => ({ text: '', segments: { failed: 0, total: 1 } }),
    } as never,
    isOnline: () => true,
    level: 'assisted',
    excludedKinds: [],
    onOpenDay: noop,
    onOpenMedia: noop,
    onExport: noop,
    onStartRecording: noop,
  });
}

function seed(deps: AssembledDeps, text = 'Call Kofi about the studio quote, then finish the deck') {
  const day = deps.today.days.getOrCreate('2026-12-09');
  const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
  deps.today.entries.setTranscript(entry.id, { text, source: 'speech' });
  deps.today.items.insertMany(entry.id, day.id, [
    { kind: 'task', title: 'Call Kofi', status: 'planned', startMin: 540 },
  ]);
  return entry;
}

async function draw(deps: AssembledDeps, entryId: string, onBack = jest.fn()) {
  const view = await render(
    <SafeAreaProvider
      initialMetrics={{ frame: METRICS_FRAME, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}
    >
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <LiveEntryDetail entryId={entryId} deps={deps} onBack={onBack} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { view, onBack };
}

describe('the detail screen', () => {
  it('shows what the entry says and what was taken from it', async () => {
    const deps = graph();
    const entry = seed(deps);
    const { view } = await draw(deps, entry.id);

    await waitFor(() =>
      expect(view.getByText('Call Kofi about the studio quote, then finish the deck')).toBeTruthy(),
    );
    expect(view.getByText('Call Kofi')).toBeTruthy();
    expect(view.getAllByText('kind.task').length).toBeGreaterThan(0);
  });

  it('says the words are pending when there are none yet', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'evening', audioPath: 'audio/x.m4a' });
    const { view } = await draw(deps, entry.id);

    await waitFor(() => expect(view.getByText('detail.pending')).toBeTruthy());
    // The recording is offered as a control labelled with both verbs and the media kind.
    expect(view.getByLabelText(/detail\.play/)).toBeTruthy();
  });

  it('deletes softly and asks the shell to go back', async () => {
    const deps = graph();
    const entry = seed(deps);
    const onBack = jest.fn();
    const { view } = await draw(deps, entry.id, onBack);

    fireEvent.press(await view.findByText('detail.delete'));

    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    const row = db!.prepare('SELECT deleted_at FROM entries WHERE id = ?').get(entry.id) as {
      deleted_at: number | null;
    };
    // Soft: the words stay recoverable, which matters for a journal.
    expect(row.deleted_at).not.toBeNull();
  });
});
