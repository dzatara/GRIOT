# Screen spec: Review

`src/ui/screens/Review.tsx` · VM: `ReviewVM` · Commands: `ReviewCommands` · Fixtures: `reviewFull`, `reviewError`

Transcript on top, extracted items below as editable rows. This is where trust is won or lost.

## Layout

```
┌──────────────────────────────────────────┐
│ ←  Review                     Save       │  header: back icon, title, text action
│                                          │
│ WHAT YOU SAID                caption     │
│ So today I need to call Kofi about the   │  transcript in surface, radius.md, space.4 pad
│ studio quote before lunch, then finish…  │  tap to edit, min height 88
│                                          │
│ ITEMS                        caption     │
│ ⚠ Brand deck      Task  10:30 · 2 h      │  low-confidence first, badge left
│   Call Kofi       Task  09:00 · 30 min   │
│   Gym             Activity 18:00 · 1 h   │
│                                          │
│ [ Save ]                    Edit later   │  sticky bottom, safe-area pad
└──────────────────────────────────────────┘
```

Low-confidence rows sort first and carry `ConfidenceBadge`. Tapping a row swaps it into
`ItemEditor` in place (title field, time, duration, `TypeChip` picker).

## States

| state | treatment |
|---|---|
| full | as above, `Save` primary |
| empty | `review.emptyTitle` / `review.emptyBody`, `Save` disabled |
| loading | transcript skeleton + 3 row skeletons, `Save` disabled |
| error | `review.errorTitle` / `review.errorBody` banner above the transcript, `Retry`; transcript stays editable, audio preserved |
| editing | one row in edit mode, `Save` becomes `Done` for that row |

## Rules

- `autoSaveSeconds` shows a quiet countdown in `caption` next to `Save`; when it reaches 0 call `save()`.
- Editing the transcript sets `transcriptEdited` and displays a small `caption` hint that the items were made from the original words.
- No destructive action on this screen. Deleting an item is a swipe with undo toast.
- a11y: each row `review.a11y.row`, badge `review.a11y.confidence`; the countdown is not announced every second.
