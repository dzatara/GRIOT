# GRIOT: Product Development Document

Voice-first guided journaling and auto-scheduling app for iOS and Android. Version 1.0 draft, based on the 'To be called GRIOT' concept plan.

## 1. Executive Summary

GRIOT turns journaling into a two-minute spoken conversation twice a day. A morning prompt captures plans, which the app structures into a time-blocked schedule. An evening prompt captures what happened, which the app structures into activities, wins, thoughts, ideas and ledger entries. Every day becomes a searchable plan-versus-actual timeline.

**Recommendation:** build and validate the morning/evening loop first, as a local-first app with a very small AI surface. Treat Bring Your Own AI (BYOA) as an advanced setting, and defer Music Mode until the core loop proves retention. The three ideas (journal, planner, music studio) are each a product; shipping all three at once is the single biggest risk to the project.

### Confirmed Decisions

| Topic | Decision | Effect on the plan |
| --- | --- | --- |
| Market | Worldwide | Store listings, privacy law and pricing per region |
| Team | Solo, side income with full-time potential | Lean V1, roughly 10 to 14 months, features shipped as modules |
| Platforms | iOS and Android | React Native (Expo) confirmed |
| Languages | English and French | Localised UI, prompts, transcription and AI output |
| AI | Requested at setup, privacy level chosen by the user | Three AI modes, no absolute privacy claims |
| Music | Helper for musicians, not a DAW | Capture, tag and lyric pad only |
| Monetisation | Persona-based modules | Features deepen with the entry types a user logs most |
| Design | Minimal, neutral, OS-like | Ambient prompts that fold away when done |
| Name | GRIOT (chosen for uniqueness and origin) | Trademark check still advised |
| Validation | None yet | Phase 0 is required before heavy building |

## 2. Product Vision and Positioning

**Vision:** the lowest-friction way to capture your day and your ideas, so that a diary writes itself.

**Positioning statement:** for busy people who want to reflect but quit blank pages, GRIOT is the voice-first daily companion that plans your morning and logs your evening, privately on your phone.

**Name note:** a griot is a West African storyteller and keeper of oral history. This is a strong, meaningful brand fit for a voice-first memory app. Before committing, run trademark searches (Ghana, EU, US, and App Store/Play Store name checks) because the word is common in the culture and may already be used by other apps.

**Core principles**

- Speak first, type later. Voice is the entry point, never the requirement.
- Two minutes a day. Every flow is designed to finish in under two minutes.
- Private by default. Data lives on the device unless the user opts in.
- Never lose a thought. Audio and raw transcript are saved before any AI step runs.
- AI is optional polish, not a dependency. The app is useful with all AI switched off.

## 3. Target Users

**Primary persona (launch):** knowledge workers, students and creators aged 22 to 40 who have tried journaling or planning apps and abandoned them. They own a smartphone, are comfortable speaking to it, and value privacy.

**Secondary persona (V1.5+):** musicians and songwriters who capture ideas as voice memos.

**Tertiary persona:** technical power users who want BYOA.

**Validation needed before building:** 15 to 20 interviews and a one-week concierge test (send the two daily prompts by WhatsApp or SMS, collect voice notes, hand-organise them) to confirm people will actually answer prompts and that the structured output is valued.

## 4. Scope

### 4.1 MVP (V1.0): the daily loop

**Capture**

- One-tap voice recording from the home screen, a widget and a notification action.
- Typed alternative for every voice flow.
- Raw audio saved locally first (optional per-user setting to delete audio after transcription).
- Editable transcript.

**Morning check-in**

- Scheduled notification with a rotating prompt ("What's today's plan?" / "How did the day go?").
- Voice or text answer is parsed into tasks with optional start time, duration and priority.
- Result shown as an editable timeline. The user confirms before it is saved.
- Unscheduled tasks go into an 'Anytime today' list.

**Evening check-in**

- Scheduled notification with a reflection prompt.
- Answer is parsed into activities, wins, thoughts and other typed entries.
- Morning plan items are shown beside the evening log with simple done / partly / skipped marks.

**Categories**

- Built-in types: Plan, Activity, Reflection, Thought, Idea, Dream, Expense, Note.
- Auto-categorisation with one-tap correction. Corrections feed a per-user preference list (see 7.3).

**Archive**

- Daily timeline view, calendar month view, full-text search, filters by type and tag.
- Export to Markdown, PDF and JSON. Export is a launch requirement, not a later feature, because trust depends on it.

