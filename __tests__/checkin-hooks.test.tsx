import { DatabaseSync } from 'node:sqlite';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { applyMigrations } from '../src/data/migrate';
import { createDaysRepo } from '../src/data/repositories/days';
import { createEntriesRepo } from '../src/data/repositories/entries';
import { createItemsRepo } from '../src/data/repositories/items';
import { createJobsRepo } from '../src/data/repositories/jobs';
import { useCheckIn, type CheckInDeps } from '../src/features/checkin/useCheckIn';
import { toCheckInItems } from '../src/features/checkin/map';
import type { RecorderManifest } from '../src/audio/types';

/**
 * T19's acceptance is "hooks return contract view-models only".
 *
 * That is testable the way honesty demands: not "it looks right", but *the returned object has
 * exactly the contract's keys and no others*. A key like `entryId` or `status` on the view-model is
 * how a schema detail leaks into a screen, so its absence is asserted rather than assumed.
 */

const MANIFEST: RecorderManifest = {
  version: 1,
  sessionId: 's1',
  createdAt: 0,
  closed: true,
  segments: [{ index: 0, file: 's1/seg-1.m4a', startedAt: 0, durationMs: 12_000, bytes: 96_000 }],
};

interface Behaviours {
  transcript?: string;
  transcribeFails?: boolean;
  /** The exact error the transcriber throws, when the shape matters (silence vs refusal). */
  transcribeFailure?: unknown;
  /** Simulates a session the recogniser only partly understood. */
  partial?: { failed: number; total: number };
  offline?: boolean;
  organised?: boolean;
}

function harness(overrides: Behaviours = {}) {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  applyMigrations(raw);

  let counter = 0;
  const deps = { now: () => 1_000 + counter, newId: () => `id${++counter}` };

  const days = createDaysRepo(raw, deps);
  const entries = createEntriesRepo(raw, deps);
  const items = createItemsRepo(raw, deps);
  const jobs = createJobsRepo(raw, deps);

  const behaviour: Required<Behaviours> = {
    transcript: 'Call Kofi at 9.',
    transcribeFails: false,
    transcribeFailure: undefined as unknown,
    partial: { failed: 0, total: 1 },
    offline: false,
    organised: true,
    ...overrides,
  };

  const tCalls: { key: string; vars?: Record<string, string | number> }[] = [];
  let stops = 0;
  let ticks = 0;

  const hookDeps: CheckInDeps = {
    type: 'morning',
    recorder: {
      start: async () => undefined,
      stop: async () => {
        stops += 1;
        return MANIFEST;
      },
      pause: () => undefined,
      resume: () => undefined,
      level: () => 0.42,
      tick: async () => {
        ticks += 1;
      },
    },
    transcriber: {
      transcribe: async () => {
        if (behaviour.transcribeFailure) throw behaviour.transcribeFailure;
        if (behaviour.transcribeFails) throw new Error('provider');
        return {
          text: behaviour.transcript,
          engine: 'device:mlkit',
          ...(behaviour.partial
            ? {
                segments: {
                  total: behaviour.partial.total,
                  failed: behaviour.partial.failed,
                  transcribed: behaviour.partial.total - behaviour.partial.failed,
                },
              }
            : {}),
        };
      },
    },
    organiser: {
      // Stand-in for runOrganiseJobs; the real worker is proven in __tests__/jobs-queue.test.ts.
      runOnce: async () => {
        if (behaviour.offline) return { offline: true };
        for (const job of jobs.due(deps.now())) {
          const entry = entries.byId(job.entryId);
          if (!entry) continue;
          if (behaviour.organised) {
            items.insertMany(entry.id, entry.dayId, [
              { kind: 'task', title: 'Call Kofi about the studio quote', startMin: 540, confidence: 0.9 },
            ]);
            entries.setStatus(entry.id, 'organised');
          }
          jobs.complete(job.id, deps.now());
        }
        return { offline: false };
      },
    },
    days,
    entries,
    items,
    jobs,
    // Records what the hook asked the copy layer for: the numbers belong in the call, and the
    // sentence itself lives in design/copy where the i18n tests cover it.
    t: (key: string, vars?: Record<string, string | number>) => {
      tCalls.push({ key, vars });
      return key;
    },
    now: deps.now,
    todayISO: () => '2026-12-09',
  };

  return { hookDeps, days, entries, items, jobs, tCalls, stops: () => stops, ticks: () => ticks };
}

async function renderCheckIn(behaviours: Behaviours = {}) {
  const harnessed = harness(behaviours);
  const { result } = await renderHook(() => useCheckIn(harnessed.hookDeps));

  const day = harnessed.days.getOrCreate('2026-12-09');
  return { ...harnessed, result, day };
}

