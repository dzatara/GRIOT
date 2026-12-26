import { useMemo, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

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
import { CheckInTypeInstead } from '../components/CheckInTypeInstead';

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
      // The sheet is taller than its contents, so the controls take the slack and sit at its foot,
      // where a thumb already is. This is what the review asked for: not a bigger button, a nearer one.
      controls: {
        flex: 1,
        alignItems: 'center' as const,
        justifyContent: 'flex-end' as const,
        gap: theme.space[3],
        marginTop: theme.space[5],
      },
      meta: { flexDirection: 'row' as const, justifyContent: 'space-between' as const },
      item: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: theme.space[2],
        paddingVertical: theme.space[2],
      },
      stack: { gap: theme.space[3] },
      // Thumb reach: the primary action lives at the foot of the sheet, not mid-screen.
      foot: { alignItems: 'center' as const, gap: theme.space[2], paddingTop: theme.space[4] },

      /*
       * The transcript block. Bounded rather than free-growing: a five-minute thought would otherwise push the
       * three actions off the bottom of the sheet, and the buttons are what the screen is for.
       */
      transcriptBlock: { gap: theme.space[1] },
      transcriptScroll: {
        maxHeight: theme.size.touchTarget * 4,
        borderRadius: theme.radius.md,
        backgroundColor: theme.color.surface,
        borderWidth: theme.size.hairline,
        borderColor: theme.color.hairline,
      },
      transcriptContent: { padding: theme.space[3] },

      // The review fills the sheet, so its controls land at the foot of it rather than mid-screen.
      review: { flex: 1, justifyContent: 'space-between' as const, gap: theme.space[4] },
      reviewBody: { flex: 1, gap: theme.space[3] },

      // The extracted items are a footnote to the text, so the title may wrap to two lines rather than
      // stretching the row to the width of a paragraph.
      itemTitle: { flex: 1 },
      // The extracted items are a footnote to the words now, not the point of the screen.
      itemList: { gap: theme.space[1] },

      // Correct, take it again, keep: three equal controls in one row at the foot of the sheet.
      actionsRow: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        gap: theme.space[2],
      },
      action: { flex: 1 },
    }),
    [theme],
  );

  const loading = state.status === 'loading' || vm.phase === 'processing';

  return (
    <AppSheet
      visible={visible}
      onDismiss={commands.dismiss}
      title={vm.sheetTitle}
      showTitle={false}
      onPullUp={vm.phase === 'ready' ? commands.typeInstead : undefined}
    >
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
            message={vm.errorMessage ?? state.errorMessage ?? t('review.error.body')}
            onRetry={commands.startRecording}
            retryLabel={t('common.retry')}
          />
          {/*
            The way out of a failed take is to write it, not to "resume" a draft that may not exist: the
            Resume button appeared whenever the copy existed, which is always, and it did nothing on a first
            check-in.
          */}
          <Button label={vm.typeInsteadLabel} onPress={commands.typeInstead} variant="secondary" />
        </View>
      ) : loading ? (
        <View style={styles.stack}>
          <Skeleton height={theme.type.title.lineHeight * 2} label={t('common.loading')} />
          <Skeleton height={theme.size.touchTarget} width="60%" label={t('common.loading')} />
        </View>
      ) : vm.phase === 'review' ? (
        /*
         * The review owns the whole sheet, and the buttons sit at its foot.
         *
         * It used to be stacked under the prompt card, which put the three controls somewhere in the middle
         * of the screen and left them below the fold on a long transcript. The prompt has been answered by
         * this point: the person is looking at their words, deciding whether to keep them.
         */
        <View style={styles.review}>
          <View style={styles.reviewBody}>
            {vm.partialLabel ? (
              // Not an error and not a success: part of the recording produced no words. Saying so
              // beats letting a gap pass as a complete entry.
              <AppText variant="caption" tone="secondary" accessibilityLiveRegion="polite">
                {vm.partialLabel}
              </AppText>
            ) : null}

            <View style={styles.transcriptBlock}>
              <AppText variant="caption" tone="tertiary">
                {vm.transcriptLabel}
              </AppText>
              {vm.editingTranscript ? (
                <TranscriptField
                  value={vm.transcript ?? ''}
                  onChange={commands.setTranscript}
                  label={vm.transcriptLabel}
                />
              ) : (
                <ScrollView
                  style={styles.transcriptScroll}
                  contentContainerStyle={styles.transcriptContent}
                  showsVerticalScrollIndicator
                  accessibilityLabel={`${vm.transcriptLabel}: ${vm.transcript ?? ''}`}
                >
                  <AppText variant="body">{vm.transcript ?? ''}</AppText>
                </ScrollView>
              )}
            </View>

            {vm.items.length > 0 ? (
              <View style={styles.itemList}>
                {vm.items.map((item) => (
                  <View key={item.id} style={styles.item}>
                    <AppText variant="caption" tone="secondary">
                      {item.timeLabel ?? ''}
                    </AppText>
                    <AppText variant="caption" style={styles.itemTitle} numberOfLines={2}>
                      {item.title}
                    </AppText>
                    <ConfidenceBadge visible={item.lowConfidence} />
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {/* Three equal controls in one row at the foot of the sheet: correct the words, take it again,
              keep it. Save is the only filled one, because it is the one that ends the task. */}
          <View style={styles.actionsRow}>
            <View style={styles.action}>
              <Button
                fullWidth
                label={vm.editingTranscript ? vm.doneEditingLabel : vm.editLabel}
                onPress={commands.toggleEditing}
                variant="secondary"
              />
            </View>
            <View style={styles.action}>
              <Button fullWidth label={vm.reRecordLabel} onPress={commands.reRecord} variant="secondary" />
            </View>
            <View style={styles.action}>
              <Button fullWidth label={vm.savedLabel} onPress={commands.save} disabled={!vm.canSave} />
            </View>
          </View>
        </View>
      ) : (
        <>
          <PromptCard type={vm.type} prompt={vm.prompt} />
          {vm.phase === 'typing' ? (
            <TypedEditor vm={vm} onSubmit={commands.submitText} />
          ) : null}
          {/* The field sits above the control, and the control sits at the foot of the sheet where a
              thumb reaches without shifting the phone. The order is the requirement: swapping these
              two is what puts the primary action in the bottom third of the screen. */}
          <View style={styles.controls}>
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
              <View style={styles.foot}>
                {vm.phase === 'ready' ? (
                  // Above the record button on purpose. Android claims upward swipes that start in its
                  // bottom gesture band, so a swipe handle placed at the very foot of the screen is dead -
                  // taps survive there, drags do not. The primary action keeps the bottom; the gesture
                  // sits one row up, where a drag is actually delivered to the app.
                  <CheckInTypeInstead
                    label={vm.typeInsteadLabel}
                    hint={t('checkin.swipeForText')}
                    onTrigger={commands.typeInstead}
                  />
                ) : null}
                <RecordButton
                  state={vm.phase === 'recording' ? 'recording' : 'idle'}
                  onPress={vm.phase === 'recording' ? commands.stopRecording : commands.startRecording}
                  accessibilityLabel={
                    vm.phase === 'recording' ? vm.stopLabel : vm.recordLabel
                  }
                />
              </View>
            </View>
        </>
      )}
    </AppSheet>
  );
}

/**
 * The typed check-in: the same entry, without a microphone.
 *
 * Kept in this file because it shares the sheet's vocabulary and has no other caller. The submit button is
 * disabled while the box is empty rather than failing on press - an entry of no words is not an entry.
 */
function TypedEditor({ vm, onSubmit }: { vm: CheckInVM; onSubmit: (text: string) => void }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  return (
    <View style={{ gap: theme.space[3] }}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={vm.typedPlaceholder}
        placeholderTextColor={theme.color.textTertiary}
        multiline
        autoFocus
        textAlignVertical="top"
        accessibilityLabel={vm.typedPlaceholder}
        style={{
          minHeight: theme.size.touchTarget * 2,
          borderRadius: theme.radius.md,
          borderWidth: theme.size.hairline,
          borderColor: theme.color.hairline,
          padding: theme.space[3],
          color: theme.color.text,
          fontSize: theme.type.body.size,
        }}
      />
      <Button label={vm.submitLabel} onPress={() => onSubmit(text)} disabled={!text.trim()} />
    </View>
  );
}

/**
 * The transcript, opened for correction.
 *
 * A field rather than text plus a modal: the person is fixing a word the recogniser misheard, and every step
 * between the mistake and the fix costs them the correction. Changes stay local until Save, so a stray
 * keystroke never edits the entry behind their back.
 */
function TranscriptField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (text: string) => void;
  label: string;
}) {
  const theme = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      multiline
      autoFocus
      textAlignVertical="top"
      accessibilityLabel={label}
      style={{
        minHeight: theme.size.touchTarget * 3,
        maxHeight: theme.size.touchTarget * 4,
        borderRadius: theme.radius.md,
        borderWidth: theme.size.hairline,
        borderColor: theme.color.accent,
        backgroundColor: theme.color.surface,
        padding: theme.space[3],
        color: theme.color.text,
        fontSize: theme.type.body.size,
        lineHeight: theme.type.body.lineHeight,
      }}
    />
  );
}
