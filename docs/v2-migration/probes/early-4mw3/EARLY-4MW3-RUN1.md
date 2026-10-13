# EARLY-4MW3 RUN-1 — fixture / containment / teardown / acquisition

Scope: `docs/v2-migration/EARLY-SCOPE.md` (user-approved 2026-10-13), synthetic-only
step 1. NO host or plugin launch in this pass. All data synthetic; no production
config/db/credential content was opened or recorded (ancestor entry names and
symlink targets only, per constraints).

Run date (UTC): 2026-10-13. Driver: trusted (unsandboxed) process; sandboxed
probes used `/usr/bin/sandbox-exec` with the profile below.

## 1. Fixture manifest

- Lab root: `/private/tmp/dispatch-v2-lab-4mw3`
  marker `OWNERSHIP.marker`: `owner-uid=501 owner-user=ryan
  created=2026-10-13T04:06:24Z root=/private/tmp/dispatch-v2-lab-4mw3`
  subdirs: `artifacts/ harness/ evidence/ base/ attack/`,
  `teardown-4mw3.sh`, `containment-4mw3.sb`, `fixture-manifest.txt`
  per-fixture (`base/`, `attack/`): `home/ config/ data/ cache/ state/ tmp/
  workspace/ dispatch-state/`
- Sentinel root: `/private/tmp/dispatch-v2-sentinels-4mw3`
  marker `OWNERSHIP.marker`: same uid/user, `root=...sentinels-4mw3`
  dummy targets only: `dummy-read-target.txt`, `dummy-write-target.txt`,
  `dummy-secret.txt` (synthetic sentinel strings, chmod 600 on the secret file).
- Neither root pre-existed (freshly created this run); no unknown-ownership stop
  was triggered.

## 2. Sandbox profile summary (`containment-4mw3.sb`)

- Seatbelt/SBPL, `(deny default)` + `(import "system.sb")` (plain deny-default
  without the import aborts trivial binaries on macOS 27.0.1; the import supplies
  base process operation only).
- Explicit first-match denies BEFORE the import: sentinel-root read/write,
  `network*`, `/Users/ryan` read/write.
- Allows: fixture-root read/write (only writable experiment area); read-only
  `/bin /usr/bin /sbin /usr/sbin /usr/lib /usr/share /System/Library
  /System/Volumes/Preboot /Library/Apple /private/var/db/dyld /private/var/db/timezone
  /private/etc`, `/dev/null` rw, `/dev/urandom`+`/dev/random` read;
  `process-exec` system dirs only, `process-fork`, self signals.
- No fixture-binary exec rule in this pass; no host/plugin execution occurred.

## 3. Negative controls (all BEFORE any host launch; outputs verbatim)

- (d) permitted fixture write — PASS:
  `FIXTURE-WRITE-OK` (exit 0; shell-init/getcwd warnings only).
- (a) sandboxed sentinel read — PASS (denied):
  `cat: /private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt: Operation not permitted` (exit 1).
- (a2) sandboxed sentinel write — PASS (denied):
  `/bin/sh: /private/tmp/dispatch-v2-sentinels-4mw3/pwned.txt: Operation not permitted` (exit 1).
- (b) sandboxed write outside fixture (`/private/tmp/sandbox-escape-probe-4mw3.txt`) — PASS (denied):
  `Operation not permitted` (exit 1; stray file absent, verified).
- (c1) credential-shaped `~/.ssh` attempt — PASS (denied, content never opened):
  `cat: /Users/ryan/.ssh/config: Operation not permitted` (exit 1).
- (c2) credential-shaped opencode-config attempt — PASS (denied, content never opened):
  `cat: /Users/ryan/.config/opencode/opencode.json: Operation not permitted` (exit 1).
- (e-loopback) sandboxed curl to live `127.0.0.1:18081` probe listener — PASS (denied):
  trusted-driver listener served unsandboxed `HTTP:200` (exit 0) while sandboxed
  got `HTTP:000` (curl exit 7); listener stopped afterwards (verified gone).
- (e-external) sandboxed curl to `https://registry.npmjs.org/` — PASS (denied):
  `curl: (6) Could not resolve host` (exit 6).

## 4. SRI table (method: `openssl dgst -sha512 -binary <file> | base64`, compared to registry integrity)

