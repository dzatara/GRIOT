# T00 — UI model bakeoff (Nous only)

Protocol actually run, results, and what is deliberately not covered.

## Setup

- **Tool:** the `hermes` CLI for every candidate (`hermes -z <prompt> -m <model> --provider nous --yolo --in <run dir>`).
  One tool, only the model id varies, as the guide requires. No coding-agent CLIs (OpenCode, Cline, Aider)
  are installed on this machine and none is needed.
- **Sandbox:** `_bakeoff/sandbox` — Expo/RN 0.81 + TS 5.9, tokens generator, `useTheme()`, `useT()`,
  contracts, fixtures. Baseline `tsc --noEmit` verified green before any candidate ran.
- **Task:** U1, the check-in sheet — the hardest screen (sheet gesture, six phases, motion, blur).
  Spec: `design/screens/checkin-sheet.md`.
- **Correction budget:** up to 3 turns; the agent runs `npx tsc --noEmit` itself and must finish clean.
- **Gates:** G1 strict compile; G2 import boundary; G3 no hard-coded design literals; G4 every
  Pressable carries an accessibility label. G5 (renders on a simulator/emulator) is **NOT RUN** —
  this machine has no iOS runtime and no Android SDK (see `environment.md`, decision D1). It is
  recorded as not run, never as passed.

## Stage 1 results — 8 candidates, 1 run each

| Run | Model | G1 | G2 | G3 | G4 | Turns | Min | Lines |
|---|---|---|---|---|---|---|---|---|
| R001 | moonshotai/kimi-k3.1-pro | ✓ | ✓ | ✓ | ✓ | 1 | 4.3 | 740 |
| R002 | z-ai/glm-5.3 | ✓ | ✓ | ✓ | ✓ | 1 | 6.4 | 646 |
| R003 | deepseek/deepseek-v4.1-flash | ✓ | ✓ | ✓ | ✓ | 1 | 4.7 | 889 |
| R005 | anthropic/claude-sonnet-5.5 | ✓ | ✓ | ✓ | ✓ | 1 | 4.4 | 863 |
| R006 | anthropic/claude-opus-5.5 | ✓ | ✓ | ✓ | ✓ | 1 | 3.4 | 501 |
| R004 | xiaomi/mimo-v2.6-pro | — | — | — | — | 3 | 34.3 | 0 |
| R007 | openai/gpt-6-sol | — | — | — | — | 3 | 2.5 | 0 |
| R008 | google/gemini-3.8-flash | — | — | — | — | 3 | 0.5 | 0 |

**The three zero rows are availability failures, not quality verdicts.** Their transcripts report
the cause verbatim: `mimo` returned "Nous Portal didn't respond in time on any of 3 attempts", and
`gpt-6-sol` / `gemini-3.8-flash` returned "your included Hermes usage for today is used up".
They must be re-run before any of them is called the weakest.

## The gates did not discriminate

All five completing candidates passed all four gates on the first turn. That makes the gates a
floor, not a ranking: they prove a candidate can follow the token system and the type contract,
and nothing about whether the sheet is good. Ranking has to come from the second arm the guide
specifies — repeated runs plus review of the rendered result — which is Stage 2.

## Secondary discriminators (code inspection, all five files verified by hand)

| Run | Model | Phases implemented | Drag gesture | Reduced motion | a11y labels | i18n keys |
|---|---|---|---|---|---|---|
| R005 | claude-sonnet-5.5 | 6/6 | yes | yes | 14 | 22 |
| R003 | deepseek-v4.1-flash | 6/6 | yes | yes | 15 | 15 |
| R002 | z-ai/glm-5.3 | 6/6 | yes | no | 7 | 21 |
| R001 | kimi-k3.1-pro | 5/6 | yes | yes | 12 | 17 |
| R006 | claude-opus-5.5 | 6/6 | **no** | no | 4 | 14 |

`opus-5.5` is the cheapest in minutes but produced no drag gesture (the spec's signature
interaction) and four accessible elements out of roughly a dozen interactive regions. `kimi` is
missing one phase. Sonnet and DeepSeek are the two that cover every phase, the gesture, reduced
motion and a full copy set — they go to Stage 2.

## Stage 2 — finalists, three runs each

| Run | Model | G1 | G2 | G3 | G4 | Turns | Min | Lines |
|---|---|---|---|---|---|---|---|---|
| S1 R005 | claude-sonnet-5.5 | ✓ | ✓ | ✓ | ✓ | 1 | 4.4 | 863 |
| S2 R001 | claude-sonnet-5.5 | ✓ | ✓ | ✓ | ✓ | 1 | 2.5 | 757 |
| S2 R002 | claude-sonnet-5.5 | ✓ | ✓ | ✓ | ✓ | 1 | 3.0 | 589 |
| S1 R003 | deepseek-v4.1-flash | ✓ | ✓ | ✓ | ✓ | 1 | 4.7 | 889 |
| S2 R003 | deepseek-v4.1-flash | ✓ | ✓ | ✓ | ✓ | 1 | 5.7 | 837 |
| S2 R004 | deepseek-v4.1-flash | ✓ | ✓ | ✓ | ✓ | 1 | 5.5 | 783 |

Six of six finalist runs passed every gate on the first turn. That is the important — and
awkward — result: **the gates do not separate these two models.** What separates them is speed
and output stability, not correctness.

- Sonnet: 2.5–4.4 min per screen; output 589–863 lines (274-line spread).
- DeepSeek: 4.7–5.7 min per screen; output 783–889 lines (106-line spread).

## Decision

**UI model: `anthropic/claude-sonnet-5.5`**, with `deepseek/deepseek-v4.1-flash` as the fallback
entry. Both sit in the same band on every gate, so the tiebreak is the scarce resource in a solo
build — wall time — and Sonnet is roughly twice as fast per screen at the same pass rate.
DeepSeek's tighter output spread is the argument for it if a later run shows Sonnet drifting.

**`z-ai/glm-5.3` is not selected** despite passing: no reduced-motion branch (the spec requires
it) and 7 accessibility labels against 14–15 for the finalists.

**`opus-5.5` is not selected**: no drag gesture at all, 4 accessibility labels, reduced motion
absent — it fails the spec's signature interaction while passing every automated gate. That gap
is the strongest argument for the render arm this machine cannot run.

## What this decision does not claim

It does not claim Sonnet produces the best-looking screen. Nobody looked at a rendered screen:
G5 is unrun. This ranks engineering conformance only. Re-run the bakeoff with the simulator
toolchain installed (decision D1) before treating it as a design judgement.

`gpt-6-sol`, `gemini-3.8-flash` and `mimo-v2.6-pro` remain unmeasured — they failed on the daily
allowance and a provider timeout, not on output. Re-run them on a fresh allowance before anyone
records them as weaker than the five that completed.

## Not covered, and why

- **No vision arm (U5).** The guide's U5 implements a screenshot of the owner's own design. Several
  candidates here are not vision-capable, so an image task would compare modalities rather than
  models. Dropped deliberately.
- **No render review.** Needs the simulator toolchain that decision D1 defers. Without it, "does it
  look and feel like the mockup" is answered by reading code against the spec, which is weaker and
  is labelled as such.
- **No cost column.** Runs are covered by the included Hermes/Nous allowance, so per-token price is
  not the discriminator here; the binding constraint is the daily allowance, which exhausted itself
  after five runs.
