import { DatabaseSync } from 'node:sqlite';

import { applyMigrations } from '../src/data/migrate';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The navigation tree, which is the difference between an app and a demo.
 *
 * Until this existed a release build had no route to the check-in sheet: the Record button was on screen
 * and did nothing, because every screen was reached through a `__DEV__`-only switcher. These assert the
 * two things a user needs from navigation — Record opens the sheet, and the tabs switch.
 */

const noop = () => {};
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** A real assembled graph over an in-memory database, so navigation is tested against the app's wiring. */
function realDeps(): AssembledDeps {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  raw.exec('PRAGMA journal_mode = MEMORY');
  applyMigrations(raw);

  return assemble({
    db: raw,
    t: (key) => key,
    locale: 'en',
    now: () => 1_700_000_000_000,
    todayISO: () => '2026-12-09',
    recorder: {
      start: async () => undefined,
      stop: async () => ({
        version: 1,
        sessionId: 's1',
        createdAt: 0,
        closed: true,
        segments: [],
      }),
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

async function draw() {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <Root deps={realDeps()} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('the navigation tree', () => {
  it('opens the check-in sheet from the Record button', async () => {
    const view = await draw();

    // The journal is up; the sheet is not.
    expect(view.queryByLabelText('Record')).not.toBeNull();
    expect(view.queryByText('checkin.typeInstead')).toBeNull();

    fireEvent.press(view.getByLabelText('Record'));

    // The sheet mounted with its own copy — the thing that was unreachable in a release build.
    await waitFor(() => expect(view.getByText('checkin.typeInstead')).toBeTruthy());
  });

  it('closes the sheet when it dismisses itself, returning to the journal', async () => {
    const view = await draw();

    fireEvent.press(view.getByLabelText('Record'));
    await waitFor(() => expect(view.getByText('checkin.typeInstead')).toBeTruthy());

    // Dismiss is the sheet's own command; the shell must follow it rather than keep an orphaned overlay.
    // The control is labelled with the sheet's own title, which the graph translated.
    fireEvent.press(view.getByLabelText(/^Dismiss /));

    await waitFor(() => expect(view.queryByText('checkin.typeInstead')).toBeNull());
  });

  it('hides the journal from assistive technology while the sheet is open', async () => {
    const view = await draw();
    // Walk the rendered tree: this RNTL version exposes the JSON tree, not UNSAFE_queryAllByProps.
    const countHidden = (node: unknown): number => {
      const n = node as { props?: Record<string, unknown>; children?: unknown[] } | null;
      if (!n) return 0;
      const self = n.props?.importantForAccessibility === 'no-hide-descendants' ? 1 : 0;
      const kids = Array.isArray(n.children) ? n.children : [];
      return self + kids.reduce<number>((total, child) => total + countHidden(child), 0);
    };
    const hidden = () => countHidden(view.toJSON());
    const before = hidden();
    // Closed: nothing is hidden.
    expect(before).toBe(0);

    fireEvent.press(view.getByLabelText('Record'));
    await waitFor(() => expect(view.getByText('checkin.typeInstead')).toBeTruthy());

    // Open: the body and the tab bar are both marked hidden, which is what keeps a screen reader out of
    // rows the user cannot see - and what a stray tap behind a modal would otherwise reach.
    const after = hidden();
    expect(after).toBeGreaterThanOrEqual(2);
  });

  it('switches between Today and Entries from the bottom bar', async () => {
    const view = await draw();

    expect(view.getAllByRole('tab')).toHaveLength(2);
    // Today is showing: its greeting is translated through the injected t, which is the identity here.
    expect(view.queryByText(/today\.greeting/)).not.toBeNull();

    fireEvent.press(view.getByRole('tab', { name: 'Entries' }));

    // The entries screen has its own search field; Today does not.
    await waitFor(() => expect(view.queryByText(/today\.greeting/)).toBeNull());
  });
});
