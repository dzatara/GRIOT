import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

/**
 * Playing back one entry's recording.
 *
 * `expo-audio` is already in the build for the recorder, so playback costs no new dependency and no
 * rebuild. Kept behind this small port for two reasons: the detail hook stays testable without a native
 * module, and there is exactly one place that owns creating and releasing a player.
 *
 * Every call is wrapped: a failure to play is a quiet disappointment, not a crash in the screen that is
 * meant to be showing someone their own day.
 */
export interface EntryPlayer {
  play(uri: string): void;
  pause(): void;
  stop(): void;
}

export function createEntryPlayer(onStateChange: (playing: boolean) => void): EntryPlayer {
  let player: AudioPlayer | null = null;

  const release = () => {
    try {
      player?.remove();
    } catch {
      // Releasing a player that is already gone is not interesting.
    }
    player = null;
  };

  return {
    play(uri) {
      try {
        release();
        player = createAudioPlayer({ uri });
        player.play();
        onStateChange(true);
      } catch {
        onStateChange(false);
      }
    },
    pause() {
      try {
        player?.pause();
      } catch {
        // Nothing to pause.
      }
      onStateChange(false);
    },
    stop() {
      release();
      onStateChange(false);
    },
  };
}
