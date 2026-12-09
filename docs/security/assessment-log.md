# Security assessment log

A running record, appended after every task rather than written once at the end. The value is in
the pattern: what each task opened, and what we chose not to fix yet.

Run `npm run security` (or `bash scripts/security-check.sh`) — it is wired into CI.

## Threat model, stated plainly

GRIOT holds a person's most candid text and photographs, on a device that is sometimes shared,
often lost, and never logged into. There are no accounts, so there is no server-side identity to
compromise — which removes a whole class of breaches and leaves four that matter:

1. **Device compromise** — someone holding the unlocked phone, or a backup of it.
2. **At-rest exposure** — the database file copied off the device by malware or a forensic tool.
3. **The proxy** — the one place plaintext leaves the device, by the user's explicit choice.
4. **Supply chain** — a dependency or build artefact that does something undeclared.

Everything below is judged against those four.

## Automated checks (and their limits)

| Check | Catches | Does not catch |
|---|---|---|
| `npm audit` (prod fails on high/critical) | known advisories in shipped packages | a malicious package with no advisory |
| Secret scan over tracked files | a key pasted into source or docs | secrets already in git history pre-scrub |
| SQL interpolation scan | query text built from values | a logic bug that queries the wrong table |
| Privacy-claim scan | copy promising encryption the driver lacks | a false claim phrased differently |
| `console.*` scan | transcript text reaching logcat | a third-party SDK logging for us |

What is **not** covered at all yet: SAST beyond lint, dependency-integrity review, on-device
inspection, fuzzing of the parser, and any review of the proxy (it does not exist yet).

## Per-task assessments

### T00 — UI model bake-off
No production code. Models were driven through `hermes` with a throwaway sandbox.
**Finding:** none for the product. Worth noting the bake-off leaves generated code from five
models on disk under `_bakeoff/`; it is gitignored, and contains no user data.

### T01 — scaffold, CI, boundaries
`expo`, `react-native`, `typescript` pinned. No install scripts declared in `package.json`. The
layer-boundary lint rule is a security control as much as an architecture one: it stops a screen
from reaching `expo-sqlite` or `expo-secure-store` directly, which is how storage access drifts
out of the reviewed path. `.env` untracked and ignored.
**Finding:** 22 moderate advisories, all in the Jest/Babel toolchain (`glob` AbortSignal bypass and
its dependents). Dev-only, never shipped → F-02.

### T02 — token pipeline
Generator reads a local JSON and writes TypeScript. No network, no eval, no dynamic imports.
**Finding:** none.

### T03 — i18n
Copy is inlined into the bundle. No user data. Reviewed the privacy-adjacent strings against D6:
the onboarding text says "audio stays on your phone" and does not claim the database is encrypted.
**Finding:** the claim "Nothing you say leaves your phone" belongs to the Basic level only; if that
copy is ever reused for the Assisted level it becomes false. Enforced by the privacy-claim scan →
F-11.

### T06 — database, migrations, driver
- Migration SQL is source-only; the single `PRAGMA user_version = ${…}` interpolation is guarded by
  an integer assertion and never touches user input.
- Each migration runs inside `BEGIN … COMMIT` with the version bump in the same transaction, so a
  crash cannot leave a database claiming to be newer than it is.
- `PRAGMA foreign_keys` is set per connection in the open path and in every test, because the
  default is OFF and the cascade tests would otherwise pass vacuously.
- **The database is not encrypted.** `handle.encrypted` is `false` and says so → F-01, F-04.
- Media paths are constrained to relative by CHECK, so a restored backup cannot point at another
  device's container → prevents a class of path traversal at restore time.

### T07 — repositories
Every query is parameterised. The two interpolation sites are reviewed exceptions: a guarded
`PRAGMA` and a `?` placeholder list whose length comes from an array, not from a value. No query
takes an identifier from the caller — table and column names are literals in source.
**Finding:** `listForEntries` builds `IN (?, ?, …)`. It is safe today because the count is derived
from the array length, but a future caller passing 10,000 ids would hit SQLite's variable limit —
a availability bug, not an injection one → noted in backlog.

### Note — entries lost between T08 and T10

This file was overwritten with unrelated HTML at T08 and the overwrite went unnoticed for two
tasks; the per-task assessments for T08 and T09 are gone. Git preserved the T07 version, which is
what this rebuild starts from. The lesson is in F-16: a document is not verified by being written.

### T10 — the on-screen components

- Thirteen components on top of the six primitives, all token-driven: the purity gate refuses a
  literal colour, size or radius in `src/ui`, so a component cannot quietly carry its own palette.
