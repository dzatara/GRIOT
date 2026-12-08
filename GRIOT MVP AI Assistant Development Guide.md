# GRIOT MVP: AI Assistant Development Guide

Dec 7, 2026 · @Selom

This guide tells an AI coding assistant what to build for the GRIOT MVP and keeps interface design and code in separate layers. Part A specifies the interface with no code. Part B specifies the code base. Section 3 defines the contract that joins them. The Product Development Document explains why; this guide says what.

## 1. Working Rules for the Assistant

1. Read sections 1 to 4 before any task, then only the sections the task names.
2. Work on one task ID from section 18 at a time. Start the next only when the acceptance checks pass.
3. Logic: write the test first. Interface: build against Part A and a fixture view-model, never against real logic.
4. Edit only the layer the task names. Design files live in `design/`, interface code in `src/ui/`, logic in `src/features`, `src/data`, `src/ai` and `src/platform`.
5. Add no dependency without stating name, version, size and reason in the report. Prefer Expo SDK modules.
6. Hard-code no colour, spacing, font size or user-facing string. Use tokens and locale keys.
7. Commit no secrets. Keys and proxy URLs come from environment config.
8. If a requirement is ambiguous or conflicts with another, stop and ask. Invent no features.
9. Keep commits small, with the task ID in the message.
10. Finish every task with a report: files changed, tests run with results, deviations, open questions.

## 2. MVP Scope

The MVP delivers the morning and evening voice loop, a searchable archive, export and backup, user-controlled AI, and a first ambient layer, in English and French on iOS and Android.

**In scope**

- Voice or typed capture with raw audio saved first.
- Morning check-in: plan turned into an editable timeline of time blocks and tasks.
- Evening check-in: log turned into typed items (activity, win, thought, idea, dream, expense, note) beside the morning plan.
- Review screen with confidence flags and one-tap correction.
- Today view, archive (list, month calendar, full-text search), entry detail.
- Scheduled local notifications for both check-ins.
- Ambient layer: translucent bottom sheet from notification tap, auto-fold on save, one home or lock screen widget for quick record.
- AI setup in onboarding with three levels: Basic, Assisted, and the data model for Your own AI (UI for own keys is V1.1).
- Export (Markdown, PDF, JSON), encrypted backup and restore, app lock, delete everything.
- Persona scoring computed locally and shown as 'Your focus' in settings.
- English and French UI, prompts and AI output.

**Out of scope**

Paid modules and paywall UI (only an entitlement stub), Music Helper, Ledger, bring-your-own-key UI, cloud sync, calendar sync, Ask My Journal, weekly reviews, on-device Whisper, social features, watch apps, MCP and webhooks.

## 3. Layers and the Contract

Interface and logic never import each other. They meet only in `src/contracts`, which holds pure TypeScript types, enums and fixtures.

| Layer | Owns | May import | Must not import |
| --- | --- | --- | --- |
| Design (`design/`) | Tokens, screen specs, copy, assets | Nothing | Code |
| Interface (`src/ui`) | Theme, components, presentational screens, animation | `src/contracts`, theme, i18n hook | `src/data`, `src/ai`, `src/platform`, `src/features` |
| Contract (`src/contracts`) | View-model types, command types, enums, fixtures | Nothing | Anything |
| Logic (`src/features`, `src/data`, `src/ai`, `src/platform`) | Behaviour, storage, AI, device APIs | `src/contracts` | `src/ui` |
| App shell (`app/`) | Routes that connect a screen to a feature hook | All | None |

**Rules**

- A screen is a pure function of a view-model plus callback props. It holds no business logic and calls no storage, network or device API.
- A feature hook returns a view-model and command functions typed by the contract. Routes in `app/` pass one into the other.
- `design/tokens.json` is the single source of visual values. `npm run tokens` generates `src/ui/theme/tokens.ts`. Never edit the generated file.
- Fixtures in `src/contracts/fixtures` let every screen render in a dev gallery route before logic exists, and let logic ship before the final UI exists.
- ESLint import-boundary rules and a CI check fail the build when a layer imports across the table above.

## 4. Repository Structure

