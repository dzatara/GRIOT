# Data safety — what the app actually does

Written from the code, not from intent. Every claim here names the file that makes it true, so a reviewer
can check it and so it cannot quietly drift.

## Summary

- **The developer collects nothing.** No analytics, no advertising SDK, no crash upload, no account.
- **Everything is local by default.** The journal, the audio and the crash log live in the app's document
  directory on the device.
- **Audio leaves the device only if the user configures that themselves** — their own OpenAI-compatible
  endpoint, or their own Gemini key. There is no server of ours in the path.

## Play data-safety form

| Question | Answer | Evidence |
|---|---|---|
| Does your app collect or share any of the required user data types? | **No** | No upload path exists in the build: `src/ai/registry.ts` builds engines from settings only; `src/app/crashRecording.ts` writes to a local file and never POSTs it. |
| Data collected | None | — |
| Data shared | None | — |
| Is data encrypted in transit? | Applies only if the user turns on a remote engine. Those calls require **HTTPS** (loopback excepted) and refuse credentials embedded in the URL — `src/ai/endpoint.ts`. | `endpoint.ts` validation: `insecure-transport`, `credentials-in-url`. |
| Can users request deletion? | Yes, in-app: entries and audio are deleted by the user, and the crash log is clearable. Nothing to request from us — we hold no copy. | `crashLog.clear()`, entry deletion in the data layer. |
| Is the app directed at children? | No. | — |
| Independent security review? | Not performed. | — |

## Permissions and why

| Permission | Why | Where |
|---|---|---|
| `RECORD_AUDIO` | The app's primary input is the user's voice. | `app.json` |
| `MODIFY_AUDIO_SETTINGS` | Recording configuration for the audio session. | `app.json` |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | Playback continues while the app is backgrounded. | `app.json` |

No location, contacts, camera, calendar or SMS permissions are requested.

## What is stored, and where

| Data | Location | Leaves the device? |
|---|---|---|
| Journal text, items, days | SQLite in the app's document directory | No |
| Audio segments | `<documents>/audio/<session>/…` | Only via a user-configured remote engine |
| Session manifests | `<documents>/audio/<session>.json` | No |
| Crash records (last 20) | `<documents>/crash-log.json` | No — export is a manual, user-initiated action |
| AI endpoint URL and key | Secure storage | The key is sent only to the endpoint the user configured |

## Honest limits of this document

- **Transcription quality is not a privacy claim.** On-device ML Kit keeps audio on the device; the Gemini
  and custom-endpoint engines do not. The settings screen says which engine is active.
- **This is not legal advice.** If the beta is distributed in a jurisdiction that treats voice recordings as
  a special category, get that checked before publishing.
