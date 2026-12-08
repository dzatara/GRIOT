# Screen spec: Onboarding, AI setup (step 3 of 4)

`src/ui/screens/OnboardingAI.tsx` · VM: `OnboardingAIVM` · Commands: `OnboardingAICommands` · Fixture: `onboardingAI`

Three `PrivacyLevelCard`s stacked full width, each stating in plain words what leaves the phone.

## Layout

```
┌──────────────────────────────────────────┐
│ ●●○●  step dots                          │  4 dots, active accent
│                                          │
│ How much AI do you want?     title       │
│ You can change this at any time.  caption│
│                                          │
│ ╭──────────────────────────────────────╮ │  selected: accent border 1.5, accentSoft fill
│ │ ○  On this phone                     │ │  unselected: surface, hairline border
│ │    Nothing you say leaves your phone │ │
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │
│ │ ●  GRIOT AI                          │ │  selected by default
│ │    Your text is sent to an AI service│ │
│ ╰──────────────────────────────────────╯ │
│ ╭──────────────────────────────────────╮ │
│ │ ○  Your own AI        [Coming soon]  │ │  disabled: opacity.disabled, no press state
│ │    Use your own API key…             │ │
│ ╰──────────────────────────────────────╯ │
│                                          │
│ Nothing is sent until you confirm.  caption│
│                            [ Next ]      │
└──────────────────────────────────────────┘
```

## States

| state | treatment |
|---|---|
| default | Assisted selected, Own disabled with badge |
| selected | accent border + `accentSoft` fill + filled radio in `accent` |
| disabled | `opacity.disabled`, badge `onboarding.ai.level.own.badge`, not focusable |
| loading | n/a — nothing is fetched on this screen |
| error | n/a |

## Rules

- Selecting a level does not send anything; the footnote must stay visible without scrolling.
- Never write "100% private", "secure", or "end-to-end encrypted" anywhere on this screen.
  State the mechanism ("stays on your phone", "is sent to an AI service") and nothing more.
- Cards are ≥ 72pt tall, 44pt minimum touch target, whole card is the hit area.
- a11y: each card is `radio` with selected state; the body text is part of the label.
