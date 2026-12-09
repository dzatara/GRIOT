import { ChunkedRecorder, recoverManifest } from '../src/audio/recorder';
import { parse, serialize, emptyManifest, withSegment } from '../src/audio/manifest';
import { RecorderError, type ManifestStore, type RecorderDriver } from '../src/audio/types';

/** A clock the test advances by hand, so rotation happens at exact milliseconds. */
function fakeClock(start = 1_000) {
  let value = start;
  return {
    now: () => value,
    advance: (ms: number) => {
      value += ms;
      return value;
    },
  };
}

/** In-memory manifests — the same contract the app satisfies with the filesystem. */
function fakeStore() {
  const files = new Map<string, string>();
  const store: ManifestStore = {
    write: async (id, contents) => {
      files.set(id, contents);
    },
    read: async (id) => files.get(id) ?? null,
  };
  return { store, files };
}

type DriverBehaviour = {
  permission?: boolean;
  failOnStart?: number;
  failOnStop?: number;
};

function fakeDriver(behaviour: DriverBehaviour = {}) {
  const calls = { permission: 0, prepare: 0, start: 0, stop: 0, dispose: 0 };
  let ownsFile = false;
  const level = 0.4;

  const driver: RecorderDriver = {
    requestPermission: async () => {
      calls.permission += 1;
      return behaviour.permission ?? true;
    },
    prepare: async () => {
      calls.prepare += 1;
    },
    start: async () => {
      calls.start += 1;
      if (behaviour.failOnStart === calls.start) throw new Error('microphone busy');
      ownsFile = true;
    },
    stop: async () => {
      calls.stop += 1;
      if (behaviour.failOnStop === calls.stop) throw new Error('disk full');
      ownsFile = false;
      return { path: `/data/audio/seg-${calls.stop}.m4a`, bytes: 1024 * calls.stop };
    },
    pause: async () => undefined,
    resume: async () => undefined,
    level: () => (ownsFile ? level : 0),
    dispose: async () => {
      calls.dispose += 1;
    },
  };

  return { driver, calls };
}

const options = { chunkMs: 30_000, sessionId: 'session-1' };

describe('ChunkedRecorder', () => {
  it('refuses to record without the microphone and writes nothing', async () => {
    const { driver } = fakeDriver({ permission: false });
    const { store, files } = fakeStore();
    const recorder = new ChunkedRecorder(driver, fakeClock(), store, options);

    await expect(recorder.start()).rejects.toMatchObject({ code: 'permission-denied' });
    expect(files.size).toBe(0);
  });

  it('closes one file per chunk instead of recording a single long file', async () => {
    const { driver, calls } = fakeDriver();
    const { store } = fakeStore();
    const clock = fakeClock();
    const recorder = new ChunkedRecorder(driver, clock, store, options);

    await recorder.start();

    // Three chunk boundaries: 0 → 30s → 60s → 90s.
    for (let chunk = 0; chunk < 3; chunk += 1) {
      clock.advance(30_000);
      await recorder.tick();
    }

    const stopped = await recorder.stop();
    expect(calls.stop).toBe(4); // three rotations plus the stop
    expect(stopped.segments.map((s) => s.index)).toEqual([0, 1, 2, 3]);
    expect(stopped.closed).toBe(true);
  });

  it('keeps every closed chunk when the driver dies mid-recording', async () => {
    const { driver } = fakeDriver({ failOnStop: 3 });
    const { store, files } = fakeStore();
    const clock = fakeClock();
    const recorder = new ChunkedRecorder(driver, clock, store, options);

    await recorder.start();
    clock.advance(30_000);
    await recorder.tick(); // segment 0 closed
    clock.advance(30_000);
    await recorder.tick(); // segment 1 closed
    clock.advance(30_000); // segment 2 is in flight when the disk gives up

    await expect(recorder.tick()).rejects.toThrow('disk full');

    // The manifest on disk is the last good one: one closed segment, still open.
    const written = files.get('session-1');
    expect(written).toBeDefined();
    const parsed = parse(written!);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.manifest.segments).toHaveLength(2);
      expect(parsed.manifest.closed).toBe(false);
    }

    const recovered = await recoverManifest('session-1', store);
    expect(recovered.segments).toHaveLength(2);
    expect(recovered.segments.map((seg) => seg.index)).toEqual([0, 1]);
    expect(recovered.crashed).toBe(true);
  });

  it('records its own start overhead, which is what the 0.5s gate measures on device', async () => {
    const { driver } = fakeDriver();
    const { store } = fakeStore();
    const clock = fakeClock();
    const recorder = new ChunkedRecorder(driver, clock, store, options);

    await recorder.start();
    // Every driver call is synchronous here, so anything above zero is our own bookkeeping.
    expect(recorder.startLatencyMs).toBe(0);
    expect(recorder.status().isRecording).toBe(true);
  });

  it('reports elapsed time inside the current chunk, not the whole session', async () => {
    const { driver } = fakeDriver();
    const { store } = fakeStore();
    const clock = fakeClock();
    const recorder = new ChunkedRecorder(driver, clock, store, options);

    await recorder.start();
    clock.advance(12_000);
    expect(recorder.status().segmentElapsedMs).toBe(12_000);

    clock.advance(20_000);
    await recorder.tick();
    expect(recorder.status().segmentIndex).toBe(1);
    expect(recorder.status().segmentElapsedMs).toBe(0);
  });

  it('will not start twice or stop what never started', async () => {
    const { driver } = fakeDriver();
    const { store } = fakeStore();
    const recorder = new ChunkedRecorder(driver, fakeClock(), store, options);

    await expect(recorder.stop()).rejects.toBeInstanceOf(RecorderError);
    await recorder.start();
    await expect(recorder.start()).rejects.toMatchObject({ code: 'already-recording' });
  });

  it('fails the whole start rather than pretending, when the driver refuses', async () => {
    const { driver } = fakeDriver({ failOnStart: 1 });
    const { store } = fakeStore();
    const recorder = new ChunkedRecorder(driver, fakeClock(), store, options);

    await expect(recorder.start()).rejects.toMatchObject({ code: 'driver-failed' });
    expect(recorder.status().isRecording).toBe(false);
  });
});

