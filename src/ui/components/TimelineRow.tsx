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

  // Every state uses the same glyph so the marks are optically identical; partial is the
  // same check at reduced weight rather than a different, smaller-looking shape.
  const hasMark = item.status === 'done' || item.status === 'partial' || item.status === 'skipped';
  const isSkipped = item.status === 'skipped';
  const markColour =
    item.status === 'done'
      ? theme.color.accent
      : item.status === 'partial'
        ? theme.color.accent
        : theme.color.textTertiary;
  const markOpacity = item.status === 'partial' ? 0.55 : 1;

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
        paddingHorizontal: theme.space[3],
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

      <View
        style={{
          width: theme.size.icon,
          height: theme.size.icon,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {hasMark && isSkipped ? (
          // Drawn, not typed: a dash glyph's ink sits off-centre inside its advance width, so
          // it never lined up with the checkmarks above it.
          <View
            style={{
              width: theme.space[3],
              height: theme.size.hairline * 2,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.color.textTertiary,
            }}
          />
        ) : hasMark ? (
          <AppText
            variant="bodyStrong"
            style={{
              color: markColour,
              opacity: markOpacity,
              fontSize: theme.type.body.size,
              lineHeight: theme.size.icon,
            }}
          >
            ✓
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
