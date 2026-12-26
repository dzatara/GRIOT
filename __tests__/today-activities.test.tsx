import { DatabaseSync } from 'node:sqlite';

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The day's records beneath its tasks (T31).
 *
 * The review: "Below tasks must be other entry of activities for that day. Today will reflect detail for
 * the current day's entries." Before this, Today showed only items, so a check-in that produced no items -
 * a musing, a ramble - left no trace at all. The two sections answer different questions: what the day
 * contained, and what was recorded.
 */

const noop = () => {};
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function graph(): AssembledDeps {
  const db = new DatabaseSync(':memory:');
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

describe('the day\'s records under the tasks', () => {
  it('shows a check-in that produced no items at all', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'quick' });
    deps.today.entries.setTranscript(entry.id, {
      text: 'Just thinking out loud about the week, nothing to do yet',
      source: 'typed',
    });

    const view = await draw(deps);

    // The words appear even though no item was extracted from them.
    await waitFor(() =>
      expect(view.getByText('Just thinking out loud about the week, nothing to do yet')).toBeTruthy(),
    );
    // The label under an entry names the writing, not the recording slot: "just thinking out loud" is a
    // thought, and the check-in type said only that it was quick.
    expect(view.getByText('kind.thought')).toBeTruthy();
  });

  it('shows the record alongside the items it produced', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.entries.setTranscript(entry.id, { text: 'Plan: call Kofi', source: 'speech' });
    deps.today.items.insertMany(entry.id, day.id, [
      { kind: 'task', title: 'Call Kofi', status: 'planned' },
    ]);

    const view = await draw(deps);

    await waitFor(() => expect(view.getByText('Call Kofi')).toBeTruthy());
    // Both the item and the record it came from are on the screen.
    expect(view.getByText('Plan: call Kofi')).toBeTruthy();
    expect(view.getByText('today.activities')).toBeTruthy();
  });

  it('says the words are pending rather than showing a blank record', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    // An entry with audio but no transcript yet: the recording happened, the words are queued.
    deps.today.entries.create({ dayId: day.id, type: 'evening', audioPath: 'files/audio/s-x.m4a' });

    const view = await draw(deps);
    await waitFor(() => expect(view.getByText('Words not transcribed yet')).toBeTruthy());
  });
});

describe('the accordion', () => {
  const LONG = `${'The day started early with the service, then errands, then a long conversation about the studio. '.repeat(6)}And it ended late.`;

  it('collapses to two lines and opens to the whole entry on tap', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'quick' });
    deps.today.entries.setTranscript(entry.id, { text: LONG, source: 'typed' });

    const view = await draw(deps);

    const row = await view.findByRole('button', { name: new RegExp(LONG.slice(0, 40)) });
    // Collapsed: the text node is clamped, which is what numberOfLines does.
    expect(row.props.accessibilityState?.expanded).toBe(false);

    fireEvent.press(row);
    // Open: the row says it is expanded. There is no second step - the drawer is the whole interaction.
    await waitFor(() =>
      expect(
        view.getByRole('button', { name: new RegExp(LONG.slice(0, 40)) }).props.accessibilityState?.expanded,
      ).toBe(true),
    );
    expect(view.queryByLabelText('Open the entry')).toBeNull();
  });

  it('keeps a long entry whole in the database and in the view-model', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'quick' });
    deps.today.entries.setTranscript(entry.id, { text: LONG, source: 'typed' });

    // Stored text is not truncated: SQLite TEXT has no length limit, and nothing in the write path slices it.
    expect(deps.today.entries.byId(entry.id)?.transcript).toHaveLength(LONG.length);

    const view = await draw(deps);
    const row = await view.findByRole('button', { name: new RegExp(LONG.slice(0, 40)) });
    // The accessible name carries the whole entry, which is what the accordion opens to.
    expect(String(row.props.accessibilityLabel).length).toBeGreaterThanOrEqual(LONG.length);
  });
});

describe('the empty state', () => {
  it('names the next check-in instead of leaving a placeholder', async () => {
    const deps = graph();
    const view = await draw(deps);
    // The day has nothing in it; the copy must still be finished prose.
    await waitFor(() => expect(view.getByText(/today\.empty\.body/)).toBeTruthy());
    expect(view.queryByText(/\{\{/)).toBeNull();
  });
});
