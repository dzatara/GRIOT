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
  /**
   * Empties the journal: rows and recordings. Resolves with the number of audio paths that could not be
   * removed, so the sheet can say so instead of claiming a clean sweep it cannot verify.
   */
  onErase: () => Promise<number>;
}

export interface SettingsRowVM {
  id: 'language' | 'private' | 'crash' | 'erase';
  label: string;
  value: string;
  /** Destructive rows are drawn in the recording colour and have no value to show. */
  destructive?: boolean;
}

export interface SettingsEraseVM {
  stage: 'closed' | 'confirm' | 'done' | 'failed';
  rowLabel: string;
  title: string;
  body: string;
  hint: string;
  /** The word that has to be typed. A button alone is too easy to hit by accident. */
  word: string;
  typed: string;
  ready: boolean;
  actionLabel: string;
  cancelLabel: string;
  doneLabel: string;
  failureLabel?: string;
}

export interface SettingsSheetVM {
  title: string;
  personaLabel: string;
  personaValue: string;
  rows: SettingsRowVM[];
  closeLabel: string;
  erase: SettingsEraseVM;
}

export interface SettingsSheetCommands {
  toggleLanguage(): void;
  togglePrivate(): void;
  shareCrashLog(): void;
  /** Opens the confirmation. Nothing is deleted until the word is typed and the button pressed. */
  openErase(): void;
  closeErase(): void;
  setEraseText(text: string): void;
  erase(): void;
  close(): void;
}

const PRIVATE_KEY = 'entry.private';

/** What has to be typed. Not a tap target that can be answered by reflex. */
const ERASE_WORD = 'ERASE';

export function useSettingsSheet(deps: SettingsSheetDeps, onClose: () => void) {
  // The privacy switch lives in the store; a nonce re-reads it after a write.
  const [nonce, setNonce] = useState(0);
  const [eraseStage, setEraseStage] = useState<SettingsEraseVM['stage']>('closed');
  const [eraseText, setEraseText] = useState('');
  const [eraseLeftovers, setEraseLeftovers] = useState<number | null>(null);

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
        {
          id: 'erase',
          label: deps.t('settings.erase.row'),
          value: '',
          destructive: true,
        },
      ],
      closeLabel: deps.t('common.close'),
      erase: {
        stage: eraseStage,
        rowLabel: deps.t('settings.erase.row'),
        title: deps.t('settings.erase.title'),
        body: deps.t('settings.erase.body'),
        hint: deps.t('settings.erase.confirm', { word: ERASE_WORD }),
        word: ERASE_WORD,
        typed: eraseText,
        ready: eraseText.trim().toUpperCase() === ERASE_WORD,
        actionLabel: deps.t('settings.erase.action'),
        cancelLabel: deps.t('common.cancel'),
        doneLabel: deps.t('settings.erase.done'),
        failureLabel:
          eraseLeftovers === null
            ? undefined
            : deps.t('settings.erase.failed', { count: eraseLeftovers }),
      },
    };
  }, [deps, focus, nonce, eraseStage, eraseText, eraseLeftovers]);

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
      openErase() {
        setEraseText('');
        setEraseLeftovers(null);
        setEraseStage('confirm');
      },
      closeErase() {
        setEraseText('');
        setEraseLeftovers(null);
        setEraseStage('closed');
      },
      setEraseText(text) {
        setEraseText(text);
      },
      erase() {
        // Guarded here as well as in the button: a disabled press is a promise, not a lock.
        if (eraseText.trim().toUpperCase() !== ERASE_WORD) return;
        void (async () => {
          try {
            const leftovers = await deps.onErase();
            setEraseLeftovers(leftovers);
            setEraseStage(leftovers === 0 ? 'done' : 'failed');
          } catch {
            // A failure that leaves the journal in place must say so; silence here would look like success.
            setEraseLeftovers(1);
            setEraseStage('failed');
          }
        })();
      },
      close: onClose,
    }),
    [deps, onClose, refresh, eraseText],
  );

  return { vm, commands };
}
