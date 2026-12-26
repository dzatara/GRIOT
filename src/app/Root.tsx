import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CheckInType, ScreenState } from '../contracts/common';
import { useEntries } from '../features/entries/useEntries';
import { useToday } from '../features/today/useToday';
import { AppSheet } from '../ui/components/AppSheet';
import { AppText } from '../ui/components/AppText';
import { EditTaskSheet } from '../ui/screens/EditTaskSheet';
import { useEditTask } from '../features/editTask/useEditTask';
import { useT } from '../ui/i18n/useT';
import { Entries } from '../ui/screens/Entries';
import { TodayScreen } from '../ui/screens/Today';
import { useTheme, type Theme } from '../ui/theme/useTheme';
import type { AssembledDeps } from './assemble';
import { LiveCheckIn } from './LiveCheckIn';
import { LiveEntryDetail } from './LiveEntryDetail';
import { useSettingsSheet } from '../features/settings/useSettingsSheet';
import { SettingsSheet } from '../ui/components/SettingsSheet';
import type { EntryPlayer } from '../audio/player';

/**
 * The product's navigation, as opposed to the development screen switcher.
 *
 * Until now App.tsx could only walk a list of screens behind `__DEV__`, which meant a release build had no
 * route to the check-in sheet at all: the Record button existed and did nothing. This is the tree that
 * replaces it - Today and Entries on a bottom bar, with the check-in sheet opened on top of whichever tab
 * is showing.
 *
 * Scope, stated rather than implied:
 *
 * - **Today and Entries are live.** Both hooks already existed and were proven against a real database;
 *   they had simply never been mounted outside the dev switcher.
 * - **Review, Settings and Entry detail are not here.** Only their fixtures exist, and shipping a fixture
 *   to a user means showing them somebody else's data as if it were theirs. They stay in the dev switcher
 *   until each has a hook.
 */

type Tab = 'today' | 'entries';

const READY: ScreenState = { status: 'ready' };

