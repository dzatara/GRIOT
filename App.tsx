/**
 * App shell (development).
 *
 * There is no router yet: this is a screen switcher so every screen in section 7 can be looked at
 * on a device, in each of its four states, without a build per state. It is `__DEV__`-only and is
 * replaced by the navigation tree when that lands.
 *
 * SafeAreaProvider lives here so screens never guess at the status bar height — on the Pixel 7 the
 * header otherwise renders underneath the system clock.
 */
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkinReady } from './src/contracts/fixtures/checkin';
import { entriesFull } from './src/contracts/fixtures/entries';
import { entryDetailFull } from './src/contracts/fixtures/entryDetail';
import { onboardingAI } from './src/contracts/fixtures/onboarding';
import { reviewFull } from './src/contracts/fixtures/review';
import { settingsFull } from './src/contracts/fixtures/settings';
import { todayEmpty, todayFull } from './src/contracts/fixtures/today';
import type { ScreenState } from './src/contracts/common';
import { AppText } from './src/ui/components/AppText';
import { AudioProbe } from './src/ui/screens/AudioProbe';
import { FirstRun, needsFirstRun } from './src/app/FirstRun';
import { ErrorBoundary } from './src/app/ErrorBoundary';
import { crashLog, installCrashHandler } from './src/app/crashRecording';

// Before the first render: a fault during boot is exactly the one with no trace otherwise.
installCrashHandler();
import { useRuntime } from './src/app/useRuntime';
import { LiveCheckIn } from './src/app/LiveCheckIn';
import { createEntryPlayer, type EntryPlayer } from './src/audio/player';
import { Root } from './src/app/Root';
import { shareCrashReport } from './src/app/shareCrash';
import { CheckInSheet } from './src/ui/screens/CheckInSheet';
import { Entries } from './src/ui/screens/Entries';
import { EntryDetailScreen } from './src/ui/screens/EntryDetail';
import { Gallery } from './src/ui/screens/Gallery';
import { OnboardingScreen } from './src/ui/screens/Onboarding';
import { ReviewScreen } from './src/ui/screens/Review';
import { SettingsScreen } from './src/ui/screens/Settings';
import { TodayScreen } from './src/ui/screens/Today';
import { I18nProvider, type Locale } from './src/ui/i18n/useT';
import { ThemeProvider } from './src/ui/theme/useTheme';
import { useTheme } from './src/ui/theme/useTheme';

const noop = () => {};
const commands = new Proxy({}, { get: () => noop }) as never;

/**
 * Development screen switcher — not product navigation.
 *
 * The product's navigation is Today · Entries · Review with Settings behind a gear (see
 * docs/backlog.md, "Navigation pass"). Until the screens are wired to the hooks, this is the only way
 * to reach them, so it stays behind `__DEV__` where it cannot ship to a user.
 */
const SCREENS = ['today', 'audio', 'checkin', 'review', 'detail', 'settings', 'onboarding', 'entries', 'gallery'] as const;
type ScreenName = (typeof SCREENS)[number];

/** The four conditions every screen in section 7 must survive. */
type Phase = 'ready' | 'loading' | 'error' | 'empty';

const NEXT: Record<Phase, Phase> = { ready: 'loading', loading: 'error', error: 'empty', empty: 'ready' };

