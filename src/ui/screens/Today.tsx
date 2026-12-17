import { useMemo } from 'react';
import { View } from 'react-native';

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
export function TodayScreen({ vm, state, commands }: TodayScreenProps) {
  const theme = useTheme();
  const t = useT();

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[4], gap: theme.space[1] },
      section: { marginBottom: theme.space[5] },
      sectionTitle: { marginBottom: theme.space[2] },
      skeleton: { gap: theme.space[2] },
      fab: { position: 'absolute' as const, right: theme.space[5], bottom: theme.space[7] },
    }),
    [theme],
  );

  const isEmpty = vm.plan.length === 0 && vm.log.length === 0 && vm.anytime.length === 0;

  const list = (items: TimelineItemVM[]) => (
    <Card padded={false}>
      {items.map((item) => (
        <TimelineRow
          key={item.id}
          item={item}
          onComplete={() => commands.setItemStatus(item.id, item.complete ? 'planned' : 'done')}
          onDelete={() => commands.deleteItem(item.id)}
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
