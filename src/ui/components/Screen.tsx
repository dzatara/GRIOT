import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../theme/useTheme';

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  /** Horizontal padding; the vertical rhythm belongs to the content. */
  padded?: boolean;
}

/**
 * The only component that knows about safe-area insets. Screens compose it and never guess
 * at the status bar height themselves.
 */
export function Screen({ children, scroll = false, padded = true }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const padding = padded ? theme.space[4] : 0;

  const body = scroll ? (
    <ScrollView
      contentContainerStyle={{ padding, paddingBottom: theme.space[8] }}
      keyboardDismissMode="on-drag"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, padding }}>{children}</View>
  );

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.color.bg,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      {body}
    </View>
  );
}
