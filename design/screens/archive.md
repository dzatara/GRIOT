# Screen spec: Archive

`src/ui/screens/Archive.tsx` · VM: `ArchiveVM` · Commands: `ArchiveCommands` · Fixture: `archiveFull`, `archiveEmpty`

Two tabs under a search bar. Rows are dense: date, first line, kind chips.

## Layout

```
┌──────────────────────────────────────────┐
│ Archive                           title  │
│ ╭──────────────────────────────────────╮ │  SearchBar, radius.md, surface
│ │ ⌕  Search your days                  │ │
│ ╰──────────────────────────────────────╯ │
│   List        |        Calendar          │  SegmentedControl
│                                          │
│ Today                            caption │  textSecondary
│ Call Kofi about the studio quote    [Task]│ firstLine body, 1 line, ellipsis
│ [Activity]                               │  chips, max 3
│ ──────────────────────────────────────── │  hairline
│ Yesterday                                │
│ Long day. Finished the deck…  [Thought]  │
└──────────────────────────────────────────┘
```

Circle button 72 bottom-right. Exports category and date filters.

## States

| state | treatment |
|---|---|
| empty | centred `archive.emptyTitle` / `archive.emptyBody` |
| loading | 6 row skeletons |
| error | `InlineError` with `Retry`, search stays usable |
| searching | rows replaced, `caption` count under the search bar |
| loading more | 1pt progress under the last row when `hasMore` |

## Rules

- Search results highlight the matched span in `accent` on `accentSoft`, never a yellow highlighter.
- Long French rows wrap to 2 lines; date group headers stay sticky.
- a11y: each row reads date, first line, kinds in one element; tabs are `tab` roles with selected state.
