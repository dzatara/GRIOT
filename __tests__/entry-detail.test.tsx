import { DatabaseSync } from 'node:sqlite';

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * Entry detail (T36), reachable and real.
 *
 * The screen already existed with a fixture and no way in: tapping an entry did nothing anywhere. These
 * drive the path a user takes — open from Today's record row, read it, go back; and open from the Entries
 * card — against a real database.
 */

const noop = () => {};
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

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
    transcriber: { transcribe: async () => ({ text: '', engine: 'device:mlkit' }) },
    isOnline: () => true,
    level: 'assisted',
    excludedKinds: [],
    onOpenDay: noop,
    onOpenMedia: noop,
    onExport: noop,
    onStartRecording: noop,
  });
}

async function draw(deps: AssembledDeps) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <Root deps={deps} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

function seed(deps: AssembledDeps) {
  const day = deps.today.days.getOrCreate('2026-12-09');
  const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
  deps.today.entries.setTranscript(entry.id, {
    text: 'Call Kofi about the studio quote, then finish the deck',
    source: 'speech',
  });
  deps.today.items.insertMany(entry.id, day.id, [
    { kind: 'task', title: 'Call Kofi', status: 'planned', startMin: 540 },
  ]);
  return entry;
}

describe('opening an entry', () => {
  it('shows its words and what was taken from them', async () => {
    const deps = graph();
    seed(deps);
    const view = await draw(deps);

    // The record row on Today is the way in.
    const row = await view.findByRole('button', { name: /checkin\.morning\.title/ });
    fireEvent.press(row);

    await waitFor(() =>
      expect(view.getByText('Call Kofi about the studio quote, then finish the deck')).toBeTruthy(),
    );
    // The item derived from it, and the tag naming its kind.
    expect(view.getByText('Call Kofi')).toBeTruthy();
    expect(view.getAllByText('kind.task').length).toBeGreaterThan(0);
  });

  it('goes back to the journal without losing the tab', async () => {
    const deps = graph();
    seed(deps);
    const view = await draw(deps);

    fireEvent.press(await view.findByRole('button', { name: /checkin\.morning\.title/ }));
    await waitFor(() => expect(view.getByLabelText('Back')).toBeTruthy());

    fireEvent.press(view.getByLabelText('Back'));
    // Today is back: its greeting is on screen again.
    await waitFor(() => expect(view.queryByText(/today\.greeting/)).not.toBeNull());
  });

  it('deletes the entry softly and returns to the journal', async () => {
    const deps = graph();
    const entry = seed(deps);
    const view = await draw(deps);

    fireEvent.press(await view.findByRole('button', { name: /checkin\.morning\.title/ }));
    await waitFor(() => expect(view.getByText('detail.delete')).toBeTruthy());

    fireEvent.press(view.getByText('detail.delete'));

    await waitFor(() => expect(view.queryByText(/today\.greeting/)).not.toBeNull());
    const row = db!.prepare('SELECT deleted_at FROM entries WHERE id = ?').get(entry.id) as {
      deleted_at: number | null;
    };
    // Soft: the words stay recoverable, which matters for a journal.
    expect(row.deleted_at).not.toBeNull();
  });
});

describe('opening an entry from the archive', () => {
  it('opens the newest entry of the day the card represents', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const older = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.entries.setTranscript(older.id, { text: 'the older words', source: 'speech' });
    const newer = deps.today.entries.create({ dayId: day.id, type: 'quick' });
    deps.today.entries.setTranscript(newer.id, { text: 'the newer words', source: 'typed' });

    const view = await draw(deps);
    fireEvent.press(view.getByRole('tab', { name: 'Entries' }));

    // The card is a day, not an entry: its preview comes from the newest entry, and so does the tap.
    // The card is the button; its label carries the preview it was built from.
    const card = view.getByRole('button', { name: /the newer words/ });
    fireEvent.press(card);

    await waitFor(() => expect(view.getByText('detail.delete')).toBeTruthy());
    expect(view.getByText('the newer words')).toBeTruthy();
  });
});
