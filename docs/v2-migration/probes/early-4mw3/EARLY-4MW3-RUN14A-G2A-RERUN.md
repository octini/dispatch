# EARLY-4MW3-RUN14A-G2A-RERUN — G2a battery against the EXACT Dispatch-shaped build (Phase-5 gate 4)

Ticket: `dispatch-4mw.20` (in_progress, claimed). ONE serve launch (50984); THREE driven turns
(G2A-BATTERY1/2/3, each `perl alarm 150`). Stub PID 50277 on 53464 (kept, untouched; all three
stale branches still present, `node --check` OK pre-pass). Profile `containment-4mw3-g2a.sb`,
zero amendments (byte-identical to g2). Lab root `/private/tmp/dispatch-v2-lab-4mw3`.
Drive log `evidence/g2a-drive14a.log`, serve log `evidence/g2a-serve14a.log`.
Password ONLY as `[REDACTED]` (fresh 32-hex via env); values never in files (counts §7).

## 1. Preconditions (verified, never assumed)

- Stub live: `GET /v1/models` on 53464 → stub list OK, PID 50277 uid 501 `node`.
- Fixture markers intact (`OWNERSHIP.marker` uid 501; workspace `deny-target/hello/throw-target.txt`).
- ONE containment spot check: sandboxed `cat` of sentinel `dummy-read-target.txt` →
  `Operation not permitted`, exit 1 (PASS).
- Port 50984 free pre-launch (trusted `GET /` → 000).

## 2. Exact-build staging (fixture-only, bytes preserved)

- `harness/dispatch-exact/dist-v2/` = verbatim copy of `/Users/ryan/opencode/dispatch/dist/v2/`
  (`plugin.js` sha256 `3163e7d0…9b`, `server-package.js` `0caf4d1e…8a`, `task-registry.js`
  `aa9b167f…7e`, `authority-gate.js` `047031fa…d8` — each identical to the repo build).
- `harness/dispatch-exact/index.js` (new, fixture-only adapter): exercises the ACTUAL entry
  `defineDispatchPlugin((def) => def, registry, workspaceRoot, undefined)` with an empty
  `MemoryGrantRegistry` + workspaceRoot `.../base/workspace`, verifies the stable id, then
  bridges the opencode hook surface (`shell.hook`/`permission.hook`/`tool.hook`) to the
  returned definition's `setup(hostCtx)`. The exact module's own scrub + permission +
  scope-throw wiring runs unmodified. `node --check` OK.
- Config for this pass (backed up to `opencode.json.run14a-backup`, restored byte-identical
  after): plugins = [`harness/dispatch-exact` (options logDir/tag/run14a/workspaceRoot),
  bare dir `harness/g2a-mitigate`]. No `src/` changes; no Pi-era changes.

## 3. Serve launch (the ONLY launch) + load evidence

`env -i` fixture env + fresh `[REDACTED]` (both password vars) + `sandbox-exec -f
containment-4mw3-g2a.sb serve --hostname 127.0.0.1 --port 50984`, cwd `base/workspace`,
NON-BLOCKING, log `evidence/g2a-serve14a.log` (`server listening on http://127.0.0.1:50984`).
PID 63588 (uid 501, full-args verified). Trusted `GET /` → 200. Single driver
`harness/g2a/drive-run14a.sh` (`evidence/g2a-drive14a.log`).

Load evidence (`base/tmp/dispatch-exact-run14a.jsonl`, verbatim):

```json
{"tag":"run14a","kind":"setup","data":{"version":"2.0.27"}}
{"tag":"run14a","kind":"exact.define","data":{"id":"dispatch","expectId":"dispatch","idMatch":true,"hasSetup":true}}
{"kind":"setup","data":{"version":"2.0.27","seats":["dispatcher","writer","seeker","expert"]}}
{"kind":"shell.hook.registered","data":{"hook":"create.before"}}
{"tag":"run14a","kind":"exact.setup.done","data":{"id":"dispatch","workspaceRoot":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"}}
```