- Accessibility is asserted in a render test for every pressable: an accessible name derived from
  copy, a role, a disabled state, and ≥44pt targets. Four defects were found this way — a `role`
  without `accessible`, a validation message rendered twice, a `Toggle` that still changed while
  disabled, and an invented `accessibilityState.invalid` that React Native does not have.
- **Disabled is a state, not an opacity.** The first version faded the whole button to 45%, which
  put the dark-mode label at roughly 1.2:1 — the state a user sees while waiting for a save was the
  least readable thing on screen. Now: neutral surface, hairline border, secondary label (5.3:1
  light, 6.9:1 dark), both pairs already covered by the contrast test → F-14.
- The gallery is `__DEV__`-gated, so no debug surface ships in a release build.

### T10 follow-up — three visual defects, none of them cosmetic

Padding, mark parity and disabled contrast were reported from the device. Padding: a row's time and
mark sat against the card edge, which breaks first with a longer time string in a longer locale.
Marks: "partial" used a different glyph (◐) from "done" (✓) — two glyphs have different ink sizes,
so no font-size matching makes them equal. A shared check was tried and rejected in review: a check
does not say "partly". Partial is a drawn half-disc at the same diameter as the check's ink height
(36px vs 35px measured on device), and skipped is a drawn rule, because a dash glyph is offset
inside its advance width and never lined up (→ F-15).


### T11 — the seven screens

- Every screen renders four conditions from a `ScreenState` plus its view model: loading, error,
  empty, full. A screen that cannot say "nothing yet" differently from "broken" is a screen that
  will lie to someone at 06:00.
- Fetching has not landed, so the screens hold no network, no credentials and no file paths: they
  read display-ready view models and call commands. The fixture boundary is the security boundary
  for now, which is why the two new contracts carry no ids beyond row identifiers.
- The dev shell that switches screens and states is `__DEV__`-gated, so the fixture data and the
  state switcher cannot ship in a release build.
- Loading is not a spinner: `Skeleton` animates opacity only, is marked `progressing` with a label
  so it is announced, and stops entirely under Reduce Motion.
- Two real defects were caught by rendering, not by tests: timeline/review chips were being
  squeezed to "Tas" on narrow rows (a screen reader would have read the same clipped string), and
  the check-in prompt was rendered twice — once in the sheet meta line, once in the prompt card.

**Finding:** the screens are proven against fixtures, not against the repositories that will fill
them. A contract can be satisfied and still be wrong about reality → F-17.

### T12 — audio recorder

- The recorder is chunked (see `design/decisions/audio-chunks.md`), and the parts that decide what survives a crash were written to be testable without a microphone: a fake driver fails on demand, a fake clock makes rotation deterministic.
- **A manifest names files; a file never names itself.** Recovery reads the manifest and ignores orphaned files, so a partially written segment can never be replayed as if it were complete audio.
- A manifest that cannot be parsed is an error, never an empty recording. Silence is an acceptable outcome for a crash; "no recordings" when there were recordings is not.
- File names are stored as bare names and the manifest parser rejects absolute paths, the same rule as `entry_media`. Nothing in the audio path can address a location outside the app's directory.
- Recording permission is checked before any file is created; refusal leaves no artefacts on disk.
- Audio is not encrypted at rest (F-01 covers it), and nothing in this service uploads, logs or embeds audio. Metering is normalised to 0..1 in the driver so no screen sees a dB value.
**Measured on the Pixel 7 (acceptance evidence):** start 165 ms wall / 158 ms service against the
500 ms gate; six closed chunks at ~30.3 s and ~58 KB each; and a real kill — `am force-stop` in the
middle of a recording — recovered exactly the two closed chunks with `crashed=true`. Screenshots in
`docs/device/t12-*.png`.

**Implementation findings from the device run, both invisible to typecheck:**

1. SDK 58's `expo-file-system` legacy functions (`writeAsStringAsync`, `moveAsync`) typecheck through
   re-export shims and throw at runtime. The store now uses the `File`/`Directory` classes.
2. `File.write()` creates the file itself, so calling `create()` first turned every manifest write
   into an "already exists" rejection. Also, a rejected `tick()` promise crashed the app rather than
   the recording — the tick is now caught, because losing a rotation must not take the app with it.

**Second run, microphone free — capture closed:**

| Run | Start | Mic state | Level | Result |
|---|---|---|---|---|
| 1 | 165 ms | `src:MIC silenced` (a call held it) | 0.00 | chunks + crash recovery valid, audio silent |
| 2 | 415 ms | not silenced | 0.42 | real capture |
| 3 | 386 ms | not silenced | 0.41 | 5.8 s segment, 12,256 B, `manifest: 298 bytes`, `recovered: 1, crashed=false` |

