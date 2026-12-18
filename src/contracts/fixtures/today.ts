import type { TodayVM } from '../today';

export const todayEmpty: TodayVM = {
  dateLabel: 'Monday 7 December',
  greeting: 'Good morning',
  plan: [],
  log: [],
  anytime: [],
  activities: [],
  carried: [],
  carriedLabel: 'today.carried',
  activitiesLabel: 'Also today',
  nextCheckIn: { type: 'morning', timeLabel: '08:00' },
  emptyTitle: 'Nothing yet today',
  emptyBody: 'Your next check-in is at 08:00.',
  emptyAction: 'Start now',
  recordLabel: 'Record',
  isRefreshing: false,
};

export const todayFull: TodayVM = {
  dateLabel: 'Monday 7 December',
  greeting: 'Good morning',
  plan: [
    { id: 'p1', title: 'Call Kofi about the studio quote', kind: 'task', kindLabel: 'Task', status: 'planned', statusLabel: 'Planned', startLabel: '09:00', durationLabel: '30 min', lowConfidence: false, complete: false, reminder: false },
    { id: 'p2', title: 'Edit the GRIOT brand deck', kind: 'task', kindLabel: 'Task', status: 'done', statusLabel: 'Done', startLabel: '10:30', durationLabel: '2 h', lowConfidence: true, complete: true, reminder: false },
    { id: 'p3', title: 'Gym', kind: 'activity', kindLabel: 'Activity', status: 'skipped', statusLabel: 'Skipped', startLabel: '18:00', durationLabel: '1 h', lowConfidence: false, complete: false, reminder: false },
  ],
  log: [
    { id: 'l1', title: 'Kofi confirmed the quote at 11', kind: 'activity', kindLabel: 'Activity', status: 'done', statusLabel: 'Done', startLabel: '11:05', lowConfidence: false, complete: true, reminder: false },
    { id: 'l2', title: 'Idea: voice-first onboarding for the church app', kind: 'idea', kindLabel: 'Idea', status: 'done', statusLabel: 'Done', startLabel: '14:20', lowConfidence: true, complete: false, reminder: false },
  ],
  anytime: [
    { id: 'a1', title: 'Email the accountant', kind: 'task', kindLabel: 'Task', status: 'planned', statusLabel: 'Planned', lowConfidence: false, complete: false, reminder: false },
  ],
  activities: [],
  carried: [],
  carriedLabel: 'today.carried',
  activitiesLabel: 'Also today',
  nextCheckIn: { type: 'evening', timeLabel: '20:30' },
  emptyTitle: 'Nothing yet today',
  emptyBody: 'Your next check-in is at 20:30.',
  emptyAction: 'Start now',
  recordLabel: 'Record',
  isRefreshing: false,
};
