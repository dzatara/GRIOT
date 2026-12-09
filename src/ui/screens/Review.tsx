import { useMemo, useState } from 'react';
import { View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { ReviewCommands, ReviewVM, ReviewRowVM } from '../../contracts/review';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConfidenceBadge } from '../components/ConfidenceBadge';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { Screen } from '../components/Screen';
import { Skeleton } from '../components/Skeleton';
import { TextField } from '../components/TextField';
import { TypeChip } from '../components/TypeChip';

export interface ReviewScreenProps {
  vm: ReviewVM;
  state: ScreenState;
  commands: ReviewCommands;
}

const SKELETON_ROWS = 4;

/**
 * Review — what the app heard, and what it thinks it heard.
 *
 * The transcript is the source of truth and is edited as a whole; the extracted rows sit under it
 * with their type visible, and low-confidence rows are pinned to the top so a mistake is seen
 * before it is saved rather than after.
 */
export function ReviewScreen({ vm, state, commands }: ReviewScreenProps) {
  const theme = useTheme();
  const t = useT();
  const [draft, setDraft] = useState(vm.transcript);

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[4] },
      section: { marginBottom: theme.space[5] },
      sectionTitle: { marginBottom: theme.space[2] },
      row: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: theme.space[2],
        paddingVertical: theme.space[3],
        paddingHorizontal: theme.space[3],
        minHeight: theme.size.touchTarget,
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
      },
      actions: { gap: theme.space[2] },
      skeleton: { gap: theme.space[2] },
    }),
    [theme],
  );

  // Low confidence first: the rows most likely to be wrong are the ones to look at first.
  const rows: ReviewRowVM[] = [...vm.rows].sort((a, b) => Number(b.lowConfidence) - Number(a.lowConfidence));

  const row = (item: ReviewRowVM) => (
    <View
      key={item.id}
      style={styles.row}
      accessible
      accessibilityLabel={t('review.a11y.row', {
        title: item.title,
        kind: item.kindLabel,
        confidence: item.lowConfidence ? t('review.a11y.confidence') : '',
      })}
    >
      <TypeChip kind={item.kind} />
      <AppText variant="body" style={{ flex: 1 }}>
        {item.title}
      </AppText>
      <ConfidenceBadge visible={item.lowConfidence} />
      <Button label={t('common.edit')} onPress={() => commands.editRow(item.id)} variant="ghost" />
    </View>
  );

  return (
    <Screen scroll>
      <View style={styles.header}>
        <AppText variant="title" accessibilityRole="header">
          {vm.title}
        </AppText>
      </View>

      {state.status === 'loading' || vm.status === 'loading' ? (
        <View style={styles.skeleton}>
          <Skeleton height={theme.type.title.lineHeight} label={t('common.loading')} />
          {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
            <Skeleton key={index} height={theme.size.touchTarget} label={t('common.loading')} />
          ))}
        </View>
      ) : state.status === 'error' || vm.status === 'error' ? (
        <InlineError
          message={state.errorMessage ?? vm.errorBody ?? t('review.error.body')}
          onRetry={commands.retry}
          retryLabel={t('common.retry')}
        />
      ) : vm.rows.length === 0 && vm.transcript.trim() === '' ? (
        <EmptyState title={vm.emptyTitle} body={vm.emptyBody} />
      ) : (
        <>
          <View style={styles.section}>
            <View style={styles.sectionTitle}>
              <AppText variant="chip" tone="tertiary" uppercase>
                {vm.transcriptLabel}
              </AppText>
            </View>
            <TextField
              label={t('review.transcript.title')}
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                commands.setTranscript(text);
              }}
              multiline
            />
            {vm.autoSaveSeconds ? (
              <AppText variant="caption" tone="tertiary">
                {t('review.autoSave', { seconds: vm.autoSaveSeconds })}
              </AppText>
            ) : null}
          </View>

          {rows.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.itemsLabel}
                </AppText>
              </View>
              <Card padded={false}>{rows.map(row)}</Card>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button label={vm.saveLabel} onPress={() => commands.save()} />
            <Button label={vm.editLaterLabel} onPress={commands.editLater} variant="ghost" />
          </View>
        </>
      )}
    </Screen>
  );
}
