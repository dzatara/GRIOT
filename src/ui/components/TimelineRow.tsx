import { Pressable, View } from 'react-native';

import type { TimelineItemVM } from '../../contracts/today';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';
import { ConfidenceBadge } from './ConfidenceBadge';
import { TypeChip } from './TypeChip';

/**
 * One plan or log item. The whole row is a single accessible element: a screen reader hears
 * "Call Kofi, planned at 09:00" rather than four disconnected fragments.
 */
export function TimelineRow({ item, onPress }: { item: TimelineItemVM; onPress: () => void }) {
  const theme = useTheme();
  const t = useT();

  const statusMark =
    item.status === 'done' ? '✓' : item.status === 'partial' ? '◐' : item.status === 'skipped' ? '–' : '';
  const markColour =
    item.status === 'done'
      ? theme.color.accent
      : item.status === 'partial'
        ? theme.color.accent
        : theme.color.textTertiary;

  const parts = [item.title, item.statusLabel];
  if (item.startLabel) parts.push(`at ${item.startLabel}`);
  if (item.lowConfidence) parts.push(t('today.lowConfidence'));
  const label = parts.join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        minHeight: theme.size.touchTarget,
        paddingVertical: theme.space[3],
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
        gap: theme.space[3],
      }}
    >
      <View style={{ width: theme.space[8] }}>
        <AppText variant="caption" tone="secondary">
          {item.startLabel ?? ''}
        </AppText>
      </View>

      <View style={{ flex: 1, gap: theme.space[1] }}>
        <AppText variant="body">{item.title}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[1] }}>
          <TypeChip kind={item.kind} />
          <ConfidenceBadge visible={item.lowConfidence} standalone={false} />
        </View>
      </View>

      <AppText variant="body" style={{ color: markColour }}>
        {statusMark}
      </AppText>
    </Pressable>
  );
}
