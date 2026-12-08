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
