import { useMemo } from 'react';
import { View } from 'react-native';

import type { CheckInCommands, CheckInVM } from '../../contracts/checkin';
import type { ScreenState } from '../../contracts/common';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppSheet } from '../components/AppSheet';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConfidenceBadge } from '../components/ConfidenceBadge';
import { InlineError } from '../components/InlineError';
import { PromptCard } from '../components/PromptCard';
import { RecordButton } from '../components/RecordButton';
import { Skeleton } from '../components/Skeleton';
import { RecordingField } from '../components/RecordingField';

export interface CheckInSheetProps {
  vm: CheckInVM;
  state: ScreenState;
  commands: CheckInCommands;
  visible: boolean;
}

/**
 * The ambient check-in sheet. Morning, evening and quick all share it; only the prompt changes.
 *
 * The phase drives everything: `recording` shows the waveform and a stop control, `processing`
 * shows a skeleton with no spinner (a spinner claims progress it cannot measure), `review` shows
 * what was extracted, `error` keeps the words and offers a retry, `saved` confirms quietly.
 */
export function CheckInSheet({ vm, state, commands, visible }: CheckInSheetProps) {
  const theme = useTheme();
  const t = useT();

  const styles = useMemo(
    () => ({
      controls: { alignItems: 'center' as const, gap: theme.space[3], marginTop: theme.space[5] },
      meta: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
      item: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: theme.space[2],
        paddingVertical: theme.space[2],
      },
      stack: { gap: theme.space[3] },
    }),
    [theme],
  );

  const loading = state.status === 'loading' || vm.phase === 'processing';

  return (
    <AppSheet visible={visible} onDismiss={commands.dismiss} title={vm.sheetTitle} showTitle={false}>
      {vm.phase === 'recording' ? (
        // The sheet already shows its title; repeating it here printed it twice. Only the timer
        // belongs in this row.
        <View style={styles.meta}>
          <View />
          <AppText variant="caption" tone="tertiary">
            {vm.elapsedLabel}
          </AppText>
        </View>
      ) : null}

      {state.status === 'error' || vm.phase === 'error' ? (
        <View style={styles.stack}>
          <InlineError
            message={state.errorMessage ?? t('review.error.body')}
            onRetry={commands.startRecording}
            retryLabel={t('common.retry')}
          />
          {vm.draftLabel ? (
            <Button label={vm.resumeLabel} onPress={commands.resumeDraft} variant="secondary" />
          ) : null}
        </View>
      ) : loading ? (
        <View style={styles.stack}>
          <Skeleton height={theme.type.title.lineHeight * 2} label={t('common.loading')} />
          <Skeleton height={theme.size.touchTarget} width="60%" label={t('common.loading')} />
        </View>
      ) : (
        <>
          <PromptCard type={vm.type} prompt={vm.prompt} />

          {vm.phase === 'review' ? (
            <View style={styles.stack}>
              {vm.partialLabel ? (
                // Not an error and not a success: part of the recording produced no words. Saying so
                // beats letting a gap pass as a complete entry.
                <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
                  {vm.partialLabel}
                </AppText>
              ) : null}
              {vm.items.map((item) => (
                <View key={item.id} style={styles.item}>
                  <AppText variant="caption" tone="secondary">
                    {item.timeLabel ?? ''}
                  </AppText>
                  <AppText variant="body" style={{ flex: 1 }}>
                    {item.title}
                  </AppText>
                  <ConfidenceBadge visible={item.lowConfidence} />
                </View>
              ))}
              <Button label={vm.savedLabel} onPress={commands.save} disabled={!vm.canSave} />
              <Button label={t('checkin.openFull')} onPress={commands.openFullReview} variant="ghost" />
            </View>
          ) : (
            <View style={styles.controls}>
              <RecordButton
                state={vm.phase === 'recording' ? 'recording' : 'idle'}
                onPress={vm.phase === 'recording' ? commands.stopRecording : commands.startRecording}
                accessibilityLabel={
                  vm.phase === 'recording' ? vm.stopLabel : vm.recordLabel
                }
              />
              {vm.phase === 'recording' ? (
                <RecordingField level={vm.level} />
              ) : null}
              {vm.phase === 'saved' ? (
                <Card>
                  <AppText variant="body" tone="secondary">
                    {vm.savedLabel}
                  </AppText>
                </Card>
              ) : null}
              <Button label={vm.typeInsteadLabel} onPress={commands.typeInstead} variant="ghost" />
            </View>
          )}
        </>
      )}
    </AppSheet>
  );
}
