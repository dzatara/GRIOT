import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SettingsSheetCommands, SettingsSheetVM } from '../../features/settings/useSettingsSheet';
import { useTheme, type Theme } from '../theme/useTheme';
import { AppSheet } from './AppSheet';
import { AppText } from './AppText';

/**
 * The settings flyout: a gear in the tab bar opens this over whatever is on screen.
 *
 * Rows are full-width targets, not switches or chips — the same lesson as the review's row complaints:
 * anything you are meant to hit is at least 44 points and labelled with what it does.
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

  const rows: { id: string; label: string; value: string; onPress: () => void }[] = [
    { id: 'language', label: vm.rows[0]!.label, value: vm.rows[0]!.value, onPress: commands.toggleLanguage },
    { id: 'private', label: vm.rows[1]!.label, value: vm.rows[1]!.value, onPress: commands.togglePrivate },
    { id: 'crash', label: vm.rows[2]!.label, value: vm.rows[2]!.value, onPress: commands.shareCrashLog },
  ];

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
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              onPress={row.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${row.label}: ${row.value}`}
              style={[styles.row, index < rows.length - 1 ? styles.divider : null]}
            >
              <AppText variant="body" style={styles.rowLabel}>
                {row.label}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {row.value}
              </AppText>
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
    close: {
      minHeight: size.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
    },
  });
}
