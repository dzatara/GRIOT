import { File } from 'expo-file-system';
import { AudioModule, setAudioModeAsync } from 'expo-audio';

/**
 * A step-by-step recorder self-test for the dev probe.
 *
 * "Recording failed" is not a diagnosis. The check-in catch used to show one generic message for four
 * different failures - permission, prepare, start, stop - which is how a microphone that never opened
 * looked like a transcription bug. This runs the same calls the driver makes, one at a time, and keeps
 * the failure beside the step that produced it so the device can say which one broke and why.
 */

export interface RecorderStep {
  step: string;
  ok: boolean;
  detail: string;
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return `${cause.name}: ${cause.message}`;
  return String(cause);
}

export async function recorderSelfTest(): Promise<RecorderStep[]> {
  const steps: RecorderStep[] = [];
  const add = (step: string, ok: boolean, detail: string) => {
    steps.push({ step, ok, detail });
  };

  try {
    const permission = await AudioModule.getRecordingPermissionsAsync();
    add('permission', Boolean(permission.granted), `granted=${String(Boolean(permission.granted))}`);
  } catch (cause) {
    add('permission', false, describe(cause));
  }

  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    add('audio-mode', true, 'allowsRecording=true');
  } catch (cause) {
    add('audio-mode', false, describe(cause));
  }

  let recorder: InstanceType<typeof AudioModule.AudioRecorder> | null = null;
  try {
    recorder = new AudioModule.AudioRecorder({ isMeteringEnabled: true, directory: 'document' });
    add('construct', true, 'AudioRecorder created');
  } catch (cause) {
    add('construct', false, describe(cause));
  }

  if (recorder) {
    const active = recorder;

    try {
      await active.prepareToRecordAsync({
        extension: '.m4a',
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 64000,
        android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
      });
      add('prepare', true, `uri=${active.uri ?? 'null'}`);
    } catch (cause) {
      add('prepare', false, describe(cause));
    }

    try {
      active.record();
      // The state does not change on the same tick on Android; give it a beat before believing it.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const status = active.getStatus();
      add('record', active.isRecording, `canRecord=${status.canRecord} uri=${active.uri ?? 'null'}`);
      add('status', true, JSON.stringify(status));
    } catch (e) {
      add('record', false, describe(e));
    }

    try {
      // There is no resume() on this API: record() is what continues a paused session.
      await active.pause();
      active.record();
      await new Promise((resolve) => setTimeout(resolve, 600));
      add('pause/resume', true, `duration=${active.currentTime}s`);
    } catch (e) {
      add('pause/resume', false, describe(e));
    }

    try {
      await active.stop();
      const path = active.uri;
      let bytes = 'unknown';
      if (path) {
        const file = new File(path);
        if (file.exists) bytes = String(file.size);
      }
      add('stop', path !== null, `uri=${path ?? 'null'} bytes=${bytes}`);
    } catch (cause) {
      add('stop', false, describe(cause));
    }
  }

  return steps;
}
