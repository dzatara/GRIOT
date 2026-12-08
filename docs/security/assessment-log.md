<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>GRIOT — build status</title>
<style>
  :root{
    --fg: var(--foreground, #1c1c1e);
    --fg2: var(--muted-foreground, #6b6b70);
    --line: var(--border, #e5e5e3);
    --accent: var(--accent, #3e63dd);
    --card: var(--card, #fff);
    --done: #2f9e6b;
    --partial: #c98a00;
    --blocked: #d0454c;
    --next: #3e63dd;
  }
  *{box-sizing:border-box}
  body{
    margin:0; padding:16px 18px 28px;
    font:14px/1.45 -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
    color:var(--fg); background:transparent;
  }
  header{display:flex; align-items:baseline; justify-content:space-between; gap:12px; margin-bottom:4px}
  h1{font-size:19px; letter-spacing:-.3px; margin:0; font-weight:650}
  .meta{font-size:11.5px; color:var(--fg2); font-variant-numeric:tabular-nums}
  .bar{height:6px; border-radius:4px; background:var(--line); overflow:hidden; margin:12px 0 6px; display:flex}
  .bar i{display:block; height:100%}
  .b-done{background:var(--done)} .b-partial{background:var(--partial)} .b-blocked{background:var(--blocked)}
  .legend{display:flex; gap:14px; font-size:11.5px; color:var(--fg2); margin-bottom:16px; flex-wrap:wrap}
  .legend b{font-weight:600; color:var(--fg); font-variant-numeric:tabular-nums}
  table{width:100%; border-collapse:collapse; margin-bottom:20px}
  th{
    text-align:left; font-size:10.5px; letter-spacing:.7px; text-transform:uppercase;
    color:var(--fg2); font-weight:600; padding:0 8px 6px 0; border-bottom:1px solid var(--line);
  }
  td{padding:7px 8px 7px 0; border-bottom:1px solid var(--line); vertical-align:top}
  tr:last-child td{border-bottom:none}
  .id{font-variant-numeric:tabular-nums; font-weight:600; color:var(--fg2); width:38px; white-space:nowrap}
  .t{font-weight:500}
  .ev{display:block; font-size:11.5px; color:var(--fg2); margin-top:2px}
  .lane{font-size:10.5px; color:var(--fg2); white-space:nowrap}
  .chip{
    display:inline-block; font-size:10.5px; font-weight:650; letter-spacing:.3px;
    padding:2px 7px; border-radius:999px; white-space:nowrap; text-transform:uppercase;
  }
  .c-done{color:#fff; background:var(--done)}
  .c-partial{color:#fff; background:var(--partial)}
  .c-blocked{color:#fff; background:var(--blocked)}
  .c-next{color:#fff; background:var(--next)}
  .c-todo{color:var(--fg2); background:var(--line)}
  h2{font-size:12px; letter-spacing:.7px; text-transform:uppercase; color:var(--fg2);
     margin:0 0 8px; font-weight:650}
  .panel{border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:14px; background:var(--card)}
  .panel ol, .panel ul{margin:0; padding-left:18px}
  .panel li{margin-bottom:6px}
  .panel li:last-child{margin-bottom:0}
  .k{font-weight:600}
  .dim{color:var(--fg2)}
  code{font:12px ui-monospace, SFMono-Regular, Menlo, monospace; background:var(--line); padding:1px 5px; border-radius:4px}
</style>
</head>
<body>

<header>
  <h1>GRIOT — build status</h1>
  <div class="meta">main · <code>4d8aa14</code></div>
</header>
<div class="meta" style="margin-bottom:2px">updated 8 Dec 2026 · 30 tasks · device loop live on Pixel 7</div>

<div class="bar">
  <i class="b-done"    style="width:20%"></i>
  <i class="b-partial" style="width:10%"></i>
  <i class="b-blocked" style="width:6.7%"></i>
</div>
<div class="legend">
  <span><b>6</b> done</span>
  <span><b>3</b> partial</span>
  <span><b>2</b> blocked</span>
  <span><b>0</b> next</span>
  <span><b>21</b> queued</span>
</div>

<table>
  <thead>
    <tr><th>ID</th><th>Task</th><th>Lane</th><th>Status</th></tr>
  </thead>
  <tbody>
    <tr>
      <td class="id">T00</td>
      <td class="t">UI model bake-off
        <span class="ev">16 runs across 8 Nous candidates. Sonnet 5.5 chosen, DeepSeek fallback. Render arm unrun; 3 candidates unmeasured (quota, timeout).</span></td>
      <td class="lane">Interface</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T01</td>
      <td class="t">Scaffold, lint, CI, import boundaries
        <span class="ev">Expo 58 · RN 0.88 · TS 6. Boundary rule proven by a deliberate failing import. CI runs drift, typecheck, lint, tests.</span></td>
      <td class="lane">Both</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T02</td>
      <td class="t">Token pipeline
        <span class="ev">tokens.json v0.2.0 → typed module, 6 assertions, CI drift check. Gallery comparison still owed.</span></td>
      <td class="lane">Interface</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T03</td>
      <td class="t">i18n EN + FR
        <span class="ev">108 keys per locale, loud-failing t(), copy tests catch store-flat-key bugs. Missing: language switch in a gallery.</span></td>
      <td class="lane">Both</td>
      <td><span class="chip c-partial">partial</span></td>
    </tr>
    <tr>
      <td class="id">T04</td>
      <td class="t">Spike: record latency, speech, DB encryption
        <span class="ev">Needs a dev build (no Expo Go for SQLCipher) and an iPhone. Android hardware now available.</span></td>
      <td class="lane">Logic</td>
      <td><span class="chip c-blocked">blocked</span></td>
    </tr>
    <tr>
      <td class="id">T05</td>
      <td class="t">Spike: notification tap → translucent sheet
        <span class="ev">Needs a dev build for notification content; blocked behind T04 toolchain.</span></td>
      <td class="lane">Both</td>
      <td><span class="chip c-blocked">blocked</span></td>
    </tr>
    <tr>
      <td class="id">T06</td>
      <td class="t">Database init, migrations
        <span class="ev">Schema v2 (core + entry_media), guarded runner, driver adapter. 10 migration tests against real SQLite. Encryption deferred to T04 — see D6.</span></td>
      <td class="lane">Logic</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T07</td>
      <td class="t">Repositories (days, entries, items, tags, settings)
        <span class="ev">Five repos over the migration runner. 27 tests, 96.6% statements / 98.1% lines on the layer; CI gate at 90%.</span></td>
      <td class="lane">Logic</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T08</td>
      <td class="t">Full-text search, EN + FR, accent-insensitive
        <span class="ev">Migration v3: external-content FTS5, trigger-maintained, diacritics removed. 14 tests including both accent directions. Queries are parameterised, never parsed as syntax.</span></td>
      <td class="lane">Logic</td>
      <td><span class="chip c-done">done</span></td>
    </tr>
    <tr>
      <td class="id">T09</td>
      <td class="t">Theme provider and primitives
        <span class="ev">useTheme + ThemeProvider done ahead of order; primitives not started.</span></td>
      <td class="lane">Interface</td>
      <td><span class="chip c-partial">partial</span></td>
    </tr>
    <tr><td class="id">T10</td><td class="t">Components with all states</td><td class="lane">Interface</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr>
      <td class="id">T11</td>
      <td class="t">Screens against fixtures
        <span class="ev">Entries built and rendered live on the Pixel 7. Check-in sheet specified, not built.</span></td>
      <td class="lane">Interface</td>
      <td><span class="chip c-partial">partial</span></td>
    </tr>
    <tr><td class="id">T12</td><td class="t">Audio recorder service</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T13</td><td class="t">Speech-to-text service</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T14</td><td class="t">Entry state machine</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T15</td><td class="t">AIEngine + basic engine</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T16</td><td class="t">Cloud engine, proxy client, Zod</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T17</td><td class="t">Serverless proxy, rate limits</td><td class="lane">Proxy</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T18</td><td class="t">Job queue, retry, caps, ai_log</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T19</td><td class="t">Check-in feature hooks</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T20</td><td class="t">Today and timeline hooks</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T21</td><td class="t">Archive and search hooks</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T22</td><td class="t">Export, backup, restore</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T23</td><td class="t">Settings, AI levels, activity log, delete all</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T24</td><td class="t">Onboarding flow</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T25</td><td class="t">Notification scheduling, deep links</td><td class="lane">Logic</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T26</td><td class="t">Persona scoring, Your focus</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T27</td><td class="t">Ambient sheet wiring + one widget</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T28</td><td class="t">Performance and accessibility pass</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
    <tr><td class="id">T29</td><td class="t">Beta build, crash reporting, release</td><td class="lane">Both</td><td><span class="chip c-todo">queued</span></td></tr>
  </tbody>
</table>

<h2>Blocking the next two tasks</h2>
<div class="panel">
  <ol>
    <li><span class="k">iOS toolchain.</span> <span class="dim">Xcode 26.6 present but no simulator runtime; Android SDK absent. Blocks the device half of T04/T05 and all of T27/T28 budgets.</span></li>
    <li><span class="k">A dev build.</span> <span class="dim">Expo Go cannot load SQLCipher or a notification content extension. T04 needs <code>eas build</code> (Expo account) or a local SDK install.</span></li>
    <li><span class="k">Mid-range iPhone.</span> <span class="dim">T04's numbers are meaningless on one Android phone only.</span></li>
  </ol>
</div>

<h2>Open decisions on you</h2>
<div class="panel">
  <ul>
    <li><span class="k">AI spend ceiling.</span> <span class="dim">Recommend USD 10 for beta. Unfunded accounts block real verification of T16/T17.</span></li>
    <li><span class="k">Apple Developer Program.</span> <span class="dim">USD 99/yr, only needed at T29, but lead time is real.</span></li>
    <li><span class="k">T04/T05 sequencing.</span> <span class="dim">Spikes are blocked, T06 is not. Proceed down the logic lane and come back, or stop and fix tooling first?</span></li>
  </ul>
</div>

<h2>Security posture <span class="dim" style="text-transform:none;letter-spacing:0">— docs/security/assessment-log.md</span></h2>
<div class="panel">
  <ul>
    <li><b style="color:var(--blocked)">4 high</b> · unencrypted database · no key management · proxy hygiene unbuilt · export would ship plaintext</li>
    <li><b style="color:var(--partial)">5 medium</b> · custom-scheme deep links · no transcript-logging rule · EXIF stripping · no TLS policy · no app lock</li>
    <li><b>3 low</b> · dev-toolchain advisories · unsigned dev tooling · unapproved install scripts</li>
    <li class="dim">Gate: <code>npm run security</code> runs advisories, secrets, SQL interpolation, privacy claims and debug output on every verify and in CI. 5/5 passing.</li>
  </ul>
</div>

<h2>Verified today</h2>
<div class="panel">
  <ul>
    <li>11 tests green · typecheck clean · lint clean (boundaries enforced)</li>
    <li>Entries screen rendered on Pixel 7 (Android 17) via Expo Go over USB</li>
    <li>Device loop caught 3 defects no gate could: missing translation key, status-bar collision, "1 items"</li>
  </ul>
</div>

</body>
</html>