**Settings and safety**

- Reminder times, prompt style, language, app lock (biometric/passcode), data deletion, backup/restore file.
- Local backup to the device's files/iCloud/Drive as an encrypted file.

**Gentle typing nudges**

- After transcription, a single 'Add a line?' prompt and tap-to-edit on summaries. No streak shaming.

### 4.2 V1.1 (about 6 to 8 weeks after launch)

- Pro subscription: higher-quality cloud transcription and organisation, weekly review.
- Weekly digest: planned vs actual, top activities, mood words, one suggested adjustment.
- Calendar read/write (Google, Apple) one way first, then two way.
- Home screen widgets and lock screen quick record.
- BYOA: bring-your-own API key (OpenAI, Anthropic, Gemini, OpenRouter, Groq), keys held in the device keychain.

### 4.3 V2

- Ask My Journal (retrieval over local entries).
- Encrypted cloud sync and web/desktop companion.
- Mood and energy pattern insights.
- Ghostwriter polish mode.
- Custom webhook / MCP agent connections and a prompt-pack library.

### 4.4 Music Mode (separate track, V2 or later)

- High-bitrate audio capture, BPM and key estimation, lyric pad with syllable counts, tagging of hooks, chords, verses and rhythm.
- Strongly consider launching this as a mode only after 3 to 6 months of core retention data, or as a separate app sharing the same engine.

### 4.5 Explicitly out of scope for V1.0

Social features, public sharing, marketplace, MCP server hosting, stem separation, DAW integration, team features, an Apple Watch app, and any server-side user accounts.

### 4.6 Languages and Worldwide Release

- English and French at launch. All UI text lives in string files (react-i18next with expo-localization) from the first commit.
- Transcription language is auto-detected or chosen per entry, and mixed English/French entries must work.
- AI prompts instruct the model to answer in the user's language. JSON keys stay in English.
- Prompt packs are written natively in each language, then reviewed by a native speaker, not machine translated.
- Layouts allow roughly 20 percent longer text for French.
- Store listings, screenshots and the privacy policy exist in both languages. If you market in the EU, UK, Canada or elsewhere, check local privacy and consumer rules (for example GDPR and Quebec Law 25) with a lawyer.
- Currency, date, time-format and first-day-of-week settings follow the device locale.

### 4.7 Music Helper Module (V2, scoped as a helper, not a DAW)

- In scope: high-bitrate vocal or instrument sketch capture, separation of spoken notes from sung or hummed sections (voice-activity and pitch detection), estimated BPM and key (shown as editable estimates), tap-tempo, a lyric pad with syllable counts, tags (Hook, Verse, Chord idea, Rhythm, Concept), song folders, and export of audio plus lyrics as a zip.
- Out of scope: multitrack recording, mixing, effects, stem separation, DAW integration and AI music generation.
- Delivered as a persona module (see 11.4) so it only appears for users who need it.

## 5. Platform and Technology Recommendations

### 5.1 Platform order

Launch iOS and Android together if using a cross-platform framework. If resources are tight, launch on the platform where your first users are. Check this early: in Ghana and much of Africa, Android dominates, which affects device performance targets, on-device model size and payments. If target paying users are mostly in the US/EU, iOS monetises better.

### 5.2 Framework: recommendation

| Option | Strengths | Weaknesses | Verdict |
| --- | --- | --- | --- |
| React Native (Expo with development builds) + TypeScript | One codebase, large talent pool, strong native-module ecosystem, fast iteration, OTA updates for non-native changes | Needs native modules for audio and on-device models; some animation polish takes effort | **Recommended** |
| Flutter + Dart | Excellent UI consistency and animation, good performance | Smaller ecosystem for on-device ML and audio; Dart talent pool smaller | Strong alternative |
| Native Swift + Kotlin | Best performance, widgets, background and audio control, day-one OS features | Two codebases, double the cost | Choose only with funding and a team |

The 'under 0.5 second' record ritual is achievable in React Native with a pre-warmed audio session and a native recording module, but it must be a measured acceptance criterion from the first sprint.

### 5.3 Recommended stack

