import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { useTheme, type Theme } from '../theme/useTheme';

/**
 * "Type instead", by pulling the sheet up.
 *
 * The gesture is the primary affordance, but a gesture is not an interface on its own: the same handle is a
 * real button with a label and a hint. On Android it has to be one — `onAccessibilityTap` is iOS-only, so a
 * TalkBack double-tap fires `onPress`, and a strip with a label and no press handler is unreachable. Both
 * paths call the same command, so there is one behaviour to keep correct.
 *
 * Disabled while recording: mid-recording the answer to "speak or type" has already been given.
 */
export function CheckInTypeInstead({
  label,
  hint,
  disabled = false,
  onTrigger,
}: {
  label: string;
  hint: string;
  disabled?: boolean;
  onTrigger: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [dragging, setDragging] = useState(false);

  // The pan handler is built once, so it reads the latest callback through a ref instead of capturing
  // the first render's closure.
  const trigger = useRef(onTrigger);
  trigger.current = onTrigger;
  const blocked = useRef(disabled);
  blocked.current = disabled;

  const pan = useRef(
    PanResponder.create({
      // Claimed in the capture phase: the Pressable inside takes the responder on touch-down, so a
      // bubbling handler here would never be consulted and the drag would be lost. Capture lets this
      // element take the gesture back, but only once the finger has actually moved upward - a tap still
      // belongs to the Pressable.
      onMoveShouldSetPanResponderCapture: (_event, gesture) =>
        !blocked.current && gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onMoveShouldSetPanResponder: (_event, gesture) =>
        !blocked.current && gesture.dy < -8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderGrant: () => setDragging(true),
      onPanResponderRelease: (_event, gesture) => {
        setDragging(false);
        if (!blocked.current && gesture.dy <= -24) trigger.current();
      },
      onPanResponderTerminate: () => setDragging(false),
    }),
  ).current;

  return (
    // The gesture lives on a plain View and the press on the Pressable inside it. Pressable runs its own
    // responder for taps, and mixing the two on one element lost the drag: on the Pixel the swipe did
    // nothing while the tap worked. Splitting them gives each gesture its own owner.
    <View {...pan.panHandlers} style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled }}
        onPress={disabled ? undefined : onTrigger}
        style={styles.handle}
      >
        <View style={[styles.bar, dragging ? styles.barDragging : null]} />
      </Pressable>
    </View>
  );
}

function makeStyles(theme: Theme) {
  const { color, space, radius } = theme;
  return StyleSheet.create({
    wrap: { alignSelf: 'center' },
    handle: {
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      // A handle you must hit is a poor affordance; the whole strip takes the touch.
      minHeight: 44,
      minWidth: 96,
      paddingHorizontal: space[4],
      borderRadius: radius.md,
    },
    bar: { width: 44, height: 4, borderRadius: radius.sm, backgroundColor: color.hairline },
    barDragging: { backgroundColor: color.accent },
  });
}
