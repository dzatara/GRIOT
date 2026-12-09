import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, type DimensionValue } from 'react-native';

import { useTheme } from '../theme/useTheme';

export interface SkeletonProps {
  height: number;
  width?: DimensionValue;
  radius?: 'sm' | 'md' | 'lg' | 'pill';
  /** Announced to assistive tech while the real content is absent. */
  label?: string;
}

/**
 * A placeholder that says "something is coming" without pretending to be content.
 *
 * It pulses by animating opacity only — never transform — and stops entirely when Reduce Motion
 * is on, because a throbbing rectangle is exactly what that setting exists to prevent.
 */
export function Skeleton({ height, width = '100%', radius = 'md', label }: SkeletonProps) {
  const theme = useTheme();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let reduced = false;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduced = enabled;
    });

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: theme.opacity.skeleton,
          duration: theme.motion.slow,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: theme.motion.slow,
          useNativeDriver: true,
        }),
      ]),
    );

    // Started on the next frame so `reduced` has had a chance to resolve.
    const id = setTimeout(() => {
      if (!reduced) loop.start();
    }, 0);

    return () => {
      clearTimeout(id);
      loop.stop();
    };
  }, [pulse, theme.motion.slow, theme.opacity.skeleton]);

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{
        height,
        width,
        opacity: pulse,
        borderRadius: theme.radius[radius],
        backgroundColor: theme.color.hairline,
      }}
    />
  );
}
