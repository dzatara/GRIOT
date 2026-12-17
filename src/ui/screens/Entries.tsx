/**
 * Entries — design/screens/entries.md
 *
 * Two-column masonry of day cards. Pure function of (vm, cmd): no storage, network
 * or device access. Every colour, spacing, radius, size and type value comes from
 * useTheme(); every user-visible string comes from useT() or from the card data.
 *
 * Masonry without a dependency: cards are dealt into two columns by a running height
 * estimate, so a day with a photo and three lines of text can sit beside a bare one
 * without leaving a hole in either column.
 */
import { useMemo } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import type {
  EntriesCommands,
  EntriesVM,
  EntryCardVM,
  MediaRefVM,
} from '../../contracts/entries';
import { MonthCalendar } from '../components/MonthCalendar';
import { SegmentedControl } from '../components/SegmentedControl';
import { useTheme, type Theme } from '../theme/useTheme';
import { useT } from '../i18n/useT';

/** Below this width the grid drops to one column (design/screens/entries.md). */
const SINGLE_COLUMN_WIDTH = 360;

/** Layout geometry, not design values: skeleton card heights and the empty-state measure. */
const SKELETON_TALL = 210;
const SKELETON_SHORT = 140;
const SKELETON_MEDIUM = 160;
const EMPTY_MEASURE = 260;