Three findings this exposed, all invisible to tests:

1. **Metering was off in the stock preset.** `metering` came back undefined and my normaliser read
   that as 0.00 — so silence and absence-of-data looked identical. Anything that reports a level
   must distinguish "quiet" from "no reading".
2. **Android tells you when another app took the microphone.** `dumpsys audio` marked our sessions
   `src:MIC silenced`. That is the difference between "the recorder is broken" and "the recorder was
   pre-empted", and the difference between a 15 kbps near-silent file and real audio.
3. **Two recorders wrote one manifest.** Starting again while recording created a second instance
   whose manifest overwrote the first, which is why one run reported `recovered: 0` for a session
   that had two segments. The probe now refuses a second start; production wiring will hold one
   instance.

**Findings:** F-18 resolved by measurement. F-19 (playback must consume a sequence of chunks)
stands as a design obligation for EntryDetail.

### T11 in the hand — the visual pass

Render tests prove structure; they cannot see a label printed twice. Walking all six screens on
the Pixel 7 found three defects that every automated check had passed:

1. **Tags were clipped to "Tas"** on rows with a long title — the chip was being squeezed by a
   competing flex child. A screen reader would have announced the same clipped string.
2. **The check-in prompt printed twice** — once in the sheet's meta line, once in the prompt card.
3. **The sheet title printed twice** — once as the sheet's own caption, once inside the prompt card.
   Fixed by letting the sheet keep the title as its accessible name but not render it.

The lesson is the same one the Skeleton rule encodes: **presence is not legibility.** A component
can be in the tree, announced, and still show the user the wrong thing twice.

### T13 — speech to text

- The service takes a bare file name (never a path), routes `en`/`fr` explicitly to the engine, and
  refuses a language it cannot do *before* spending a request.
- **No failure path deletes audio.** That is asserted, not described: a test injects a delete
  function and checks it is never called on provider error, timeout, silence or refusal. The audio
  is the irreplaceable artefact; a failed transcript is a retry, not a loss.
- Transitively: silence returns `empty` with the audio retained and no retry — because retrying
  silence burns the user's data to learn the same thing twice.
- Transcription is unbuilt beyond the service: every engine route is blocked (no cloud credit; the
  Android on-device recogniser will not accept a recorded file; a bundled model is a size decision).
  Written up in `design/decisions/transcription.md`, which also flags that the **Basic** privacy
  level cannot both promise "nothing leaves your phone" and transcribe, unless a model ships in the
  app. That is a copy-vs-capability conflict, so it is F-20.

### T13 — the user's own endpoint (BYO key)

The decided architecture puts a user-supplied URL and key in the request path, which is a new class
of risk for this app. Rules, and where each is enforced:

1. **HTTPS only**, except loopback. A key posted over plain HTTP is a leaked key, and the body is
   somebody's diary. Enforced in `endpoint.ts`, tested.
2. **No credentials in the URL.** `https://user:pass@host` ends up in proxy logs and pasted issues.
   Rejected, tested.
3. **The key never appears in an error, a log line or a stack trace.** The remote engine keeps only
   the status code from a provider response, because providers quote the key back at you in error
   bodies. `redact()` exists for anywhere a URL must be logged.
4. **The key is not in the transcript, the manifest or the database.** It belongs in secure storage
   at T23; nothing in this layer persists it.
5. **The audio goes only where the user pointed it, and only when they pointed somewhere.** With no
   endpoint configured the chunk never leaves the device — the device model is the floor, so silence
   about the network is the default rather than a fallback.

**Finding:** a configured-but-broken endpoint fails silently into the device model by design, which
is right for the recording and wrong for the user's wallet. Settings must show the last failure
(F-21).

### T13 — provider catalogue and a second key

Adding Gemini means a second place a secret lives, and a second vendor in the request path.

- The Gemini key travels in the `x-goog-api-key` header, never in a URL, so it cannot land in a
  proxy log or a screenshot of the endpoint.
- `401`/`403` is mapped to a non-retryable `provider` failure: a wrong key must not be retried, and
  it must not silently fall through in a way that hides the misconfiguration — the chain records the
  attempt, and settings will surface the last failure (F-21).
- `429` is `rate-limited` and retryable, because the free tier's quota is a "later", not a "no".
- Which engine ran is recorded per attempt; the key never is.
- **On-device means on-device.** Choosing "On-device model only" produces a single-engine chain with
  no network fallback, so the privacy choice cannot be quietly overridden by a fallback.
