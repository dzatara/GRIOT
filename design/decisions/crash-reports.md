# Crash reports stay on the device

**Decided:** 2026-12-18, by Selom (owner), in answer to P5.

## The decision

Crash records are collected locally and leave the phone only when the person holding it chooses to share
them. Nothing is sent anywhere automatically: no crash reporter, no DSN, no background upload, not even a
ping. The beta has a handful of testers, and asking them for a file is cheaper than adding a network call and
a third party to a journal that is otherwise local-first.

## What that means in the code

- `src/features/diagnostics/crashLog.ts` writes records to local storage.
- `src/app/crashRecording.ts` installs the handlers; `src/app/ErrorBoundary.tsx` records a render failure.
- `src/app/shareCrash.ts` hands the JSON to the OS share sheet. That is the person acting, not the app.
- **No module under `src/features/diagnostics/` or the crash files may import `fetch`, `XMLHttpRequest`, or a
  reporting SDK.** `__tests__/crash-local-only.test.ts` fails the build if one appears, so this cannot be
  undone quietly by a later change.

## If a hosted service is ever revisited

The choice would be Sentry's free tier or an equivalent, which needs an account, a DSN compiled into the app,
and a privacy decision about records from a journal transiting someone else's servers. That is a decision for
after the beta has testers, not before it has a single one.
