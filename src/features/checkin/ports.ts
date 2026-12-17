import type { RecorderManifest } from '../../audio/types';

/**
 * The ports a check-in needs, kept as interfaces so the feature can be tested with a fake recorder and
 * a fake transcriber, and so the device implementation stays a choice at the edge of the app rather
 * than a fact woven through the logic.
 */

export interface RecorderPort {
  start(): Promise<void>;
  /** Stops and returns the manifest: the audio that actually exists, not a promise of it. */
  stop(): Promise<RecorderManifest>;
  pause(): void;
  resume(): void;
  /** 0..1, from the microphone. Zero means the microphone is off, not that the room is quiet. */
  level(): number;
  /**
   * Advances the chunker. The recorder owns no timer of its own, so whoever is recording has to call this:
   * without it, rotation never happens and a long check-in stays a single file.
   */
  tick(): Promise<void>;
}

export interface TranscriberPort {
  /**
   * Transcribes a whole recorded session. `segments` reports how much of it produced words: a partial
   * transcript is real, and the caller must be able to say so rather than implying full coverage.
   */
  transcribe(audio: RecorderManifest): Promise<{
    text: string;
    engine: string;
    language?: string;
    segments?: { total: number; transcribed: number; failed: number };
  }>;
}

export interface OrganisePort {
  /** Runs whatever is due now; `offline` tells the sheet to say the work is queued, not lost. */
  runOnce(): Promise<{ offline: boolean }>;
}
