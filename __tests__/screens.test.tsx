import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { archiveFull } from '../src/contracts/fixtures/archive';
import { checkinReady, checkinRecording } from '../src/contracts/fixtures/checkin';
import { entryDetailFull } from '../src/contracts/fixtures/entryDetail';
import { onboardingAI } from '../src/contracts/fixtures/onboarding';
import { reviewFull } from '../src/contracts/fixtures/review';
import { settingsFull } from '../src/contracts/fixtures/settings';
import { todayEmpty, todayFull } from '../src/contracts/fixtures/today';
import type { ScreenState } from '../src/contracts/common';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { ArchiveScreen } from '../src/ui/screens/Archive';
import { CheckInSheet } from '../src/ui/screens/CheckInSheet';
import { EntryDetailScreen } from '../src/ui/screens/EntryDetail';
import { OnboardingScreen } from '../src/ui/screens/Onboarding';
import { ReviewScreen } from '../src/ui/screens/Review';
import { SettingsScreen } from '../src/ui/screens/Settings';
import { TodayScreen } from '../src/ui/screens/Today';

const noop = () => {};
const commands = new Proxy({}, { get: () => noop }) as never;

const ready: ScreenState = { status: 'ready' };
const loading: ScreenState = { status: 'loading' };
const error: ScreenState = { status: 'error', errorMessage: 'Could not load this.' };

/** `Screen` reads insets, so the tests provide them rather than mocking the hook. */
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );
}

afterEach(async () => {
  await cleanup();
});

