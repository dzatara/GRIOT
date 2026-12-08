import { View } from 'react-native';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';

/**
 * Live level. Twenty bars is enough to read as a voice without pretending to be a
 * measurement; the raw value is not exposed to assistive tech, which would just spam it.
 */
const BARS = 20;
const BAR_WIDTH = 2;

export function Waveform({ level, paused = false }: { level: number; paused?: boolean }) {
  const theme = useTheme();
  const t = useT();
  const clamped = Math.max(0, Math.min(1, level));

  const heights = Array.from({ length: BARS }, (_, index) => {
    const wave = Math.sin((index / BARS) * Math.PI * 3) * 0.5 + 0.5;
    return 2 + Math.round(wave * clamped * 22);
  });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={paused ? t('checkin.paused') : t('checkin.a11y.waveform')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        height: theme.space[5],
        opacity: paused ? theme.opacity.disabled : 1,
      }}
    >
      {heights.map((height, index) => (
        <View
          key={index}
          style={{
            width: BAR_WIDTH,
            height,
            borderRadius: BAR_WIDTH / 2,
            backgroundColor: paused ? theme.color.textTertiary : theme.color.recording,
          }}
        />
      ))}
    </View>
  );
}
