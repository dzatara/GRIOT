import { transcribe } from './transcribe';
import { TranscribeError, type TranscribeEngine, type TranscribeOutcome, type TranscribeRequest } from './types';

export interface PolicyDeps {
  /** Present only when the user configured their own endpoint. */
  remote?: TranscribeEngine;
  /** Always present: this is the floor the product promises. */
  onDevice: TranscribeEngine;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Receives the engine names tried, never the audio and never a key. */
  onAttempt?: (event: { engine: string; ok: boolean; code?: string }) => void;
}

export type PolicyOutcome = TranscribeOutcome & {
  /** Engines tried, in order. Empty when the request never reached one. */
  attempted: string[];
};

/**
 * Where a chunk gets transcribed, in the order the product promises:
 *
 * 1. **The user's own endpoint, if they configured one.** They asked for it, they pay for it, and
 *    it is usually better than anything we can bundle.
 * 2. **The bundled on-device model otherwise.** This is the floor: assisted or offline, the app
 *    still transcribes, and nothing leaves the phone.
 *
 * A remote failure of any kind except "the API heard nothing" falls through to the device model.
 * Silence is a real answer, so it is not retried somewhere else — and in every composition, the
 * audio survives: no branch here deletes or moves it.
 */
export async function transcribeWithPolicy(
  request: TranscribeRequest,
  deps: PolicyDeps,
): Promise<PolicyOutcome> {
  const attempted: string[] = [];

  if (deps.remote) {
    const remoteOutcome = await transcribe(request, {
      engine: deps.remote,
      maxAttempts: deps.maxAttempts,
      sleep: deps.sleep,
    });

    attempted.push(deps.remote.name);
    deps.onAttempt?.({
      engine: deps.remote.name,
      ok: remoteOutcome.ok,
      code: remoteOutcome.ok ? undefined : remoteOutcome.code,
    });

    if (remoteOutcome.ok) return { ...remoteOutcome, attempted };

    // The endpoint answered and had nothing to say. Trying the device model would not change that.
    if (remoteOutcome.code === 'empty' || remoteOutcome.code === 'unsupported-language') {
      return { ...remoteOutcome, attempted };
    }
  }

  const localOutcome = await transcribe(request, { engine: deps.onDevice });
  attempted.push(deps.onDevice.name);
  deps.onAttempt?.({
    engine: deps.onDevice.name,
    ok: localOutcome.ok,
    code: localOutcome.ok ? undefined : localOutcome.code,
  });

  return { ...localOutcome, attempted };
}

/**
 * The configuration problem that would make transcription silently impossible, surfaced as a typed
 * error so settings can show it instead of a chunk failing at 07:00 for an unexplained reason.
 */
export function assertUsableDeps(deps: Pick<PolicyDeps, 'remote' | 'onDevice'>): void {
  const hasRemote = Boolean(deps.remote);
  const deviceIsReal = deps.onDevice.name !== 'model-unavailable';

  if (!hasRemote && !deviceIsReal) {
    throw new TranscribeError(
      'model-unavailable',
      'No transcription engine is available: no endpoint configured and no bundled model',
      false,
    );
  }
}

/**
 * The chain form of the policy: engines are tried in order, and the first usable answer wins.
 *
 * `transcribeWithPolicy` handles the two-engine case; this exists because a real install can have
 * four (own endpoint, platform recogniser, free Gemini tier, bundled model). The rules are the same
 * ones, applied repeatedly:
 *
 * - a definitive answer stops the chain — silence is an answer, not a failure;
 * - a missing engine is skipped rather than counted as a failure;
 * - if everything fails, the audio survives and `attempted` names every engine that was asked.
 */
export async function transcribeWithChain(
  request: TranscribeRequest,
  engines: TranscribeEngine[],
  deps: Pick<PolicyDeps, 'maxAttempts' | 'sleep' | 'onAttempt'> = {},
): Promise<PolicyOutcome> {
  const attempted: string[] = [];
  let last: PolicyOutcome | null = null;

  for (const engine of engines) {
    const outcome = await transcribe(request, {
      engine,
      maxAttempts: deps.maxAttempts,
      sleep: deps.sleep,
    });

    attempted.push(engine.name);
    deps.onAttempt?.({ engine: engine.name, ok: outcome.ok, code: outcome.ok ? undefined : outcome.code });

    if (outcome.ok) return { ...outcome, attempted };

    // Definitive: asking another engine would either waste a request or invite invented words.
    if (outcome.code === 'empty' || outcome.code === 'unsupported-language') {
      return { ...outcome, attempted };
    }

    // An engine that does not exist here is a skipped row, not a failure to report.
    if (outcome.code === 'model-unavailable') continue;

    last = { ...outcome, attempted };
  }

  if (last) return { ...last, attempted };

  return {
    ok: false,
    code: 'model-unavailable',
    message: 'No transcription engine is available',
    attempts: 0,
    retainAudio: true,
    file: request.file,
    attempted,
  };
}
