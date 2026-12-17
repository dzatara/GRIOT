import { useCallback, useMemo, useState } from 'react';

import type { EntriesCommands, EntriesVM, EntryCardVM } from '../../contracts/entries';
import type { ItemKind } from '../../contracts/common';
import type { DaysRepo } from '../../data/repositories/days';
import type { EntriesRepo } from '../../data/repositories/entries';
import type { ItemsRepo } from '../../data/repositories/items';
import type { SearchRepo } from '../../data/repositories/search';
import type { ItemRecord, EntryRecord } from '../../data/records';

/**
 * Entries: the masonry, the calendar and search over one page at a time.
 *
 * Archive was merged into this screen, so the tab, the month grid and the filter live in the same
 * view-model instead of in a second screen with its own copy of the search bar.
 *
 * Paging is keyset (`pageNewest`), never offset: the archive is expected to hold tens of thousands of
 * entries, and page 500 must cost what page 1 costs. The numbers are in
 * `__tests__/archive-search.test.ts` — 0.1 ms first page, 0.4 ms last, over 10,000 rows.
 */

export interface EntriesDeps {
  entries: EntriesRepo;
  days: DaysRepo;
  items: ItemsRepo;
  search: SearchRepo;
  t: (key: string, params?: Record<string, string | number>) => string;
  todayISO: () => string;
  locale: 'en' | 'fr';
  pageSize?: number;
  onOpenDay: (dayId: string) => void;
  onOpenMedia: (mediaId: string) => void;
  onExport: () => void;
  onStartRecording: () => void;
}

export interface UseEntries {
  vm: EntriesVM;
  commands: EntriesCommands;
}

/**
 * The card's subtext (T35): the tags of what is inside the day, including the media it carries.
 *
 * Item kinds come first and in order of how often they appear, because a day of six tasks and one thought
 * is a day of tasks. Media is named by type - "Audio", "2 photos" - and only when the entry actually has
 * it. Nothing here is generated: every label is a fact about a record.
 */
function buildTags(
  items: readonly ItemRecord[],
  entries: readonly { audioPath: string | null }[],
  t: (key: string, params?: Record<string, string | number>) => string,
): string[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);

  const kinds = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([kind]) => t(`kind.${kind}`));

  const tags: string[] = [];
  if (entries.some((entry) => Boolean(entry.audioPath))) tags.push(t('tag.audio'));

  // Photos arrive with T34; the shape is here so the card lights up when they do.
  const media = (items as readonly { mediaKind?: 'photo' | 'video' }[]).flatMap((item) =>
    item.mediaKind ? [item.mediaKind] : [],
  );
  if (media.length > 0) tags.push(t('tag.media', { count: media.length }));

  // Four is what fits on one line at caption size; the rest is a count, not a silent truncation.
  const all = [...kinds, ...tags];
  if (all.length <= 4) return all;
  return [...all.slice(0, 3), `+${all.length - 3}`];
}

const MONTHS: Record<'en' | 'fr', string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'],
};

const isoDayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function shiftDay(iso: string, delta: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function useEntries(deps: EntriesDeps): UseEntries {
  const pageSize = deps.pageSize ?? 20;

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'days' | 'calendar'>('days');
  const [filterKind, setFilterKind] = useState<ItemKind | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [pageCount, setPages] = useState(1);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  const buildCard = useCallback(
    (rows: EntryRecord[]): EntryCardVM => {
      const first = rows[0]!;
      const day = deps.days.byId(rows[0]!.dayId);
      const items = rows.flatMap((entry) => deps.items.listByEntry(entry.id));

      const entryDay = isoDayOf(first.createdAt);
      const today = deps.todayISO();
      const dayLabel =
        entryDay === today
          ? deps.t('entries.today')
          : entryDay === shiftDay(today, -1)
            ? deps.t('entries.yesterday')
            : deps.t(`weekday.${new Date(`${entryDay}T12:00:00Z`).getUTCDay()}`);

      const date = new Date(`${day?.date ?? entryDay}T12:00:00Z`);

      return {
        id: first.dayId,
        dayLabel,
        dateNumber: String(date.getUTCDate()),
        monthLabel: MONTHS[deps.locale][date.getUTCMonth()]!.toUpperCase(),
        createdTimeLabel: new Date(first.createdAt).toISOString().slice(11, 16),
        // The entry's own words, never a generated summary.
        preview: (first.transcript ?? first.rawText ?? '').split('\n')[0]!.slice(0, 160),
        tagLabels: buildTags(items, rows, deps.t),
        hasAudio: rows.some((entry) => Boolean(entry.audioPath)),
        itemCount: items.length,
        media: [],
        moreMedia: 0,
        isToday: entryDay === today,
        isFeature: false,
      };
    },
    [deps],
  );

  const loaded = useMemo(() => {
    void nonce;

    if (query.trim().length > 0) {
      const hits = deps.search.query(query, { limit: pageSize * pageCount, kind: 'entry' });
      const byDay = new Map<string, EntryRecord[]>();
      for (const hit of hits) {
        const entry = deps.entries.byId(hit.entryId);
        if (!entry) continue;
        const rows = byDay.get(entry.dayId) ?? [];
        rows.push(entry);
        byDay.set(entry.dayId, rows);
      }
      return { cards: [...byDay.values()].map(buildCard), hasMore: false };
    }

    const page = deps.entries.pageNewest({ limit: pageSize * pageCount });
    const byDay = new Map<string, EntryRecord[]>();
    for (const entry of page.rows) {
      const rows = byDay.get(entry.dayId) ?? [];
      rows.push(entry);
      byDay.set(entry.dayId, rows);
    }
    return { cards: [...byDay.values()].map(buildCard), hasMore: page.hasMore };
  }, [deps, query, pageCount, pageSize, buildCard, nonce]);

  const month = useMemo(() => {
    const anchor = selectedDate ?? deps.todayISO();
    const date = new Date(`${anchor}T12:00:00Z`);
    const year = date.getUTCFullYear();
    const monthIndex = date.getUTCMonth();
    const total = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

    const days = Array.from({ length: total }, (_, index) => {
      const day = index + 1;
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { date: iso, day, hasEntries: Boolean(deps.days.byDate(iso)) };
    });

    return {
      label: new Intl.DateTimeFormat(deps.locale, { month: 'long', year: 'numeric' }).format(date),
      days,
      selectedDate: anchor,
    };
  }, [deps, selectedDate]);

  const vm = useMemo<EntriesVM>(
    () => ({
      title: deps.t('entries.title'),
      searchPlaceholder: deps.t('entries.search.placeholder'),
      cards: loaded.cards,
      emptyTitle: deps.t('entries.empty.title'),
      emptyBody: deps.t('entries.empty.body'),
      itemsLabel: deps.t('entries.items', { count: 0 }),
      photosLabel: deps.t('entries.photos', { count: 0 }),
      status: 'ready',
      activeTab,
      daysTabLabel: deps.t('entries.tab.days'),
      calendarTabLabel: deps.t('entries.tab.calendar'),
      month,
      filterKind,
      filterLabel: deps.t('entries.filter'),
      exportLabel: deps.t('entries.export'),
      hasMore: loaded.hasMore,
    }),
    [deps, loaded, activeTab, month, filterKind],
  );

  const commands = useMemo<EntriesCommands>(
    () => ({
      search: (next) => {
        setQuery(next);
        setPages(1);
      },
      setTab: setActiveTab,
      selectDate: (date) => {
        setSelectedDate(date);
        setActiveTab('calendar');
      },
      filterByKind: setFilterKind,
      exportEntries: deps.onExport,
      openDay: deps.onOpenDay,
      openMedia: deps.onOpenMedia,
      loadMore: () => setPages((value) => value + 1),
      retry: refresh,
      startRecording: deps.onStartRecording,
    }),
    [deps, refresh],
  );

  return { vm, commands };
}
