import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ErrorBoundary } from '../src/app/ErrorBoundary';
import { createCrashLog, parseCrashLog } from '../src/features/diagnostics/crashLog';
import { ThemeProvider } from '../src/ui/theme/useTheme';
import { I18nProvider } from '../src/ui/i18n/useT';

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

describe('reading the log back', () => {
  it('treats a missing, torn or wrongly shaped file as an empty log', () => {
    // Written by a process that may be killed mid-write: hostile input, not a trusted file.
    expect(parseCrashLog(null)).toEqual([]);
    expect(parseCrashLog('')).toEqual([]);
    expect(parseCrashLog('{"version": 1, "segm')).toEqual([]);
    expect(parseCrashLog('{"crashes":"not an array"}')).toEqual([]);
    expect(parseCrashLog('[{"no":"id"}]')).toEqual([]);
  });

  it('round-trips what the exporter wrote', () => {
    const { log } = buildLog();
    log.record(new Error('one'), 'render');

    const restored = parseCrashLog(log.exportJson());
    expect(restored).toHaveLength(1);
    expect(restored[0]?.message).toBe('one');
  });

  it('merges a restored log with what happened this run, newest first, without duplicates', () => {
    let counter = 0;
    const log = createCrashLog({ now: () => 2_000, newId: () => `n${++counter}`, limit: 5 });
    log.record(new Error('this run'), 'render');

    // What an earlier run left on disk. One shares an id with this run's record - the merge must not
    // double it, and the newer copy wins.
    log.restore([
      { id: 'old-1', at: 1_000, message: 'before the restart', source: 'unhandled' },
      { id: 'n1', at: 1_500, message: 'stale copy of this run', source: 'render' },
      { id: 'old-2', at: 500, message: 'older still', source: 'render' },
    ]);

    const messages = log.list().map((record) => record.message);
    expect(messages).toEqual(['this run', 'before the restart', 'older still']);
    expect(new Set(log.list().map((record) => record.id)).size).toBe(log.list().length);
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


/**
 * The handover, which is the whole delivery mechanism once nothing is uploaded.
 *
 * "Exported as JSON" was only half true: the log was written to the app's private directory and no screen
 * ever offered it to anyone. These pin that the fallback offers it and calls through.
 */
describe('sending the crash log', () => {
  it('offers the action and calls it when pressed', async () => {
    const onShare = jest.fn();
    const view = await render(
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <ErrorBoundary onShareReport={onShare}>
            <Boom />
          </ErrorBoundary>
        </I18nProvider>
      </ThemeProvider>,
    );

    const button = await view.findByLabelText('Send the crash log');
    fireEvent.press(button);
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it('does not offer it when the app passes no handler', async () => {
    const view = await render(
      <ThemeProvider scheme="light">
        <I18nProvider locale="en">
          <ErrorBoundary>
            <Boom />
          </ErrorBoundary>
        </I18nProvider>
      </ThemeProvider>,
    );
    await view.findByLabelText('Retry');
    expect(view.queryByLabelText('Send the crash log')).toBeNull();
  });
});
