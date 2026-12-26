import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { checkinReview } from '../src/contracts/fixtures/checkin';
import type { ScreenState } from '../src/contracts/common';
import { ItemGlyph } from '../src/ui/components/ItemGlyph';
import { CheckInSheet } from '../src/ui/screens/CheckInSheet';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The step after a check-in is recorded.
 *
 * It used to open on a list of extracted chores with a single save control: the sentence the person had just
 * spoken was nowhere on the screen that exists to confirm it. The requirement now is the words themselves,
 * and three plain controls — edit, record again, keep.
 */
const ready = { status: 'ready' } as ScreenState;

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

const commands = {
  save: jest.fn(),
  toggleEditing: jest.fn(),
  reRecord: jest.fn(),
  openFullReview: jest.fn(),
  dismiss: jest.fn(),
  startRecording: jest.fn(),
} as never;

describe('the review step', () => {
  it('puts the words on screen, not only the items they produced', async () => {
    await wrap(<CheckInSheet vm={checkinReview} state={ready} commands={commands} visible />);

    expect(screen.getByText(checkinReview.transcript!)).toBeTruthy();
    expect(screen.getByText(checkinReview.transcriptLabel)).toBeTruthy();
  });

  it('offers edit, record again, and save', async () => {
    await wrap(<CheckInSheet vm={checkinReview} state={ready} commands={commands} visible />);

    expect(screen.getByRole('button', { name: checkinReview.editLabel })).toBeTruthy();
    expect(screen.getByRole('button', { name: checkinReview.reRecordLabel })).toBeTruthy();
    expect(screen.getByRole('button', { name: checkinReview.savedLabel })).toBeTruthy();
  });

  it('shows a field holding the words once editing is open', async () => {
    await wrap(
      <CheckInSheet
        vm={{ ...checkinReview, editingTranscript: true }}
        state={ready}
        commands={commands}
        visible
      />,
    );

    // The field carries the words as its value and the transcript label as its name: a screen reader user must
    // be able to tell what they are correcting.
    expect(screen.getByLabelText(checkinReview.transcriptLabel).props.value).toBe(checkinReview.transcript);
  });

  it('cannot save a review with no words and no items', async () => {
    await wrap(
      <CheckInSheet
        vm={{ ...checkinReview, transcript: '   ', items: [], canSave: false }}
        state={ready}
        commands={commands}
        visible
      />,
    );

    expect(screen.getByRole('button', { name: checkinReview.savedLabel })).toBeDisabled();
  });
});

/**
 * The two kinds at a glance.
 *
 * A list that mixes work with what was said has to separate them before you read the words: "Call the studio"
 * could be either. The mark is decorative - the row's own name already ends with "Task" or "Note" - so the test
 * checks the shape exists per kind, not that it is announced twice.
 */
describe('the row glyph', () => {
  it('marks a task with a clipboard and a written item with quotes', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <ItemGlyph kind="task" />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('glyph-task', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('glyph-note', { includeHiddenElements: true })).toBeNull();

    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <ItemGlyph kind="note" />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('glyph-note', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('glyph-task', { includeHiddenElements: true })).toBeNull();
  });

  it('is hidden from assistive tech', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <ThemeProvider scheme="light">
          <ItemGlyph kind="task" />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('glyph-task', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
  });
});
