import { useCallback, useEffect, useMemo, useState } from 'react';

import { categoriseEntry } from '../../ai/organise/category';
import type { ItemStatus } from '../../contracts/common';
import type {
  NextCheckInVM,
  TimelineItemVM,
  TodayActivityVM,
  TodayCommands,
  TodayVM,
} from '../../contracts/today';
import type { EntriesRepo } from '../../data/repositories/entries';
import type { ItemsRepo } from '../../data/repositories/items';
import type { DaysRepo } from '../../data/repositories/days';
import type { ItemRecord } from '../../data/records';
import { planLogLinks, type LinkableItem } from './link';

/**
 * Today, as the screen sees it.
 *
 * Two things happen here that nothing else does:
 *
 * 1. **Plan vs log is decided by the entry, not by the item.** A morning check-in is a plan, an
 *    evening one is what happened; an item carries no opinion about which it is.
 * 2. **Log rows are linked to plan rows by `planned_item_id`** before the view-model is built, so
 *    "did the day match the plan" is answerable from data rather than by comparing strings in a screen.
 *
 * The hook returns `TodayVM` only — the rows, the link ids and the greeting logic stay inside.
 */

export interface TodayDeps {
  days: DaysRepo;
  entries: EntriesRepo;
  items: ItemsRepo;
  t: (key: string, params?: Record<string, string | number>) => string;
  now: () => number;
  todayISO: () => string;
  /** For the weekday/month names, which must not be hand-written per language. */
  locale: 'en' | 'fr';
  onStartCheckIn: (type: 'morning' | 'evening' | 'quick') => void;
  onOpenEntry: (entryId: string) => void;
}

export interface UseToday {
  vm: TodayVM;
  commands: TodayCommands;
}

const LOW_CONFIDENCE = 0.6;

/** "Next check-in 18:00" — shown only when there is one worth pointing at. */
const NEXT_CHECK_IN_HOURS = { morning: 7, evening: 19 } as const;

/**
 * A record's time as the user's own clock reads it.
 *
 * `formatTime` above works in minutes from midnight because item times are stored that way; an entry is
 * stored as an epoch, and dividing it by 86_400_000 gives UTC minutes. On this test device the timezone is
 * GMT, which hides the difference - on a phone in Lagos or London in summer the row would show the wrong
 * hour. Local getters, not arithmetic on the epoch.
 */
function localClock(epochMs: number): string {
  const at = new Date(epochMs);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** The extras the organiser stores beside an item: amount, currency, tags, source span. */
function hasTag(data: string | null, tag: string): boolean {
  if (!data) return false;
  try {
    const parsed = JSON.parse(data) as { tags?: unknown };
    return Array.isArray(parsed.tags) && parsed.tags.includes(tag);
  } catch {
    // Unreadable extras are not worth a crash on the main screen.
    return false;
  }
}

/** "Thu 17" in the active language, for the "carried from" line on a rolling task. */
function dayLabel(dateISO: string, locale: string): string {
  const date = new Date(`${dateISO}T12:00:00Z`);
  // Assembled from two formatters rather than one: a single {weekday, day} pattern is reordered by the
  // locale, and "From 17 Thu" is what the device showed.
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric' }).format(date);
  return `${weekday} ${day}`;
}

function greetingKey(hour: number): string {
  if (hour < 12) return 'today.greeting.morning';
  if (hour < 18) return 'today.greeting.afternoon';
  return 'today.greeting.evening';
}

function toLinkable(row: ItemRecord): LinkableItem {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    startMin: row.startMin,
    plannedItemId: row.plannedItemId,
  };
}