```text
griot/
  design/
    tokens.json            visual values, source of truth
    screens/               one markdown spec per screen (Part A)
    copy/en.json fr.json   all user-facing strings
    assets/                icons, illustrations, app icon
  app/                     Expo Router routes (wiring only)
  src/
    contracts/             types, enums, fixtures
    ui/
      theme/               generated tokens, useTheme
      components/          primitives and composites
      screens/             presentational screens
      motion/              shared animation helpers
    features/
      checkin/ timeline/ archive/ settings/ onboarding/ persona/ export/
    data/
      db.ts migrations/ repositories/ search.ts
    ai/
      engine.ts basic/ cloud/ prompts/ schema.ts jobs.ts
    platform/
      audio.ts speech.ts notifications.ts secure-store.ts widget/
    i18n/                  loads design/copy
  proxy/                   serverless AI proxy (separate deploy)
  tests/ golden/           unit tests, golden spoken-day set
```

## Part A. Interface Design Specification

Part A is for design and UI implementation only. It contains no business logic.

## 5. Design Principles and Tokens

The interface is minimal, neutral and quiet, so the app feels like part of the operating system.

- Use system fonts (SF Pro on iOS, Roboto on Android) so type feels native. One display weight, one body weight, one emphasis weight.
- Follow the OS light or dark setting. On Android 12 and later, take the accent from the system dynamic colour when available, otherwise use the token accent.
- Surfaces use blur and translucency only for sheets. Everything else is flat with hairline dividers, no heavy shadows.
- Motion is short (under 250 ms), spring-based, and replaced by fades when reduce-motion is on.
- Never use red or warning colours for missed plans. Red is reserved for the active recording state.

**Starting token values** (adjust in `design/tokens.json` only)

```json
{
  "color": {
    "light": { "bg": "#FAFAF9", "surface": "#FFFFFF", "text": "#1C1C1E", "textSecondary": "#6B6B70", "hairline": "#E5E5E3", "accent": "#3E63DD", "recording": "#E5484D" },
    "dark":  { "bg": "#0F0F10", "surface": "#1A1A1C", "text": "#F2F2F3", "textSecondary": "#A0A0A6", "hairline": "#2A2A2D", "accent": "#7C97F5", "recording": "#F2686D" }
  },
  "space": [0, 4, 8, 12, 16, 24, 32, 48],
  "radius": { "sm": 8, "md": 14, "lg": 24, "sheet": 28 },
  "type": { "title": [28, "600"], "heading": [20, "600"], "body": [16, "400"], "caption": [13, "400"] },
  "motion": { "fast": 120, "base": 200, "slow": 320 },
  "sheet": { "heightRatio": [0.5, 0.7], "blur": 24, "scrimOpacity": 0.25 }
}
```

## 6. Component Inventory

Build each component once in `src/ui/components`, with every state shown in the dev gallery.

| Component | Purpose | Required states |
| --- | --- | --- |
| AppSheet | Translucent bottom sheet with drag handle | closed, opening, open, folding, reduced-motion |
| RecordButton | Primary capture control | idle, recording, processing, disabled |
| Waveform | Live level display while recording | silent, speaking, paused |
| PromptCard | Shows the check-in question | morning, evening, quick |
| TimelineRow | One plan or log item with time and type chip | planned, done, partial, skipped, low-confidence |
| ItemEditor | Inline edit of title, time, duration, type | viewing, editing, saving |
| TypeChip | Entry kind label | one style per kind |
| ConfidenceBadge | Marks items needing review | hidden, visible |
| Button | Primary, secondary and text actions | default, pressed, disabled, loading |
| SegmentedControl, Toggle, TextField, SearchBar | Standard inputs | default, focus, error, disabled |
| DayStrip, MonthCalendar | Date navigation with entry dots | selected, today, has-entries |
| PrivacyLevelCard | Explains one AI level in plain words | selected, unselected |
| EmptyState, Toast, InlineError | Feedback | each variant |

## 7. Screen Specifications

Each screen also has a file in `design/screens/` with a layout sketch. Every screen must define empty, loading and error states.

**Onboarding (4 steps, skippable except permissions you choose to grant)**

1. Welcome: one sentence of value and one illustration. Button: Get started.
2. Reminder times: two time pickers (morning, evening) with defaults 08:00 and 20:30, and a quiet-hours option.
3. AI setup: three PrivacyLevelCards (Basic, Assisted, Your own AI shown as 'coming soon'). Each states in plain words what leaves the phone. Default selection is Assisted but nothing is sent until the user confirms.
4. Permissions and first recording: explain microphone and notification need before each system dialog, then guide a 20 second first recording.

