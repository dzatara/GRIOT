/**
 * The user's own AI endpoint.
 *
 * Two engines share one config: transcription and the organiser. That is deliberate — someone who
 * has their own key expects to set it once, not per feature.
 *
 * The rules in here are the security boundary of the whole feature:
 *
 * - **HTTPS only**, except a loopback address, because a key posted over plain HTTP on a shared
 *   network is a leaked key and the audio is somebody's diary.
 * - **No credentials in the URL.** `https://user:pass@host` gets logged by proxies and pasted into
 *   issues; a rejected config is better than a silent leak.
 * - The key lives in secure storage, never in the transcript or the log.
 */

export interface AiEndpointConfig {
  /** Base URL of an OpenAI-compatible API, e.g. https://api.example.com/v1 */
  baseUrl: string;
  apiKey: string;
  /** Model id for /audio/transcriptions. */
  transcribeModel: string;
  /** Model id for chat/JSON work; optional so a transcription-only setup is valid. */
  organiseModel?: string;
}

export type EndpointProblem =
  | 'empty'
  | 'not-a-url'
  | 'insecure-transport'
  | 'credentials-in-url'
  | 'no-api-key'
  | 'no-transcribe-model';

export type EndpointValidation =
  | { ok: true; normalised: AiEndpointConfig }
  | { ok: false; problem: EndpointProblem };

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1', '10.0.2.2']);

export function validateEndpoint(config: Partial<AiEndpointConfig>): EndpointValidation {
  const baseUrl = (config.baseUrl ?? '').trim();
  const apiKey = (config.apiKey ?? '').trim();
  const transcribeModel = (config.transcribeModel ?? '').trim();

  if (!baseUrl && !apiKey && !transcribeModel) return { ok: false, problem: 'empty' };
  if (!apiKey) return { ok: false, problem: 'no-api-key' };
  if (!transcribeModel) return { ok: false, problem: 'no-transcribe-model' };
  if (!/^https?:\/\//i.test(baseUrl)) return { ok: false, problem: 'not-a-url' };

  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    return { ok: false, problem: 'not-a-url' };
  }

  if (parsed.username || parsed.password) return { ok: false, problem: 'credentials-in-url' };
  if (parsed.protocol !== 'https:' && !LOOPBACK.has(parsed.hostname)) {
    return { ok: false, problem: 'insecure-transport' };
  }

  return {
    ok: true,
    normalised: {
      baseUrl: baseUrl.replace(/\/+$/, ''),
      apiKey,
      transcribeModel,
      organiseModel: config.organiseModel?.trim() || undefined,
    },
  };
}

/** A key never appears in an error message, a log line or a stack trace. */
export function redact(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return '<unparseable url>';
  }
}
