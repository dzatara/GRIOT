import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../src/ui/theme/useTheme';
import { PromptCard } from '../src/ui/components/PromptCard';
import { TimelineRow } from '../src/ui/components/TimelineRow';
import { RecordButton } from '../src/ui/components/RecordButton';
import { Waveform } from '../src/ui/components/Waveform';
import type { TimelineItemVM } from '../src/contracts/today';

function wrap(ui: React.ReactElement) {
  return render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
}

afterEach(async () => {
  await cleanup();
});

const baseItem: TimelineItemVM = {
  id: 'i1',
  title: 'Call Kofi',
  kind: 'task',
  kindLabel: 'Task',
  status: 'planned',
  statusLabel: 'Planned',
  startLabel: '09:00',
  lowConfidence: false,
  complete: false,
    reminder: false,
};

describe('PromptCard', () => {
  it('shows the question as a heading for the screen reader', async () => {
    await wrap(<PromptCard type="morning" prompt="What's today's plan?" />);
    expect(screen.getByRole('header', { name: "What's today's plan?" })).toBeTruthy();
  });

  it('marks which check-in this is', async () => {
    await wrap(<PromptCard type="evening" prompt="How did the day go?" />);
    expect(screen.getByText('Evening check-in')).toBeTruthy();
  });
});

describe('TimelineRow', () => {
  it('reads as one element with time, title and status', async () => {
    const onComplete = jest.fn();
    await wrap(<TimelineRow item={baseItem} onComplete={onComplete} onDelete={jest.fn()} />);
    const row = screen.getByRole('button', { name: /Call Kofi/ });
    expect(row).toBeTruthy();
    expect(screen.getByText('09:00')).toBeTruthy();
  });

  it('distinguishes done, partial and skipped in the accessible name', async () => {
    const statuses = [
      { status: 'done', statusLabel: 'Done' },
      { status: 'partial', statusLabel: 'Partly' },
      { status: 'skipped', statusLabel: 'Skipped' },
    ] as const;

    for (const entry of statuses) {
      const view = await wrap(
        <TimelineRow item={{ ...baseItem, ...entry }} onComplete={() => {}} onDelete={() => {}} />,
      );
      expect(screen.getByRole('button', { name: new RegExp(entry.statusLabel, 'i') })).toBeTruthy();
      await view.unmount();
    }
  });

  it('surfaces a low-confidence item in the row name, without duplicating it', async () => {
    await wrap(<TimelineRow item={{ ...baseItem, lowConfidence: true }} onComplete={() => {}} onDelete={() => {}} />);
    const matches = screen.getAllByLabelText(/check this/i);
    // Exactly one: the row. The badge inside it is hidden from the tree, so a screen
    // reader hears the confidence once, as part of the row.
    expect(matches).toHaveLength(1);
    expect(matches[0]?.props.accessibilityRole).toBe('button');
  });

  it('marks the row done when tapped', async () => {
    const onComplete = jest.fn();
    await wrap(<TimelineRow item={baseItem} onComplete={onComplete} onDelete={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: /Call Kofi/ }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('RecordButton', () => {
  it('names the action in each state', async () => {
    const cases = [
      { state: 'idle', label: /record/i },
      { state: 'recording', label: /stop/i },
      { state: 'processing', label: /organis/i },
    ] as const;

    for (const entry of cases) {
      const view = await wrap(<RecordButton state={entry.state} onPress={() => {}} />);
      expect(screen.getByRole('button', { name: entry.label })).toBeTruthy();
      await view.unmount();
    }
  });

  it('does not fire while disabled', async () => {
    const onPress = jest.fn();
    await wrap(<RecordButton state="disabled" onPress={onPress} />);
    const button = screen.getByRole('button', { name: /record/i });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(button.props.accessibilityState.disabled).toBe(true);
  });

  it('announces the recording state', async () => {
    await wrap(<RecordButton state="recording" onPress={() => {}} />);
    const button = screen.getByRole('button', { name: /stop/i });
    expect(button.props.accessibilityState.selected).toBe(true);
  });
});

describe('Waveform', () => {
  it('is a labelled indicator while recording', async () => {
    await wrap(<Waveform level={0.6} />);
    expect(screen.getByLabelText(/recording level/i)).toBeTruthy();
  });

  it('says it is paused rather than showing a frozen meter', async () => {
    await wrap(<Waveform level={0.2} paused />);
    expect(screen.getByLabelText(/paused/i)).toBeTruthy();
  });
});
interface RenderedNode {
  props?: { style?: { width?: number; height?: number; overflow?: string } };
  children?: (RenderedNode | string)[] | null;
}

/**
 * Walks the rendered tree the way a layout engine would see it. Used instead of
 * `UNSAFE_getAllByType`, which testing-library v14 removed.
 */
function collect(node: RenderedNode | (RenderedNode | string)[] | string | null, out: RenderedNode[] = []): RenderedNode[] {
  if (!node || typeof node === 'string') return out;
  if (Array.isArray(node)) {
    node.forEach((child) => collect(child, out));
    return out;
  }
  out.push(node);
  (node.children ?? []).forEach((child) => collect(child, out));
  return out;
}

describe('TimelineRow marks', () => {
  const row = (status: 'done' | 'partial' | 'skipped') => ({ ...baseItem, status, statusLabel: status });

  it('gives every state the same fixed mark box, so the ink centres line up', async () => {
    for (const status of ['done', 'partial', 'skipped'] as const) {
      const view = await wrap(<TimelineRow item={row(status)} onComplete={() => {}} onDelete={() => {}} />);
      const boxes = collect(view.toJSON() as unknown as RenderedNode).filter(
        (n) => n.props?.style?.width === 20 && n.props?.style?.height === 20,
      );
      expect(boxes.length).toBeGreaterThan(0);
      await view.unmount();
    }
  });

  it('draws the skipped rule rather than typing a dash', async () => {
    const view = await wrap(<TimelineRow item={row('skipped')} onComplete={() => {}} onDelete={() => {}} />);
    expect(view.queryByText('–')).toBeNull();
    await view.unmount();
  });

  it('distinguishes partial from done, and does not reuse the check', async () => {
    const done = await wrap(<TimelineRow item={row('done')} onComplete={() => {}} onDelete={() => {}} />);
    expect(done.getAllByText('✓')).toHaveLength(1);
    await done.unmount();

    const partial = await wrap(<TimelineRow item={row('partial')} onComplete={() => {}} onDelete={() => {}} />);
    expect(partial.queryByText('✓')).toBeNull();
    // The half disc is drawn, not typed, so its diameter is the token, not a glyph's ink.
    const discs = collect(partial.toJSON() as unknown as RenderedNode).filter(
      (n) =>
        n.props?.style?.overflow === 'hidden' &&
        typeof (n.props?.style as { borderRadius?: number })?.borderRadius === 'number',
    );
    expect(discs).toHaveLength(1);
    await partial.unmount();
  });
});
