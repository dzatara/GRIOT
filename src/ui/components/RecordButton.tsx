import { Pressable, View } from 'react-native';

import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';

export type RecordState = 'idle' | 'recording' | 'processing' | 'disabled';

/**
 * The primary capture control. Size comes from the token set; the only colour that ever
 * changes is the recording state, which is the one thing on this screen that must be
 * unmistakable.
 */
export function RecordButton({
  state,
  onPress,
  accessibilityLabel,
}: {
  state: RecordState;
  onPress: () => void;
  /** Overrides the derived name when the caller knows the intent better, e.g. "Start morning check-in". */
  accessibilityLabel?: string;
}) {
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
      accessibilityLabel={accessibilityLabel ?? label}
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
          width: theme.space[5],
          height: theme.space[5],
          // A square says "stop", a circle says "record" — the shape carries the change.
          borderRadius: recording ? theme.radius.sm : theme.space[5] / 2,
          backgroundColor: theme.color.onAccent,
        }}
      />
    </Pressable>
  );
}
