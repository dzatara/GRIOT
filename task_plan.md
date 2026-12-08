# GRIOT — build plan

Goal: ship the MVP defined in `GRIOT MVP AI Assistant Development Guide.md` — the morning/evening
voice loop, searchable archive, export and backup, user-controlled AI, first ambient layer,
EN/FR, iOS and Android.

Source of truth for *what*: the two documents in this folder. This file tracks *state*.

## Phase status

| Phase | Tasks | Status |
|---|---|---|
| 0. Design and model selection | T00, design pack | in_progress — design pack approved in principle, media scope open, stage 1 of bake-off running |
| 1. Foundations | T01-T03 | blocked on repo name + bundle id (owner) |
| 2. Data | T06-T08 | not started — needs T01 |
| 3. UI system | T09-T11 | not started — design pack ready |
| 4. Capture and AI | T12-T18 | not started — T04 spike blocked (no native toolchain) |
| 5. Flows | T19-T27 | not started |
| 6. Beta and launch | T28-T29 | not started |

## Task list

| ID | Task | Layer | State |
|---|---|---|---|
| T00 | UI model bake-off | — | stage 1 running, Nous models only |
| T01 | Scaffold Expo + lint + CI | both | waiting on owner: repo + bundle id |
| T02 | Token pipeline | interface | ready to start (design/tokens.json exists) |
| T03 | i18n EN/FR | both | ready (copy files exist, 107 keys, parity checked) |
| T04 | Spike: record latency, speech, DB encryption | logic | blocked by D1 (no native toolchain) |
| T05 | Spike: notification tap opens sheet | both | blocked by D1 |
| T06-T08 | DB, repositories, FTS | logic | ready once T01 lands |
| T09-T11 | Theme, components, screens | interface | ready once T01 lands |
| T12-T18 | Audio, speech, entry machine, AI engines, proxy, jobs | logic | not started |
| T19-T27 | Hooks, export, settings, onboarding, notifications, persona, ambient, widget | both | not started |
| T28-T29 | Performance/a11y pass, beta build | both | blocked by D1 |

## Decisions taken

- D1 native toolchain deferred — see `design/decisions/environment.md`. No task may claim
  simulator or emulator evidence until it is closed.
- D2 Node pinned to 22 LTS at T01.
- D3 no paid model access; Nous provider is the only funded route — see `design/decisions/ai-provider.md`.
- D4 **open** — are photo attachments in the MVP or V1.1? Schema, backup and export all move with it.

## Rules this project runs under

- One task ID at a time; the next starts only when acceptance checks pass.
- Logic: test first (RED before GREEN). Interface: built against fixtures, never real logic.
- Interface code never imports from `src/data`, `src/ai`, `src/platform`, `src/features`.
- No hard-coded colour, spacing, font size or user-facing string.
- Report per task: files changed, tests run with results, deviations, open questions.
