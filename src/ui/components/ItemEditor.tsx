import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { Button } from './Button';
import { TextField } from './TextField';

export interface ItemEditorValue {
  title: string;
  startLabel?: string;
  durationLabel?: string;
}

/**
 * Inline edit of one item. Validation is stated in words under the field rather than
 * signalled with a colour, and a blank title cannot be saved.
 */
export function ItemEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: ItemEditorValue;
  onSave: (value: ItemEditorValue) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const [title, setTitle] = useState(initial.title);
  const [startLabel, setStartLabel] = useState(initial.startLabel ?? '');
  const [durationLabel, setDurationLabel] = useState(initial.durationLabel ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    if (title.trim().length === 0) {
      setError('A title is required');
      return;
    }
    setError(null);
    onSave({ title: title.trim(), startLabel, durationLabel });
  };

  return (
    <View style={{ gap: theme.space[3] }}>
      <TextField
        label="Title"
        value={title}
        onChangeText={setTitle}
        error={error ?? undefined}
      />
      <TextField label="Time" value={startLabel} onChangeText={setStartLabel} placeholder="09:00" />
      <TextField label="Duration" value={durationLabel} onChangeText={setDurationLabel} placeholder="30 min" />
      <View style={{ flexDirection: 'row', gap: theme.space[2] }}>
        <Button label="Save" onPress={save} />
        <Button label="Cancel" onPress={onCancel} variant="ghost" />
      </View>
    </View>
  );
}
