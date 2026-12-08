# Android test device setup

You have an Android phone. You do **not** need the Android SDK, Android Studio or a USB
cable to see GRIOT running on it. Two modes, used at different stages.

## Mode 1 — Expo Go (works today, no SDK)

Use for every UI task: T02, T03, T09, T10, T11, T24, T26.

1. On the phone: install **Expo Go** from the Play Store (free).
2. On the Mac, in the repo: `npx expo start`.
3. Phone and Mac on the same Wi-Fi → scan the QR code from the Expo Go app.
   Different networks or a locked-down router → `npx expo start --tunnel`.
4. Reload happens on save. Shake the phone for the dev menu.

**What Expo Go cannot do** (know this before you rely on it):
- It cannot load custom native modules. That rules out SQLCipher-encrypted SQLite,
  the home/lock-screen widget, notification content extensions, and any speech-recognition
  package that is not already inside the Expo Go binary.
- `expo-sqlite` works in Expo Go but **unencrypted**. So T06 (encrypted database) must be
  validated on a development build, not in Expo Go.
- `expo-notifications` local notifications work, but custom expanded UI does not.

## Mode 2 — development build (needed from T06 onward)

A development build is a real APK containing your native modules and a dev client.

Two ways to produce one, pick by budget:

| Path | Needs | Cost | Time |
|---|---|---|---|
| EAS Build (cloud) | Expo account, `npm i -g eas-cli`, `eas login` | Free tier = limited builds/month, queue waits | ~10–20 min per build |
| Local build | JDK 17 + Android SDK + `npx expo run:android` | Free, ~2 GB install | ~30 min first time |

Installing the APK on the phone needs no SDK either way: EAS gives you a download link
that the phone can open directly (allow "install unknown apps" for the browser), or you
copy the APK over.

## Things to enable on the phone once

- **Battery optimisation exemption** for GRIOT (Settings → Apps → GRIOT → Battery → Unrestricted).
  Without it, scheduled check-in notifications are delayed — this is one of the product
  document's named risks (§9), and it only shows up on real hardware.
- Notifications permission, and exact-alarm permission on Android 13+ if prompted.
- Turn off "Remove permissions if app is unused" so a week of testing does not silently
  revoke the microphone.

## What the phone is genuinely good for

Real evidence that no emulator can give: notification delivery while the app is closed,
microphone and speech recognition with your own accent, battery drain over a day, and
the feel of the record tap. Budget these checks into T05, T13 and T28 — they are the
checks the guide asks for and the emulator cannot answer.

## Detection: verified 8 December, and what it showed

`adb` is not installed as part of any SDK here; platform-tools were fetched standalone (15 MB,
no Android SDK, no Java) into
`~/.hermes/profiles/sa/cache/scratch/platform-tools`. To check the device at any time:

```bash
export PATH="$HOME/.hermes/profiles/sa/cache/scratch/platform-tools:$PATH"
adb devices -l          # attached devices (serial, model, state)
adb mdns services       # Android 11+ wireless-debugging advertisements
```

Result on 8 December: `adb devices` empty, `adb mdns services` empty, and nothing phone-shaped on
USB (`system_profiler SPUSBDataType`). **No Android device is detectable or usable yet** — that is
a state of the setup, not a fault in the app.

This Mac is currently tethered: `en1` at `172.20.10.10`, gateway `172.20.10.1` (the standard
phone-hotspot subnet), gateway answers ping. If the Android phone is the one providing that
hotspot, then it and the Mac are already on the same network and Metro is reachable at
`http://172.20.10.10:8081` without any router — Expo Go can load the app with no adb at all.

### To make it detectable

- **USB:** Settings → About phone → tap Build number ×7 → Developer options → USB debugging on;
  plug in; accept the RSA fingerprint prompt on the phone. `adb devices -l` then shows a serial.
  A dock or hub can break data, so plug direct if the serial does not appear.
- **Wireless (Android 11+):** Developer options → Wireless debugging → Pair device with pairing
  code → `adb pair <ip>:<port>` with the code, then `adb connect <ip>:<port>`.
- **Just to run the app:** neither is required. Install Expo Go, `npm start`, scan the QR.


## Verified on device — 8 December, Pixel 7

| Item | Value |
|---|---|
| Device | Pixel 7 (`2B281FDH200C6T`), authorised |
| Android | 17 (SDK 37 from `ro.build.version.sdk`), ABI arm64-v8a |
| Display | 1080×2400 @ 420 dpi (356 override) |
| Expo Go | 58.0.6, installed via `adb install` (SDK 58 build) |
| Transport | USB, with `adb reverse tcp:8081 tcp:8081` so Metro is reachable as `127.0.0.1:8081` |
| App | Entries screen rendered from fixtures |

Two real defects surfaced that no gate could have caught: a missing translation key (the app
threw a redbox on first load) and the header colliding with the status bar before
`react-native-safe-area-context` was added. Both are fixed and confirmed by screenshot.

### Why edits did not reach the phone — two separate causes

Both were true, and fixing only one leaves you chasing a ghost:

1. **`CI=1` disables reloads.** Metro logs `Metro is running in CI mode, reloads are disabled`.
   The app on the phone keeps running the old bundle until it is force-stopped and relaunched, no
   matter what is on disk. CI mode is right for scripted/headless runs and wrong for iterating.
2. **External volume, unreliable file events.** Even a fresh bundle request returned the previous
   transform of the edited file. `metro.config.js` now sets `watcher.usePolling = true` with a
   600 ms interval.

Iterating on the device: `npx expo start --localhost` (no `CI`). Scripted screenshot runs:
`CI=1 npx expo start --localhost --clear`, then force-stop and relaunch the app.

### Repeating the check

```bash
export PATH="$PWD/node_modules/.bin:$PATH"   # or the platform-tools path above
adb devices -l
adb reverse tcp:8081 tcp:8081
npx expo start --localhost --clear           # CI=1 for non-interactive
adb shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:8081"
adb exec-out screencap -p > /tmp/shot.png
```
