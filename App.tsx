/**
 * App shell (development).
 *
 * T01 ships no navigation yet, so the app boots straight into the screens that exist,
 * rendered from fixtures. This is what a phone shows on `npm start`; it is replaced
 * when the router tree lands at T09.
 *
 * SafeAreaProvider lives here so screens never guess at the status bar height — on the
 * Pixel 7 the header otherwise renders underneath the system clock.
 */
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { tokens } from './src/ui/tokens.generated';
import { ThemeProvider } from './src/ui/theme/useTheme';
import { Entries } from './src/ui/screens/Entries';
import { entriesFull } from './src/contracts/fixtures/entries';

const noop = () => {};
const commands = new Proxy({}, { get: () => noop }) as never;

function Shell() {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: tokens.color.light.bg,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <Entries vm={entriesFull} cmd={commands} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider scheme="light">
        <StatusBar style="dark" />
        <Shell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
