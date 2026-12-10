import type { PrivacyLevel } from '../../contracts/onboarding';

/**
 * Onboarding: four steps, done once, never part of the app's navigation.
 *
 * Three decisions worth keeping:
 *
 * 1. **Completion is a settings row.** A reinstall, a restore, or a crash mid-flow must not be the only
 *    thing standing between a person and their journal, so the flag lives with their data.
 * 2. **Skipping records the defaults rather than nothing.** An unset AI level would later read as
 *    "unknown" to the routing code, so skipping writes the default level explicitly.
 * 3. **A refused permission stays visible as refused.** The screen reports what the system said instead of
 *    leaving a switch on that does nothing.
 */

export type OnboardingStep = 'welcome' | 'reminders' | 'permissions' | 'ai';

const STEPS: readonly OnboardingStep[] = ['welcome', 'reminders', 'permissions', 'ai'];

export const DEFAULT_AI_LEVEL: PrivacyLevel = 'assisted';
const DEFAULT_REMINDERS = { morning: '08:00', evening: '21:00' };

export type PermissionState = 'unknown' | 'granted' | 'denied';

export interface LevelVM {
  level: PrivacyLevel;
  title: string;
  body: string;
  badge?: string;
  disabled: boolean;
}

export interface OnboardingVM {
  step: OnboardingStep;
  /** 1-based, for the progress dots. */
  index: number;
  total: number;
  isLast: boolean;
  title: string;
  body: string;
  nextLabel: string;
  backLabel?: string;
  skipLabel: string;
  level: PrivacyLevel;
  levels: LevelVM[];
  footnote: string;
  reminders: { key: 'morning' | 'evening'; label: string; value: string }[];
  permissions: { microphone: PermissionState; notifications: PermissionState };
  microphoneLabel: string;
  notificationsLabel: string;
  permissionNote: string;
}

export interface OnboardingCommands {
  next(): void;
  back(): void;
  skip(): void;
  chooseLevel(level: PrivacyLevel): void;
  setReminder(key: 'morning' | 'evening', value: string): void;
  requestMicrophone(): Promise<void>;
  requestNotifications(): Promise<void>;
}

export interface SettingsReader {
  get(key: string): string | null;
}

export interface OnboardingStore {
  settings: SettingsReader & { set(key: string, value: string): void };
  t: (key: string) => string;
  levels: LevelVM[];
  requestMicrophone?: () => Promise<boolean>;
  requestNotifications?: () => Promise<boolean>;
}

/** Has this person finished onboarding? Reading it is all the app needs to gate the first run. */
export function hasOnboarded(settings: SettingsReader): boolean {
  return settings.get('onboarded') === 'true';
}

const stepAt = (index: number): OnboardingStep =>
  STEPS[Math.max(0, Math.min(index, STEPS.length - 1))] as OnboardingStep;

export function createOnboarding(store: OnboardingStore) {
  let step: OnboardingStep = 'welcome';
  let level: PrivacyLevel = DEFAULT_AI_LEVEL;
  const reminders = { ...DEFAULT_REMINDERS };
  const permissions: { microphone: PermissionState; notifications: PermissionState } = {
    microphone: 'unknown',
    notifications: 'unknown',
  };

  /** The choice is only real once it is written: this is the only place that writes it. */
  const commit = () => {
    store.settings.set('ai.level', level);
    store.settings.set('reminders.morning', reminders.morning);
    store.settings.set('reminders.evening', reminders.evening);
    store.settings.set('onboarded', 'true');
  };

  const vm = (): OnboardingVM => ({
    step,
    index: STEPS.indexOf(step) + 1,
    total: STEPS.length,
    isLast: step === 'ai',
    title: store.t(`onboarding.${step}.title`),
    body: store.t(step === 'ai' ? 'onboarding.ai.subtitle' : `onboarding.${step}.body`),
    nextLabel: store.t(step === 'ai' ? 'onboarding.finish' : 'onboarding.next'),
    backLabel: step === 'welcome' ? undefined : store.t('onboarding.back'),
    skipLabel: store.t('onboarding.skip'),
    level,
    levels: store.levels,
    footnote: store.t('onboarding.ai.footnote'),
    reminders: [
      { key: 'morning', label: store.t('onboarding.reminders.morning'), value: reminders.morning },
      { key: 'evening', label: store.t('onboarding.reminders.evening'), value: reminders.evening },
    ],
    permissions: { ...permissions },
    microphoneLabel: store.t('onboarding.permissions.microphone'),
    notificationsLabel: store.t('onboarding.permissions.notifications'),
    permissionNote: store.t('onboarding.permissions.note'),
  });

  const commands: OnboardingCommands = {
    next() {
      if (step === 'ai') {
        commit();
        return;
      }
      step = stepAt(STEPS.indexOf(step) + 1);
    },
    back() {
      step = stepAt(STEPS.indexOf(step) - 1);
    },
    skip() {
      // Skipping is an answer: the defaults are recorded, not left undefined.
      commit();
    },
    chooseLevel(next) {
      // "own" is not built yet and its card is disabled for the same reason, so it cannot be chosen here.
      if (next === 'own') return;
      level = next;
    },
    setReminder(key, value) {
      reminders[key] = value;
    },
    async requestMicrophone() {
      const granted = store.requestMicrophone ? await store.requestMicrophone() : false;
      permissions.microphone = granted ? 'granted' : 'denied';
    },
    async requestNotifications() {
      const granted = store.requestNotifications ? await store.requestNotifications() : false;
      permissions.notifications = granted ? 'granted' : 'denied';
    },
  };

  return { vm, commands };
}
