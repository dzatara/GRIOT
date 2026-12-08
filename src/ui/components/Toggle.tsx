import { Switch, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface ToggleProps {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, value, onValueChange, disabled = false }: ToggleProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        minHeight: theme.size.touchTarget,
        gap: theme.space[3],
      }}
    >
      <AppText variant="body" style={{ flex: 1 }}>
        {label}
      </AppText>
      <Switch
        value={value}
        // Guarded inside the handler as well as by the native `disabled` flag: a test
        // harness (or an accessibility action) can still deliver the event.
        onValueChange={(next) => {
          if (!disabled) onValueChange(next);
        }}
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled }}
        trackColor={{ true: theme.color.accent, false: theme.color.hairline }}
        thumbColor={theme.color.surface}
      />
    </View>
  );
}
