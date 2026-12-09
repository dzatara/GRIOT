import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import type { ArchiveCommands, ArchiveVM } from '../../contracts/archive';
import type { ScreenState } from '../../contracts/common';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { MonthCalendar } from '../components/MonthCalendar';
import { Screen } from '../components/Screen';
import { SearchBar } from '../components/SearchBar';
import { SegmentedControl } from '../components/SegmentedControl';
import { Skeleton } from '../components/Skeleton';

export interface ArchiveScreenProps {
  vm: ArchiveVM;
  state: ScreenState;
  commands: ArchiveCommands;
}

const SKELETON_ROWS = 6;

/**
 * Archive — every day, by list or by month.
 *
 * The rows are deliberately cheap: a date, one line, and the kinds present. The archive is for
 * finding a day, not for reading in — opening one is a single tap away.
 */
export function ArchiveScreen({ vm, state, commands }: ArchiveScreenProps) {
  const theme = useTheme();
  const t = useT();

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[3] },
      controls: { gap: theme.space[2], marginBottom: theme.space[3] },
      row: {
        gap: theme.space[1],
        paddingVertical: theme.space[3],
        paddingHorizontal: theme.space[3],
        minHeight: theme.size.touchTarget,
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
      },
      chips: { flexDirection: 'row' as const, gap: theme.space[1], flexWrap: 'wrap' as const },
      skeleton: { gap: theme.space[2] },
      more: { marginTop: theme.space[3], alignSelf: 'center' as const },
    }),
    [theme],
  );

  // Days with entries, derived from the rows rather than stored: the calendar cannot disagree
  // with the list if it reads the same data.
  const calendarDays = useMemo(() => {
    const seen = new Map<string, { date: string; day: number; hasEntries: boolean }>();
    for (const row of vm.rows) {
      const day = Number(row.dateLabel.split(' ')[0]);
      if (!Number.isFinite(day)) continue;
      seen.set(row.id, { date: row.id, day, hasEntries: true });
    }
    return [...seen.values()];
  }, [vm.rows]);

  return (
    <Screen scroll>
      <View style={styles.header}>
        <AppText variant="title" accessibilityRole="header">
          {vm.title}
        </AppText>
      </View>

      <View style={styles.controls}>
        <SearchBar
          value=""
          placeholder={vm.searchPlaceholder}
          onChangeText={(query) => commands.search(query)}
        />
        <SegmentedControl
          options={[
            { value: 'list', label: vm.listTabLabel },
            { value: 'calendar', label: vm.calendarTabLabel },
          ]}
          value={vm.activeTab}
          onChange={(tab) => commands.setTab(tab as 'list' | 'calendar')}
        />
      </View>

      {state.status === 'loading' || vm.status === 'loading' ? (
        <View style={styles.skeleton}>
          {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
            <Skeleton key={index} height={theme.size.touchTarget} label={t('common.loading')} />
          ))}
        </View>
      ) : state.status === 'error' || vm.status === 'error' ? (
        <InlineError
          message={state.errorMessage ?? t('archive.empty.body')}
          onRetry={() => commands.search('')}
          retryLabel={t('common.retry')}
        />
      ) : vm.rows.length === 0 ? (
        <EmptyState title={vm.emptyTitle} body={vm.emptyBody} />
      ) : vm.activeTab === 'calendar' ? (
        <MonthCalendar
          monthLabel={vm.title}
          days={calendarDays}
          selectedDate={null}
          onSelect={(date) => commands.openEntry(date)}
        />
      ) : (
        <>
          <Card padded={false}>
            {vm.rows.map((row) => (
              <Pressable
                key={row.id}
                onPress={() => commands.openEntry(row.id)}
                accessibilityRole="button"
                accessibilityLabel={`${row.dateLabel}, ${row.firstLine}`}
                style={styles.row}
              >
                <AppText variant="caption" tone="tertiary">
                  {row.dateLabel}
                </AppText>
                <AppText variant="body" numberOfLines={1}>
                  {row.firstLine}
                </AppText>
                <View style={styles.chips}>
                  {row.kindLabels.map((label) => (
                    <Chip key={label} label={label} tone="neutral" />
                  ))}
                </View>
              </Pressable>
            ))}
          </Card>
          {vm.hasMore ? (
            <View style={styles.more}>
              <Button label={t('common.next')} onPress={commands.loadMore} variant="secondary" />
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