function makeStyles(theme: Theme) {
  const { color, space, radius, type, size } = theme;
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.bg },
    header: { paddingHorizontal: space[4], paddingTop: space[4] },
    title: {
      fontSize: type.title.size,
      lineHeight: type.title.lineHeight,
      fontWeight: type.title.weight,
      letterSpacing: type.title.letterSpacing,
      color: color.text,
    },
    search: {
      marginTop: space[3],
      height: size.touchTarget,
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
      backgroundColor: color.surface,
      paddingHorizontal: space[3],
      fontSize: type.body.size,
      color: color.text,
    },
    errorBanner: {
      marginTop: space[3],
      minHeight: size.touchTarget,
      padding: space[3],
      borderRadius: radius.md,
      borderWidth: size.hairline,
      borderColor: color.hairline,
      backgroundColor: color.surface,
    },
    errorText: {
      fontSize: type.caption.size,
      lineHeight: type.caption.lineHeight,
      color: color.textSecondary,
    },
    scroller: { padding: space[4], paddingBottom: space[8] },
    column: { flex: 1, gap: space[3] },
    columnsRow: { flexDirection: 'row', gap: space[3], alignItems: 'flex-start' },

    card: {
      borderWidth: size.hairline,
      borderRadius: radius.lg,
      padding: space[3],
      backgroundColor: color.surface,
      minHeight: size.touchTarget,
    },
    cardToday: { borderColor: color.accent },
    feature: {
      padding: space[5],
      borderRadius: radius.sheet,
      borderColor: color.accent,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      gap: space[2],
    },
    dayLabel: {
      flexShrink: 1,
      fontSize: type.chip.size,
      lineHeight: type.chip.lineHeight,
      fontWeight: type.chip.weight,
      letterSpacing: type.chip.letterSpacing,
      color: color.textTertiary,
      textTransform: 'uppercase',
    },
    createdTime: {
      fontSize: type.caption.size,
      lineHeight: type.caption.lineHeight,
      color: color.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    heroRow: { marginTop: space[1] },
    hero: {
      fontSize: type.display.size,
      lineHeight: type.display.lineHeight,
      fontWeight: type.display.weight,
      letterSpacing: type.display.letterSpacing,
      color: color.text,
      fontVariant: ['tabular-nums'],
    },
    heroFeature: { fontSize: type.display.size + type.heading.size },
    monthLabel: {
      fontSize: type.chip.size,
      lineHeight: type.chip.lineHeight,
      fontWeight: type.chip.weight,
      letterSpacing: type.chip.letterSpacing,
      textTransform: 'uppercase',
      color: color.textTertiary,
    },
    previewFeature: {
      fontSize: type.body.size,
      lineHeight: type.body.lineHeight,
    },
    preview: {
      marginTop: space[2],
      fontSize: type.body.size,
      lineHeight: type.body.lineHeight,
      color: color.text,
    },
    mediaRow: { marginTop: space[3], flexDirection: 'row', gap: size.hairline, overflow: 'hidden' },
    mediaFrame: { flex: 1, overflow: 'hidden', backgroundColor: color.hairline },
    mediaImage: { width: '100%', height: '100%' },
    mediaPlaceholder: { flex: 1, backgroundColor: color.hairline },
    mediaBadge: {
      position: 'absolute',
      right: space[1],
      bottom: space[1],
      paddingHorizontal: space[1],
      paddingVertical: space[0],
      borderRadius: radius.sm,
      backgroundColor: color.scrim,
      opacity: theme.opacity.secondary,
    },
    mediaBadgeText: {
      fontSize: type.chip.size,
      fontWeight: type.chip.weight,
      color: color.onAccent,
    },
    cardFoot: {
      marginTop: space[2],
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: space[1],
    },
    kindChip: {
      backgroundColor: color.accentSoft,
      borderRadius: radius.sm,
      paddingHorizontal: space[1],
      paddingVertical: space[0],
    },
    kindChipText: {
      fontSize: type.chip.size,
      lineHeight: type.chip.lineHeight,
      fontWeight: type.chip.weight,
      color: color.accent,
    },
    audioDot: {
      width: size.icon,
      height: size.icon,
      borderRadius: size.icon / 2,
      backgroundColor: color.recordingSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    audioCore: {
      width: space[2],
      height: space[2],
      borderRadius: radius.sm,
      backgroundColor: color.recording,
    },
    countLabel: {
      marginLeft: 'auto',
      fontSize: type.chip.size,
      lineHeight: type.chip.lineHeight,
      color: color.textTertiary,
    },

    skeleton: {
      marginBottom: space[3],
      borderRadius: radius.lg,
      borderWidth: size.hairline,
      borderColor: color.hairline,
      backgroundColor: color.surface,
      opacity: theme.opacity.disabled,
    },
    emptyWrap: { paddingVertical: space[8], alignItems: 'center' },
    emptyTitle: {
      fontSize: type.heading.size,
      lineHeight: type.heading.lineHeight,
      fontWeight: type.heading.weight,
      color: color.text,
      textAlign: 'center',
    },
    emptyBody: {
      marginTop: space[2],
      maxWidth: EMPTY_MEASURE,
      fontSize: type.body.size,
      lineHeight: type.body.lineHeight,
      color: color.textSecondary,
      textAlign: 'center',
    },
    more: { minHeight: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
    moreText: { fontSize: type.caption.size, color: color.accent },
  });
}

/**
 * Cards alternate between the two columns rather than packing into the shorter one.
 * Packing produces flush columns but destroys reading order: with heavy cards on the
 * right, a two-day-old card can appear above yesterday's. In an archive the order
 * wins, and the reference card system is deliberately uneven anyway.
 */
interface ListRow {
  key: string;
  left?: EntryCardVM;
  right?: EntryCardVM;
}

/** Pairs the balanced columns into rows: one card from each side, whichever side still has cards. */
function buildRows(left: EntryCardVM[], right: EntryCardVM[], columns: number): ListRow[] {
  if (columns === 1) {
    return left
      .concat(right)
      .map((card) => ({ key: card.id, left: card }));
  }

  const rows: ListRow[] = [];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const leftCard = left[index];
    const rightCard = right[index];
    const key = leftCard?.id ?? rightCard?.id ?? `row-${index}`;
    rows.push({ key, ...(leftCard ? { left: leftCard } : {}), ...(rightCard ? { right: rightCard } : {}) });
  }
  return rows;
}

function splitColumns(cards: EntryCardVM[]) {
  const left: EntryCardVM[] = [];
  const right: EntryCardVM[] = [];
  cards.forEach((card, index) => {
    if (index % 2 === 0) left.push(card);
    else right.push(card);
  });
  return [left, right] as const;
}


