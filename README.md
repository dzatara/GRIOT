# GRIOT

Two minutes, twice a day. Journal progressively by speaking your morning plan and then narrating your activities in the evening; GRIOT turns your plan into actionable steps and records the events after, helping you develop a journalling habit progressively.
Search your entries and use it as an idea dump, develop your own persona and have it all available on your device.

## Documents

- `GRIOT Product Development Document.md` — what the product is and why
- `GRIOT MVP AI Assistant Development Guide.md` — the build order and the acceptance gates
- `design/` — tokens, screen specs, copy (EN/FR), mockups, decision records
- `docs/` — environment notes and device setup

Design decisions live in `design/decisions/` and are binding on later tasks:

| File | Decision |
|---|---|
| `environment.md` | D1 native toolchain deferred · D2 Node pin |
| `ai-provider.md` | organiser model, cost model and budget caps |
| `T00-bakeoff.md` | UI model verdict |
| `media-in-mvp.md` | D4 photos ship in the MVP, with the schema consequences |

## Commands

```bash
npm install
npm run tokens      # regenerate src/ui/tokens.generated.ts from design/tokens.json
npm run typecheck
npm run lint        # includes the layer-boundary rules
npm test
npm run verify      # all three
npm start           # Expo dev server (scan with Expo Go)
```

## Architecture rules

Layer boundaries are enforced by ESLint, not by convention:

- `src/contracts` — pure types and fixtures. Depends on nothing.
- `src/ui` — renders view-models. May not import storage, AI, platform or feature modules.
- `src/platform` — device APIs.
- `src/data` — SQLite and repositories.
- `src/ai` — organiser and local parser. Takes a repository interface, never opens the database.

## Status

Scaffold and tooling only. Screens are specified in `design/screens/` and one is drafted;
navigation, storage and the AI engine are not built yet.
