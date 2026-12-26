import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';

import type { AudioReader } from '../ai/engines/remoteSpeech';
import type { NativeSpeechBridge } from '../ai/engines/nativePlatformSpeech';
import { transcribeSegments } from '../ai/transcript';
import { createTranscriber } from '../ai/transcriber';
import type { ProviderChoice } from '../ai/registry';
import { ChunkedRecorder } from '../audio/recorder';
import { createExpoDriver } from '../audio/expoDriver';
import { createFileStore } from '../audio/fileStore';
import { toFilesystemPath } from '../audio/paths';
import type { RecorderManifest } from '../audio/types';
import { applyMigrations } from '../data/migrate';
import { createMediaRepo } from '../data/repositories/media';
import { attachPhoto } from '../features/media/attachPhoto';
import { createExpoAttachPorts, mediaUri } from '../features/media/expoMedia';
import { eraseAudioFiles, eraseJournalTables } from '../data/erase';
import { openDatabase } from '../data/drivers/sqlite';
import { createSettingsRepo } from '../data/repositories/settings';
import type { RecorderPort, TranscriberPort } from '../features/checkin/ports';
import { assemble, type AssembledDeps } from './assemble';
import { translateSafely } from '../ui/i18n/translate';

/**
 * The seam: the one file that knows which implementations exist.
 *
 * Below it everything is a contract; above it everything is UI. Screens ask this graph for data instead
 * of being handed fixtures.
 *
 * The recorder contract is complete: `ChunkedRecorder` now exposes pause/resume (with the chunk clock
 * anchored at resume, so a paused span is not counted as audio) and reports the live meter through
 * `status().level`.
 *
 * The one thing genuinely unknown here is connectivity: nothing measures it yet, so `isOnline` answers
 * true rather than silently parking the queue.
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

  const store = createFileStore();

  const recorder = new ChunkedRecorder(createExpoDriver(), { now }, store, {
    chunkMs: 30_000,
    sessionId: `s-${now().toString(36)}`,
  });

  const recorderPort: RecorderPort = {
    start: () => recorder.start(),
    stop: () => recorder.stop(),
    // The port is synchronous because the UI calls these from a press handler; the driver's promise is
    // deliberately not awaited there, and a rejected pause cannot lose audio - it leaves capture running.
    pause: () => {
      void recorder.pause();
    },
    resume: () => {
      void recorder.resume();
    },
    level: () => recorder.status().level,
    // The recorder has no timer: the sheet's interval drives rotation through this.
    tick: () => recorder.tick(),
  };

  const transcriberPort: TranscriberPort = {
    transcribe: async (audio: RecorderManifest) => {
      // Every segment, not the last one. The recorder closes a file each chunk, so a long check-in is
      // several files; transcribing only the newest kept the final half-minute and dropped the rest
      // while still reporting a successful save. transcribeSegments keeps what it can and tells the
      // caller exactly how much it could not - see src/ai/transcript.ts.
      // The manifest holds `<sessionId>/<file>`; the recogniser needs an absolute filesystem path.
      // Skipping this step is what produced "No such file" for a recording that existed: the bridge was
      // handed a relative name (or, worse, a file:// URI, which its java.io.File cannot open either).
      const files = audio.segments.map((segment) =>
        toFilesystemPath(store.resolve?.(audio.sessionId, segment.file) ?? segment.file),
      );

      const out = await transcribeSegments(files, { transcriber, language: 'en' });

      return {
        text: out.text,
        engine: out.engine,
        language: out.language,
        segments: { total: out.total, transcribed: out.transcribed, failed: out.failed },
      };
    },
  };

  // One repo over one database, shared with the graph so the entry screen and the attach path agree.
  const mediaRepo = createMediaRepo(db, { now, newId: () => `id-${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` });
  const attachPorts = createExpoAttachPorts({ media: mediaRepo, now });

  const deps = assemble({
    media: mediaRepo,
    addPhoto: (entryId, source) => attachPhoto(entryId, source, attachPorts),
    mediaUri,
    db,
    // Erasing is defined here, where the database and the recordings both live: a screen that could erase
    // one without the other would be able to lie about having deleted everything.
    eraseJournal: async () => {
      eraseJournalTables(db);
      return eraseAudioFiles();
    },
    // The copy lookup is supplied by the UI layer; assemble only needs it for a couple of labels.
    t: (key: string, vars?: Record<string, string | number>) => translateSafely(key, vars),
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