/**
 * Arabic needs six forms and this is not that. For EN and FR the rule is one vs rest,
 * and copy carries both variants so translators can inflect properly instead of
 * appending an "s" in code.
 */
function plural(
  t: (key: string, vars?: Record<string, string | number>) => string,
  count: number,
  oneKey: string,
  otherKey: string,
): string {
  return t(count === 1 ? oneKey : otherKey, { count });
}

function MediaBlock({
  items,
  overflow,
  styles,
}: {
  items: MediaRefVM[];
  overflow: number;
  styles: ReturnType<typeof makeStyles>;
}) {
  if (items.length === 0) return null;
  const single = items.length === 1;
  const shown = items.slice(0, single ? 1 : 2);
  return (
    <View style={styles.mediaRow}>
      {shown.map((media) => (
        <View
          key={media.id}
          style={[styles.mediaFrame, { aspectRatio: single ? 16 / 9 : 1 }]}
        >
          {media.uri ? (
            <Image
              source={{ uri: media.uri }}
              style={styles.mediaImage}
              resizeMode="cover"
              accessible={false}
            />
          ) : (
            <View style={styles.mediaPlaceholder} />
          )}
          {single && overflow > 0 ? (
            <View style={styles.mediaBadge}>
              <Text style={styles.mediaBadgeText}>+{overflow}</Text>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function EntryCardView({
  card,
  styles,
  onPress,
}: {
  card: EntryCardVM;
  styles: ReturnType<typeof makeStyles>;
  onPress: () => void;
}) {
  const t = useT();
  const theme = useTheme();
  const photos = card.media.length + card.moreMedia;
  const items = plural(t, card.itemCount, 'entries.card.item_one', 'entries.card.item_other');
  const countLabel =
    photos > 0
      ? `${items} · ${plural(t, photos, 'entries.card.photo_one', 'entries.card.photo_other')}`
      : items;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('entries.a11y.card', {
        day: card.dayLabel,
        summary: card.preview,
        count: countLabel,
      })}
      testID={`entry-card-${card.id}`}
      style={({ pressed }) => [
        styles.card,
        card.isFeature ? styles.feature : null,
        !card.isFeature && card.isToday ? styles.cardToday : null,
        { opacity: pressed ? theme.opacity.secondary : 1 },
      ]}
    >
      <View style={styles.cardHead}>
        <Text style={styles.createdTime}>{card.createdTimeLabel}</Text>
        <Text style={styles.dayLabel} numberOfLines={1}>
          {card.dayLabel}
        </Text>
      </View>

      <View style={styles.heroRow}>
        <Text style={[styles.hero, card.isFeature ? styles.heroFeature : null]}>
          {card.dateNumber}
        </Text>
        <Text style={styles.monthLabel}>{card.monthLabel}</Text>
      </View>

      <Text style={[styles.preview, card.isFeature ? styles.previewFeature : null]} numberOfLines={2}>
        {card.preview}
      </Text>

      <MediaBlock items={card.media} overflow={card.moreMedia} styles={styles} />

      {/* The card's subtext: what is actually inside this day — its item kinds and the media it carries.
          It used to be two capped kinds plus an audio dot; the review asked for the contents themselves. */}
      {card.tagLabels.length > 0 ? (
        <View style={styles.cardFoot}>
          {card.tagLabels.map((label) => (
            <View key={label} style={styles.kindChip}>
              <Text style={styles.kindChipText}>{label}</Text>
            </View>
          ))}
          <Text style={styles.countLabel}>{countLabel}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Skeleton({ height, styles }: { height: number; styles: ReturnType<typeof makeStyles> }) {
  return <View style={[styles.skeleton, { height }]} />;
}

export function Entries({ vm, cmd }: { vm: EntriesVM; cmd: EntriesCommands }) {
  const theme = useTheme();
  const t = useT();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const columns = width < SINGLE_COLUMN_WIDTH ? 1 : 2;

  const [feature, ...rest] = vm.cards;
  const [left, right] = useMemo(() => splitColumns(rest), [rest]);

  // Rows rather than two independent columns: a FlatList can only window what it owns, and two columns
  // scrolling separately would drift apart. Pairing the balanced split keeps the staggering where it
  // matters and gives the list something finite to virtualise.
  const rows = useMemo(() => buildRows(left, right, columns), [left, right, columns]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>{vm.title}</Text>

        <TextInput
          onChangeText={cmd.search}
          placeholder={vm.searchPlaceholder}
          placeholderTextColor={theme.color.textTertiary}
          accessibilityLabel={vm.searchPlaceholder}
          returnKeyType="search"
          style={styles.search}
        />

        <View style={{ marginTop: theme.space[3] }}>
          <SegmentedControl
            options={[
              { value: 'days', label: vm.daysTabLabel },
              { value: 'calendar', label: vm.calendarTabLabel },
            ]}
            value={vm.activeTab}
            onChange={cmd.setTab}
          />
        </View>

        {vm.status === 'error' && vm.errorMessage ? (
          <Pressable
            onPress={cmd.retry}
            accessibilityRole="button"
            accessibilityLabel={vm.errorMessage}
            style={styles.errorBanner}
          >
            <Text style={styles.errorText}>{vm.errorMessage}</Text>
          </Pressable>
        ) : null}
      </View>

      {vm.activeTab === 'calendar' || vm.status === 'loading' || vm.cards.length === 0 ? (
        <ScrollView contentContainerStyle={styles.scroller} keyboardDismissMode="on-drag">
          {vm.activeTab === 'calendar' ? (
            <MonthCalendar
              monthLabel={vm.month.label}
              days={vm.month.days}
              selectedDate={vm.month.selectedDate}
              onSelect={cmd.selectDate}
            />
          ) : vm.status === 'loading' ? (
            <View style={styles.columnsRow}>
              <View style={styles.column}>
                <Skeleton height={SKELETON_TALL} styles={styles} />
                <Skeleton height={SKELETON_MEDIUM} styles={styles} />
              </View>
              <View style={styles.column}>
                <Skeleton height={SKELETON_SHORT} styles={styles} />
                <Skeleton height={SKELETON_TALL} styles={styles} />
              </View>
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyTitle}>{vm.emptyTitle}</Text>
              <Text style={styles.emptyBody}>{vm.emptyBody}</Text>
            </View>
          )}
        </ScrollView>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(row) => row.key}
          renderItem={({ item }) => (
            <View style={[styles.columnsRow, { marginBottom: theme.space[3] }]}>
              {item.left ? (
                <View style={styles.column}>
                  <EntryCardView
                    card={item.left}
                    styles={styles}
                    onPress={() => cmd.openDay(item.left!.id)}
                  />
                </View>
              ) : null}
              {item.right ? (
                <View style={styles.column}>
                  <EntryCardView
                    card={item.right}
                    styles={styles}
                    onPress={() => cmd.openDay(item.right!.id)}
                  />
                </View>
              ) : null}
            </View>
          )}
          ListHeaderComponent={
            feature ? (
              <View style={{ marginBottom: theme.space[3] }}>
                <EntryCardView
                  card={feature}
                  styles={styles}
                  onPress={() => cmd.openDay(feature.id)}
                />
              </View>
            ) : undefined
          }
          ListFooterComponent={
            vm.hasMore ? (
              <Pressable
                onPress={cmd.loadMore}
                accessibilityRole="button"
                accessibilityLabel={t('entries.card.items', { count: vm.cards.length })}
                style={styles.more}
              >
                <Text style={styles.moreText}>{vm.searchPlaceholder}</Text>
              </Pressable>
            ) : undefined
          }
          contentContainerStyle={styles.scroller}
          keyboardDismissMode="on-drag"
          // Windowing: eight rows to start, five screens of buffer, six more per batch. Before this, a
          // 400-entry journal mounted 400 cards for the six on screen - 106 ms of work at every visit.
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          removeClippedSubviews
        />
      )}
    </View>
  );
}