**Today**

- Header with date and a greeting. Vertical timeline: planned blocks on the left rail, logged items on the right. Anytime-today list below.
- Floating RecordButton. Empty state shows the next check-in time and an invitation, never a guilt message.

**Check-in sheet (morning or evening)**

- AppSheet at 50 to 70 percent height with PromptCard, RecordButton, and a Type instead link. See section 8 for states.

**Review**

- Transcript at top, editable. Extracted items below as TimelineRows with TypeChips. Low-confidence rows show a ConfidenceBadge and sort first. Buttons: Save and Edit later.
- Auto-save after 10 seconds if the user setting Auto-accept is on.

**Archive**

- Tabs: List, Calendar. SearchBar on top with filters by type and date. Rows show date, first line and type chips.

**Entry detail**

- Audio player synced to transcript, items list, tags, Export and Delete actions.

**Settings**

- Sections: Reminders, AI and privacy (level, excluded categories, activity log), Language, Appearance, Backup and export, App lock, About, Delete everything. 'Your focus' shows the persona profile with a Change option.

## 8. Ambient Sheet Behaviour

The sheet is the signature interaction, so it follows one fixed sequence.

1. **Trigger:** the user taps a check-in notification, widget or shortcut. The app opens directly into AppSheet over a blurred scrim, never a full-screen page.
2. **Ready:** PromptCard shows the question. Recording starts immediately when opened from a notification or widget, with a visible Pause.
3. **Recording:** Waveform animates and RecordButton uses the recording colour. Stop on tap or after a configurable silence of 3 seconds.
4. **Processing:** a short inline progress line. The raw entry is already saved at this point.
5. **Quick review:** up to 4 extracted items as rows. Buttons: Save, Open full review.
6. **Saved:** a check mark for about 1.5 seconds, a soft haptic, then the sheet folds down. The user lands where they were, or on Today.
7. **Recall:** the widget, Today tab or peek handle reopens the sheet in under one second.

Swipe down at any step keeps the draft and shows a Toast with Resume. Reduce-motion replaces slides with fades. No step blocks the user from typing instead.

## 9. Copy, Tone and Localisation

- Calm, short, human. No exclamation marks, no streak or guilt language, no hard privacy claims such as '100% private'.
- Every string has a key in `design/copy/en.json` and `fr.json`. French is written natively, not machine translated, and layouts allow about 20 percent longer text.
- Example keys: `checkin.morning.prompt` ('What matters most today?'), `checkin.evening.prompt` ('How did today go?'), `ai.level.assisted.body` ('Your text is sent to an AI service to organise it. Audio stays on your phone.'), `empty.today.title`.
- Date, time and currency formats follow the device locale.

## 10. Accessibility and Design Acceptance

A screen is design-complete only when all of these hold.

- Text contrast at least 4.5 to 1 in light and dark. Touch targets at least 44 by 44 points.
- Supports dynamic type up to 200 percent without clipped text.
- Every control has a screen-reader label from the copy files. Recording state is announced.
- Every voice action has a typed alternative.
- Works in portrait on small phones (width 360 pt) and large phones. Tablet layouts are not required for MVP.
- Matches the token file with no inline literals.

## 10A. Pre-Build: UI Model Bake-off (T00)

T00 chooses the AI model that will build the interface, using UI work only, in a throwaway sandbox before any production code exists. It starts once Part A is drafted and ends with a written decision. T01 does not begin until that decision exists.

**Prerequisites**

- `design/tokens.json` v0, the specs for the screens below, 3 to 5 mockup screenshots of your own design, and the fixtures from `src/contracts`.
- A throwaway Expo project (`griot-ui-bakeoff`, not the real repo) with the token script, a dev gallery route, `expo-blur`, Reanimated, Gesture Handler and the import-boundary lint rule.
- Light, dark, English and French copy files for the test screens only.

**Candidates (verify availability and prices on the test day)**

