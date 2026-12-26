import type { CheckInVM } from '../checkin';

export const checkinReady: CheckInVM = {
  type: 'morning',
  phase: 'ready',
  prompt: "What's today's plan?",
  recordLabel: 'Record',
  stopLabel: 'Stop',
  typedPlaceholder: 'Write what is on your mind',
  submitLabel: 'Keep it',
  typeInsteadLabel: 'Type instead',
  processingLabel: 'Organising',
  savedLabel: 'Saved',
  draftLabel: 'Draft kept',
  resumeLabel: 'Resume',
  sheetTitle: 'Morning check-in',
  level: 0,
  elapsedLabel: '0:00',
  items: [],
  transcriptLabel: 'Your words',
  editingTranscript: false,
  editLabel: 'Edit',
  doneEditingLabel: 'Done',
  reRecordLabel: 'Record again',
  canSave: false,
};

export const checkinRecording: CheckInVM = { ...checkinReady, phase: 'recording', level: 0.62, elapsedLabel: '0:14' };

export const checkinReview: CheckInVM = {
  ...checkinReady,
  phase: 'review',
  elapsedLabel: '0:38',
  transcript:
    'Called Kofi about the studio quote and he wants the mix by Friday. Need to edit the brand deck before the ten thirty call, and I want to get to the gym in the evening.',
  canSave: true,
  items: [
    { id: 'i1', title: 'Call Kofi about the studio quote', kindLabel: 'Task', timeLabel: '09:00', lowConfidence: false },
    { id: 'i2', title: 'Edit the GRIOT brand deck', kindLabel: 'Task', timeLabel: '10:30', lowConfidence: true },
    { id: 'i3', title: 'Gym in the evening', kindLabel: 'Activity', timeLabel: '18:00', lowConfidence: false },
  ],
};
