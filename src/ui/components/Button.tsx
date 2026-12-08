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

  const background =
    variant === 'primary' ? color.accent : variant === 'secondary' ? color.accentSoft : 'transparent';
  const textTone = variant === 'primary' ? 'primary' : 'accent';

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
        backgroundColor: variant === 'ghost' ? 'transparent' : background,
        borderWidth: variant === 'ghost' ? size.hairline : 0,
        borderColor: color.hairline,
        opacity: pressed || disabled ? theme.opacity.disabled : 1,
      })}
    >
      <View>
        <AppText
          variant="bodyStrong"
          tone={variant === 'primary' ? 'primary' : textTone}
          style={{
            color:
              variant === 'primary'
                ? color.onAccent
                : variant === 'secondary'
                  ? color.accent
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
