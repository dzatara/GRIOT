import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';

import type { AudioReader } from '../ai/engines/remoteSpeech';
import type { NativeSpeechBridge } from '../ai/engines/nativePlatformSpeech';
import { createTranscriber } from '../ai/transcriber';
import type { ProviderChoice } from '../ai/registry';
import { ChunkedRecorder } from '../audio/recorder';
import { createExpoDriver } from '../audio/expoDriver';
import { createFileStore } from '../audio/fileStore';
import type { RecorderManifest } from '../audio/types';
import { applyMigrations } from '../data/migrate';
import { openDatabase } from '../data/drivers/sqlite';
import { createSettingsRepo } from '../data/repositories/settings';
import type { RecorderPort, TranscriberPort } from '../features/checkin/ports';
import { assemble, type AssembledDeps } from './assemble';

/**
 * The seam: the one file that knows which implementations exist.
 *
 * Below it everything is a contract; above it everything is UI. Screens ask this graph for data instead
 * of being handed fixtures.
 *
 * Two parts of the recorder contract are not yet satisfiable by `ChunkedRecorder`, and they are named
 * rather than faked:
 *
 * - `pause` / `resume` — chunk rotation has no paused state; the adapter ignores them, so pausing a
 *   check-in mid-recording currently keeps recording. That is a real defect, tracked, not hidden.
 * - `level` — metering lives on the driver inside the recorder and is not re-exported, so the waveform
 *   reads zero. Zero also means "microphone off" to the UI, which is why this must be fixed rather than
 *   left as a plausible-looking 0.
 */

function createAudioReader(): AudioReader {
  return {
    read: async (path: string) => {
      const file = new File(path);
      return {
        bytes: file.bytesSync(),
        mimeType: 'audio/m4a',
        filename: path.split('/').pop() ?? 'segment.m4a',
      };
    },
  };
}

function loadBridge(): NativeSpeechBridge | null {
  try {
    return requireOptionalNativeModule<NativeSpeechBridge>('GriotSpeech');
  } catch {
    // Expo Go and pre-prebuild builds: absent is an answer, not a fault.
    return null;
  }
}

export interface RuntimeOptions {
  now?: () => number;
  todayISO?: () => string;
  onOpenDay?: (dayId: string) => void;
  onOpenMedia?: (mediaId: string) => void;
  onExport?: () => void;
  onStartRecording?: () => void;
}

export interface Runtime {
  deps: AssembledDeps;
  close(): void;
}

let booted: Runtime | null = null;

export function bootRuntime(options: RuntimeOptions = {}): Runtime {
  if (booted) return booted;

  const now = options.now ?? (() => Date.now());
  const todayISO = options.todayISO ?? (() => new Date(now()).toISOString().slice(0, 10));

  const db = openDatabase();
  applyMigrations(db);

  const settings = createSettingsRepo(db);
  const provider = (settings.get('ai.provider') ?? 'platform') as ProviderChoice;

  const transcriber = createTranscriber(
    { provider },
    { platform: Platform.OS === 'ios' ? 'ios' : 'android', bridge: loadBridge(), reader: createAudioReader() },
  );

  const recorder = new ChunkedRecorder(createExpoDriver(), { now }, createFileStore(), {
    chunkMs: 30_000,
    sessionId: `s-${now().toString(36)}`,
  });

  const recorderPort: RecorderPort = {
    start: () => recorder.start(),
    stop: () => recorder.stop(),
    pause: () => {},
    resume: () => {},
    level: () => 0,
  };

  const transcriberPort: TranscriberPort = {
    transcribe: async (audio: RecorderManifest) => {
      const segment = audio.segments[audio.segments.length - 1];
      if (!segment) throw new Error('no audio to transcribe');

      const outcome = await transcriber.transcribe({ file: segment.file, language: 'en' });
      if (!outcome.ok) throw new Error(`transcription refused: ${outcome.code}`);

      return {
        text: outcome.result.text,
        engine: outcome.result.engine,
        language: outcome.result.language,
      };
    },
  };

  const deps = assemble({
    db,
    // The copy lookup is supplied by the UI layer; assemble only needs it for a couple of labels.
    t: (key: string) => key,
    locale: 'en',
    now,
    todayISO,
    recorder: recorderPort,
    transcriber: transcriberPort,
    // Truthful default: connectivity is not measured yet, and answering "offline" would stop the
    // queue from ever running while looking safe.
    isOnline: () => true,
    level: 'basic',
    excludedKinds: [],
    onOpenDay: options.onOpenDay ?? (() => {}),
    onOpenMedia: options.onOpenMedia ?? (() => {}),
    onExport: options.onExport ?? (() => {}),
    onStartRecording: options.onStartRecording ?? (() => {}),
  });

  booted = { deps, close: () => db.close() };
  return booted;
}

export function resetRuntime(): void {
  booted?.close();
  booted = null;
}