export function useToday(deps: TodayDeps): UseToday {
  const [nonce, setNonce] = useState(0);

  // Links are written once, when the data changes — not during render.
  useEffect(() => {
    const day = deps.days.byDate(deps.todayISO());
    if (!day) return;

    const entries = deps.entries.listByDay(day.id);
    const planned = entries
      .filter((entry) => entry.type === 'morning')
      .flatMap((entry) => deps.items.listByEntry(entry.id));
    const logged = entries
      .filter((entry) => entry.type !== 'morning')
      .flatMap((entry) => deps.items.listByEntry(entry.id));

    for (const link of planLogLinks(planned.map(toLinkable), logged.map(toLinkable))) {
      deps.items.linkToPlanned(link.logId, link.plannedId);
    }
  }, [deps, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  const snapshot = useMemo(() => {
    const timestamp = deps.now();
    const day = deps.days.byDate(deps.todayISO());
    const entries = day ? deps.entries.listByDay(day.id) : [];

    const planRows: ItemRecord[] = [];
    const logRows: ItemRecord[] = [];

    for (const entry of entries) {
      const rows = deps.items.listByEntry(entry.id);
      if (entry.type === 'morning') planRows.push(...rows);
      else logRows.push(...rows);
    }

    // The day's records, newest first. An entry whose words are still queued says so rather than
    // appearing blank; an entry that produced nothing still happened and still gets a row.
    const activities: TodayActivityVM[] = [...entries]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((entry) => {
        const words = (entry.transcript ?? entry.rawText ?? '').trim();
        const firstLine = words.split('\n')[0] ?? '';
        // What it is, not when it was recorded: the label under an entry names the kind of writing it holds.
        const category = categoriseEntry(words);
        return {
          id: entry.id,
          timeLabel: localClock(entry.createdAt),
          preview: firstLine.slice(0, 140),
          body: words,
          categoryLabel: deps.t(`kind.${category.kind}`),
          pending: words.length === 0,
        };
      });

    const toVM = (row: ItemRecord): TimelineItemVM => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      kindLabel: deps.t(`kind.${row.kind}`),
      status: row.status,
      statusLabel: deps.t(`status.${row.status}`),
      startLabel: row.startMin === null ? undefined : formatTime(row.startMin),
      durationLabel:
        row.durationMin === null || row.durationMin === 0
          ? undefined
          : deps.t('item.duration', { count: row.durationMin }),
      lowConfidence: row.confidence < LOW_CONFIDENCE,
      complete: row.status === 'done',
      reminder: hasTag(row.data, 'reminder'),
      importance: row.importance,
    });

    /** A carried task is the same row, told which day it came from and coloured for it. */
    const toCarriedVM = (row: ItemRecord & { dayDate: string }): TimelineItemVM => ({
      ...toVM(row),
      carriedFrom: dayLabel(row.dayDate, deps.locale),
    });

    const timed = (row: ItemRecord) => row.startMin !== null;

    const hour = new Date(timestamp).getHours();
    const nextType = hour < 12 ? 'evening' : 'morning';
    const next: NextCheckInVM = {
      type: nextType,
      timeLabel: deps.t('today.nextCheckIn', {
        time: formatTime(NEXT_CHECK_IN_HOURS[nextType] * 60),
      }),
    };

    // Open tasks from earlier days: the oldest promise first.
    const carried = deps.items.listOpenBefore(deps.todayISO()).map(toCarriedVM);

    return { planRows, logRows, toVM, toCarriedVM, carried, timed, hour, next, activities };
  }, [deps, nonce]);

  const vm = useMemo<TodayVM>(() => {
    const { planRows, logRows, toVM, carried, timed, hour, next, activities } = snapshot;

    const plan = planRows.filter(timed).sort((a, b) => (a.startMin ?? 0) - (b.startMin ?? 0)).map(toVM);
    const log = logRows.filter(timed).sort((a, b) => (a.startMin ?? 0) - (b.startMin ?? 0)).map(toVM);
    /*
     * "Today's tasks" is a claim about what the section holds, so it holds only tasks.
     *
     * It used to take every untimed item, which put notes and thoughts under a heading that called them tasks -
     * the row glyph gave it away on the phone: quote marks beneath the word TASKS. Anything that is not a task
     * is still shown, as the words of the check-in it came from, in the day's entries.
     */
    const anytime = [...planRows, ...logRows]
      .filter((row) => !timed(row) && row.kind === 'task')
      .map(toVM);

    return {
      // Intl, not a hand-built string: "Wednesday 9 December" must also be "mercredi 9 décembre".
      dateLabel: deps.t('today.dateLabel', {
        date: new Intl.DateTimeFormat(deps.locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }).format(new Date(`${deps.todayISO()}T12:00:00Z`)),
      }),
      greeting: deps.t(greetingKey(hour)),
      plan,
      log,
      carried,
      carriedLabel: deps.t('today.carried'),
      anytime,
      activities,
      activitiesLabel: deps.t('today.activities'),
      nextCheckIn: plan.length === 0 && log.length === 0 ? undefined : next,
      emptyTitle: deps.t('today.empty.title'),
      // The time is interpolated, not left as a placeholder: the empty state used to render the literal
      // braces on screen, which was visible the moment the day rolled over with nothing in it.
      emptyBody: deps.t('today.empty.body', {
        time: formatTime((next.type === 'evening' ? NEXT_CHECK_IN_HOURS.evening : NEXT_CHECK_IN_HOURS.morning) * 60),
      }),
      emptyAction: deps.t('today.empty.action'),
      recordLabel: deps.t('today.record'),
      isRefreshing: false,
    };
  }, [deps, snapshot]);

  const commands = useMemo<TodayCommands>(
    () => ({
      startCheckIn: (type) => deps.onStartCheckIn(type),
      setItemStatus: (id, status: ItemStatus) => {
        deps.items.setStatus(id, status);
        refresh();
      },
      deleteItem: (id: string) => {
        deps.items.remove(id);
        refresh();
      },
      openEntry: (entryId) => deps.onOpenEntry(entryId),
      refresh,
    }),
    [deps, refresh],
  );

  return { vm, commands };
}
