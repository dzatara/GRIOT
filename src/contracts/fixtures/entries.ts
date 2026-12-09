import type { EntriesVM } from '../entries';

export const entriesFull: EntriesVM = {
  title: 'Entries',
  searchPlaceholder: 'Search your days',
  cards: [
    { id: 'd1', dayLabel: 'Today', dateNumber: '7', monthLabel: 'DEC', createdTimeLabel: '8:02am', preview: 'Call Kofi about the studio quote, then the GRIOT deck.', kindLabels: ['Task', 'Idea'], hasAudio: true, itemCount: 4, media: [{ id: 'm1', kind: 'photo', width: 320, height: 180 }], moreMedia: 0, isToday: true, isFeature: true },
    { id: 'd2', dayLabel: 'Yesterday', dateNumber: '6', monthLabel: 'DEC', createdTimeLabel: '9:40pm', preview: 'Long day. Finished the deck and slept early.', kindLabels: ['Thought'], hasAudio: true, itemCount: 2, media: [], moreMedia: 0, isToday: false, isFeature: false },
    { id: 'd3', dayLabel: 'Saturday', dateNumber: '5', monthLabel: 'DEC', createdTimeLabel: '11:15pm', preview: 'Studio session, two hooks worth keeping.', kindLabels: ['Idea'], hasAudio: true, itemCount: 6, media: [{ id: 'm2', kind: 'photo', width: 160, height: 160 }, { id: 'm3', kind: 'photo', width: 160, height: 160 }], moreMedia: 0, isToday: false, isFeature: false },
    { id: 'd4', dayLabel: 'Friday', dateNumber: '4', monthLabel: 'DEC', createdTimeLabel: '7:05pm', preview: 'Spent 120 on the mic stand. Worth it.', kindLabels: ['Expense'], hasAudio: false, itemCount: 1, media: [], moreMedia: 0, isToday: false, isFeature: false },
    { id: 'd5', dayLabel: 'Thursday', dateNumber: '3', monthLabel: 'DEC', createdTimeLabel: '10:30pm', preview: 'Quiet day. Walked, read, no plan.', kindLabels: ['Note'], hasAudio: false, itemCount: 1, media: [], moreMedia: 0, isToday: false, isFeature: false },
    { id: 'd6', dayLabel: 'Wednesday', dateNumber: '2', monthLabel: 'DEC', createdTimeLabel: '6:12am', preview: 'Up early, wrote before the calls started.', kindLabels: ['Win'], hasAudio: false, itemCount: 3, media: [], moreMedia: 0, isToday: false, isFeature: false },
  ],
  emptyTitle: 'No entries yet',
  emptyBody: 'Your days appear here once you record one.',
  itemsLabel: '{{count}} items',
  photosLabel: '{{count}} photos',
  status: 'ready',
  hasMore: false,
  activeTab: 'days',
  daysTabLabel: 'Days',
  calendarTabLabel: 'Calendar',
  month: {
    label: 'December 2026',
    // A real December: 31 days, with a dot on the days that have entries.
    days: Array.from({ length: 31 }, (_, index) => {
      const day = index + 1;
      return {
        date: `2026-12-${String(day).padStart(2, '0')}`,
        day,
        hasEntries: day >= 2 && day <= 7,
      };
    }),
    selectedDate: '2026-12-07',
  },
  filterKind: null,
  filterLabel: 'Filter',
  exportLabel: 'Export',
};

export const entriesEmpty: EntriesVM = {
  ...entriesFull,
  cards: [],
  status: 'ready',
};
