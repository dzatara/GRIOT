import { type AudioReader } from './engines/remoteSpeech';
import { createNativePlatformSpeech, type NativeSpeechBridge } from './engines/nativePlatformSpeech';
import type { OnDeviceModel } from './engines/onDeviceSpeech';
import { chainFor, type EngineContext, type EngineSettings, type PlatformName } from './registry';
import { transcribeWithChain } from './router';
import type { TranscribeRequest } from './types';

export interface TranscriberDeps {
  platform: PlatformName;
  /** The native bridge, or null in Expo Go / pre-prebuild builds. */
  bridge: NativeSpeechBridge | null;
  reader: AudioReader;
  bundledModel?: OnDeviceModel | null;
  fetchImpl?: EngineContext['fetchImpl'];
}

/**
 * The one place the app turns settings into a transcription function.
 *
 * Wiring lives here rather than in a screen so that "which engines exist" is decided once, from the
 * user's choice plus what this build actually contains.
 */
export function createTranscriber(settings: EngineSettings, deps: TranscriberDeps) {
  const platformSpeech = createNativePlatformSpeech(deps.platform, deps.bridge, {
    // On-device is the promise of this route; a network fallback behind it would break the level
    // the user selected.
    requireOnDevice: true,
  });

  const context: EngineContext = {
    platform: deps.platform,
    bundledModel: deps.bundledModel ?? null,
    platformSpeech,
    reader: deps.reader,
    fetchImpl: deps.fetchImpl,
  };

  const chain = chainFor(settings, context);

  return {
    engines: chain.map((engine) => engine.name),
    transcribe: (request: TranscribeRequest) => transcribeWithChain(request, chain),
  };
}
