import type { SettingsVM } from '../settings';

export const settingsFull: SettingsVM = {
  title: 'Settings',
  providersLabel: 'Transcription engine',
  providers: [
    {
      id: 'auto',
      label: 'Automatic',
      detail: 'Your endpoint if set, then the phone, then the bundled model',
      selected: true,
      available: true,
    },
    {
      id: 'own',
      label: 'Your own API',
      detail: 'Any OpenAI-compatible endpoint. Your key, your bill.',
      selected: false,
      available: false,
      reason: 'Add a URL, key and model',
    },
    {
      id: 'gemini',
      label: 'Gemini (free tier)',
      detail: 'Google AI Studio key. Free, and no card needed.',
      selected: false,
      available: false,
      reason: 'Add a free Gemini key',
    },
    {
      id: 'platform',
      label: 'Siri (iPhone)',
      detail: 'The phone’s own recogniser, offline. iPhone only.',
      selected: false,
      available: false,
      reason: 'Not on Android',
    },
    {
      id: 'bundled',
      label: 'On-device model only',
      detail: 'Never uses the network. Slower, larger install.',
      selected: false,
      available: false,
      reason: 'Not bundled in this build',
    },
  ],
  focusLabel: 'Your focus',
  focusValue: 'Work, family, and the studio',
  changeLabel: 'Change',
  emptyTitle: 'Nothing to configure yet',
  emptyBody: 'Settings appear once reminders and AI are set up.',
  status: 'ready',
  sections: [
    {
      id: 'reminders',
      title: 'Reminders',
      rows: [
        { id: 'morning', label: 'Morning check-in', valueLabel: '08:00' },
        { id: 'evening', label: 'Evening review', valueLabel: '20:30' },
        { id: 'quiet', label: 'Quiet hours', valueLabel: '22:00 – 07:00' },
      ],
    },
    {
      id: 'ai',
      title: 'AI and privacy',
      rows: [
        { id: 'level', label: 'Privacy level', valueLabel: 'Assisted' },
        { id: 'excluded', label: 'Excluded categories', valueLabel: 'Dreams, Expenses' },
        { id: 'activity', label: 'AI activity log', valueLabel: '3 entries' },
      ],
    },
    {
      id: 'appearance',
      title: 'Language and appearance',
      rows: [
        { id: 'language', label: 'Language', valueLabel: 'English' },
        { id: 'theme', label: 'Appearance', valueLabel: 'Match system' },
      ],
    },
    {
      id: 'data',
      title: 'Backup and app lock',
      rows: [
        { id: 'backup', label: 'Backup and export', valueLabel: 'Off' },
        { id: 'lock', label: 'App lock', valueLabel: 'Off' },
        { id: 'about', label: 'About', valueLabel: '0.1.0' },
      ],
    },
    {
      id: 'danger',
      title: 'Everything',
      rows: [{ id: 'delete', label: 'Delete everything', destructive: true }],
    },
  ],
};

export const settingsEmpty: SettingsVM = { ...settingsFull, sections: [] };
export const settingsError: SettingsVM = { ...settingsFull, status: 'error' };
export const settingsLoading: SettingsVM = { ...settingsFull, status: 'loading' };
