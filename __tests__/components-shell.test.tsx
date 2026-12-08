import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ThemeProvider } from '../src/ui/theme/useTheme';
import { AppSheet } from '../src/ui/components/AppSheet';
import { MonthCalendar } from '../src/ui/components/MonthCalendar';

function wrap(ui: React.ReactElement) {
  return render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
}

afterEach(async () => {
  await cleanup();
});

describe('AppSheet', () => {
  it('renders nothing when closed', async () => {
    const view = await wrap(
      <AppSheet visible={false} onDismiss={() => {}} title="Morning check-in">
        <Text>content</Text>
      </AppSheet>,
    );
    expect(view.toJSON()).toBeNull();
  });

  it('is modal to assistive tech and offers an explicit dismiss', async () => {
    const onDismiss = jest.fn();
    await wrap(
      <AppSheet visible onDismiss={onDismiss} title="Morning check-in">
        <Text>content</Text>
      </AppSheet>,
    );

    expect(screen.getByLabelText('Morning check-in')).toBeTruthy();
    const dismiss = screen.getByRole('button', { name: /dismiss/i });
    await fireEvent.press(dismiss);
    expect(onDismiss).toHaveBeenCalled();
  });

  it('keeps its children reachable', async () => {
    await wrap(
      <AppSheet visible onDismiss={() => {}} title="Morning check-in">
        <Text>What's planned for today?</Text>
      </AppSheet>,
    );
    expect(screen.getByText("What's planned for today?")).toBeTruthy();
  });
});

describe('MonthCalendar', () => {
  const days = [
    { date: '2026-12-04', day: 4, hasEntries: false },
    { date: '2026-12-05', day: 5, hasEntries: true },
    { date: '2026-12-08', day: 8, hasEntries: true },
  ];

  it('labels each day with its count of entries', async () => {
    await wrap(
      <MonthCalendar monthLabel="December 2026" days={days} selectedDate="2026-12-08" onSelect={() => {}} />,
    );

    expect(screen.getByLabelText('5 December 2026, has entries')).toBeTruthy();
    expect(screen.getByLabelText('4 December 2026')).toBeTruthy();
  });

  it('marks the selection', async () => {
    await wrap(
      <MonthCalendar monthLabel="December 2026" days={days} selectedDate="2026-12-08" onSelect={() => {}} />,
    );
    expect(screen.getByLabelText(/8 December/).props.accessibilityState.selected).toBe(true);
  });

  it('reports the chosen date', async () => {
    const onSelect = jest.fn();
    await wrap(
      <MonthCalendar monthLabel="December 2026" days={days} selectedDate="2026-12-08" onSelect={onSelect} />,
    );
    await fireEvent.press(screen.getByLabelText(/5 December/));
    expect(onSelect).toHaveBeenCalledWith('2026-12-05');
  });
});
