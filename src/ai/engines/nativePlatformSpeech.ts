import type { PlatformName, PlatformSpeech } from './platformSpeech';
import type { TranscribeLanguage } from '../types';

/**
 * Turns the native bridge into a PlatformSpeech.
 *
 * The bridge is optional: Expo Go and any build made before `expo prebuild` do not have it, so this
 * factory returns null rather than throwing, and the engine chain simply does not contain a platform
 * engine in that case. That is the same honesty the bundled-model seam had, without pretending.
 */
export interface NativeSpeechBridge {
  capabilities(): Promise<{
    available: boolean;
    supportsOnDevice: boolean;
    authorised: boolean;
    reason?: string;
    downloadable?: boolean;
  }>;
  requestAuthorization(): Promise<string>;
  downloadModel?(): Promise<boolean>;
  transcribeFile(
    path: string,
    language: string,
    onDevice: boolean,
  ): Promise<{ text: string; confidence?: number }>;
}

/** The model takes BCP-47; our two-letter codes are a product decision, not theirs. */
const LOCALE: Record<TranscribeLanguage, string> = { en: 'en-US', fr: 'fr-FR' };

export interface NativePlatformOptions {
  /** Refuse to touch the network at all: on-device or nothing. */
  requireOnDevice?: boolean;
}

export function createNativePlatformSpeech(
  platform: PlatformName,
  bridge: NativeSpeechBridge | null,
  options: NativePlatformOptions = {},
): PlatformSpeech | null {
  if (!bridge) return null;

  const name =
    platform === 'ios' ? 'platform:ios:siri' : platform === 'android' ? 'platform:android:mlkit' : `platform:${platform}`;

  // One download attempt per process: retrying a download on every check-in would be worse than failing once.
  let downloadAttempted = false;

  return {
    name,
    languages: ['en', 'fr'],
    // Both bridges are on-device recognisers. If that ever stops being true, this flag is what the
    // privacy level must consult before claiming "nothing leaves the phone".
    usesNetwork: false,

    async transcribeFile(file, language) {
      let capabilities = await bridge.capabilities();

      /*
       * The model is downloaded on first use, not compiled in. That download used to be a dead end: the engine
       * refused with "the on-device model still needs its one-time download" and nothing in the app ever called
       * downloadModel, so a first check-in on a new phone could never succeed. A one-time download is a wait,
       * not a failure, so it happens here — once per process — and the transcription then proceeds.
       */
      if (!capabilities.available && capabilities.downloadable && bridge.downloadModel && !downloadAttempted) {
        downloadAttempted = true;
        try {
          await bridge.downloadModel();
          capabilities = await bridge.capabilities();
        } catch {
          // Keep the original capabilities: the reason below says more than the download's own error did.
        }
      }

      if (!capabilities.available) {
        // A missing model is a "not yet", not a "no": say which, so the UI can offer a wait instead of an error.
        const reason = capabilities.downloadable
          ? 'the on-device model still needs its one-time download'
          : (capabilities.reason ?? 'the platform recogniser is unavailable');
        throw new Error(reason);
      }

      if (options.requireOnDevice && !capabilities.supportsOnDevice) {
        throw new Error('this device cannot transcribe on-device');
      }

      await bridge.requestAuthorization();

      return bridge.transcribeFile(file, LOCALE[language], options.requireOnDevice ?? true);
    },
  };
}
