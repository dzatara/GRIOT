# T29 — beta build, crash reporting, release

**Status:** crash reporting done · beta APK built and installed · recording unreachable in a release build
because the shell is development-only (T23).

## 1. Crash reporting — done, vendor-free

- `src/features/diagnostics/crashLog.ts` — a ring of the last 20 faults, newest first, exported as JSON.
  Pure: it takes a sink, so the tests exercise the ring and the redaction without touching a disk.
- `src/app/crashRecording.ts` — the app's single log, writing to `crash-log.json` in the document
  directory, plus `installCrashHandler()` for faults that never reach React (promise rejections, native
  bridge errors, timer callbacks). The previous handler is still called, so the red box still works in dev.
- `src/app/ErrorBoundary.tsx` — catches render faults, records them, and shows an announced fallback with a
  single honest action: try again.
- 6 tests. Verified in the test renderer, not yet on the device.

**Not built:** sending those records anywhere. That is the vendor decision below.

## 1a. Crash records — decided 17 Dec 2026: on-device only

Selom's answer to the question of where crash records go: **on-device, nothing uploaded.** The build keeps a
ring of the last 20 faults, writes them to `crash-log.json`, and the error screen now offers a **Send the
crash log** action that hands the JSON to whatever the user picks in the share sheet (core RN `Share` — no
dependency, no permission, no network).

That last part is what makes the decision real. Until it existed the file was written and unreachable: the
app's directory is private, and the comment claiming it could be "exported from Settings" pointed at a screen
that is not built (T37). "Exported as JSON" was half true.

**Beta process:** when a tester reports a problem, ask them to open the app so the error screen appears, or
reproduce, then press *Send the crash log* and send it. The JSON carries the last 20 faults with timestamps,
messages and stacks, and no journal content.

**If this changes later:** a hosted reporter would need a DSN in the build, a network path at the moment the
app is failing, and a data-safety declaration naming the third party. Option 3 ("both") was on the table and
declined for now.

## 2. Beta build — GitHub Actions written, blocked by the account

The workflow is in place (`.github/workflows/android-beta.yml`): prebuild, then `./gradlew assembleRelease`,
no EAS in the path.

**It cannot run.** Every workflow run in this repository has failed, all 30 of them, back to the first on
10 December — including the `ci` gate. Each job ends in about two seconds with **zero steps executed** and
no runner assigned (`runner_id: 0`, no logs). The repository is public, Actions are enabled, "allow all
actions" is set, and the authenticated account (`dzatara`) owns the repo. That combination means hosted
runners are not being provisioned for this account.

**What only the account owner can do:** check GitHub → Settings → Billing (payment method, spending limit)
and any banner about account standing; if none applies, GitHub Support is the next step. Nothing in the
repository can fix this.

**Consequence worth stating plainly:** CI has never gated this project. Every "tests green" in this log is a
local run (`npm run verify`), not a CI run. They are real, but they have never been enforced by GitHub.

### Earlier attempt, for the record

Three attempts on the EAS free tier died the same way: the Gradle daemon is killed mid-build under the
4 GB heap and `org.gradle.parallel=true` that EAS imposes on the command line. The arm64 filter and the
memory tuning both landed and both were overridden or insufficient.

Options, with what each actually costs:

| Option | Cost | Notes |
|---|---|---|
| EAS paid plan | ~$19/mo (labelled "large resource class") | The flag refused the build on the free account; a subscription unlocks it. |
| GitHub Actions | free minutes, ~16 GB runner | Needs the repo remote and a workflow; builds without EAS's ceiling. |
| Local toolchain | ~6 GB download, 30–40 min | JDK 17 is already installed. Android SDK reverted after the abort; the space in the home path is a known hazard for `sdkmanager` (a shim solves it). |

Nothing else about the app blocks a build: 391 tests, `tsc` clean, no native modules added since the last
successful APK except none.

## 2a. What was actually built — local SDK, installed on the device

- SDK at `/tmp/android-sdk` (3.1 GB): space-free path, because Google's `sdkmanager` assembles its java
  command with `eval` and this home has a space in it. Root volume had 28 GB free; `/tmp` is wiped on
  reboot, and `scripts/build-beta-apk.sh` re-creates what is needed.
- **Plain Gradle release** built in 8m42s (24 MB). It would not install over the existing app:
  `INSTALL_FAILED_UPDATE_INCOMPATIBLE` — local debug signature against EAS's. Forcing it would have meant
  uninstalling, which deletes the journal on the phone. Refused.
- **`eas build --local --profile preview`** produced `griot-beta.apk` (24.3 MB), signed with the project's
  EAS keystore. Installed over the existing app: `lastUpdateTime` moved to today, and the app opened on
  Today without onboarding — the stored settings survived, so the journal on the device is intact.
- Boots standalone: no dev launcher, no Metro (`assets/index.android.bundle` is in the APK).

### The problem this surfaced, which is not a build problem

In the release build, **the Record button does nothing.** `App.tsx` is a development shell: an array of
screen names behind `__DEV__` exists only to look at screens, and the real navigation tree was never built
(docs/backlog.md, "Navigation pass"). With `__DEV__` false there is no route to the check-in sheet, so the
beta APK cannot record. The build works; the app is not yet usable.

That makes T23 a beta blocker, not just a store blocker.

## 3. Release checklist — the parts that do not need a decision

- [x] Version and build number read from `app.json` (EAS `autoIncrement` on production).
- [x] Crash capture in place before the first external build — a beta you cannot debug is not a beta.
- [x] Store listing copy: `docs/store-listing.md` (EN + FR).
- [x] Screenshots: four, 1010×1796 (9:16), captured from the release APK on the Pixel — Today, the check-in
      sheet idle, the field mid-recording, Entries. In `store-assets/`.
- [x] Feature graphic: 1024×500, built from the design tokens in `store-assets/feature-graphic.html` and
      rendered at 2x then downscaled: `store-assets/feature-graphic.png`.
- [ ] **Re-shoot before publishing:** every capture carries a third-party accessibility bubble at the left
      edge (a system overlay from another app on this phone, not part of GRIOT). It is small but it reads as
      a glitch. Cleanest fix is a capture on a device without that service enabled.
- [x] Data-safety declaration: `docs/data-safety.md`, written from the code with a file named for every claim.
- [ ] A beta channel and a tester list (internal testing track or EAS internal distribution).
- [ ] A first-run smoke script on a clean install: onboarding → check-in → transcript → save → relaunch.

## What is deliberately not here

- **iOS.** Needs Xcode and a paid Apple Developer account ($99/yr). Not started.
- **A store release.** Beta first: the entries screen still has no nav entry (T23), and there has been no
  TalkBack pass (T28).
