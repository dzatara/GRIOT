# D9 — Speech-to-text: bundle a model, and let the user point at their own API

**Status:** decided (owner, 9 Dec 2026). The "open" version of this file is superseded and its
recommendation reversed: the owner chose to bundle the model rather than defer it.

## The decision

1. **A small model ships inside the app.** Basic keeps its promise: nothing leaves the phone, and it
   still transcribes.
2. **The user can configure their own AI endpoint** — for transcription and for the organiser —
   with their own URL, key and model ids.
3. **The app prefers the user's endpoint when one is configured, and falls back to the bundled
   model** when it is missing, unreachable, rate-limited or broken.

## Why this order

Someone who pastes in their own endpoint has made a deliberate choice: they expect better quality
or lower cost than we can bundle, and they are paying for it. Honouring that first is the point of
letting them configure it.

The bundled model is the *floor*, not a last resort. It is what makes the privacy promise true when
no endpoint exists, and what keeps the app working on a train. A transcription that fails because a
server is down — when a model is sitting on the device — would be a self-inflicted outage.

## What is implemented now (T13)

| Piece | State |
|---|---|
| `src/ai/transcribe.ts` | language routing, bounded retries for transient codes, silence as its own outcome, no failure path touches audio |
| `src/ai/router.ts` | endpoint-first policy, device-model fallback, every attempt reported |
| `src/ai/engines/remoteSpeech.ts` | OpenAI-compatible `POST /audio/transcriptions`, timeout, 429 and 5xx handling, provider message never echoed |
| `src/ai/engines/onDeviceSpeech.ts` | the seam a native model plugs into; reports `model-unavailable` honestly when the build has none |
| `src/ai/endpoint.ts` | config validation: HTTPS only (loopback excepted), no credentials in URLs, key never logged |

20 tests across the routing and service suites, including: endpoint unreachable → device model
answers; silence is not retried against a second engine; both engines failing still returns the
audio with `retainAudio: true`.

## What is left

- **The native model itself.** A quantised whisper-class model compiled in. This needs a development
  build rather than Expo Go, and a size decision: roughly 40–90 MB depending on quantisation.
- **The settings screen for the endpoint.** Config type and validation exist; the UI to enter a URL
  and key is T23, with the key in secure storage.
- **A round trip against a real provider**, which needs the user's key or the USD-10 tier.

## Consequences to keep honest

- App size grows by the model. That is the price of the privacy claim, and it belongs in the store
  listing rather than being discovered at install.
- Two engines mean two failure vocabularies; the router keeps them in one `attempted` list so "why
  did it not transcribe?" has an answer.
- If the user's endpoint is configured but wrong, the app quietly uses the device model. Quiet is
  right for the recording, but settings must surface the last failure — otherwise they are paying
  for an API we never reached.
