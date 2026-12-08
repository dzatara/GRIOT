import type { ArchiveVM } from '../archive';

export const archiveFull: ArchiveVM = {
  title: 'Archive',
  listTabLabel: 'List',
  calendarTabLabel: 'Calendar',
  searchPlaceholder: 'Search your days',
  rows: [
    { id: 'e1', dateLabel: 'Today', firstLine: 'Call Kofi about the studio quote before lunch…', kindLabels: ['Task', 'Activity'] },
    { id: 'e2', dateLabel: 'Yesterday', firstLine: 'Long day. Finished the deck and finally slept early.', kindLabels: ['Thought', 'Win'] },
    { id: 'e3', dateLabel: 'Saturday', firstLine: 'Studio session, two hooks worth keeping.', kindLabels: ['Idea'] },
  ],
  emptyTitle: 'No entries yet',
  emptyBody: 'Your days appear here once you record one.',
  activeTab: 'list',
  status: 'ready',
  hasMore: false,
};

export const archiveEmpty: ArchiveVM = { ...archiveFull, rows: [], emptyTitle: 'No entries yet', emptyBody: 'Your days appear here once you record one.' };
