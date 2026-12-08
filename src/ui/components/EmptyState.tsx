import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface EmptyStateProps {
  title: string;
  body: string;
  actionLabel?: string;
  onPress?: () => void;
}

/**
 * No illustration, no streak, no guilt. A quiet statement of what is here and one way
 * forward.
 */
export function EmptyState({ title, body, actionLabel, onPress }: EmptyStateProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        alignItems: 'center',
        paddingVertical: theme.space[8],
        paddingHorizontal: theme.space[5],
        gap: theme.space[2],
      }}
    >
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      <AppText variant="body" tone="secondary" style={{ textAlign: 'center' }}>
        {body}
      </AppText>
      {actionLabel && onPress ? (
        <View style={{ marginTop: theme.space[3] }}>
          <Button label={actionLabel} onPress={onPress} variant="secondary" />
        </View>
      ) : null}
    </View>
  );
}
