import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { recorderSelfTest } from '../../features/diagnostics/recorderTest';
import {
  downloadSpeechModel,
  probeNative,
  recordAndTranscribe,
  runtimeProbe,
  sampleCandidates,
  speechCapabilities,
  transcribeSample,
  transcribeWithNative,
} from '../../features/diagnostics/probe';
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

  // The build's whole purpose, measured on launch: does the native module exist in this binary?
  const [native, setNative] = useState<string>('');
  useEffect(() => {
    // Async because the module's own capability question is a platform round trip; the sync half
    // (presence) still answers immediately, so the line is never empty.
    void probeNative().then((report) => setNative(report.summary));
  }, []);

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
      // A fixed session id exists so recovery can find a crashed run; the cost is that a new run
      // inherits the old manifest and its files, which made a 20-second take report four segments.
      // Clear the directory first: a session must start from zero.
      const store = createFileStore();
      // A fixed session id lets recovery find a crashed run; the cost is that a new take inherits
      // the old manifest and reports its segments as its own. Clear before recording.
      await store.resetSession?.(sessionId);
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
        // Bitrate is the cheapest honest evidence about content: silence compresses to almost
        // nothing, speech does not. 15 kbps was a silenced capture; ~60+ kbps is real audio.
        const kbps = segment.durationMs > 0
          ? ((segment.bytes * 8) / (segment.durationMs / 1000) / 1000).toFixed(1)
          : '0';
        const clock = new Date(segment.startedAt).toISOString().slice(11, 19);
        log(`  #${segment.index} ${clock} ${segment.durationMs}ms ${segment.bytes}B ${kbps}kbps`);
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
        <AppText variant="caption">native: {native || 'probing…'}</AppText>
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
        {/* One button, forty seconds, no tapping: the chunk boundary is a property of the recorder,
            and proving it through the UI's touch latency only proves the taps were slow. */}
        <Button
          label="Record 40s (rotation)"
          variant="secondary"
          onPress={async () => {
            if (recording) return;
            await start();
            await new Promise((resolve) => setTimeout(resolve, 40_000));
            await stop();
          }}
        />
        {/* Reads whatever the last launch left, which is how a crash is proven rather than argued. */}
        {/* Expo Go blocks writes outside its sandbox, and the console only keeps the tail. So the
            segment goes back over `adb reverse` to a host sink, where it can be decoded and its
            waveform measured — the only claim about audio content worth making. */}
        <Button
          label="Send segment to host"
          variant="secondary"
          onPress={async () => {
            try {
              const manifest = recorder.current?.manifestSnapshot;
              const newest = manifest?.segments[manifest.segments.length - 1];
              if (!newest) {
                log('send: no segment');
                return;
              }
              const body = (await createFileStore().readBase64?.(sessionId, newest.file)) ?? '';
              if (!body) {
                log('send: empty body');
                return;
              }
              const response = await fetch('http://127.0.0.1:8099/upload', { method: 'POST', body });
              log(`sent: ${body.length} b64 -> ${response.status} ${await response.text()}`);
            } catch (error) {
              log(`send error: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
        <Button
          label="Record 6s + transcribe"
          onPress={async () => {
            // Speak now: this opens the mic through the app's recorder port, stops, and transcribes.
            log('record+transcribe: starting (speak now)');
            log(await recordAndTranscribe(6));
          }}
        />
        <Button
          label="Runtime boot"
          variant="secondary"
          onPress={async () => {
            log(await runtimeProbe());
          }}
        />
        <Button
          label="Recorder self-test"
          variant="secondary"
          onPress={async () => {
            // Which of permission / mode / construct / prepare / record / pause / stop actually fails.
            try {
              const steps = await recorderSelfTest();
              for (const step of steps) log(`${step.ok ? 'ok' : 'FAIL'} · ${step.step} · ${step.detail}`);
            } catch (error) {
              log(`self-test crashed: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
        <Button
          label="Capabilities + download"
          variant="secondary"
          onPress={async () => {
            // The module's own answer, verbatim: "available" and "downloadable" are different states, and
            // transcribing before the model is local explains an engine that runs and hears nothing.
            try {
              log(`caps: ${JSON.stringify(await speechCapabilities())}`);
              log('download: asking…');
              log(`download: ${String(await downloadSpeechModel())}`);
              log(`caps after: ${JSON.stringify(await speechCapabilities())}`);
            } catch (error) {
              log(`caps error: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
        <Button
          label="Transcribe last segment"
          variant="secondary"
          onPress={async () => {
            // The path that matters: audio the app itself recorded, through the app's own store, decoded on
            // the device. A pushed sample file proves the decoder; this proves the pipeline.
            try {
              const manifest = recorder.current?.manifestSnapshot;
              const newest = manifest?.segments[manifest.segments.length - 1];
              if (!newest) {
                log('segment: none recorded yet');
                return;
              }
              const uri = createFileStore().resolve?.(sessionId, newest.file) ?? '';
              log(`segment: ${newest.file} (${newest.durationMs}ms)`);
              const text = await transcribeWithNative(uri);
              log(`text: ${text.slice(0, 240)}`);
              log(text.trim() ? 'transcribe: PASS (non-empty)' : 'transcribe: EMPTY');
            } catch (error) {
              log(`segment transcribe error: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
        <Button
          label="Transcribe sample"
          variant="secondary"
          onPress={async () => {
            // The one question the build cannot answer by itself: does the Kotlin actually turn audio into
            // words? `sample.m4a` is pushed into the app's documents directory over adb, so this needs no
            // speaking into the phone.
            try {
              log(`samples: ${sampleCandidates()}`);
              log('transcribe: asking the native bridge…');
              const { text, path } = await transcribeSample();
              log(`transcribe: ${path}`);
              log(`text: ${text.slice(0, 200)}`);
              log(text.trim() ? 'transcribe: PASS (non-empty transcript)' : 'transcribe: EMPTY (silence or failure)');
            } catch (error) {
              log(`transcribe error: ${error instanceof Error ? error.message : String(error)}`);
            }
          }}
        />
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
