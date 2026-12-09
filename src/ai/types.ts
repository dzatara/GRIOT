/**
 * Speech-to-text boundary.
 *
 * Same shape as the recorder: the service owns the rules (language, retries, what happens to audio
 * when a provider fails) and an engine owns the network. That split is what lets "a failure keeps
 * the audio" be proved without a provider account.
 */

export type TranscribeLanguage = 'en' | 'fr';

export type TranscribeFailureCode =
  | 'network'
  | 'timeout'
  | 'provider'
  | 'rate-limited'
  | 'unsupported-language'
  | 'empty'
  /** The bundled model is not present in this build (Expo Go, or a stripped install). */
  | 'model-unavailable'
  /** The user's own endpoint is unreachable or refused us. Falls back to the device model. */
  | 'endpoint-unreachable';

export interface TranscribeRequest {
  /** Bare file name of a closed chunk. Never an absolute path (see D8). */
  file: string;
  language: TranscribeLanguage;
}

export interface TranscriptResult {
  text: string;
  language: TranscribeLanguage;
  engine: string;
  /** Confidence when the engine reports one; absent is not the same as zero. */
  confidence?: number;
}

export interface TranscribeEngine {
  readonly name: string;
  transcribe(request: TranscribeRequest): Promise<TranscriptResult>;
}

export class TranscribeError extends Error {
  readonly code: TranscribeFailureCode;
  readonly retryable: boolean;

  constructor(code: TranscribeFailureCode, message?: string, retryable = false) {
    super(message ?? code);
    this.name = 'TranscribeError';
    this.code = code;
    this.retryable = retryable;
  }
}

/**
 * What the caller gets back. A failure always carries `retainAudio: true` and the file, because the
 * audio outlives the attempt: it is the only irreplaceable thing in the pipeline.
 */
export type TranscribeOutcome =
  | { ok: true; result: TranscriptResult; attempts: number }
  | {
      ok: false;
      code: TranscribeFailureCode;
      message: string;
      attempts: number;
      retainAudio: true;
      file: string;
    };

export interface TranscribeDeps {
  engine: TranscribeEngine;
  /** Attempts per chunk, including the first. Transient codes only. */
  maxAttempts?: number;
  /** Injected so a test can prove it is never called on a failure path. */
  deleteAudio?: (file: string) => Promise<void>;
  sleep?: (ms: number) => Promise<void>;
}
