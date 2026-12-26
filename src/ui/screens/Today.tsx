import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { TodayCommands, TodayVM, TimelineItemVM } from '../../contracts/today';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { RecordButton } from '../components/RecordButton';
import { Screen } from '../components/Screen';
import { Skeleton } from '../components/Skeleton';
import { TimelineRow } from '../components/TimelineRow';

export interface TodayScreenProps {
  vm: TodayVM;
  state: ScreenState;
  commands: TodayCommands;
  /** Opens the properties sheet for a task. Absent in previews that have no graph behind them. */
  onEditItem?: (id: string) => void;
}

const SKELETON_ROWS = 5;

/**
 * Today — the plan for the date, what was actually logged, and the things with no set time.
 *
 * Layout note: the brief describes planned blocks on a left rail with logged items to the right.
 * On a 360pt phone a second column leaves a title about eleven characters wide, so plan and log
 * are stacked — each keeps its rail, so the reading order is still time-first. The two-column
 * arrangement survives where there is room for it: the mockups, and tablets later.
 */
export function TodayScreen({ vm, state, commands, onEditItem }: TodayScreenProps) {
  const theme = useTheme();
  const t = useT();

  const [expanded, setExpanded] = useState<string | null>(null);

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[4], gap: theme.space[1] },
      section: { marginBottom: theme.space[5] },
      sectionTitle: { marginBottom: theme.space[2] },
      skeleton: { gap: theme.space[2] },
      // A record beneath its own items: time in the same rail as the tasks, words beside it.
      activity: {
        flexDirection: 'row' as const,
        gap: theme.space[3],
        paddingVertical: theme.space[3],
        paddingHorizontal: theme.space[3],
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
      },
      activityRow: { borderBottomWidth: theme.size.hairline, borderBottomColor: theme.color.hairline },
      activityTime: { width: theme.space[8] },
      // Caret beside the type label, not at the far edge: the record button floats over the bottom-right
      // corner and was covering it.
      activityMeta: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: theme.space[2] },
      caret: {
        width: 0,
        height: 0,
        borderLeftWidth: 5,
        borderRightWidth: 5,
        borderTopWidth: 6,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
        borderTopColor: theme.color.textTertiary,
        marginTop: theme.space[1],
      },
      caretOpen: { transform: [{ rotate: '180deg' }], marginTop: 0 },
      // The record button floats over the bottom-right corner; the caret keeps out of its way.
      activityBody: { flex: 1, gap: theme.space[1], paddingRight: theme.space[7] },
      fab: { position: 'absolute' as const, right: theme.space[5], bottom: theme.space[7] },
    }),
    [theme],
  );

  // A day with no items is not an empty day: a check-in that produced nothing still happened, so the
  // records count towards "there is something to show".
  const isEmpty =
    vm.carried.length === 0 &&
    vm.plan.length === 0 &&
    vm.log.length === 0 &&
    vm.anytime.length === 0 &&
    vm.activities.length === 0;

  const list = (items: TimelineItemVM[]) => (
    <Card padded={false}>
      {items.map((item) => (
        <TimelineRow
          key={item.id}
          item={item}
          onComplete={() => commands.setItemStatus(item.id, item.complete ? 'planned' : 'done')}
          onDelete={() => commands.deleteItem(item.id)}
          onEdit={onEditItem ? () => onEditItem(item.id) : undefined}
        />
      ))}
    </Card>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <View style={styles.header}>
          <AppText variant="caption" tone="tertiary" uppercase>
            {vm.dateLabel}
          </AppText>
          <AppText variant="title" accessibilityRole="header">
            {vm.greeting}
          </AppText>
        </View>

        {state.status === 'loading' ? (
          <View style={styles.skeleton}>
            {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
              <Skeleton key={index} height={theme.size.touchTarget} label={t('common.loading')} />
            ))}
          </View>
        ) : state.status === 'error' ? (
          <InlineError
            message={state.errorMessage ?? t('review.error.title')}
            onRetry={commands.refresh}
            retryLabel={t('common.retry')}
          />
        ) : isEmpty ? (
          <EmptyState
            title={vm.emptyTitle}
            body={vm.emptyBody}
            actionLabel={vm.emptyAction}
            onPress={() => commands.startCheckIn('quick')}
          />
        ) : (
          <>
            {vm.carried.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <AppText variant="chip" tone="tertiary" uppercase>
                    {vm.carriedLabel}
                  </AppText>
                </View>
                {list(vm.carried)}
              </View>
            ) : null}

            {vm.plan.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <AppText variant="chip" tone="tertiary" uppercase>
                    {t('today.plan.title')}
                  </AppText>
                </View>
                {list(vm.plan)}
              </View>
            ) : null}

            {vm.log.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <AppText variant="chip" tone="tertiary" uppercase>
                    {t('today.log.title')}
                  </AppText>
                </View>
                {list(vm.log)}
              </View>
            ) : null}

            {vm.anytime.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <AppText variant="chip" tone="tertiary" uppercase>
                    {t('today.anytime.title')}
                  </AppText>
                </View>
                {list(vm.anytime)}
              </View>
            ) : null}
            {vm.activities.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <AppText variant="chip" tone="tertiary" uppercase>
                    {vm.activitiesLabel}
                  </AppText>
                </View>
                {/* The day's records, as an accordion: a couple of lines until you ask for the rest.
                    These will be real journal entries - long text, not task titles - so the collapsed
                    state is a summary and the open state is the entry itself. */}
                <Card padded={false}>
                  {vm.activities.map((activity) => {
                    const open = expanded === activity.id;
                    const words = activity.pending ? t('today.activityPending') : activity.body || activity.preview;
                    return (
                      <View key={activity.id} style={styles.activityRow}>
                        <Pressable
                          style={styles.activity}
                          onPress={() => setExpanded(open ? null : activity.id)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: open }}
                          accessibilityLabel={`${activity.categoryLabel}, ${activity.timeLabel}: ${words}`}
                          accessibilityHint={open ? t('today.collapse') : t('today.expand')}
                        >
                          <AppText variant="caption" tone="secondary" style={styles.activityTime}>
                            {activity.timeLabel}
                          </AppText>
                          <View style={styles.activityBody}>
                            <AppText variant="body" numberOfLines={open ? undefined : 2}>
                              {words}
                            </AppText>
                            <View style={styles.activityMeta}>
                              <AppText variant="caption" tone="tertiary">
                                {activity.categoryLabel}
                              </AppText>
                              {/* Drawn, not typed. The down-arrow glyph is missing from some system fonts and did not
                                  render on the Pixel at all; a caret made of borders always draws. Down when
                                  closed, up when open. */}
                              <View style={[styles.caret, open ? styles.caretOpen : null]} />
                            </View>
                          </View>
                        </Pressable>

                      </View>
                    );
                  })}
                </Card>
              </View>
            ) : null}
          </>
        )}
      </Screen>

      {state.status === 'ready' ? (
        <View style={styles.fab}>
          <RecordButton state="idle" onPress={() => commands.startCheckIn('quick')} />
        </View>
      ) : null}
    </View>
  );
}
