import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { OnboardingAICommands, OnboardingAIVM, PrivacyLevel } from '../../contracts/onboarding';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { PrivacyLevelCard } from '../components/PrivacyLevelCard';
import { Screen } from '../components/Screen';
import { Skeleton } from '../components/Skeleton';
import { Toggle } from '../components/Toggle';

export interface OnboardingScreenProps {
  /** Step 3 is contract-driven; 1, 2 and 4 come from copy. */
  ai: OnboardingAIVM;
  state: ScreenState;
  commands: OnboardingAICommands;
}

const STEPS = [1, 2, 3, 4] as const;
type Step = (typeof STEPS)[number];

/**
 * Four steps. Only the AI step talks to a contract; the rest are copy and one control each, so a
 * person who reads nothing but the buttons can still finish in under a minute.
 */
export function OnboardingScreen({ ai, state, commands }: OnboardingScreenProps) {
  const theme = useTheme();
  const t = useT();
  const [step, setStep] = useState<Step>(1);
  const [quiet, setQuiet] = useState(true);

  const styles = useMemo(
    () => ({
      body: { gap: theme.space[4], flex: 1 },
      steps: { flexDirection: 'row' as const, gap: theme.space[1], marginBottom: theme.space[5] },
      dot: { height: theme.size.hairline * 2, borderRadius: theme.radius.pill, flex: 1 },
      actions: { gap: theme.space[2], marginTop: theme.space[5] },
      row: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        justifyContent: 'space-between' as const,
        minHeight: theme.size.touchTarget,
        paddingHorizontal: theme.space[3],
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
      },
    }),
    [theme],
  );

  const next = () => setStep((current) => (current < 4 ? ((current + 1) as Step) : current));

  const stepOne = (
    <>
      <AppText variant="title" accessibilityRole="header">
        {t('onboarding.welcome.title')}
      </AppText>
      <AppText variant="body" tone="secondary">
        {t('onboarding.welcome.body')}
      </AppText>
      <View style={styles.actions}>
        <Button label={t('onboarding.welcome.cta')} onPress={next} />
      </View>
    </>
  );

  const stepTwo = (
    <>
      <AppText variant="title" accessibilityRole="header">
        {t('onboarding.reminders.title')}
      </AppText>
      <Card padded={false}>
        <View style={styles.row}>
          <AppText variant="body">{t('onboarding.reminders.morning')}</AppText>
          <AppText variant="body" tone="secondary">
            08:00
          </AppText>
        </View>
        <View style={styles.row}>
          <AppText variant="body">{t('onboarding.reminders.evening')}</AppText>
          <AppText variant="body" tone="secondary">
            20:30
          </AppText>
        </View>
      </Card>
      <Toggle label={t('onboarding.reminders.quiet')} value={quiet} onValueChange={setQuiet} />
      <View style={styles.actions}>
        <Button label={t('common.next')} onPress={next} />
        <Button label={t('common.skip')} onPress={next} variant="ghost" />
      </View>
    </>
  );

  const stepThree = (
    <>
      <AppText variant="title" accessibilityRole="header">
        {ai.title}
      </AppText>
      <AppText variant="body" tone="secondary">
        {ai.subtitle}
      </AppText>
      {ai.levels.map((level) => (
        <PrivacyLevelCard
          key={level.level}
          title={level.title}
          body={level.body}
          badge={level.badge}
          selected={level.selected}
          disabled={level.disabled}
          onPress={() => commands.selectLevel(level.level as PrivacyLevel)}
        />
      ))}
      <AppText variant="caption" tone="tertiary">
        {ai.footnote}
      </AppText>
      <View style={styles.actions}>
        <Button label={ai.nextLabel} onPress={() => { commands.next(); next(); }} />
        <Button label={ai.skipLabel} onPress={() => { commands.skip(); next(); }} variant="ghost" />
      </View>
    </>
  );

  const stepFour = (
    <>
      <AppText variant="title" accessibilityRole="header">
        {t('onboarding.permissions.title')}
      </AppText>
      <AppText variant="body" tone="secondary">
        {t('onboarding.permissions.body')}
      </AppText>
      <View style={styles.actions}>
        <Button label={t('onboarding.permissions.cta')} onPress={() => {}} />
      </View>
    </>
  );

  return (
    <Screen scroll>
      <View style={styles.steps}>
        {STEPS.map((value) => (
          <View
            key={value}
            style={[
              styles.dot,
              { backgroundColor: value <= step ? theme.color.accent : theme.color.hairline },
            ]}
          />
        ))}
      </View>

      {state.status === 'loading' ? (
        <View style={{ gap: theme.space[3] }}>
          <Skeleton height={theme.type.title.lineHeight} label={t('common.loading')} />
          <Skeleton height={theme.type.body.lineHeight * 3} label={t('common.loading')} />
        </View>
      ) : state.status === 'error' ? (
        <InlineError
          message={state.errorMessage ?? t('review.error.body')}
          onRetry={() => setStep(1)}
          retryLabel={t('common.retry')}
        />
      ) : (
        <View style={styles.body}>
          {step === 3 && ai.levels.length === 0 ? (
            <EmptyState title={ai.title} body={ai.footnote} />
          ) : step === 1 ? (
            stepOne
          ) : step === 2 ? (
            stepTwo
          ) : step === 3 ? (
            stepThree
          ) : (
            stepFour
          )}
        </View>
      )}
    </Screen>
  );
}
