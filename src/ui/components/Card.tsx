import { View, type ViewProps } from 'react-native';

import { useTheme } from '../theme/useTheme';

export interface CardProps extends ViewProps {
  /** Accent border for the item the screen is asking you to act on. */
  emphasis?: boolean;
  padded?: boolean;
}

export function Card({ emphasis = false, padded = true, style, ...rest }: CardProps) {
  const { color, space, radius, size } = useTheme();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: color.surface,
          borderRadius: radius.lg,
          borderWidth: size.hairline,
          borderColor: emphasis ? color.accent : color.hairline,
          padding: padded ? space[4] : 0,
        },
        style,
      ]}
    />
  );
}
