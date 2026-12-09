import { TextInput, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  keyboardType?: 'default' | 'number-pad';
  /** Multi-line fields grow to the transcript height instead of one touch target. */
  multiline?: boolean;
}

/**
 * An error is announced, not just coloured: the message is rendered and the field reports
 * `invalid`, so a screen reader user is not left guessing why the border turned red.
 */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  disabled = false,
  keyboardType = 'default',
  multiline = false,
}: TextFieldProps) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.space[1] }}>
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.color.textTertiary}
        editable={!disabled}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        // React Native has no `invalid` accessibility state. The error is folded into the
        // field's name so a screen reader says it on focus instead of only turning a border red.
        accessibilityLabel={error ? `${label}. ${error}` : label}
        accessibilityState={{ disabled }}
        style={{
          minHeight: multiline ? theme.size.textArea : theme.size.touchTarget,
          borderRadius: theme.radius.md,
          borderWidth: theme.size.hairline,
          borderColor: error ? theme.color.recording : theme.color.hairline,
          backgroundColor: theme.color.surface,
          paddingHorizontal: theme.space[3],
          paddingVertical: multiline ? theme.space[2] : 0,
          color: theme.color.text,
          fontSize: theme.type.body.size,
          opacity: disabled ? theme.opacity.disabled : 1,
        }}
      />
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