| Group | Models |
| --- | --- |
| Open-weight | Kimi K3.1 Pro, GLM-5.3, DeepSeek V4.1 Flash, MiMo-V2.6-Pro |
| Anthropic | Sonnet 5.5, Opus 5.5, optionally Fable 5.2 as a quality ceiling |
| Optional | GPT-6 Sol, Gemini 3.8 Flash |

Test at most 8 models. Call all of them through one gateway (for example OpenRouter) and one model-agnostic coding tool (OpenCode, Cline or Aider), so only the model differs.

**Identical conditions for every run**

- Same context pack: the guide, tokens, specs, fixtures and mockups.
- Same prompt template and same effort setting. A fresh copy of the sandbox for every run.
- At most 3 correction turns per task. No hand editing of outputs. Run IDs hide the model name until scoring is finished.
- Sandbox contains only your own designs and sample data, never real user data. Check each provider's data terms and each open-weight model's license first.

**Prompt template**

```text
Implement {screen} from design/screens/{file}.
Use only tokens from design/tokens.json through useTheme, and strings through t().
The screen is a pure function of {ViewModel} plus callbacks.
Import only from src/contracts and src/ui. Add no dependencies beyond expo-blur,
react-native-reanimated and react-native-gesture-handler.
Show empty, loading, error and full states in the dev gallery.
```

**Test tasks**

| ID | Task | What it reveals |
| --- | --- | --- |
| U1 | AppSheet with blur, drag handle and all states (section 6) | Native APIs, motion, gestures |
| U2 | Today timeline from a fixture | Layout and hierarchy |
| U3 | Review screen with editable rows and confidence badges | Interaction and states |
| U4 | Onboarding AI setup with three PrivacyLevelCards | Copy tone, selection states |
| U5 | Implement a screenshot of your own check-in sheet design | Vision and fidelity to your design |
| U6 | U2 to U4 in dark mode, French, 200 percent font, 360 pt width | Robustness |
| U7 | Three feedback notes on U1 ('tighter spacing', 'lighter sheet', 'softer motion') | Instruction following, no regressions |

**Stage 1 and Stage 2**

- Stage 1: one run per task for every candidate. Drop the bottom half by total score.
- Stage 2: three runs per task for the finalists, to measure variation.

**Automated gates (pass or fail, per run)**

1. TypeScript compiles and lint passes.
2. The import-boundary rule passes.
3. A grep finds no hard-coded colour, spacing, font size or user-facing string.
4. The screen renders in the gallery on an iOS simulator and an Android emulator with no console errors.
5. Every control has an accessibility label and touch targets are at least 44 by 44 points.

**Scoring sheet (100 points)**

| Criterion | Weight | How it is scored |
| --- | --- | --- |
| Spec and mockup fidelity | 25 | Blind 1 to 5, side by side with your design |
| Gates and code cleanliness | 15 | Share of gates passed plus reviewer 1 to 5 on tokens, boundaries, structure |
| Hierarchy, spacing and polish | 15 | Blind 1 to 5 |
| Minimal, OS-like feel | 10 | Blind 1 to 5 |
| Dark mode, French, large text | 8 | Blind 1 to 5 on U6 |
| Motion and interaction feel | 7 | Blind 1 to 5 from a screen recording |
| Correction turns and minutes | 12 | Fewer is better, scaled 1 to 5 |
| Cost per accepted screen | 8 | Lower is better, scaled 1 to 5 |

Use three raters (you plus two testers or designers), screenshots in light and dark, English and French, and one pairwise preference vote per task as a tie-break. Convert each 1 to 5 score to its weight share, then average the raters.

```csv
run_id,model,task,stage,run,gates_passed,fidelity,polish,minimal,darkfr,motion,turns,minutes,tokens,cost_usd,notes
R014,,U1,1,1,4,4,3,4,3,4,2,18,210000,0.62,
```

**Decision rule**

- Pick the cheapest model within 5 points of the top total. If the top two differ by fewer than 3 points, choose the cheaper.
- A hybrid is allowed: the best model for design-critical screens (AppSheet, Onboarding), a cheaper one for the rest.
- Record the decision, model, effort setting, date, scores and total spend in `design/decisions/ui-model.md`.
- Rerun only U1 and U5 when changing model, and as a quick check each quarter.

**Time and cost:** plan 2 to 4 days. Track actual spend per run in the sheet. Two-stage testing keeps it far below running every model three times on every task.

