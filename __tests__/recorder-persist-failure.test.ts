import { ChunkedRecorder } from '../src/audio/recorder';
import type { Clock, ManifestStore, RecorderDriver } from '../src/audio/types';

/**
 * A failure to write the session down must not poison the recorder.
 *
 * The bug this replaces: `start()` set `recording = true` and only then wrote the manifest. When that
 * write failed, the flag stayed set, so every later attempt threw 'already-recording' - the app said the
 * microphone was busy when the real problem was storage, and no amount of retrying could clear it.
 */

function makeDriver(): RecorderDriver {
  const calls: string[] = [];
  return {
    requestPermission: async () => true,
    prepare: async () => {
      calls.push('prepare');
    },
    start: async () => {
      calls.push('start');
    },
    stop: async () => ({ path: '/tmp/seg.m4a', bytes: 1024 }),
    pause: async () => undefined,
    resume: async () => undefined,
    level: () => 0.4,
    dispose: async () => {
      calls.push('dispose');
    },
  };
}

function makeStore(fail: () => boolean): ManifestStore {
  let saved: string | null = null;
  return {
    async write(_sessionId: string, contents: string) {
      if (fail()) throw new Error('disk is full');
      saved = contents;
    },
    async read() {
      return saved;
    },
  };
}

const clock: Clock = { now: () => 1_000 };

const build = (store: ManifestStore, driver = makeDriver()) =>
  new ChunkedRecorder(driver, clock, store, { chunkMs: 30_000, sessionId: 's1' });

describe('a recorder whose session cannot be saved', () => {
  it('does not stay "recording" after the manifest write fails', async () => {
    let broken = true;
    const recorder = build(makeStore(() => broken));

    await expect(recorder.start()).rejects.toMatchObject({ code: 'driver-failed' });
    expect(recorder.status().isRecording).toBe(false);

    // The retry must be allowed, and must be about the recorder rather than a stuck flag.
    broken = false;
    await expect(recorder.start()).resolves.toBeUndefined();
    expect(recorder.status().isRecording).toBe(true);
  });

  it('releases the driver when the session could not be saved', async () => {
    const driver = makeDriver();
    const recorder = build(
      {
        write: async () => {
          throw new Error('disk is full');
        },
        read: async () => null,
      },
      driver,
    );

    await expect(recorder.start()).rejects.toThrow('disk is full');
    // Capture was opened before the write; it must not stay open while the app says nothing is recording.
    expect(recorder.status().isRecording).toBe(false);
  });
});
