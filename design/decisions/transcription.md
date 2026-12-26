# D9 — Speech-to-text: the phone's own recogniser, plus the user's own API

**Status:** decided (owner, 9 Dec 2026), and corrected the same day after checking the vendor docs.

## The correction

The first version of this file argued that Android could not transcribe a recorded file, and that we
therefore had to bundle a 60 MB model. **That was wrong**, and it was the expensive kind of wrong: it
would have added tens of megabytes to every install to duplicate something the phone already does.

The Android platform does read files: **ML Kit GenAI Speech Recognition** takes
`AudioSource.fromFile()`, decodes MPEG/WAV/FLAC/**M4A**/OGG on the device, and runs on-device. That
is the same class of thing as iOS's recogniser, and it kills the original recommendation.

## The decision

1. **The phone's own recogniser is the free, on-device default**, on both platforms. No API key, no
   model in our binary, no network.
2. **A user can point the app at their own endpoint** (OpenAI-compatible) if they want a different
   engine — their key, their choice, their bill.
3. A **Gemini API key is optional**, for devices where the native recogniser is unavailable or when
   someone prefers a Gemini-produced transcript.
3. Order: **the user's endpoint if configured → the phone's recogniser → Gemini (if a key exists)**.
   Choosing "on-device only" removes every network engine from the chain, because that choice is a
   privacy instruction, not a preference.

## The three routes, verified against vendor docs (9 Dec 2026)

| Route | Cost | Reads a recorded file? | Notes |
|---|---|---|---|
| **iOS `SFSpeechRecognizer`** | Free, on-device | Yes — `SFSpeechURLRecognitionRequest` | `requiresOnDeviceRecognition` keeps it fully offline. The same stack Siri uses. |
| **Android ML Kit GenAI Speech Recognition** | Free, on-device | Yes — `AudioSource.fromFile()` | Basic mode: API 31+. en-US and **fr-FR** supported. Model **downloads on first use**, so no APK cost. Beta, no SLA, needs Kotlin 2.0. |
| **Gemini 3.5 Transcribe** | Free tier, no card | Yes — inline base64 under 20 MB | `POST /v1beta/interactions`, `x-goog-api-key`, `Api-Revision: 2026-05-20`; text at `steps[0].content[0].text` or `output_text`. |

## How Gboard and Assistant do it — the answer to "why do they need no key?"

They do not ship a model either. Gboard streams microphone audio to **Speech Services by Google**,
the platform `RecognitionService`, and prints what comes back.

- On Pixel 6 and later, "faster voice typing" runs that recogniser **on-device** and says so.
- On other phones with an offline language pack downloaded (50–100 MB, stored by *Google's* app, not
  the keyboard) it also runs locally.
- Otherwise it is a cloud round trip, which is why classic Gboard voice typing wants a connection.

Assistant uses the same service. So both are borrowing the phone's recogniser rather than paying for
one — exactly what we now do, except we call the documented file-based API instead of streaming
microphone audio.

**Consequence for our product:** the five-minute check-in is recorded, then handed to the platform
recogniser as a file. We do not need to stream to the platform while recording (which would fight our
own audio capture for the microphone), and we do not need the network for the default path.

## What is implemented now

| Piece | State |
|---|---|
| `src/ai/transcribe.ts` | language routing, bounded retries for transient codes, silence as its own outcome, no failure path touches audio |
| `src/ai/router.ts` | two-engine policy plus `transcribeWithChain`, every attempt reported |
| `src/ai/registry.ts` | the provider catalogue: which engines this install can run, and why the others cannot |
| `src/ai/engines/platformSpeech.ts` | the native seam — Siri on iOS, ML Kit on Android; reports absence honestly |
| `src/ai/engines/geminiSpeech.ts` | optional free-tier cloud engine |
| `src/ai/engines/remoteSpeech.ts` | the user's own OpenAI-compatible endpoint |
| `src/ai/endpoint.ts` | config validation: HTTPS only (loopback excepted), no credentials in URLs, key never logged |
| Settings | four options with a reason on each unavailable one; verified on the Pixel 7 |

## What is left

- **Two native bridges**: ML Kit GenAI (Kotlin 2.0, API 31+, model downloaded at runtime) and
  `SFSpeechRecognizer`. Both need a development build rather than Expo Go. Neither needs a key.
- **No bundled model is planned any more.** It would duplicate the platform for the sake of a
  guarantee the platform already gives.
- The settings form for the URL and key (T23), with the key in secure storage.

## Consequences to keep honest

- ML Kit is **beta** with no SLA, and its model needs one online moment before going offline. The
  app must say "preparing the on-device model" once rather than failing at 07:00.
- API 31+ excludes Android 11 and below; those devices would have to use Gemini or an endpoint.
- Two engines mean two failure vocabularies; the router keeps them in one `attempted` list so "why
  did it not transcribe?" has an answer.
- A configured-but-wrong endpoint falls back silently. Right for the recording, wrong for the wallet:
  settings must show the last failure (F-21).

## What Android actually required (18 Dec 2026, from the device)

Three failures in a row had the same symptom and three different causes. The last two are worth recording
because neither is in the vendor's documentation:

1. **R8 removed ML Kit's reflection surface.** Release builds minify. `MlKitInitProvider` instantiates
   `CommonComponentRegistrar` by name at app start; R8 kept the class and dropped its no-arg constructor, so
   initialisation failed and every call answered "ML Kit speech recognition is unavailable". Keep rules for
   `com.google.mlkit.**` and the registrar's constructor fixed it. Any release build of this app needs them.

2. **`AudioSource.fromFile` reads the file *extension*, not the bytes.** Its bytecode takes
   `File.getName()`, splits at the last `.`, lowercases, and returns `ENCODING_PCM_16BIT` only when the result
   is exactly `raw` or `pcm`; everything else gets one generic "compressed" constant. Our `.m4a` recordings
   were therefore never decoded, and — this is the part that cost an extra build — neither was a `.wav` we
   produced ourselves, because `wav` is not `pcm`.

The route that works is therefore: decode with `MediaExtractor` + `MediaCodec`, downmix to mono by averaging,
resample to 16 kHz when needed, and write **headerless samples to a file named `.pcm`**. That is what the
recogniser expects, and it is now what it is always given, whatever container the recorder wrote.