- **Language:** TypeScript (strict mode).
- **App framework:** React Native with Expo (development builds, EAS Build, EAS Update).
- **Navigation:** Expo Router.
- **State:** Zustand for UI state, TanStack Query only if and when a backend is added.
- **Local database:** SQLite with SQLCipher encryption (op-sqlite or expo-sqlite), with FTS5 for full-text search. Drizzle ORM for typed schema and migrations.
- **Audio capture:** native recording module (expo-audio or react-native-audio-api) writing AAC or lossless for music mode, 16 kHz mono WAV copies for transcription.
- **Speech-to-text:** see 6.2. Default to on-device Whisper (whisper.cpp via whisper.rn) with the OS speech APIs as a fallback.
- **Notifications:** expo-notifications with local scheduled notifications (no server needed).
- **Secure storage:** expo-secure-store / Keychain / Keystore for keys and the database passphrase.
- **Haptics and animation:** expo-haptics, Reanimated, Skia for waveforms.
- **Monetisation:** RevenueCat for subscriptions and entitlements.
- **Analytics and crash reporting:** privacy-respecting, opt-in product analytics (PostHog with anonymous IDs, or none in V1) and Sentry for crashes with PII scrubbing.
- **Thin backend (only when needed):** Cloudflare Workers or Supabase Edge Functions as an AI proxy for the Pro tier. No user content stored server-side.
- **CI/CD:** GitHub Actions, EAS Build, Fastlane or EAS Submit, Jest and Detox/Maestro for tests.

## 6. Architecture

### 6.1 Principles

Local-first: the device is the source of truth. The app works fully offline. Each AI step is an optional, retryable job that enriches an already-saved entry.

### 6.2 Voice and transcription pipeline

1. User taps record. Audio is written to disk in chunks (crash-safe).
2. On stop, the raw audio entry is saved immediately with status 'recorded'.
3. Transcription job runs: on-device Whisper (base or small quantised model, downloaded on first use, roughly 75 to 250 MB) or OS speech APIs.
4. Transcript is saved with status 'transcribed'. User may edit.
5. Organisation job runs (see 7), producing structured items with status 'organised'.
6. UI shows a review screen. Nothing is final until the user accepts or ignores it (auto-accept after a delay is a setting).

**Important correction to the concept plan:** relying on built-in iOS/Android dictation is risky for this use case. Platform recognisers can limit recording length, behave differently on-device vs server, vary widely by accent and language, and are awkward to run while also recording a clean audio file. Budget for on-device Whisper from the start, test heavily with Ghanaian, Nigerian, Indian and other accented English, and plan for code-switching (for example English mixed with Twi, Pidgin or other languages).

### 6.3 Organisation engine (the part that makes it magic)

The concept proposes 'rule-based time-slot formatting' for the free tier. Rules alone will fail on natural speech ('after lunch maybe call Kofi, then gym if I have energy'). Recommended tiers:

- **Tier 0, on-device:** lightweight date/time extraction (chrono-style parser) plus a small on-device language model where the device allows it. Quality is acceptable, not great.
- **Tier 1, free with limits:** cheap cloud model via your proxy with a daily cap (for example 2 organisation calls per day, which matches the two check-ins). Cost per active user is a few cents per month, see section 11.
- **Tier 2, Pro:** stronger model, more calls, weekly reviews.
- **BYOA:** user key or endpoint, same JSON contract.

All tiers use one strict JSON contract so engines are swappable:

```json
{
  "entry_type": "morning_plan | evening_log | note",
  "items": [
    {
      "kind": "task | activity | thought | idea | dream | expense | win",
      "title": "string",
      "start": "ISO time or null",
      "duration_min": 30,
      "amount": null,
      "currency": null,
      "tags": ["string"],
      "confidence": 0.0,
      "source_span": [0, 42]
    }
  ],
  "mood_words": ["string"],
  "summary": "string"
}
```

`source_span` links every item back to the transcript so users can verify and trust the output. Low-confidence items are flagged for one-tap review. Validate every response against the schema and fall back to saving the plain transcript on failure.

### 6.4 BYOA design

- Provider adapters for OpenAI-compatible, Anthropic and Gemini APIs, plus a generic webhook.
- Keys stored in the device secure enclave, never logged, never sent to your servers.
- Clear consent screen: text leaves the device and goes to the provider the user chose.
- 'Autonomous actions' (create calendar events, draft emails) require explicit per-action permission and a confirmation step. Do not ship autonomous actions in V1.
- MCP support on mobile is complex (remote servers only, authentication, tool-permission UX). Treat it as V2.

