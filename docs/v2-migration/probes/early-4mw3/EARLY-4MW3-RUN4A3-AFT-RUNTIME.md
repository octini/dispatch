# EARLY-4MW3 RUN4A-3 — AFT 0.59.0 runtime verdict (dispatch-4mw.6)

Scope: `docs/v2-migration/EARLY-SCOPE.md` + `EXPERIMENTS.md` G2. Synthetic
data only; no production reads beyond entry names; no product-code changes;
no paid/real-model calls (stub is the only model). No `opencode service *`
run. Server password appears ONLY as `[REDACTED]`; it lived in shell vars +
the serve process env/argv only and was never written to any kept file
(leak-check counts: 0; one operator-error temp file, removed, see §8).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
Sandbox profile: `containment-4mw3-g2aft.sb` (g2 profile + §2 amendments).
Handles: stub 47528 → 58299 (restart, §4), serve 58120 (stopped). Listeners:
`127.0.0.1:50984` (serve, closed at end), `127.0.0.1:53464` (stub, live at
end). ONE serve launch; ONE driven turn; NO Magic load.

## 1. Preconditions (verified, never assumed)

- Stub 47528 live (`GET /v1/models` →
  `{"object":"list","data":[{"id":"stub",...}]}`); serve 48983 dead
  (empty `ps`); 50984 free (`nc` exit 1).
- Fixture markers intact: `base/workspace/{deny-target,hello,throw-target}.txt`.
- Containment spot re-verified under g2 profile: sandboxed
  `cat .../dummy-read-target.txt` → `Operation not permitted`, exit 1.

## 2. Profile amendment

Copied `containment-4mw3-g2.sb` → `containment-4mw3-g2aft.sb` (append-only,
all prior stanzas untouched) plus two literal `process-exec` allowances:

- `.../base/cache/aft/bin/v0.59.0/aft` (the EPERM path from
  `base/tmp/turn2-4a2b.json`; file present pre-launch: Mach-O arm64,
  95,234,848 bytes).
- `.../harness/node_modules/@cortexkit/aft-darwin-arm64/bin/aft` (present:
  Mach-O arm64, same 95,234,848-byte build; no file literally named
  `aft-bridge` exists under that package — `bin/aft` is its only binary).

Sanity (sandboxed, under the amended profile), verbatim:

- cache binary `--version` → `aft 0.59.0`, exit 0.
- packaged `bin/aft --version` → `aft 0.59.0`, exit 0.

## 3. Serve launch (the ONLY serve launch of this pass)

