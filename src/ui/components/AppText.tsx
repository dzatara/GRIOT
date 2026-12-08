import { Text, type TextProps } from 'react-native';

import { useTheme } from '../theme/useTheme';

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'chip';

export type TextTone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  uppercase?: boolean;
}

/**
 * Typography is a token lookup, never an inline font size. `tone` picks a colour role; the
 * two are separate so a caption can be tertiary in one place and primary in another without
 * inventing a third text style.
 */
export function AppText({
  variant = 'body',
  tone = 'primary',
  uppercase = false,
  style,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const type = theme.type[variant];
  const toneColour = {
    primary: theme.color.text,
    secondary: theme.color.textSecondary,
    tertiary: theme.color.textTertiary,
    accent: theme.color.accent,
    danger: theme.color.recording,
  }[tone];

  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: type.size,
          lineHeight: type.lineHeight,
          fontWeight: type.weight,
          letterSpacing: type.letterSpacing,
          color: toneColour,
        },
        uppercase ? { textTransform: 'uppercase' } : null,
        style,
      ]}
    />
  );
}
