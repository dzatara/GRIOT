import type { ReviewVM } from '../review';

export const reviewFull: ReviewVM = {
  title: 'Review',
  transcriptLabel: 'What you said',
  transcript: 'So today I need to call Kofi about the studio quote before lunch, then finish the GRIOT brand deck, and gym in the evening if I have energy.',
  transcriptEdited: false,
  itemsLabel: 'Items',
  rows: [
    { id: 'r1', title: 'Edit the GRIOT brand deck', kind: 'task', kindLabel: 'Task', startLabel: '10:30', durationLabel: '2 h', lowConfidence: true, editing: false },
    { id: 'r2', title: 'Call Kofi about the studio quote', kind: 'task', kindLabel: 'Task', startLabel: '09:00', durationLabel: '30 min', lowConfidence: false, editing: false },
    { id: 'r3', title: 'Gym', kind: 'activity', kindLabel: 'Activity', startLabel: '18:00', durationLabel: '1 h', lowConfidence: false, editing: false },
  ],
  saveLabel: 'Save',
  editLaterLabel: 'Edit later',
  emptyTitle: 'Nothing to review',
  emptyBody: 'Speak or type to add something.',
  autoSaveSeconds: 10,
  status: 'ready',
};

export const reviewError: ReviewVM = {
  ...reviewFull,
  status: 'error',
  rows: [],
  errorTitle: 'Could not organise this',
  errorBody: 'Your words are saved. Try again when you are ready.',
};
