export interface SettingsRowVM {
  id: string;
  label: string;
  /** Current value shown on the right, e.g. "08:00", "English", "On". */
  valueLabel?: string;
  /** Destructive rows get the recording colour and never a value. */
  destructive?: boolean;
}

export interface SettingsSectionVM {
  id: string;
  title: string;
  rows: SettingsRowVM[];
}

export type ProviderId = 'auto' | 'own' | 'gemini' | 'platform' | 'bundled';

/**
 * One transcription engine the user can pick. `available` is separate from `selected` on purpose:
 * a row that exists but cannot run here must say why, or the screen is a lie with a radio button.
 */
export interface ProviderOptionVM {
  id: ProviderId;
  label: string;
  detail: string;
  selected: boolean;
  available: boolean;
  reason?: string;
}

export interface SettingsVM {
  title: string;
  sections: SettingsSectionVM[];
  /** The persona line the brief asks for, shown above the sections. */
  /** Where transcription runs. Rendered as options, not as a hidden default. */
  providersLabel: string;
  providers: ProviderOptionVM[];
  focusLabel: string;
  focusValue: string;
  changeLabel: string;
  emptyTitle: string;
  emptyBody: string;
  status: 'loading' | 'ready' | 'error';
}

export interface SettingsCommands {
  selectProvider(id: ProviderId): void;
  configureProvider(id: ProviderId): void;
  openRow(id: string): void;
  changeFocus(): void;
  retry(): void;
}