- The bundled model is still absent, so that option is honestly marked unavailable rather than
  appearing to work.

**Note for the reviewer:** the Gemini request body for inline audio is unverified against the live
API (Google publishes SDK examples only). Confirming it needs one real key, and that is the only
thing standing between this engine and a transcribed sample.

### T13 — corrected: the platform route costs nothing and leaves nothing

Checked the vendor docs instead of trusting the earlier note, and the earlier note was wrong. Both
platforms read recorded files on-device:

- **iOS** `SFSpeechRecognizer` + `SFSpeechURLRecognitionRequest`, offline with
  `requiresOnDeviceRecognition`.
- **Android** ML Kit **GenAI Speech Recognition**, `AudioSource.fromFile()`, API 31+, decodes M4A
  on the device, en-US and fr-FR both supported, model downloaded at first use.

**Security consequence, and it is the good kind:** the default path now sends the audio nowhere. No
key exists to leak, no vendor receives the diary, and the "nothing leaves the phone" level is true by
construction rather than by copy discipline. A user key is opt-in for people who want a different
engine; Gemini is opt-in for devices where the platform recogniser is unavailable.

**Also corrected:** the plan to bundle a 60 MB whisper model is dropped. It would have duplicated the
platform, grown every install, and complicated every release — for a capability the OS already has.

**Residual risk to watch:** ML Kit is beta with no SLA, and its model needs one online moment before
it works offline. That must be a visible "preparing the on-device model" state, not a silent failure.

### T14 — the entry state machine

A pure reducer, and the invariants are properties rather than examples: 200 seeded random histories
per invariant, replayed deterministically.

- **Audio is never lost except by `purge`.** A second recording replaces it legitimately, which is the
  distinction the first version of this test got wrong — "never lost" is the guarantee, "never
  changed" is not.
- **An engine never overwrites typed text.** Once `transcript.source === 'user'`, a later
  `transcribe.succeeded` is ignored. That is the difference between a tool that helps and one that
  eats corrections.
- **A failed transcription does not touch the audio**, and the entry stays `recorded` rather than
  `failed` when audio is present: the failure is a missing transcript, not a missing recording.
- **`purge` is terminal.** No event after it changes state, which is what makes "delete everything"
  mean something.
- **A drift guard** asserts the machine covers every status the schema can store, so a new column
  value cannot create an unhandled state.

**Still open, and honest:** the machine is not yet wired to the database or the queue. That is T19's
job, and until then this is a contract with tests rather than a running system.

### T15 — the organiser boundary

- **Everything crossing the boundary is validated** (Zod). An engine is the one place probabilistic
  output becomes structured rows, so "it returned JSON" is not "it returned our shape". A string
  time is refused rather than coerced, an unknown kind is refused, a title over 200 characters is
  refused.
- **The fallback keeps the transcript.** When an engine fails or answers nonsense, the words are
  saved as a single note (`transcriptAsNote`). A recording must never produce nothing, whatever the
  organiser does.
- **The basic engine has no network, no clock and no randomness.** Same sentence in, same item out —
  which is what makes the golden-set number reproducible and a failure debuggable.
- `source_span` is stored for every item, so a correction can be traced back to the words that caused
  it rather than to a summary of them.

### T15 — the measurement, and what it is worth

| Set | Result | What it means |
|---|---|---|
| development (17 blocks) | **17/17 = 100%** | The rules were tuned against this. It proves the rules work on the sentences they were written for. |
| held out (9 blocks) | **9/9 = 100%** | Written before tuning. First run was 8/9; the miss was a general bug (`7:30pm` read as 07:30), fixed as a rule, not as a sample. |
| messy speech (6 blocks) | **5/6 = 83.3%** | Added afterwards to find the ceiling: filler, spoken numbers, a mid-sentence correction. |

**Read the 100% with suspicion.** Twenty-six hand-written sentences, by me, with an engine I wrote.
It clears the 70% gate the guide sets, and it says nothing about real speech on a real phone. The
83.3% on messy input is the more honest number, and the single failure is the interesting one: *"moved
to 3 no 4"* — a self-correction. Handling that needs either a model that understands repair or a
heuristic for "no/actually/wait" that will misfire elsewhere. It is left unsupported and named here
rather than papered over with a rule that would pass this set and fail the next.

**Two fixes came from failures, and both were general:** clock forms must read their meridiem
(`7:30pm`), and spoken hours must be read at all (`nine thirty`, `neuf heures et demie`). People say
times as words far more often than as digits; without that, most real check-ins would produce items
with no time.

