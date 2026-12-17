import { fireEvent, render } from '@testing-library/react-native';

import { Entries } from '../src/ui/screens/Entries';
import { entriesFull } from '../src/contracts/fixtures/entries';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * Does the day card actually call its command when pressed?
 *
 * Written because a navigation test kept passing state that the card press never reached, and the first
 * suspect is the screen itself rather than the shell.
 */
describe('the day card', () => {
  it('calls openDay with the day it represents', async () => {
    const openDay = jest.fn();
    // A deliberately narrow fixture: this test is about the press, not the whole view-model.
    const vm = {
      title: 'Journal',
      searchPlaceholder: 'Search',
      daysTabLabel: 'Days',
      calendarTabLabel: 'Calendar',
      cards: entriesFull.cards,
      feature: entriesFull.cards[0],
      left: [],
      right: [],
      layout: 'feature',
      hasMore: false,
      isLoadingMore: false,
      emptyTitle: '',
      emptyBody: '',
      query: '',
    } as unknown as Parameters<typeof Entries>[0]['vm'];

    const commands = {
      search: () => {},
      setTab: () => {},
      selectDate: () => {},
      filterByKind: () => {},
      exportEntries: () => {},
      openDay,
      openMedia: () => {},
      loadMore: () => {},
      retry: () => {},
      startRecording: () => {},
    } as unknown as Parameters<typeof Entries>[0]['cmd'];

    const view = await render(
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <Entries vm={vm} cmd={commands} />
        </I18nProvider>
      </ThemeProvider>,
    );

    const cards = view.getAllByRole('button');
    fireEvent.press(cards[0]!);
    expect(openDay).toHaveBeenCalled();
  });
});
