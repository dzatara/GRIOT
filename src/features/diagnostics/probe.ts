import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Print from 'expo-print';

/**
 * What the native build can actually do — asked at runtime, not assumed from the config.
 *
 * The point of the dev build is that these answers change: in Expo Go a local native module is `null`,
 * and every "the bridge is written" claim is unverifiable. Here the app reports what it found, so the
 * evidence is on the screen instead of in a commit message.
 *
 * **This probe was lying for a while.** Its first version decided "loaded" by checking for
 * `isAvailable()` / `supportsOnDeviceRecognition()` — methods the Kotlin module has never had. Any
 * build would report `speech absent`, including a perfect one. Presence of the module object is now the
 * test for presence, and the module's own `capabilities()` is what answers everything else.
 *
 * Lives in `features/` because the UI layer is not allowed to import modules or `expo-print` directly.
 */

export interface SpeechCapabilities {
  available: boolean;
  supportsOnDevice: boolean;
  authorised: boolean;
  downloadable?: boolean;
  reason?: string;
}

export interface NativeProbeResult {
  /** The speech module loaded, i.e. the Kotlin/Swift compiled and registered. */
  speechModule: boolean;
  /** Hardware can transcribe offline, answered by the module itself; null while unknown. */
  onDeviceSpeech: boolean | null;
  /** `expo-print` is present and can be called. */
  printing: boolean;
  /** Why the module could not answer, when it could not. */
  reason?: string;
  /** Human-readable, for the probe screen only. */
  summary: string;
}

type SpeechNative = {
  capabilities?: () => Promise<SpeechCapabilities>;
  requestAuthorization?: () => Promise<string>;
  transcribeFile?: (path: string, language: string, onDevice: boolean) => Promise<{ text: string }>;
};

function loadSpeech(): SpeechNative | null {
  // `requireOptionalNativeModule`, not `requireNativeModule`: in Expo Go and in any build made before
  // prebuild, the module is absent and that must be an answer rather than a crash at launch.
  try {
    return requireOptionalNativeModule<SpeechNative>('GriotSpeech');
  } catch {
    return null;
  }
}

/**
 * Asks the build what it can do.
 *
 * Presence is checked synchronously; the capability question is a round trip to the platform API, so the
 * whole thing is async. `onDeviceSpeech` is `null` rather than `false` until the module answers: those
 * mean different things, and reporting "no" for "not asked yet" is how a probe becomes a lie.
 */
export async function probeNative(): Promise<NativeProbeResult> {
  const speech = loadSpeech();
  const speechModule = speech !== null;
  const printing = typeof Print.printToFileAsync === 'function';

  let onDeviceSpeech: boolean | null = null;
  let reason: string | undefined;

  if (speechModule && typeof speech?.capabilities === 'function') {
    try {
      const caps = await speech.capabilities();
      // ML Kit GenAI and Apple's recogniser both run locally; `supportsOnDevice` comes from the module
      // rather than from a platform table in JS, so it describes this device, not a family of devices.
      onDeviceSpeech = Boolean(caps.supportsOnDevice && (caps.available || caps.downloadable));
      reason = caps.reason;
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
  }

  return {
    speechModule,
    onDeviceSpeech,
    printing,
    reason,
    summary: [
      `speech ${speechModule ? 'loaded' : 'absent'}`,
      `on-device ${onDeviceSpeech === null ? '?' : onDeviceSpeech ? 'yes' : 'no'}`,
      `print ${printing ? 'ready' : 'missing'}`,
      ...(reason ? [`reason ${reason}`] : []),
    ].join(' · '),
  };
}