### T12 — closed, with what the probing actually found

The acceptance criterion was plumbing (start under 500 ms, 30 s chunks, a manifest, recovery). All of
that already passed. The open question was whether the files contained the user's voice, and chasing
it turned up five real defects — four of them mine.

**1. The app could not load at all.** `app.json` listed the speech module as `"modules/speech-recognition"`.
Expo resolves plugins from `node_modules` or a path beginning `./`; the bare form raised a
`PluginError`, and because the manifest request fails, Expo Go showed "Something went wrong" for every
launch since T13 — including one I attributed to a transport problem. Fixed by pointing at
`./modules/speech-recognition/app.plugin.js` (the directory form then loaded the module's JS entry and
dragged `expo-modules-core` into ESM resolution under Node 26).

**2. The manifest could not find its own audio.** It stored `file` as a basename, while the recorder
writes into the cache directory. Recovery could list a segment it could never play, and T19's playback
would have failed on the first tap. Segments are now *adopted* out of cache into
`<documents>/audio/<sessionId>/` at close, the manifest stores `"<sessionId>/<file>"` — relative, so a
restored backup cannot point into another container — and the store exposes `resolve()` to rebuild the
URI. A test asserts the prior value is never stored (`__tests__/audio-recorder.test.ts`).

**3. The requested codec was ignored, twice.** `RecordingPresets.HIGH_QUALITY` asks for 44.1 kHz
stereo AAC 128 kbps; the device wrote **AMR-NB, 8 kHz, 12.8 kbps**, and every "bitrate" line I had
been reading as evidence was really that default. Options passed to the `AudioRecorder` constructor do
nothing in this SDK; `prepareToRecordAsync(options)` is where they take effect. Now **16 kHz mono AAC
64 kbps** — wideband, which is the right shape for speech and the ceiling for any recogniser.

**4. Bitrate is not a silence test.** I had claimed 15 kbps meant a muted microphone. It meant AMR. The
only proof that survived scrutiny was decoding a segment and measuring it: peak **0.106 FS**, RMS
**−33 dBFS**, 34% of 100 ms windows carrying signal, and the numbers moved when the source got louder
(−37.5 → −33 dBFS, active windows 5% → 36%). Evidence kept at `docs/device/t12-segment-16k-aac.m4a`
with its `afinfo` dump.

**5. A fixed session id inherited the previous take.** Clearing at start was missing, so a 20-second
recording reported four segments, three of them from an earlier run. `resetSession()` now runs before
recording, and it lives in the audio layer because the UI is forbidden from touching storage directly
(eslint caught that attempt).

**Still open, and named:** rotation is driven by a JS ticker, so when the screen sleeps the ticker stops
and one chunk grows instead of rotating — a 122 s segment was observed. Chunking exists precisely so a
crash loses seconds, not minutes, so this needs rotation in native code, which is the same dev-build
dependency as T13. Recorded here rather than papered over.

Measured after the fixes: start **121 / 372 / 374 / 382 / 393 ms**, rotation into two 30.4 s chunks,
manifest 707 bytes for three segments, recovery intact.

### T16 — the remote organiser, and what "invalid JSON" means

The acceptance criterion is one sentence: *invalid JSON falls back to a note and queues retry.* It is
tested for every way a remote model actually fails:

| Failure | Result |
|---|---|
| prose instead of JSON | note + retry (`invalid-json`) |
| JSON of the wrong shape (empty title) | note + retry (`invalid-shape`) |
| an HTML 502 page | note + retry (`http-error`) |
| no answer within the timeout | note + retry (`timeout`) |
| the network dies | note + retry (`network`) |
| the retry queue itself throws | **still** a note — an enqueue failure must not cost the transcript |

Security notes that shaped the code:

- **A degraded result is flagged, not disguised as success.** `degraded: true` lets the chain try the
  next engine instead of quietly replacing a user's plan with one blob of text. Without that flag, a
  cloud outage would look exactly like a working system.
- **No credential and no transcript is written to a log.** Failures carry a reason and, at most, a
  truncated snippet of the response — never the request body.
- **The timeout is enforced with an abort**, not with a race against an unhandled promise: a hung
  request must not keep a recording "processing" forever.
- **Fences are stripped, nothing else.** Wrapped JSON is a formatting habit; repairing broken JSON
  would mean guessing at somebody's words.

**Honest limit:** no provider was called. Every remote test uses a fake fetch, because the available
keys are all out of credit. What is verified is the client's behaviour against each failure; what is
not verified is any specific provider's reply format. The T17 proxy is where a real call first happens.

