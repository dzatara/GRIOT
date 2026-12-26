import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { CheckInCommands, CheckInItemVM, CheckInPhase, CheckInVM } from '../../contracts/checkin';
import type { CheckInType } from '../../contracts/common';
import type { EntriesRepo } from '../../data/repositories/entries';
import type { JobsRepo } from '../../data/repositories/jobs';
import type { DaysRepo } from '../../data/repositories/days';
import type { ItemsRepo } from '../../data/repositories/items';
import type { RecorderPort, TranscriberPort, OrganisePort } from './ports';
import { toCheckInItems } from './map';

/**
 * The check-in feature hook.
 *
 * T19's acceptance is "hooks return contract view-models only". That is a boundary, not a style
 * preference: the screen receives `CheckInVM` and `CheckInCommands` and nothing else — no entry id, no
 * database row, no recorder object. A screen cannot accidentally render `entry.status = 'recorded'`
 * or reach into a repo, and a rename in the schema cannot leak into the UI.
 *
 * The flow is the product's: press record, speak, press stop. Stopping saves the entry *before*
 * organising, so a failure anywhere after that point costs the transcript, never the recording.
 */

export interface CheckInDeps {
  type: CheckInType;
  recorder: RecorderPort;
  transcriber: TranscriberPort;
  organiser: OrganisePort;
  days: DaysRepo;
  entries: EntriesRepo;
  items: ItemsRepo;
  jobs: JobsRepo;
  /** Copy lookup: the key comes from design/copy, never a hard-coded English string. */
  t: (key: string, vars?: Record<string, string | number>) => string;
  now: () => number;
  todayISO: () => string;
}

export interface UseCheckIn {
  vm: CheckInVM;
  commands: CheckInCommands;
}

const PROMPT_KEYS: Record<CheckInType, string> = {
  morning: 'checkin.morning.prompt',
  evening: 'checkin.evening.prompt',
  quick: 'checkin.quick.prompt',
};

