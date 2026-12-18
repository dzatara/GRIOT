import { StyleSheet, View } from 'react-native';

import type { EditTaskVM as VM } from '../../contracts/editTask';
import type { EditTaskCommands } from '../../contracts/editTask';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { SelectChip } from '../components/SelectChip';
import { TextField } from '../components/TextField';

export interface EditTaskSheetProps {
  vm: VM;
  commands: EditTaskCommands;
}

/**
 * A task's own properties, in a sheet: importance, time needed, tags, and which day it belongs to.
 *
 * Each control is a labelled, pressable control rather than a gesture, and the chosen value is announced as
 * selected so a screen reader hears the state rather than inferring it from colour.
 */
export function EditTaskSheet({ vm, commands }: EditTaskSheetProps) {
  const t = useT();
  const theme = useTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <AppText variant="chip" tone="tertiary" uppercase>
          {t('edit.title')}
        </AppText>
        <AppText variant="title" numberOfLines={2}>
          {vm.title}
        </AppText>
        {vm.carriedFrom ? (
          <AppText variant="caption" tone="tertiary">
            {t('today.carriedFrom', { day: vm.carriedFrom })}
          </AppText>
        ) : null}
      </View>

      <Card>
        <View style={styles.group}>
          <AppText variant="caption" tone="secondary">
            {t('edit.importance.label')}
          </AppText>
          <View style={styles.chips}>
            {vm.importanceOptions.map((option) => (
              <SelectChip
                key={option.value}
                label={option.label}
                selected={vm.importance === option.value}
                onPress={() => commands.setImportance(option.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="caption" tone="secondary">
            {t('edit.duration.label')}
          </AppText>
          <View style={styles.chips}>
            {vm.durationOptions.map((minutes) => (
              <SelectChip
                key={minutes}
                label={t('item.duration', { count: minutes })}
                selected={vm.duration === minutes}
                onPress={() => commands.setDuration(vm.duration === minutes ? null : minutes)}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <AppText variant="caption" tone="secondary">
            {vm.tagsLabel}
          </AppText>
          <TextField
            label={vm.tagsLabel}
            value={vm.tags}
            onChangeText={commands.setTags}
            placeholder={vm.tagsPlaceholder}
          />
        </View>
      </Card>

      <View style={styles.moves}>
        <Button label={vm.moveTodayLabel} variant="secondary" onPress={() => commands.moveTo(0)} />
        <Button label={vm.moveTomorrowLabel} variant="secondary" onPress={() => commands.moveTo(1)} />
      </View>

      <View style={styles.actions}>
        <Button label={vm.cancelLabel} variant="ghost" onPress={commands.close} />
        <Button label={vm.saveLabel} onPress={commands.save} />
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>) {
  return StyleSheet.create({
    root: { gap: theme.space[3] },
    header: { gap: theme.space[1] },
    group: { gap: theme.space[2] },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
    moves: { flexDirection: 'row', gap: theme.space[2] },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.space[2] },
  });
}
