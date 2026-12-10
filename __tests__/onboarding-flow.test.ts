import { createOnboarding, hasOnboarded, DEFAULT_AI_LEVEL } from '../src/features/onboarding/onboarding';

/**
 * Onboarding happens once, and a skip is still an answer.
 *
 * The failure this guards against is quiet: a flow whose choices live in component state looks finished,
 * saves nothing, and asks again on every launch. So these tests read the settings rows, not the view-model.
 */

const LEVELS = [
  { level: 'basic' as const, title: 'onboarding.ai.basic.title', body: 'b', disabled: false },
  { level: 'assisted' as const, title: 'onboarding.ai.assisted.title', body: 'b', disabled: false },
  { level: 'own' as const, title: 'onboarding.ai.own.title', body: 'b', disabled: true },
];

function harness(options: { mic?: boolean; notifications?: boolean } = {}) {
  const saved = new Map<string, string>();

  const deps = {
    settings: {
      get: (key: string) => saved.get(key) ?? null,
      set: (key: string, value: string) => {
        saved.set(key, value);
      },
    },
    t: (key: string) => key,
    levels: LEVELS,
    ...(options.mic === undefined ? {} : { requestMicrophone: async () => options.mic as boolean }),
    ...(options.notifications === undefined
      ? {}
      : { requestNotifications: async () => options.notifications as boolean }),
  };

  return { deps, saved };
}

describe('onboarding', () => {
  it('starts at the first step and walks forward and back', () => {
    const { deps } = harness();
    const flow = createOnboarding(deps);

    expect(flow.vm()).toMatchObject({ step: 'welcome', index: 1, total: 4, isLast: false });
    expect(flow.vm().backLabel).toBeUndefined();

    flow.commands.next();
    expect(flow.vm().step).toBe('reminders');
    flow.commands.next();
    flow.commands.next();
    expect(flow.vm()).toMatchObject({ step: 'ai', index: 4, isLast: true });

    flow.commands.back();
    expect(flow.vm().step).toBe('permissions');
  });

  it('is needed until the last step is finished, then never again', () => {
    const { deps, saved } = harness();
    expect(hasOnboarded(deps.settings)).toBe(false);

    const flow = createOnboarding(deps);
    flow.commands.next(); // reminders
    flow.commands.next(); // permissions
    flow.commands.next(); // ai
    expect(hasOnboarded(deps.settings)).toBe(false);

    flow.commands.next(); // finish
    expect(saved.get('onboarded')).toBe('true');
    expect(hasOnboarded(deps.settings)).toBe(true);
  });

  it('records the chosen AI level only when the flow is finished', () => {
    const { deps, saved } = harness();
    const flow = createOnboarding(deps);

    flow.commands.chooseLevel('basic');
    expect(saved.has('ai.level')).toBe(false);

    flow.commands.skip();
    expect(saved.get('ai.level')).toBe('basic');
  });

  it('records the defaults when skipped, never nothing', () => {
    const { deps, saved } = harness();
    const flow = createOnboarding(deps);

    flow.commands.skip();

    expect(saved.get('ai.level')).toBe(DEFAULT_AI_LEVEL);
    expect(saved.get('onboarded')).toBe('true');
    // A skipped flow still leaves reminder times for the notification policy to read.
    expect(saved.get('reminders.morning')).toBe('08:00');
    expect(saved.get('reminders.evening')).toBe('21:00');
  });

  it('keeps a reminder time the person changed', () => {
    const { deps, saved } = harness();
    const flow = createOnboarding(deps);

    flow.commands.setReminder('morning', '07:15');
    // The screen shows the change immediately; nothing is written down yet.
    expect(flow.vm().reminders[0]?.value).toBe('07:15');
    expect(saved.has('reminders.morning')).toBe(false);

    flow.commands.skip();
    expect(saved.get('reminders.morning')).toBe('07:15');
  });

  it('reports a permission as granted or denied, never "unknown" after asking', async () => {
    const granted = harness({ mic: true, notifications: false });
    const flow = createOnboarding(granted.deps);
    await flow.commands.requestMicrophone();
    await flow.commands.requestNotifications();
    expect(flow.vm().permissions).toEqual({ microphone: 'granted', notifications: 'denied' });

    // Nothing to ask (tests, web): the honest answer is denied, not a switch that lies.
    const quiet = createOnboarding(harness().deps);
    await quiet.commands.requestMicrophone();
    expect(quiet.vm().permissions.microphone).toBe('denied');
  });

  it('cannot choose the level that is not built', () => {
    const flow = createOnboarding(harness().deps);

    flow.commands.chooseLevel('own');
    expect(flow.vm().level).toBe(DEFAULT_AI_LEVEL);
  });
});
