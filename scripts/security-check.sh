#!/usr/bin/env bash
# Security checks that run on every task and in CI.
# Each check exists because of a specific failure it would catch, stated next to it.
set -uo pipefail

fail=0
say() { printf '%s\n' "$*"; }

say "── 1. Dependency advisories (runtime must be clean at high+) ─────────────"
# A high or critical in a shipped dependency is a release blocker, not a backlog item.
#
# Two chains are excepted by name, and only by name, each for a stated reason:
#   expo -> @expo/fingerprint -> minimatch   build tooling that happens to live in the `expo` package; nothing
#                                            in src/ imports it, and the only offered "fix" is downgrading Expo
#                                            by six majors.
#   react-native-svg -> css-select -> domutils  CSS selector support inside SVG. Our icons use no selectors, and
#                                            css-select 5 pins domutils ^3 while the fix is in 4.x, so a bump
#                                            would break the package that depends on it.
# Both are printed on every run so they cannot be forgotten. Everything else still fails the build.
audit_json="$(npm audit --json --omit=dev 2>/dev/null)"
audit_verdict=$(printf '%s' "$audit_json" | node -e "
let s='';
process.stdin.on('data',d=>s+=d).on('end',()=>{
  try {
    const j = JSON.parse(s);
    const allowed = new Set(['minimatch', '@expo/fingerprint', 'expo', 'css-select', 'domutils']);
    const blocking = [];
    const excused = [];
    for (const [name, v] of Object.entries(j.vulnerabilities || {})) {
      if (v.severity !== 'high' && v.severity !== 'critical') continue;
      (allowed.has(name) ? excused : blocking).push(name + ' (' + v.severity + ')');
    }
    console.log(JSON.stringify({ blocking, excused }));
  } catch {
    console.log(JSON.stringify({ blocking: ['audit-unreadable'], excused: [] }));
  }
})")
high_runtime=$(printf '%s' "$audit_verdict" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).blocking.join(', '))}catch{console.log('audit-unreadable')}})")
if [ -n "$high_runtime" ]; then
  say "FAIL: production dependency has a high/critical advisory: $high_runtime"
  fail=1
else
  say "ok: no high/critical advisories in production dependencies"
  excused_list=$(printf '%s' "$audit_verdict" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).excused.join(', '))}catch{console.log('')}})")
  if [ -n "$excused_list" ]; then
    say "  excused by name (reasons above): $excused_list"
  fi
fi
# Dev tooling never ships, so a new advisory in it must not freeze every commit: on 18 Dec a parse5 advisory
# inside jsdom (jest's DOM environment) appeared overnight and, with the old rule, blocked a green tree whose
# only "fix" was downgrading jest-expo by two majors. Reported with its titles so it is visible and can be
# scheduled, not silently tolerated.
dev_report=$(npm audit --json --include=dev 2>/dev/null \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const out=[];for(const [name,v] of Object.entries(j.vulnerabilities||{})){if(v.severity==='high'||v.severity==='critical'){const why=(v.via||[]).map(x=>typeof x==='string'?x:x.title).slice(0,1).join('');out.push(name+' ('+v.severity+') '+(why||'no title'))}}console.log(out.join('\n'))}catch{console.log('')}})")
dev_total=$(printf '%s' "$dev_report" | grep -c . || true)
if [ "${dev_total:-0}" != "0" ]; then
  say "WARN: ${dev_total} high/critical advisories in dev dependencies (not shipped, not blocking)"
  printf '%s\n' "$dev_report" | sed 's/^/  - /'
  say "  fix: none available that is not a major downgrade; revisit with the next jest-expo upgrade"
else
  say "ok: no high/critical advisories in dev dependencies"
fi

say ""
say "── 2. Committed secrets ──────────────────────────────────────────────────"
# Catches a key pasted into a source file or a decision doc. History is scanned by CI too.
if git grep -nIE "(sk-or-v1|nvapi-|AIzaSy|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|api[_-]?key\s*[:=]\s*['\"][A-Za-z0-9_\-]{16,})" \
     -- . ':!package-lock.json' ':!docs/security/*' ':!scripts/security-check.sh' >/tmp/secrets.txt 2>/dev/null; then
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
hits=$(python3 - <<'PY'
import re, pathlib

# Only templates passed to a database call matter. Matching SQL keywords anywhere in a
# file produces false positives on ordinary prose and on identifiers like ${from}.
CALL = re.compile(r'\.(prepare|exec|run|get|all|getFirstSync|getAllSync|runSync)\s*\(\s*$')
SQL = re.compile(r'\b(SELECT|INSERT|UPDATE|DELETE|WHERE|PRAGMA)\b')

bad = []
for path in pathlib.Path('src').rglob('*.ts'):
    text = path.read_text(encoding='utf-8')
    lines = text.splitlines()
    for match in re.finditer(r'`(?:[^`\\]|\\.)*`', text, re.S):
        literal = match.group(0)
        if '${' not in literal or not SQL.search(literal):
            continue
        before = text[max(0, match.start() - 120):match.start()]
        if not CALL.search(before):
            continue
        line_no = text[:match.start()].count('\n') + 1
        # the marker may sit above the call, so look back far enough to find it
        window = ' '.join(lines[max(0, line_no - 8):line_no + 1])
        if 'sql-interpolation-allow' in window:
            continue
        bad.append(f"{path}:{line_no}: SQL template with interpolation (add a reason if it is safe)")
print('\n'.join(bad))
PY
)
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
