import { transcribeWithChain } from '../src/ai/router';
import { availableEngines, chainFor } from '../src/ai/registry';
import { buildGeminiBody, createGeminiSpeechEngine } from '../src/ai/engines/geminiSpeech';
import { TranscribeError, type TranscribeEngine, type TranscriptResult } from '../src/ai/types';

const reader = {
  read: async (file: string) => ({
    bytes: new Uint8Array([1, 2, 3, 4]),
    mimeType: 'audio/m4a',
    filename: file,
  }),
};

function engineOf(name: string, script: Array<TranscriptResult | Error>): TranscribeEngine {
  let index = 0;
  return {
    name,
    async transcribe(request) {
      const next = script[Math.min(index, script.length - 1)]!;
      index += 1;
      if (next instanceof Error) throw next;
      return { ...next, language: request.language, engine: name };
    },
  };
}

const said = (text: string): TranscriptResult => ({ text, language: 'en', engine: 'x' });
const request = { file: 'seg-0.m4a', language: 'en' as const };

describe('the engine chain', () => {
  it('stops at the first usable answer', async () => {
    const outcome = await transcribeWithChain(request, [
      engineOf('own:a', [new TranscribeError('endpoint-unreachable', 'offline', true)]),
      engineOf('gemini:free', [said('Call Kofi')]),
      engineOf('device:tiny', [said('never asked')]),
    ]);

    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.result.engine).toBe('gemini:free');
    expect(outcome.attempted).toEqual(['own:a', 'gemini:free']);
  });

  it('skips an engine that is not in this build instead of failing on it', async () => {
    const outcome = await transcribeWithChain(request, [
      engineOf('platform:ios:absent', [new TranscribeError('model-unavailable', 'absent', false)]),
      engineOf('device:tiny', [said('Walked to the market')]),
    ]);

    expect(outcome.ok).toBe(true);
    expect(outcome.attempted).toEqual(['platform:ios:absent', 'device:tiny']);
  });

  it('does not re-ask silence anywhere in the chain', async () => {
    const outcome = await transcribeWithChain(request, [
      engineOf('own:a', [said('   ')]),
      engineOf('device:tiny', [said('words nobody said')]),
    ]);

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.code).toBe('empty');
    expect(outcome.attempted).toEqual(['own:a']);
  });

  it('keeps the audio when every engine fails', async () => {
    const outcome = await transcribeWithChain(request, [
      engineOf('own:a', [new TranscribeError('provider', '500', false)]),
      engineOf('gemini:free', [new TranscribeError('rate-limited', 'quota', true)]),
      engineOf('device:tiny', [new TranscribeError('model-unavailable', 'absent', false)]),
    ]);

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.retainAudio).toBe(true);
      expect(outcome.file).toBe('seg-0.m4a');
    }
    expect(outcome.attempted).toHaveLength(3);
  });

  it('reports no engine at all rather than pretending', async () => {
    const outcome = await transcribeWithChain(request, []);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.code).toBe('model-unavailable');
  });
});

describe('what settings can turn on', () => {
  const context = {
    platform: 'ios' as const,
    bundledModel: null,
    platformSpeech: {
      name: 'platform:siri',
      languages: ['en', 'fr'] as const,
      usesNetwork: false,
      transcribeFile: async () => ({ text: 'Bonjour' }),
    },
    reader,
  };

  it('offers every provider, and says why the ones that cannot run cannot run', () => {
    const engines = availableEngines({ provider: 'auto' }, context);
    const bySource = Object.fromEntries(engines.map((entry) => [entry.source, entry]));

    expect(bySource.own!.usable).toBe(false);
    expect(bySource.own!.reason).toMatch(/endpoint/i);
    expect(bySource.platform!.usable).toBe(true);
    expect(bySource.gemini!.usable).toBe(false);
    expect(bySource.bundled!.usable).toBe(false);
  });

  it('puts the user endpoint first when it exists', () => {
    const chain = chainFor(
      {
        provider: 'auto',
        endpoint: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', transcribeModel: 'whisper-1' },
      },
      context,
    );
    expect(chain[0]!.name).toBe('own:whisper-1');
    expect(chain.map((engine) => engine.name)).toContain('platform:siri');
  });

  it('treats "on-device only" as a privacy instruction, not a preference', () => {
    const chain = chainFor(
      { provider: 'bundled', endpoint: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', transcribeModel: 'w' } },
      { ...context, bundledModel: { name: 'device:tiny', languages: ['en'], transcribeFile: async () => ({ text: 'x' }) } },
    );

    // Exactly one engine: no network fallback behind a choice made to avoid the network.
    expect(chain).toHaveLength(1);
    expect(chain[0]!.name).toBe('device:tiny');
  });
});

describe('Gemini engine', () => {
  const key = 'AIza-test';

  it('sends the documented endpoint, headers and model', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const engine = createGeminiSpeechEngine(key, {
      read: reader.read,
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return {
          ok: true,
          status: 200,
          json: async () => ({ steps: [{ content: [{ text: 'Call Kofi about the quote' }] }] }),
        } as unknown as Response;
      },
    });

    const result = await engine.transcribe(request);

    expect(result.text).toBe('Call Kofi about the quote');
    expect(calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe(key);
    expect(headers['Api-Revision']).toBe('2026-05-20');
    expect(JSON.parse(String(calls[0]!.init.body))).toMatchObject({
      model: 'gemini-3.5-transcribe',
      generation_config: { transcription_config: { language_codes: ['en-US'] } },
    });
  });

  it('accepts the SDK shape too, because both are documented', async () => {
    const engine = createGeminiSpeechEngine(key, {
      read: reader.read,
      fetchImpl: async () =>
        ({ ok: true, status: 200, json: async () => ({ output_text: 'Gym at six' }) }) as unknown as Response,
    });
    expect((await engine.transcribe(request)).text).toBe('Gym at six');
  });

  it('names quota and a bad key differently, because the fixes differ', async () => {
    const quota = createGeminiSpeechEngine(key, {
      read: reader.read,
      fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) as unknown as Response,
    });
    await expect(quota.transcribe(request)).rejects.toMatchObject({
      code: 'rate-limited',
      retryable: true,
    });

    const badKey = createGeminiSpeechEngine(key, {
      read: reader.read,
      fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }) as unknown as Response,
    });
    await expect(badKey.transcribe(request)).rejects.toMatchObject({
      code: 'provider',
      retryable: false,
    });
  });

  it('hints French with a French locale code', () => {
    const body = buildGeminiBody('AAAA', 'audio/m4a', 'fr') as {
      generation_config: { transcription_config: { language_codes: string[] } };
    };
    expect(body.generation_config.transcription_config.language_codes).toEqual(['fr-FR']);
  });
});
