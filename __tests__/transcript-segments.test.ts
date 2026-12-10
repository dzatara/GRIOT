import { NoTranscriptError, transcribeSegments } from '../src/ai/transcript';
import type { TranscribeOutcome } from '../src/ai/types';

/**
 * A recorded session is a list of files, and every one of them has words.
 *
 * The bug this replaces: the device port transcribed `segments[segments.length - 1]` and dropped the
 * rest, so a four-minute check-in kept its last half-minute and the entry still looked saved. These
 * tests pin the three things that make the whole session count.
 */

const said = (text: string, engine = 'native'): TranscribeOutcome => ({
  ok: true,
  attempts: 1,
  result: { text, engine, language: 'en' },
});

const silent = (file: string): TranscribeOutcome => ({
  ok: false,
  code: 'empty',
  message: 'Nothing was said',
  attempts: 1,
  retainAudio: true,
  file,
});

const broken = (file: string): TranscribeOutcome => ({
  ok: false,
  code: 'provider',
  message: 'boom',
  attempts: 2,
  retainAudio: true,
  file,
});

/** Answers in the order it was given, and records what it was asked for. */
function fakeTranscriber(outcomes: TranscribeOutcome[]) {
  const queue = [...outcomes];
  const calls: { file: string; language: string }[] = [];
  return {
    calls,
    async transcribe(request: { file: string; language: 'en' | 'fr' }) {
      calls.push(request);
      const next = queue.shift();
      if (!next) throw new Error('asked for more segments than the test provided');
      return next;
    },
  };
}

describe('transcribeSegments', () => {
  it('transcribes every segment, in order, joined into one sentence', async () => {
    const transcriber = fakeTranscriber([
      said('I went to the'),
      said('market this morning'),
      said('and bought bread.'),
    ]);

    const out = await transcribeSegments(['a.m4a', 'b.m4a', 'c.m4a'], {
      transcriber,
      language: 'en',
    });

    expect(transcriber.calls).toEqual([
      { file: 'a.m4a', language: 'en' },
      { file: 'b.m4a', language: 'en' },
      { file: 'c.m4a', language: 'en' },
    ]);
    expect(out.text).toBe('I went to the market this morning and bought bread.');
    expect(out).toMatchObject({ total: 3, transcribed: 3, failed: 0, reasons: [], engine: 'native' });
  });

  it('keeps the words it did get when one segment fails, and reports the loss', async () => {
    const transcriber = fakeTranscriber([said('the first part'), silent('b.m4a'), said('the last part')]);

    const out = await transcribeSegments(['a.m4a', 'b.m4a', 'c.m4a'], {
      transcriber,
      language: 'en',
    });

    expect(out.text).toBe('the first part the last part');
    expect(out).toMatchObject({ total: 3, transcribed: 2, failed: 1, reasons: ['empty'] });
  });

  it('counts a successful but blank transcript as a failed segment, not a pass', async () => {
    const transcriber = fakeTranscriber([said('   '), said('real words')]);

    const out = await transcribeSegments(['a.m4a', 'b.m4a'], { transcriber, language: 'en' });

    expect(out.text).toBe('real words');
    expect(out).toMatchObject({ total: 2, transcribed: 1, failed: 1, reasons: ['empty'] });
  });

  it('throws no-speech when nothing was said at all', async () => {
    const transcriber = fakeTranscriber([silent('a.m4a'), silent('b.m4a')]);

    await expect(
      transcribeSegments(['a.m4a', 'b.m4a'], { transcriber, language: 'en' }),
    ).rejects.toMatchObject({ code: 'no-speech' });
  });

  it('distinguishes a refusal from silence, and keeps why', async () => {
    const transcriber = fakeTranscriber([broken('a.m4a'), silent('b.m4a')]);

    const error = await transcribeSegments(['a.m4a', 'b.m4a'], {
      transcriber,
      language: 'en',
    }).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(NoTranscriptError);
    expect(error).toMatchObject({ code: 'failed', reasons: ['provider', 'empty'] });
  });

  it('refuses an empty session rather than returning an empty transcript', async () => {
    await expect(
      transcribeSegments([], { transcriber: fakeTranscriber([]), language: 'en' }),
    ).rejects.toThrow('no audio to transcribe');
  });
});
