import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Print from 'expo-print';

/**
 * What the native build can actually do — asked at runtime, not assumed from the config.
 *
 * The point of the dev build is that these answers change: in Expo Go a local native module is `null`,
 * and every "the bridge is written" claim is unverifiable. Here the app reports what it found, so the
 * evidence is on the screen instead of in a commit message.
 *
 * Lives in `features/` because the UI layer is not allowed to import modules or `expo-print` directly.
 */

export interface NativeProbeResult {
  /** The speech module loaded, i.e. the Kotlin/Swift compiled and registered. */
  speechModule: boolean;
  /** Hardware can transcribe offline; separate from loading, because some devices cannot. */
  onDeviceSpeech: boolean;
  /** `expo-print` is present and can be called. */
  printing: boolean;
  /** Human-readable, for the probe screen only. */
  summary: string;
}

type SpeechNative = {
  isAvailable?: () => boolean;
  supportsOnDeviceRecognition?: () => boolean;
};

export function probeNative(): NativeProbeResult {
  // `requireOptionalNativeModule`, not `requireNativeModule`: in Expo Go and in any build made before
  // prebuild, the module is absent and that must be an answer rather than a crash at launch.
  let speech: SpeechNative | null = null;
  try {
    speech = requireOptionalNativeModule<SpeechNative>('GriotSpeech');
  } catch {
    speech = null;
  }

  const speechModule = Boolean(speech && typeof speech.isAvailable === 'function');

  let onDeviceSpeech = false;
  try {
    onDeviceSpeech = Boolean(speechModule && speech?.supportsOnDeviceRecognition?.());
  } catch {
    onDeviceSpeech = false;
  }

  const printing = typeof Print.printToFileAsync === 'function';

  return {
    speechModule,
    onDeviceSpeech,
    printing,
    summary: [
      `speech ${speechModule ? 'loaded' : 'absent'}`,
      `on-device ${onDeviceSpeech ? 'yes' : 'no'}`,
      `print ${printing ? 'ready' : 'missing'}`,
    ].join(' · '),
  };
}
