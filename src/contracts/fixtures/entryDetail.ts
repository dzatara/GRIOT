import type { EntryDetailVM } from '../entryDetail';

const t = (label: string) => ({ label });

export const entryDetailFull: EntryDetailVM = {
  id: 'e-2026-12-07',
  dateLabel: 'Sunday 7 December',
  title: 'The studio quote and a long walk',
  transcriptLabel: 'What you said',
  transcript:
    'Called Kofi about the studio quote, he confirmed it before lunch. Edited the GRIOT deck for an hour and stopped early. Walked to the market in the evening.',
  itemsLabel: 'Items',
  items: [
    {
      id: 'i1',
      title: 'Call Kofi about the studio quote',
      kind: 'task',
      kindLabel: 'Task',
      status: 'done',
      statusLabel: 'Done',
      startLabel: '09:00',
      lowConfidence: false,
      complete: true,
    reminder: false,
    },
    {
      id: 'i2',
      title: 'Edited the GRIOT deck',
      kind: 'activity',
      kindLabel: 'Activity',
      status: 'partial',
      statusLabel: 'Partly',
      startLabel: '10:30',
      lowConfidence: true,
      complete: false,
    reminder: false,
    },
  ],
  mediaLabel: 'Attached',
  media: [
    { id: 'm1', kind: 'audio', label: 'Recording 0:38' },
    { id: 'm2', kind: 'photo', label: '1 photo' },
  ],
  tagsLabel: 'Tags',
  tags: ['work', 'studio', 'walk'],
  playLabel: 'Play',
  pauseLabel: 'Pause',
  playing: false,
  exportLabel: 'Export',
  deleteLabel: 'Delete this entry',
  addPhotoLabel: 'Add a photo',
  emptyTitle: 'Nothing in this entry',
  emptyBody: 'The words and items for this day are gone, or were never saved.',
  status: 'ready',
};

export const entryDetailEmpty: EntryDetailVM = {
  ...entryDetailFull,
  transcript: '',
  items: [],
  media: [],
  tags: [],
};

export const entryDetailError: EntryDetailVM = { ...entryDetailFull, status: 'error' };

export const entryDetailLoading: EntryDetailVM = { ...entryDetailFull, status: 'loading' };

export { t as label };
