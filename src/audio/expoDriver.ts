import { AudioModule, setAudioModeAsync } from 'expo-audio';

import type { RecorderDriver } from './types';

/**
 * The only file in the audio module that knows expo-audio exists.
 *
 * It is deliberately dumb: no chunking, no manifest, no retries. Everything that has to be right
 * when the process dies lives in `recorder.ts`, where it can be tested without a microphone.
 *
 * Metering arrives in decibels (about -160..0) and is normalised here, because a waveform that
 * consumes dB directly would spend most of its range on silence.
 */
const METER_FLOOR_DB = -60;

function normalise(db: number | undefined): number {
  if (typeof db !== 'number' || !Number.isFinite(db)) return 0;
  const scaled = (db - METER_FLOOR_DB) / -METER_FLOOR_DB;
  return Math.max(0, Math.min(1, scaled));
}

export function createExpoDriver(): RecorderDriver {
  // The recorder is created per chunk: expo-audio writes one file per instance, which is what
  // makes rotation possible at all.
  let recorder: InstanceType<typeof AudioModule.AudioRecorder> | null = null;

  const current = () => {
    if (!recorder) throw new Error('Recorder was not prepared');
    return recorder;
  };

  return {
    async requestPermission() {
      // Ask only when the answer is not already known: re-prompting a granted permission is how
      // apps teach people to dismiss permission dialogs without reading them.
      const existing = await AudioModule.getRecordingPermissionsAsync();
      if (existing.granted) return true;
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      return granted;
    },

    async prepare() {
      // Recording needs the session to allow it; playback in silent mode is the user's choice
      // elsewhere, not here.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      // Metering is off in the stock preset. Without it `getStatus().metering` is undefined and
      // the waveform would sit at zero however loud the room is — which is exactly how a silenced
      // capture reads too. Turning it on is what makes "silence" distinguishable from "no data".
      const created = new AudioModule.AudioRecorder({
        isMeteringEnabled: true,
        directory: 'document',
      });
      recorder = created;
      // The options belong here, not in the constructor: `prepareToRecordAsync(options)` is the
      // documented shape, and passing them to the constructor silently produced AMR-NB at 8 kHz —
      // a music-codec default that quietly caps transcription quality.
      await created.prepareToRecordAsync({
        extension: '.m4a',
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 64000,
        android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
      });
    },

    async start() {
      current().record();
    },

    async stop() {
      const active = current();
      await active.stop();
      const { fileSize } = active.getStatus();
      return { path: active.uri ?? '', bytes: fileSize };
    },

    async pause() {
      current().pause();
    },

    async resume() {
      current().record();
    },

    level() {
      if (!recorder) return 0;
      return normalise(recorder.getStatus().metering);
    },

    async dispose() {
      if (!recorder) return;
      try {
        await recorder.stop();
      } catch {
        // Already stopped: disposing must not throw and hide the recording that succeeded.
      }
      recorder = null;
    },
  };
}
