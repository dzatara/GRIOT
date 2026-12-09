# D9 — Where speech-to-text can run, and what that does to "Basic"

**Status:** open. Blocks the *verification* of T13 and forces a product choice before T16.

## What is built (T13)

`src/ai/transcribe.ts` — language routing (en/fr), bounded retries for transient failures only,
silence reported as `empty` rather than an error, and one hard rule: **no failure path touches the
audio.** Every failure returns `retainAudio: true` and the file name. A test injects a delete
function and asserts it is never called.

## What is not built, and why

The acceptance for T13 is "EN and FR sample set transcribed". That needs an engine, and every
option is blocked for a different reason:

| Route | Works on a recorded file? | Blocker |
|---|---|---|
| Android `SpeechRecognizer` (on-device) | **No** — live microphone only | Its API accepts a mic session, not a file. The file-based parameter is not public API. |
| Cloud STT (Deepgram / OpenAI / Google) | Yes | No credit on any account here. Same USD-10 blocker as the organiser proxy (see `ai-provider.md`). |
| Bundled on-device model (whisper.cpp / ML Kit) | Yes | 40–90 MB per language in the binary, and a native build step. Needs a decision, not a sprint. |

## The consequence nobody wrote down

The **Basic** privacy level promises "Nothing you say leaves your phone". With transcript-on-a-file
unavailable on-device, Basic cannot transcribe at all unless a model ships inside the app.

So Basic has exactly two honest shapes:

1. **Record + organise nothing.** The audio and a typed transcript stay local; the person types or
   the app does nothing until an AI level is chosen. Cheap, honest, and the default can stay
   Assisted.
2. **Ship a small on-device model.** Real transcription at Basic, at the cost of ~60 MB install and
   a slower first run. This is the only route that keeps the promise *and* transcribes.

Anything else quietly moves Basic's audio to a server and makes the privacy copy false — which the
privacy-claim scan (F-11) is there to catch.

## Recommendation

Take option 1 for the MVP and say so in the copy: Basic organises nothing, it just keeps what you
said. Add the on-device model post-MVP if people ask for Basic + transcription. Fund the USD-10
cloud tier for the Assisted level's STT, because that is the level whose copy already says text
leaves the phone.

## What this means for the board

T13 stays **partial**: the service and its guarantees are proven; the transcription itself is
unverifiable until either a provider is funded or a model is bundled. T15 (AIEngine + basic engine)
inherits the same fork and should not be started until this is answered.
