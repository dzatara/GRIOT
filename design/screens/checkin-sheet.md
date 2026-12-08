# Screen spec: Check-in sheet

`src/ui/screens/CheckInSheet.tsx` · VM: `CheckInVM` · Commands: `CheckInCommands` · Fixture: `checkinReady`, `checkinRecording`, `checkinReview`

The signature interaction. A translucent bottom sheet over a blurred scrim, never a full-screen page.
Height 50–70% of the viewport (`sheet.heightRatio`); it opens at 0.62 and expands to 0.7 when items appear.

## Layout

```
┌──────────────────────────────────────────┐
│  blurred app behind, scrim 0.25          │
│                                          │
│ ╭──────────────────────────────────────╮ │  radius.sheet top corners
│ │            ▬▬▬▬  drag handle         │ │  space.3 above, 36x4, hairline colour
│ │  Morning check-in          caption   │ │  textSecondary
│ │                                      │ │
│ │  What's today's plan?             title
│ │                                      │ │  max 2 lines, title type
│ │                                      │ │
│ │            ◉  Record                 │ │  recordButton 72, accent. recording: recording colour
│ │        0:14 · wave ▁▃▅▇▅▃▁           │ │  waveform 96x28, caption timer
│ │                                      │ │
│ │           Type instead               │ │  text action, textSecondary
│ ╰──────────────────────────────────────╯ │
└──────────────────────────────────────────┘
```

Review step replaces the record block with up to 4 `TimelineRow`s (no time rail) plus
`Save` (Button primary) and `Open full review` (Button text).
Saved step shows a single check mark in `accent`, held `sheet.confirmHoldMs`, then folds.

## States

| phase | what the user sees |
|---|---|
| `ready` | prompt, record button idle, type-instead visible |
| `recording` | button in `recording` colour, waveform animating from `level`, timer running, Pause visible |
| `processing` | record block replaced by one line: `checkin.processing` + a 2pt progress hairline; raw entry already saved |
| `review` | up to 4 rows, `Save` enabled |
| `saved` | check mark, no controls, folds after 1.5s |
| `error` | `review.error.*` copy, `Retry` and `Type instead`; never lose the draft |

Loading is not a phase — the sheet opens instantly at `ready`.

## Rules

- Recording starts automatically when opened from a notification or widget; the user can tap Pause immediately.
- Swipe down at any step keeps the draft and shows a Toast with `checkin.resume`.
- Reduce-motion: fold and rise become fades of `motion.fast`.
- Every step offers `Type instead`; never a dead end.
- Red (`recording`) appears only while recording. Nothing else in the sheet uses it.
- Touch targets ≥ 44×44 (`size.touchTarget`); the drag handle has a 44pt hit area.
- a11y: sheet announcement `checkin.a11y.sheet`, recording state announced on change,
  waveform labelled `checkin.a11y.waveform` with no live value spam, dismiss `checkin.a11y.dismiss`.
