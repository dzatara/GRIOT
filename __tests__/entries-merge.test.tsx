import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { entriesFull } from '../src/contracts/fixtures/entries';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { Entries } from '../src/ui/screens/Entries';

/**
 * Archive was merged into Entries: one screen, two layouts (masonry of days, month grid), one search.
 * This checks the merge actually behaves as one screen rather than two stacked on top of each other.
 */

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderEntries(overrides: Partial<typeof entriesFull> = {}, commands: Record<string, jest.Mock> = {}) {
  const cmd = {
    search: jest.fn(),
    setTab: jest.fn(),
    selectDate: jest.fn(),
    filterByKind: jest.fn(),
    exportEntries: jest.fn(),
    openDay: jest.fn(),
    openMedia: jest.fn(),
    loadMore: jest.fn(),
    retry: jest.fn(),
    startRecording: jest.fn(),
    ...commands,
  };

  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <Entries vm={{ ...entriesFull, ...overrides }} cmd={cmd} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

  return cmd;
}

describe('Entries carries the calendar, so Archive is gone', () => {
  it('shows both tabs and the masonry by default', async () => {
    await renderEntries();

    expect(screen.getByText('Days')).toBeTruthy();
    expect(screen.getByText('Calendar')).toBeTruthy();
    // A day from the masonry is visible.
    expect(screen.getByText('Call Kofi about the studio quote, then the GRIOT deck.')).toBeTruthy();
  });

  it('swaps the masonry for the month grid when Calendar is chosen', async () => {
    // The screen is controlled: `activeTab` comes from the view-model, so choosing the tab calls the
    // command and the next render carries `calendar`. That is the contract, not an internal toggle.
    await renderEntries({ activeTab: 'calendar' });

    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.queryByText('Call Kofi about the studio quote, then the GRIOT deck.')).toBeNull();
  });

  it('asks the screen to change tab through the contract, not internal state', async () => {
    const cmd = await renderEntries();
    await fireEvent.press(screen.getByText('Calendar'));
    expect(cmd.setTab).toHaveBeenCalledWith('calendar');
  });
});
