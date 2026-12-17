# Backlog — parked work

Work that was deliberately stopped, with the condition that brings it back. A parked item is not a
blocker: nothing downstream is waiting on it, and the decision is recorded so it does not get
re-litigated from memory.

## T17 — serverless AI proxy  ·  PARKED 2026-12-09

**Parked by:** Selom, to finish the MVP first.

**What it is:** one endpoint (`POST /organise`) that holds the provider key server-side, enforces the
daily cloud cap (2 calls/device/day), and returns validated JSON. Target: Cloudflare Workers + one
Durable Object per device for the counter (`wrangler dev` runs locally with no account, which is how
the acceptance test gets proven before any spend).

**Why parked:** the free tier is the only feature that needs it. Both other paths already work without
a proxy — the user's own key (`createOwnEndpointOrganiser`, T16) and the rules engine (T15). Building
it now would mean paying for other people's inference before there is anyone to pay for.

**Bring it back when any of these is true:**

1. The MVP is shipped and you decide to fund a no-setup free tier.
2. You want a per-device cap you can actually enforce (client-side caps are advisory).
3. You need to change model or prompt without an app-store release.

**Decisions already made, so the next session does not redo them:**

- **Host:** Cloudflare Workers + Durable Object. Supabase Edge Functions rejected for three reasons:
  free projects pause after a week of inactivity (a journal is used in bursts), local verification
  needs a running Docker daemon (`supabase start`, ~7 GB), and the free quota is monthly (500k) rather
  than daily (100k/day) so it fails in a lump. Supabase *wins* if accounts/entitlements/a SQL dashboard
  arrive — then the proxy should live next to the data.
- **Counter:** must be atomic — Workers KV free tier allows only 1,000 writes/day and is eventually
  consistent, so KV is the wrong store and a Durable Object is the right one.
- **Acceptance:** third call in a day returns the cap message; no content in logs.
- **Two things only the owner can do:** create the Cloudflare account, and put a funded provider key in
  it via `wrangler secret put`.

**Not yet decided:** which model the proxy calls (product doc §"which model provider and model for the
proxy, and the monthly AI budget" is still open), and whether the transcript may transit our
infrastructure at all — the privacy question that decides if this feature should exist.

## Navigation pass — built 2026-12-17, ahead of T23

**Decided by:** Selom, while T20 was closing.

**Built early because it was blocking the beta:** a release APK had no route to the check-in sheet at all.
The Record button was on screen and did nothing, because every screen was reached through the `__DEV__`
switcher. `src/app/Root.tsx` is now the product's navigation and the shell renders it whenever it is not a
dev build.

- **Bottom bar: Today · Entries.** Live, from `useToday` and `useEntries`, which existed and had simply
  never been mounted outside the switcher.
- **Review is not in the bar yet, and Settings has no gear.** Only their fixtures exist; shipping a fixture
  means showing a user someone else's data as if it were theirs. They stay in the dev switcher until each
  has a hook. That is a deliberate omission, not an oversight.
- **Check-in is the FAB.** It opens `LiveCheckIn` over whichever tab is showing; dismissing it returns to
  that tab. `LiveCheckIn` now takes the graph as a prop — calling `useRuntime` inside it pulled the native
  audio driver into the test renderer and made the sheet untestable.
- **Detail** is not pushable yet, for the same reason as Review: no live view-model.
- Verified on the Pixel from a release APK: the bar switches tabs, the Entries screen shows live day cards
  with search, and Record opens the sheet with real copy.

**Still to do when T23 lands:** the Settings gear, Review on the bar, Entry detail pushed from a row, and
deleting the dev switcher entirely.

The row at the top of the app (`TODAY · AUDIO · CHECKIN · REVIEW · ARCHIVE · DETAIL · SETTINGS ·
ONBOARDING`) is the **development screen switcher** in `App.tsx`, not product navigation. `AUDIO` is
the T12 measurement probe. None of it should ship.

When T23 touches Settings:

- **Bottom bar:** Today · Entries · Review. Nothing else.
- **Settings:** a gear in the Today header, not a tab.
- **Check-in:** the FAB — an action, not a place.
- **Detail:** pushed from a card or row, never a destination.
- **Onboarding:** a one-time flow, never in navigation.
- The dev switcher moves behind `__DEV__` and gets a name that says so.

## Backup to Google Drive · Box · Dropbox  ·  NOTED 2026-12-09

**Asked by:** Selom, while T22 was closing.

Today a backup is a file on the device (`exports/griot-YYYY-MM-DD-backup.json`), which survives a
reinstall only if the user also moves it off the phone. Cloud destinations are the next step.

Decisions to make when it is picked up:

- **Transport.** Android's Storage Access Framework (a folder the user picks, then `expo-file-system`
  writes into it) needs no vendor SDK and no OAuth; Google Drive/Dropbox/Box each need an app
  registration, a client id and a review process. SAF first is the cheap, provider-neutral path.
- **What goes up.** The JSON backup is small; audio is not. Ask before uploading audio, and say the
  size. A journal that silently uploads gigabytes on mobile data is a support ticket waiting.
- **Encryption before upload.** If a backup leaves the device it should already be encrypted, or the
  "local-first, nothing leaves unless you ask" promise becomes untrue at the exact moment it matters
  most. Passphrase-based (age/libsodium) beats a key tied to the device.
- **Restore path** must be the same `decodeBackup` + `restoreAll` proven in T22 — a second, cloud-only
  restore path would be a second thing to get wrong.
- **Schedule.** Manual export is honest for v1. Scheduled uploads need background execution, which
  Expo Go does not give us; that waits for the dev build.

The file format already carries `app`, `format`, `exportedAt`, `counts` and a checksum, so a cloud
upload can be verified after transfer without new metadata.
