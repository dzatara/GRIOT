import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ErrorBoundary } from '../src/app/ErrorBoundary';
import { createCrashLog } from '../src/features/diagnostics/crashLog';
import { ThemeProvider } from '../src/ui/theme/useTheme';

/**
 * The net under the app, and the record it leaves.
 *
 * Both halves matter: catching the fault keeps the user out of a red screen, and recording it is the only
 * way anyone learns what happened on a phone that is not mine. Neither is visible in a passing render, so
 * each is asserted on its own.
 */

function buildLog() {
  let counter = 0;
  const writes: string[] = [];
  const log = createCrashLog({
    now: () => 1_700_000_000_000 + counter,
    newId: () => `c${++counter}`,
    sink: { write: (contents) => void writes.push(contents) },
    limit: 3,
  });
  return { log, writes };
}

function Boom(): never {
  throw new Error('card exploded');
}

describe('the crash log', () => {
  it('keeps the newest records, newest first, up to its limit', () => {
    const { log } = buildLog();

    log.record(new Error('first'), 'render');
    log.record(new Error('second'), 'unhandled');
    log.record(new Error('third'), 'promise');
    log.record('a string, not an Error', 'unhandled');
    log.record(new Error('fifth'), 'render');

    const kept = log.list();
    expect(kept).toHaveLength(3);
    expect(kept[0]?.message).toBe('fifth');
    expect(kept[2]?.message).toBe('third');
  });

  it('describes whatever it was handed, rather than assuming an Error', () => {
    const { log } = buildLog();

    expect(log.record('plain text', 'unhandled').message).toBe('plain text');
    expect(log.record({ code: 42 }, 'unhandled').message).toBe('{"code":42}');
    expect(log.record(new Error('with stack'), 'render').stack).toBeDefined();
  });

  it('exports JSON a person can read and attach to a bug report', () => {
    const { log } = buildLog();
    log.record(new Error('one'), 'render');

    const parsed = JSON.parse(log.exportJson()) as { count: number; crashes: { message: string }[] };
    expect(parsed.count).toBe(1);
    expect(parsed.crashes[0]?.message).toBe('one');
  });

  it('persists after every change, and survives a sink that throws', () => {
    const { log, writes } = buildLog();
    log.record(new Error('one'), 'render');
    log.record(new Error('two'), 'render');
    expect(writes).toHaveLength(2);

    const hostile = createCrashLog({
      now: () => 0,
      newId: () => 'x',
      sink: {
        write() {
          throw new Error('disk full');
        },
      },
    });

    // The recorder must not create the failure it exists to record.
    expect(() => hostile.record(new Error('boom'), 'render')).not.toThrow();
    expect(hostile.list()).toHaveLength(1);
  });
});

describe('the error boundary', () => {
  beforeEach(() => {
    // React logs the caught error itself; the test is about what our code does with it.
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('shows an announced fallback instead of a red screen, and records the fault', async () => {
    const seen: { source: string }[] = [];

    const view = await render(
      <ThemeProvider scheme="light">
        <ErrorBoundary onError={(_error, info) => void seen.push(info)}>
          <Boom />
        </ErrorBoundary>
      </ThemeProvider>,
    );

    expect(view.getByText('Something went wrong')).toBeTruthy();
    // Announced, not merely coloured: a screen reader must be told.
    expect(view.getByRole('alert')).toBeTruthy();
    expect(seen).toHaveLength(1);
    expect(seen[0]?.source.startsWith('render')).toBe(true);
  });

  it('lets the user back in with one action', async () => {
    let shouldThrow = true;
    function Sometimes() {
      if (shouldThrow) throw new Error('once');
      return <Text>recovered</Text>;
    }

    const view = await render(
      <ThemeProvider scheme="light">
        <ErrorBoundary>
          <Sometimes />
        </ErrorBoundary>
      </ThemeProvider>,
    );

    expect(view.getByText('Something went wrong')).toBeTruthy();

    shouldThrow = false;
    fireEvent.press(view.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(view.getByText('recovered')).toBeTruthy());
  });
});
