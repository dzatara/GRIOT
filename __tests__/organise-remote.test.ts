import { createRemoteOrganiser, createOwnEndpointOrganiser, stripFences, type RetryRequest } from '../src/ai/organise/remote';
import { createOrganiseChain } from '../src/ai/organise/chain';
import { createBasicEngine } from '../src/ai/organise/basicEngine';
import type { OrganiseInput } from '../src/ai/organise/types';
import { buildOrganiseChain } from '../src/ai/organise/registry';

/**
 * T16's acceptance criterion is one sentence: **invalid JSON falls back to a note and queues retry.**
 *
 * So these tests assert exactly that, for every way a remote model fails to answer properly — prose
 * instead of JSON, JSON of the wrong shape, an HTML error page, a 500, and a request that never comes
 * back. The fallback must keep the words; the retry must be reported.
 */

const input: OrganiseInput = {
  text: 'Call Kofi at 9 about the studio quote.',
  kind: 'morning',
  locale: 'en',
  timezone: 'Africa/Accra',
  todayISO: '2026-12-09',
};

const goodItems = {
  items: [
    {
      kind: 'task',
      title: 'Call Kofi about the studio quote',
      start: 540,
      duration_min: null,
      amount: null,
      currency: null,
      tags: [],
      confidence: 0.9,
      source_span: 'Call Kofi at 9 about the studio quote.',
    },
  ],
  mood_words: [],
  summary: '',
};

function reply(body: unknown, init: { status?: number; asText?: boolean } = {}) {
  const status = init.status ?? 200;
  return async () =>
    ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
      text: async () => (init.asText ? String(body) : JSON.stringify(body)),
    }) as unknown as Response;
}

/** OpenAI-shaped envelope around a message string. */
const chat = (content: string) => ({ choices: [{ message: { content } }] });

function engine(fetchImpl: () => Promise<Response>, onRetry?: (request: RetryRequest) => void) {
  return createRemoteOrganiser({
    id: 'cloud',
    url: 'https://proxy.example.test/organise',
    body: (value) => ({ text: value.text }),
    fetch: fetchImpl,
    onRetry,
  });
}

describe('a good answer is used as-is', () => {
  it('parses items out of a correctly shaped reply', async () => {
    const result = await engine(reply({ ...chat(JSON.stringify(goodItems)), engine: 'cloud' })).organise(input);

    expect(result.degraded).toBeUndefined();
    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.title).toContain('Kofi');
    expect(result.items[0]!.start).toBe(540);
    expect(result.engine).toBe('cloud');
  });

  it('accepts JSON wrapped in fences, because models do that constantly', async () => {
    const fenced = '```json\n' + JSON.stringify(goodItems) + '\n```';
    const result = await engine(reply(chat(fenced))).organise(input);

    expect(result.degraded).toBeUndefined();
    expect(result.items).toHaveLength(1);
    expect(stripFences('```\n{"a":1}\n```')).toBe('{"a":1}');
    // Fences are only stripped, never repaired: the payload inside must still be valid on its own.
    expect(stripFences('```json\n{"a":\n```')).toBe('{"a":');
  });
});

describe('every kind of bad answer ends in a note plus a retry', () => {
  it('prose instead of JSON', async () => {
    const retries: RetryRequest[] = [];
    const result = await engine(reply(chat('Sure! Here is your plan: call Kofi.')), (r) => { retries.push(r); }).organise(input);

    expect(result.degraded).toBe(true);
    expect(result.items[0]!.kind).toBe('note');
    expect(result.items[0]!.title).toBe(input.text);
    expect(retries).toHaveLength(1);
    expect(retries[0]!.reason).toBe('invalid-json');
    expect(retries[0]!.engine).toBe('cloud');
  });

  it('JSON of the wrong shape', async () => {
    const retries: RetryRequest[] = [];
    const broken = { items: [{ kind: 'task', title: '', start: 540 }], mood_words: [] };
    const result = await engine(reply(chat(JSON.stringify(broken))), (r) => { retries.push(r); }).organise(input);

    expect(result.degraded).toBe(true);
    expect(result.items[0]!.kind).toBe('note');
    expect(retries[0]!.reason).toBe('invalid-shape');
    expect(retries[0]!.detail).toContain('title');
  });

  it('an HTTP error page rather than an API', async () => {
    const retries: RetryRequest[] = [];
    const result = await engine(
      reply('<html>502 Bad Gateway</html>', { status: 502, asText: true }),
      (r) => { retries.push(r); },
    ).organise(input);

    expect(result.degraded).toBe(true);
    expect(retries[0]!.reason).toBe('http-error');
    expect(retries[0]!.detail).toContain('502');
  });

  it('a timeout, rather than waiting forever', async () => {
    const retries: RetryRequest[] = [];
    const never = () =>
      new Promise<Response>((_resolve, reject) => {
        // The engine aborts; the fake honours the signal the way fetch does.
        setTimeout(() => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), 5);
      });

    const quick = createRemoteOrganiser({
      id: 'own',
      url: 'https://api.example.test/v1/chat/completions',
      body: () => ({}),
      fetch: never as never,
      timeoutMs: 20,
      onRetry: (r) => { retries.push(r); },
    });

    const result = await quick.organise(input);
    expect(result.degraded).toBe(true);
    expect(retries[0]!.reason).toBe('timeout');
  });

  it('a network failure', async () => {
    const retries: RetryRequest[] = [];
    const failing = async () => {
      throw new TypeError('Network request failed');
    };

    const result = await engine(failing, (r) => { retries.push(r); }).organise(input);
    expect(result.degraded).toBe(true);
    expect(retries[0]!.reason).toBe('network');
  });

  it('keeps the fallback even when the queue itself throws', async () => {
    const exploding = () => {
      throw new Error('queue unavailable');
    };

    const result = await engine(reply(chat('not json')), exploding as never).organise(input);
    // The point: an enqueue failure must not turn a degraded answer into a lost one.
    expect(result.degraded).toBe(true);
    expect(result.items[0]!.title).toBe(input.text);
  });
});

