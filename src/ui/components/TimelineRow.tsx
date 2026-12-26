import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import type { TimelineItemVM } from '../../contracts/today';
import { useT } from '../i18n/useT';
import { useTheme, type Theme } from '../theme/useTheme';
import { AppText } from './AppText';
import { ItemGlyph } from './ItemGlyph';

/**
 * One plan or log item, with the two actions the review asked for.
 *
 * The chips that used to sit here ("Note", "Check this") were labels dressed as buttons: nothing happened
 * when you tapped them, and they were far under a thumb's width. They are gone. The row answers two
 * gestures instead — right marks it done, left deletes it — and a plain tap still toggles done, because
 * that is what a row does when you poke it.
 *
 * The gestures are not the only way in. A screen reader cannot swipe, and on Android a gesture with no
 * accessible equivalent is a missing feature, so both verbs are also `accessibilityActions` calling the
 * same functions the gesture calls. There is no second implementation to fall out of step.
 */

const SWIPE_TRIGGER = 96;

/**
 * What a swipe of this distance means: right completes, left deletes, anything shorter is a row that moved and
 * came back. Extracted so the thresholds can be tested without a gesture simulator.
 */
export function swipeVerb(dx: number, trigger = SWIPE_TRIGGER): 'done' | 'delete' | null {
  if (dx >= trigger) return 'done';
  if (dx <= -trigger) return 'delete';
  return null;
}

