# Screen spec: Today

`src/ui/screens/Today.tsx` · VM: `TodayVM` · Commands: `TodayCommands` · Fixtures: `todayEmpty`, `todayFull`

The default route. A vertical day timeline: planned blocks on the left rail, logged items on the right.
Ambient and flat — no cards on cards, hairline dividers only.

## Layout

```
┌──────────────────────────────────────────┐
│ Monday 7 December          caption       │  textSecondary
│ Good morning               title         │
│                                          │
│ PLAN                      LOG            │  chip type, textTertiary, letterSpacing .2
│ ├ 09:00  Call Kofi   ●  11:05 Kofi said…│  row: 44 min-height, hairline bottom
│ ├ 10:30  Brand deck  ✓  14:20 Idea: …   │  ✓ done uses accent, ✕ skipped textTertiary
│ ├ 18:00  Gym         –                  │
│                                          │
│ No set time                              │  heading, only when anytime[] is not empty
│   Email the accountant                   │
│                                          │
│                          ╭────╮          │  floating record button 72, bottom 24, accent
│                          │ ◉  │          │
│                          ╰────╯          │
└──────────────────────────────────────────┘
```

Left rail width 56pt, time in `caption`/`textSecondary` above the title. Title `body`, wrapped to 2 lines.
A low-confidence row shows `ConfidenceBadge` between title and status mark.

Empty state replaces the timeline with centred copy (`today.emptyTitle`, `today.emptyBody`) and a
secondary `Button` for `today.emptyAction`. No sad-face art, no streak text.

## States

| state | treatment |
|---|---|
| empty | `todayEmpty` — next check-in time, invite to record |
| loading | skeleton rows at 40% opacity, no spinner; header renders immediately |
| error | `InlineError` above the timeline with `Retry`; existing items stay visible |
| full | plan + log + anytime as above |
| refreshing | `isRefreshing` → 1pt progress line under the header, timeline stays interactive |

## Rules

- Never colour a missed or skipped plan red. Skipped uses `textTertiary` and a dash.
- `done` uses `accent` at 100%; `partial` uses a half-filled mark in `accent` at 60% opacity.
- The record button is the only elevated element; shadow is a soft 8pt/8% blur, nothing heavier.
- a11y: each row is one element with `today.a11y.planRow` / `today.a11y.logRow`; the record button `today.a11y.record`.
- Dynamic type to 200%: the rail collapses under 360pt width and time moves above the title.
