import en from '../design/copy/en.json';
import fr from '../design/copy/fr.json';
import { createOnboarding } from '../src/features/onboarding/onboarding';

/**
 * Every string onboarding needs must exist, in both languages.
 *
 * The hook's own tests use a fake `t` that returns the key, which is what makes them fast and readable -
 * and also what let `onboarding.reminders.body` go missing until the flow was walked on a phone and the
 * screen threw "Missing translation key". This test walks the real copy packs instead.
 */

const LEVELS = [
  { level: 'basic' as const, title: 't', body: 'b', disabled: false },
  { level: 'assisted' as const, title: 't', body: 'b', disabled: false },
  { level: 'own' as const, title: 't', body: 'b', disabled: true },
];

function translate(pack: unknown) {
  return (key: string): string => {
    const value = key.split('.').reduce<unknown>((acc, part) => {
      if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[part];
      }
      return undefined;
    }, pack);

    // Throwing here is the point: a missing key must fail the test, not render as its own key.
    if (typeof value !== 'string') throw new Error(`Missing translation key: ${key}`);
    return value;
  };
}

describe.each([
  ['en', en],
  ['fr', fr],
])('onboarding copy (%s)', (locale, pack) => {
  it('has every string the four steps need', () => {
    const settings = { get: () => null, set: () => undefined };
    const flow = createOnboarding({ settings, t: translate(pack), levels: LEVELS });

    const seen: string[] = [];
    for (let step = 0; step < 4; step += 1) {
      const vm = flow.vm();
      // Reading the view-model is what resolves the copy, so each step proves its own strings.
      expect(vm.title.length).toBeGreaterThan(0);
      expect(vm.body.length).toBeGreaterThan(0);
      expect(vm.nextLabel.length).toBeGreaterThan(0);
      expect(vm.skipLabel.length).toBeGreaterThan(0);
      seen.push(`${locale}:${vm.step}:${vm.title}`);
      flow.commands.next();
    }

    expect(seen).toHaveLength(4);
    // The last step's footnote is a privacy statement and must never be blank.
    expect(flow.vm().footnote.length).toBeGreaterThan(0);
  });
});
