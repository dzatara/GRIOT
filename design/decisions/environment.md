# Environment decisions and deferrals

Recorded at project start (Phase 0), so no later task inherits a silent assumption.

## What was proven on this machine

| Capability | Evidence |
|---|---|
| Node / npm | v26.8.1 / 11.19.0 |
| TypeScript project compiles | `_bakeoff/sandbox` baseline `tsc --noEmit` passes |
| Xcode installed | 26.6 at /Applications/Xcode.app |
| iOS build chain usable | **No** — `xcode-select -p` returns CommandLineTools; `xcrun simctl list runtimes` returns empty |
| Android build chain | **No** — no JDK, no Android SDK, no Android Studio |
| CocoaPods | Not installed |
| Physical devices attached | None over USB; an Android test phone is available to the owner |
| Expo / EAS CLI, Expo login | Not installed, not logged in |
| gh CLI | Not installed |
| Disk | 411 GB free |

## Decision D1 — native toolchain deferred

The owner chose to proceed without installing Xcode's iOS runtime, the Android SDK and
CocoaPods (~15 GB combined). Consequence, stated plainly:

- **No task may claim "renders on an iOS simulator / Android emulator" as its evidence.**
  Tasks T00 gate 4, T05, T11 (gallery on both simulators), T28 (performance budgets) and
  T29 (device install) can only be partially met until the toolchain lands.
- Everything that is pure TypeScript — contracts, token pipeline, i18n, repositories,
  parsers, persona scoring, state machine, AI engine, job queue — is fully testable and
  must be fully tested here with Jest and `tsc`.
- UI code is written and type-checked, but visually verified only on the owner's Android
  phone through Expo Go (see `docs/android-dev-setup.md`), not on an emulator.

**To close D1** (in this order, ~2 hours of downloads):
1. `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`
2. `xcodebuild -downloadPlatform iOS` (≈8 GB)
3. `brew install cocoapods`
4. `brew install --cask temurin@17` then Android command-line tools + `sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0"`
5. Re-run T00 gate 4 and T05 with real simulators.

## Decision D2 — Node version

Expo supports the Node LTS line. The machine resolves Node 26.8.1, which is outside it.
At T01 the project pins Node 22 LTS via `.nvmrc` and an `engines` field, so the repo does
not depend on whatever the shell happens to resolve. Nothing else on the machine changes.

## Decision D3 — no paid model access

OpenRouter returns `402 Insufficient credits` for every paid model on this account;
the Google key is depleted; the `nous` key in profile config is a redacted placeholder.
Only NVIDIA NIM (`NVIDIA_API_KEY`) and OpenRouter's 11 `:free` models respond.
This constrains T00 (see `design/decisions/T00-bakeoff.md`) and is why the AI proxy
provider recommendation in `design/decisions/ai-provider.md` is priced but not yet funded.

## Open owner-only items

- GitHub account/org and repository name (needed at T01).
- Bundle identifier / Android package name (needed at prebuild).
- Monthly AI spend ceiling (recommendation: USD 10 for beta, see ai-provider.md).
- Apple Developer Program membership (USD 99/yr) — only needed at T29.