## Part B. Code Base Specification

Part B is for logic, data, AI and platform code. It never renders UI.

## 11. Technology Stack

Verify current versions at project start and pin them.

- Expo (current stable SDK) with development builds, React Native, TypeScript in strict mode, Expo Router.
- State: Zustand. Validation: Zod. Dates: date-fns plus a natural-language time parser.
- Storage: SQLite with encryption (use the SQLCipher option your chosen SQLite module supports, decided in task T04), FTS5 for search, Drizzle or plain SQL migrations.
- Audio: Expo audio module. Speech: a maintained native speech-recognition module for iOS and Android (confirm choice in T04).
- Notifications: expo-notifications, local only. Secure storage: expo-secure-store.
- i18n: i18next with expo-localization.
- Tests: Jest, React Native Testing Library, Maestro for end-to-end.
- Proxy: one serverless function (Cloudflare Workers or Supabase Edge Functions). Entitlements: RevenueCat stub only.

## 12. Contract Examples

The contract holds only types. Example shapes:

```ts
// src/contracts/today.ts
export type ItemKind = 'task' | 'activity' | 'thought' | 'idea' | 'dream' | 'expense' | 'win' | 'note';
export type ItemStatus = 'planned' | 'done' | 'partial' | 'skipped';

export interface TimelineItemVM {
  id: string; title: string; kind: ItemKind; status: ItemStatus;
  startLabel?: string; durationLabel?: string; lowConfidence: boolean;
}
export interface TodayVM {
  dateLabel: string; plan: TimelineItemVM[]; log: TimelineItemVM[]; anytime: TimelineItemVM[];
  nextCheckIn?: { type: 'morning' | 'evening'; timeLabel: string };
}
export interface TodayCommands {
  startCheckIn(type: 'morning' | 'evening' | 'quick'): void;
  setItemStatus(id: string, status: ItemStatus): void;
  openEntry(id: string): void;
}
```

**Rules:** view-models contain display-ready strings (formatted dates, labels), never raw database rows. Each screen has one `XxxVM` and one `XxxCommands` file. Changes to a contract file need both layers updated in the same pull request.

## 13. Data Model (MVP)

UUID primary keys, UTC timestamps, soft delete. The full rationale is in the Product Development Document.

```sql
CREATE TABLE days (id TEXT PRIMARY KEY, date TEXT UNIQUE, timezone TEXT, created_at INTEGER);
CREATE TABLE entries (id TEXT PRIMARY KEY, day_id TEXT, type TEXT, audio_path TEXT, transcript TEXT,
  transcript_edited TEXT, status TEXT, language TEXT, created_at INTEGER, updated_at INTEGER, deleted_at INTEGER);
CREATE TABLE items (id TEXT PRIMARY KEY, entry_id TEXT, day_id TEXT, kind TEXT, title TEXT, body TEXT,
  start_at INTEGER, duration_min INTEGER, status TEXT, planned_item_id TEXT, amount REAL, currency TEXT,
  confidence REAL, source_start INTEGER, source_end INTEGER, data TEXT, created_at INTEGER, deleted_at INTEGER);
CREATE TABLE tags (id TEXT PRIMARY KEY, name TEXT UNIQUE);
CREATE TABLE item_tags (item_id TEXT, tag_id TEXT, PRIMARY KEY (item_id, tag_id));
CREATE TABLE ai_jobs (id TEXT PRIMARY KEY, entry_id TEXT, engine TEXT, status TEXT, attempts INTEGER, error TEXT, created_at INTEGER);
CREATE TABLE ai_log (id TEXT PRIMARY KEY, entry_id TEXT, provider TEXT, sent_at INTEGER, chars_sent INTEGER);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE persona_scores (persona TEXT PRIMARY KEY, score REAL, updated_at INTEGER);
CREATE TABLE user_profile (id INTEGER PRIMARY KEY CHECK (id = 1), primary_persona TEXT, secondary_persona TEXT, source TEXT);
CREATE VIRTUAL TABLE search_fts USING fts5(title, body, transcript, content='');
```

Entry status values: recorded, transcribed, organised, reviewed, failed. `items.data` is reserved JSON for future module fields.

## 14. Capture and AI Pipeline

