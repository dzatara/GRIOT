import { TranscribeError, type TranscribeEngine, type TranscribeLanguage } from '../types';

export type PlatformName = 'ios' | 'android' | 'web' | 'other';

/**
 * The platform's own recogniser. Both platforms have one that reads a recorded file, on-device and
 * at no cost — this is the route that makes an API key optional rather than required.
 *
 * **iOS:** `SFSpeechRecognizer` + `SFSpeechURLRecognitionRequest`; with `requiresOnDeviceRecognition`
 * it runs fully offline. ("Siri" is the same stack.)
 *
 * **Android:** ML Kit **GenAI Speech Recognition** (`com.google.mlkit:genai-speech-recognition`,
 * beta). `AudioSource.fromFile()` decodes MP3/WAV/FLAC/M4A/OGG on the device — our `.m4a` chunks are
 * supported. Basic mode needs API 31+; Advanced mode uses Gemini Nano through AICore on newer
 * chipsets. en-US and fr-FR are both supported.
 *
 * The model is *downloaded on first use* (`FeatureStatus.DOWNLOADABLE`), not compiled into the app,
 * so this costs no APK size — which is why bundling a whisper model is no longer the plan.
 */
export interface PlatformSpeech {
  readonly name: string;
  readonly languages: readonly TranscribeLanguage[];
  readonly usesNetwork: boolean;
  transcribeFile(
    file: string,
    language: TranscribeLanguage,
  ): Promise<{ text: string; confidence?: number }>;
}

export function createPlatformSpeechEngine(
  platform: PlatformName,
  native: PlatformSpeech | null,
): TranscribeEngine {
  return {
    name: native?.name ?? `platform:${platform}:absent`,

    async transcribe(request) {
      if (!native) {
        const reason =
          platform === 'android'
            ? 'ML Kit speech recognition is not in this build (needs API 31+ and a dev build)'
            : 'The platform recogniser is not in this build';
        throw new TranscribeError('model-unavailable', reason, false);
      }

      if (!native.languages.includes(request.language)) {
        throw new TranscribeError(
          'unsupported-language',
          `The platform recogniser does not handle ${request.language}`,
          false,
        );
      }

      try {
        const { text, confidence } = await native.transcribeFile(request.file, request.language);
        return { text, language: request.language, engine: native.name, confidence };
      } catch (cause) {
        throw new TranscribeError(
          'provider',
          `Platform transcription failed: ${cause instanceof Error ? cause.message : 'unknown'}`,
          false,
        );
      }
    },
  } satisfies TranscribeEngine;
}
