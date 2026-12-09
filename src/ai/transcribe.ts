import {
  TranscribeError,
  type TranscribeDeps,
  type TranscribeLanguage,
  type TranscribeOutcome,
  type TranscribeRequest,
} from './types';

const SUPPORTED: readonly TranscribeLanguage[] = ['en', 'fr'];
const DEFAULT_ATTEMPTS = 2;
const RETRY_DELAY_MS = 400;

/**
 * Transcribes a closed chunk.
 *
 * Three rules, in order of how much they matter:
 *
 * 1. **The audio is never the cost of a failure.** No path in here deletes or moves a file. A
 *    failed transcription returns the file name and `retainAudio: true`, so the queue that called
 *    this can try again later, on another network, or hand it to a different engine.
 * 2. **Transient failures are retried; permanent ones are not.** A timeout gets a second attempt;
 *    a language the engine cannot do gets an error before it is ever asked, because retrying it
 *    would only waste the user's connection and their patience.
 * 3. **Silence is not an error to shout about.** An empty transcript is reported as `empty` with
 *    `retainAudio` set and no retries: there is nothing to retry, and the person may simply have
 *    paused.
 */
export async function transcribe(
  request: TranscribeRequest,
  deps: TranscribeDeps,
): Promise<TranscribeOutcome> {
  if (!SUPPORTED.includes(request.language)) {
    return {
      ok: false,
      code: 'unsupported-language',
      message: `No transcription for ${request.language}`,
      attempts: 0,
      retainAudio: true,
      file: request.file,
    };
  }

  const maxAttempts = Math.max(1, deps.maxAttempts ?? DEFAULT_ATTEMPTS);
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  let attempts = 0;
  let lastError: TranscribeError | null = null;

  while (attempts < maxAttempts) {
    attempts += 1;
    try {
      const result = await deps.engine.transcribe(request);

      if (result.text.trim() === '') {
        return {
          ok: false,
          code: 'empty',
          message: 'Nothing was said',
          attempts,
          retainAudio: true,
          file: request.file,
        };
      }

      return { ok: true, result: { ...result, language: request.language }, attempts };
    } catch (cause) {
      const error =
        cause instanceof TranscribeError
          ? cause
          : new TranscribeError('provider', cause instanceof Error ? cause.message : undefined);

      lastError = error;

      if (!error.retryable) break;
      if (attempts < maxAttempts) await sleep(RETRY_DELAY_MS * attempts);
    }
  }

  // Every failure leaves the way it arrived: with the audio still present and named.
  return {
    ok: false,
    code: lastError?.code ?? 'provider',
    message: lastError?.message ?? 'Transcription failed',
    attempts,
    retainAudio: true,
    file: request.file,
  };
}

/**
 * Whether an outcome should go back on the queue. Kept as a function so the queue's behaviour is
 * decided here, next to the reason it exists, rather than re-derived by each caller.
 */
export function isRetryable(outcome: TranscribeOutcome): boolean {
  if (outcome.ok) return false;
  return outcome.code === 'network' || outcome.code === 'timeout' || outcome.code === 'rate-limited';
}
