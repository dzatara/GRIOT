import { TranscribeError, type TranscribeEngine, type TranscribeLanguage } from '../types';

/**
 * The bundled on-device model.
 *
 * The model itself is a native module (a small quantised whisper-class model) compiled into the
 * app. It cannot load in Expo Go, so this file defines the seam and reports honestly when the
 * native side is absent rather than pretending to transcribe.
 *
 * Everything above this seam is written and tested; when the native module lands, only the call
 * inside `transcribe` changes.
 */
export interface OnDeviceModel {
  readonly name: string;
  readonly languages: readonly TranscribeLanguage[];
  transcribeFile(
    file: string,
    language: TranscribeLanguage,
  ): Promise<{ text: string; confidence?: number }>;
}

export function createOnDeviceSpeechEngine(model: OnDeviceModel | null): TranscribeEngine {
  return {
    name: model?.name ?? 'model-unavailable',

    async transcribe(request) {
      if (!model) {
        throw new TranscribeError(
          'model-unavailable',
          'No on-device model is bundled in this build',
          false,
        );
      }

      if (!model.languages.includes(request.language)) {
        throw new TranscribeError(
          'unsupported-language',
          `The bundled model does not handle ${request.language}`,
          false,
        );
      }

      try {
        const { text, confidence } = await model.transcribeFile(request.file, request.language);
        return { text, language: request.language, engine: model.name, confidence };
      } catch (cause) {
        throw new TranscribeError(
          'provider',
          `On-device transcription failed: ${cause instanceof Error ? cause.message : 'unknown'}`,
          false,
        );
      }
    },
  } satisfies TranscribeEngine;
}