### T18 — the queue, and why "offline" is not a failed attempt

Acceptance: *offline entry organises after reconnect.* Implemented as a specific behaviour rather than
as an emergent one:

- **While offline the queue is not touched.** No job is claimed, no attempt increment, no backoff
  clock started. A user who records on a plane and lands an hour later gets an organised entry, not a
  "failed after 3 attempts" tombstone produced by retrying against a radio that was off.
- **The failure rule is the spec's**: 3 attempts, backoff 1 / 5 / 30 minutes, then the transcript
  survives as a single note so the entry is never empty. The note is written **only** when retries are
  exhausted — writing it on the first failure and then succeeding on retry would leave a duplicate
  note sitting beside the real items.
- **One open job per (entry, kind)** is a partial unique index in SQL, not a check in TypeScript, so a
  double tap or a re-entrant retry cannot queue the same work twice. A fresh job after completion is
  still allowed.
- **The attempt that gives up is recorded.** Found by a failing test: `fail()` was not writing
  `attempts`, so a job that took three tries reported two, and nothing could be reconstructed from it.
- **A failed call still counts against the daily cap**, because it was sent. This surfaced during
  testing: with two logged failures the third attempt was handed to the rules engine instead of the
  cloud — which is the intended product behaviour at the cap, and is now what the tests assert.
- **`ai_log` cannot hold a transcript.** The columns are `id, entry_id, provider, sent_at, chars_sent`,
  and a test pins that list exactly, including a check that no column name matches
  text/content/transcript/body. A future feature cannot quietly start storing what someone said in the
  table the user can export.

### T19 — the check-in hook, and the order that matters

Acceptance: *hooks return contract view-models only.* Tested as a boundary rather than trusted:

- **Exact key equality** on `CheckInVM` and `CheckInCommands`, plus explicit assertions that `entryId`,
  `dayId`, `status`, `audioPath` and `transcript` are *absent*. That is what stops a schema field from
  becoming a prop, and it is cheap to keep true.
- **The mapper is the single place rows become view-models** (`features/checkin/map.ts`), so
  `plannedItemId`, the `data` JSON and timestamps cannot travel into a screen by accident.
- **Low confidence is shown, not smoothed over**: below 0.6 an item is flagged so the user reviews a
  guess instead of trusting it.

Two ordering decisions worth writing down:

**The entry is written before transcription, not after.** The first version transcribed first and then
created the entry — a failing recogniser left audio on disk with nothing pointing at it. Audio is the
one thing that cannot be recreated, so the entry (with `audioPath`) is written first, and a failed
transcription queues a `transcribe` job so the words get a second attempt while the recording already
exists.

**Offline does not pretend.** When the organiser cannot run, the sheet gets no items and `canSave`
stays false, with the `draftLabel` copy explaining that the work is queued. The contract has no
"pending" flag; adding one in the hook would have been a screen change smuggled in as logic, so it is
left for the contract and its design doc to decide.

**Honest scope:** the hook is tested against a real SQLite database, but the app still renders fixtures
— nothing user-facing changed in T19. Wiring `CheckInSheet` to this hook is the next step, and it needs
the device recorder and transcriber behind the ports.

### T20 — plan vs log, and why the linking rule refuses most of the time

Acceptance: *plan vs log links by `planned_item_id`.* Implemented as a pure function, then persisted by
the hook — tested separately, because the rule is where an error becomes permanent.

**What a link needs:** same kind, a shared significant word (accent-folded, filler removed), and either a
start time within 20 minutes on both sides, or one side untimed with exactly one candidate.

**What it refuses, and why that matters more than what it accepts:**

| Refusal | Why |
|---|---|
| times disagree (18:00 planned, 09:00 logged) | the plan said something else; linking would rewrite the plan |
| kind differs (task vs expense) | a renewal fee is not the call |
| plan item already claimed | two log rows on one plan double-counts the day |
| log row already linked | re-running the rule must not move it |

A missing link costs two visible rows a person can merge. A wrong link costs the truth of the record,
silently, which is the one failure mode this feature cannot afford.

**Also fixed:** two copy keys were missing (`today.dateLabel`, `item.duration`) and the date is formatted
with `Intl` rather than a hand-built string — "Wednesday 9 December" has to also be "mercredi 9
décembre". Both languages got the key, so parity holds.

**Honest scope:** the hook and the rule are proven against a real database, but the Today screen still
renders fixtures. T20 changed logic, not what anyone sees yet.

### T21 — Archive merged into Entries, and pagination measured

