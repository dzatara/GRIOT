import { DatabaseSync } from 'node:sqlite';

import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Root } from '../src/app/Root';
import { assemble, type AssembledDeps } from '../src/app/assemble';
import { applyMigrations } from '../src/data/migrate';
import { useEditTask } from '../src/features/editTask/useEditTask';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The properties sheet, through the app: a task row opens it, a choice is made, and the choice is stored.
 *
 * Asserting the repository afterwards rather than the sheet's own state is the point - a sheet that shows
 * "High" and stores nothing would pass a test that only looked at the screen.
 */
const noop = () => {};
const FRAME = { x: 0, y: 0, width: 390, height: 844 };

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

function seedTask(deps: AssembledDeps, title = 'Call Kofi') {
  const day = deps.today.days.getOrCreate('2026-12-09');
  const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
  const [item] = deps.today.items.insertMany(entry.id, day.id, [
    { kind: 'task', title, status: 'planned', startMin: 540 },
  ]);
  return item!;
}

async function draw(deps: AssembledDeps) {
  return render(
    <SafeAreaProvider initialMetrics={{ frame: FRAME, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <Root deps={deps} onLocale={noop} onShareCrashLog={noop} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('the properties hook', () => {
  it('stores what was chosen', async () => {
    const deps = graph();
    const item = seedTask(deps);
    const onClose = jest.fn();
    const { result } = await renderHook(() => useEditTask(deps.editTask, item.id, onClose));

    await act(async () => {
      result.current.commands.setImportance(2);
      result.current.commands.setDuration(30);
      result.current.commands.setTags('studio, money');
    });
    await act(async () => {
      result.current.commands.save();
    });

    const stored = deps.today.items.byId(item.id)!;
    expect(stored.importance).toBe(2);
    expect(stored.durationMin).toBe(30);
    expect(JSON.parse(stored.data!).tags).toEqual(['studio', 'money']);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the properties sheet', () => {
  it('opens from the row with the task and its three levels', async () => {
    const deps = graph();
    const item = seedTask(deps);
    const view = await draw(deps);

    fireEvent(await view.findByLabelText(/Call Kofi/), 'accessibilityAction', {
      nativeEvent: { actionName: 'edit' },
    });

    await waitFor(() => expect(view.getByText('edit.moveTomorrow')).toBeTruthy());
    // All three levels are offered, and the one the task currently has is marked selected rather than only
    // coloured - a screen reader has to be able to tell.
    expect(view.getByRole('button', { name: 'edit.importance.low' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'edit.importance.high' })).toBeTruthy();
    expect(
      view.getByRole('button', { name: 'edit.importance.normal' }).props.accessibilityState?.selected,
    ).toBe(true);
    expect(deps.today.items.byId(item.id)!.importance).toBe(1);
  });

  it('moves the task to tomorrow as a day, not as a copy', async () => {
    const deps = graph();
    const item = seedTask(deps, 'Send the quote');
    const view = await draw(deps);

    fireEvent(await view.findByLabelText(/Send the quote/), 'accessibilityAction', {
      nativeEvent: { actionName: 'edit' },
    });
    await waitFor(() => expect(view.getByText('edit.moveTomorrow')).toBeTruthy());
    fireEvent.press(view.getByRole('button', { name: 'edit.moveTomorrow' }));

    await waitFor(() => {
      const moved = deps.today.items.byId(item.id)!;
      expect(deps.today.days.byId(moved.dayId)!.date).toBe('2026-12-10');
    });
    // One row still: moving a task is not a copy.
    expect(deps.today.items.byId(item.id)!.entryId).toBe(item.entryId);
  });
});
