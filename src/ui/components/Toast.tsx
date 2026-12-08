import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

/**
 * Transient confirmation. Announced politely rather than as an alert, so it does not
 * interrupt a screen reader mid-sentence for something that is merely informative.
 */
export function Toast({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;

  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
      style={{
        position: 'absolute',
        left: theme.space[4],
        right: theme.space[4],
        bottom: theme.space[6],
        backgroundColor: theme.color.surface,
        borderRadius: theme.radius.md,
        borderWidth: theme.size.hairline,
        borderColor: theme.color.hairline,
        paddingHorizontal: theme.space[3],
        paddingVertical: theme.space[2],
      }}
    >
      <AppText variant="caption" style={{ textAlign: 'center' }}>
        {message}
      </AppText>
    </View>
  );
}