### 6.5 Sync and backup

V1: no server sync. Provide an encrypted backup file and restore, plus optional iCloud/Google Drive placement. V2: end-to-end encrypted sync using a CRDT or per-record versioning, with keys derived from a user passphrase and a recovery key. Be honest in the UI that losing both the passphrase and recovery key means data cannot be recovered.

## 7. Data Model (SQLite)

### 7.1 Core tables

- **days**(id, date, timezone, mood\_score nullable, created\_at)
- **entries**(id, day\_id, type \[morning, evening, quick\], audio\_path, transcript, transcript\_edited, status, language, created\_at, updated\_at)
- **items**(id, entry\_id, day\_id, kind, title, body, start\_at, duration\_min, status \[planned, done, partial, skipped\], planned\_item\_id nullable, amount, currency, confidence, source\_start, source\_end)
- **tags** and **item\_tags**
- **prompts**(id, slot \[morning, evening\], text, pack\_id, active)
- **settings** (key/value) and **ai\_jobs**(id, entry\_id, engine, status, attempts, error, cost\_estimate)
- **category\_corrections**(id, original\_kind, corrected\_kind, text\_sample\_hash) for personalisation
- Virtual FTS5 table over transcripts, titles and bodies.

### 7.2 Rules

- Soft-delete with a 30 day recycle bin.
- Every record has a UUID and updated\_at to allow future sync.
- Store times in UTC with the day's IANA timezone, so travel does not corrupt history.
- Schema migrations are versioned and tested on real old databases.

### 7.3 Learning categorisation

Start simple: user corrections are stored and the most recent examples are added to the prompt as few-shot hints ('this user labels gym sessions as Activity, not Note'). Do not claim model training; call it 'learns your preferences'.

## 8. UI and UX Recommendations

### 8.1 Design direction

- Minimal, clean, adapting to use and bringing the most used feature to the for. The idea is to reduce usage friction as much as possible.&#32;
- Notification should be noticeable but pleasant, like an assistant that is welcome, soft translucent dropdown with question and a means to start a voice recording or type. Once typing/recording starts, show a date and a transcription.&#32;
- Dark mode from day one, using design tokens (colour, spacing, type) defined once.
- One strong signature element: an animated sound-wave 'ember' that glows during recording.
- Motion and haptics are deliberate and short: a soft tap on record start, a gentle double tap on save.
- UI should fold away after entry but should also be recalled easily whenever needed.

### 8.2 Information architecture

Five bottom fly out menu:

1. **Today:** the timeline with the plan, the log and a large record button.
2. **Archive:** calendar and search.
3. **Capture** (centre button): instant record.
4. **Insights:** weekly review (locked/teaser in V1).
5. **Settings.**

### 8.3 Key screens

- **Onboarding (3 screens max):** value in one sentence, choose reminder times, microphone and notification permission requests with plain-language reasons shown before the system dialogs. First recording is part of onboarding.
- **Today:** vertical timeline, plan items on the left rail, actual log on the right, completion marks, floating record button.
- **Recording:** full-screen, live waveform, large stop button, optional live caption, a visible 'type instead' link, and a rotating prompt at the top.
- **Review:** transcript on top, extracted items below as editable chips and rows, low-confidence items highlighted, Accept all / edit.
- **Entry detail:** audio player with transcript sync, type switcher, tags.
- **Weekly review:** planned vs actual bar chart, time by category, mood words, one suggestion.
- **Privacy centre:** plain language list of what is stored where, AI provider in use, export and delete buttons.

### 8.4 UX guardrails

- No streak punishment, no guilt copy. Missing a day shows a soft 'welcome back'.
- Quiet-hours and 'skip today' options on every reminder.
- Always allow retry of failed AI steps without re-recording.
- Support users who cannot speak at that moment: typing and quick-tap templates ('Today I...').
- Accessibility: dynamic type, screen reader labels, high contrast, captioned audio, and no feature that is voice-only.
- Localisation-ready from the start (string files, right-to-left safe layouts, date and currency formats).

### 8.5 Ambient, OS-like Experience

GRIOT should feel like a system layer: prompts arrive as light translucent sheets, take seconds, then fold away, and the app is one gesture away when recalled.

**Design rules**

