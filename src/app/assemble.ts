import type { SqliteLike } from '../data/migrate';
import type { AiLogEntry } from '../data/repositories/aiLog';
import type { CheckInType, ItemKind } from '../contracts/common';
import { mayUseRemote, type AiLevel } from '../features/settings/policy';
import { createAiLogRepo } from '../data/repositories/aiLog';
import { createDaysRepo } from '../data/repositories/days';
import { createEntriesRepo } from '../data/repositories/entries';
import { createItemsRepo } from '../data/repositories/items';
import { createMediaRepo } from '../data/repositories/media';
import type { AttachResult } from '../features/media/attachPhoto';
import { createJobsRepo } from '../data/repositories/jobs';
import { createSearchRepo } from '../data/repositories/search';
import { createSettingsRepo } from '../data/repositories/settings';
import { runOrganiseJobs } from '../jobs/organiseWorker';
import { buildOrganiseChain, type OrganiseContext } from '../ai/organise/registry';
import { createBasicEngine } from '../ai/organise/basicEngine';
import type { CheckInDeps } from '../features/checkin/useCheckIn';
import type { TodayDeps } from '../features/today/useToday';
import type { EntriesDeps } from '../features/entries/useEntries';
import type { RecorderPort, TranscriberPort } from '../features/checkin/ports';

/**
 * Where the separately proven pieces finally meet.
 *
 * Each layer was tested on its own: the recorder against a phone, the engine against a golden set, the
 * queue against SQLite, the hooks against fakes. This module only connects — it takes a database handle
 * and a few ports and returns exactly the deps the hooks declare. Because it decides nothing, it can be
 * tested by running a real check-in through it.
 */

export interface AssembledDeps {
  /** Per check-in type, because the type is part of what the sheet says and stores. */
  checkIn(type: CheckInType): CheckInDeps;
  today: TodayDeps;
  entries: EntriesDeps;
  /**
   * The detail screen's read (T36): one entry, the items derived from it, and its day. Exposed as the
   * repositories plus the translator, because the hook takes them as dependencies rather than importing the
   * graph itself.
   */
  entryDetail: {
    entries: ReturnType<typeof createEntriesRepo>;
    items: ReturnType<typeof createItemsRepo>;
    days: ReturnType<typeof createDaysRepo>;
    t: TodayDeps['t'];
    locale: TodayDeps['locale'];
    /** Photos on an entry, and the two functions that attach and resolve them. */
    media: ReturnType<typeof createMediaRepo>;
    addPhoto: (entryId: string, source: 'library' | 'camera') => Promise<AttachResult>;
    mediaUri: (relPath: string) => string;
  };
  /**
   * The task properties sheet (T32). The adapters turn the repository's general `setProperties` into the four
   * narrow commands the sheet needs, and resolve "today + 1" to a day id so the screen never sees one.
   */
  editTask: EditTaskDepsOut;
  /**
   * Empties the journal - rows and recordings - and resolves with the number of audio paths that survived.
   * Optional so the graph stays constructible in tests that never erase; the settings sheet refuses to
   * promise a deletion it has no way to perform.
   */
  eraseJournal?: () => Promise<number>;
  /** Runs the queue once; the check-in flow calls this while the user is looking at the sheet. */
  runQueue(): Promise<{ offline: boolean }>;
  /** The AI activity screen's rows. */
  activity(limit?: number): AiLogEntry[];
  /** Settings rows: the first-run gate and the user's chosen AI level both live here. */
  settings: ReturnType<typeof createSettingsRepo>;
}

/** The hook's own dependency shape, named here so the assembled graph and the hook cannot drift apart. */
export type EditTaskDepsOut = import('../features/editTask/useEditTask').EditTaskDeps;

