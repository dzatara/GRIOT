import type { EntriesVM } from '../entries';

export const entriesFull: EntriesVM = {
  title: 'Entries',
  searchPlaceholder: 'Search your days',
  cards: [
    { id: 'd1', dayLabel: 'Today', dateLabel: '7', preview: 'Call Kofi about the studio quote before lunch, then the GRIOT brand deck.', kindLabels: ['Task', 'Idea'], hasAudio: true, itemCount: 4, media: [{ id: 'm1', kind: 'photo', width: 320, height: 180 }], moreMedia: 0, isToday: true },
    { id: 'd2', dayLabel: 'Yesterday', dateLabel: '6', preview: 'Long day. Finished the deck and finally slept early.', kindLabels: ['Thought'], hasAudio: false, itemCount: 2, media: [], moreMedia: 0, isToday: false },
    { id: 'd3', dayLabel: 'Saturday', dateLabel: '5', preview: 'Studio session, two hooks worth keeping. The second one wants a slower tempo, try 84.', kindLabels: ['Idea'], hasAudio: true, itemCount: 6, media: [{ id: 'm2', kind: 'photo', width: 160, height: 160 }, { id: 'm3', kind: 'photo', width: 160, height: 160 }], moreMedia: 0, isToday: false },
    { id: 'd4', dayLabel: 'Friday', dateLabel: '4', preview: 'Spent 120 on the mic stand. Worth it.', kindLabels: ['Expense'], hasAudio: false, itemCount: 1, media: [], moreMedia: 0, isToday: false },
    { id: 'd5', dayLabel: 'Thursday', dateLabel: '3', preview: 'Quiet day. Walked, read, no plan.', kindLabels: ['Note'], hasAudio: false, itemCount: 1, media: [], moreMedia: 0, isToday: false },
  ],
  emptyTitle: 'No entries yet',
  emptyBody: 'Your days appear here once you record one.',
  itemsLabel: '{{count}} items',
  photosLabel: '{{count}} photos',
  status: 'ready',
  hasMore: false,
};

export const entriesEmpty: EntriesVM = {
  ...entriesFull,
  cards: [],
  status: 'ready',
};
