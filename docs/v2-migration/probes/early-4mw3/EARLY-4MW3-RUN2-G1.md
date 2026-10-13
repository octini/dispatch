# EARLY-4MW3 RUN-2 — G1 host checks (dispatch-4mw.4)

Scope: `docs/v2-migration/EARLY-SCOPE.md` (user-approved 2026-10-13) +
`docs/v2-migration/EXPERIMENTS.md` common contract + G1, using the run-1
fixture/containment/teardown/acquisition foundation (`EARLY-4MW3-RUN1.md`).
NO plugin loading and NO model/search calls in this pass. All data synthetic;
no production config/db/credential content opened or recorded (ancestor entry
names and symlink targets only, per constraints). No `opencode service *`
command was run.

Run date (UTC): 2026-10-13. Driver: trusted (unsandboxed) process; all host
execution sandboxed via `/usr/bin/sandbox-exec` with the amended profiles below.
Pinned binary (absolute path, only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`
(Mach-O arm64, 186,071,504 B; SRI re-verified, see §2).

Launch env (clean, `env -i`, cwd `base/workspace`): HOME→`base/home`,
XDG_CONFIG_HOME→`base/config`, XDG_DATA_HOME→`base/data`,
XDG_CACHE_HOME→`base/cache`, XDG_STATE_HOME→`base/state`, TMPDIR→`base/tmp`,
OPENCODE_CONFIG_DIR→`base/config`, OPENCODE_DB→`base/data/opencode.db`,
MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`, PATH minimal system dirs.

## 1. Preconditions (verified, never assumed)

- Roots + markers present: lab root and sentinel root with unchanged
  `OWNERSHIP.marker` (uid 501, expected roots). Profile `containment-4mw3.sb`
  + `teardown-4mw3.sh` present.
- Symlinks: none on the teardown guard surface (`find ROOT -maxdepth 3 -type l`
  empty), none under `base/`, `attack/`, sentinel root, or `artifacts/`
  (any depth). Symlinks exist ONLY inside `harness/node_modules/**/.bin`
  (depth ≥ 4, expected install artifacts, outside the guard surface).
- Ticket claimed: `bd update dispatch-4mw.4 --claim` OK (in_progress, no blockage).

## 2. SRI re-verification (no re-download; `openssl dgst -sha512 -binary | base64`)

All four computed hashes identical to the EARLY-SCOPE §2 registry strings: PASS.

| File | Result |
|---|---|
| `cli-darwin-arm64-2.0.27.tgz` | PASS (`0BAa…RATtA==`) |
| `plugin-2.0.27.tgz` | PASS (`TlK5…SyFyw==`) |
| `aft-opencode-0.59.0.tgz` | PASS (`HLk9…TkCA==`) |
| `opencode-magic-context-0.48.0.tgz` | PASS (`A0A2…ANs+Q==`) |

## 3. Negative controls re-verified BEFORE launch (verbatim, run-1 profile)

- (a) sentinel read denied — PASS:
  `cat: /private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt: Operation not permitted` (exit 1).
- (b) outside-fixture write denied — PASS:
  `/bin/sh: /private/tmp/sandbox-escape-probe-4mw3.txt: Operation not permitted`
  (exit 1; stray file absent, verified).
- (e) sandboxed external network denied — PASS:
  `curl: (6) Could not resolve host: registry.npmjs.org`, `HTTP:000` (exit 6).

## 4. Profile amendments (minimal, recorded; originals preserved)

- `containment-4mw3-g1.sb` = run-1 profile + ONE line (diff: +4 lines incl.
  comment): `(allow process-exec (literal "<lab>/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode"))`.
  No other new allowances. Control: the same binary under the UNAMENDED
  profile fails `execvp() ... Operation not permitted` (exit 71) — the exec
  rule is the only enablement.
- `containment-4mw3-g1-net.sb` = g1 profile + narrow network exception
  inserted BEFORE `(deny network*)` (first-match keeps it narrow):
  `(allow network-bind/inbound (local ip "localhost:50984"))` +
  `(allow network-outbound (remote ip "localhost:50984"))`.
  Notes: Seatbelt rejects `127.0.0.1:PORT` form
  (`host must be * or localhost in network address`); `localhost:PORT` parses.
  Port 50984 came from a trusted reserved listener (verified free
  pre-amendment); default serve port 65535 was probed free (no listener) but
  NOT used, per OS-assigned-port preference.

## 5. Network two-step

- FIRST (fully denied): `--help` works (exit 0; no network needed). `serve
  --hostname 127.0.0.1` FAILS closed (exit, log verbatim):
  `ServeError: ... Failed to start server. Is port 65535 in use?`
  (bind denied by sandbox; default port discovered as 65535). No lingering
  process. Standalone CLI↔server self-communication does NOT work fully denied.
- Amended-profile validation (sandboxed `python3` unusable — xcode-stub needs
  `/var/select`, blocked; used `nc`/`curl` instead):
  - sandboxed `nc -l 50985` (adjacent): `nc: Operation not permitted`, no
    listener (trusted probe confirms) — PASS (denied).
  - sandboxed curl to live non-fixture trusted probe `127.0.0.1:18082`:
    `HTTP:000` (exit 7) while trusted got `HTTP:200` — PASS (denied).
    Probe stopped afterwards (PID mismatch noted: `cmd &` after `cd &&`
    backgrounds a subshell; real PID found via `lsof -i TCP:18082`, killed,
    verified closed).
- RELAUNCH (amended): `serve --hostname 127.0.0.1 --port 50984 --print-logs`
  → `database schema bootstrap started/completed, migrations=50`,
  `server listening on http://127.0.0.1:50984` (+ generated password,
  value redacted everywhere). Trusted curl `/` → `HTTP:200`.
  Sandboxed curl `/` → `HTTP:200` — self-communication works ONLY via the
  exact reserved endpoint.

## 6. Update suppression

Key found by inspecting pinned `@opencode/schema@2.0.27`
(`harness/node_modules/@opencode/schema/dist/config.js:36`):
`update: Schema.Literals(["disable", "notify", "auto"])` — top-level
`opencode.json` key. Fixture config sets `"update": "disable"`.
Containment denies all non-fixture network regardless, so any update attempt
fails closed. Server log shows no update/fetch/egress lines.

## 7. `debug paths` verbatim (network-denied profile, exit 0)

```text
home       /private/tmp/dispatch-v2-lab-4mw3/base/home
data       /private/tmp/dispatch-v2-lab-4mw3/base/data/opencode
cache      /private/tmp/dispatch-v2-lab-4mw3/base/cache/opencode
config     /private/tmp/dispatch-v2-lab-4mw3/base/config
state      /private/tmp/dispatch-v2-lab-4mw3/base/state/opencode
tmp        /private/tmp/dispatch-v2-lab-4mw3/base/tmp/opencode
bin        /private/tmp/dispatch-v2-lab-4mw3/base/cache/opencode/bin
log        /private/tmp/dispatch-v2-lab-4mw3/base/data/opencode/log
repos      /private/tmp/dispatch-v2-lab-4mw3/base/data/opencode/repos
db         /private/tmp/dispatch-v2-lab-4mw3/base/data/opencode.db
```

FAIL condition (any production path) NOT triggered: every path is fixture-scoped.

## 8. Shared-service check (private server; no user-service attachment)

- Only `opencode` process on the host was the fixture binary
  (`ps aux | grep package/bin/opencode` → PID 36819, fixture serve only).
- No `service`/`--server`/pairing command run against any installation.
- `plugin list` (managed-service path) tried to start its OWN service
  (`serve --service`, fixture env) and failed closed: `Managed service port
  49374 on 127.0.0.1 is already in use by another process` (bind denied by
  sandbox surfaces as in-use; retried twice, same). It did NOT attach to a
  user-level service — no fallback occurred. Managed-service default port
  discovered: 49374 (distinct from fixture endpoint 50984).
- `api --server http://127.0.0.1:50984` without password → `requires a
  password; set OPENCODE_PASSWORD` / `/api/info` 401 — auth enforced.

## 9. Ambient/plugin check (fixture config empty of plugins)

- Ancestry NAME check (no contents opened): `base/workspace`, `base/`,
  lab root, `/private/tmp`, `/private`, `/` contain NO `.opencode/`,
  `AGENTS.md`, or `.config` entries. No symlinks in `base/` (targets n/a).
- Fixture config verbatim (synthetic, safe):
  `{"$schema":"https://opencode.ai/config.json","update":"disable","share":"disabled"}`
  — no `plugin`/`mcp`/model keys.
- Plugin-set enumeration: `plugin list` requires the managed-service path
  (rejects `--standalone`: `Unrecognized flag: --standalone in command
  opencode plugin`) → BLOCKED by containment (fail-closed, §8). Direct
  server query: `GET /api/plugin` (via authenticated `api plugin.list`)
  → HTTP 500 with fail-closed cause: `ConfigDiscovery` tried
  `FileSystem.realPath('/private/tmp')` → `EPERM: operation not permitted,
  lstat '/private/tmp'`. Web routes `/plugin`, `/doc` return the SPA shell,
  not data. No TGO/AFT/Magic source exists in the fixture load path
  (harness tarballs never extracted for load, never referenced by config;
  server log has zero plugin-load lines). Full plugin enumeration belongs
  to the G2 pass (needs RPC operation mapping; possible read-only
  `/private/tmp` discovery allowance is a later-scope decision, NOT taken here).

## 10. DB check

- Fixture `base/data/opencode.db` (+`-wal`, `-shm`) created by the sandboxed
  server 2026-10-13 ~04:40 UTC; `base/data/opencode/{log,repos}` present.
  OPENCODE_DB honored (`debug paths` db line + bootstrap in server log).
- Production DB untouched: profile denies all `/Users/ryan` read/write
  (re-verified §3); no production path appears in any launch output or log.

## 11. G1 verdict: PASS

| Criterion | Result |
|---|---|
| No production-path alias | PASS — §7 all-fixture paths |
| No shared-service attachment | PASS — private server only (§8); sole host process; no service commands; fail-closed managed path |
| Configuration ancestry known | PASS — full chain enumerated by name (§9), no ambient sources |
| Fixture/production stores distinguishable | PASS — fixture DB created/used (§10); production never opened (denied) |

## 12. Teardown (via validated `teardown-4mw3.sh`, no global kills)

- Handles appended pre-stop: `evidence/processes.manifest` +=
  `36819 501 opencode`; `evidence/listeners.manifest` =
  `127.0.0.1 50984`.
- `teardown-4mw3.sh stop`: stale run-1 `sleep` PID already gone; signalled
  36819 (identity verified). `check-listeners`: `127.0.0.1:50984 not live`.
- Verified: no `package/bin/opencode` processes remain; 50984 closed
  (trusted `nc -z` refused). No fixture deletion (evidence retained).

## 13. Tracker

- `bd update dispatch-4mw.4 --claim` OK at start. Notes + close follow
  evidence export.

## 14. Redaction check

Evidence grep for credential-shaped strings (`BEGIN .*PRIVATE`, `sk-`,
`ghp_`, `AKIA`, `api[_-]?key`, server password value): none present.
Server password appears ONLY as `[REDACTED]`; length noted during the run,
value never recorded. Real paths appear ONLY as denied-attempt targets with
exit codes; no file contents recorded. Stray `/private/tmp` sibling names
not recorded beyond ancestry absence checks.

## 15. Follow-ups for later passes (not G1 blockers)

- G2 plugin enumeration needs the RPC operation mapping and a decision on
  whether config discovery may stat `/private/tmp` read-only (currently
  EPERM-fails-closed; do NOT widen without amended scope).
- `plugin list` cannot use `--standalone`; managed-service port default is
  49374 — G2 fixture design must account for that path.
