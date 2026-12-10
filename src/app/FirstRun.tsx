import { useCallback, useMemo, useState } from 'react';

import type { AssembledDeps } from './assemble';
import { createOnboarding, hasOnboarded, type LevelVM } from '../features/onboarding/onboarding';
import { useRuntime } from './useRuntime';
import { useT } from '../ui/i18n/useT';
import { OnboardingFlow } from '../ui/screens/OnboardingFlow';

/**
 * The gate in front of the app on a fresh install.
 *
 * It re-renders from a counter rather than making the flow reactive: the flow is a small explicit state
 * machine whose only job is to be walked once, and giving it a subscription would be more machinery than
 * four steps deserve. `finish()` writes `onboarded`, so the gate closes itself on the next render.
 */
export function FirstRun({ deps, onDone }: { deps: AssembledDeps; onDone?: () => void }) {
  const t = useT();
  const [, rerender] = useState(0);
  const force = useCallback(() => rerender((count) => count + 1), []);

  const levels = useMemo<LevelVM[]>(
    () => [
      {
        level: 'basic',
        title: t('onboarding.ai.level.basic.title'),
        body: t('onboarding.ai.level.basic.body'),
        disabled: false,
      },
      {
        level: 'assisted',
        title: t('onboarding.ai.level.assisted.title'),
        body: t('onboarding.ai.level.assisted.body'),
        disabled: false,
      },
      {
        level: 'own',
        title: t('onboarding.ai.level.own.title'),
        body: t('onboarding.ai.level.own.body'),
        badge: t('onboarding.ai.level.own.badge'),
        // Not built yet. Showing it selected would be a promise the app cannot keep.
        disabled: true,
      },
    ],
    [t],
  );

  const flow = useMemo(
    () =>
      createOnboarding({
        settings: deps.settings,
        t,
        levels,
      }),
    [deps.settings, levels, t],
  );

  // Every command mutates the flow and then asks for a redraw; wrapping once here keeps the screen free
  // of that detail.
  const commands = useMemo(() => {
    const wrap = <A extends unknown[]>(fn: (...args: A) => void) => (...args: A) => {
      fn(...args);
      force();
      // The gate belongs to the shell, so finishing has to tell it rather than assume it re-renders.
      if (hasOnboarded(deps.settings)) onDone?.();
    };
    return {
      next: wrap(flow.commands.next),
      back: wrap(flow.commands.back),
      skip: wrap(flow.commands.skip),
      chooseLevel: wrap(flow.commands.chooseLevel),
      setReminder: wrap(flow.commands.setReminder),
      requestMicrophone: async () => {
        await flow.commands.requestMicrophone();
        force();
      },
      requestNotifications: async () => {
        await flow.commands.requestNotifications();
        force();
      },
    };
  }, [flow, force, deps.settings, onDone]);

  return <OnboardingFlow vm={flow.vm()} commands={commands} state={{ status: 'ready' }} />;
}

/** True while the app should be showing onboarding instead of the journal. */
export function needsFirstRun(deps: AssembledDeps | null): boolean {
  return deps ? !hasOnboarded(deps.settings) : false;
}

/** Convenience for the shell: the runtime, and whether it still owes the user onboarding. */
export function useFirstRun(): { deps: AssembledDeps | null; needs: boolean; error: string | null } {
  const { deps, error } = useRuntime();
  return { deps, error, needs: needsFirstRun(deps) };
}
