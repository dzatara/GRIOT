import { useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  Pressable,
  View,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../theme/useTheme';
import { AppText } from './AppText';

export interface AppSheetProps {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  children: React.ReactNode;
  /** Fraction of the screen height the sheet occupies when open. */
  heightRatio?: number;
  /** Set false when the sheet's own content already names it; the title stays the a11y name. */
  showTitle?: boolean;
  /**
   * A deliberate pull upward inside the sheet. The check-in sheet uses it to reveal the keyboard editor:
   * the sheet has no room for another control, and a gesture is what the review asked for. It lives here
   * because this responder is the only one that reliably receives drags inside the sheet on the device.
   */
  onPullUp?: () => void;
}

/** How far a drag must travel before it counts as a deliberate pull, up or down. */
const PULL_DISTANCE = 40;
const DISMISS_DISTANCE = 90;

/**
 * The translucent bottom sheet. Two behaviours worth knowing:
 *
 * - Dragging down past a short distance dismisses; a shorter drag springs back.
 * - With Reduce Motion on, the sheet appears and disappears without travel, because a
 *   sliding sheet is exactly the kind of movement that setting exists to stop.
 *
 * It is modal to assistive tech, so a screen reader cannot wander into the screen behind.
 */
export function AppSheet({
  visible,
  onDismiss,
  title,
  children,
  heightRatio = 0.62,
  showTitle = true,
  onPullUp,
}: AppSheetProps) {
  const theme = useTheme();
  const translateY = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduceMotion.current = enabled;
    });
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 4,
        onPanResponderMove: (_event, gesture) => {
          if (gesture.dy > 0) translateY.setValue(gesture.dy);
        },
        onPanResponderRelease: (_event, gesture) => {
          // A pull upward is not a dismissal; when the sheet offers one, it runs here. This responder is
          // the only one that reliably receives drags inside the sheet - a child PanResponder under the
          // sheet's own did not, on the device.
          if (gesture.dy <= -PULL_DISTANCE && onPullUp) {
            onPullUp();
            translateY.setValue(0);
            return;
          }
          if (gesture.dy > DISMISS_DISTANCE) {
            onDismiss();
            translateY.setValue(0);
            return;
          }
          if (reduceMotion.current) {
            translateY.setValue(0);
            return;
          }
          Animated.spring(translateY, {
            toValue: 0,
            damping: theme.motion.spring.damping,
            stiffness: theme.motion.spring.stiffness,
            useNativeDriver: true,
          }).start();
        },
      }),
    [onDismiss, onPullUp, theme.motion.spring.damping, theme.motion.spring.stiffness, translateY],
  );

  if (!visible) return null;

  const sheetStyle: ViewStyle = {
    height: `${Math.round(heightRatio * 100)}%` as unknown as number,
    backgroundColor: theme.color.sheet,
    borderTopLeftRadius: theme.radius.sheet,
    borderTopRightRadius: theme.radius.sheet,
    padding: theme.space[5],
  };

  return (
    <View
      accessibilityViewIsModal
      style={{ position: 'absolute', inset: 0, justifyContent: 'flex-end' } as ViewStyle}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Dismiss ${title}`}
        onPress={onDismiss}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: theme.color.scrim,
          opacity: theme.sheet.scrimOpacity,
        } as ViewStyle}
      />
      <Animated.View
        accessibilityLabel={title}
        style={[sheetStyle, { transform: [{ translateY }] }]}
        {...panResponder.panHandlers}
      >
        <View
          style={{
            alignSelf: 'center',
            width: theme.space[6] + theme.space[1],
            height: theme.space[0] + 4,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.color.hairline,
            marginBottom: theme.space[4],
          }}
        />
        {showTitle ? (
          <AppText variant="caption" tone="tertiary" uppercase>
            {title}
          </AppText>
        ) : null}
        <View style={{ height: theme.space[3] }} />
        {children}
      </Animated.View>
    </View>
  );
}