const CONTRACT_KEYS = [
  'canSave',
  'transcript',
  'transcriptLabel',
  'editingTranscript',
  'editLabel',
  'doneEditingLabel',
  'reRecordLabel',
  // Optional in the contract, but present on the object even when undefined: a key that only appears on
  // failure is a key nobody can type-check.
  'errorMessage',
  'draftLabel',
  'partialLabel',
  'elapsedLabel',
  'items',
  'level',
  'phase',
  'processingLabel',
  'prompt',
  'recordLabel',
  'resumeLabel',
  'savedLabel',
  'sheetTitle',
  'stopLabel',
  'type',
  'typeInsteadLabel',
  'typedPlaceholder',
  'submitLabel',
].sort();

const COMMAND_KEYS = [
  'reRecord',
  'setTranscript',
  'toggleEditing',
  'dismiss',
  'openFullReview',
  'pauseRecording',
  'resumeDraft',
  'resumeRecording',
  'save',
  'startRecording',
  'stopRecording',
  'typeInstead',
  'submitText',
].sort();

describe('the hook hands the screen a contract, not a database row', () => {
  it('returns exactly the CheckInVM keys and the CheckInCommands keys', async () => {
    const { result } = await renderCheckIn();

    expect(Object.keys(result.current.vm).sort()).toEqual(CONTRACT_KEYS);
    expect(Object.keys(result.current.commands).sort()).toEqual(COMMAND_KEYS);

    // `transcript` used to be forbidden here, because it was a database column leaking through. It is now a
    // contract field: the words belong on the screen. The rest of the row stays out.
    for (const forbidden of ['entryId', 'dayId', 'status', 'audioPath', 'transcript_src', 'itemsRaw']) {
      expect(result.current.vm).not.toHaveProperty(forbidden);
    }
  });
});

describe('the check-in flow', () => {
  it('records, saves the entry with its audio, organises it, and offers the items for review', async () => {
    const { result, entries, day } = await renderCheckIn();

    expect(result.current.vm.phase).toBe('ready');

    await act(async () => {
      result.current.commands.startRecording();
    });
    expect(result.current.vm.phase).toBe('recording');

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('review'));

    expect(result.current.vm.items).toHaveLength(1);
    expect(result.current.vm.items[0]!.title).toContain('Kofi');
    expect(result.current.vm.items[0]!.timeLabel).toBe('09:00');
    expect(result.current.vm.items[0]!.kindLabel).toBe('kind.task');
    expect(result.current.vm.canSave).toBe(true);

    // The entry exists with the audio it recorded and the words it heard.
    const entry = entries.listByDay(day.id)[0]!;
    expect(entry.audioPath).toBe('s1/seg-1.m4a');
    expect(entry.transcript).toBe('Call Kofi at 9.');
    expect(entry.status).toBe('organised');
  });

  it('saves the recording before organising, so a failed transcription costs words and not audio', async () => {
    const { result, entries, day } = await renderCheckIn({ transcribeFails: true });

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('error'));

    expect(result.current.vm.items).toHaveLength(0);
    expect(result.current.vm.canSave).toBe(false);

    // Whatever the transcriber did, the recording is on disk and the entry exists.
    const entry = entries.listByDay(day.id)[0]!;
    expect(entry.audioPath).toBe('s1/seg-1.m4a');
    expect(entry.transcript).toBeNull();
  });

  it('says the work is queued when offline instead of pretending it is done', async () => {
    const { result, jobs, entries, day } = await renderCheckIn({ offline: true });

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('review'));

    expect(result.current.vm.items).toHaveLength(0);
    // The words are worth keeping even when the organiser has not run yet: the entry is the transcript, and
    // the items are the app's reading of it. This used to be false, so an offline check-in quietly refused
    // to save what the person had just said.
    expect(result.current.vm.canSave).toBe(true);

    // The work is queued, not lost: the organise job is waiting for the radio.
    const entry = entries.listByDay(day.id)[0]!;
    const queued = jobs.byEntry(entry.id).filter((job) => job.kind === 'organise');
    expect(queued).toHaveLength(1);
    expect(queued[0]!.status).toBe('queued');
  });

  it('marks the entry reviewed only when the user saves', async () => {
    const { result, entries, day } = await renderCheckIn();

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('review'));

    const entry = entries.listByDay(day.id)[0]!;
    expect(entry.status).toBe('organised');

    await act(async () => {
      result.current.commands.save();
    });
    expect(result.current.vm.phase).toBe('saved');
    expect(entries.listByDay(day.id)[0]!.status).toBe('reviewed');
  });
});