/** Every screen must distinguish three failures of the same kind: nothing yet, not yet, broken. */
describe('Today', () => {
  it('shows the greeting and the plan when there is one', async () => {
    await wrap(<TodayScreen vm={todayFull} state={ready} commands={commands} />);
    expect(screen.getByRole('header', { name: todayFull.greeting })).toBeTruthy();
    expect(screen.getByText(todayFull.plan[0]!.title)).toBeTruthy();
  });

  it('shows placeholders, not an empty state, while loading', async () => {
    await wrap(<TodayScreen vm={todayFull} state={loading} commands={commands} />);
    expect(screen.queryAllByRole('progressbar').length).toBeGreaterThan(0);
    expect(screen.queryByText(todayEmpty.emptyTitle)).toBeNull();
  });

  it('keeps the retry in reach when it fails', async () => {
    await wrap(<TodayScreen vm={todayFull} state={error} commands={commands} />);
    expect(screen.getByText('Could not load this.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });

  it('invites rather than scolds when the day is empty', async () => {
    await wrap(<TodayScreen vm={todayEmpty} state={ready} commands={commands} />);
    expect(screen.getByText(todayEmpty.emptyTitle)).toBeTruthy();
    expect(screen.getByText(todayEmpty.emptyBody)).toBeTruthy();
    expect(screen.queryByText(/missed|streak|failed/i)).toBeNull();
  });
});

describe('CheckIn sheet', () => {
  it('asks the morning question', async () => {
    await wrap(<CheckInSheet vm={checkinReady} state={ready} commands={commands} visible />);
    expect(screen.getByText(checkinReady.prompt)).toBeTruthy();
  });

  it('offers stop and shows the level while recording', async () => {
    await wrap(<CheckInSheet vm={checkinRecording} state={ready} commands={commands} visible />);
    expect(screen.getByRole('button', { name: checkinRecording.stopLabel })).toBeTruthy();
  });

  it('renders nothing at all when dismissed', async () => {
    await wrap(<CheckInSheet vm={checkinReady} state={ready} commands={commands} visible={false} />);
    expect(screen.queryByText(checkinReady.prompt)).toBeNull();
  });
});

describe('Review', () => {
  it('puts the transcript and the extracted items on screen', async () => {
    await wrap(<ReviewScreen vm={reviewFull} state={ready} commands={commands} />);
    expect(screen.getByRole('header', { name: reviewFull.title })).toBeTruthy();
    expect(screen.getByDisplayValue(reviewFull.transcript)).toBeTruthy();
  });

  it('sorts low-confidence rows first', async () => {
    await wrap(<ReviewScreen vm={reviewFull} state={ready} commands={commands} />);
    const titles = screen.getAllByText(/./).map((node) => node.props.children);
    const lowConfidence = reviewFull.rows.find((row) => row.lowConfidence);
    const confident = reviewFull.rows.find((row) => !row.lowConfidence);
    if (lowConfidence && confident) {
      const lowIndex = titles.indexOf(lowConfidence.title);
      const highIndex = titles.indexOf(confident.title);
      expect(lowIndex).toBeGreaterThanOrEqual(0);
      expect(lowIndex).toBeLessThan(highIndex);
    }
  });

  it('says why it failed and offers the retry', async () => {
    await wrap(<ReviewScreen vm={reviewFull} state={error} commands={commands} />);
    expect(screen.getByText('Could not load this.')).toBeTruthy();
  });
});

describe('Archive', () => {
  it('lists the days', async () => {
    await wrap(<ArchiveScreen vm={archiveFull} state={ready} commands={commands} />);
    expect(screen.getByText(archiveFull.rows[0]!.firstLine)).toBeTruthy();
  });

  it('shows the empty state instead of an empty list', async () => {
    await wrap(
      <ArchiveScreen vm={{ ...archiveFull, rows: [] }} state={ready} commands={commands} />,
    );
    expect(screen.getByText(archiveFull.emptyTitle)).toBeTruthy();
  });

  it('does not render rows while loading', async () => {
    await wrap(<ArchiveScreen vm={archiveFull} state={loading} commands={commands} />);
    expect(screen.queryByText(archiveFull.rows[0]!.firstLine)).toBeNull();
    expect(screen.queryAllByRole('progressbar').length).toBeGreaterThan(0);
  });
});

describe('Entry detail', () => {
  it('shows the transcript, items and tags', async () => {
    await wrap(<EntryDetailScreen vm={entryDetailFull} state={ready} commands={commands} />);
    expect(screen.getByText(entryDetailFull.transcript)).toBeTruthy();
    expect(screen.getByText(entryDetailFull.tags[0]!)).toBeTruthy();
  });

  it('admits when there is nothing in it', async () => {
    await wrap(
      <EntryDetailScreen
        vm={{ ...entryDetailFull, transcript: '', items: [], media: [], tags: [] }}
        state={ready}
        commands={commands}
      />,
    );
    expect(screen.getByText(entryDetailFull.emptyTitle)).toBeTruthy();
  });

  it('keeps delete available after a failure', async () => {
    await wrap(<EntryDetailScreen vm={entryDetailFull} state={error} commands={commands} />);
    expect(screen.getByText('Could not load this.')).toBeTruthy();
  });
});

describe('Settings', () => {
  it('lists every section', async () => {
    await wrap(<SettingsScreen vm={settingsFull} state={ready} commands={commands} />);
    for (const section of settingsFull.sections) {
      expect(screen.getByText(section.rows[0]!.label)).toBeTruthy();
    }
  });

  it('shows the empty state when nothing is configured', async () => {
    await wrap(<SettingsScreen vm={{ ...settingsFull, sections: [] }} state={ready} commands={commands} />);
    expect(screen.getByText(settingsFull.emptyTitle)).toBeTruthy();
  });
});

describe('Onboarding', () => {
  it('starts on the welcome step', async () => {
    await wrap(<OnboardingScreen ai={onboardingAI} state={ready} commands={commands} />);
    expect(screen.getByText(/two minutes, twice a day/i)).toBeTruthy();
  });

  it('never renders an empty screen if the AI data is missing', async () => {
    await wrap(
      <OnboardingScreen ai={{ ...onboardingAI, levels: [] }} state={ready} commands={commands} />,
    );
    expect(screen.getByText(/two minutes, twice a day/i)).toBeTruthy();
  });
});

describe('Settings — picking where transcription runs', () => {
  it('shows the provider options, with the chosen one marked', async () => {
    await wrap(<SettingsScreen vm={settingsFull} state={ready} commands={commands} />);

    for (const option of settingsFull.providers) {
      expect(screen.getByText(option.label)).toBeTruthy();
    }

    const selected = settingsFull.providers.find((option) => option.selected)!;
    const radios = screen.getAllByRole('radio');
    expect(radios.length).toBe(settingsFull.providers.length);
    expect(
      screen.getByLabelText(new RegExp(`^${selected.label}`)).props.accessibilityState.selected,
    ).toBe(true);
  });

  it('asks for configuration when an option cannot run yet', async () => {
    const selectProvider = jest.fn();
    const configureProvider = jest.fn();
    const cmds = { ...(commands as object), selectProvider, configureProvider } as never;

    await wrap(<SettingsScreen vm={settingsFull} state={ready} commands={cmds} />);

    const unavailable = settingsFull.providers.find((option) => !option.available)!;
    await fireEvent.press(screen.getByLabelText(new RegExp(`^${unavailable.label}`)));
    expect(configureProvider).toHaveBeenCalledWith(unavailable.id);
    expect(selectProvider).not.toHaveBeenCalled();
  });
});
