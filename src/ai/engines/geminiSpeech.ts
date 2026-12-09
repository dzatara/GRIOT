import { TranscribeError, type TranscribeEngine, type TranscribeLanguage } from '../types';

/**
 * Google Gemini as a transcription engine — the free route.
 *
 * `gemini-3.5-transcribe` is on Google's free tier (no card, no billing account), which is why this
 * exists at all: it is the one provider a user can switch on for $0 and get real transcription.
 *
 * Confirmed from the docs (Dec 2026):
 *   POST https://generativelanguage.googleapis.com/v1beta/interactions
 *   headers: x-goog-api-key, Api-Revision: 2026-05-20
 *   model:   gemini-3.5-transcribe
 *   result:  steps[0].content[0].text  (raw REST) or output_text (SDK)
 *
 * NOT confirmed: the exact inline-audio block Google accepts on this endpoint. The docs describe
 * "inline base64 audio" and a 20 MB request ceiling, but publish only SDK examples. So the body is
 * built in one small function below, marked as the one thing to verify with a real key — the rest of
 * this file (auth, timeout, error mapping, parsing) is ours and is tested.
 */

const HOST = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MODEL = 'gemini-3.5-transcribe';
const API_REVISION = '2026-05-20';
const TIMEOUT_MS = 30_000;
const MAX_INLINE_BYTES = 20 * 1024 * 1024;

/** BCP-47, because the model takes language hints rather than two-letter codes. */
const LANGUAGE_CODE: Record<TranscribeLanguage, string> = { en: 'en-US', fr: 'fr-FR' };

export interface GeminiDeps {
  read(file: string): Promise<{ bytes: Uint8Array; mimeType: string; filename: string }>;
  fetchImpl?: (input: string, init: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}

function toBase64(bytes: Uint8Array): string {
  // Hermes has no Buffer; this is the portable path.
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]!);
  }
  // eslint-disable-next-line no-undef
  return typeof btoa === 'function' ? btoa(binary) : '';
}

/**
 * The single unverified piece. Kept separate so confirming it against a live key is a one-line
 * change, and so nobody mistakes the rest of the engine's correctness for this body's.
 */
export function buildGeminiBody(
  base64: string,
  mimeType: string,
  language: TranscribeLanguage,
): unknown {
  return {
    model: MODEL,
    input: [{ type: 'audio', data: base64, mime_type: mimeType }],
    generation_config: { transcription_config: { language_codes: [LANGUAGE_CODE[language]] } },
  };
}

function extractText(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const body = payload as {
    output_text?: unknown;
    steps?: Array<{ content?: Array<{ text?: unknown }> }>;
  };
  if (typeof body.output_text === 'string') return body.output_text;
  const first = body.steps?.[0]?.content?.[0]?.text;
  return typeof first === 'string' ? first : undefined;
}

export function createGeminiSpeechEngine(apiKey: string, deps: GeminiDeps): TranscribeEngine {
  const fetchImpl = deps.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;

  return {
    name: `gemini:${MODEL}`,

    async transcribe(request) {
      const audio = await deps.read(request.file);

      if (audio.bytes.byteLength > MAX_INLINE_BYTES) {
        throw new TranscribeError(
          'provider',
          'This chunk is larger than the 20 MB inline limit; upload it instead',
          false,
        );
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let response: Response;
      try {
        response = await fetchImpl(HOST, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'Api-Revision': API_REVISION,
          },
          body: JSON.stringify(buildGeminiBody(toBase64(audio.bytes), audio.mimeType, request.language)),
          signal: controller.signal,
        });
      } catch (cause) {
        const aborted = cause instanceof Error && cause.name === 'AbortError';
        throw new TranscribeError(
          aborted ? 'timeout' : 'endpoint-unreachable',
          aborted ? 'Gemini did not answer in time' : 'Gemini could not be reached',
          true,
        );
      } finally {
        clearTimeout(timer);
      }

      if (response.status === 429) {
        throw new TranscribeError('rate-limited', 'Gemini free-tier quota reached', true);
      }
      if (response.status === 401 || response.status === 403) {
        // A dead or wrong key is the user's to fix, and retrying it just burns time.
        throw new TranscribeError('provider', 'Gemini rejected the API key', false);
      }
      if (!response.ok) {
        throw new TranscribeError('provider', `Gemini answered ${response.status}`, response.status >= 500);
      }

      const payload = await response.json().catch(() => null);
      const text = extractText(payload);

      if (typeof text !== 'string') {
        throw new TranscribeError('provider', 'Gemini answered without a transcript', false);
      }

      return { text, language: request.language, engine: `gemini:${MODEL}` };
    },
  } satisfies TranscribeEngine;
}
