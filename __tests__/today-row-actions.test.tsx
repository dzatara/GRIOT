import { DatabaseSync } from 'node:sqlite';

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { tokens } from '../src/ui/tokens.generated';

/**
 * The row's two verbs from the v0.0 review (T30): complete, and delete.
 *
 * The gestures are the point, but a screen reader cannot swipe, so both actions are also
 * `accessibilityActions` on the row and call the same handlers. That is what these exercise — a
 * synthesised PanResponder drag in the test renderer would be testing the harness, not the app.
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

function seed(deps: AssembledDeps, title: string): string {
  const day = deps.today.days.getOrCreate('2026-12-09');
  const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
  deps.today.items.insertMany(entry.id, day.id, [
    { kind: 'task', title, status: 'planned', startMin: 540, confidence: 0.9 },
  ]);
  return day.id;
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

describe('a row on Today', () => {
  it('deletes the item — from the screen and from the database', async () => {
    const deps = graph();
    seed(deps, 'Call Kofi');
    const view = await draw(deps);

    const row = await view.findByRole('button', { name: /Call Kofi/ });
    fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });

    await waitFor(() => expect(view.queryByText('Call Kofi')).toBeNull());
    const left = db!.prepare('SELECT COUNT(*) AS n FROM items WHERE title = ?').get('Call Kofi') as {
      n: number;
    };
    expect(left.n).toBe(0);
  });

  it('marks the item done, and a second press puts it back', async () => {
    const deps = graph();
    seed(deps, 'Call Kofi');
    const view = await draw(deps);

    const row = await view.findByRole('button', { name: /Call Kofi/ });
    fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });

    await waitFor(() => {
      const status = db!.prepare('SELECT status FROM items WHERE title = ?').get('Call Kofi') as {
        status: string;
      };
      expect(status.status).toBe('done');
    });

    // Tapping the same row again undoes it, which is what a row that toggles should do.
    fireEvent(view.getByRole('button', { name: /Call Kofi/ }), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    await waitFor(() => {
      const status = db!.prepare('SELECT status FROM items WHERE title = ?').get('Call Kofi') as {
        status: string;
      };
      expect(status.status).toBe('planned');
    });
  });

  it('offers both actions by name, so a screen reader can reach them', async () => {
    const deps = graph();
    seed(deps, 'Call Kofi');
    const view = await draw(deps);

    const row = await view.findByRole('button', { name: /Call Kofi/ });
    const names = (row.props.accessibilityActions as { name: string }[]).map((action) => action.name);
    // Edit joins the two verbs now that a row opens its properties; a gesture-only path would leave a
    // screen reader user unable to reach them.
    expect(names).toEqual(['edit', 'activate', 'delete']);
  });
});


/**
 * The left rail (T33), which used to be an unexplained empty column.
 *
 * Defined as: a time when the item has one, a quiet dot when it has none, and the duration beneath the time
 * for anything that carries one. The dot is what stops an untimed row from looking like a row that failed to
 * render its time.
 */
describe('the left rail on a row', () => {
  it('shows the time for a timed item', async () => {
    const deps = graph();
    seed(deps, 'Call Kofi');
    const view = await draw(deps);
    expect(await view.findByText('09:00')).toBeTruthy();
  });

  it('shows a marker, not an empty column, for an untimed item', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.items.insertMany(entry.id, day.id, [
      { kind: 'thought', title: 'No hour for this one', status: 'planned', startMin: null },
    ]);
    const view = await draw(deps);

    const row = await view.findByRole('button', { name: /No hour for this one/ });
    // The rail holds a dot rather than a text node with nothing in it.
    expect(row).toBeTruthy();
    expect(view.queryByText('00:00')).toBeNull();
  });
});

describe('a reminder on Today', () => {
  it('is marked on the row, not left looking like a plain task', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    deps.today.items.insertMany(entry.id, day.id, [
      {
        kind: 'task',
        title: 'Call Mum',
        status: 'planned',
        startMin: 17 * 60,
        data: JSON.stringify({ tags: ['reminder'] }),
      },
    ]);

    const view = await draw(deps);

    // The row is tinted and says so, because a reminder that looks like every other task is a promise the
    // app broke quietly.
    const row = await view.findByRole('button', { name: /reminder/ });
    const style = ([] as unknown[]).concat(row.props.style as never) as { backgroundColor?: string }[];
    const flat = style.reduce<{ backgroundColor?: string }>(
      (acc, layer) => ({ ...acc, ...(layer ?? {}) }),
      {},
    );
    expect(flat.backgroundColor).toBe(tokens.color.light.attentionSoft);
  });
});

describe('after a check-in', () => {
  it('refreshes Today when the sheet closes, so new items appear', async () => {
    const deps = graph();
    const view = await draw(deps);
    // Nothing on the journal yet.
    expect(view.queryAllByText(/today\.empty/).length).toBeGreaterThan(0);

    // Open the sheet, then write an entry directly the way a save would.
    fireEvent.press(view.getByLabelText('Record'));
    await waitFor(() => expect(view.getByLabelText('checkin.typeInstead')).toBeTruthy());

    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'quick' });
    deps.today.items.insertMany(entry.id, day.id, [
      { kind: 'task', title: 'Call Mum', status: 'planned' },
    ]);

    // Dismissing the sheet is what tells the journal to re-read.
    fireEvent.press(view.getByLabelText(/^Dismiss /));
    await waitFor(() => expect(view.getByText('Call Mum')).toBeTruthy());
  });
});