/** Calendar arithmetic on an ISO date, done in UTC so a timezone cannot shift the day. */
function addDays(dateISO: string, days: number): string {
  const base = new Date(`${dateISO}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export interface AssemblyOptions {
  db: SqliteLike;
  t: (key: string, params?: Record<string, string | number>) => string;
  locale: 'en' | 'fr';
  now: () => number;
  todayISO: () => string;
  recorder: RecorderPort;
  transcriber: TranscriberPort;
  /** Whether a request could leave the device at all. */
  isOnline: () => boolean;
  level: AiLevel;
  excludedKinds: ItemKind[];
  organiser?: OrganiseContext;
  onOpenDay: (dayId: string) => void;
  onOpenMedia: (mediaId: string) => void;
  onExport: () => void;
  /** Attaches a photo; the native half lives in the shell. */
  addPhoto?: (entryId: string, source: 'library' | 'camera') => Promise<AttachResult>;
  /** Sharing the instance the shell built keeps one repo over one database. */
  media?: ReturnType<typeof createMediaRepo>;
  /** Resolves a stored photo path for <Image>. */
  mediaUri?: (relPath: string) => string;
  onStartRecording: () => void;  eraseJournal?: () => Promise<number>;
}

export function assemble(options: AssemblyOptions): AssembledDeps {
  const { db } = options;
  const deps = {
    now: options.now,
    newId: () => `id-${options.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  };

  const days = createDaysRepo(db, deps);
  const entries = createEntriesRepo(db, deps);
  const items = createItemsRepo(db, deps);
  const jobs = createJobsRepo(db, deps);
  const media = options.media ?? createMediaRepo(db, deps);
  const aiLog = createAiLogRepo(db, deps);
  const search = createSearchRepo(db);
  const settings = createSettingsRepo(db, deps);

  const { chain } = buildOrganiseChain({
    provider: options.organiser?.provider ?? 'auto',
    endpoint: options.organiser?.endpoint,
    proxy: options.organiser?.proxy,
    fetchImpl: options.organiser?.fetchImpl,
    // The queue owns retries; the engine only reports why it failed.
    onRetry: () => undefined,
  });

  const runQueue = async () => {
    const report = await runOrganiseJobs({
      jobs,
      entries,
      items,
      aiLog,
      chain,
      basic: createBasicEngine(),
      isOnline: options.isOnline,
      now: options.now,
      locale: options.locale,
      cloudCapPerDay: settings.getNumber('ai.cloudCapPerDay', 2),
      // T23's rule, through the assembly rather than beside it: no path reaches the worker without it.
      mayUseRemote: (localKinds) =>
        mayUseRemote({
          level: options.level,
          privateEntry: settings.getBoolean('entry.private', false),
          excludedKinds: options.excludedKinds,
          localKinds,
        }).allow,
    });
    return { offline: report.offline };
  };

  const today: TodayDeps = {
    days,
    entries,
    items,
    t: options.t,
    now: options.now,
    todayISO: options.todayISO,
    locale: options.locale,
    onStartCheckIn: options.onStartRecording,
    onOpenEntry: options.onOpenDay,
  };

  const entriesDeps: EntriesDeps = {
    entries,
    days,
    items,
    search,
    t: options.t,
    todayISO: options.todayISO,
    locale: options.locale,
    onOpenDay: options.onOpenDay,
    onOpenMedia: options.onOpenMedia,
    onExport: options.onExport,
    onStartRecording: options.onStartRecording,
  };

  const editTask: EditTaskDepsOut = {
    items: {
      byId: (id) => items.byId(id),
      setImportance: (id, value) => {
        items.setProperties(id, { importance: value === 0 ? 0 : value >= 2 ? 2 : 1 });
      },
      setDuration: (id, minutes) => {
        items.setProperties(id, { durationMin: minutes });
      },
      setTags: (id, tags) => {
        items.setProperties(id, { tags });
      },
      moveToDay: (id, offsetDays) => {
        // "Tomorrow" is a date, and dates are how days are found. The sheet asks for an offset because a
        // screen that computes calendar arithmetic is a screen that will get it wrong once.
        const target = addDays(options.todayISO(), offsetDays);
        const day = days.getOrCreate(target);
        items.setProperties(id, { dayId: day.id });
      },
    },
    tagList: (item) => {
      if (!item.data) return [];
      try {
        const parsed = JSON.parse(item.data) as { tags?: unknown };
        return Array.isArray(parsed.tags) ? parsed.tags.filter((tag): tag is string => typeof tag === 'string') : [];
      } catch {
        return [];
      }
    },
    t: options.t,
  };

  return {
    settings,
    entryDetail: {
      entries,
      items,
      days,
      t: options.t,
      locale: options.locale,
      media,
      // Attaching is optional in the graph for the same reason erasing is: a test harness has no camera.
      addPhoto:
        options.addPhoto ??
        (async () => ({ ok: false as const, reason: 'failed' as const, message: 'photo attach is not wired' })),
      mediaUri: options.mediaUri ?? ((relPath: string) => relPath),
    },
    editTask,
    checkIn: (type) => ({
      type,
      recorder: options.recorder,
      transcriber: options.transcriber,
      organiser: { runOnce: runQueue },
      days,
      entries,
      items,
      jobs,
      t: options.t,
      now: options.now,
      todayISO: options.todayISO,
    }),
    today,
    entries: entriesDeps,
    eraseJournal: options.eraseJournal,
    runQueue,
    activity: (limit) => aiLog.list(limit),
  };
}
