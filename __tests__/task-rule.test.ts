import { qualifiesAsTask, toActionTitle } from '../src/ai/organise/action';
import { createBasicEngine } from '../src/ai/organise/basicEngine';

/**
 * The task rule, on the sentence that prompted it.
 *
 * Selom's example: "Late night note before bed, thinking about the studio session tomorrow and the two hooks
 * that still need words on them" is a transcribed message, and it cannot be a task — it has to become
 * "add words to music hook", or nothing at all.
 */
describe('the action title', () => {
  it('rewrites a reflection into the action hiding in it', () => {
    const title = toActionTitle(
      'Late night note before bed, thinking about the studio session tomorrow and the two hooks that still need words on them',
    );
    expect(title).not.toBeNull();
    // The action is "add words to ... hooks": the sentence never says "add", so this is a rewrite, not a
    // substring, and it is the whole reason the rule cannot be a character count.
    expect(title!.toLowerCase()).toMatch(/^add words to .*hooks?$/);
    expect(qualifiesAsTask(title!)).toBe(true);
  });

  it('keeps a plain imperative, minus the commentary after it', () => {
    expect(toActionTitle('Call Kofi about the quote, thinking about which day works')).toBe(
      'Call Kofi about the quote',
    );
  });

  it('strips the polite opening', () => {
    expect(toActionTitle('Remind me to pay the studio invoice.')).toBe('Pay the studio invoice');
    expect(toActionTitle('I need to send the deck to Ama')).toBe('Send the deck to Ama');
  });

  it('refuses a sentence with no action in it', () => {
    expect(toActionTitle('I feel tired after the long day')).toBeNull();
    expect(toActionTitle('The service was beautiful this morning')).toBeNull();
  });

  it('refuses anything that would run past two lines', () => {
    const long = 'Call the studio about the quote and the deck and the invoice and the second pass and the timing';
    expect(qualifiesAsTask(long)).toBe(false);
    expect(qualifiesAsTask('Call the studio')).toBe(true);
  });
});

/**
 * The rule inside the engine, which is where it has to hold: the sheet shows whatever the engine produced, so
 * a rule enforced only in the sheet would be decoration.
 */
describe('the engine', () => {
  const input = (text: string) => ({
    text,
    kind: 'morning' as const,
    locale: 'en' as const,
    timezone: 'Africa/Accra',
    todayISO: '2026-12-18',
  });

  it('turns the reference sentence into the action, not the reflection', async () => {
    const result = await createBasicEngine().organise(
      input(
        'Late night note before bed, thinking about the studio session tomorrow and the two hooks that still need words on them',
      ),
    );

    const titles = result.items.map((item) => `${item.kind}: ${item.title}`);
    // Whatever it produced, no task may be a paragraph.
    for (const item of result.items) {
      if (item.kind === 'task') expect(qualifiesAsTask(item.title)).toBe(true);
    }
    expect(titles.join(' | ').toLowerCase()).toContain('add words to');
  });

  it('files a reflection with no action as a note', async () => {
    const result = await createBasicEngine().organise(input('I feel tired after the long day'));
    for (const item of result.items) expect(item.kind).not.toBe('task');
  });

  it('keeps a short imperative as a task, untouched', async () => {
    const result = await createBasicEngine().organise(input('Call Kofi at 5'));
    const task = result.items.find((item) => item.kind === 'task');
    expect(task).toBeDefined();
    expect(qualifiesAsTask(task!.title)).toBe(true);
  });
});
