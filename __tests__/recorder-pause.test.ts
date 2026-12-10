import { ChunkedRecorder } from '../src/audio/recorder';
import type { RecorderDriver, ManifestStore } from '../src/audio/types';

/**
 * Pausing is a promise about audio: while paused, nothing is written and the clock does not count.
 *
 * The bug this replaces was invisible to the UI - pause was a no-op on the port, so the red record dot
 * stayed on and the file kept growing. These tests pin the three things that make pause real.
 */

const makeDriver = () => {
  const calls: string[] = [];
  let level = 0.42;
  const driver: RecorderDriver = {
    requestPermission: async () => true,
    prepare: async () => {
      calls.push('prepare');
    },
    start: async () => {
      calls.push('start');
    },
    stop: async () => {
      calls.push('stop');
      return { path: 'seg.m4a', bytes: 100 };
    },
    pause: async () => {
      calls.push('pause');
      level = 0;
    },
    resume: async () => {
      calls.push('resume');
      level = 0.5;
    },
    level: () => level,
    dispose: async () => {
      calls.push('dispose');
    },
  };
  return { driver, calls };
};

const memoryStore = (): ManifestStore => {
  let saved = '';
  return {
    write: async (_id, contents) => {
      saved = contents;
    },
    read: async () => saved || null,
    adopt: async (_id, path) => path,
    remove: async () => {},
  } as ManifestStore;
};

const makeClock = () => {
  let t = 1_000;
  return { now: () => t, advance: (ms: number) => (t += ms) };
};

const build = () => {
  const { driver, calls } = makeDriver();
  const clock = makeClock();
  const recorder = new ChunkedRecorder(driver, { now: clock.now }, memoryStore(), {
    chunkMs: 30_000,
    sessionId: 's-pause',
  });
  return { recorder, calls, clock };
};

describe('pause is a real state, not a decoration', () => {
  it('tells the driver to stop and reports itself as paused', async () => {
    const { recorder, calls } = build();
    await recorder.start();
    await recorder.pause();

    expect(calls).toContain('pause');
    expect(recorder.status().paused).toBe(true);
    // The meter reads zero because the mic is not being read - not because the room went quiet.
    expect(recorder.status().level).toBe(0);
  });

  it('does not rotate while paused, so no empty segments are filed', async () => {
    const { recorder, calls, clock } = build();
    await recorder.start();
    await recorder.pause();

    clock.advance(120_000); // two chunk lengths
    await recorder.tick();

    // One start only: the paused span must not open a new chunk every 30s.
    expect(calls.filter((call) => call === 'start')).toHaveLength(1);
    expect(recorder.manifestSnapshot.segments).toHaveLength(0);
  });

  it('keeps the paused time out of the chunk clock on resume', async () => {
    const { recorder, calls, clock } = build();
    await recorder.start();
    await recorder.pause();
    clock.advance(50_000);
    await recorder.resume();

    // 50s were spent paused; only 1s of capture since resuming.
    clock.advance(1_000);
    await recorder.tick();
    expect(calls.filter((call) => call === 'start')).toHaveLength(1);

    clock.advance(30_000);
    await recorder.tick();
    expect(calls.filter((call) => call === 'start')).toHaveLength(2);
  });

  it('refuses to pause when nothing is recording', async () => {
    const { recorder } = build();
    await expect(recorder.pause()).rejects.toThrow();
  });
});
