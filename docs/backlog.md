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

## Navigation pass — do it with T23  ·  NOTED 2026-12-09

**Decided by:** Selom, while T20 was closing.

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