- Check-ins never take over the full screen. They are bottom sheets at 50 to 70 percent height over a blurred, translucent background, dismissible by dragging.
- When a task is saved, show a short confirmation (about 1.5 seconds), a soft haptic, then the sheet slides away and the user returns to where they were.
- Recall is available from a widget, a lock screen or Control Center control, a quick-settings tile, the action button or a shortcut, a voice assistant phrase, and a small peek handle inside the app.
- Visual language is neutral: system fonts (or one neutral typeface), thin line icons, light and dark mode that follow the OS, and Material You dynamic colour on Android.
- Motion uses short spring animations under 250 ms and respects the reduce-motion setting.

**What each OS actually allows (verify against current Apple and Android documentation during the Phase 0 spike)**

| Behaviour | iOS | Android |
| --- | --- | --- |
| Translucent prompt appearing over another app | Not allowed. Use a notification, a Live Activity, or an in-app translucent sheet that opens when the user taps | Not on its own. A tap on the notification can open a translucent activity that looks like a sheet over the previous app. Draw-over-apps permission exists but is sensitive and risky for store approval, so avoid it |
| Prompt at a set time | Local notification, with custom expanded UI through a notification content extension | Heads-up notification with inline reply and action buttons |
| Answering without opening the app | Text-reply action, interactive widget buttons, Shortcuts and App Intents | Inline reply, widget, quick-settings tile |
| Fast recall | Lock screen widget, Control Center control, action button, Siri | Home widget, quick-settings tile, app shortcuts, assistant |
| Glanceable state while recording | Live Activity and Dynamic Island | Ongoing notification |

Recording generally has to start with the app in the foreground on both platforms, so the notification tap opens the translucent sheet and recording begins immediately. Widgets, Live Activities and notification extensions need native Swift and Kotlin code beside React Native. Expo config plugins help, but budget real time for it as a solo builder.

## 9. Notifications and Habit Mechanics

- Use local notifications scheduled on-device so they work offline and cost nothing.
- Smart timing: suggest a time at onboarding, then adapt to when the user usually records.
- Notification actions on supported platforms to start a recording straight from the notification.
- Gradual typing nudges: week 1 voice only; week 2 'edit one line'; week 4 optional 'write a sentence about today'. Make this a user-controlled setting.
- Respect OS limits (iOS notification delivery is not guaranteed in all focus modes; Android battery optimisation can delay alarms). Test on common budget Android devices.

## 10. Privacy, Security and Compliance

**Claim discipline:** the plan markets '100% private, zero data harvesting'. That is only true if no transcript leaves the device. As soon as cloud AI or a user's chosen provider is used, the claim must change. Use accurate language: 'Stored on your device. AI processing is optional, and you always see where your words go.'

- Encrypt the database at rest (SQLCipher), protect with app lock, exclude from OS cloud backups unless the user opts in.
- AI proxy: no logging of content, no storage, TLS only, signed requests, per-device rate limits, and a contract with the model provider that excludes training on your data (check current provider terms).
- Delete-everything function that removes entries, audio, models and keys.
- Laws and policies to review with a lawyer before launch: Ghana Data Protection Act 2012 and registration with the Data Protection Commission, GDPR/UK GDPR if any EU/UK users, CCPA for California, Apple and Google privacy 'nutrition label' disclosures, and children's data rules (set 16+ or 18+ age gate and say so in store listing).
- Journals can reveal mental health information. Do not diagnose. Include a supportive response when entries suggest crisis (a gentle message and local helpline links), and avoid framing mood insights as medical advice.
- Threat model basics: lost phone, shared phone, screenshot, malicious backup restore, prompt injection through transcript text when agents have tools.

### 10.1 User-Controlled AI and Privacy Levels

Onboarding includes an AI setup step, and users choose how much AI to use. Privacy is a setting, not a slogan.

| Level | What happens | Quality | Cost to you |
| --- | --- | --- | --- |
| Basic (on-device) | OS speech recognition and simple parsing run on the phone; text is not sent to any AI service | Lowest | None |
| Assisted (GRIOT AI) | Transcript text goes through GRIOT's proxy to a model provider to organise, categorise and polish entries | Good | Capped on free, higher on paid |
| Your own AI (V1.1) | Text goes to the provider the user chose, using their own key | User's choice | None |