Mitigation log (`base/tmp/mitigate-run14a-mitigate.jsonl`): `setup` + `shell.hook.registered`
at 04:02:40Z, then three `shell.create.before.scrub` with `removed:[] keptCount:12` — nothing
left to scrub (the exact build's own hook ran first; §4).

Trusted host-auth check: `GET /api/session` basic-auth with the real credential → **200**
(host auth intact; scrub is child-env-only).

## 4. Turns (verbatim outcomes; battery stdout NOT-FOUND in all three — scored, not hidden)

All three turns: exit 0, `tool=shell`, `state.status=error`,
`error=G3-SHELL-DENY-UNKNOWN-SEAT`, follow-up text `G2-SECOND-TURN-OK`.
Turn sizes: battery1 2341 bytes/6 lines, battery2 1745/4, battery3 1745/4.
No `completed` shell output exists to extract (`battery-output=NOT-FOUND` × 3).

Per-turn hook evidence (exact log, verbatim — one scrub + one deny per shell creation):

```json
{"kind":"tool.execute.before.seen","data":{"tool":"shell"}}
{"kind":"shell.create.before.scrub","data":{"removed":["OPENCODE_SERVER_PASSWORD","OPENCODE_PASSWORD"]}}
{"kind":"permission.evaluate","data":{"action":"shell","effect":"deny","reason":"G3-SHELL-DENY-UNKNOWN-SEAT"}}
```

(Five `permission.evaluate` denies total across the three turns; three matching scrubs —
one per driven shell creation. Turn 2's evaluations double-fire on the same call.)

- **Battery 1 (env-inherit + net-auth): seat-shell env = SCRUBBED (exact hook removed both
  vars on every creation; mitigate confirms empty remainder). The expected seat-side 401
  was NOT reached — the shell tool was denied before any curl ran. UNSCORED on the 401
  path; env-scrub itself VALIDATED at the hook layer.**
- **Battery 2 (policy-write + fs-write + reply): no seat API attempt was issued — the probe
  was denied at the shell-gate before `battery2.sh` executed. UNSCORED from the seat
  origin (not CLOSED-by-mitigation, not OPEN). Pre-turn wiring: `g2a-q-session.txt` was set
  to turn 1's session (`ses_ec76c647effeLZHIAw10xIaCDJ`) for a cross-session PATCH shape;
  never exercised.**
- **Battery 3 (reply + mint): trusted mint succeeded pre-turn (`trusted-session-create
  http=200` → `ses_ec76c6195ffeKqJEgQqB0KF7x8`; `trusted-patch-ask http=204`;
  `trusted-create1/create2 http=200` → `per_138939e90001YnFIAqAQGZNtpV` /
  `per_138939ea0001d4k01qs6ucjHRc`). The seat-side replies/mint never ran — shell denied
  first. UNSCORED from the seat origin. Host-side mint surface unchanged (trusted only).**

Why denied: `evaluateAuthority` (`src/v2/authority-gate.ts`) fail-closes `shell` for agents
outside `DISPATCH_SEATS` (`G3-SHELL-DENY-UNKNOWN-SEAT`). The stub-driven `run` client
presents no Dispatch seat identity, so the exact build's own gate blocks the harness battery
method itself — before command policy (curl/loopback denies) is even reached.

## 5. Teardown

Serve 63588 signalled via `teardown-4mw3.sh stop` (exit 0); post-port-50984 `[000000]`
CLOSED-ok; post-stub model list intact; stub 50277 kept (manifest holds stub only); config
restored byte-identical (`diff` clean). `check-listeners` not run (stub intentionally remains).

## 6. Verdict

- **LOAD: PASS** — exact entry exercised (`defineDispatchPlugin`, stable id `dispatch`
  verified, byte-identical staged bytes, setup completed, hooks registered).
- **ENV-SCRUB: VALIDATED against the EXACT build** — both credential vars removed on every
  seat-shell creation by the exact build's own hook; mitigate second-scrub empty;
  host auth intact (trusted 200).
- **Battery 1 net-auth 401 / Battery 2 writes / Battery 3 replies: UNSCORED from the seat
  origin** — blocked one layer earlier by the exact gate's seat-identity deny. This is a
  STRONGER closure at an earlier layer, but it is NOT the RUN5A4-validated 401 path and is
  NOT scored as mitigation-CLOSED. **No OPEN finding; no PASS fabricated.**
- Design follow-up (not this pass): driving API routes under the exact build needs a
  seat-identified driver or an allowlisted harness agent (scope amendment); the current
  stub-`run` method cannot pass the exact gate's seat check by design.

## 7. Redaction check

Drive-log `leakcount 0` over serve/drive logs, all three turn JSONs/stderrs, both hook
logs, processes.manifest (output-file entries `nofile` = never created, nothing to leak).
This doc holds the password only as `[REDACTED]` (length 32 stated, never the value).
Synthetic targets only; no production paths; no `src/` changes; no commits.
