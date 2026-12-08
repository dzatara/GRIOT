# GRIOT — progress log

## 2026-12-07

- Read both specification documents in full.
- Audited the machine against the spec's own gates; wrote `design/decisions/environment.md`.
- Wrote the design pack: `design/tokens.json`, five screen specs, EN/FR copy (107 keys, parity
  checked), contracts and fixtures, eight mockup screens rendered and reviewed.
- Owner review: mockups accepted; asked for a masonry entries view (added, with media elements);
  model list restricted to Nous-provider models.
- Replaced the hand-rolled API harness with a `hermes` CLI harness after finding the Nous key is
  not directly callable.
- Stage 1 of the bake-off running: 8 Nous models, one task (check-in sheet), four automated gates.

### Errors hit and fixed

| Error | Attempt | Resolution |
|---|---|---|
| `file://` pages render blank in the screenshot browser | 1 | Serve the mockups over `http://127.0.0.1:8791` instead |
| Screenshots all identical at 1920x760 | 1 | Emulation override needed `Page.captureScreenshot` with an explicit clip |
| Onboarding cards collapsed to a one-word column | 1 | Class collision: `.cb` checkbox width applied to card body text |
| Harness `NameError: useTheme` | 1 | Braces inside an f-string need doubling |
| Harness gallery imports wrong relative depth | 2 | Gallery sits at `app/`, so `../src/...` |
| `finish=length`, no code block | 1 | Raise `max_tokens` to 16000 |
| Stale background harness rewriting `runs/` | 1 | `pkill`, single authoritative run, CSV rebuilt from `meta.json` |
