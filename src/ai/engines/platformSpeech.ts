import { TranscribeError, type TranscribeEngine, type TranscribeLanguage } from '../types';

export type PlatformName = 'ios' | 'android' | 'web' | 'other';

/**
 * The platform's own recogniser, where the platform has one that accepts a file.
 *
 * iOS does: `SFSpeechRecognizer` + `SFSpeechURLRecognitionRequest`, free, and with
 * `requiresOnDeviceRecognition` it runs without a network at all — this is the "Siri" route.
 *
 * Android does not: `SpeechRecognizer` takes a microphone session and its file-based parameter is
 * not public API. Rather than pretend, this engine reports `model-unavailable` with that reason, and
 * the free Gemini tier fills the same slot in the engine chain.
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
            ? 'Android has no file-based platform recogniser; use Gemini or the bundled model'
            : 'No platform recogniser in this build';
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
