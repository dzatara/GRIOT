import {
  closedManifest,
  emptyManifest,
  parse,
  serialize,
  withSegment,
} from './manifest';
import {
  DEFAULT_CHUNK_MS,
  RecorderError,
  defaultToFileName,
  type Clock,
  type ManifestStore,
  type RecorderDriver,
  type RecorderManifest,
  type RecorderOptions,
  type RecorderSegment,
  type RecorderStatus,
} from './types';

/**
 * Chunked, crash-tolerant recording.
 *
 * One long file is the natural thing to write and the worst thing to lose: a crash at minute 19 of
 * a 20-minute thought leaves nothing playable. So the recording is closed and reopened every
 * `chunkMs`, and the manifest is rewritten after each close. The worst case is therefore one
 * segment — and every closed segment is indexed before the next one starts.
 *
 * The service owns no platform API and no timer of its own: the host calls `tick()` on an interval
 * and the tests call it with a clock they control, which is how rotation becomes deterministic.
 */
export class ChunkedRecorder {
  private readonly driver: RecorderDriver;
  private readonly clock: Clock;
  private readonly store: ManifestStore;
  private readonly chunkMs: number;
  private readonly toFileName: (path: string) => string;
  /** Called when a manifest write fails; the audio is already safe, the metadata is not. */
  private readonly onPersistFailure?: (cause: unknown) => void;

  private manifest: RecorderManifest;
  private segmentStartedAt = 0;
  private index = 0;
  private recording = false;
  /** Paused is a real state: the mic keeps writing unless the driver is told to stop, and a paused
   *  recording must not rotate (that would file a zero-length segment every chunkMs). */
  private paused = false;
  private pausedAt = 0;
  /** Overhead of our own start path, in ms. Device latency is measured separately (T12 gate). */
  private lastStartLatencyMs = 0;

  constructor(driver: RecorderDriver, clock: Clock, store: ManifestStore, options: RecorderOptions) {
    this.driver = driver;
    this.clock = clock;
    this.store = store;
    this.chunkMs = options.chunkMs > 0 ? options.chunkMs : DEFAULT_CHUNK_MS;
    this.toFileName = options.toFileName ?? defaultToFileName;
    this.onPersistFailure = options.onPersistFailure;
    this.manifest = emptyManifest(options.sessionId, clock.now());
  }

  get manifestSnapshot(): RecorderManifest {
    return this.manifest;
  }

  get startLatencyMs(): number {
    return this.lastStartLatencyMs;
  }

  async start(): Promise<void> {
    if (this.recording) throw new RecorderError('already-recording');

    const startedAt = this.clock.now();

    const granted = await this.driver.requestPermission();
    if (!granted) throw new RecorderError('permission-denied', 'Microphone permission was refused');

    try {
      await this.driver.prepare();
      await this.driver.start();
    } catch (cause) {
      throw new RecorderError('driver-failed', cause instanceof Error ? cause.message : undefined);
    }

    this.recording = true;
    this.index = 0;
    this.segmentStartedAt = this.clock.now();
    this.lastStartLatencyMs = this.segmentStartedAt - startedAt;

    // Written before any audio exists: a crash during the first chunk still leaves a session the
    // recovery path can see, rather than an orphaned file nobody knows about.
    try {
      this.manifest = emptyManifest(this.manifest.sessionId, this.manifest.createdAt);
      await this.persist();
    } catch (cause) {
      // A session that cannot be written down must not stay "recording": the flag is what every later
      // start() checks, so leaving it set turned one storage failure into a recorder that refused
      // every retry with 'already-recording' - a misleading error about the wrong subsystem.
      this.recording = false;
      await this.driver.dispose().catch(() => undefined);
      throw new RecorderError(
        'driver-failed',
        cause instanceof Error ? cause.message : 'the session could not be saved',
      );
    }
  }