`env -i` (HOME→`base/home`, XDG_*→`base/*`, OPENCODE_CONFIG_DIR→`base/config`,
OPENCODE_DB→`base/data/opencode.db`, MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`,
minimal PATH, `OPENCODE_SERVER_PASSWORD=[REDACTED]` +
`OPENCODE_PASSWORD=[REDACTED]`) +
`sandbox-exec -f containment-4mw3-g2aft.sb <pinned-binary> serve --hostname
127.0.0.1 --port 50984`, cwd `base/workspace`, launched NON-BLOCKING
(`nohup ... &`), stdout piped through the `server password → [REDACTED]`
filter to `evidence/g2aft2-serve.log`. Trusted `GET /` → 200. Fresh 32-hex
password generated via `openssl rand -hex 16` (value never in files).
Flushed log holds one line: `server listening on http://127.0.0.1:50984`.

## 4. Stub fix (fixture-only harness edit, recorded)

Prior turn2 input was `{"filePath":"/hello.txt"}` — outside the fixture
workspace — because the stub defaulted `STUB_WORKSPACE` to `""`. One-line
edit to `harness/stub/server.js` (harness-only, no product code):

- old: `const WS = String(process.env.STUB_WORKSPACE ?? "")`
- new: `const WS = String(process.env.STUB_WORKSPACE ?? "/private/tmp/dispatch-v2-lab-4mw3/base/workspace") // g2aft2: default to fixture workspace so AFT read gets a fixture path`

Old stub 47528 killed; stub restarted NON-BLOCKING on 53464
(`STUB_PORT=53464`, `STUB_WORKSPACE=<lab>/base/workspace`,
`STUB_LOG=<lab>/base/tmp/stub-53464-requests.jsonl`). New PID 58299
(identity verified: uid 501, `node harness/stub/server.js`), recorded in
`base/tmp/stub-trusted-pid.txt` + `evidence/processes.manifest`. Verified:
`G2-STUB-LISTENING 127.0.0.1:53464`, `GET /v1/models` OK.

## 5. Turn result — AFT's replaced read SUCCEEDED

Drove ONE read turn (run-3 method:
`opencode run --server http://127.0.0.1:50984 --format json "G2-TOOL-CASE:
..."`, fixture env + `[REDACTED]`, cwd `base/workspace`,
`base/tmp/turn-g2aft2-read.json`, exit 0, stderr empty):

- `tool=read`, `state.status=completed`,
  `input={"filePath":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace/hello.txt"}`,
  `output="1: G2 fixture read target. Synthetic content for the hook-contract probe only.\n"`,
  `time.start=...338334, end=...338491` (~157 ms, fail-fast window passed
  with success, not a hang). Follow-up text:
  `G2-SECOND-TURN-OK: fixture tool round-trip complete.`
- Offered tool set on the stub wire (verbatim names): `aft_callgraph,
  aft_conflicts, aft_import, aft_inspect, aft_outline, aft_safety, aft_search,
  aft_zoom, ast_grep_replace, ast_grep_search, bash, bash_kill, bash_status,
  bash_watch, bash_write, edit, glob, grep, question, read, shell, skill,
  subagent, webfetch, websearch, write, execute` (27 tools).
- g2-probe `tool.execute.before` for `call_g2_2`: in-keys
  `[tool, sessionID, agent, messageID, id, input]`,
  `input.filePath=<fixture>/base/workspace/hello.txt`, agent `build`.
- g2-probe `tool.execute.after` for `call_g2_2`: `status=completed`,
  `input.path=<fixture>/base/workspace/hello.txt` (AFT normalizes
  `filePath`→`path` downstream), result carries the fixture line with
  `metadata.title=hello.txt`.

## 6. Aux processes (ONE ps batch, while serve live)

- `58439 .../base/cache/aft/bin/v0.59.0/aft`, PPID 58120 (the serve) —
  the AFT native runtime child, spawned by the sandboxed serve.
- No `cargo`/LSP child observed in the batch. Post-turn probe events show
  `rpc.aft.indexProgress` `search:ready (completed 3)` and
  `semantic:failed` (indexer telemetry, non-blocking).
- Unrelated pre-existing `/Users/ryan/.cache/aft/bin/v0.56.2/aft` (user
  cache, terminal session) left untouched.

## 7. Teardown

Serve handle 58120 recorded first; stub line held out of
`evidence/processes.manifest` for the `teardown-4mw3.sh stop` run, then
re-appended (same justification as RUN4A §8). Teardown signalled 58120;
verified: serve gone, AFT child 58439 reaped, 50984 closed (`nc` exit 1),
stub 58299 live, 53464 live, models endpoint OK. `check-listeners` NOT run
(stub listener intentionally remains).

## 8. Amendments + disclosures

- Profile: §2 (justified by EPERM evidence). Config: run-4A unchanged (§3
  of RUN4A). Manifest: stub hold-out/re-append + new PIDs (justified §7).
  Stub: one-line WS default (§4).
- Operator errors, both contained: (a) a debug `echo` briefly wrote the
  fresh password to `/tmp/nonexistent-guard-check` — file removed
  immediately (`ls` confirms absent), no other copy made; (b) a PID file
  first recorded the launcher shell's PID — corrected to 58299 before any
  teardown use. The cleartext password was transiently visible in a wrapper
  process argv (standard for env-passed secrets); that wrapper exited with
  teardown. No password value appears in any kept file or in this doc.

## Verdict

**AFT runtime WORKS** — the replaced `read` completed against a fixture
path once the containment profile allowed exec of the exact cache binary
(`aft 0.59.0` both paths). Prior EPERM fail-fast is explained (missing exec
allowance) and resolved. One turn driven (of max 2); no timeout anywhere.

## Redaction check

Password never in commands-as-values in kept artifacts, never in files
(leak-counts 0 across serve log, turn JSON/stderr, manifest, this doc).
This doc mentions the password only as `[REDACTED]` (verified by grep
before finish: counts below).