export function TimelineRow({
  item,
  onComplete,
  onDelete,
  onEdit,
}: {
  item: TimelineItemVM;
  onComplete: () => void;
  onDelete: () => void;
  /**
   * Opens the properties sheet. A tap is not the whole interaction - the swipe still completes and deletes -
   * but a task whose date, time or tags cannot be changed is a task you cannot run your day with.
   */
  onEdit?: () => void;
}) {
  const theme = useTheme();
  const t = useT();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [settled, setSettled] = useState<'none' | 'done' | 'delete'>('none');

  const translateX = useRef(new Animated.Value(0)).current;

  // The pan handler is built once, so it reaches the current callbacks through a ref rather than keeping
  // the closure from whichever render created it.
  const actions = useRef({ onComplete, onDelete });
  actions.current = { onComplete, onDelete };

  const pan = useRef(
    PanResponder.create({
      // Horizontal only, and clearly horizontal: a vertical drag belongs to the list's own scroll.
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onMoveShouldSetPanResponderCapture: (_event, gesture) =>
        Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderMove: (_event, gesture) => {
        // Capped past the trigger: the row should lean, not fly while the finger keeps travelling.
        const limit = SWIPE_TRIGGER * 1.4;
        const dx = Math.max(-limit, Math.min(limit, gesture.dx));
        translateX.setValue(dx);
        setSettled(dx >= SWIPE_TRIGGER ? 'done' : dx <= -SWIPE_TRIGGER ? 'delete' : 'none');
      },
      onPanResponderRelease: (_event, gesture) => {
        const fire = swipeVerb(gesture.dx);
        Animated.timing(translateX, { toValue: 0, duration: 140, useNativeDriver: true }).start();
        setSettled('none');
        if (fire === 'done') actions.current.onComplete();
        if (fire === 'delete') actions.current.onDelete();
      },
      onPanResponderTerminate: () => {
        Animated.timing(translateX, { toValue: 0, duration: 140, useNativeDriver: true }).start();
        setSettled('none');
      },
    }),
  ).current;

  const parts = [item.title, item.statusLabel];
  if (item.startLabel) parts.push(`at ${item.startLabel}`);
  if (item.reminder) parts.push(t('today.reminder'));
  parts.push(item.kindLabel);
  if (item.lowConfidence) parts.push(t('today.lowConfidence'));

  return (
    /*
     * The swipe lives on this wrapper, not on the row inside it.
     *
     * It was moved onto the inner view while fixing taps, and that quietly killed swiping: a Pressable claims
     * the responder the moment a finger lands on it, so the pan handlers underneath it never saw a move. The
     * wrapper sits above the Pressable and uses capture, which takes the responder on a horizontal drag while
     * leaving a plain tap to the row.
     */
    <View style={styles.wrap} testID={`row-${item.id}`} {...pan.panHandlers}>
      {/* What the swipe uncovers: two verbs, on the side you are pulling towards. Hidden from assistive
          tech — a screen reader already has both actions attached to the row, and reading them twice
          behind it would just be noise. */}
      <View
        style={styles.behind}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppText variant="caption" tone={settled === 'done' ? 'accent' : 'tertiary'}>
          {t('today.a11yComplete')}
        </AppText>
        <AppText variant="caption" tone={settled === 'delete' ? 'accent' : 'tertiary'}>
          {t('common.delete')}
        </AppText>
      </View>

      {/* The tap handler sits OUTSIDE the swipe responder. Inside it, a tap on the device never reached
          onPress at all - the row looked pressable and did nothing, which is worse than not being pressable. */}
      <Pressable
          onPress={onEdit ?? onComplete}
          accessibilityRole="button"
          accessibilityLabel={parts.join(', ')}
          accessibilityHint={
            onEdit
              ? `${t('edit.hint')}. ${t('today.swipeComplete')}. ${t('today.swipeDelete')}.`
              : `${t('today.swipeComplete')}. ${t('today.swipeDelete')}.`
          }
          accessibilityActions={[
            ...(onEdit ? [{ name: 'edit', label: t('edit.title') }] : []),
            { name: 'activate', label: t('today.a11yComplete') },
            { name: 'delete', label: t('today.a11yDelete') },
          ]}
          onAccessibilityAction={(event) => {
            const action = event.nativeEvent.actionName;
            // A tap opens the properties when they exist; the verbs stay on the swipe and the a11y actions.
            if (action === 'edit') onEdit?.();
            if (action === 'activate') onComplete();
            if (action === 'delete') onDelete();
          }}
          // The tint stays on the pressable (it is the element a screen reader calls "the button"), while the
          // layout lives on the view inside it.
          style={[
            item.reminder ? styles.reminderRow : null,
            item.carriedFrom ? styles.carriedRow : null,
          ]}
        >
        <Animated.View style={[styles.row, { transform: [{ translateX }] }]}>
          {/* The left rail, defined at last: a time when the item has one, a quiet dot when it does not,
              and the duration under the time for anything that carries one. An empty column looked like a
              broken row; a dot says "this one belongs to no hour" without pretending to be a time. */}
          <View style={styles.timeRail}>
            {item.startLabel ? (
              <AppText variant="caption" tone="secondary">
                {item.startLabel}
              </AppText>
            ) : (
              // A status light, not a dot: it carries the state (planned, partly, done, skipped) where the
              // time would be, so an untimed row still says where it stands. The old 8pt hairline dot was
              // invisible in practice - a marker nobody can see is not a marker.
              <View
                style={[
                  styles.statusLight,
                  { backgroundColor: statusLightColour(item, theme) },
                ]}
              />
            )}
            {item.durationLabel ? (
              <AppText variant="caption" tone="tertiary">
                {item.durationLabel}
              </AppText>
            ) : null}
          </View>

          <View style={styles.body}>
            <View style={styles.titleRow}>
              {/* Which kind of thing this is, before a word is read: a clipboard for work, quotes for words. */}
              <ItemGlyph kind={item.kind} dimmed={item.complete} />
              {/* A reminder looks like a task and is one; the bell is the difference between "call Mum"
                  and "call Mum, I asked to be reminded". */}
              {/* Important work is heavier, everywhere: the status light only exists where there is no time,
                  so emphasis cannot live there alone. */}
              <AppText
                variant={(item.importance ?? 1) === 2 ? 'bodyStrong' : 'body'}
                // The rule: a task reads in two lines. The organiser enforces it on what it writes; this
                // holds the line for anything already stored, including titles written before the rule.
                numberOfLines={2}
                style={[styles.titleText, item.complete ? styles.done : undefined]}
              >
                {item.title}
              </AppText>
            </View>
            {item.carriedFrom ? (
              <AppText variant="caption" tone="tertiary">
                {t('today.carriedFrom', { day: item.carriedFrom })}
              </AppText>
            ) : null}
          </View>

          <View style={styles.mark}>{renderMark(item, theme)}</View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

/** The light's colour: what the row's state is, at a glance, where a time would otherwise sit. */
function statusLightColour(item: TimelineItemVM, theme: Theme): string {
  if (item.status === 'done') return theme.color.accent;
  if (item.status === 'partial') return theme.color.accent;
  if (item.status === 'skipped') return theme.color.textTertiary;
  // Important and still open: the light takes the attention colour, so it reads before the title does.
  if ((item.importance ?? 1) === 2) return theme.color.attention;
  // Planned and untimed: the quieter end of the palette, still clearly a thing rather than a gap.
  return theme.color.textSecondary;
}

/**
 * The status mark. Every state uses the same optical weight: partial is the same disc at half fill and
 * skipped is a drawn dash, so a column of marks lines up instead of stepping in and out.
 */
function renderMark(item: TimelineItemVM, theme: Theme) {
  if (item.status === 'skipped') {
    return (
      <View
        style={{
          width: theme.space[4],
          height: theme.size.hairline * 2,
          borderRadius: theme.size.iconStroke,
          backgroundColor: theme.color.textTertiary,
        }}
      />
    );
  }
  if (item.status === 'partial') {
    return (
      <View
        style={{
          width: theme.space[4],
          height: theme.space[4],
          borderRadius: theme.space[4] / 2,
          borderWidth: theme.size.iconStroke,
          borderColor: theme.color.accent,
          overflow: 'hidden',
        }}
      >
        <View
          style={{ width: theme.space[4] / 2, height: theme.space[4], backgroundColor: theme.color.accent }}
        />
      </View>
    );
  }
  if (item.status === 'done') {
    return (
      <AppText
        variant="bodyStrong"
        style={{ color: theme.color.accent, fontSize: theme.type.body.size, lineHeight: theme.size.icon }}
      >
        ✓
      </AppText>
    );
  }
  return null;
}

function makeStyles(theme: Theme) {
  const { color, space, size } = theme;
  return StyleSheet.create({
    wrap: { overflow: 'hidden' },
    behind: {
      position: 'absolute',
      inset: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space[4],
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      minHeight: size.touchTarget,
      paddingVertical: space[3],
      paddingHorizontal: space[3],
      borderBottomWidth: size.hairline,
      borderBottomColor: color.hairline,
      gap: space[3],
      // Opaque, or the labels behind show through the row as it slides.
      backgroundColor: color.bg,
    },
    // 64pt holds "09:00" at caption size with room for the duration beneath it.
    reminderRow: { backgroundColor: color.attentionSoft },
    carriedRow: {
      backgroundColor: color.attentionSoft,
      borderLeftWidth: theme.size.hairline * 3,
      borderLeftColor: color.attention,
    },
    timeRail: { width: space[8], gap: space[1] },
    statusLight: {
      width: space[3],
      height: space[3],
      borderRadius: space[3] / 2,
      marginTop: space[1],
      marginLeft: space[1],
    },
    body: { flex: 1, gap: space[1] },
    titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[1] },
    titleText: { flex: 1 },
    done: { color: color.textSecondary, textDecorationLine: 'line-through' },
    mark: { width: size.icon, height: size.icon, alignItems: 'center', justifyContent: 'center' },
  });
}
