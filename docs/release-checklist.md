# T29 — beta build, crash reporting, release

**Status:** crash reporting done · beta build and release blocked on two decisions below.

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

## 2. Beta build — blocked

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

## 3. Release checklist — the parts that do not need a decision

- [x] Version and build number read from `app.json` (EAS `autoIncrement` on production).
- [x] Crash capture in place before the first external build — a beta you cannot debug is not a beta.
- [ ] Store listing: icon, adaptive icon, screenshots, short and full description, privacy policy URL.
- [ ] Data-safety declaration: on-device journal, audio stored locally, transcription on device unless a
      remote engine is chosen. Must match what the code actually does.
- [ ] A beta channel and a tester list (internal testing track or EAS internal distribution).
- [ ] A first-run smoke script on a clean install: onboarding → check-in → transcript → save → relaunch.

## What is deliberately not here

- **iOS.** Needs Xcode and a paid Apple Developer account ($99/yr). Not started.
- **A store release.** Beta first: the entries screen still has no nav entry (T23), and there has been no
  TalkBack pass (T28).
