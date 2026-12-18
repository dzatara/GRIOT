import { useCallback, useMemo, useState } from 'react';

import type { EditTaskCommands, EditTaskVM } from '../../contracts/editTask';
import { DURATION_OPTIONS } from '../../contracts/editTask';
import type { Importance, ItemRecord } from '../../data/records';

/**
 * The properties of one task, editable.
 *
 * Everything here is the task's own state: importance, duration, tags, and the day it belongs to. Nothing
 * about the recording that produced it is touched.
 */
export interface EditTaskDeps {
  items: {
    byId(id: string): ItemRecord | null;
    setImportance(id: string, importance: number): void;
    setDuration(id: string, minutes: number | null): void;
    setTags(id: string, tags: string[]): void;
    /** Resolves "today + offset" itself, so the sheet never learns about day ids. */
    moveToDay(id: string, offsetDays: number): void;
  };
  tagList(item: ItemRecord): string[];
  t(key: string, vars?: Record<string, string | number>): string;
}

export interface UseEditTaskResult {
  viewModel: EditTaskViewModelOut;
  commands: EditTaskCommands;
}

export type EditTaskViewModelOut = EditTaskVM;

const IMPORTANCE_LABELS: Record<Importance, string> = {
  0: 'edit.importance.low',
  1: 'edit.importance.normal',
  2: 'edit.importance.high',
};

export function useEditTask(
  deps: EditTaskDeps,
  itemId: string,
  onClose: () => void,
  carriedFrom: string | null = null,
): UseEditTaskResult {
  const item = deps.items.byId(itemId);

  const [importance, setImportance] = useState<Importance>(item?.importance ?? 1);
  const [duration, setDuration] = useState<number | null>(item?.durationMin ?? null);
  const [tags, setTags] = useState(() => (item ? deps.tagList(item).join(', ') : ''));

  const save = useCallback(() => {
    deps.items.setImportance(itemId, importance);
    deps.items.setDuration(itemId, duration);
    deps.items.setTags(
      itemId,
      tags
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0),
    );
    onClose();
  }, [deps.items, duration, importance, itemId, onClose, tags]);

  const commands = useMemo<EditTaskCommands>(
    () => ({
      setImportance,
      setDuration,
      setTags,
      save,
      moveTo: (offsetDays) => {
        deps.items.moveToDay(itemId, offsetDays);
        onClose();
      },
      close: onClose,
    }),
    [deps.items, itemId, onClose, save],
  );

  const viewModel = useMemo<EditTaskVM>(
    () => ({
      title: item?.title ?? '',
      importance,
      importanceLabel: deps.t(IMPORTANCE_LABELS[importance]),
      importanceOptions: ([0, 1, 2] as Importance[]).map((value) => ({
        value,
        label: deps.t(IMPORTANCE_LABELS[value]),
      })),
      duration,
      durationLabel: duration === null ? deps.t('edit.duration.none') : deps.t('item.duration', { count: duration }),
      durationOptions: [...DURATION_OPTIONS],
      noneLabel: deps.t('edit.duration.none'),
      tags,
      tagsLabel: deps.t('edit.tags'),
      tagsPlaceholder: deps.t('edit.tagsPlaceholder'),
      carriedFrom,
      moveTodayLabel: deps.t('edit.moveToday'),
      moveTomorrowLabel: deps.t('edit.moveTomorrow'),
      saveLabel: deps.t('edit.save'),
      cancelLabel: deps.t('edit.cancel'),
    }),
    [carriedFrom, deps, duration, importance, item?.title, tags],
  );

  return { viewModel, commands };
}
