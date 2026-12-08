# Decision D6 — encryption lives in the driver, and is not on yet

T06 ships the schema, the migration runner and a driver adapter. It does **not** ship
encryption, and no surface may claim it does.

## Why it is not on

The guide defers the SQLite module choice to **T04**, whose acceptance is a written report with
numbers from a mid-range iPhone and a low-end Android. T04 is blocked: this machine has no
Android SDK and no iOS simulator runtime (D1), and the pixel-only measurement would not satisfy
its own acceptance criteria anyway.

So the decision is deferred honestly rather than guessed:

- `src/data/migrate.ts` speaks only `exec` + `prepare`. It has no opinion about the file format.
- `src/data/drivers/sqlite.ts` is the only file that opens a database, and it exposes
  `encrypted: boolean`, currently **false**, because expo-sqlite in Expo Go is unencrypted.
- Swapping to a SQLCipher-capable driver is a one-file change; no query and no migration moves.

## What T04 must settle

| Candidate | Cipher | Notes |
|---|---|---|
| `op-sqlite` | SQLCipher build | Needs a dev build (not Expo Go). Actively maintained. |
| `expo-sqlite` | none | What we run today. Fast, official, unencrypted. |
| `react-native-nitro-sqlite` | SQLCipher | Newer, needs verification of maintenance state at decision time. |

The spike must measure, on both devices: cold open time for a 50 MB database, first-write time
with the cipher enabled, and the cost of the key derivation step the user feels at app start.

## Key handling (non-negotiable, whenever it lands)

1. The key is generated on first launch from a CSPRNG and stored in the platform keystore via
   `expo-secure-store` — never in AsyncStorage, never in a file next to the database.
2. No key material in logs, crash reports or the export bundle.
3. **Delete everything** must destroy the key as well as the files, or the ciphertext remains
   readable by anyone who later obtains the key.
4. A restore from backup carries the database but not the key; the app must detect an
   undecryptable file and say so plainly instead of looping on open.

## Until T04 lands

- The app opens an unencrypted database. That is acceptable for development and must not reach
  a beta build with real user words in it.
- Any code path that could be read by a user as a privacy claim is out of scope until the driver
  reports `encrypted: true`. The onboarding copy says "audio stays on your phone"; it does not
  claim the database is encrypted, and it must not start claiming that.
- `handle.encrypted` exists so the app can refuse to enable cloud AI, backup or export when the
  database is unencrypted, once those tasks exist.
