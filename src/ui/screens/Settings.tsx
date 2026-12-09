import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import type { ScreenState } from '../../contracts/common';
import type { SettingsCommands, SettingsRowVM, SettingsVM } from '../../contracts/settings';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { InlineError } from '../components/InlineError';
import { Screen } from '../components/Screen';
import { Skeleton } from '../components/Skeleton';

export interface SettingsScreenProps {
  vm: SettingsVM;
  state: ScreenState;
  commands: SettingsCommands;
}

const SKELETON_ROWS = 5;

/**
 * Settings. Every row is a gateway, not a control: the value on the right is read-only here so
 * that nothing consequential (deleting everything, changing privacy level) happens in a list that
 * a thumb can scroll past.
 */
export function SettingsScreen({ vm, state, commands }: SettingsScreenProps) {
  const theme = useTheme();
  const t = useT();

  const styles = useMemo(
    () => ({
      header: { marginBottom: theme.space[4] },
      focus: { marginBottom: theme.space[5], gap: theme.space[1] },
      section: { marginBottom: theme.space[4] },
      sectionTitle: { marginBottom: theme.space[2] },
      row: {
        flexDirection: 'row' as const,
        alignItems: 'center' as const,
        justifyContent: 'space-between' as const,
        gap: theme.space[3],
        minHeight: theme.size.touchTarget,
        paddingHorizontal: theme.space[3],
        borderBottomWidth: theme.size.hairline,
        borderBottomColor: theme.color.hairline,
      },
      skeleton: { gap: theme.space[2] },
    }),
    [theme],
  );

  const row = (item: SettingsRowVM) => (
    <Pressable
      key={item.id}
      onPress={() => commands.openRow(item.id)}
      accessibilityRole="button"
      accessibilityLabel={item.valueLabel ? `${item.label}, ${item.valueLabel}` : item.label}
      style={styles.row}
    >
      <AppText variant="body" tone={item.destructive ? 'danger' : 'primary'}>
        {item.label}
      </AppText>
      {item.valueLabel ? (
        <AppText variant="body" tone="secondary">
          {item.valueLabel}
        </AppText>
      ) : null}
    </Pressable>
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
          {Array.from({ length: SKELETON_ROWS }).map((_, index) => (
            <Skeleton key={index} height={theme.size.touchTarget} label={t('common.loading')} />
          ))}
        </View>
      ) : state.status === 'error' || vm.status === 'error' ? (
        <InlineError
          message={state.errorMessage ?? t('review.error.body')}
          onRetry={commands.retry}
          retryLabel={t('common.retry')}
        />
      ) : vm.sections.length === 0 ? (
        <EmptyState title={vm.emptyTitle} body={vm.emptyBody} />
      ) : (
        <>
          {vm.providers.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {vm.providersLabel}
                </AppText>
              </View>
              <Card padded={false}>
                {vm.providers.map((option) => (
                  <Pressable
                    key={option.id}
                    onPress={() =>
                      option.available
                        ? commands.selectProvider(option.id)
                        : commands.configureProvider(option.id)
                    }
                    accessibilityRole="radio"
                    accessibilityState={{ selected: option.selected, disabled: !option.available }}
                    accessibilityLabel={
                      option.available
                        ? `${option.label}. ${option.detail}`
                        : `${option.label}. ${option.reason ?? 'Not available'}`
                    }
                    style={styles.row}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText variant="body" tone={option.selected ? 'accent' : 'primary'}>
                        {option.label}
                      </AppText>
                      <AppText variant="caption" tone="tertiary">
                        {option.detail}
                      </AppText>
                      {!option.available && option.reason ? (
                        // The reason belongs under its own row, not squeezed against the right
                        // edge where it truncates into "Add a free Gemini…".
                        <AppText variant="caption" tone="secondary">
                          {option.reason}
                        </AppText>
                      ) : null}
                    </View>
                    {option.selected ? (
                      <AppText variant="caption" tone="accent">
                        ✓
                      </AppText>
                    ) : null}
                  </Pressable>
                ))}
              </Card>
            </View>
          ) : null}

          <Card>
            <View style={styles.focus}>
              <AppText variant="chip" tone="tertiary" uppercase>
                {vm.focusLabel}
              </AppText>
              <AppText variant="body">{vm.focusValue}</AppText>
              <Button label={vm.changeLabel} onPress={commands.changeFocus} variant="ghost" />
            </View>
          </Card>

          {vm.sections.map((section) => (
            <View key={section.id} style={styles.section}>
              <View style={styles.sectionTitle}>
                <AppText variant="chip" tone="tertiary" uppercase>
                  {section.title}
                </AppText>
              </View>
              <Card padded={false}>{section.rows.map(row)}</Card>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
