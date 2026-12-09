# speech-recognition (local Expo module)

Platform speech recognition for GRIOT: the phone's own recogniser, reading **recorded files**
on-device, with no API key and no model in our binary.

| | |
|---|---|
| Android | ML Kit **GenAI Speech Recognition** (`com.google.mlkit:genai-speech-recognition:1.0.0-beta1`) — `AudioSource.fromFile()`, Basic mode needs **API 31+**, model downloaded on first use |
| iOS | `SFSpeechRecognizer` + `SFSpeechURLRecognitionRequest`, offline when `requiresOnDeviceRecognition` is set |

## Status — read this before trusting it

- **The JavaScript side is tested.** `__tests__/native-bridge.test.ts` covers availability, the
  one-time model download, permission ordering, BCP-47 language mapping and the on-device refusal.
- **The Kotlin and Swift have never been compiled.** This machine has no Java runtime, no Android
  SDK, no Gradle and no CocoaPods. The first build is the first review of that code.
- Three Kotlin calls are marked `VERIFY:` — ML Kit GenAI is beta and its client factory and response
  type names are documented through samples rather than a stable reference.

## Building

```bash
npx expo prebuild -p android && npx expo run:android        # needs JDK 17, Android SDK, API 31+
npx expo prebuild -p ios && npx expo run:ios                # needs Xcode + CocoaPods
```

Neither is possible in Expo Go: a JS-only client cannot load a native module. In Expo Go the bridge
resolves to `null`, the engine chain has no platform engine, and the app reports
`model-unavailable` rather than pretending to transcribe.

## What it exposes

```ts
capabilities(): Promise<{ available, supportsOnDevice, authorised, reason?, downloadable? }>
requestAuthorization(): Promise<string>
downloadModel?(): Promise<boolean>                  // Android: the one-time model download
transcribeFile(path, language, onDevice): Promise<{ text, confidence? }>
```

`language` is BCP-47 (`en-US`, `fr-FR`); the JS layer converts from our two-letter codes so the
native side never has to know our product's shorthand.

## Why it matters

This module is what makes the "nothing leaves your phone" level true by construction rather than by
copy discipline: the default transcription path has no network call in it. See
`design/decisions/transcription.md`.
