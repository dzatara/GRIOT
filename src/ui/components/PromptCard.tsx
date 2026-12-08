import { View } from 'react-native';

import type { CheckInType } from '../../contracts/common';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

/** The question the sheet asks. A heading, not decoration — it is what the user answers. */
export function PromptCard({ type, prompt }: { type: CheckInType; prompt: string }) {
  const theme = useTheme();

  return (
    <View>
      <AppText variant="caption" tone="tertiary" uppercase>
        {type === 'morning' ? 'Morning check-in' : type === 'evening' ? 'Evening check-in' : 'Quick check-in'}
      </AppText>
      <View style={{ height: theme.space[2] }} />
      <AppText variant="title" accessibilityRole="header">
        {prompt}
      </AppText>
    </View>
  );
}
