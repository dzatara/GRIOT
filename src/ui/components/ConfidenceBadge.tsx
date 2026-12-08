import { View } from 'react-native';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

/**
 * Marks an item the organiser was unsure about. Rendered as one accessible element: a
 * screen reader hears "Check this", not the glyph plus the words.
 */
/**
 * `standalone` is false when the badge sits inside a row that already carries the same
 * information in its accessible name. An accessible parent hides its children from the
 * tree anyway, so declaring that here is clearer than relying on that behaviour.
 */
export function ConfidenceBadge({
  visible,
  standalone = true,
}: {
  visible: boolean;
  standalone?: boolean;
}) {
  const theme = useTheme();
  const t = useT();
  if (!visible) return null;

  const label = t('today.lowConfidence');

  return (
    <View
      accessible={standalone}
      accessibilityElementsHidden={!standalone}
      importantForAccessibility={standalone ? 'auto' : 'no-hide-descendants'}
      accessibilityRole={standalone ? 'text' : undefined}
      accessibilityLabel={standalone ? label : undefined}
      style={{
        backgroundColor: theme.color.accentSoft,
        borderRadius: theme.radius.sm,
        paddingHorizontal: theme.space[1],
        paddingVertical: theme.space[0],
        alignSelf: 'flex-start',
      }}
    >
      <AppText variant="chip" style={{ color: theme.color.accent }}>
        {label}
      </AppText>
    </View>
  );
}
