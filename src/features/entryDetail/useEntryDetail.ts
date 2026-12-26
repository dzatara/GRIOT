import { useCallback, useMemo, useState } from 'react';

import type { EntryDetailCommands, EntryDetailVM, EntryMediaVM } from '../../contracts/entryDetail';
import type { TimelineItemVM } from '../../contracts/today';
import type { DaysRepo } from '../../data/repositories/days';
import type { EntriesRepo } from '../../data/repositories/entries';
import type { ItemsRepo } from '../../data/repositories/items';
import type { MediaRepo } from '../../data/repositories/media';
import type { AttachResult } from '../media/attachPhoto';
import type { EntryRecord, ItemRecord } from '../../data/records';

/**
 * One entry, opened (T36).
 *
 * The screen existed with a fixture and no way to reach it: tapping an entry did nothing anywhere in the
 * app. This is the read it was missing — the entry's own words, the items derived from them, the media it
 * carries, and the three actions the screen offers (play, export, delete) wired to something real.
 *
 * The audio player and the share/return callbacks arrive as dependencies, so this hook has no native
 * imports and can be tested against a real database without a device.
 */

export interface EntryDetailDeps {
  entries: EntriesRepo;
  items: ItemsRepo;
  days: DaysRepo;
  t: (key: string, params?: Record<string, string | number>) => string;
  locale: 'en' | 'fr';
  entryId: string;
  /** Plays a local file. Injected so the hook does not import the native player. */
  play: (uri: string) => void;
  pause: () => void;
  /** Shares the entry as text. Returns nothing; the share sheet is the UI. */
  exportEntry: (entry: EntryRecord, items: ItemRecord[]) => void;
  /** Called after the entry is removed, so the shell can go back. */
  onRemoved: () => void;
  /** Photos attached to this entry. */
  media: MediaRepo;
  /** Attaches a photo, resolving the stored files. Injected so the hook imports no native module. */
  attachPhoto: (entryId: string, source: 'library' | 'camera') => Promise<AttachResult>;
  /** Turns a stored relative path into something an <Image> can load. */
  mediaUri: (relPath: string) => string;
}

const LOW_CONFIDENCE = 0.6;

export interface UseEntryDetail {
  vm: EntryDetailVM;
  commands: EntryDetailCommands;
}

/** Extras travel as JSON beside the item; a reminder is a tag in there. */
function hasTag(data: string | null, tag: string): boolean {
  if (!data) return false;
  try {
    const parsed = JSON.parse(data) as { tags?: unknown };
    return Array.isArray(parsed.tags) && parsed.tags.includes(tag);
  } catch {
    return false;
  }
}

function toItemVM(row: ItemRecord, t: EntryDetailDeps['t']): TimelineItemVM {
  const minutes = row.startMin;
  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
    kindLabel: t(`kind.${row.kind}`),
    status: row.status,
    statusLabel: t(`status.${row.status}`),
    startLabel:
      minutes === null || minutes === undefined
        ? undefined
        : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
    durationLabel: row.durationMin ? t('item.duration', { count: row.durationMin }) : undefined,
    lowConfidence: row.confidence < LOW_CONFIDENCE,
    complete: row.status === 'done',
    reminder: hasTag(row.data, 'reminder'),
  };
}

export function useEntryDetail(deps: EntryDetailDeps): UseEntryDetail {
  const [playing, setPlaying] = useState(false);
  const [nonce, setNonce] = useState(0);

  const entry = useMemo(() => deps.entries.byId(deps.entryId), [deps.entries, deps.entryId, nonce]);
  const rows = useMemo(
    () => (entry ? deps.items.listByEntry(entry.id) : []),
    [deps.items, entry, nonce],
  );

  const vm = useMemo<EntryDetailVM>(() => {
    const labels = {
      transcriptLabel: deps.t('detail.transcript'),
      itemsLabel: deps.t('detail.items'),
      mediaLabel: deps.t('detail.media'),
      tagsLabel: deps.t('detail.tags'),
      playLabel: deps.t('detail.play'),
      pauseLabel: deps.t('detail.pause'),
      exportLabel: deps.t('detail.export'),
      addPhotoLabel: deps.t('detail.addPhoto'),
      deleteLabel: deps.t('detail.delete'),
      emptyTitle: deps.t('detail.empty.title'),
      emptyBody: deps.t('detail.empty.body'),
    };

    if (!entry) {
      return {
        id: deps.entryId,
        dateLabel: '',
        title: deps.t('detail.empty.title'),
        transcript: '',
        items: [],
        media: [],
        tags: [],
        playing: false,
        status: 'error',
        ...labels,
      };
    }

    const words = (entry.transcript ?? entry.rawText ?? '').trim();
    const day = deps.days.byId(entry.dayId);

    const media: EntryMediaVM[] = [];
    if (entry.audioPath) {
      media.push({ id: `${entry.id}-audio`, kind: 'audio', label: deps.t('detail.recording') });
    }
    // Photos after the recording: the words and the voice came first, the pictures are what was added.
    for (const photo of deps.media.listByEntry(entry.id)) {
      media.push({
        id: photo.id,
        kind: 'photo',
        label: deps.t('detail.photo'),
        uri: deps.mediaUri(photo.thumbRelPath),
      });
    }

    return {
      id: entry.id,
      dateLabel: day
        ? new Intl.DateTimeFormat(deps.locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(new Date(`${day.date}T12:00:00Z`))
        : '',
      title: deps.t(`checkin.${entry.type}.title`),
      // The recording is the record: an entry with no words yet says so rather than showing a blank box.
      transcript: words.length > 0 ? words : deps.t('detail.pending'),
      items: rows.map((row) => toItemVM(row, deps.t)),
      media,
      tags: [...new Set(rows.map((row) => deps.t(`kind.${row.kind}`)))],
      playing,
      status: photoError ? 'error' : 'ready',
      ...labels,
    };
  }, [deps, entry, rows, playing]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);
  const [photoError, setPhotoError] = useState<string | undefined>(undefined);

  const commands = useMemo<EntryDetailCommands>(
    () => ({
      addPhoto(source) {
        void (async () => {
          if (!entry) return;
          const result = await deps.attachPhoto(entry.id, source);
          // A cancelled picker is not a failure; anything else must reach the person, and the screen shows
          // this through the same error channel as a failed read.
          if (result.ok) refresh();
          else if (result.reason === 'failed') setPhotoError(result.message);
        })();
      },
      play() {
        if (!entry?.audioPath) return;
        deps.play(entry.audioPath);
        setPlaying(true);
      },
      pause() {
        deps.pause();
        setPlaying(false);
      },
      exportEntry() {
        if (entry) deps.exportEntry(entry, rows);
      },
      remove() {
        if (!entry) return;
        // Soft, like every other delete here: the words stay recoverable in the database.
        deps.entries.softDelete(entry.id);
        deps.onRemoved();
      },
      retry() {
        refresh();
      },
    }),
    [deps, entry, rows, refresh],
  );

  return { vm, commands };
}