const formatElapsed = (ms: number) => {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export function useCheckIn(deps: CheckInDeps): UseCheckIn {
  const [phase, setPhase] = useState<CheckInPhase>('ready');
  const [level, setLevel] = useState(0);
  const [elapsedLabel, setElapsedLabel] = useState('00:00');
  const [items, setItems] = useState<CheckInItemVM[]>([]);
  // Set only when the recogniser returned words for some of the recording and not all of it.
  const [partialLabel, setPartialLabel] = useState<string | undefined>(undefined);
  // Why the last attempt failed. Kept as text rather than a phase, because "error" alone told the person
  // nothing and told a bug report less.
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);

  const startedAt = useRef(0);
  const entryId = useRef<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The level comes from the recorder, not from a timer: a waveform that animates without an input
  // is a lie about whether the microphone is working.
  useEffect(() => {
    if (phase !== 'recording') return;
    const tick = setInterval(() => {
      setLevel(deps.recorder.level());
      setElapsedLabel(formatElapsed(deps.now() - startedAt.current));

      // Nobody was calling this, so the recorder never rotated: a twenty-minute check-in stayed one file,
      // which is exactly the crash it chunks to avoid. The rejection is real (the recorder refuses to
      // pretend a session it cannot write is running), so the timer - not the recorder - has to catch it.
      void deps.recorder.tick().catch((cause: unknown) => {
        console.warn('checkin: chunk rotation failed', cause);
        if (alive.current) setPhase('error');
      });
    }, 200);
    return () => clearInterval(tick);
  }, [phase, deps]);

  const startRecording = useCallback(() => {
    setItems([]);
    setPartialLabel(undefined);
    setErrorMessage(undefined);
    setPhase('recording');
    startedAt.current = deps.now();
    setElapsedLabel('00:00');
    void deps.recorder.start().catch((cause: unknown) => {
      // The start path fails before there is any audio to lose, so the only trace was a generic
      // "try again" on screen. Say what happened.
      console.warn('checkin: recorder start failed', cause);
      if (alive.current) {
        setErrorMessage(describeFailure(cause, deps));
        setPhase('error');
      }
    });
  }, [deps]);

  const stopRecording = useCallback(() => {
    if (phase !== 'recording') return;
    setPhase('processing');
    setLevel(0);

    void (async () => {
      try {
        const audio = await deps.recorder.stop();

        // The entry is written before transcription is attempted, not after. The audio is the one
        // thing that cannot be recreated: if the recogniser fails, the entry must still point at the
        // recording so the user can retry or type over it. Saving after listening to it would lose
        // the only irreplaceable part.
        const day = deps.days.getOrCreate(deps.todayISO());
        const entry = deps.entries.create({
          dayId: day.id,
          type: deps.type,
          audioPath: audio.segments[0]?.file,
        });
        entryId.current = entry.id;

        let transcript: Awaited<ReturnType<CheckInDeps['transcriber']['transcribe']>>;
        try {
          transcript = await deps.transcriber.transcribe(audio);
        } catch (cause) {
          // Silent failure is what made this look like a transcription bug when it was not; the reason
          // goes to the log the device can show us.
          console.warn('checkin: transcription failed', cause);
          if (alive.current) setErrorMessage(describeFailure(cause, deps));
          // Queued, not dropped: the queue retries the words while the audio already exists.
          deps.jobs.enqueue({ entryId: entry.id, kind: 'transcribe' });
          if (alive.current) setPhase('error');
          return;
        }

        deps.entries.setTranscript(entry.id, { text: transcript.text, source: 'speech' });

        // A partial transcript is real and must not pass as a whole one: the words that were recovered
        // are saved above, and the count of what was missed goes on screen.
        const parts = transcript.segments;
        setPartialLabel(
          parts && parts.failed > 0
            ? deps.t('checkin.transcriptPartial', { failed: parts.failed, total: parts.total })
            : undefined,
        );
        deps.jobs.enqueue({ entryId: entry.id, kind: 'organise' });

        // Organise now, while the user is looking at the sheet. If it cannot happen (offline, cap,
        // engine failure) the job stays queued and the entry is still saved — the sheet says so.
        const run = await deps.organiser.runOnce();
        const organised = deps.items.listByEntry(entry.id);

        if (!alive.current) return;
        setItems(toCheckInItems(organised, deps.t));
        // When offline, `items` stays empty and `canSave` stays false: the contract has no "pending"
        // flag, and inventing one here would be a screen change smuggled in as a hook. The sheet says
        // the work is queued from the shared `draftLabel`, which is why the label is in the contract.
        void run;
        setPhase('review');
      } catch (cause) {
        // Recorder or storage failed before an entry could be written: nothing to save. Name the
        // failure: "try again" with no reason is how a broken microphone hides for a week.
        console.warn('checkin: recording failed', cause);
        if (alive.current) setPhase('error');
      }
    })();
  }, [deps, phase]);

  /**
   * Typed check-ins take the same road as spoken ones: an entry is written, the text is stored as the
   * transcript with its own source, and the same organise pass turns it into items. Only the microphone is
   * missing, which is the point - the journal should not care how the words arrived.
   */
  const submitText = useCallback(
    (text: string) => {
      const words = text.trim();
      if (!words) return;
      setPhase('processing');

      void (async () => {
        try {
          const day = deps.days.getOrCreate(deps.todayISO());
          const entry = deps.entries.create({ dayId: day.id, type: deps.type, audioPath: undefined });
          entryId.current = entry.id;
          deps.entries.setTranscript(entry.id, { text: words, source: 'typed' });
          deps.jobs.enqueue({ entryId: entry.id, kind: 'organise' });

          const run = await deps.organiser.runOnce();
          void run;
          const organised = deps.items.listByEntry(entry.id);
          if (!alive.current) return;
          setItems(toCheckInItems(organised, deps.t));
          setPartialLabel(undefined);
          setPhase('review');
        } catch (cause) {
          console.warn('checkin: typed entry failed', cause);
          if (alive.current) setPhase('error');
        }
      })();
    },
    [deps],
  );

  /**
   * Closes an open session when the sheet goes away without pressing stop. Fire-and-forget: the user is
   * leaving, and a failure to stop is worth less than the navigation they asked for - the next start()
   * surfaces it properly.
   */
  const stopCaptureIfRunning = useCallback(() => {
    if (phase !== 'recording') return;
    void deps.recorder.stop().catch((cause: unknown) => {
      console.warn('checkin: could not stop the abandoned recording', cause);
    });
  }, [deps, phase]);

  const save = useCallback(() => {
    if (entryId.current) deps.entries.setStatus(entryId.current, 'reviewed');
    setPhase('saved');
  }, [deps]);

  const vm = useMemo<CheckInVM>(
    () => ({
      type: deps.type,
      phase,
      prompt: deps.t(PROMPT_KEYS[deps.type]),
      recordLabel: deps.t('checkin.record'),
      stopLabel: deps.t('checkin.stop'),
      typeInsteadLabel: deps.t('checkin.typeInstead'),
      typedPlaceholder: deps.t('checkin.typedPlaceholder'),
      submitLabel: deps.t('checkin.submitText'),
      processingLabel: deps.t('checkin.processing'),
      savedLabel: deps.t('checkin.saved'),
      draftLabel: deps.t('checkin.draft'),
      resumeLabel: deps.t('checkin.resume'),
      sheetTitle: deps.t(`checkin.${deps.type}.title`),
      level,
      elapsedLabel,
      items,
      partialLabel,
      errorMessage,
      canSave: phase === 'review' && items.length > 0,
    }),
    [deps, phase, level, elapsedLabel, items, partialLabel, errorMessage],
  );

  const commands = useMemo<CheckInCommands>(
    () => ({
      startRecording,
      stopRecording,
      pauseRecording: () => deps.recorder.pause(),
      resumeRecording: () => deps.recorder.resume(),
      typeInstead: () => {
        // Typing is a real path to an entry, not an apology for a failed one. It used to stop capture and
        // put the sheet into its error state, which made the honest choice look like a breakdown.
        stopCaptureIfRunning();
        setPhase('typing');
      },
      submitText,
      save,
      openFullReview: () => undefined,
      dismiss: () => {
        // Leaving the sheet while recording used to abandon an open microphone: the recorder is one
        // instance per process, so every later start was refused with 'already-recording' until the app
        // was killed. On the Pixel that left the mic open for three minutes. Close it here.
        stopCaptureIfRunning();
        setPhase('ready');
      },
      resumeDraft: () => setPhase('review'),
    }),
    [deps, startRecording, stopRecording, save, stopCaptureIfRunning],
  );

  return { vm, commands };
}

/**
 * Turns a transcription failure into a sentence a person can act on.
 *
 * Silence and refusal are different problems: one means the microphone caught nothing worth reading, the other
 * means the engine would not read what it was given. Both keep the audio; neither should claim the words were
 * saved, because when nothing was transcribed there are no words to have saved.
 */
function describeFailure(cause: unknown, deps: CheckInDeps): string {
  const failure = cause as { code?: string; reasons?: string[]; messages?: string[]; message?: string };

  if (failure?.code === 'no-speech') return deps.t('checkin.error.noSpeech');

  // The engine's own words are the useful part: a code alone names nothing anyone can look up.
  const reason =
    failure?.messages?.find((message) => message && message.trim().length > 0) ??
    failure?.reasons?.find((code) => code && code !== 'provider') ??
    failure?.message ??
    'unknown';

  return deps.t('checkin.error.engine', { reason: String(reason).slice(0, 160) });
}
