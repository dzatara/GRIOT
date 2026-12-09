import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { ChunkedRecorder, recoverManifest } from '../../audio/recorder';
import { createExpoDriver } from '../../audio/expoDriver';
import { createFileStore } from '../../audio/fileStore';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Screen } from '../components/Screen';

/**
 * Development probe for the audio service. Not product UI.
 *
 * It exists because the T12 acceptance criterion is a *measurement* — start latency under 500 ms
 * on a test device — and a measurement needs something on screen that reports it. The numbers
 * here are the ones written into the assessment log.
 */
export function AudioProbe() {
  const theme = useTheme();
  const [line, setLine] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<ChunkedRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const log = (entry: string) => setLine((current) => [...current.slice(-7), entry]);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  /**
   * A fixed id, on purpose: the probe must be able to read what an earlier, crashed launch left
   * behind, and a fresh id per render would look under a different name every time.
   */
  const sessionId = 'probe-session';

  const start = async () => {
    // Two recorders at once write two manifests over each other; the probe is one button, so it
    // must behave like one control.
    if (recording) return;
    try {
      const store = createFileStore();
      const made = new ChunkedRecorder(
        createExpoDriver(),
        { now: () => Date.now() },
        store,
        { chunkMs: 30_000, sessionId },
      );
      recorder.current = made;

      const began = Date.now();
      await made.start();
      const wall = Date.now() - began;
      setRecording(true);
      log(`start: ${wall}ms (service ${made.startLatencyMs}ms)`);
      log(wall < 500 ? 'gate: PASS (<500ms)' : 'gate: FAIL (>=500ms)');

      timer.current = setInterval(() => {
        // A rotation that throws must not become an unhandled rejection: that kills the app
        // rather than the recording.
        void made.tick().catch((error: unknown) => log(`tick: ${error instanceof Error ? error.message : String(error)}`));
        const status = made.status();
        setLine((current) => {
          const base = current.filter((row) => !row.startsWith('live:'));
          const seconds = Math.round(status.segmentElapsedMs / 1000);
          return [...base, `live: level ${status.level.toFixed(2)} · seg ${status.segmentIndex} · ${seconds}s`];
        });
      }, 500);
    } catch (error) {
      log(`error: ${error instanceof Error ? `${(error as { code?: string }).code ?? ''} ${error.message}` : String(error)}`);
    }
  };

  const stop = async () => {
    if (!recorder.current) return;
    if (timer.current) clearInterval(timer.current);
    try {
      const manifest = await recorder.current.stop();
      setRecording(false);
      log(`stopped: ${manifest.segments.length} segment(s)`);
      for (const segment of manifest.segments) {
        log(`  ${segment.file} ${segment.durationMs}ms ${segment.bytes}B`);
      }
      const raw = await createFileStore().read(sessionId);
      log(`manifest: ${raw ? `${raw.length} bytes` : 'missing'}`);
      const recovered = await recoverManifest(sessionId, createFileStore());
      log(`recovered: ${recovered.segments.length}, crashed=${recovered.crashed}`);
    } catch (error) {
      log(`stop error: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  return (
    <Screen scroll>
      <AppText variant="title" accessibilityRole="header">
        Audio probe
      </AppText>
      <AppText variant="caption" tone="tertiary" uppercase>
        T12 measurement · dev only
      </AppText>

      <View style={{ height: theme.space[4] }} />

      <Card>
        {line.length === 0 ? (
          <AppText variant="body" tone="secondary">
            Press start, speak, press stop.
          </AppText>
        ) : (
          line.map((row, index) => (
            <AppText key={`${index}-${row}`} variant="caption">
              {row}
            </AppText>
          ))
        )}
      </Card>

      <View style={{ height: theme.space[4] }} />

      <View style={{ gap: theme.space[2] }}>
        <Button label={recording ? 'Stop' : 'Start'} onPress={recording ? stop : start} />
        {/* Reads whatever the last launch left, which is how a crash is proven rather than argued. */}
        <Button
          label="Recover last session"
          variant="secondary"
          onPress={async () => {
            try {
              const recovered = await recoverManifest(sessionId, createFileStore());
              log(`recovered: ${recovered.segments.length}, crashed=${recovered.crashed}`);
              for (const segment of recovered.segments) {
                log(`  ${segment.file} ${segment.durationMs}ms ${segment.bytes}B`);
              }
            } catch (error) {
              log(`recover error: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
      </View>
    </Screen>
  );
}
