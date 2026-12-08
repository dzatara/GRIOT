import { Pressable, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface MonthDay {
  date: string;
  day: number;
  hasEntries: boolean;
}

/**
 * A month grid. The dot is the only decoration: it says "there is something here" without
 * turning the month into a heatmap the user has to decode.
 */
export function MonthCalendar({
  monthLabel,
  days,
  selectedDate,
  onSelect,
}: {
  monthLabel: string;
  days: MonthDay[];
  selectedDate: string | null;
  onSelect: (date: string) => void;
}) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.space[2] }}>
      <AppText variant="caption" tone="tertiary" uppercase>
        {monthLabel}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[1] }}>
        {days.map((day) => {
          const selected = day.date === selectedDate;
          const label = `${day.day} ${monthLabel}${day.hasEntries ? ', has entries' : ''}`;
          return (
            <Pressable
              key={day.date}
              onPress={() => onSelect(day.date)}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              style={{
                width: theme.size.touchTarget,
                height: theme.size.touchTarget,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: theme.radius.md,
                backgroundColor: selected ? theme.color.accentSoft : 'transparent',
                gap: 2,
              }}
            >
              <AppText variant="bodyStrong" tone={selected ? 'accent' : 'primary'}>
                {day.day}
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
      </View>
    </View>
  );
}