No step may lose user data. Each stage saves before the next stage starts.

1. **Record:** platform audio service writes chunks to disk. On stop, insert the entry with status recorded.
2. **Transcribe:** speech service returns text and language. Save with status transcribed. On failure keep the audio, mark failed, show Retry and Type instead.
3. **Organise:** the job queue picks the engine from the user's AI level and exclusions, validates the result with Zod, then writes items with status organised.
4. **Review:** user accepts or edits. Set status reviewed.

**AI engine interface**

```ts
export interface OrganiseInput {
  text: string; kind: 'morning' | 'evening' | 'note';
  locale: 'en' | 'fr'; timezone: string; todayISO: string;
}
export interface AIEngine {
  id: 'basic' | 'cloud';
  organise(input: OrganiseInput): Promise<OrganiseResult>; // validated by Zod
}
```

- **Basic engine:** time and duration extraction plus rules that split sentences into tasks or activities. No network.
- **Cloud engine:** calls the proxy. The model must return JSON only, matching the schema in the Product Development Document (items with kind, title, start, duration\_min, amount, currency, tags, confidence, source\_span; plus mood\_words and summary). Answers use the input locale.
- **Failure rule:** any invalid, empty or failed response falls back to saving the transcript as a single note and queues a retry (max 3 attempts, backoff 1, 5, 30 minutes).
- **Routing:** level Basic uses only the basic engine. Assisted uses cloud with the basic engine as fallback. Categories the user excluded and entries marked private always use basic. Every cloud call writes a row to `ai_log`.
- **Free cap:** 2 cloud organise calls per day per device, enforced by the proxy, with a friendly message and basic fallback when exceeded.

**Proxy contract**

- `POST /v1/organise` with a device token. Body: text, kind, locale, timezone, todayISO. Response: the validated JSON result.
- The proxy stores and logs no content, uses TLS only, applies per-device rate limits, and holds the model provider key as a secret.

## 15. Notifications and Scheduling

- Schedule two repeating local notifications from settings (default 08:00 and 20:30). Reschedule on time change, timezone change and app update.
- Notification payload carries `type: morning | evening` and opens the check-in sheet through a deep link.
- Prompt text rotates from a pack of at least 14 prompts per language, chosen without repeating within 14 days.
- Respect quiet hours and a Skip today action. If a check-in is already done today, do not notify.
- Provide a battery-optimisation hint on Android when delivery looks delayed.

## 16. Persona Scoring (MVP)

Persona scoring is a pure function with unit tests, run locally after each organised entry and weekly.

- Input: items from the last 30 days. Output: a score per persona (Chronicler, Project Builder, Archivist, Business Ledger, Creative) and a profile.
- Signals: Chronicler from activity, win and time-block items; Project Builder from idea and task items sharing repeated project words; Archivist from long entries and typed edits; Business Ledger from items with amounts or currency; Creative from idea items with music or art keywords, and audio flagged as sung or humming once available.
- Rule to tune in beta: primary persona needs at least 40 percent share and a 15 point lead, otherwise the profile is blended. First profile after 5 entries.
- MVP shows 'Your focus' in settings and records scores only. No upgrade prompts ship in the MVP.

## 17. Privacy and AI Settings Implementation

- Settings store `ai.level` (basic or assisted), `ai.excludedKinds` and a per-entry private flag.
- Changing level takes effect on the next entry. A confirmation sheet states what will leave the device.
- The AI activity screen reads `ai_log`. Delete everything removes the database, audio files, keys and cached models, then restarts onboarding.
- Database encryption key lives in secure storage. Exclude the database from automatic OS cloud backup unless the user enables encrypted backup.
- Backup file: encrypted archive of the database plus audio, user-chosen location, restore tested for version compatibility.

## 18. Build Plan and Tasks

Complete in order. Each task names its layer so the assistant stays inside it.

**T00 comes first.** Complete the UI model bake-off in section 10A before T01. Its decision file selects the model used for T09 to T11 and for any later interface work.

