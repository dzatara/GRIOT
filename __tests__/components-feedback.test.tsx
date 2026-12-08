import { cleanup, render, screen } from '@testing-library/react-native';

import { tokens } from '../src/ui/tokens.generated';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { TypeChip } from '../src/ui/components/TypeChip';
import { ConfidenceBadge } from '../src/ui/components/ConfidenceBadge';
import { EmptyState } from '../src/ui/components/EmptyState';
import { InlineError } from '../src/ui/components/InlineError';
import { Toast } from '../src/ui/components/Toast';

/**
 * Accessibility is part of a component, not a later pass. These assertions are what
 * "accessibility checks pass" means: a screen reader has a role and a name for every
 * element, and hidden things are hidden from it.
 *
 * testing-library v14 renders asynchronously, so every mount is awaited.
 */
function wrap(ui: React.ReactElement) {
  return render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
}

// RNTL v14 renders asynchronously; unmount explicitly so one test's tree cannot answer
// the next test's queries.
afterEach(async () => {
  await cleanup();
});

describe('TypeChip', () => {
  it('exposes the kind as readable text', async () => {
    await wrap(<TypeChip kind="task" />);
    expect(screen.getByText('Task')).toBeTruthy();
  });

  it('translates every kind rather than leaking the raw enum', async () => {
    const kinds = ['task', 'activity', 'thought', 'idea', 'dream', 'expense', 'win', 'note'] as const;
    for (const kind of kinds) {
      const view = await wrap(<TypeChip kind={kind} />);
      expect(screen.getByText(kind.charAt(0).toUpperCase() + kind.slice(1))).toBeTruthy();
      await view.unmount();
    }
  });
});

describe('ConfidenceBadge', () => {
  it('renders nothing when not needed', async () => {
    const view = await wrap(<ConfidenceBadge visible={false} />);
    expect(view.toJSON()).toBeNull();
  });

  it('renders a labelled badge when needed', async () => {
    await wrap(<ConfidenceBadge visible />);
    expect(screen.getByLabelText(/check this/i)).toBeTruthy();
  });
});

describe('EmptyState', () => {
  it('renders title, body and one action', async () => {
    const onPress = jest.fn();
    await wrap(
      <EmptyState
        title="Nothing yet"
        body="Body copy here"
        actionLabel="Record"
        onPress={onPress}
      />,
    );

    expect(screen.getByText('Nothing yet')).toBeTruthy();
    expect(screen.getByText('Body copy here')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Record' })).toBeTruthy();
  });

  it('works without an action', async () => {
    await wrap(<EmptyState title="Nothing yet" body="Nothing to do." />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('InlineError', () => {
  it('is announced as an alert and names its retry action', async () => {
    const onRetry = jest.fn();
    await wrap(<InlineError message="Could not save" onRetry={onRetry} retryLabel="Try again" />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Could not save')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Toast', () => {
  it('carries its message', async () => {
    await wrap(<Toast message="Draft kept" />);
    expect(screen.getByText('Draft kept')).toBeTruthy();
  });

  it('renders nothing without a message', async () => {
    const view = await wrap(<Toast message={null} />);
    expect(view.toJSON()).toBeNull();
  });
});

describe('touch target floor', () => {
  it('stays at or above 44 points in the token set', () => {
    expect(tokens.size.touchTarget).toBeGreaterThanOrEqual(44);
  });
});
