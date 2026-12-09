import {
  ALL_STATUSES,
  initialEntryState,
  isTerminal,
  reduce,
  reduceAll,
  type EntryEvent,
  type EntryState,
} from '../src/domain/entryMachine';
import type { EntryStatus as DataEntryStatus } from '../src/data/records';

/**
 * T14's acceptance is "property tests prove no state loses audio or transcript".
 *
 * So these are properties, not examples: a seeded generator walks hundreds of random event
 * sequences and asserts the invariants after every step. The seed is fixed, so a failure is
 * reproducible rather than a story about a bad afternoon.
 */

/** Deterministic PRNG (LCG). Reproducible beats clever. */
function prng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function eventGenerator(next: () => number, index: number): EntryEvent {
  const roll = Math.floor(next() * 8);
  switch (roll) {
    case 0:
      return { type: 'audio.closed', files: [`seg-${index}.m4a`], bytes: 1000 + index };
    case 1:
      return { type: 'transcribe.succeeded', text: `said ${index}`, engine: 'device:mlkit' };
    case 2:
      return { type: 'transcribe.failed', code: 'provider' };
    case 3:
      return { type: 'organise.succeeded', items: index % 4 };
    case 4:
      return { type: 'organise.failed', code: 'rate-limited' };
    case 5:
      return { type: 'user.editedTranscript', text: `typed ${index}` };
    case 6:
      return { type: 'retry' };
    default:
      return { type: 'user.confirmed' };
  }
}

function randomSequence(next: () => number, length: number, allowPurge: boolean): EntryEvent[] {
  const events: EntryEvent[] = [];
  for (let index = 0; index < length; index += 1) {
    if (allowPurge && next() < 0.05) {
      events.push({ type: 'purge' });
      continue;
    }
    events.push(eventGenerator(next, index));
  }
  return events;
}

function walk(events: readonly EntryEvent[], check: (before: EntryState, after: EntryState, event: EntryEvent) => void) {
  let state = initialEntryState('e1');
  for (const event of events) {
    const before = state;
    state = reduce(state, event);
    check(before, state, event);
  }
  return state;
}

describe('the invariants hold across random histories', () => {
  it('never loses audio except on an explicit purge', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = prng(seed);
      const events = randomSequence(next, 25, true);

      walk(events, (before, after, event) => {
        if (before.audio && event.type !== 'purge') {
          // The property is "never lost", not "never changed": a second recording replaces the audio
          // legitimately. Only a purge may take it away.
          expect(after.audio).not.toBeNull();
        }
      });
    }
  });

  it('never loses a transcript, and never rewrites one a person wrote', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = prng(seed + 1000);
      const events = randomSequence(next, 25, true);

      walk(events, (before, after, event) => {
        if (!before.transcript || event.type === 'purge') return;
        expect(after.transcript).not.toBeNull();

        // A person may edit their own text again; what must never happen is an *engine* result
        // overwriting it.
        if (before.transcript.source === 'user' && event.type === 'transcribe.succeeded') {
          expect(after.transcript?.text).toBe(before.transcript.text);
          expect(after.transcript?.source).toBe('user');
        }
      });
    }
  });

  it('only ever lands on a known status', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = prng(seed + 2000);
      walk(randomSequence(next, 30, true), (_before, after) => {
        expect(ALL_STATUSES).toContain(after.status);
      });
    }
  });

  it('is terminal after a purge: nothing resurrects what was deleted', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = prng(seed + 3000);
      const events = randomSequence(next, 30, true);

      let state = initialEntryState('e1');
      let purged = false;
      for (const event of events) {
        const before = state;
        state = reduce(state, event);
        if (purged) {
          expect(state).toEqual(before);
        }
        if (event.type === 'purge') purged = true;
      }
    }
  });

  it('is deterministic: the same history always produces the same state', () => {
    for (let seed = 1; seed <= 100; seed += 1) {
      const events = randomSequence(prng(seed + 4000), 25, false);
      expect(reduceAll(initialEntryState('e1'), events)).toEqual(
        reduceAll(initialEntryState('e1'), events),
      );
    }
  });
});

describe('drift guard', () => {
  it('covers every status the database can store', () => {
    // If the schema grows a status and the machine does not, entries reach a state nothing handles.
    const stored: DataEntryStatus[] = ['recorded', 'transcribed', 'organised', 'reviewed', 'failed'];
    for (const status of stored) expect(ALL_STATUSES).toContain(status);
  });
});

describe('named transitions, because properties do not explain intent', () => {
  const recorded = reduce(initialEntryState('e1'), {
    type: 'audio.closed',
    files: ['seg-0.m4a'],
    bytes: 2048,
  });

  it('keeps the audio when transcription fails', () => {
    const state = reduce(recorded, { type: 'transcribe.failed', code: 'timeout' });
    expect(state.status).toBe('recorded');
    expect(state.audio?.files).toEqual(['seg-0.m4a']);
    expect(state.error?.code).toBe('timeout');
  });

  it('refuses to mark an entry organised without a transcript', () => {
    const state = reduce(recorded, { type: 'organise.succeeded', items: 3 });
    expect(state.status).toBe('recorded');
    expect(state.items).toBe(0);
  });

  it('lets a person override an engine transcript, and then protects it', () => {
    const transcribed = reduce(recorded, {
      type: 'transcribe.succeeded',
      text: 'engine words',
      engine: 'gemini',
    });
    const edited = reduce(transcribed, { type: 'user.editedTranscript', text: 'my words' });
    const laterEngine = reduce(edited, {
      type: 'transcribe.succeeded',
      text: 'engine words again',
      engine: 'gemini',
    });

    expect(edited.transcript).toEqual({ text: 'my words', source: 'user' });
    expect(laterEngine.transcript).toEqual({ text: 'my words', source: 'user' });
  });

  it('goes recorded → transcribed → organised → reviewed on the happy path', () => {
    const transcribed = reduce(recorded, { type: 'transcribe.succeeded', text: 'said', engine: 'siri' });
    const organised = reduce(transcribed, { type: 'organise.succeeded', items: 3 });
    const reviewed = reduce(organised, { type: 'user.confirmed' });

    expect([transcribed.status, organised.status, reviewed.status]).toEqual([
      'transcribed',
      'organised',
      'reviewed',
    ]);
    expect(isTerminal(reviewed)).toBe(true);
  });

  it('recovers from a failure with retry, keeping everything it had', () => {
    const failed = reduce(recorded, { type: 'transcribe.failed', code: 'provider' });
    const retried = reduce(failed, { type: 'retry' });
    expect(retried.error).toBeNull();
    expect(retried.audio).toEqual(recorded.audio);
    expect(retried.status).toBe('recorded');
  });

  it('needs a confirmation to be meaningful: nothing to confirm, nothing changes', () => {
    const state = reduce(recorded, { type: 'user.confirmed' });
    expect(state.status).toBe('recorded');
  });
});
