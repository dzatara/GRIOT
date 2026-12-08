/**
 * App shell (development).
 *
 * No navigation yet, so this is a two-tab dev shell: the screen gallery (T09/T10 evidence)
 * and the Entries screen against fixtures (T11). Replaced when the router tree lands.
 *
 * SafeAreaProvider lives here so screens never guess at the status bar height — on the
 * Pixel 7 the header otherwise renders underneath the system clock.
 */
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from './src/ui/theme/useTheme';
import { AppText } from './src/ui/components/AppText';
import { Entries } from './src/ui/screens/Entries';
import { Gallery } from './src/ui/screens/Gallery';
import { entriesFull } from './src/contracts/fixtures/entries';

const noop = () => {};
const commands = new Proxy({}, { get: () => noop }) as never;

type Tab = 'gallery' | 'entries';

function TabBar({ tab, onChange }: { tab: Tab; onChange: (next: Tab) => void }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.space[2],
        paddingHorizontal: theme.space[4],
        paddingBottom: theme.space[2],
      }}
    >
      {(['gallery', 'entries'] as Tab[]).map((name) => (
        <Pressable
          key={name}
          onPress={() => onChange(name)}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === name }}
          accessibilityLabel={name + ' tab'}
          style={{
            minHeight: theme.size.touchTarget,
            justifyContent: 'center',
            paddingHorizontal: theme.space[3],
            borderRadius: theme.radius.md,
            backgroundColor: tab === name ? theme.color.accentSoft : 'transparent',
          }}
        >
          <AppText variant="chip" tone={tab === name ? 'accent' : 'tertiary'} uppercase>
            {name}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

function Shell() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  // The gallery renders fixtures, so it must not exist in a release build.
  const [tab, setTab] = useState<Tab>(__DEV__ ? 'gallery' : 'entries');

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg, paddingTop: insets.top }}>
      {__DEV__ ? <TabBar tab={tab} onChange={setTab} /> : null}
      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        {__DEV__ && tab === 'gallery' ? <Gallery /> : <Entries vm={entriesFull} cmd={commands} />}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider scheme="system">
        <StatusBar style="auto" />
        <Shell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
