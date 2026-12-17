/**
 * The audio capture boundary.
 *
 * The recorder never touches a platform API directly: it drives a `RecorderDriver`, so the logic
 * that actually matters — chunk rotation, crash recovery, latency accounting — is exercised in
 * tests against a driver that can fail on command.
 */

export type RecorderErrorCode =
  | 'permission-denied'
  | 'already-recording'
  | 'not-recording'
  | 'driver-failed';

export class RecorderError extends Error {
  readonly code: RecorderErrorCode;

  constructor(code: RecorderErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'RecorderError';
    this.code = code;
  }
}

/** One closed audio file. `file` is a bare name, never an absolute path (see D7). */
export interface RecorderSegment {
  index: number;
  file: string;
  startedAt: number;
  durationMs: number;
  bytes: number;
}

export interface RecorderManifest {
  version: 1;
  sessionId: string;
  createdAt: number;
  /** False while a session is open, so a manifest found with false is a crash to recover from. */
  closed: boolean;
  segments: RecorderSegment[];
}

export interface RecorderStatus {
  /** True while recording is paused: no audio is being written. */
  paused: boolean;
  isRecording: boolean;
  /** Elapsed inside the current segment, which is what the timer displays. */
  segmentElapsedMs: number;
  segmentIndex: number;
  /** 0..1, already normalised for the waveform. */
  level: number;
}

export interface RecorderDriver {
  /** Prompts or checks the microphone permission. Resolves false when refused. */
  requestPermission(): Promise<boolean>;
  prepare(): Promise<void>;
  start(): Promise<void>;
  /** Closes the current file and returns where it landed. */
  stop(): Promise<{ path: string; bytes: number }>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  /** Current input level, 0..1. */
  level(): number;
  dispose(): Promise<void>;
}

export interface Clock {
  now(): number;
}

/** Where manifests go. Kept separate so tests write to memory and the app writes to disk. */
export interface ManifestStore {
  write(sessionId: string, contents: string): Promise<void>;
  read(sessionId: string): Promise<string | null>;

  /**
   * Move a finished segment out of the recorder's cache into permanent storage and return the
   * **relative** path that goes in the manifest.
   *
   * The recorder writes to a cache directory, which the OS may evict. A journal entry whose audio
   * vanished in the night is worse than no entry, so the segment is adopted as soon as it closes.
   * Absolute paths are never stored: a restored backup must not point into another container.
   */
  adopt?(sessionId: string, sourceUri: string, fileName: string): Promise<string>;

  /** Where a manifest's relative path actually lives now. Playback and export both need this. */
  resolve?(sessionId: string, storedPath: string): string;

  /** Clear a session's manifest and files. A re-run must not inherit the previous take. */
  resetSession?(sessionId: string): Promise<void>;

  /** The segment's bytes, for diagnostics and export. */
  readBase64?(sessionId: string, storedPath: string): Promise<string>;
}

export interface RecorderOptions {
  /** How long a single file covers before it is closed and the next one opened. */
  chunkMs: number;
  sessionId: string;
  /** Turns a driver path into a bare file name. Defaults to the last path segment. */
  toFileName?: (path: string) => string;
  /**
   * Told when a manifest write fails. The audio segments are already on disk at that point, so this is a
   * metadata fault, not a lost recording - but it must not be silent, and it must not become an unhandled
   * promise rejection in the middle of someone's check-in.
   */
  onPersistFailure?: (cause: unknown) => void;
}

export const DEFAULT_CHUNK_MS = 30_000;

export const defaultToFileName = (path: string): string => {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? 'segment.m4a';
};
