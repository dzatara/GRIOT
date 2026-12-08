import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface InlineErrorProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

/** A failure that did not destroy anything: state stays on screen, with one way to retry. */
export function InlineError({ message, onRetry, retryLabel }: InlineErrorProps) {
  const theme = useTheme();

  return (
    <View
      accessible
      accessibilityRole="alert"
      style={{
        backgroundColor: theme.color.surface,
        borderRadius: theme.radius.md,
        borderWidth: theme.size.hairline,
        borderColor: theme.color.hairline,
        padding: theme.space[3],
        gap: theme.space[2],
      }}
    >
      <AppText variant="caption" tone="secondary">
        {message}
      </AppText>
      {onRetry && retryLabel ? <Button label={retryLabel} onPress={onRetry} variant="ghost" /> : null}
    </View>
  );
}
