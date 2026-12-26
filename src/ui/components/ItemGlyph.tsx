import { useMemo } from 'react';
import { View } from 'react-native';
import { ClipboardList, Quote } from 'lucide-react-native';

import type { ItemKind } from '../../contracts/common';
import { useTheme } from '../theme/useTheme';

/**
 * Which kind of row this is, drawn by a proper icon set rather than by hand.
 *
 * A day mixes two things that are not the same: work to do, and things that were said. "Call the studio" could
 * be either, so the row says which before you read a word — a clipboard for a task, quotation marks for
 * anything written down.
 *
 * The icons come from Lucide (ISC licensed, SVG, tree-shaken to the two shapes used here) over
 * react-native-svg, replacing an earlier pair drawn with plain views. Hand-drawing a clipboard is exactly the
 * kind of work an icon set exists to do better, and stroke weight, corner radius and optical alignment come out
 * consistent with each other for free.
 *
 * Both marks are hidden from assistive technology: the row's own name already ends with "Task" or "Note", and a
 * screen reader that also read the glyph would say the kind twice.
 */
export function ItemGlyph({ kind, dimmed = false }: { kind: ItemKind; dimmed?: boolean }) {
  const theme = useTheme();

  const size = useMemo(() => Math.round(theme.size.icon * 0.8), [theme.size.icon]);

  return (
    <View
      testID={kind === 'task' ? 'glyph-task' : 'glyph-note'}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ opacity: dimmed ? theme.opacity.disabled : 1 }}
    >
      {kind === 'task' ? (
        <ClipboardList
          size={size}
          color={theme.color.textTertiary}
          strokeWidth={theme.size.iconStroke}
          // Rounded caps match the type: a blunt 90° line looks like a different family next to the text.
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <Quote
          size={size}
          color={theme.color.textTertiary}
          strokeWidth={theme.size.iconStroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </View>
  );
}