export function Root({
  deps,
  player,
  onLocale,
  onShareCrashLog,
  locale,
}: {
  deps: AssembledDeps;
  /** From the app, which owns the native layer; keeps this module importable by tests. */
  player?: EntryPlayer;
  /** The app owns the locale; the settings sheet reports a choice, it does not hold one. */
  onLocale?: (next: 'en' | 'fr') => void;
  /** Sharing the crash log is the whole delivery mechanism on-device (P5). */
  onShareCrashLog?: () => void;
  /**
   * The live locale. The graph's own locale is fixed at boot, so without this the sheet would read the
   * language it started in and a second tap would send the same choice again - a one-way switch.
   */
  locale?: 'en' | 'fr';
}) {
  const theme = useTheme();
  const t = useT();
  const styles = makeStyles(theme);
  const insets = useSafeAreaInsets();

  const [tab, setTab] = useState<Tab>('today');
  const [checkIn, setCheckIn] = useState<CheckInType | null>(null);
  // A pushed screen, not a tab: opening an entry covers the tabs and returns to them on back.
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // The shell owns what happens when a screen asks for the sheet; the hook stays unaware of navigation.
  const todayDeps = useMemo(
    () => ({
      ...deps.today,
      onStartCheckIn: (type: CheckInType) => setCheckIn(type),
      // Entry detail has no live view-model yet, so tapping a row does nothing rather than opening a
      // fixture that would show someone else's day.
      onOpenEntry: (entryId: string) => setOpenEntryId(entryId),
    }),
    [deps.today],
  );

  const entriesDeps = useMemo(
    () => ({
      ...deps.entries,
      // The card is a day, the detail is an entry: open the newest entry of that day, which is the one
      // the card's preview was taken from.
      onOpenDay: (dayId: string) => {
        const newest = deps.entryDetail.entries.listByDay(dayId)[0];
        if (newest) setOpenEntryId(newest.id);
      },
      onOpenMedia: () => undefined,
      onExport: () => undefined,
      onStartRecording: () => setCheckIn('quick'),
    }),
    [deps.entries],
  );

  const today = useToday(todayDeps);
  const entries = useEntries(entriesDeps);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* While the sheet is open the journal is not merely covered, it is inert: a screen reader must not
          wander into rows behind the sheet, and a stray tap must not tick a task the user cannot see. */}
      <View
        style={styles.body}
        importantForAccessibility={checkIn ? 'no-hide-descendants' : 'auto'}
      >
        {openEntryId ? (
          <View style={styles.detail}>
            {/* A pushed screen needs a way back that is not the Android back button. The detail's own
                controls are about the entry; this one is about where you are. */}
            <Pressable
              onPress={() => setOpenEntryId(null)}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              style={styles.back}
            >
              <AppText variant="bodyStrong">{`< ${t('common.back')}`}</AppText>
            </Pressable>
            <LiveEntryDetail
              entryId={openEntryId}
              deps={deps}
              player={player}
              onBack={() => setOpenEntryId(null)}
            />
          </View>
        ) : tab === 'today' ? (
          <TodayScreen
            vm={today.vm}
            state={READY}
            commands={today.commands}
            onEditItem={setEditItemId}
          />
        ) : (
          <Entries vm={entries.vm} cmd={entries.commands} />
        )}
      </View>

      {editItemId ? (
        <AppSheet visible onDismiss={() => setEditItemId(null)} title={t('edit.title')}>
          <EditTaskSheetHost
            deps={deps}
            itemId={editItemId}
            onClose={() => {
              setEditItemId(null);
              // The properties changed the day's shape; Today re-reads rather than showing a stale order.
              today.commands.refresh();
            }}
          />
        </AppSheet>
      ) : null}

      <View
        style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, theme.space[2]) }]}
        importantForAccessibility={checkIn ? 'no-hide-descendants' : 'auto'}
      >
        {(
          [
            { key: 'today' as const, label: t('nav.today') },
            { key: 'entries' as const, label: t('nav.entries') },
          ]
        ).map((item) => {
          const selected = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={item.label}
              style={[styles.tab, selected ? styles.tabSelected : null]}
            >
              <AppText variant="chip" tone={selected ? 'accent' : 'tertiary'} uppercase>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
        {/* The way into settings. A gear rather than a third tab: settings is somewhere you visit. */}
        <Pressable
          onPress={() => setSettingsOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('settings.open')}
          style={styles.tab}
        >
          <AppText variant="bodyStrong">⚙</AppText>
        </Pressable>
      </View>

      {settingsOpen ? (
        <SettingsOverlay
          deps={deps}
          locale={locale}
          onLocale={onLocale}
          onShareCrashLog={onShareCrashLog}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {checkIn ? (
        // The sheet sits above the tab bar: dismissing it returns to the tab that opened it.
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          {/* The sheet is bottom-anchored; the rest of the screen dismisses it, as a modal should. */}
          <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setCheckIn(null)}
          accessibilityRole="button"
          accessibilityLabel={t('checkin.a11y.dismiss')}
        />
          <LiveCheckIn
            type={checkIn}
            state={READY}
            deps={deps}
            onClosed={() => {
              setCheckIn(null);
              // The journal re-reads after a check-in closes. Without this, saving an entry left Today
              // showing what it had before the recording - the entry existed and the screen did not know.
              today.commands.refresh();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(theme: Theme) {
  const { color, space, radius, size } = theme;
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.bg },
    body: { flex: 1 },
    detail: { flex: 1 },
    back: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.space[3] },
    tabBar: {
      flexDirection: 'row',
      borderTopWidth: size.hairline,
      borderTopColor: color.hairline,
      backgroundColor: color.surface,
      paddingTop: space[2],
      paddingHorizontal: space[3],
      gap: space[2],
    },
    tab: {
      flex: 1,
      minHeight: size.touchTarget,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: radius.md,
    },
    tabSelected: { backgroundColor: color.accentSoft },
  });
}

/**
 * Settings, with its dependencies gathered here so the hook stays free of the graph.
 *
 * The persona line is computed from the last two weeks of items: a focus is a present-tense claim, and the
 * data for it already exists in the journal.
 */
function SettingsOverlay({
  deps,
  locale,
  onLocale,
  onShareCrashLog,
  onClose,
}: {
  deps: AssembledDeps;
  locale?: 'en' | 'fr';
  onLocale?: (next: 'en' | 'fr') => void;
  onShareCrashLog?: () => void;
  onClose: () => void;
}) {
  const { vm, commands } = useSettingsSheet(
    {
      settings: deps.settings,
      t: deps.entryDetail.t,
      locale: locale ?? deps.entryDetail.locale,
      onLocale: onLocale ?? (() => undefined),
      // The graph's clock, not the wall clock: the persona's recency weighting must agree with the
      // timestamps the items were written with.
      now: deps.today.now,
      focusItems: () => {
        // Two weeks of days, their entries, their items - the repositories expose exactly this and nothing
        // wider, so the line cannot quietly become a lifetime average.
        const days = deps.entryDetail.days.recent(14);
        return days.flatMap((day) =>
          deps.entryDetail.entries.listByDay(day.id).flatMap((entry) =>
            deps.entryDetail.items
              .listByEntry(entry.id)
              .map((item) => ({ kind: item.kind, createdAt: item.createdAt })),
          ),
        );
      },
      onShareCrashLog: onShareCrashLog ?? (() => undefined),
      // Erasing is the graph's job, not the sheet's: the sheet asks, the graph deletes rows and recordings
      // together. Refusing when unwired is deliberate - a button that silently does nothing is worse than
      // one that says it cannot.
      onErase:
        deps.eraseJournal ??
        (async () => {
          throw new Error('erase is not wired in this build');
        }),
    },
    onClose,
  );

  return <SettingsSheet vm={vm} commands={commands} visible />;
}

/**
 * The properties sheet's host: the hook needs the item id, and the hook cannot be called conditionally, so the
 * sheet gets a component of its own that only exists while an item is being edited.
 */
function EditTaskSheetHost({
  deps,
  itemId,
  onClose,
}: {
  deps: AssembledDeps;
  itemId: string;
  onClose: () => void;
}) {
  const item = deps.editTask.items.byId(itemId);
  const carriedFrom = item ? carriedLabelFor(deps, item.dayId) : null;
  const { viewModel, commands } = useEditTask(deps.editTask, itemId, onClose, carriedFrom);
  return <EditTaskSheet vm={viewModel} commands={commands} />;
}

/** "Thu 17" for the day the task currently sits on, or null when that is today. */
function carriedLabelFor(deps: AssembledDeps, dayId: string): string | null {
  const day = deps.entryDetail.days.byId(dayId);
  if (!day || day.date === deps.today.todayISO()) return null;
  const date = new Date(`${day.date}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat(deps.today.locale, { weekday: 'short' }).format(date);
  const number = new Intl.DateTimeFormat(deps.today.locale, { day: 'numeric' }).format(date);
  return `${weekday} ${number}`;
}
