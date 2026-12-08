# Screen spec: Entries (masonry list)

`src/ui/screens/Entries.tsx` · VM: `EntriesVM` · Commands: `EntriesCommands` · Fixtures: `entriesFull`, `entriesEmpty`

The default way back into the archive. One card per day, in a two-column masonry, so a heavy
day takes more room than a quiet one and the eye reads shape before text.

This screen supersedes the dense row list in `archive.md`; the calendar tab stays.

## Layout

```
┌──────────────────────────────────────────┐
│ Entries                     Dec 2026     │  title + month context
│ ╭──────────────────────────────────────╮ │  SearchBar 44pt, surface, hairline
│ │ ⌕  Search your days                  │ │
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │  FEATURE CARD — first card, full width
│ │ 8:02am                          TODAY│ │  creation time left, day label right
│ │ 7                                    │ │  hero numeral, type.display + heading
│ │ DEC                                  │ │  month, chip
│ │ Call Kofi about the studio quote…    │ │  preview, 2 lines, body
│ │ [▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭▭]   │ │  media, 21:9 when alone
│ │ [Task] [Idea] ▶        4 items · 1 📷 │ │  chips, audio, counts
│ ╰──────────────────────────────────────╯ │
│ ╭────────────────╮ ╭───────────────────╮ │  remaining cards alternate between
│ │ 9:40pm  YESTERDAY│ │ 11:15pm SATURDAY │ │  the two columns
│ │ 6              │ │ 5                 │ │
│ │ DEC            │ │ DEC               │ │
│ │ Long day…      │ │ Studio session…   │ │
│ │ [Thought] ▶    │ │ [▭▭] [▭▭]         │ │
│ ╰────────────────╯ ╰───────────────────╯ │
└──────────────────────────────────────────┘
```

Card anatomy, in order: creation time and day label on one line; the day-of-month numeral as
the largest element in the card; the month underneath it in small caps; a two-line preview of
the entry's own words; the media block when the day has photos; then kind chips, an audio
marker and the counts.

The first card is a feature: full width, larger numeral, 21:9 media when it has one photo.

## States

| state | treatment |
|---|---|
| full | masonry as above, today's card outlined in `accent` |
| empty | centred `entries.empty.title` / `entries.empty.body`, record button stays |
| loading | six skeleton cards at fixed heights (160/210/120pt) so masonry does not reflow |
| error | `InlineError` under the search bar with `Retry`; existing cards stay |
| searching | grid replaced by results, count in `caption` under the search bar |
| loading more | 1pt progress line under the last card when `hasMore` |

## Rules

- **Order beats packing.** Cards alternate between the two columns; they are not dealt into
  whichever column is currently shorter. Packing produces flush columns but scrambles reading
  order — a two-day-old card can sit above yesterday's — and in an archive the chronology wins.
  The uneven column bottoms are accepted, and match the reference card system.
- Cards keep their own height; text truncates at two lines with an ellipsis, never mid-word.
- Single column below 360pt width, in the same order.
- Previews are one entry's own words, never a generated summary — if a day has several entries the
  preview is the longest one, trimmed to 3 lines with an ellipsis.
- Long French copy must not change card order; every card is self-sizing.
- Photos render as a rounded block inside the card, 16:9 when alone, 1:1 pair when two or more,
  with a `+N` badge when there are more than shown. Never letterbox, never crop a face to a sliver.
- Photo blocks are placeholders while the demo data has no images; the component takes a `uri` and
  renders nothing when it is absent.
- a11y: each card is one element with `entries.a11y.card` (day, preview, counts); the card is a
  button that opens the day. Chips are not separately focusable.
- Dynamic type to 200%: the grid drops to a single column below 360pt width.