**Merge (decided with Selom).** Archive and Entries both opened with "Search your days" and both listed
days; Entries was the only one ever designed as a picture. Keeping both asked the user to choose between
two identical doors, so Archive is gone: `src/contracts/archive.ts`, `Archive.tsx` and its fixture were
deleted, the calendar moved into Entries as a tab, filters and export became actions on the same screen,
and the `archive.*` copy keys were removed rather than left to rot. `EntriesVM` gained `activeTab`,
`month`, `filterKind`, `filterLabel`, `exportLabel`; `EntriesCommands` gained `setTab`, `selectDate`,
`filterByKind`, `exportEntries`.

**Pagination, measured rather than asserted.** Keyset paging on `(created_at, id)` with a partial index
`(created_at DESC, id DESC) WHERE deleted_at IS NULL` (migration v5). Over 10,000 real rows:

- first page **0.1 ms**, last page **0.4 ms** — 101 pages, 10,000 rows, no duplicates
- full-text search over 10,000 documents: **0.5 ms**
- the query plan is asserted to use `idx_entries_page` and to have **no `SCAN entries` and no
  `TEMP B-TREE`** — a timing test alone can pass on a fast machine, a scan cannot hide

An `OFFSET` page would read and discard every preceding row; that is the specific failure this design
avoids, and the test that would catch a regression to it is the plan assertion, not the clock.

**Honest scope:** the data layer, the hooks and the screen's contract are proven, but `Entries.tsx`
still renders fixtures — the screen is not yet wired to `useEntries`.

### T22 — export, backup, restore

**One dump feeds every format.** Markdown, JSON and the print document all come from `dumpAll`, so an
export cannot drift from what the app stores — the failure mode where the Markdown says one thing and
the journal another.

**The backup file describes itself**: `app`, `format`, `exportedAt`, row counts and a checksum. The
checksum is FNV-1a and the code says plainly that it detects truncation and corruption and **not**
tampering: a checksum stored in the same file cannot defend against someone editing both.

**Restore replaces, never merges.** Merging two histories produces a third that neither person wrote and
the user cannot tell which rows are theirs. The whole restore is one transaction, so a failure halfway
leaves the existing journal untouched instead of half-overwritten.

**The round-trip test compares every row** and separately asserts `planned_item_id` survived — that link
is what plan-vs-log means, and its loss would be invisible in a row count.

**The security gate refused my first implementation, correctly.** It built each INSERT from the backup
file's own column names, which hands a crafted file the choice of columns. Now: one literal statement
per table, a fixed column list, and anything extra in the file is ignored — which also means unknown
tables in a future file cannot be smuggled into the database.

**Honest gaps:** the PDF is rendered by `expo-print`; it builds and type-checks, but it has not been
run on a device. Cloud destinations (Drive, Box, Dropbox) are noted in `docs/backlog.md` with the
decisions they need, encryption-before-upload first among them.

### T23 — "an excluded kind never reaches the proxy" is enforced before the call

The criterion cannot be satisfied after the fact: a transcript that has been sent cannot be unsent. So the
worker classifies the entry **locally first** (the rules engine, no network), and the decision is made on
what it finds:

| Rule | Result |
|---|---|
| entry marked private | no remote call, `private` |
| AI level is Basic | no remote call, `level-basic` |
| the local engine saw an excluded kind | no remote call, `excluded-kind` (names the kind) |
| otherwise | remote allowed |

The test asserts the cloud engine's **call count is 0** and `ai_log` is **empty** — not that a remote
answer was discarded afterwards, which is the version of this feature that looks right and is not.

**Delete everything** empties every table in one transaction by reusing the restore path (one way to
empty a database, not two), and takes a `wipeFiles` port for the recordings — a wipe that removes rows
and leaves audio in cache is exactly the failure this exists to prevent.

**The activity log still cannot hold a transcript**: the columns are provider, time and size, and the
row mapper in `features/settings/policy.ts` is where that stays true as the screen grows.

**Navigation:** the dev screen switcher is now behind `__DEV__` and documented as what it is. The real
bottom bar (Today · Entries · Review, Settings behind a gear) stays in `docs/backlog.md` — it needs the
screens wired to their hooks first, otherwise it is furniture over fixtures.

