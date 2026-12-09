import { isRetryable, transcribe } from '../src/ai/transcribe';
import {
  TranscribeError,
  type TranscribeEngine,
  type TranscribeLanguage,
  type TranscriptResult,
} from '../src/ai/types';

type Call = { file: string; language: TranscribeLanguage };

function engine(script: Array<TranscriptResult | Error>): {
  engine: TranscribeEngine;
  calls: Call[];
} {
  const calls: Call[] = [];
  let index = 0;
  return {
    calls,
    engine: {
      name: 'fake',
      async transcribe(request) {
        calls.push({ file: request.file, language: request.language });
        const next = script[Math.min(index, script.length - 1)];
        index += 1;
        if (next instanceof Error) throw next;
        return next!;
      },
    },
  };
}

const ok = (text: string): TranscriptResult => ({ text, language: 'en', engine: 'fake', confidence: 0.9 });

describe('transcription', () => {
  it('transcribes an English chunk', async () => {
    const { engine: fake, calls } = engine([ok('Call Kofi about the quote')]);
    const outcome = await transcribe({ file: 'seg-0.m4a', language: 'en' }, { engine: fake });

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.result.text).toBe('Call Kofi about the quote');
      expect(outcome.result.language).toBe('en');
      expect(outcome.attempts).toBe(1);
    }
    expect(calls[0]!.language).toBe('en');
  });

  it('sends French to the engine as French, not as a default', async () => {
    const { engine: fake, calls } = engine([ok("Appeler Kofi au sujet du devis")]);
    const outcome = await transcribe({ file: 'seg-0.m4a', language: 'fr' }, { engine: fake });

    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.result.language).toBe('fr');
    expect(calls[0]!.language).toBe('fr');
  });

  it('keeps the audio when the provider fails, and never deletes it', async () => {
    const deleteAudio = jest.fn(async () => undefined);
    const { engine: fake } = engine([new TranscribeError('provider', 'upstream 500', false)]);

    const outcome = await transcribe(
      { file: 'seg-3.m4a', language: 'en' },
      { engine: fake, deleteAudio },
    );

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('provider');
      expect(outcome.retainAudio).toBe(true);
      expect(outcome.file).toBe('seg-3.m4a');
    }
    expect(deleteAudio).not.toHaveBeenCalled();
  });

  it('retries a timeout once, then reports the failure with the audio intact', async () => {
    const delays: number[] = [];
    const { engine: fake, calls } = engine([new TranscribeError('timeout', 'no answer', true)]);

    const outcome = await transcribe(
      { file: 'seg-1.m4a', language: 'en' },
      { engine: fake, maxAttempts: 2, sleep: async (ms) => void delays.push(ms) },
    );

    expect(calls).toHaveLength(2);
    expect(delays).toHaveLength(1);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('timeout');
      expect(outcome.retainAudio).toBe(true);
    }
  });

  it('succeeds on the second attempt when the first one was transient', async () => {
    const { engine: fake, calls } = engine([
      new TranscribeError('network', 'dropped', true),
      ok('Gym in the evening'),
    ]);

    const outcome = await transcribe(
      { file: 'seg-2.m4a', language: 'en' },
      { engine: fake, maxAttempts: 2, sleep: async () => undefined },
    );

    expect(calls).toHaveLength(2);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.attempts).toBe(2);
  });

  it('does not retry silence, and still keeps the audio', async () => {
    const { engine: fake, calls } = engine([ok('   ')]);
    const outcome = await transcribe({ file: 'seg-4.m4a', language: 'en' }, { engine: fake });

    expect(calls).toHaveLength(1);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('empty');
      expect(outcome.retainAudio).toBe(true);
    }
  });

  it('refuses a language it cannot do without spending a request on it', async () => {
    const { engine: fake, calls } = engine([ok('unused')]);
    const outcome = await transcribe(
      { file: 'seg-0.m4a', language: 'de' as TranscribeLanguage },
      { engine: fake },
    );

    expect(calls).toHaveLength(0);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('unsupported-language');
      expect(outcome.attempts).toBe(0);
    }
  });

  it('marks only transient codes as worth requeueing', async () => {
    const { engine: fake } = engine([new TranscribeError('rate-limited', 'slow down', true)]);
    const outcome = await transcribe({ file: 'seg-5.m4a', language: 'en' }, { engine: fake, maxAttempts: 1 });

    expect(isRetryable(outcome)).toBe(true);

    const { engine: second } = engine([new TranscribeError('unsupported-language', 'no', false)]);
    const refused = await transcribe({ file: 'seg-6.m4a', language: 'en' }, { engine: second });
    expect(isRetryable(refused)).toBe(false);
  });
});
