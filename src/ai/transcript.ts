import type { TranscribeOutcome } from './types';

/**
 * Transcribing a recorded session, not just the end of it.
 *
 * The recorder closes a file every chunk, so a session is a list of segments. The port used to
 * transcribe `segments[segments.length - 1]` and drop the rest: a four-minute check-in kept the words
 * from its last half-minute and lost the rest without a word to the user. That is data loss wearing the
 * costume of a successful save, so the whole list is transcribed here.
 *
 * Rules:
 *
 * 1. **Every segment is attempted.** They are processed in order because the order carries meaning
 *    (it is a sentence), and sequentially because a phone transcribing four files at once is a phone
 *    that is slower and hotter than one transcribing them one after another.
 * 2. **A failing file does not discard the successful ones.** Partial capture with an honest count beats
 *    all-or-nothing: the user's words already recovered are still worth keeping.
 * 2b. But it is never silent. The caller gets `failed` and the reasons, so a partial transcript can be
 *    reported rather than passing as complete.
 * 3. **Nothing at all transcribed is an error, and says why.** Silence gets its own code, because
 *    "nothing was said" is a different message to a person than "the recogniser refused".
 */

export interface SegmentTranscriber {
  transcribe(request: { file: string; language: 'en' | 'fr' }): Promise<TranscribeOutcome>;
}

export interface SegmentTranscript {
  text: string;
  engine: string;
  language?: string;
  /** How many files the session had, how many produced words, how many did not. */
  total: number;
  transcribed: number;
  failed: number;
  /** Failure codes in the order they happened, deduplicated. Empty when everything worked. */
  reasons: string[];
  /** The engines' own words for each failure, deduplicated: a code alone cannot be diagnosed. */
  messages: string[];
}

export type NoTranscriptCode = 'no-speech' | 'failed';

/** Thrown only when not one segment produced words: there is no transcript to return. */
export class NoTranscriptError extends Error {
  readonly code: NoTranscriptCode;
  readonly reasons: string[];
  readonly messages: string[];

  constructor(code: NoTranscriptCode, reasons: string[], messages: string[] = []) {
    super(
      messages[0] ??
        (code === 'no-speech' ? 'Nothing was said' : 'Transcription failed'),
    );
    this.name = 'NoTranscriptError';
    this.code = code;
    this.reasons = reasons;
    this.messages = messages;
  }
}

export interface TranscribeSegmentsDeps {
  transcriber: SegmentTranscriber;
  language: 'en' | 'fr';
}

export async function transcribeSegments(
  files: readonly string[],
  deps: TranscribeSegmentsDeps,
): Promise<SegmentTranscript> {
  if (files.length === 0) throw new Error('no audio to transcribe');

  const texts: string[] = [];
  const reasons: string[] = [];
  const messages: string[] = [];
  let engine = '';

  for (const file of files) {
    const outcome = await deps.transcriber.transcribe({ file, language: deps.language });

    if (outcome.ok) {
      const text = outcome.result.text.trim();
      // A "successful" empty transcript is a failure wearing a pass: it contributes nothing and must
      // count against the total, or a session of pure silence would look fully transcribed.
      if (text === '') {
        if (!reasons.includes('empty')) reasons.push('empty');
        continue;
      }
      texts.push(text);
      engine = engine || outcome.result.engine;
      continue;
    }

    if (!reasons.includes(outcome.code)) reasons.push(outcome.code);
    const said = outcome.message.trim();
    if (said && !messages.includes(said)) messages.push(said);
  }

  if (texts.length === 0) {
    const onlySilence = reasons.length > 0 && reasons.every((reason) => reason === 'empty');
    throw new NoTranscriptError(onlySilence ? 'no-speech' : 'failed', reasons, messages);
  }

  return {
    text: texts.join(' '),
    engine,
    language: deps.language,
    total: files.length,
    transcribed: texts.length,
    failed: files.length - texts.length,
    reasons,
    messages,
  };
}