## Findings register

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-01 | **High** | Database stored unencrypted; device theft or file copy exposes everything | Accepted until T04; D6 |
| F-04 | **High** | No key management exists, so "delete everything" cannot be made cryptographic yet | Blocked by F-01 |
| F-06 | **High** | The AI proxy does not exist; auth, per-device caps, redaction and log hygiene are all unbuilt | Planned T16/T17 |
| F-08 | **High** | Export/backup, if built before encryption lands, produces a plaintext archive of everything | Blocked by F-01 |
| F-03 | Medium | `griot://` is an unverified custom scheme; any installed app can register it and receive deep links | Post-MVP (App Links / Universal Links) |
| F-11 | Medium | No enforced rule that transcripts never enter `ai_log`, crash reports or analytics | Planned T16/T18 + test |
| F-07 | Medium | Photo EXIF (GPS) must be stripped **before** the file is written, not after | Planned with media capture |
| F-09 | Medium | No TLS policy for proxy calls; no pinning, no explicit cleartext refusal | Planned T16 |
| F-12 | Medium | No app-level lock; anyone with the unlocked phone reads the archive | Accepted for MVP; post-MVP biometric |
| F-02 | Low | 22 moderate advisories in the dev toolchain | Tracked; dev-only |
| F-05 | Low | `adb` platform-tools fetched without checksum verification | Dev machine only |
| F-13 | Low | npm install-scripts for `fsevents`/`@parcel/watcher` are unapproved by the wrapper | Review before release |
| F-14 | Medium | A disabled state communicated only by opacity can fall below readable contrast (dark Save was ~1.2:1) | Fixed at T10; contrast pairs enforced by test |
| F-15 | Low | Marks communicated by different glyphs cannot be made optically equal by sizing | Fixed at T10: marks are drawn shapes at matched geometry, not glyphs |
| F-16 | Medium | The security log itself was overwritten with unrelated HTML at T08 and the loss went unnoticed until T10 | Rebuilt from git; written with a verifying tool from now on |
| F-17 | Low | Screens are verified against fixtures only; the repositories that fill them arrive in T19–T21 | Re-check each screen against real data at T21 |
| F-18 | Low | Capture latency gate was unmeasured (no device) | **Closed at T12:** 165 ms measured on the Pixel 7 |
| F-19 | Low | Audio is stored as a chunk sequence, so the detail screen must play a sequence rather than a file | Design obligation for EntryDetail playback |
| F-20 | **High** | The Basic privacy level promises nothing leaves the phone, but transcription has no on-device route for recorded files | **Decided 9 Dec:** bundle the model; user endpoint takes precedence when configured |
| F-21 | Low | A broken user endpoint falls back to the device model silently, so the user may pay for an API we never reach | Surface the last endpoint failure in settings (T23) |

## Post-MVP improvement backlog

Ordered by what it buys, not by effort. Each names the check that will prove it.

**Before any beta with real user words**

1. **Encryption on** (F-01/F-04): SQLCipher-capable driver, key in the platform keystore, and
   *delete everything destroys the key*. Proof: a test that reopens the file without the keystore
   entry and fails loudly; a test that after delete, the raw bytes contain no readable text.
2. **Proxy hygiene** (F-06/F-11): per-device token stored in secure storage, IP ceiling, request
   logs containing method/status/latency only. Proof: a test asserting the log line for a request
   contains no substring of the prompt.
3. **No transcripts in error paths**: a scrubber between any crash/analytics SDK and its payload.
   Proof: unit test with a fixture transcript; grep for the SDK call sites.

**Before public launch**

4. **Verified deep links** (F-03): App Links + Universal Links so the OS cannot hand `griot://` to
   another app; keep the custom scheme only as a dev fallback.
5. **App lock** (F-12): optional biometric gate on open, using the keystore; must not lock the user
   out of their own export.
6. **EXIF stripping with a GPS-tagged fixture** (F-07): a test that imports a photo with coordinates
   and asserts they are absent from both the stored file and any derived thumbnail.
7. **Export safety** (F-08): plaintext warning with a size estimate, optional encrypted zip, and PDF
   metadata scrubbed of author/device strings.
8. **Dependency integrity** (F-02/F-13): lockfile review, `npm ci --ignore-scripts` in CI, Dependabot
   with a human on the merge, and a pinned Node image digest.
9. **Threat-model refresh** with abuse cases: shared phone, handoff to a partner, a malicious backup
   file dropped into the restore flow.

**Cheap wins worth collecting along the way**

10. `FLAG_SECURE` on the archive and review screens so screenshots and the app-switcher thumbnail
    do not leak entries.
11. Cap `listForEntries` batch size, or chunk it, before any screen asks for a year at once.
12. Turn on `PRAGMA trusted_schema=OFF` and `secure_delete=ON` where the driver allows it.

## Standing rule

No user-facing string may claim a security property the code does not have. The driver's
`encrypted` flag is the reference for what is true; the privacy-claim scan exists to catch the gap
when someone writes copy faster than the code.
