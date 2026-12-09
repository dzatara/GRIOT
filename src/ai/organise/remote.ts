import type { AIEngine, OrganiseInput, OrganiseResult } from './types';
import { transcriptAsNote, validateOrganiseResult } from './schema';

/**
 * The remote organiser, for both transports: our proxy (T17) and a user's own OpenAI-compatible
 * endpoint. One implementation because the interesting behaviour is identical — what differs is the
 * URL, the headers and the body.
 *
 * The rule this file exists to satisfy: **an invalid answer produces a note and a queued retry, never
 * a lost transcript and never a crash.** A model can return prose, a truncated payload, HTML from a
 * proxy error page, or an item with no title. Every one of those has to end in the same place.
 */

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type RetryReason = 'invalid-json' | 'invalid-shape' | 'http-error' | 'timeout' | 'network';

export interface RetryRequest {
  reason: RetryReason;
  /** Which engine failed, so the queue can pick a different one next time. */
  engine: 'cloud' | 'own';
  detail: string;
  input: OrganiseInput;
}

export interface RemoteOrganiserOptions {
  id: 'cloud' | 'own';
  url: string;
  headers?: Record<string, string>;
  /** The request body, per transport. Kept out of here so no credential is ever assembled twice. */
  body: (input: OrganiseInput) => unknown;
  /** Where the answer lives in the response. OpenAI-shaped by default. */
  extract?: (payload: unknown) => unknown;
  timeoutMs?: number;
  fetch?: FetchLike;
  onRetry?: (request: RetryRequest) => void | Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Models wrap JSON in fences often enough that treating fences as "invalid JSON" would throw away
 * good answers. Stripping them is not repairing the payload — nothing inside changes.
 */
export function stripFences(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced?.[1]?.trim() ?? trimmed;
}

const defaultExtract = (payload: unknown): unknown => {
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices;
  const content = choices?.[0]?.message?.content;
  return content;
};

export function createRemoteOrganiser(options: RemoteOrganiserOptions): AIEngine {
  const doFetch: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  const extract = options.extract ?? defaultExtract;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const degrade = async (
    input: OrganiseInput,
    reason: RetryReason,
    detail: string,
  ): Promise<OrganiseResult> => {
    try {
      await options.onRetry?.({ reason, engine: options.id, detail, input });
    } catch {
      // A queue that cannot enqueue must not turn a degraded result into a lost one.
    }
    return { ...transcriptAsNote(input.text, input.locale), degraded: true, engine: options.id };
  };

  return {
    id: options.id,

    async organise(input: OrganiseInput): Promise<OrganiseResult> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let response: Response;
      try {
        response = await doFetch(options.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...options.headers },
          body: JSON.stringify(options.body(input)),
          signal: controller.signal,
        });
      } catch (error) {
        const aborted = (error as { name?: string }).name === 'AbortError';
        return degrade(
          input,
          aborted ? 'timeout' : 'network',
          aborted ? `no answer in ${timeoutMs}ms` : String((error as Error)?.message ?? error),
        );
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        // Read at most a little of the body for the detail: an error page can be megabytes.
        const snippet = (await response.text().catch(() => '')).slice(0, 200);
        return degrade(input, 'http-error', `HTTP ${response.status} ${snippet}`.trim());
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return degrade(input, 'invalid-json', 'response was not JSON');
      }

      const content = extract(payload);
      if (typeof content !== 'string' || content.trim().length === 0) {
        return degrade(input, 'invalid-shape', 'response carried no content string');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(stripFences(content));
      } catch {
        return degrade(input, 'invalid-json', content.slice(0, 160));
      }

      const outcome = validateOrganiseResult({ ...(parsed as object), engine: options.id });
      if (!outcome.ok) return degrade(input, 'invalid-shape', outcome.problem);

      return { ...outcome.result, engine: options.id };
    },
  };
}

/** Our proxy: a short-lived user token, no provider key on the device. */
export function createProxyOrganiser(args: {
  proxyUrl: string;
  userToken: string;
  fetch?: FetchLike;
  onRetry?: (request: RetryRequest) => void | Promise<void>;
  timeoutMs?: number;
}): AIEngine {
  return createRemoteOrganiser({
    id: 'cloud',
    url: `${args.proxyUrl.replace(/\/+$/, '')}/organise`,
    headers: { Authorization: `Bearer ${args.userToken}` },
    body: (input) => ({
      text: input.text,
      kind: input.kind,
      locale: input.locale,
      timezone: input.timezone,
      today: input.todayISO,
    }),
    fetch: args.fetch,
    onRetry: args.onRetry,
    timeoutMs: args.timeoutMs,
  });
}

/** The user's own OpenAI-compatible endpoint, with their key, straight from the device. */
export function createOwnEndpointOrganiser(args: {
  baseUrl: string;
  apiKey: string;
  model: string;
  fetch?: FetchLike;
  onRetry?: (request: RetryRequest) => void | Promise<void>;
  timeoutMs?: number;
}): AIEngine {
  return createRemoteOrganiser({
    id: 'own',
    url: `${args.baseUrl.replace(/\/+$/, '')}/chat/completions`,
    headers: { Authorization: `Bearer ${args.apiKey}` },
    body: (input) => ({
      model: args.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You turn a spoken journal entry into JSON. Reply with an object: ' +
            '{"items":[{"kind":"task|activity|thought|idea|dream|expense|win|note","title":string,' +
            '"start":minutes-from-midnight-or-null,"duration_min":number-or-null,"amount":number-or-null,' +
            '"currency":"ISO-4217-or-null","tags":[string],"confidence":0-1,"source_span":string}],' +
            '"mood_words":[string],"summary":string}. Use only words the speaker used. ' +
            'Never invent a time, an amount or a task.',
        },
        {
          role: 'user',
          content: `Locale: ${input.locale}\nEntry type: ${input.kind}\nToday: ${input.todayISO}\nTimezone: ${input.timezone}\n\n${input.text}`,
        },
      ],
    }),
    fetch: args.fetch,
    onRetry: args.onRetry,
    timeoutMs: args.timeoutMs,
  });
}
