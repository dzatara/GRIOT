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

export interface SettingsVM {
  title: string;
  sections: SettingsSectionVM[];
  /** The persona line the brief asks for, shown above the sections. */
  focusLabel: string;
  focusValue: string;
  changeLabel: string;
  emptyTitle: string;
  emptyBody: string;
  status: 'loading' | 'ready' | 'error';
}

export interface SettingsCommands {
  openRow(id: string): void;
  changeFocus(): void;
  retry(): void;
}
