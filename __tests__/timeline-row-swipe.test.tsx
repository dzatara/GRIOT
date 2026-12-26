import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { TimelineItemVM } from '../src/contracts/today';
import { TimelineRow, swipeVerb } from '../src/ui/components/TimelineRow';
import { I18nProvider } from '../src/ui/i18n/useT';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The swipe, which broke once already.
 *
 * It was attached to the view inside the Pressable while the tap was fixed, and a Pressable claims the
 * responder the moment a finger lands: the pan handlers never saw a move, so every row was unsweepable and
 * nothing on screen said so. These tests hold the arrangement, not just the arithmetic.
 */
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const item: TimelineItemVM = {
  id: 'i1',
  title: 'Call the studio',
  kind: 'task',
  kindLabel: 'Task',
  status: 'planned',
  statusLabel: 'Planned',
  lowConfidence: false,
  complete: false,
  reminder: false,
};

async function draw(onComplete = jest.fn(), onDelete = jest.fn()) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <TimelineRow item={item} onComplete={onComplete} onDelete={onDelete} />
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { onComplete, onDelete };
}

describe('the row swipe', () => {
  it('keeps the gesture on the wrapper, above the pressable row', async () => {
    await draw();

    const wrapper = screen.getByTestId('row-i1');
    expect(typeof wrapper.props.onMoveShouldSetResponderCapture).toBe('function');
    expect(typeof wrapper.props.onMoveShouldSetResponder).toBe('function');

    // And the row itself is still a button for taps and screen readers.
    const row = screen.getByRole('button', { name: /Call the studio/ });
    expect(row.props.onMoveShouldSetResponderCapture).toBeUndefined();
  });

  it('reads a long swipe as a verb and a short one as nothing', () => {
    expect(swipeVerb(120)).toBe('done');
    expect(swipeVerb(-120)).toBe('delete');
    expect(swipeVerb(40)).toBeNull();
    expect(swipeVerb(-40)).toBeNull();
    expect(swipeVerb(96)).toBe('done');
    expect(swipeVerb(-96)).toBe('delete');
  });
});
