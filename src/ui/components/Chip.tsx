import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export type ChipTone = 'kind' | 'neutral' | 'warning';

export interface ChipProps {
  label: string;
  tone?: ChipTone;
}

export function Chip({ label, tone = 'kind' }: ChipProps) {
  const { color, space, radius, type } = useTheme();
  const background =
    tone === 'kind' ? color.accentSoft : tone === 'warning' ? color.recordingSoft : 'transparent';
  const textColour = tone === 'kind' ? color.accent : tone === 'warning' ? color.recording : color.textTertiary;

  return (
    <View
      style={{
        backgroundColor: background,
        borderRadius: radius.sm,
        paddingHorizontal: space[1],
        paddingVertical: space[0],
        alignSelf: 'flex-start',
        // A chip is one unbreakable word: it must not be squeezed by a long title beside it.
        flexShrink: 0,
      }}
    >
      <AppText
        numberOfLines={1}
        variant="chip" style={{ color: textColour, lineHeight: type.chip.lineHeight }}>
        {label}
      </AppText>
    </View>
  );
}
