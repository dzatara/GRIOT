/**
 * The entry lifecycle.
 *
 * An entry is an audio recording, a transcript, and items extracted from that transcript. The whole
 * point of this machine is the one rule a user cannot forgive us for breaking: **nothing you said
 * disappears because of a bad state change.** Audio and transcript only ever leave on an explicit
 * purge.
 *
 * `'purged'` exists only in memory: in the database the row is deleted. It is here so the machine can
 * express (and a test can prove) that deletion is a deliberate event with no other way to reach it.
 */

export type EntryStatus = 'recorded' | 'transcribed' | 'organised' | 'reviewed' | 'failed' | 'purged';

export interface EntryAudio {
  files: readonly string[];
  bytes: number;
}

export interface EntryTranscript {
  text: string;
  /** Who wrote it. An engine result must never overwrite what the person typed. */
  source: 'engine' | 'user';
  engine?: string;
}

export interface EntryState {
  id: string;
  status: EntryStatus;
  audio: EntryAudio | null;
  transcript: EntryTranscript | null;
  /** Count of extracted items; the machine does not own their content. */
  items: number;
  error: { code: string; event: string } | null;
}

export type EntryEvent =
  | { type: 'audio.closed'; files: readonly string[]; bytes: number }
  | { type: 'transcribe.succeeded'; text: string; engine: string }
  | { type: 'transcribe.failed'; code: string }
  | { type: 'organise.succeeded'; items: number }
  | { type: 'organise.failed'; code: string }
  | { type: 'user.editedTranscript'; text: string }
  | { type: 'user.confirmed' }
  | { type: 'retry' }
  | { type: 'purge' };

export const ALL_STATUSES: readonly EntryStatus[] = [
  'recorded',
  'transcribed',
  'organised',
  'reviewed',
  'failed',
  'purged',
] as const;

export function initialEntryState(id: string): EntryState {
  return { id, status: 'recorded', audio: null, transcript: null, items: 0, error: null };
}

const hasTranscript = (state: EntryState) => state.transcript !== null;

/**
 * Pure reducer. Same state and event always produce the same state — no clock, no randomness, so a
 * property test can replay any failure.
 */
export function reduce(state: EntryState, event: EntryEvent): EntryState {
  if (state.status === 'purged') {
    // Terminal. A purged entry cannot be written to, resurrected or confirmed.
    return state;
  }

  switch (event.type) {
    case 'audio.closed':
      // Recording finished. Keeps any transcript already present (a re-record may be additive later;
      // today it simply records the audio it was given).
      return {
        ...state,
        audio: { files: event.files, bytes: event.bytes },
        status: hasTranscript(state) ? state.status : 'recorded',
        error: null,
      };

    case 'transcribe.succeeded':
      if (state.transcript?.source === 'user') {
        // The person's own words win. An engine result is a draft, not a correction.
        return state;
      }
      return {
        ...state,
        transcript: { text: event.text, source: 'engine', engine: event.engine },
        status: state.status === 'organised' || state.status === 'reviewed' ? state.status : 'transcribed',
        error: null,
      };

    case 'transcribe.failed':
      // Audio is untouched, and the entry stays whatever it was: a failure to transcribe is a
      // missing transcript, not a missing recording.
      return {
        ...state,
        status: state.audio ? 'recorded' : 'failed',
        error: { code: event.code, event: event.type },
      };

    case 'organise.succeeded':
      if (!hasTranscript(state)) {
        // Nothing to organise. Refuse rather than mark an entry organised on no text.
        return state;
      }
      return { ...state, status: 'organised', items: event.items, error: null };

    case 'organise.failed':
      return {
        ...state,
        status: hasTranscript(state) ? 'transcribed' : state.status,
        error: { code: event.code, event: event.type },
      };

    case 'user.editedTranscript':
      return {
        ...state,
        transcript: { text: event.text, source: 'user' },
        status: state.status === 'recorded' ? 'transcribed' : state.status,
        error: null,
      };

    case 'user.confirmed':
      return hasTranscript(state) || state.items > 0
        ? { ...state, status: 'reviewed', error: null }
        : state;

    case 'retry':
      return { ...state, error: null, status: state.status === 'failed' ? 'recorded' : state.status };

    case 'purge':
      // The only transition that removes audio or a transcript, and it must be asked for by name.
      return {
        ...state,
        status: 'purged',
        audio: null,
        transcript: null,
        items: 0,
        error: null,
      };

    default:
      return state;
  }
}

/** Convenience for callers that fold a batch: the machine never mutates its input. */
export function reduceAll(state: EntryState, events: readonly EntryEvent[]): EntryState {
  return events.reduce(reduce, state);
}

/** True when the entry can accept new work; used by the queue to avoid re-enqueueing dead rows. */
export function isTerminal(state: EntryState): boolean {
  return state.status === 'purged' || state.status === 'reviewed';
}
