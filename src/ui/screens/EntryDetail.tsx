import { useMemo } from 'react';
import { Image, View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { EntryDetailCommands, EntryDetailVM } from '../../contracts/entryDetail';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { Screen } from '../components/Screen';
import { Skeleton } from '../components/Skeleton';
import { TimelineRow } from '../components/TimelineRow';

export interface EntryDetailScreenProps {
  vm: EntryDetailVM;
  state: ScreenState;
  commands: EntryDetailCommands;
}

/**
 * One day, opened. The transcript is the record; the items and media are what was derived from it,
 * and delete sits at the bottom where it cannot be hit while scrolling.
 */
export function EntryDetailScreen({ vm, state, commands }: EntryDetailScreenProps) {
  const theme = useTheme();
  const t = useT();

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[4], gap: theme.space[1] },
      section: { marginBottom: theme.space[5] },
      sectionTitle: { marginBottom: theme.space[2] },
      tags: { flexDirection: 'row' as const, gap: theme.space[1], flexWrap: 'wrap' as const },
      media: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: theme.space[2] },
      photo: {
        width: theme.size.touchTarget * 2,
        height: theme.size.touchTarget * 2,
        borderRadius: theme.radius.sm,
      },
      addPhoto: { alignItems: 'flex-start' as const },
      actions: { gap: theme.space[2], marginBottom: theme.space[6] },
      skeleton: { gap: theme.space[2] },
    }),
    [theme],
  );

  const isEmpty = vm.transcript.trim() === '' && vm.items.length === 0 && vm.media.length === 0;

  return (
    <Screen scroll>
      <View style={styles.header}>
        <AppText variant="caption" tone="tertiary" uppercase>
          {vm.dateLabel}
        </AppText>
        <AppText variant="title" accessibilityRole="header">
          {vm.title}
        </AppText>
      </View>

      {state.status === 'loading' || vm.status === 'loading' ? (
        <View style={styles.skeleton}>
          <Skeleton height={theme.size.touchTarget} label={t('common.loading')} />
          <Skeleton height={theme.size.textArea} label={t('common.loading')} />
        </View>
      ) : state.status === 'error' || vm.status === 'error' ? (
        <InlineError
          message={state.errorMessage ?? t('review.error.body')}
          onRetry={commands.retry}
          retryLabel={t('common.retry')}
        />
      ) : isEmpty ? (
        <EmptyState title={vm.emptyTitle} body={vm.emptyBody} />
      ) : (
        <>
          {vm.transcript.trim() !== '' ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.transcriptLabel}
                </AppText>
              </View>
              <Card>
                <AppText variant="body">{vm.transcript}</AppText>
              </Card>
            </View>
          ) : null}

          {vm.items.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.itemsLabel}
                </AppText>
              </View>
              <Card padded={false}>
                {vm.items.map((item) => (
                  // Read-only here: this screen shows an entry's items, it does not edit them.
                  <TimelineRow key={item.id} item={item} onComplete={() => {}} onDelete={() => {}} />
                ))}
              </Card>
            </View>
          ) : null}

          {vm.media.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.mediaLabel}
                </AppText>
              </View>
              <View style={styles.media}>
                {vm.media.map((item) =>
                  item.kind === 'audio' ? (
                    <Button
                      key={item.id}
                      label={`${vm.playing ? vm.pauseLabel : vm.playLabel} · ${item.label}`}
                      variant="secondary"
                      onPress={vm.playing ? commands.pause : commands.play}
                    />
                  ) : item.uri ? (
                    // The thumbnail is the media: a photo listed by name only would be a caption for nothing.
                    <Image
                      key={item.id}
                      source={{ uri: item.uri }}
                      accessible
                      accessibilityLabel={item.label}
                      style={styles.photo}
                    />
                  ) : (
                    <AppText key={item.id} variant="body" tone="secondary">
                      {item.label}
                    </AppText>
                  ),
                )}
              </View>
            </View>
          ) : null}

          {/* Always available, not only when something is attached: this is the way in. */}
          <View style={styles.addPhoto}>
            <Button label={vm.addPhotoLabel} variant="secondary" onPress={() => commands.addPhoto('library')} />
          </View>

          {vm.tags.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.tagsLabel}
                </AppText>
              </View>
              <View style={styles.tags}>
                {vm.tags.map((tag) => (
                  <Chip key={tag} label={tag} tone="neutral" />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button label={vm.exportLabel} onPress={commands.exportEntry} variant="secondary" />
            <Button label={vm.deleteLabel} onPress={commands.remove} variant="ghost" />
          </View>
        </>
      )}
    </Screen>
  );
}
