import { assertUsableDeps, transcribeWithPolicy } from '../src/ai/router';
import { validateEndpoint, redact } from '../src/ai/endpoint';
import {
  TranscribeError,
  type TranscribeEngine,
  type TranscribeLanguage,
  type TranscriptResult,
} from '../src/ai/types';

type Call = { file: string; language: TranscribeLanguage };

function fakeEngine(
  name: string,
  script: Array<TranscriptResult | Error>,
): { engine: TranscribeEngine; calls: Call[] } {
  const calls: Call[] = [];
  let index = 0;
  return {
    calls,
    engine: {
      name,
      async transcribe(request) {
        calls.push({ file: request.file, language: request.language });
        const next = script[Math.min(index, script.length - 1)]!;
        index += 1;
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
}

const spoken = (text: string, engine = 'fake'): TranscriptResult => ({
  text,
  language: 'en',
  engine,
});

const request = { file: 'seg-0.m4a', language: 'en' as TranscribeLanguage };

describe('routing between the user endpoint and the device model', () => {
  it('uses the user endpoint when they configured one', async () => {
    const remote = fakeEngine('own:whisper-large', [spoken('Call Kofi', 'own:whisper-large')]);
    const device = fakeEngine('device:tiny', [spoken('wrong engine')]);

    const outcome = await transcribeWithPolicy(request, {
      remote: remote.engine,
      onDevice: device.engine,
    });

    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.result.engine).toBe('own:whisper-large');
    expect(remote.calls).toHaveLength(1);
    expect(device.calls).toHaveLength(0);
    expect(outcome.attempted).toEqual(['own:whisper-large']);
  });

  it('falls back to the device model when the endpoint is unreachable', async () => {
    const remote = fakeEngine('own:whisper-large', [
      new TranscribeError('endpoint-unreachable', 'offline', true),
    ]);
    const device = fakeEngine('device:tiny', [spoken('Gym at six', 'device:tiny')]);

    const outcome = await transcribeWithPolicy(
      request,
      { remote: remote.engine, onDevice: device.engine, maxAttempts: 1 },
    );

    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.result.engine).toBe('device:tiny');
    expect(outcome.attempted).toEqual(['own:whisper-large', 'device:tiny']);
  });

  it('does not shop silence around to a second engine', async () => {
    const remote = fakeEngine('own:whisper-large', [spoken('   ')]);
    const device = fakeEngine('device:tiny', [spoken('invented words', 'device:tiny')]);

    const outcome = await transcribeWithPolicy(request, {
      remote: remote.engine,
      onDevice: device.engine,
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.code).toBe('empty');
    expect(device.calls).toHaveLength(0);
  });

  it('reports both attempts when nothing can transcribe, and keeps the audio', async () => {
    const remote = fakeEngine('own:whisper-large', [new TranscribeError('provider', '500', false)]);
    const device = fakeEngine('device:tiny', [new TranscribeError('model-unavailable', 'absent', false)]);

    const outcome = await transcribeWithPolicy(request, {
      remote: remote.engine,
      onDevice: device.engine,
      maxAttempts: 1,
    });

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.retainAudio).toBe(true);
      expect(outcome.file).toBe('seg-0.m4a');
      expect(outcome.code).toBe('model-unavailable');
    }
    expect(outcome.attempted).toEqual(['own:whisper-large', 'device:tiny']);
  });

  it('works with no endpoint at all, because the device model is the floor', async () => {
    const device = fakeEngine('device:tiny', [spoken('Walked to the market', 'device:tiny')]);
    const outcome = await transcribeWithPolicy(request, { onDevice: device.engine });

    expect(outcome.ok).toBe(true);
    expect(outcome.attempted).toEqual(['device:tiny']);
  });

  it('refuses to pretend when there is no engine of any kind', () => {
    const absent = fakeEngine('model-unavailable', [new TranscribeError('model-unavailable', 'x', false)]);
    expect(() => assertUsableDeps({ onDevice: absent.engine })).toThrow(TranscribeError);

    const device = fakeEngine('device:tiny', [spoken('ok')]);
    expect(() => assertUsableDeps({ onDevice: device.engine })).not.toThrow();
  });
});

describe('the user endpoint config', () => {
  const good = {
    baseUrl: 'https://api.example.com/v1/',
    apiKey: 'sk-user',
    transcribeModel: 'whisper-1',
  };

  it('accepts an https endpoint and normalises the trailing slash', () => {
    const result = validateEndpoint(good);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.normalised.baseUrl).toBe('https://api.example.com/v1');
  });

  it('refuses plain http to a remote host, because that leaks the key and the diary', () => {
    const result = validateEndpoint({ ...good, baseUrl: 'http://api.example.com/v1' });
    expect(result).toEqual({ ok: false, problem: 'insecure-transport' });
  });

  it('allows loopback, so a local server can be used for testing', () => {
    const result = validateEndpoint({ ...good, baseUrl: 'http://127.0.0.1:8080/v1' });
    expect(result.ok).toBe(true);
  });

  it('refuses credentials smuggled into the URL', () => {
    const result = validateEndpoint({ ...good, baseUrl: 'https://user:pass@api.example.com/v1' });
    expect(result).toEqual({ ok: false, problem: 'credentials-in-url' });
  });

  it('names what is missing rather than failing later at transcription time', () => {
    expect(validateEndpoint({ ...good, apiKey: '' })).toEqual({ ok: false, problem: 'no-api-key' });
    expect(validateEndpoint({ ...good, transcribeModel: '' })).toEqual({
      ok: false,
      problem: 'no-transcribe-model',
    });
    expect(validateEndpoint({})).toEqual({ ok: false, problem: 'empty' });
  });

  it('never puts a key into a log line', () => {
    expect(redact('https://api.example.com/v1/audio?key=sk-secret')).toBe(
      'https://api.example.com/v1/audio',
    );
  });
});
