import { DatabaseSync } from 'node:sqlite';

import { useState } from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { assemble, type AssembledDeps } from '../src/app/assemble';
import { Root } from '../src/app/Root';
import { applyMigrations } from '../src/data/migrate';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The settings flyout (T37).
 *
 * The review: "currently no button/icon for profile and persona settings as well as general app settings".
 * A gear now sits in the tab bar. What is behind it is deliberately limited to settings that exist and do
 * something — language, the privacy switch, the crash-log handover, and a persona line computed from the
 * journal. The AI-provider list and delete-everything are not here; they need their own work.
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

async function draw(
  deps: AssembledDeps,
  onLocale = jest.fn(),
  onShareCrashLog = jest.fn(),
  locale?: 'en' | 'fr',
) {
  const view = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <Root deps={deps} onLocale={onLocale} onShareCrashLog={onShareCrashLog} locale={locale} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { view, onLocale, onShareCrashLog };
}

describe('the settings flyout', () => {
  it('opens from the gear in the tab bar', async () => {
    const deps = graph();
    const { view } = await draw(deps);

    fireEvent.press(view.getByLabelText('Settings'));
    await waitFor(() => expect(view.getByText('settings.persona')).toBeTruthy());
    // Every row is present and full-width labelled with its value.
    expect(view.getByLabelText(/settings.languageLabel: settings.language.en/)).toBeTruthy();
    expect(view.getByLabelText(/settings.private: common.off/)).toBeTruthy();
    expect(view.getByLabelText(/settings.crashLog: settings.crashLogAction/)).toBeTruthy();
  });

  it('writes the privacy switch and shows the new value', async () => {
    const deps = graph();
    const { view } = await draw(deps);

    fireEvent.press(view.getByLabelText('Settings'));
    fireEvent.press(await view.findByLabelText(/settings.private: common.off/));

    await waitFor(() => expect(view.getByLabelText(/settings.private: common.on/)).toBeTruthy());
    // Stored, not merely displayed.
    expect(deps.settings.getBoolean('entry.private', false)).toBe(true);
  });

  it('reports a language change to the app that owns the locale', async () => {
    const deps = graph();
    const { view, onLocale } = await draw(deps);

    fireEvent.press(view.getByLabelText('Settings'));
    fireEvent.press(await view.findByLabelText(/settings.languageLabel/));

    expect(onLocale).toHaveBeenCalledWith('fr');
    expect(deps.settings.get('ui.locale')).toBe('fr');
  });

  it('flips the language both ways, not just once', async () => {
    const deps = graph();
    // A harness that actually holds the locale, like the shell does. A jest.fn() alone never re-renders,
    // which is what let the one-way bug look like a passing test.
    const view = await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <I18nProvider locale="en">
            <LocaleHarness deps={deps} />
          </I18nProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    fireEvent.press(view.getByLabelText('Settings'));
    fireEvent.press(await view.findByLabelText(/settings.languageLabel/));
    // Re-read the row: it now reports the other language.
    await waitFor(() => expect(view.getByLabelText(/settings.languageLabel: settings.language.fr/)).toBeTruthy());

    fireEvent.press(view.getByLabelText(/settings.languageLabel/));
    await waitFor(() => expect(view.getByLabelText(/settings.languageLabel: settings.language.en/)).toBeTruthy());
    expect(deps.settings.get('ui.locale')).toBe('en');
  });

  it('hands the crash log to the app when asked', async () => {
    const deps = graph();
    const { view, onShareCrashLog } = await draw(deps);

    fireEvent.press(view.getByLabelText('Settings'));
    fireEvent.press(await view.findByLabelText(/settings.crashLog/));

    expect(onShareCrashLog).toHaveBeenCalledTimes(1);
  });

  it('computes the persona line from the journal rather than asking for it', async () => {
    const deps = graph();
    const day = deps.today.days.getOrCreate('2026-12-09');
    const entry = deps.today.entries.create({ dayId: day.id, type: 'morning' });
    // MIN_EVIDENCE is five: below that the app declines to characterise anyone, so six here.
    deps.today.items.insertMany(
      entry.id,
      day.id,
      [1, 2, 3, 4, 5, 6].map((n) => ({
        kind: 'task' as const,
        title: `Task ${n}`,
        status: 'planned' as const,
      })),
    );

    const { view } = await draw(deps);
    fireEvent.press(view.getByLabelText('Settings'));

    await waitFor(() => expect(view.getByText('kind.task')).toBeTruthy());
  });
});

/** Holds the locale the way the app shell does, so a toggle can be exercised in both directions. */
function LocaleHarness({ deps }: { deps: AssembledDeps }) {
  const [locale, setLocale] = useState<'en' | 'fr'>('en');
  return <Root deps={deps} locale={locale} onLocale={setLocale} onShareCrashLog={noop} />;
}