describe('manifest', () => {
  const segment = { index: 0, file: 'seg-0.m4a', startedAt: 1_000, durationMs: 30_000, bytes: 2048 };

  it('round-trips a session', () => {
    const manifest = withSegment(emptyManifest('s1', 1_000), segment);
    const result = parse(serialize(manifest));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.manifest.segments[0]).toEqual(segment);
  });

  it('refuses a truncated file instead of reading it as empty', () => {
    const truncated = serialize(emptyManifest('s1', 1_000)).slice(0, 30);
    expect(parse(truncated)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('refuses a version it does not understand', () => {
    const future = JSON.stringify({ ...emptyManifest('s1', 1_000), version: 2 });
    expect(parse(future)).toEqual({ ok: false, reason: 'unsupported-version' });
  });

  it('refuses absolute and negative values, so a restored backup cannot point elsewhere', () => {
    const absolute = withSegment(emptyManifest('s1', 1_000), { ...segment, file: '/tmp/seg-0.m4a' });
    expect(parse(serialize(absolute))).toEqual({ ok: false, reason: 'invalid-segment' });

    const negative = withSegment(emptyManifest('s1', 1_000), { ...segment, durationMs: -1 });
    expect(parse(serialize(negative))).toEqual({ ok: false, reason: 'invalid-segment' });
  });
});

describe('segments are adopted, not merely named', () => {
  /**
   * The recorder writes into a cache directory; the manifest must survive that directory being
   * evicted. It records a relative path inside permanent storage, and the store owns the move —
   * which is also what lets playback find the file later (a basename alone cannot).
   */
  it('stores the relative path the store hands back, not the driver path', async () => {
    const clock = fakeClock();
    const files = new Map<string, string>();
    const adopted: string[] = [];

    const store: ManifestStore = {
      write: async (id, contents) => {
        files.set(id, contents);
      },
      read: async (id) => files.get(id) ?? null,
      adopt: async (sessionId, sourceUri, fileName) => {
        adopted.push(sourceUri);
        return `${sessionId}/${fileName}`;
      },
      resolve: (sessionId, storedPath) => `file:///documents/audio/${storedPath}`,
    };

    const recorder = new ChunkedRecorder(fakeDriver().driver, clock, store, {
      chunkMs: 30_000,
      sessionId: 's1',
    });

    await recorder.start();
    await recorder.stop();

    const manifest = recorder.manifestSnapshot;
    expect(adopted).toHaveLength(1);
    expect(manifest.segments[0]!.file).toBe('s1/seg-1.m4a');
    expect(manifest.segments[0]!.file.startsWith('/')).toBe(false);
    // Resolving is what lets playback find the file later: relative path plus the audio root.
    expect(store.resolve?.('s1', manifest.segments[0]!.file)).toBe('file:///documents/audio/s1/seg-1.m4a');
  });
});
