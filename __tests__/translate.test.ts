import { activeLocale, setActiveLocale, translate, translateSafely } from '../src/ui/i18n/translate';

/**
 * The translator the runtime hands to the feature layer.
 *
 * These exist because the phone showed `checkin.typeInstead` on a button where "Type instead" belonged: the
 * runtime's `t` was the identity function, and no test had ever asked it for a real string. A test that only
 * checks "some key was requested" cannot catch a translator that never translates.
 */

describe('translate', () => {
  afterEach(() => setActiveLocale('en'));

  it('turns a nested key into the copy that ships', () => {
    expect(translate('en', 'checkin.typeInstead')).toBe('Type instead');
    expect(translate('en', 'checkin.morning.prompt')).toBe("What's today's plan?");
  });

  it('interpolates variables', () => {
    expect(translate('en', 'checkin.transcriptPartial', { failed: 1, total: 3 })).toContain('1');
  });

  it('answers in the requested locale, not the active one', () => {
    setActiveLocale('en');
    expect(translate('fr', 'checkin.typeInstead')).not.toBe('Type instead');
  });

  it('refuses to invent copy for a key that does not exist', () => {
    expect(() => translate('en', 'checkin.this.key.does.not.exist')).toThrow(/Missing translation key/);
  });
});

describe('translateSafely', () => {
  afterEach(() => setActiveLocale('en'));

  it('translates rather than echoing the key', () => {
    const result = translateSafely('checkin.typeInstead');
    expect(result).toBe('Type instead');
    expect(result).not.toBe('checkin.typeInstead');
  });

  it('follows the active locale', () => {
    setActiveLocale('fr');
    expect(translateSafely('checkin.typeInstead')).not.toBe('Type instead');
    expect(activeLocale()).toBe('fr');
  });

  it('falls back to the key instead of throwing inside a render', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(translateSafely('checkin.nope')).toBe('checkin.nope');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
