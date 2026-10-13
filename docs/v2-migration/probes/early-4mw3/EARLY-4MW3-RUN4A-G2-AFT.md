# EARLY-4MW3 RUN-4A — G2 AFT 0.59.0 load probe (dispatch-4mw.6)

Scope: `docs/v2-migration/EARLY-SCOPE.md` (user-approved, not re-read) +
`docs/v2-migration/EXPERIMENTS.md` G2. Synthetic data only; no production
reads beyond entry names; no product-code changes; no paid/real-model calls
(stub is the only model). No `opencode service *` command was run. Server
password appears ONLY as `[REDACTED]`; it lived in shell vars + the serve
process env only and was never written to any file (leak-check counts: 0).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
Sandbox profile: `containment-4mw3-g2.sb` (UNMODIFIED — no amendments this
pass). Handles: stub PID 47528 (kept live for next pass), serve PID 47679
(stopped). Listeners: `127.0.0.1:50984` (serve, closed at end),
`127.0.0.1:53464` (stub, live at end). ONE serve launch; NO turn drive
(next pass drives it); NO Magic load.

## 1. Live check (pre-launch)

`ps` batch over manifest PIDs 34062 36819 39411 40051 40574 42266 40924:
all dead (empty). `nc`: 50984 closed, 53464 closed. No identity
verification needed (nothing live; no unconfirmed process touched).

## 2. Stub relaunch (trusted)

`STUB_PORT=53464 node harness/stub/server.js` (cwd lab root, stdout
appended to `base/tmp/stub-53464-stdout.log`). New PID 47528 recorded in
`base/tmp/stub-trusted-pid.txt` + appended to `evidence/processes.manifest`
(`47528 501 node`). Verified: log tail `G2-STUB-LISTENING 127.0.0.1:53464`;
`GET /v1/models` → `{"object":"list","data":[{"id":"stub","object":"model","created":0,"owned_by":"g2-fixture}]}`.

## 3. Config (run-4A)

`base/config/opencode.json` = config-A body verbatim (same `$schema`,
`update`, `share`, `model: g2stub/stub`, same `g2stub` provider), plugins =
[g2-probe entry with identical options (`logDir: base/tmp`, `tag: g2a`),
AFT entry]. Load form: DIR path
`/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/aft-opencode`
(no options). The entry-file fallback (`.../dist/entry/server.js`) was NOT
needed — DIR form loaded first try, so no retry launch was consumed.

## 4. Serve launch (the ONLY serve launch of this pass)

`env -i` (HOME→`base/home`, XDG_CONFIG_HOME→`base/config`,
XDG_DATA_HOME→`base/data`, XDG_CACHE_HOME→`base/cache`,
XDG_STATE_HOME→`base/state`, TMPDIR→`base/tmp`,
OPENCODE_CONFIG_DIR→`base/config`, OPENCODE_DB→`base/data/opencode.db`,
MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`, minimal
PATH, `OPENCODE_SERVER_PASSWORD=[REDACTED]`) +
`sandbox-exec -f containment-4mw3-g2.sb <pinned-binary> serve --hostname
127.0.0.1 --port 50984`, cwd `base/workspace`. Stdout piped through
`sed 's/^server password .*/server password [REDACTED]/'` to
`base/tmp/serve-run4a-50984.log`. Port live after ~2s; trusted `GET /` → 200
(twice). Serve PID 47679 (`501 opencode`, command line matches) appended to
`evidence/processes.manifest`. Note: with the password supplied via env the
server printed NO `server password` line (log holds only the listening
line); the redacting filter still ran as a guard.

## 5. Enumeration (authenticated `api plugin.list`, run-3 method)

`opencode api plugin.list --server http://127.0.0.1:50984` with fixture env
+ `OPENCODE_SERVER_PASSWORD=[REDACTED]`: exit 0, stderr EMPTY (verbatim:
no output). First query (~5s after live) returned `data:[]` (async plugin
load race — recorded, not hidden); re-query returned 90 entries, all
`active`: 88 `builtin` + 2 `local`. AFT entry verbatim:
`{"id": "aft-opencode", "source": {"type": "local", "path": "/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/aft-opencode/server.js"}, "features": {"server": true, "tui": true}, "state": {"status": "active"}}`.
g2-probe entry verbatim:
`{"id": "g2-probe", "source": {"type": "local", "path": "/private/tmp/dispatch-v2-lab-4mw3/harness/g2-probe/index.js"}, "features": {"server": true}, "state": {"status": "active"}}`.
LOAD RESULT: **AFT 0.59.0 ACTIVE via DIR form, co-active with g2-probe,
zero warnings/errors.**

## 6. Tool-catalog delta

Baseline (run-3 config B, `api-plugin-list-g2b.json`): 91 = 88 builtin +
g2-probe (active) + g2-probe2 (active) + g2-probe-fail (`failed`,
`G2-SETUP-BOOM` intentional). Run-4A: 90 = 88 builtin + g2-probe (active)
+ aft-opencode (active). Delta: −g2-probe2, −g2-probe-fail, +aft-opencode;
failures 1 → 0. OpenAPI doc (142 ops, authenticated fetch) contains NO
`tool.*` operations. AFT's built-in read/edit/write/apply_patch
replacements (E24) are NOT visible in the plugin.list surface (entries carry
only id/source/features/state) — visibility needs a turn drive, which is
out of scope for this pass (next pass drives it).

## 7. Peer-mismatch observation

AFT imports the closure's `@opencode/plugin` 2.0.27 while its peer pins
2.0.11. Observed behavior at load: NONE adverse — `aft-opencode` state
`active`, `api` exit 0, stderr empty, no version-conflict error in any
observed output. (Verbose server logs were unavailable — see BLOCKED.)

## 8. Tracker + teardown

`bd update dispatch-4mw.6 --append-notes "<one-line load result>"` OK
(writes allowed). Serve handle 47679 recorded first; stub line 47528 held
out of `evidence/processes.manifest` for the `teardown-4mw3.sh stop` run
(justification: script stops every listed PID; hold-out is the only way to
stop the serve via the script while keeping the stub live), then re-appended.
Teardown output: 7 old PIDs already gone, `signalled pid 47679`. Verified:
serve gone, 50984 closed; stub 47528 live, 53464 live, models endpoint OK.
`check-listeners` NOT run (stub listener intentionally remains).

## Amendments

Profiles: NONE (g2 profile used as-is). Config: run-4A as §3 (justified by
spec step 3). Manifest: stub hold-out/re-append as §8 (justified above).

## BLOCKED

1. Verbose serve stdout lost to pipe block-buffering + SIGTERM discard —
flushed log holds only `server listening on http://127.0.0.1:50984`; load
evidence therefore rests on the authenticated enumeration (§5), which is the
spec's exit-gate artifact. 2. E24 replacement-tool surface needs a turn
drive (next pass; forbidden here). 3. `opencode api "GET /path"` single-arg
form → `Operation not found`; two-arg `GET /path` works (trivial).

## Redaction check

Password never echoed, never in commands-as-values, never in files
(leak-counts 0/0/0 across serve log, api JSON, api stderr). This doc
mentions the password only as `[REDACTED]` (verified by grep before finish).
Prior-pass real password seen transiently in an old serve log is NOT
repeated here.
