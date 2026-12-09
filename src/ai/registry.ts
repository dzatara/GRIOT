import { type AiEndpointConfig } from './endpoint';
import { createGeminiSpeechEngine } from './engines/geminiSpeech';
import { createOnDeviceSpeechEngine, type OnDeviceModel } from './engines/onDeviceSpeech';
import { createPlatformSpeechEngine, type PlatformSpeech } from './engines/platformSpeech';
import { createRemoteSpeechEngine, type AudioReader, type FetchLike } from './engines/remoteSpeech';
import type { TranscribeEngine } from './types';

/**
 * Which transcription engines this install can actually run, in the order the product promises.
 *
 * The user picks a provider in Settings; the catalogue below is what that pick means. `auto` is the
 * recommended default and is the only one that changes with the device: on iOS the platform route is
 * Siri's on-device recogniser, on Android there is no file-based platform recogniser, so the free
 * Gemini tier takes that slot.
 */
export type ProviderChoice = 'auto' | 'own' | 'gemini' | 'platform' | 'bundled';

export type PlatformName = 'ios' | 'android' | 'web' | 'other';

export interface EngineSettings {
  provider: ProviderChoice;
  /** The user's own OpenAI-compatible endpoint, validated before it gets here. */
  endpoint?: AiEndpointConfig;
  /** A Google AI Studio key; the free tier needs no billing account. */
  geminiKey?: string;
}

export interface EngineContext {
  platform: PlatformName;
  /** Null in Expo Go and in builds that ship without the model. */
  bundledModel: OnDeviceModel | null;
  /** Siri/Android native recogniser, when the build has one. */
  platformSpeech?: PlatformSpeech | null;
  reader: AudioReader;
  fetchImpl?: FetchLike;
}

export interface AvailableEngine {
  engine: TranscribeEngine;
  /** Where it came from, for settings and for `attempted`. */
  source: Exclude<ProviderChoice, 'auto'>;
  /** False when the row exists but cannot run here (no key, no model in this build). */
  usable: boolean;
  /** Human reason when unusable, e.g. "needs your API key". */
  reason?: string;
}

const FREE_PLATFORM: Record<PlatformName, string> = {
  ios: 'Siri’s recogniser (SFSpeech, offline)',
  android: 'ML Kit speech recognition (on-device, API 31+)',
  web: 'Gemini free tier',
  other: 'Gemini free tier',
};

export function describeFreePlatform(platform: PlatformName): string {
  return FREE_PLATFORM[platform];
}

/**
 * Builds every engine the settings could turn on, whether or not it is currently chosen. Settings
 * renders this list, so "why is that row greyed out?" has an answer on the same screen.
 */
export function availableEngines(settings: EngineSettings, context: EngineContext): AvailableEngine[] {
  const list: AvailableEngine[] = [];

  if (settings.endpoint) {
    list.push({
      source: 'own',
      usable: true,
      engine: createRemoteSpeechEngine(settings.endpoint, {
        reader: context.reader,
        fetchImpl: context.fetchImpl,
      }),
    });
  } else {
    list.push({
      source: 'own',
      usable: false,
      reason: 'Add your endpoint URL and key',
      engine: {
        name: 'own:none',
        transcribe: async () => {
          throw new Error('No endpoint configured');
        },
      },
    });
  }

  const platform = context.platformSpeech ?? null;
  list.push({
    source: 'platform',
    usable: Boolean(platform),
    reason: platform ? undefined : 'Not available in this build',
    engine: createPlatformSpeechEngine(context.platform, platform),
  });

  if (settings.geminiKey) {
    list.push({
      source: 'gemini',
      usable: true,
      engine: createGeminiSpeechEngine(settings.geminiKey, {
        read: async (file) => {
          const chunk = await context.reader.read(file);
          return { bytes: chunk.bytes, mimeType: chunk.mimeType, filename: chunk.filename };
        },
        fetchImpl: context.fetchImpl,
      }),
    });
  } else {
    list.push({
      source: 'gemini',
      usable: false,
      reason: 'Add a free Gemini key',
      engine: {
        name: 'gemini:none',
        transcribe: async () => {
          throw new Error('No Gemini key configured');
        },
      },
    });
  }

  const bundled = createOnDeviceSpeechEngine(context.bundledModel);
  list.push({
    source: 'bundled',
    usable: Boolean(context.bundledModel),
    reason: context.bundledModel ? undefined : 'The model is not bundled in this build',
    engine: bundled,
  });

  return list;
}

/**
 * The order for the current choice. `auto` prefers, in turn: the user's endpoint (they asked for
 * it), the platform's free route (no key, no cost), then the bundled model as the floor.
 */
export function chainFor(settings: EngineSettings, context: EngineContext): TranscribeEngine[] {
  const available = availableEngines(settings, context);
  const pick = (source: AvailableEngine['source']) =>
    available.find((candidate) => candidate.source === source && candidate.usable)?.engine;

  const chosen = settings.provider === 'auto' ? null : pick(settings.provider);

  if (settings.provider === 'bundled') {
    // An explicit "on-device only" choice is a privacy instruction, not a preference: no fallback
    // to a network engine, because that would break the promise the choice was made to keep.
    return [available.find((candidate) => candidate.source === 'bundled')!.engine];
  }

  const candidates: Array<TranscribeEngine | undefined> = [
    chosen ?? undefined,
    pick('own'),
    pick('platform'),
    pick('gemini'),
    pick('bundled'),
  ];

  // De-duplicate by name while keeping the chosen engine first.
  const seen = new Set<string>();
  return candidates.filter((engine): engine is TranscribeEngine => {
    if (!engine) return false;
    if (seen.has(engine.name)) return false;
    seen.add(engine.name);
    return true;
  });
}
