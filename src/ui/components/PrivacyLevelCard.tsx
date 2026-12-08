import { Pressable, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface PrivacyLevelCardProps {
  title: string;
  body: string;
  selected: boolean;
  onPress?: () => void;
  disabled?: boolean;
  badge?: string;
}

/**
 * States the mechanism in plain words and nothing more. No "100% private", no "end-to-end
 * encrypted" — the copy rule in docs/security/assessment-log.md applies here first.
 */
export function PrivacyLevelCard({
  title,
  body,
  selected,
  onPress,
  disabled = false,
  badge,
}: PrivacyLevelCardProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${body}`}
      accessibilityState={{ checked: selected, disabled }}
      style={{
        minHeight: theme.size.touchTarget,
        borderRadius: theme.radius.md,
        borderWidth: selected ? theme.size.hairline * 2 : theme.size.hairline,
        borderColor: selected ? theme.color.accent : theme.color.hairline,
        backgroundColor: selected ? theme.color.accentSoft : theme.color.surface,
        padding: theme.space[4],
        gap: theme.space[1],
        opacity: disabled ? theme.opacity.disabled : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
        <AppText variant="bodyStrong">{title}</AppText>
        {badge ? (
          <View
            style={{
              backgroundColor: theme.color.hairline,
              borderRadius: theme.radius.sm,
              paddingHorizontal: theme.space[1],
            }}
          >
            <AppText variant="chip" tone="secondary">
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="caption" tone="secondary">
        {body}
      </AppText>
    </Pressable>
  );
}
