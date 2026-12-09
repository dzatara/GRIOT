import { View } from 'react-native';

import type { ItemKind } from '../../contracts/common';
import { useT } from '../i18n/useT';
import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

/**
 * Kind label. One visual style for every kind — colour is reserved for state that matters
 * (confidence, recording), so eight pastel chips do not compete with the words.
 */
export function TypeChip({ kind }: { kind: ItemKind }) {
  const theme = useTheme();
  const t = useT();

  return (
    <View
      style={{
        backgroundColor: theme.color.accentSoft,
        borderRadius: theme.radius.sm,
        paddingHorizontal: theme.space[1],
        paddingVertical: theme.space[0],
        alignSelf: 'flex-start',
        // A chip is one unbreakable word: it must not be squeezed by a long title beside it.
        flexShrink: 0,
      }}
    >
      <AppText
        numberOfLines={1}
        variant="chip" style={{ color: theme.color.accent }}>
        {t(`kind.${kind}`)}
      </AppText>
    </View>
  );
}