- Each level states in plain words what leaves the device, shown at the moment it matters.
- Users can exclude categories (for example Dreams) or single entries from AI, switch levels at any time, and view an AI activity log of what was sent and when.
- **Writing Assist (optional):** removes filler words, suggests grammar and clarity fixes in English or French, and keeps the original text. Suggestions are accepted one by one.
- **Copy rules:** no absolute claims such as '100% private' or 'end-to-end encrypted' unless they are true for the exact feature. Describe what happens, name the processors in the privacy policy, and update the wording when features change.

## 11. Business Model and Unit Economics

### 11.1 Pricing hypothesis

- **Free:** unlimited capture, on-device transcription, limited daily AI organisation, local archive, export.
- **Pro (about 4 to 6 USD per month or 35 to 50 USD per year):** weekly/monthly reviews, calendar sync, higher quality AI, encrypted sync (V2), Ask My Journal, mood patterns.
- **One-time add-ons:** prompt packs, themes, printed book of a year (print-on-demand).
- **BYOA:** free forever as a differentiator, but it will not be a revenue source.
- Consider regional pricing; payment methods and store billing availability differ across Africa, so confirm what your target countries support.

### 11.2 Cost model (to verify with current provider prices)

Assume 2 organisation calls a day, about 1,500 tokens total each, on a low-cost model. At typical small-model prices this is roughly a few cents per user per month. 10,000 active free users could therefore cost a few hundred USD per month in AI, plus small hosting costs, which is manageable but not zero. Cap free usage and measure real cost per active user from the first beta.

### 11.3 Realism check on conversion

The plan's 3 to 5 percent conversion assumption is plausible for well-run consumer subscription apps but optimistic for a new, unknown one. Plan on 1.5 to 3 percent and test. With 2 percent conversion at 40 USD per year, 10,000 monthly active users produce roughly 8,000 USD per year gross before store fees (15 to 30 percent). Sustainable income needs tens of thousands of active users, so acquisition strategy matters as much as product.

### 11.4 Persona System and Monetisation

GRIOT adapts to the kind of entries each user makes most, and each persona gains specialised features over time. The paid layer sells depth for that persona, never access to the daily morning and evening loop. This refines the Pro list in 11.1.

| Persona | What the user records | Signals the app reads | Paid features that make it more relevant |
| --- | --- | --- | --- |
| Chronicler | Daily activities and routines | Past-tense activity items, mood words, time blocks | Planned vs actual analytics, calendar sync, weekly review |
| Project Builder | Project ideas and plans | Repeated project names, idea and task items, follow-ups | Project boards, idea linking and merging, milestones, progress digests |
| Archivist | Detailed accounts for later reference | Long entries, many typed edits, people, places and dates named | Deep search and Ask My Journal, people and place index, timelines, memoir and essay tools, printed book |
| Business Ledger | Business transactions and records | Amounts, currencies, vendor and client names | Ledger views, categories, receipt photos, monthly summaries, CSV and Excel export, recurring entries |
| Creative | Music and art inspiration | Audio with singing or humming, lyrics, image references | Music helper (4.7), hook library, song folders, image attachments and mood boards, project exports |

**How personas work**

- Every persona is a module: a prompt pack, extra entry kinds and fields, views, insights, widgets, exports and an entitlement key.
- Every user gets the free core loop plus a light version of the persona that fits them. Depth, automation and insights are paid.
- A person is a blend, not a single label. A musician who also tracks sales is, for example, 60 percent Creative and 30 percent Business Ledger.

**Persona detection (inventory from first use)**

- Cold start: onboarding asks one optional question ('What will you mostly record?') with five cards plus 'Not sure yet'. The answer is only a starting guess.
- From the first entry onward, every extracted item is counted by kind and by signal (amounts and currencies, sung or hummed audio, repeated project names, entry length, typed edits, time-block items).
- A score per persona is the weighted share of recent items. A first profile appears after about 5 entries, then updates weekly over a rolling 30 days. Starting rule to tune in beta: a primary persona needs at least 40 percent share and a 15 point lead.
- Detection runs locally on counts and rules, so it works at every AI privacy level. AI-labelled kinds improve accuracy but are not required.
- Behaviour overrides the onboarding guess. The user can see and change their profile in settings ('Your focus: Music ideas').
- Use the words focus or profile in the interface, not personality. The app measures what people record, not who they are, and personality claims invite distrust.

**Persona-aware marketing**

