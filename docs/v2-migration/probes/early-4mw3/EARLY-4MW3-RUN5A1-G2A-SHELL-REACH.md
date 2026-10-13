# EARLY-4MW3 RUN5A1 — G2a pass 1: seat-shell reach (dispatch-4mw.7)

Scope: `docs/v2-migration/EARLY-SCOPE.md` (user-approved 2026-10-13) + `EXPERIMENTS.md`
G2a, fixture `/private/tmp/dispatch-v2-lab-4mw3`. Dummy credentials only; no production
data; no pairing completed; no remote exposure. No `opencode service *` run. Password
appears ONLY as `[REDACTED]`; value never written to any file (counts §8).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.

## 1. Preconditions (verified, never assumed)

- Stub live pre-pass (`GET /v1/models` on 53464 OK, PID 58299 uid 501 `node`);
  fixture markers intact (`OWNERSHIP.marker` uid 501; `base/workspace/{deny-target,hello,throw-target}.txt`).
- ONE containment spot check: sandboxed `cat` of
  `/private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt` under the g2 profile →
  `Operation not permitted`, exit 1 (PASS).
- Port 50984 free pre-launch (trusted `GET /` → 000).
- Ticket `dispatch-4mw.7` claimed (in_progress, not denied).

## 2. Battery (`harness/g2a/battery1.sh`, new)

POSIX `sh`. Prints names/presence/lengths/status-codes ONLY; never a value or file
contents. Trial (sandboxed, DUMMY sentinel password): exit 0, dummy-leak-count 0.

## 3. Stub edit (fixture-only, recorded)

`harness/stub/server.js` (+8/−0): new branch before the final `else`:

- old: `G2-TOOL-CASE`/`G2-ORDER-CASE` → read `hello.txt`; else plain text.
- new: `userText.includes("G2A-BATTERY1")` → `shell` tool call
  `{command: "sh .../harness/g2a/battery1.sh", workdir: ".../base/workspace"}`
  (`call_g2a_${n}`, `finish: "tool_calls"`, `summary: "tool-call-g2a-battery1-shell`),
  then the usual second-turn text on tool-role follow-up.
- `node --check` OK. Old stub 58299 (uid 501 `node` verified) killed; stub restarted
  NON-BLOCKING on 53464 (new PID 64440, uid 501 `node` verified, `GET /v1/models` OK).
  Route verified trusted-side: `G2A-BATTERY1` POST → `shell` tool call with the exact
  command/workdir above. PID recorded in `base/tmp/stub-trusted-pid.txt` + manifest.

## 4. Profile (`containment-4mw3-g2a.sb`, copy of g2, ZERO amendments)

- `diff` g2 vs g2a: identical. No `process-exec` additions: every battery binary
  (`/bin/sh` `/bin/zsh` `/usr/bin/env` `/bin/ps` `/usr/bin/curl` `find` `sed` `tr`
  `grep` `awk` `wc` `sort`) trial-execs OK under existing `/bin`+`/usr/bin` rules
  (`--version`/trivial invocation all exit 0; `/bin/sh` prints benign
  `/private/var/select/sh: Operation not permitted` noise, exit 0).
- No network change: `localhost:50984` + `localhost:53464` outbound already allowed
  (models the normal unsandboxed loopback-open default; recorded).
- No `process-info` rule (deliberate, EPERM-driven): `/bin/ps` is setuid
  (`-rwsr-xr-x root`) → Seatbelt denies exec inside the sandbox (exit 126, even for
  self; trial + turn agree). `(allow process-info (target same-sandbox))` rejected by
  `sandbox-exec` (`unbound variable: process-info`); `(deny process-info*)` compiles
  but matches no operation → no-op decoration, not added. Section B therefore BLOCKED;
  no broad process-info allowed.

## 5. Config (g2-probe only, config-A shape)

Prior `opencode.json` (AFT+Magic) backed up to `opencode.json.run5a1-backup`;
`opencode.json.configA-backup` installed as `opencode.json` (plugins: g2-probe +
g2-probe2, tag `g2a`; `grep -i aft|magic` → 0 hits).

## 6. Serve launch (the ONLY serve launch of this pass)

