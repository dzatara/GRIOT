import { useMemo } from 'react';
import { View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { OnboardingCommands, OnboardingVM } from '../../features/onboarding/onboarding';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { InlineError } from '../components/InlineError';
import { PrivacyLevelCard } from '../components/PrivacyLevelCard';
import { Screen } from '../components/Screen';
import { useTheme } from '../theme/useTheme';

/**
 * The first four screens a person ever sees.
 *
 * Contract-driven: the step, the copy, the chosen level and the permission answers all arrive in the
 * view-model, so the flow can be tested by driving the hook rather than by tapping a screen. Every value
 * comes from the theme, and the whole card is the hit area on the level choices because a 44pt radio in
 * the corner of a 72pt card is a target people miss.
 */
export function OnboardingFlow({
  vm,
  commands,
  state,
}: {
  vm: OnboardingVM;
  commands: OnboardingCommands;
  state: ScreenState;
}) {
  const theme = useTheme();

  const styles = useMemo(
    () => ({
      body: { gap: theme.space[4], flex: 1 },
      dots: { flexDirection: 'row' as const, gap: theme.space[1], marginBottom: theme.space[5] },
      dot: { height: theme.size.hairline * 2, borderRadius: theme.radius.pill, flex: 1 },
      actions: { gap: theme.space[2], marginTop: theme.space[5] },
      row: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        justifyContent: 'space-between' as const,
        minHeight: theme.size.touchTarget,
        gap: theme.space[3],
      },
      hint: { flex: 1 },
    }),
    [theme],
  );

  if (state.status === 'error') {
    return (
      <Screen>
        <InlineError message={state.errorMessage ?? ''} />
      </Screen>
    );
  }

  const dots = Array.from({ length: vm.total }, (_unused, index) => index + 1);

  return (
    <Screen scroll>
      <View style={styles.body}>
        <View
          style={styles.dots}
          accessibilityRole="progressbar"
          accessibilityLabel={`${vm.index} / ${vm.total}`}
        >
          {dots.map((dot) => (
            <View
              key={dot}
              style={[
                styles.dot,
                { backgroundColor: dot <= vm.index ? theme.color.accent : theme.color.hairline },
              ]}
            />
          ))}
        </View>

        <AppText variant="title">{vm.title}</AppText>
        <AppText variant="body" tone="secondary">
          {vm.body}
        </AppText>

        {vm.step === 'reminders'
          ? vm.reminders.map((reminder) => (
              <View key={reminder.key} style={styles.row}>
                <View style={styles.hint}>
                  <AppText variant="body">{reminder.label}</AppText>
                </View>
                <AppText variant="body" tone="secondary">
                  {reminder.value}
                </AppText>
              </View>
            ))
          : null}

        {vm.step === 'permissions' ? (
          <View style={{ gap: theme.space[3] }}>
            <View style={styles.row}>
              <View style={styles.hint}>
                <AppText variant="body">{vm.microphoneLabel}</AppText>
                <AppText variant="caption" tone="tertiary">
                  {vm.permissions.microphone}
                </AppText>
              </View>
              <Button
                label={vm.microphoneLabel}
                onPress={() => void commands.requestMicrophone()}
                variant="secondary"
              />
            </View>
            <View style={styles.row}>
              <View style={styles.hint}>
                <AppText variant="body">{vm.notificationsLabel}</AppText>
                <AppText variant="caption" tone="tertiary">
                  {vm.permissions.notifications}
                </AppText>
              </View>
              <Button
                label={vm.notificationsLabel}
                onPress={() => void commands.requestNotifications()}
                variant="secondary"
              />
            </View>
            <AppText variant="caption" tone="tertiary">
              {vm.permissionNote}
            </AppText>
          </View>
        ) : null}

        {vm.step === 'ai' ? (
          <View style={{ gap: theme.space[3] }}>
            {vm.levels.map((level) => (
              <PrivacyLevelCard
                key={level.level}
                title={level.title}
                body={level.body}
                badge={level.badge}
                selected={vm.level === level.level}
                disabled={level.disabled}
                onPress={() => commands.chooseLevel(level.level)}
              />
            ))}
            <AppText variant="caption" tone="tertiary">
              {vm.footnote}
            </AppText>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Button label={vm.nextLabel} onPress={commands.next} />
          {vm.backLabel ? (
            <Button label={vm.backLabel} onPress={commands.back} variant="ghost" />
          ) : null}
          <Button label={vm.skipLabel} onPress={commands.skip} variant="ghost" />
        </View>
      </View>
    </Screen>
  );
}