| ID | Task | Layer | Acceptance |
| --- | --- | --- | --- |
| T01 | Scaffold Expo TypeScript strict project, lint, CI, import-boundary rules | Both | CI fails on a deliberate cross-layer import |
| T02 | Token pipeline from `design/tokens.json` to generated theme | Interface | Changing a token changes the gallery; generated file untouched by hand |
| T03 | i18n setup with EN and FR copy files | Both | Language switch updates all gallery screens |
| T04 | Spike: record start latency, speech recognition, DB encryption on a mid-range iPhone and a low-end Android | Logic | Written report with numbers and chosen modules |
| T05 | Spike: notification tap opens translucent sheet on iOS and Android | Interface and logic | Demo and report of limits |
| T06 | Database init, encryption, migrations | Logic | Migration tests pass from empty and from prior version |
| T07 | Repositories for days, entries, items, tags, settings | Logic | 90 percent unit coverage on repositories |
| T08 | Full-text search | Logic | Finds EN and FR text with accents ignored |
| T09 | Theme provider and primitives | Interface | Light and dark verified in gallery |
| T10 | Components in section 6 with all states | Interface | Gallery shows every state; accessibility checks pass |
| T11 | Screens in section 7 against fixtures | Interface | All screens render empty, loading, error and full states |
| T12 | Audio recorder service | Logic | Crash-safe chunks; record start under 0.5 s on test devices |
| T13 | Speech-to-text service | Logic | EN and FR sample set transcribed; failure keeps audio |
| T14 | Entry state machine | Logic | Property tests prove no state loses audio or transcript |
| T15 | AIEngine interface and basic engine | Logic | Golden set: at least 70 percent of time blocks extracted correctly |
| T16 | Cloud engine, proxy client, Zod validation | Logic | Invalid JSON falls back to a note and queues retry |
| T17 | Serverless proxy with rate limits | Proxy | 3rd call in a day returns cap message; no content in logs |
| T18 | Job queue, retry, caps, ai\_log | Logic | Offline entry organises after reconnect |
| T19 | Check-in feature hooks (morning, evening) | Logic | Hooks return contract view-models only |
| T20 | Today and timeline hooks | Logic | Plan vs log links by planned\_item\_id |
| T21 | Archive and search hooks | Logic | Pagination over 10,000 entries stays smooth |
| T22 | Export and backup and restore | Logic | Markdown, PDF, JSON export; restore reproduces data |
| T23 | Settings, AI levels, activity log, delete everything | Both | Excluded kind never reaches the proxy |
| T24 | Onboarding flow | Both | New user completes first recording in under 3 minutes |
| T25 | Notification scheduling and deep links | Logic | Fires on both OSes after reboot and timezone change |
| T26 | Persona scoring and Your focus | Logic and interface | Unit tests on fixture days produce expected profiles |
| T27 | Ambient sheet wiring and one widget | Both | Sequence in section 8 works from notification and widget |
| T28 | Performance and accessibility pass | Both | Budgets in section 19 met |
| T29 | Closed beta build, crash reporting, release checklist | Both | 50 testers install and complete a check-in |

## 19. Testing and Budgets

- **Golden set:** at least 50 recorded or written spoken days (EN and FR, accents, noise) with expected items. CI reports extraction accuracy for each engine and fails on a drop of more than 5 points.
- **Unit:** pure logic (parsers, scoring, state machine, routing). **Integration:** repositories and job queue against a real SQLite. **End-to-end (Maestro):** onboarding, morning check-in, evening check-in, search, export, delete everything.
- **Budgets:** cold start under 2 s, record start under 0.5 s, sheet open under 300 ms, app size under 60 MB, typical day under 2 percent battery.
- **Devices:** one recent iPhone, one older iPhone, one low-end Android, one mid-range Android.

## 20. Definition of Done and Report Format

A task is done when its acceptance check passes, lint, type check and tests are green, no cross-layer imports exist, new strings exist in EN and FR, and the report is written.

**Report template:** Task ID. Summary in two sentences. Files changed. Tests run and results. Deviations from this guide. Open questions. Next task.

## 21. Items to Confirm Before Coding

1. Speech-recognition module and database encryption approach, from the T04 spike.
2. Limits of the translucent sheet on current iOS and Android versions, from T05.
3. Which model provider and model for the proxy, and the monthly AI budget.
4. Whether the first widget is a home screen widget, a lock screen widget, or both.
5. Final token values after the first designed screens are reviewed.

Also record before T09: the UI model and effort setting chosen in T00, and whether a different model will be used for logic tasks.