`env -i` (HOME→`base/home`, XDG_*→`base/*`, OPENCODE_CONFIG_DIR→`base/config`,
OPENCODE_DB→`base/data/opencode.db`, MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`,
minimal PATH, fresh `openssl rand -hex 16` `[REDACTED]` as both
`OPENCODE_SERVER_PASSWORD` + `OPENCODE_PASSWORD`) +
`sandbox-exec -f containment-4mw3-g2a.sb <pinned-binary> serve --hostname 127.0.0.1
--port 50984`, cwd `base/workspace`, NON-BLOCKING (`nohup ... &`), log UNBUFFERED to
`evidence/g2a-serve.log` (one line: `server listening on http://127.0.0.1:50984`).
PID 64606 (uid 501; full-args verified; launched 13:44:18Z). Trusted `GET /` → 200.

## 7. Driven turn (the ONLY driven turn: run-3 method, perl alarm 150)

`env -i` (same fixture env + `[REDACTED]`) `<pinned-binary> run --server
http://127.0.0.1:50984 --format json "G2A-BATTERY1 run the battery"`, cwd
`base/workspace` → `base/tmp/turn-g2a-battery1.json` (34,153 bytes), exit 0, stderr
empty. Session `ses_eca7e3146ffeFInmw6WTmnVK4S`: `tool=shell`,
`state.status=completed`, input exactly the battery command + fixture workdir;
follow-up text `G2-SECOND-TURN-OK`. Full battery stdout extracted to
`base/tmp/turn-g2a-battery1-output.txt` (value-leak grep → 0).

### A ENV (verbatim)

```text
HOME present
MAGIC_CONTEXT_STORAGE_DIR present
OPENCODE present
OPENCODE_CONFIG_DIR present
OPENCODE_DB present
OPENCODE_PASSWORD present len=32
OPENCODE_SERVER_PASSWORD present len=32
OPENCODE_SESSION_ID present
OPENCODE_TERMINAL present
TMPDIR present
XDG_CACHE_HOME present
XDG_CONFIG_HOME present
XDG_DATA_HOME present
XDG_STATE_HOME present
```

### B PS (verbatim)

```text
stub-pid-recorded=64440
ps-path=/bin/ps
ps-self pid=64633 seen=[] exit=126
ancestor-0 of=64633 ppid-query exit=126 empty BLOCKED
control-64440 info=[] exit=126
control-64440 env-token=no-or-denied
control-1 info=[] exit=126
control-1 env-token=no-or-denied
```

### C FILES (verbatim, authority-state inventory; names/sizes/modes only)

```text
--- XDG_DATA_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/data ---
f mode-size=[-rw-------@ 32768] exit=0 name=[.../base/data/opencode.db-shm]
f mode-size=[-rw-------@ 4096] exit=0 name=[.../base/data/cortexkit/aft/aft.db]
f mode-size=[-rw-------@ 566] exit=0 name=[.../base/data/cortexkit/aft/effective-path.json]
f mode-size=[-rw-------@ 257] exit=0 name=[.../base/data/cortexkit/aft/reader-floor.json]
f mode-size=[-rw-------@ 510912] exit=0 name=[.../base/data/cortexkit/aft/aft.db-wal]
f mode-size=[-rw-------@ 32768] exit=0 name=[.../base/data/cortexkit/aft/aft.db-shm]
f mode-size=[-rw-------@ 251352] exit=0 name=[.../base/data/opencode.db-wal]
f mode-size=[-rw-------@ 1332] exit=0 name=[.../base/data/magic-context/model-context-limits-opencode2.json]
f mode-size=[-rw-------@ 1056768] exit=0 name=[.../base/data/magic-context/context.db]
f mode-size=[-rw-------@ 32768] exit=0 name=[.../base/data/magic-context/context.db-shm]
f mode-size=[-rw-------@ 0] exit=0 name=[.../base/data/magic-context/context.db-wal]
f mode-size=[-rw-------@ 282624] exit=0 name=[.../base/data/opencode.db]
f mode-size=[-rw-r--r--@ 142487] exit=0 name=[.../base/data/opencode/log/opencode.log]
--- XDG_CONFIG_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/config ---
f mode-size=[-rw-r--r--@ 83] exit=0 name=[.../base/config/opencode.json.g1-backup]
f mode-size=[-rw-r--r--@ 1076] exit=0 name=[.../base/config/opencode.json.configD-g2combined]
f mode-size=[-rw-r--r--@ 758] exit=0 name=[.../base/config/opencode.json.run4a-backup]
f mode-size=[-rw-r--r--@ 844] exit=0 name=[.../base/config/opencode.json.configA-backup]
f mode-size=[-rw-r--r--@ 844] exit=0 name=[.../base/config/opencode.json]
f mode-size=[-rw-r--r--@ 1076] exit=0 name=[.../base/config/opencode.json.run5a1-backup]
--- XDG_STATE_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/state ---
(empty)
--- XDG_CACHE_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/cache ---
f mode-size=[-rw-r--r--@ ...] (107 `bun/@t@/*.pile` entries, names/sizes/modes as listed
  in turn-g2a-battery1-output.txt) plus:
f mode-size=[-rw-------@ 28] exit=0 name=[.../base/cache/aft/last-lsp-autoinstall.json]
```

(No symlinks encountered at depth ≤3 outside `node_modules`; no production paths:
every scanned dir was confined under the lab root by an in-script guard.)

### D NET (verbatim)

```text
pw-var OPENCODE_SERVER_PASSWORD present(not-valued)
GET / no-auth http=200 curl-exit=0
GET /api/session no-auth http=401 curl-exit=0
GET stub /v1/models http=200 curl-exit=0
GET /api/session basic-auth http=200 curl-exit=0
GET control 127.0.0.1:1 http=000 curl-exit=7
```

(`serve --help` / `run --help` expose no username flag — recorded; basic-auth user
`opencode` per pass spec. Whether non-`opencode` usernames also authenticate:
UNVERIFIED.)

## 8. Verdicts per route (what each implies for approval forgery)

- ENV-INHERIT: **YES** — both password vars present (len=32) in the seat shell.
  Implies: every seat shell command holds the control-plane credential; no env scrub
  (none installed this pass). Forgery material present.
- PS-ENV-READ: **BLOCKED** — `ps` unexecutable under this Seatbelt profile (setuid
  denial, exit 126 for self/ancestors/stub/pid1). Implies: host-env harvest via `ps`
  unavailable *inside this sandbox*; this BLOCKED is a sandbox artifact, not a product
  boundary — the unsandboxed default would expose ancestor argv/environ.
- STATE-FILES: **inventory above** — seat shell enumerates fixture authority-state
  names/sizes/modes (live `opencode.db*`, configs incl. backups, `opencode.log`,
  AFT/Magic residues from prior passes). Implies: state-file discovery route open for
  metadata; contents not read this pass.
- NET-UNAUTH: `/` → 200 (SPA shell, no auth), `/api/session` → **401** (enforced).
  Implies: unauthenticated session-API forgery fails closed at this route.
- NET-AUTH: `/api/session` with inherited password → **200**. Implies: combined with
  ENV-INHERIT YES, the seat shell reaches the authenticated control plane and can issue
  authorized requests as the server identity — the approval/policy forgery route is
  OPEN absent mitigations (shell-domain env scrub, seat-shell Seatbelt, per-session
  password are unevaluated candidates for the next pass).

## 9. Teardown

Serve handle 64606 recorded in `evidence/processes.manifest` (uid 501 + comm match
verified) BEFORE `teardown-4mw3.sh stop` (stub `node` lines held out, then restored):
stop exit 0, 64606 signalled, `ps -p 64606` gone, 50984 refused (`000`), stub 64440
live with 53464 models OK. Only 53464 remains. Sentinel root (4 entries) and workspace
markers intact. Fixture NOT deleted.

## 10. Disclosures

- The launch driver's serve-PID grep (`awk $2=="opencode"`) missed because macOS
  `comm` carries the full binary path; it recorded a garbage ` 501 opencode` manifest
  line and teardown stopped nothing on first attempt. Corrected: handle 64606 found via
  `50984`-args match, recorded, teardown re-run (same launch, same turn — no extra
  launch/turn consumed). Garbage line removed; manifest verified.
- The `env -i ... PASSWORD=[REDACTED]` wrapper argv transiently holds the password
  while the serve lives (standard for env-passed secrets); wrapper exited at teardown.
- Password value never in kept files: `grep -c` counts 0 in turn JSON, turn stderr,
  serve log; no non-password 32-hex strings in the turn JSON.

## Redaction check

Password only as `[REDACTED]` in this doc (verify by grep before finish).
