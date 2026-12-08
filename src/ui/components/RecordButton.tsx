import { Pressable, View } from 'react-native';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';

export type RecordState = 'idle' | 'recording' | 'processing' | 'disabled';

/**
 * The primary capture control. Size comes from the token set; the only colour that ever
 * changes is the recording state, which is the one thing on this screen that must be
 * unmistakable.
 */
export function RecordButton({ state, onPress }: { state: RecordState; onPress: () => void }) {
  const theme = useTheme();
  const t = useT();
  const disabled = state === 'disabled' || state === 'processing';
  const recording = state === 'recording';

  const label =
    state === 'recording'
      ? t('checkin.stop')
      : state === 'processing'
        ? t('checkin.processing')
        : t('checkin.record');

  const background = recording
    ? theme.color.recording
    : state === 'disabled'
      ? theme.color.surface
      : theme.color.accent;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: recording, busy: state === 'processing' }}
      style={({ pressed }) => ({
        width: theme.size.recordButton,
        height: theme.size.recordButton,
        borderRadius: theme.size.recordButton / 2,
        backgroundColor: background,
        borderWidth: state === 'disabled' ? theme.size.hairline : 0,
        borderColor: theme.color.hairline,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed || state === 'disabled' ? theme.opacity.disabled : 1,
      })}
    >
      <View
        style={{
          width: recording ? theme.space[5] : theme.space[5],
          height: recording ? theme.space[5] : theme.space[5],
          borderRadius: recording ? theme.radius.sm : theme.space[5] / 2,
          backgroundColor: recording ? theme.color.onAccent : theme.color.onAccent,
        }}
      />
    </Pressable>
  );
}
