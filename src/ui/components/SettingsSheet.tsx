import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { SettingsSheetCommands, SettingsSheetVM } from '../../features/settings/useSettingsSheet';
import { useTheme, type Theme } from '../theme/useTheme';
import { AppSheet } from './AppSheet';
import { AppText } from './AppText';
import { Button } from './Button';

/**
 * The settings flyout: a gear in the tab bar opens this over whatever is on screen.
 *
 * Rows are full-width targets, not switches or chips — the same lesson as the review's row complaints:
 * anything you want touched is at least 44 points and labelled with what it does.
 *
 * "Erase everything" does not act on the first press. It replaces the sheet's contents with a confirmation
 * that names what will go and asks for a word to be typed: a destructive action answered by one tap is a trap
 * for a thumb and a habit. The word is not security theatre — it is the difference between deciding and
 * reacting.
 */
export function SettingsSheet({
  vm,
  commands,
  visible,
}: {
  vm: SettingsSheetVM;
  commands: SettingsSheetCommands;
  visible: boolean;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [focusVisible, setFocusVisible] = useState(false);

  const rowPress: Record<string, () => void> = {
    language: commands.toggleLanguage,
    private: commands.togglePrivate,
    crash: commands.shareCrashLog,
    erase: commands.openErase,
  };

  if (vm.erase.stage !== 'closed') {
    const confirming = vm.erase.stage === 'confirm';

    return (
      <AppSheet visible={visible} onDismiss={commands.closeErase} title={vm.erase.title} showTitle={false}>
        <View style={styles.confirm}>
          <AppText variant="title" accessibilityRole="header">
            {vm.erase.title}
          </AppText>
          <AppText variant="body" tone="secondary">
            {vm.erase.body}
          </AppText>

          {confirming ? (
            <>
              <TextInput
                value={vm.erase.typed}
                onChangeText={commands.setEraseText}
                // Capitalised, no autocorrect, no suggestions: the field is not a sentence.
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder={vm.erase.hint}
                placeholderTextColor={theme.color.textTertiary}
                accessibilityLabel={vm.erase.hint}
                accessibilityHint={vm.erase.body}
                style={styles.field}
                onFocus={() => setFocusVisible(true)}
                onBlur={() => setFocusVisible(false)}
              />
              <View style={styles.actions}>
                <Button label={vm.erase.cancelLabel} variant="secondary" onPress={commands.closeErase} />
                <Button
                  label={vm.erase.actionLabel}
                  onPress={commands.erase}
                  disabled={!vm.erase.ready}
                  accessibilityLabel={vm.erase.actionLabel}
                />
              </View>
              {focusVisible ? null : (
                <AppText variant="caption" tone="tertiary">
                  {vm.erase.hint}
                </AppText>
              )}
            </>
          ) : (
            <>
              <AppText
                variant="body"
                tone="secondary"
                accessibilityLiveRegion="polite"
                style={vm.erase.stage === 'failed' ? styles.destructive : undefined}
              >
                {vm.erase.stage === 'done' ? vm.erase.doneLabel : (vm.erase.failureLabel ?? vm.erase.doneLabel)}
              </AppText>
              <Button label={vm.closeLabel} onPress={commands.close} />
            </>
          )}
        </View>
      </AppSheet>
    );
  }

  return (
    <AppSheet visible={visible} onDismiss={commands.close} title={vm.title} showTitle={false}>
      <View style={styles.body}>
        <AppText variant="title" accessibilityRole="header">
          {vm.title}
        </AppText>

        {/* The persona line: computed from what the journal already holds, not a settings field nobody
            would fill in. */}
        <View style={styles.persona}>
          <AppText variant="caption" tone="tertiary" uppercase>
            {vm.personaLabel}
          </AppText>
          <AppText variant="body">{vm.personaValue}</AppText>
        </View>

        <View>
          {vm.rows.map((row, index) => (
            <Pressable
              key={row.id}
              onPress={rowPress[row.id]}
              accessibilityRole="button"
              accessibilityLabel={row.value ? `${row.label}: ${row.value}` : row.label}
              style={[styles.row, index < vm.rows.length - 1 ? styles.divider : null]}
            >
              <AppText variant="body" style={[styles.rowLabel, row.destructive ? styles.destructive : null]}>
                {row.label}
              </AppText>
              {row.value ? (
                <AppText variant="caption" tone="secondary">
                  {row.value}
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={commands.close}
          accessibilityRole="button"
          accessibilityLabel={vm.closeLabel}
          style={styles.close}
        >
          <AppText variant="bodyStrong">{vm.closeLabel}</AppText>
        </Pressable>
      </View>
    </AppSheet>
  );
}

function makeStyles(theme: Theme) {
  const { color, space, size, radius } = theme;
  return StyleSheet.create({
    body: { gap: space[4] },
    persona: { gap: space[1] },
    row: {
      minHeight: size.touchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space[3],
      paddingVertical: space[3],
    },
    divider: { borderBottomWidth: size.hairline, borderBottomColor: color.hairline },
    rowLabel: { flex: 1 },
    destructive: { color: color.recording },
    close: {
      minHeight: size.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
    },
    confirm: { gap: space[4] },
    field: {
      minHeight: size.touchTarget,
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
      paddingHorizontal: space[3],
      color: color.text,
      fontSize: theme.type.body.size,
    },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2] },
  });
}
