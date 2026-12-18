import { Pressable } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface SelectChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

/**
 * A chip you can choose. The existing Chip only displays, and a display element that receives a press is the
 * kind of lie that teaches a user their taps do not work.
 *
 * Selection is announced (`selected`) as well as drawn, so the state is not colour-only.
 */
export function SelectChip({ label, selected, onPress }: SelectChipProps) {
  const { color, space, radius, size } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={{
        minHeight: size.touchTarget,
        justifyContent: 'center',
        paddingHorizontal: space[3],
        paddingVertical: space[1],
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: selected ? color.accent : color.hairline,
        backgroundColor: selected ? color.accentSoft : 'transparent',
      }}
    >
      <AppText variant="chip" tone={selected ? 'accent' : 'secondary'}>
        {label}
      </AppText>
    </Pressable>
  );
}
