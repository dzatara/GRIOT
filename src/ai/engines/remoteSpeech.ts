import { TranscribeError, type TranscribeEngine } from '../types';
import { type AiEndpointConfig } from '../endpoint';

/** Reads a closed chunk as bytes. Injected so the engine can be tested without a filesystem. */
export interface AudioReader {
  read(file: string): Promise<{ bytes: Uint8Array; mimeType: string; filename: string }>;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * The user's own transcription API, spoken to over the one shape almost every provider imitates:
 * `POST {base}/audio/transcriptions` with a multipart body of `file`, `model`, `language`.
 *
 * Deliberately dumb about the answer: it accepts `{ text }` or `{ transcript }`, because rejecting
 * a provider over a field name would be our problem, not theirs.
 */
export function createRemoteSpeechEngine(
  config: AiEndpointConfig,
  deps: { reader: AudioReader; fetchImpl?: FetchLike; timeoutMs?: number },
): TranscribeEngine {
  const fetchImpl: FetchLike = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return {
    name: `own:${config.transcribeModel}`,

    async transcribe(request) {
      const audio = await deps.reader.read(request.file).catch((cause: unknown) => {
        throw new TranscribeError(
          'provider',
          `Could not read ${request.file}: ${cause instanceof Error ? cause.message : 'unknown'}`,
          false,
        );
      });

      const body = new FormData();
      // Copy into a plain ArrayBuffer: RN's Blob typing rejects a view over a shared buffer.
      const buffer = audio.bytes.buffer.slice(
        audio.bytes.byteOffset,
        audio.bytes.byteOffset + audio.bytes.byteLength,
      ) as ArrayBuffer;
      const blob = new Blob([buffer], { type: audio.mimeType });
      body.append('file', blob, audio.filename);
      body.append('model', config.transcribeModel);
      body.append('language', request.language);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let response: Response;
      try {
        response = await fetchImpl(`${config.baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.apiKey}` },
          body,
          signal: controller.signal,
        });
      } catch (cause) {
        const aborted = cause instanceof Error && cause.name === 'AbortError';
        throw new TranscribeError(
          aborted ? 'timeout' : 'endpoint-unreachable',
          aborted ? 'The endpoint did not answer in time' : 'The endpoint could not be reached',
          true,
        );
      } finally {
        clearTimeout(timer);
      }

      if (response.status === 429) {
        throw new TranscribeError('rate-limited', 'The endpoint asked us to slow down', true);
      }
      if (!response.ok) {
        // The provider's message may quote the key back at us; keep only the status.
        throw new TranscribeError('provider', `The endpoint answered ${response.status}`, response.status >= 500);
      }

      const payload = (await response.json().catch(() => null)) as
        | { text?: unknown; transcript?: unknown }
        | null;
      const text = typeof payload?.text === 'string' ? payload.text : payload?.transcript;

      if (typeof text !== 'string') {
        throw new TranscribeError('provider', 'The endpoint answered without a transcript', false);
      }

      return {
        text,
        language: request.language,
        engine: `own:${config.transcribeModel}`,
      };
    },
  } satisfies TranscribeEngine;
}
