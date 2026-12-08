import { Pressable, ScrollView, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface DayStripItem {
  id: string;
  label: string;
  weekday: string;
  hasEntries: boolean;
  isToday: boolean;
}

/** Date navigation. Today and selected are separate facts and are announced separately. */
export function DayStrip({
  days,
  selectedId,
  onSelect,
}: {
  days: DayStripItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.space[1] }}>
      {days.map((day) => {
        const selected = day.id === selectedId;
        return (
          <Pressable
            key={day.id}
            onPress={() => onSelect(day.id)}
            accessibilityRole="button"
            accessibilityLabel={`${day.weekday} ${day.label}${day.isToday ? ', today' : ''}${day.hasEntries ? ', has entries' : ''}`}
            accessibilityState={{ selected }}
            style={{
              minWidth: theme.size.touchTarget,
              minHeight: theme.size.touchTarget,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: theme.radius.md,
              backgroundColor: selected ? theme.color.accentSoft : 'transparent',
              borderWidth: theme.size.hairline,
              borderColor: day.isToday ? theme.color.accent : 'transparent',
              gap: 2,
            }}
          >
            <AppText variant="chip" tone={selected ? 'accent' : 'tertiary'}>
              {day.weekday}
            </AppText>
            <AppText variant="bodyStrong" tone={selected ? 'accent' : 'primary'}>
              {day.label}
            </AppText>
            <View
              style={{
                width: theme.space[1],
                height: theme.space[1],
                borderRadius: theme.space[1] / 2,
                backgroundColor: day.hasEntries ? theme.color.accent : 'transparent',
              }}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
