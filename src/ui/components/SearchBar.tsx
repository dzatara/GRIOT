import { Pressable, TextInput, View } from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}

export function SearchBar({ value, onChangeText, placeholder }: SearchBarProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: theme.size.touchTarget,
        borderRadius: theme.radius.md,
        borderWidth: theme.size.hairline,
        borderColor: theme.color.hairline,
        backgroundColor: theme.color.surface,
        paddingHorizontal: theme.space[3],
      }}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.color.textTertiary}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        style={{ flex: 1, color: theme.color.text, fontSize: theme.type.body.size }}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={theme.space[2]}
          style={{ minHeight: theme.size.touchTarget, justifyContent: 'center' }}
        >
          <AppText variant="caption" tone="secondary">
            ✕
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
