import { useCallback, useMemo, useState } from 'react';

import type { ItemKind } from '../../contracts/common';
import { computeFocus } from '../focus/persona';
import type { SettingsRepo } from '../../data/repositories/settings';

/**
 * The settings flyout (T37).
 *
 * What is in here is deliberately limited to settings that exist and do something. The review asked for a
 * way into profile, persona and general settings; the persona line is computed from the journal itself, the
 * language and privacy switches write to the settings store, and the crash-log row is the on-device
 * reporting decision made usable.
 *
 * Not in here, on purpose:
 *
 * - **AI provider choice.** The engines differ in availability per build and per key, and a radio list of
 *   options that cannot run is a lie with a selection dot. It needs the provider registry wired with real
 *   availability first.
 * - **Delete everything.** Destructive, and it deserves its own confirmation flow rather than a row at the
 *   bottom of a sheet. Tracked separately.
 */

export interface SettingsSheetDeps {
  settings: SettingsRepo;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** 'en' | 'fr' — the app owns the actual locale state; this reports the choice. */
  locale: 'en' | 'fr';
  onLocale: (next: 'en' | 'fr') => void;
  /** Every item ever, for the persona line. */
  focusItems: () => { kind: ItemKind; createdAt: number }[];
  now: () => number;
  onShareCrashLog: () => void;
}

export interface SettingsRowVM {
  id: 'language' | 'private' | 'crash';
  label: string;
  value: string;
}

export interface SettingsSheetVM {
  title: string;
  personaLabel: string;
  personaValue: string;
  rows: SettingsRowVM[];
  closeLabel: string;
}

export interface SettingsSheetCommands {
  toggleLanguage(): void;
  togglePrivate(): void;
  shareCrashLog(): void;
  close(): void;
}

const PRIVATE_KEY = 'entry.private';

export function useSettingsSheet(deps: SettingsSheetDeps, onClose: () => void) {
  // The privacy switch lives in the store; a nonce re-reads it after a write.
  const [nonce, setNonce] = useState(0);

  // Re-read after a write so the sheet and the persona line agree with the store.
  const focus = useMemo(() => computeFocus(deps.focusItems(), deps.now()), [deps, nonce]);

  const vm = useMemo<SettingsSheetVM>(() => {
    const isPrivate = deps.settings.getBoolean(PRIVATE_KEY, false);
    const personaValue =
      focus.kind === 'focus'
        ? deps.t(`kind.${focus.focus}`)
        : deps.t(focus.reason === 'none' ? 'persona.empty' : 'persona.mixed');

    return {
      title: deps.t('settings.title'),
      personaLabel: deps.t('settings.persona'),
      personaValue,
      rows: [
        {
          id: 'language',
          label: deps.t('settings.languageLabel'),
          value: deps.locale === 'en' ? deps.t('settings.language.en') : deps.t('settings.language.fr'),
        },
        {
          id: 'private',
          label: deps.t('settings.private'),
          value: isPrivate ? deps.t('common.on') : deps.t('common.off'),
        },
        { id: 'crash', label: deps.t('settings.crashLog'), value: deps.t('settings.crashLogAction') },
      ],
      closeLabel: deps.t('common.close'),
    };
  }, [deps, focus, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  const commands = useMemo<SettingsSheetCommands>(
    () => ({
      toggleLanguage() {
        const next = deps.locale === 'en' ? 'fr' : 'en';
        deps.settings.set('ui.locale', next);
        deps.onLocale(next);
      },
      togglePrivate() {
        const current = deps.settings.getBoolean(PRIVATE_KEY, false);
        deps.settings.set(PRIVATE_KEY, String(!current));
        refresh();
      },
      shareCrashLog() {
        deps.onShareCrashLog();
      },
      close: onClose,
    }),
    [deps, onClose, refresh],
  );

  return { vm, commands };
}
