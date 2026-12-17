import { DatabaseSync } from 'node:sqlite';

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The day card's subtext (T35).
 *
 * The review: "blue subtext on bottom left of the day card should be tags of items within the journal entry
 * including media types embedded". It used to show at most two kind labels plus a bare audio dot, which
 * said less than the card knew. Now it lists the tags and names the media.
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
    // The identity translator, so assertions read the keys the code asked for rather than copy that may
    // be reworded later.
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

describe('the day card subtext', () => {
  it('names the item kinds and the media the day carries', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    // A recording (so the day has audio) and a typed entry, both with items.
    const spoken = deps.today.entries.create({
      dayId: day.id,
      type: 'morning',
      audioPath: 'files/audio/s-1.m4a',
    });
    deps.today.items.insertMany(spoken.id, day.id, [
      { kind: 'task', title: 'Call Kofi', status: 'planned' },
      { kind: 'task', title: 'Send the deck', status: 'planned' },
    ]);
    const typed = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.items.insertMany(typed.id, day.id, [{ kind: 'idea', title: 'Open with the field', status: 'planned' }]);

    const view = await draw(deps);
    fireEvent.press(view.getByRole('tab', { name: /entries/i }));

    // Task appears once even though there are two of them: a tag, not a tally.
    await waitFor(() => expect(view.getAllByText('kind.task')).toHaveLength(1));
    expect(view.getByText('kind.idea')).toBeTruthy();
    expect(view.getByText('tag.audio')).toBeTruthy();
  });

  it('leaves the audio tag off a day that has no recording', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const typed = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.items.insertMany(typed.id, day.id, [{ kind: 'thought', title: 'Quiet day', status: 'planned' }]);

    const view = await draw(deps);
    fireEvent.press(view.getByRole('tab', { name: /entries/i }));

    await waitFor(() => expect(view.getByText('kind.thought')).toBeTruthy());
    expect(view.queryByText('tag.audio')).toBeNull();
  });
});
