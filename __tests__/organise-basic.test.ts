import { createBasicEngine } from '../src/ai/organise/basicEngine';
import { developmentSamples, heldOutSamples, stressSamples, type GoldenSample } from '../src/ai/organise/golden';
import { formatScoreCard, scoreSet } from '../src/ai/organise/score';
import { organiseResultSchema, transcriptAsNote, validateOrganiseResult } from '../src/ai/organise/schema';

const engine = createBasicEngine();

const input = (sample: GoldenSample) => ({
  text: sample.text,
  kind: 'morning' as const,
  locale: sample.locale,
  timezone: 'Africa/Accra',
  todayISO: '2026-12-09',
});

async function run(samples: GoldenSample[]) {
  const byId = new Map<string, Awaited<ReturnType<typeof engine.organise>>['items']>();
  for (const sample of samples) {
    const result = await engine.organise(input(sample));
    byId.set(sample.id, result.items);
  }
  return scoreSet(samples, byId);
}

describe('basic engine — the shape of what it produces', () => {
  it('extracts a time, a title and a kind from one sentence', async () => {
    const result = await engine.organise({
      text: 'Call Kofi at 9 about the studio quote.',
      kind: 'morning',
      locale: 'en',
      timezone: 'Africa/Accra',
      todayISO: '2026-12-09',
    });

    expect(result.items).toHaveLength(1);
    const item = result.items[0]!;
    expect(item.start).toBe(540);
    expect(item.kind).toBe('task');
    expect(item.title.toLowerCase()).toContain('kofi');
    expect(item.source_span).toContain('Call Kofi');
    expect(item.confidence).toBeGreaterThan(0.5);
  });

  it('reads an amount and a currency separately from the title', async () => {
    const result = await engine.organise({
      text: 'Spent 40 cedis on lunch at 12:30.',
      kind: 'evening',
      locale: 'en',
      timezone: 'Africa/Accra',
      todayISO: '2026-12-09',
    });

    const item = result.items[0]!;
    expect(item.amount).toBe(40);
    expect(item.currency).toBe('GHS');
    expect(item.kind).toBe('expense');
    expect(item.start).toBe(750);
  });

  it('reads French clock forms', async () => {
    const result = await engine.organise({
      text: 'Appeler Kofi à 9h au sujet du devis.',
      kind: 'morning',
      locale: 'fr',
      timezone: 'Africa/Accra',
      todayISO: '2026-12-09',
    });
    expect(result.items[0]!.start).toBe(540);
  });

  it('produces nothing rather than nonsense from an empty transcript', async () => {
    const result = await engine.organise({
      text: '   ',
      kind: 'note',
      locale: 'en',
      timezone: 'Africa/Accra',
      todayISO: '2026-12-09',
    });
    expect(result.items).toEqual([]);
  });
});

describe('the organiser boundary refuses bad shapes', () => {
  it('accepts a well-formed result', () => {
    const outcome = validateOrganiseResult({
      items: [
        {
          kind: 'task',
          title: 'Call Kofi',
          start: 540,
          duration_min: 30,
          amount: null,
          currency: null,
          tags: [],
          confidence: 0.8,
          source_span: 'Call Kofi at 9',
        },
      ],
      mood_words: [],
      summary: '',
      engine: 'basic',
    });
    expect(outcome.ok).toBe(true);
  });

  it('refuses a missing title, a bad time and an unknown kind', () => {
    const base = {
      kind: 'task',
      title: 'x',
      start: 540,
      duration_min: null,
      amount: null,
      currency: null,
      tags: [],
      confidence: 0.8,
      source_span: 'span',
    };

    expect(validateOrganiseResult({ items: [{ ...base, title: '' }], engine: 'basic' }).ok).toBe(false);
    expect(validateOrganiseResult({ items: [{ ...base, start: 2000 }], engine: 'basic' }).ok).toBe(false);
    expect(validateOrganiseResult({ items: [{ ...base, kind: 'chore' }], engine: 'basic' }).ok).toBe(false);
    expect(validateOrganiseResult({ items: [], engine: 'wat' }).ok).toBe(false);
  });

  it('does not coerce a string time into a number', () => {
    const outcome = validateOrganiseResult({
      items: [
        {
          kind: 'task',
          title: 'x',
          start: '9:00',
          duration_min: null,
          amount: null,
          currency: null,
          tags: [],
          confidence: 0.8,
          source_span: 'span',
        },
      ],
      engine: 'basic',
    });
    expect(outcome.ok).toBe(false);
  });

  it('keeps the transcript when an engine has nothing usable', () => {
    const fallback = transcriptAsNote('saved words', 'en');
    expect(fallback.items[0]!.kind).toBe('note');
    expect(fallback.items[0]!.title).toBe('saved words');
    expect(organiseResultSchema.safeParse(fallback).success).toBe(true);
  });
});

describe('T15 acceptance — time blocks from the golden set', () => {
  it('clears 70% on the development set', async () => {
    const card = await run(developmentSamples);
    console.warn(formatScoreCard('development', card));
    expect(card.accuracy).toBeGreaterThanOrEqual(0.7);
  });

  it('reports the messy set, which is where the ceiling shows', async () => {
    const card = await run(stressSamples);
    console.warn(formatScoreCard('stress (messy speech)', card));
    // No gate here on purpose: this set exists to say how far the rules reach, not to be cleared.
    expect(card.expected).toBeGreaterThan(0);
  });

  it('reports the held-out set, which was never tuned against', async () => {
    const card = await run(heldOutSamples);
    console.warn(formatScoreCard('held out', card));

    // A low bar on purpose. The held-out set is eight sentences; it exists to catch a collapse, not
    // to certify a percentage. The number in the report is the honest one.
    expect(card.accuracy).toBeGreaterThan(0.5);
  });
});

/**
 * Reminders (T42): a task someone asked to be reminded of, tagged so the app can say so.
 *
 * The tag is the whole distinction — same kind, same time, same row — which is why it travels as a tag in
 * the item's extras rather than as a new kind or a column the schema would have to grow.
 */
describe('reminders', () => {
  const text = (value: string) => ({ text: value, kind: 'morning' as const, locale: 'en' as const, timezone: 'Africa/Accra', todayISO: '2026-12-09' });

  it('tags "remind me to ..." as a reminder, with the time it named', async () => {
    const result = await createBasicEngine().organise(text('Remind me to call Mum at 5.'));
    const item = result.items[0]!;
    expect(item.tags).toContain('reminder');
    expect(item.kind).toBe('task');
    expect(item.start).toBe(17 * 60);
  });

  it('tags "don\'t forget" too', async () => {
    const result = await createBasicEngine().organise(text("Don't forget to pay the studio invoice."));
    expect(result.items[0]!.tags).toContain('reminder');
  });

  it('does not tag an ordinary task', async () => {
    const result = await createBasicEngine().organise(text('Call the bank about the loan.'));
    expect(result.items[0]!.tags).not.toContain('reminder');
  });

  it('keeps a dream a dream, and does not mistake it for a reminder', async () => {
    const result = await createBasicEngine().organise(text('I dreamt I was late for the service again.'));
    expect(result.items[0]!.kind).toBe('dream');
    expect(result.items[0]!.tags).not.toContain('reminder');
  });
});