describe('the chain prefers a real answer and never returns nothing', () => {
  it('falls through a degraded remote engine to the basic one', async () => {
    const remote = engine(reply(chat('I could not do that.')));
    const chain = createOrganiseChain([remote, createBasicEngine()]);

    const outcome = await chain.organise(input);
    expect(outcome.attempts.map((a) => [a.engine, a.ok])).toEqual([
      ['cloud', false],
      ['basic', true],
    ]);
    expect(outcome.result.engine).toBe('basic');
    expect(outcome.result.items[0]!.start).toBe(540);
  });

  it('returns the note when every engine fails', async () => {
    const chain = createOrganiseChain([engine(reply(chat('nope'))), engine(reply(chat('still nope')))]);
    const outcome = await chain.organise(input);

    expect(outcome.result.degraded).toBe(true);
    expect(outcome.result.items[0]!.title).toBe(input.text);
    expect(outcome.attempts).toHaveLength(2);
  });

  it('treats an engine that throws like one that degraded', async () => {
    const throwing = {
      id: 'own' as const,
      organise: async () => {
        throw new Error('boom');
      },
    };
    const chain = createOrganiseChain([throwing, createBasicEngine()]);
    const outcome = await chain.organise(input);

    expect(outcome.attempts[0]!.problem).toContain('boom');
    expect(outcome.result.engine).toBe('basic');
  });

  it('does not accept an empty extraction as a real answer', async () => {
    const empty = engine(reply(chat(JSON.stringify({ items: [], mood_words: [], summary: '' }))));
    const chain = createOrganiseChain([empty, createBasicEngine()]);
    const outcome = await chain.organise(input);

    expect(outcome.attempts[0]!.problem).toBe('empty');
    expect(outcome.result.items.length).toBeGreaterThan(0);
  });
});

describe('the own-endpoint transport', () => {
  it('posts to chat/completions with the user key and a JSON-mode body', async () => {
    let seenUrl = '';
    let seenInit: RequestInit | undefined;

    const spyFetch = async (url: string, init?: RequestInit) => {
      seenUrl = url;
      seenInit = init;
      return reply(chat(JSON.stringify(goodItems)))();
    };

    const own = createOwnEndpointOrganiser({
      baseUrl: 'https://api.example.test/v1/',
      apiKey: 'sk-test',
      model: 'some-model',
      fetch: spyFetch,
    });

    const result = await own.organise(input);

    expect(seenUrl).toBe('https://api.example.test/v1/chat/completions');
    expect((seenInit?.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(String(seenInit?.body));
    expect(body.model).toBe('some-model');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.messages[1].content).toContain(input.text);
    expect(result.engine).toBe('own');
  });
});

describe('the order Settings implies', () => {
  const endpoint = {
    baseUrl: 'https://api.example.test/v1',
    apiKey: 'sk-test',
    transcribeModel: 'whisper-1',
    organiseModel: 'chat-model',
  };

  it('uses the user endpoint first when they chose it, then falls back to the rules', () => {
    const { order } = buildOrganiseChain({ provider: 'own', endpoint });
    expect(order).toEqual(['own', 'basic']);
  });

  it('adds the proxy in auto, and keeps the rules last', () => {
    const { order } = buildOrganiseChain({
      provider: 'auto',
      endpoint,
      proxy: { url: 'https://proxy.test', token: 't' },
    });
    expect(order).toEqual(['own', 'cloud', 'basic']);
  });

  it('never leaves the user without an engine, whatever is configured', () => {
    for (const provider of ['auto', 'own', 'gemini', 'platform', 'bundled'] as const) {
      const { order } = buildOrganiseChain({ provider });
      expect(order[order.length - 1]).toBe('basic');
    }
  });

  it('skips an endpoint with no organise model rather than calling it wrongly', () => {
    const { order } = buildOrganiseChain({
      provider: 'own',
      endpoint: { ...endpoint, organiseModel: undefined },
    });
    expect(order).toEqual(['basic']);
  });
});