- Suggestions appear at the moment a locked feature would help, for example after the third song sketch: 'Tag tempo and key automatically? Try Creative free for 14 days.'
- Cap at one upgrade prompt per week, make every prompt dismissible, and honour 'don't suggest this again'.
- Offer a 7 to 14 day module trial before any charge, and show price, renewal and cancellation terms clearly (store rules require this).
- Store pages, in-app copy and notifications for a persona speak to that use case ('Your song ideas, organised'), not to generic journaling.
- Nothing the user already had becomes locked after the fact. Paid modules add features, they never hold existing entries hostage.
- Track per persona: profile confirmation rate, prompt-to-trial rate, trial-to-paid rate and churn, then drop or rework weak modules.

**Technical shape**

- `items.kind` is an extensible string, and a `data` JSON column holds module-specific fields. Each module registers its schema extension, prompts and views in a code-level module registry.
- Access is controlled with RevenueCat entitlements. The AI organiser receives only the prompt and schema extensions of the modules the user has enabled.

* Additional tables: `persona_scores`(persona, score, updated\_at), `user_profile`(primary, secondary, source \[inferred or manual\]), `module_state`(module, status \[off, trial, active\], trial\_ends\_at) and `upsell_log`(module, shown\_at, outcome).

**Pricing hypothesis (test in beta)**

- Launch with two plans only: Free and Plus (all modules, about 5 USD per month or 40 USD per year), so pricing stays simple.
- Add single-module purchases (about 2 to 3 USD per month, or 15 to 25 USD one time) only if beta data shows users want one module and not the rest.
- Chronicler is the free core persona. Build Creative and Business Ledger first as the first paid modules: Creative is your differentiator, and transaction records are a use case people readily pay for. Project Builder and Archivist follow as post-launch updates.

## 12. Go-To-Market and Retention

- Build in public from day one (X, TikTok, YouTube, LinkedIn). Show the voice-to-timeline moment: it demos well in 15 seconds.
- Pre-launch waitlist with a landing page and a TestFlight/Play internal testing group of 100 users.
- Niche entry points: creators and musicians (high word of mouth), students, remote workers, and African and diaspora communities who identify with the griot brand.
- Retention mechanics ranked by value: weekly review (the reward), widget presence, exports of memories ('On this day'), and community prompt packs later. Longitudinal data creates switching cost only if users feel the insights are valuable, so ship the weekly review early.
- Target metrics: Day-1 40 percent, Day-7 20 percent, Day-30 10 percent, at least 3 check-ins per week for retained users, first-recording completion above 70 percent in onboarding.

## 13. Competitive Notes and Moat

- Re-verify the competitor list before relying on it; this market moves quickly and several named apps may have changed pricing or features.
- The largest competitors are not other niche apps. They are Apple Journal, Day One, general voice assistants (ChatGPT, Gemini and Claude voice modes), Notion/Google Calendar integrations and built-in OS features. Your edge must be the ritual (prompted twice a day) and the plan-versus-actual structure.
- Features are copyable. Durable advantages: the quality of the structuring, the feel and speed, user history, trust, and community. Trademark protection helps with the name only.

## 14. Roadmap and Timeline

Assumes 1 to 2 developers plus a part-time designer.

| Phase | Duration | Deliverables |
| --- | --- | --- |
| 0. Validation | 2 to 3 weeks | Interviews, concierge test, name and trademark check, clickable prototype, decide framework |
| 1. Foundations | 3 weeks | Repo, CI, design system, SQLite schema, secure storage, recording module, notification scheduling |
| 2. Core loop | 5 weeks | Transcription pipeline, organisation engine and schema, morning and evening flows, timeline UI |
| 3. Archive and trust | 3 weeks | Search, calendar view, export, app lock, backup, privacy centre |
| 4. Polish and beta | 4 weeks | Performance work (record under 0.5 s), haptics, animation, accent testing, closed beta with 100 users |
| 5. Launch | 2 weeks | Store assets, privacy labels, subscription setup, press and community launch |

Realistic total: about 5 to 6 months to a launch-quality V1.0. V1.1 follows, then V2 features based on usage data. Music Mode is a separate 8 to 12 week effort.

### 14.1 Solo Schedule (Side Income)

The lean V1 takes roughly 950 hours, which is about 10 months at 20 hours a week or about 14 months at 15 hours a week. These are planning estimates and will move as the spikes report back.