function Bar({
  screen,
  phase,
  onScreen,
  onPhase,
  onNextScreen,
}: {
  screen: ScreenName;
  phase: Phase;
  onScreen: (next: ScreenName) => void;
  onPhase: () => void;
  onNextScreen: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: theme.space[3], paddingBottom: theme.space[2], gap: theme.space[2] }}>
      {__DEV__ ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.space[1] }}>
        {SCREENS.map((name) => (
          <Pressable
            key={name}
            onPress={() => onScreen(name)}
            accessibilityRole="tab"
            accessibilityState={{ selected: screen === name }}
            accessibilityLabel={`${name} screen`}
            style={{
              minHeight: theme.size.touchTarget,
              justifyContent: 'center',
              paddingHorizontal: theme.space[2],
              borderRadius: theme.radius.md,
              backgroundColor: screen === name ? theme.color.accentSoft : 'transparent',
            }}
          >
            <AppText variant="chip" tone={screen === name ? 'accent' : 'tertiary'} uppercase>
              {name}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}
      {/* Two cyclers instead of only chips: the last chips sit under Expo Go's floating dev
          button, which makes them untappable by hand on a device. */}
      <View style={{ flexDirection: 'row', gap: theme.space[4] }}>
        <Pressable
          onPress={onNextScreen}
          accessibilityRole="button"
          accessibilityLabel={`Screen: ${screen}. Tap for the next screen.`}
          style={{ minHeight: theme.size.touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="caption" tone="tertiary" uppercase>
            screen · {screen}
          </AppText>
        </Pressable>
        <Pressable
          onPress={onPhase}
          accessibilityRole="button"
          accessibilityLabel={`State: ${phase}. Tap to change.`}
          style={{ minHeight: theme.size.touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="caption" tone="tertiary" uppercase>
            state · {phase}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

function Body({ screen, phase }: { screen: ScreenName; phase: Phase }) {
  const state: ScreenState =
    phase === 'error' ? { status: 'error', errorMessage: 'Could not load this. Nothing was lost.' } : { status: phase === 'loading' ? 'loading' : 'ready' };

  switch (screen) {
    case 'today':
      return <TodayScreen vm={phase === 'empty' ? todayEmpty : todayFull} state={state} commands={commands} />;
    case 'audio':
      return <AudioProbe />;
    case 'checkin':
      // The front door runs against the real graph now. The fixture sheet stays for the loading,
      // error and empty states this screen has always demonstrated.
      return phase === 'ready' ? (
        <DevCheckIn state={state} />
      ) : (
        <CheckInSheet vm={checkinReady} state={state} commands={commands} visible />
      );
    case 'review':
      return <ReviewScreen vm={reviewFull} state={state} commands={commands} />;
    case 'detail':
      return <EntryDetailScreen vm={entryDetailFull} state={state} commands={commands} />;
    case 'settings':
      return <SettingsScreen vm={settingsFull} state={state} commands={commands} />;
    case 'onboarding':
      return <OnboardingScreen ai={onboardingAI} state={state} commands={commands} />;
    case 'entries':
      return <Entries vm={entriesFull} cmd={commands} />;
    case 'gallery':
    default:
      return <Gallery />;
  }
}

/** Dev switcher's check-in: the sheet needs the graph, which only the runtime has. */
function DevCheckIn({ state }: { state: ScreenState }) {
  const { deps } = useRuntime();
  if (!deps) return <CheckInSheet vm={checkinReady} state={state} commands={commands} visible />;
  return <LiveCheckIn type="morning" state={state} deps={deps} />;
}

function Shell({
  locale,
  onLocale,
  player,
}: {
  locale: Locale;
  onLocale: (next: Locale) => void;
  /** The native player, created once in App and handed down. */
  player: EntryPlayer;
}) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [screen, setScreen] = useState<ScreenName>('today');
  const [phase, setPhase] = useState<Phase>('ready');
  // The gate is state, not a one-time read: finishing onboarding has to open it in this same session.
  const [finishedFirstRun, setFinishedFirstRun] = useState(false);
  const { deps } = useRuntime();

  // Product navigation for anyone who is not the developer. The switcher below stays for `__DEV__` only,
  // because it exists to look at screens, not to be used as an app.
  if (!__DEV__ && deps) {
    // A fresh install meets the onboarding flow before anything else: four screens, once, never in the
    // navigation tree. The shell owns that decision so the navigation itself stays free of the runtime.
    if (needsFirstRun(deps) && !finishedFirstRun) {
      return <FirstRun deps={deps} onDone={() => setFinishedFirstRun(true)} />;
    }
    return <Root
        deps={deps}
        player={player}
        onLocale={onLocale}
        locale={locale}
        onShareCrashLog={() => void shareCrashReport()}
      />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.color.bg, paddingTop: insets.top }}>
      {__DEV__ ? (
        <View style={{ flexDirection: 'row', paddingHorizontal: theme.space[3], gap: theme.space[2] }}>
          {(['en', 'fr'] as const).map((code) => (
            <Pressable
              key={code}
              onPress={() => onLocale(code)}
              accessibilityRole="button"
              accessibilityState={{ selected: locale === code }}
              accessibilityLabel={`Show ${code.toUpperCase()}`}
              style={{ minHeight: theme.size.touchTarget, justifyContent: 'center', paddingHorizontal: theme.space[2] }}
            >
              <AppText variant="chip" tone={locale === code ? 'accent' : 'tertiary'} uppercase>
                {code}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {__DEV__ ? (
        <Bar
          screen={screen}
          phase={phase}
          onScreen={setScreen}
          onPhase={() => setPhase(NEXT[phase])}
          onNextScreen={() => setScreen(SCREENS[(SCREENS.indexOf(screen) + 1) % SCREENS.length]!)}
        />
      ) : null}
      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        {needsFirstRun(deps) && deps && !finishedFirstRun ? (
          // A fresh install meets the flow before anything else: four screens, once, never in navigation.
          <FirstRun deps={deps} onDone={() => setFinishedFirstRun(true)} />
        ) : (
          <Body screen={__DEV__ ? screen : 'today'} phase={phase} />
        )}
      </View>
    </View>
  );
}

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  // The one place the native player is created; Root and the detail screen only see the port.
  const player = useMemo(() => createEntryPlayer(() => {}), []);

  return (
    <SafeAreaProvider>
      <I18nProvider locale={locale}>
      <ThemeProvider scheme="system">
        <StatusBar style="auto" />
        {/* Inside both providers so the fallback gets the theme and the copy; outside Shell so a fault in
            any screen lands here rather than on a red screen. */}
        <ErrorBoundary
          onError={(error, info) => void crashLog.record(error, info.source)}
          onShareReport={() => void shareCrashReport()}
        >
          <Shell locale={locale} onLocale={setLocale} player={player} />
        </ErrorBoundary>
      </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