describe('the mapper is where rows stop being rows', () => {
  it('flags low confidence instead of presenting a guess as fact', () => {
    const rows = [
      {
        id: 'a',
        entryId: 'e',
        dayId: 'd',
        kind: 'task' as const,
        title: 'unclear',
        status: 'planned' as const,
        startMin: null,
        durationMin: null,
        confidence: 0.3,
        plannedItemId: null,
        data: null,
        importance: 1 as const,
        createdAt: 0,
      },
      {
        id: 'b',
        entryId: 'e',
        dayId: 'd',
        kind: 'win' as const,
        title: 'shipped',
        status: 'planned' as const,
        startMin: 540,
        durationMin: 30,
        confidence: 0.95,
        plannedItemId: null,
        data: null,
        importance: 1 as const,
        createdAt: 0,
      },
    ];

    const mapped = toCheckInItems(rows, (key) => key);
    expect(mapped[0]!.lowConfidence).toBe(true);
    expect(mapped[1]!.lowConfidence).toBe(false);
    expect(mapped[1]!.timeLabel).toBe('09:00');
    // The row's own fields do not travel.
    expect(mapped[0]).not.toHaveProperty('status');
    expect(mapped[0]).not.toHaveProperty('data');
  });

  it('says the transcript is partial when part of the recording produced no words', async () => {
    const { result, tCalls } = await renderCheckIn({ partial: { failed: 2, total: 3 } });

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('review'));

    // The words that were recovered are saved...
    expect(result.current.vm.items.length).toBeGreaterThan(0);
    // ...and the gap is on screen rather than passing as a complete entry.
    expect(result.current.vm.partialLabel).toBe('checkin.transcriptPartial');
    expect(tCalls).toContainEqual({
      key: 'checkin.transcriptPartial',
      vars: { failed: 2, total: 3 },
    });
  });

  it('shows no partial label when the whole recording was transcribed', async () => {
    const { result } = await renderCheckIn({ partial: { failed: 0, total: 3 } });

    await act(async () => {
      result.current.commands.startRecording();
    });
    await act(async () => result.current.commands.stopRecording());
    await waitFor(() => expect(result.current.vm.phase).toBe('review'));

    expect(result.current.vm.partialLabel).toBeUndefined();
  });

  it('stops the microphone when the sheet is dismissed mid-recording', async () => {
    const { result, stops } = await renderCheckIn();

    await act(async () => {
      result.current.commands.startRecording();
    });
    expect(result.current.vm.phase).toBe('recording');
    const before = stops();

    await act(async () => {
      result.current.commands.dismiss();
    });

    // A dismissed sheet must not leave the mic open: one recorder per process means every later start
    // would be refused as 'already-recording'.
    expect(stops()).toBe(before + 1);
    expect(result.current.vm.phase).toBe('ready');
  });

  it('drives the recorder while recording, so a long check-in is chunked', async () => {
    jest.useFakeTimers();
    try {
      const { result, ticks } = await renderCheckIn();
      await act(async () => {
        result.current.commands.startRecording();
      });

      const before = ticks();
      await act(async () => {
        jest.advanceTimersByTime(1_000);
      });

      // The recorder owns no timer. Before this was wired, a twenty-minute check-in stayed one file and
      // a crash at minute nineteen lost all of it - the failure the chunker exists to prevent.
      expect(ticks()).toBeGreaterThan(before);
    } finally {
      jest.useRealTimers();
    }
  });
});

/**
 * A failure has to say what failed.
 *
 * The sheet used to show one fixed line — "Your words are saved" — whether the recogniser heard silence, met a
 * file it could not read, or was not installed at all. That line was untrue in every one of those cases, and it
 * hid the only detail worth reporting.
 */
describe('when transcription fails', () => {
  const failureWith = (code: 'no-speech' | 'failed', messages: string[]) =>
    Object.assign(new Error(messages[0] ?? 'failed'), {
      name: 'NoTranscriptError',
      code,
      reasons: [code],
      messages,
    });

  async function failWith(failure: unknown) {
    const rendered = await renderCheckIn({ transcribeFailure: failure });
    await act(async () => {
      rendered.result.current.commands.startRecording();
    });
    await act(async () => {
      rendered.result.current.commands.stopRecording();
    });
    await waitFor(() => expect(rendered.result.current.vm.phase).toBe('error'));
    return rendered;
  }

  it('asks for the silence message, not the generic one', async () => {
    const rendered = await failWith(failureWith('no-speech', []));
    const asked = rendered.tCalls.map((call) => call.key);
    expect(asked).toContain('checkin.error.noSpeech');
    expect(asked).not.toContain('review.error.body');
    // The copy itself is asserted where copy lives, in the fixture and i18n tests; this proves the branch.
    expect(rendered.result.current.vm.errorMessage).toBe('checkin.error.noSpeech');
  });

  it("passes on the engine's own reason when it refused the audio", async () => {
    const rendered = await failWith(failureWith('failed', ['MlKitException: failed to decode audio']));
    const call = rendered.tCalls.find((entry) => entry.key === 'checkin.error.engine');
    // The engine's words travel with the message: "provider" is not something a person can act on.
    expect(call?.vars?.reason).toContain('MlKitException: failed to decode audio');
  });
});
