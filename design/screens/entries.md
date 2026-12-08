# Screen spec: Entries (masonry list)

`src/ui/screens/Entries.tsx` · VM: `EntriesVM` · Commands: `EntriesCommands` · Fixtures: `entriesFull`, `entriesEmpty`

The default way back into the archive. One card per day, in a two-column masonry, so a heavy
day takes more room than a quiet one and the eye reads shape before text.

This screen supersedes the dense row list in `archive.md`; the calendar tab stays.

## Layout

```
┌──────────────────────────────────────────┐
│ Entries                          title   │
│ ╭──────────────────────────────────────╮ │  SearchBar 44pt, surface, hairline
│ │ ⌕  Search your days                  │ │
│ ╰──────────────────────────────────────╯ │
│ ╭───────────────╮ ╭───────────────────╮ │  column-count 2, gap space.3
│ │ TODAY      7  │ │ SATURDAY       5  │ │  card: surface, radius.md, pad space.3
│ │ Call Kofi…    │ │ Studio session…   │ │  preview: body, 3 lines max
│ │ [▭▭▭▭▭▭▭▭]    │ │ [▭▭] [▭▭]         │ │  media: 16:9 for 1, 1:1 pair for 2+
│ │ Task Idea ●   │ │ Idea ●  6 · 2 📷  │ │  chips + audio dot + counts
│ ╰───────────────╯ ╰───────────────────╯ │
│ ╭───────────────╮ ╭───────────────────╮ │  heights vary; columns pack tight
│ │ YESTERDAY  6  │ │ FRIDAY         4  │ │
│ ╰───────────────╯ ╰───────────────────╯ │
│                          ╭────╮          │  record button, bottom 24
└──────────────────────────────────────────┘
```

Card anatomy, top to bottom: day label (`entries.today` / `entries.yesterday` / formatted date)
and the date number on the right; the entry preview at 3 lines; the media block when the day has
photos; a footer of up to 2 kind chips, an audio dot when the day has a recording, and counts.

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

- Masonry is `column-count: 2` semantics: no fixed row heights, no `flexWrap` grid. Cards keep
  their own height; text never truncates mid-word.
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