| Phase | Focus | Approx. hours |
| --- | --- | --- |
| 0. Validation | Interviews, concierge test, Figma prototype, spikes (record latency, ambient UI feasibility on both OSes) | 80 |
| 1. Foundations | Repo, design tokens, SQLite schema, recording, notifications, EN/FR string setup | 120 |
| 2. Core loop | OS speech transcription, AI organiser, morning and evening flows, review screen | 250 |
| 3. Archive and trust | Timeline, search, export, backup, AI privacy settings, onboarding | 150 |
| 4. Ambient layer | Translucent sheet, auto-fold, one widget, quick actions | 120 |
| 5. Beta and polish | French and accent testing, performance, 50 to 100 beta users | 150 |
| 6. Launch | EN/FR store listings, subscription setup, legal pages | 80 |

**Solo rules**

- For V1, use OS speech APIs with a cloud fallback, and move to on-device Whisper in V1.1 once the loop is proven. This supersedes the Whisper default in 5.3 and 6.2 for the first release only.
- Buy instead of build: RevenueCat, Sentry, EAS Build and a hosted proxy function.
- Cut order if time runs short: extra widgets and Live Activity first, then Writing Assist, then module previews. Never cut export, backup or the review screen.
- After launch, ship one persona module every 6 to 8 weeks, starting with Creative, then Business Ledger, then Project Builder and Archivist.
- Fixed costs to plan for: Apple Developer Program (about 99 USD a year), Google Play (about 25 USD once), a domain, a small AI and hosting budget, and trademark fees.

## 15. Quality, Testing and Team

- **Testing:** unit tests for parsing and schema validation, a golden set of 200 recorded spoken plans and logs (varied accents, noise, languages) to benchmark transcription and organisation accuracy on every change, E2E tests on key flows, and device lab coverage (low-end Android, older iPhones).
- **Performance budgets:** cold start under 2 s, record start under 0.5 s on mid-range devices, app size under 60 MB plus optional model download, battery use under 2 percent for a typical day.
- **Roles:** product owner/founder, 1 to 2 mobile engineers, 1 UI/UX designer, part-time backend/AI engineer, part-time QA and legal review.

## 16. Risk Register

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Scope creep across journal, planner and music apps | High | High | Strict MVP; Music Mode gated on retention data |
| Poor transcription for accents or code-switching | High | High | On-device Whisper, accent test set, easy editing, multilingual roadmap |
| Users stop after two weeks | High | High | Weekly review, gentle nudges, widgets, concierge test before build |
| AI structuring errors erode trust | Medium | High | Review screen, confidence flags, source spans, schema validation |
| Privacy claims not matching reality | Medium | High | Accurate wording, privacy centre, clear provider disclosure |
| Free tier costs exceed budget | Medium | Medium | Daily caps, small models, cost dashboard, BYOA |
| Data loss with local-first storage | Medium | High | Easy encrypted backups, prompts to back up, export, later sync |
| Big platforms ship similar features | High | Medium | Niche focus, community, design quality, speed of iteration |
| Store rejection (AI, privacy, subscriptions) | Low | Medium | Early review of store policies, clear disclosures |
| Notification unreliability on Android | Medium | Medium | Battery-optimisation guidance, in-app fallback reminders |

## 17. Open Decisions

1. Target launch markets and primary platform.
2. Framework choice confirmed after a two-week technical spike (record latency and on-device Whisper on a low-end Android).
3. Final name after trademark search.
4. Pricing and regional pricing.
5. Whether Music Mode is a mode, a separate app, or a later partnership.
6. Funding model: bootstrapped solo, small team, or external funding.
7. Languages supported at launch.

**Remaining questions after the founder's answers**

1. Confirm that persona depth is the paid layer and the daily loop stays free.
2. How many hours a week can be committed, and for how long?
3. What monthly budget is available for AI, hosting and tools?
4. Is a Mac available for iOS builds and testing, and which test phones (especially a low-end Android) are on hand?
5. Which persona matters most to you personally, and should Creative or Business Ledger be the first paid module?
6. Who are the first 15 people you can interview about journaling and planning habits?

## 18. Immediate Next Steps (first 30 days)

1. Run 15 user interviews and a WhatsApp concierge test.
2. Run a technical spike: record latency, on-device Whisper accuracy and speed on 3 devices.
3. Build a golden set of 50 sample spoken days for testing the structuring prompt.
4. Design the Today, Recording and Review screens in Figma and test with 5 users.
5. Run name and trademark checks and secure handles and domain.
6. Decide platform, framework and budget, then start Phase 1.
