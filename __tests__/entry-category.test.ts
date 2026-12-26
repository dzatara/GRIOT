import { categoriseEntry } from '../src/ai/organise/category';

/**
 * What an entry is, read from its words.
 *
 * The label under a check-in used to say when it was recorded; these tests hold it to saying what it holds.
 * Keywords rather than a model, because the answer has to be the same offline, instantly and twice in a row.
 */
describe('categorising an entry', () => {
  it('hears a dream', () => {
    expect(categoriseEntry('I had a dream about the studio roof caving in').kind).toBe('dream');
    expect(categoriseEntry("J'ai rêvé de la scène hier soir").kind).toBe('dream');
  });

  it('recognises a win, and does not fire it on "wonder"', () => {
    expect(categoriseEntry('I finished the mix and I am proud of it').kind).toBe('win');
    // Whole words only: this sentence is a thought, and "wonder" must not read as "won".
    expect(categoriseEntry('I wonder what the mix will sound like').kind).toBe('thought');
  });

  it('treats "what if" as an idea and "I think" as a thought', () => {
    expect(categoriseEntry('What if we recorded the next session outside?').kind).toBe('idea');
    expect(categoriseEntry('I think the session went better than I expected').kind).toBe('thought');
  });

  it('separates an idea from an ideal', () => {
    expect(categoriseEntry('The ideal take is the third one').kind).toBe('note');
    expect(categoriseEntry('An idea: release the stems too').kind).toBe('idea');
  });

  it('says note when there is nothing to go on, rather than inventing', () => {
    expect(categoriseEntry('').kind).toBe('note');
    expect(categoriseEntry('Bought milk, bread, eggs').kind).toBe('note');
  });

  it('returns the words that decided it, so a surprising label can be explained', () => {
    const result = categoriseEntry('I dreamt about the market again');
    expect(result.kind).toBe('dream');
    expect(result.matched.length).toBeGreaterThan(0);
    expect(result.matched.join(' ')).toMatch(/dream/);
  });

  it('is deterministic', () => {
    const text = 'I think we could ship it, and I am proud of that';
    expect(categoriseEntry(text)).toEqual(categoriseEntry(text));
  });
});