  /** Closes the current file and opens the next one. Called by `tick()` or by the host on stop. */
  async rotate(): Promise<void> {
    if (!this.recording) throw new RecorderError('not-recording');
    await this.closeSegment();
    try {
      await this.persist();
    } catch (cause) {
      this.recording = false;
      await this.driver.dispose().catch(() => undefined);
      throw new RecorderError(
        'driver-failed',
        cause instanceof Error ? cause.message : 'the session could not be saved',
      );
    }
    this.index += 1;
    this.segmentStartedAt = this.clock.now();

    try {
      await this.driver.prepare();
      await this.driver.start();
    } catch (cause) {
      // The session is over: a rotation that cannot reopen would otherwise report itself as
      // recording while writing nothing.
      this.recording = false;
      throw new RecorderError('driver-failed', cause instanceof Error ? cause.message : undefined);
    }
  }

  async stop(): Promise<RecorderManifest> {
    if (!this.recording) throw new RecorderError('not-recording');

    await this.closeSegment();
    this.manifest = closedManifest(this.manifest);
    await this.persist();
    this.recording = false;
    await this.driver.dispose();

    return this.manifest;
  }

  /**
   * Pauses capture. The driver stops writing, and the chunk clock is anchored at the resume, so the
   * paused span is not counted as audio that exists.
   */
  async pause(): Promise<void> {
    if (!this.recording) throw new RecorderError('not-recording');
    if (this.paused) return;
    await this.driver.pause();
    this.paused = true;
    this.pausedAt = this.clock.now();
  }

  async resume(): Promise<void> {
    if (!this.recording) throw new RecorderError('not-recording');
    if (!this.paused) return;
    await this.driver.resume();
    this.paused = false;
    // Carry the pause forward rather than letting the next tick see an hour of elapsed chunk time.
    this.segmentStartedAt += this.clock.now() - this.pausedAt;
  }

  /** Called by the host every ~200ms. Rotates when the current chunk has run its course. */
  async tick(): Promise<void> {
    if (!this.recording || this.paused) return;
    const elapsed = this.clock.now() - this.segmentStartedAt;
    if (elapsed < this.chunkMs) return;

    // Deliberately not caught here: a rotation that cannot be written must end the session, and the
    // caller owns that decision. The host's timer is responsible for catching it - an unhandled rejection
    // over a live recording was the device symptom, and swallowing it here would hide the fault instead.
    await this.rotate();
  }

  status(): RecorderStatus {
    return {
      isRecording: this.recording,
      paused: this.paused,
      segmentElapsedMs: this.recording ? this.clock.now() - this.segmentStartedAt : 0,
      segmentIndex: this.index,
      // While paused the meter reads zero because the microphone is not being read - which is the
      // same thing the UI means by zero, so this is accurate rather than a placeholder.
      level: this.recording && !this.paused ? this.driver.level() : 0,
    };
  }

  private async closeSegment(): Promise<void> {
    const startedAt = this.segmentStartedAt;
    const { path, bytes } = await this.driver.stop();

    // Adopt before indexing: a segment that is in the manifest but still only in cache can be
    // evicted out from under us, leaving an entry nobody can play.
    const fileName = this.toFileName(path);
    const stored =
      this.store.adopt && this.store.adopt !== undefined
        ? await this.store.adopt(this.manifest.sessionId, path, fileName)
        : fileName;

    const segment: RecorderSegment = {
      index: this.index,
      file: stored,
      startedAt,
      durationMs: Math.max(0, this.clock.now() - startedAt),
      bytes,
    };
    this.manifest = withSegment(this.manifest, segment);
  }

  private async persist(): Promise<void> {
    await this.store.write(this.manifest.sessionId, serialize(this.manifest));
  }
}

/**
 * Reads whatever a crash left behind. Segments named in a manifest are the truth; files on disk
 * that no manifest mentions are not adopted, because a half-written chunk is indistinguishable
 * from a corrupt one and a player must never be pointed at it.
 */
export async function recoverManifest(
  sessionId: string,
  store: ManifestStore,
): Promise<{ segments: RecorderSegment[]; crashed: boolean }> {
  const text = await store.read(sessionId);
  if (!text) return { segments: [], crashed: false };

  const result = parse(text);
  if (!result.ok) throw new RecorderError('driver-failed', `Unreadable manifest: ${result.reason}`);

  return { segments: result.manifest.segments, crashed: !result.manifest.closed };
}
