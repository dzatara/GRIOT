import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * The native module, or null when this build does not contain it.
 *
 * `requireOptionalNativeModule` rather than `requireNativeModule` on purpose: Expo Go and any build
 * made before `expo prebuild` will not have it, and a missing bridge must degrade to a typed
 * "unavailable" rather than a crash at launch.
 */
export interface NativeSpeechCapabilities {
  available: boolean;
  supportsOnDevice: boolean;
  authorised: boolean;
  /** Present when available is false. */
  reason?: string;
  /** True while the on-device model still needs its one-time download. */
  downloadable?: boolean;
}

export interface NativeSpeechModule {
  capabilities(): Promise<NativeSpeechCapabilities>;
  requestAuthorization(): Promise<string>;
  downloadModel?(): Promise<boolean>;
  transcribeFile(
    path: string,
    language: string,
    onDevice: boolean,
  ): Promise<{ text: string; confidence?: number }>;
}

export const GriotSpeech = requireOptionalNativeModule<NativeSpeechModule>('GriotSpeech');
