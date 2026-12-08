#!/usr/bin/env bash
# Security checks that run on every task and in CI.
# Each check exists because of a specific failure it would catch, stated next to it.
set -uo pipefail

fail=0
say() { printf '%s\n' "$*"; }

say "── 1. Dependency advisories (runtime must be clean at high+) ─────────────"
# A high or critical in a shipped dependency is a release blocker, not a backlog item.
if ! npm audit --audit-level=high --omit=dev >/tmp/audit-prod.txt 2>&1; then
  say "FAIL: production dependency has a high/critical advisory"
  tail -20 /tmp/audit-prod.txt
  fail=1
else
  say "ok: no high/critical advisories in production dependencies"
fi
# Dev tooling is reported for the log but does not block; it never ships.
dev_total=$(npm audit --json --include=dev 2>/dev/null \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const v=j.metadata?.vulnerabilities||{};console.log((v.high||0)+(v.critical||0))}catch{console.log('0')}})")
if [ "${dev_total:-0}" != "0" ]; then
  say "FAIL: ${dev_total} high/critical advisories in dev dependencies"
  fail=1
else
  say "ok: no high/critical advisories in dev dependencies"
fi

say ""
say "── 2. Committed secrets ──────────────────────────────────────────────────"
# Catches a key pasted into a source file or a decision doc. History is scanned by CI too.
if git grep -nIE "(sk-or-v1|nvapi-|AIzaSy|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9_\-]{16,})" \
     -- . ':!package-lock.json' ':!docs/security/*' >/tmp/secrets.txt 2>/dev/null; then
  say "FAIL: secret-shaped string in tracked files"
  cat /tmp/secrets.txt
  fail=1
else
  say "ok: no secret-shaped strings in tracked files"
fi
if git ls-files | grep -qE '(^|/)\.env$'; then
  say "FAIL: a .env file is tracked"
  fail=1
else
  say "ok: no .env tracked"
fi

say ""
say "── 3. SQL string interpolation ───────────────────────────────────────────"
# Query text must come from source only. Bind parameters, never interpolate values.
# Two exceptions are allowed and greppable: a guarded PRAGMA and ? placeholder lists.
hits=$(grep -rnE "(prepare|exec)\(\`[^\`]*\\\$\{" src/ 2>/dev/null | grep -vE "placeholders|assertVersion" || true)
if [ -n "$hits" ]; then
  say "FAIL: SQL built with interpolation"
  say "$hits"
  fail=1
else
  say "ok: SQL is parameterised (only the guarded PRAGMA and ? lists interpolate)"
fi

say ""
say "── 4. Privacy claims in user-facing copy ─────────────────────────────────"
# The app may not promise encryption while the driver reports encrypted:false (D6).
if grep -rniE "encrypt|end-to-end|secure storage" design/copy/*.json src/ 2>/dev/null \
     | grep -viE "design/decisions|src/data/drivers" >/tmp/claims.txt; then
  say "WARN: privacy-claim language found in copy or UI — confirm the driver backs it"
  cat /tmp/claims.txt
else
  say "ok: no encryption claims in user-facing copy"
fi

say ""
say "── 5. Debug output ───────────────────────────────────────────────────────"
# console.log in shipped code is how transcripts end up in logcat.
if grep -rn "console\.\(log\|debug\|info\)" src/ 2>/dev/null | grep -v "// " >/tmp/logs.txt; then
  say "FAIL: console output in src/"
  cat /tmp/logs.txt
  fail=1
else
  say "ok: no console.log/debug/info in src/"
fi

say ""
if [ "$fail" -eq 0 ]; then
  say "SECURITY: pass"
else
  say "SECURITY: FAIL"
fi
exit "$fail"
