import { Pressable, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Overrides the accessible name when the visible label is ambiguous out of context. */
  accessibilityLabel?: string;
  fullWidth?: boolean;
  testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  accessibilityLabel,
  fullWidth = false,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const { color, space, radius, size, type } = theme;

  // Disabled is communicated by a neutral surface, a hairline border and secondary text —
  // not by fading the whole control. At 45% opacity the dark-mode label fell below any
  // readable contrast (D6-adjacent: a state nobody can read is not a state).
  const background = disabled
    ? color.surface
    : variant === 'primary'
      ? color.accent
      : variant === 'secondary'
        ? color.accentSoft
        : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        minHeight: size.touchTarget,
        paddingHorizontal: space[4],
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
        backgroundColor: disabled ? color.surface : variant === 'ghost' ? 'transparent' : background,
        borderWidth: variant === 'ghost' || disabled ? size.hairline : 0,
        borderColor: color.hairline,
        opacity: pressed && !disabled ? theme.opacity.secondary : 1,
      })}
    >
      <View>
        <AppText
          variant="bodyStrong"
          style={{
            color: disabled
              ? color.textSecondary
              : variant === 'primary'
                ? color.onAccent
                : color.accent,
            lineHeight: type.bodyStrong.lineHeight,
          }}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}
