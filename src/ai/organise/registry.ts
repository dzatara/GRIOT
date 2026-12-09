import type { ProviderChoice } from '../registry';
import type { AiEndpointConfig } from '../endpoint';
import { createBasicEngine } from './basicEngine';
import { createProxyOrganiser, createOwnEndpointOrganiser, type FetchLike, type RetryRequest } from './remote';
import { createOrganiseChain } from './chain';
import type { AIEngine } from './types';

/**
 * Which organiser this install uses, in the order it tries them.
 *
 * The same shape as the transcription registry: the user picks a provider in Settings and this is what
 * that pick means. The difference is that the organiser always has a floor — `basic` never needs a
 * key, a network or permission, so no configuration can leave someone unable to save an entry.
 *
 * Order matters and is the product's promise: your own endpoint, then our proxy, then the rules.
 * A user who configures their own key expects *their* model to answer, not ours.
 */
export interface OrganiseContext {
  provider: ProviderChoice;
  /** The user's own OpenAI-compatible endpoint, already validated. */
  endpoint?: AiEndpointConfig;
  /** Our proxy, when the build has one and the user has a token. */
  proxy?: { url: string; token: string };
  fetchImpl?: FetchLike;
  onRetry?: (request: RetryRequest) => void | Promise<void>;
  timeoutMs?: number;
}

export interface OrganiseSetup {
  chain: ReturnType<typeof createOrganiseChain>;
  /** Engine ids in the order they will be tried — what Settings shows. */
  order: string[];
}

export function buildOrganiseChain(context: OrganiseContext): OrganiseSetup {
  const engines: AIEngine[] = [];

  const wantsOwn = context.provider === 'own' || context.provider === 'auto';
  if (wantsOwn && context.endpoint?.organiseModel) {
    engines.push(
      createOwnEndpointOrganiser({
        baseUrl: context.endpoint.baseUrl,
        apiKey: context.endpoint.apiKey,
        model: context.endpoint.organiseModel,
        fetch: context.fetchImpl,
        onRetry: context.onRetry,
        timeoutMs: context.timeoutMs,
      }),
    );
  }

  // Gemini and platform choices are transcription providers; they still organise through the proxy
  // or the rules, so both fall through to the same list rather than inventing a third path.
  const wantsProxy = context.provider === 'auto' || context.provider === 'gemini' || context.provider === 'platform';
  if (wantsProxy && context.proxy) {
    engines.push(
      createProxyOrganiser({
        proxyUrl: context.proxy.url,
        userToken: context.proxy.token,
        fetch: context.fetchImpl,
        onRetry: context.onRetry,
        timeoutMs: context.timeoutMs,
      }),
    );
  }

  engines.push(createBasicEngine());

  return { chain: createOrganiseChain(engines), order: engines.map((engine) => engine.id) };
}