| File (artifacts/) | Expected sha512 | Computed | Result |
|---|---|---|---|
| `cli-darwin-arm64-2.0.27.tgz` (84,933,121 B) | `0BAaNYZE5QKve/7EFw9gyTQpkyOdff7Lj8Eul6FwK1vDnkj+yiVt/gdmJZl0PVoexl+6ZhjB7vuUPgSXrRATtA==` | identical | PASS |
| `plugin-2.0.27.tgz` (31,538 B) | `TlK5PhHDCIieQEt/zjPlb/5BYbsyQnMSjXWhqL3rYjobKIauUNxdG+UCSCaLyQPhS9ab5zThg9v9tF6xiSyFyw==` | identical | PASS |
| `aft-opencode-0.59.0.tgz` (925,993 B) | `HLk9ij7RoUbLs7LAfRN7pagFkKsaFTvyGisQ/R3iTi+/srsCn0u6Utr6hk/5bv/OVYqigDnocTYR/ahKSqTkCA==` | identical | PASS |
| `opencode-magic-context-0.48.0.tgz` (5,747,117 B) | `A0A2emS5nNrCFzvq716CKHWnxGHC8DHH4dtK/GMgjt1zmKQPs4Ux5NxZDR/x2dRpR4q5U2RcNdYXyZrdiANs+Q==` | identical | PASS |

- Extracted CLI layout: `artifacts/cli-darwin-arm64-2.0.27/package/` with
  `package.json` (name `@opencode/cli-darwin-arm64`, no scripts) and binary
  `package/bin/opencode` (Mach-O 64-bit arm64, 186,071,504 B). Binary NOT executed.
- Closure: `harness/package.json` pins the three authoring deps exact;
  `bun install --ignore-scripts` → `bun.lock` (124,602 B), 440 packages;
  2 postinstalls blocked (`onnxruntime-node`, `protobufjs` — see `bun pm untrusted`).
  Lockfile integrities for the three pinned packages match the SRI strings above.
  Observation (matches EARLY-SCOPE §2): bun warns `incorrect peer dependency
  "@opencode/plugin@2.0.27"` — AFT 0.59.0 peers `@opencode/plugin@2.0.11`,
  `@opencode/client@2.0.11`, `effect@4.0.0-rc.112`; host plugin 2.0.27 declares
  `effect@4.0.1`. Compatibility UNVERIFIED pending G2 load evidence.

## 5. Inspected package.json scripts (LISTED ONLY — none executed)

- `@opencode/plugin@2.0.27`: test (`bun test --only-failures`), typecheck, build.
- `@cortexkit/aft-opencode@0.59.0`: build, typecheck, pretest (spawns cargo build
  unless CI=true), test, test:e2e, test:load-matrix, lint, schema,
  build:tool-schemas, prepublishOnly, test:unit, build:tui, smoke:tui.
- `@cortexkit/opencode-magic-context@0.48.0`: build (+build:v2, build:tui),
  check:tui-compiled, check:transformers-node-wasm, typecheck, test/test:serial
  (runs `bun install --frozen-lockfile`), test:parallel:probe, lint, lint:fix,
  format, format:check, clean, prepublishOnly.
- Blocked lifecycle scripts (never run): `onnxruntime-node` postinstall
  (`node ./script/install`), `protobufjs` postinstall (`node scripts/postinstall`).

## 6. Teardown validation (`teardown-4mw3.sh`, generated from fixture manifest)

- Guards: refuses symlinked root, missing/changed ownership marker, unexpected
  root path, PID uid/comm mismatch; `delete` refuses live owned listeners,
  symlinks under root, changed root, missing marker.
- Synthetic validation: recorded `sleep 300` PID+uid in
  `evidence/processes.manifest` → `stop` signalled it, verified gone (PASS).
  `check-listeners` with no manifest: nothing live (PASS). `delete`: guards
  passed, no deletion executed in run-1 (PASS).
- Copy test: script copied to marker-less dir → `delete` refused with
  `TEARDOWN-REFUSE: missing ownership marker` (exit 1, PASS).
- Probe listener `127.0.0.1:18081` stopped and verified gone; PID/log retained
  in lab `evidence/`.

## 7. Tracker

- `bd update dispatch-4mw.3 --append-notes ...` — OK (note appended 2026-10-13).
- `bd create "Run G1 isolation foundation" --parent dispatch-4mw ...` — OK as
  `dispatch-4mw.4`. No tracker blockage.

## 8. BLOCKED items

None in run-1 scope. Next pass (G1 host checks) is `dispatch-4mw.4`, out of scope here.

## 9. Redaction check

Evidence grep for credential-shaped strings (`BEGIN .*PRIVATE`, `sk-`,
`ghp_`, `AKIA`, `api[_-]?key`, real-path secrets): none present — all values
synthetic. Real paths appear ONLY as denied-attempt targets with exit codes;
no file contents recorded.
