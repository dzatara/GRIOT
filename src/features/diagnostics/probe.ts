import { requireOptionalNativeModule } from 'expo-modules-core';
import * as Print from 'expo-print';
import { File, Paths } from 'expo-file-system';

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
  downloadModel?: () => Promise<boolean>;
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

/** The module's raw capability answer, so the probe shows what it actually said. */
export async function speechCapabilities(): Promise<SpeechCapabilities | { error: string }> {
  const speech = loadSpeech();
  if (!speech?.capabilities) return { error: 'module absent' };
  try {
    return await speech.capabilities();
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** Downloads the on-device model. Separate from transcribing: it is a one-time network fetch. */
export async function downloadSpeechModel(): Promise<boolean> {
  const speech = loadSpeech();
  if (!speech?.downloadModel) throw new Error('downloadModel not exposed by the module');
  return speech.downloadModel();
}

/**
 * Transcribes one audio file through the native bridge, for the dev probe only.
 *
 * Takes a `file://` URI or a plain path: `expo-file-system` hands back URIs, while the Kotlin side opens a
 * `java.io.File`, and silently passing a URI there produces "No such file" for a file that plainly exists.
 * The scheme is stripped here rather than in Kotlin so the same rule applies to both platforms.
 */
export async function transcribeWithNative(uriOrPath: string, language = 'en-US'): Promise<string> {
  const speech = loadSpeech();
  if (!speech || typeof speech.transcribeFile !== 'function') {
    throw new Error('native speech module is not available');
  }
  const result = await speech.transcribeFile(toFilesystemPath(uriOrPath), language, true);
  return result.text;
}

function toFilesystemPath(value: string): string {
  if (!value.startsWith('file://')) return value;
  // decodeURIComponent because a documents path can contain spaces, and `file:///a%20b` is not a path.
  return decodeURIComponent(value.slice('file://'.length));
}

/**
 * Transcribes `sample.m4a` from the app's documents directory.
 *
 * Exists so the bridge can be exercised without speaking into the phone: the file is pushed over adb, and a
 * transcript proves the Kotlin actually decoded audio rather than merely loading.
 */
export function sampleCandidates(): string {
  // Printed by the probe so "which file did it actually open" is never a guess.
  return ['sample.wav', 'sample.m4a']
    .map((name) => `${name}=${new File(Paths.document, name).exists ? 'yes' : 'no'}`)
    .join(' · ');
}

export async function transcribeSample(language = 'en-US'): Promise<{ text: string; path: string }> {
  // WAV first: ML Kit's decoder is pickier about container/codec combinations than about sample rate, and
  // a 16 kHz mono PCM file is the one format every recogniser on both platforms accepts without argument.
  for (const name of ['sample.wav', 'sample.m4a']) {
    const file = new File(Paths.document, name);
    if (!file.exists) continue;
    const path = toFilesystemPath(file.uri);
    const text = await transcribeWithNative(path, language);
    return { text, path };
  }
  throw new Error(`no sample in ${Paths.document.uri}`);
}

/**
 * Boots the real graph and reports what it found.
 *
 * The check-in sheet falls back to a fixture with no-op commands when the database will not open, and
 * that fallback is indistinguishable from a working screen until every button turns out to be inert.
 * This answers the question the screen cannot: does the graph exist, and does it hold data?
 */
export async function runtimeProbe(): Promise<string> {
  const { bootRuntime } = await import('../../app/runtime');
  try {
    const booted = bootRuntime();
    const checkIn = booted.deps.checkIn('morning');
    // Touch each port the check-in needs: a graph that boots but cannot record or transcribe is still
    // a broken front door, and the probe should say which part is missing rather than "ok".
    const has = { recorder: Boolean(checkIn.recorder), transcriber: Boolean(checkIn.transcriber) };
    return `runtime: ok · recorder=${String(has.recorder)} · transcriber=${String(has.transcriber)}`;
  } catch (cause) {
    return `runtime: FAILED · ${cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause)}`;
  }
}

/**
 * Records for `seconds` through the app's own recorder port, then transcribes through its own transcriber
 * port - the same objects the check-in sheet gets, not a special path for diagnostics.
 *
 * One tap instead of a sheet's worth of taps: the sheet's touch layer is unreliable under adb input, and a
 * proof of the audio pipeline should not depend on it. Speak while it runs.
 */
export async function recordAndTranscribe(seconds: number): Promise<string> {
  const { bootRuntime } = await import('../../app/runtime');
  const logLine: string[] = [];
  try {
    const deps = bootRuntime().deps.checkIn('morning');
    try {
      await deps.recorder.start();
    } catch (cause) {
      // The recorder is one instance per process, shared with the check-in sheet. If a sheet session was
      // left open (the user dismissed it mid-recording, or a press never landed), every later start is
      // refused. Close it and try once more, saying so: a stale session is a fact worth showing.
      const code = (cause as { code?: string }).code;
      if (code !== 'already-recording') throw cause;
      const stale = await deps.recorder.stop();
      logLine.push(`closed a stale session (${stale.segments.length} segment(s), ${stale.segments[0]?.durationMs ?? 0}ms)`);
      await deps.recorder.start();
    }
    logLine.push(`recording ${seconds}s`);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    const manifest = await deps.recorder.stop();
    logLine.push(`segments=${manifest.segments.length} first=${manifest.segments[0]?.file ?? 'none'}`);

    const out = await deps.transcriber.transcribe(manifest);
    logLine.push(`text: ${out.text}`);
    logLine.push(
      `parts=${out.segments?.transcribed ?? '?'}/${out.segments?.total ?? '?'} engine=${out.engine}`,
    );
    return logLine.join(' · ');
  } catch (cause) {
    const detail = cause instanceof Error ? `${cause.name}: ${cause.message}` : String(cause);
    return `${logLine.join(' · ')}${logLine.length ? ' | ' : ''}FAILED ${detail}`;
  }
}
