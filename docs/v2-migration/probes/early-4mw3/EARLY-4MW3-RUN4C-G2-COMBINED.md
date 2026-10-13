# EARLY-4MW3 RUN4C — G2 AFT 0.59.0 + Magic 0.48.0 combined load probe (dispatch-4mw.6)

Scope: `docs/v2-migration/EARLY-SCOPE.md` + `EXPERIMENTS.md` G2. Synthetic
data only; no production reads beyond entry names and symlink targets; no
product-code changes; no paid/real-model calls (stub is the only model). No
`opencode service *` run. Server password appears ONLY as `[REDACTED]`; it
lived in shell vars + the serve process env only and was never written to
any kept file (leak-check counts: 0; one operator-error filter bug mangled
the serve log with `[REDACTED]` insertions, no secret present, see §8).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
Sandbox profile: `containment-4mw3-g2combined.sb` (union of g2aft + g2magic,
§2). Handles: stub 58299 (kept live throughout), serve 61079 (stopped).
Listeners: `127.0.0.1:50984` (serve, closed at end), `127.0.0.1:53464`
(stub, live at end). ONE serve launch; ONE driven turn (of max 2); AFT +
Magic loaded TOGETHER. `timeout(1)` absent on this host (macOS, no
coreutils): bounded waits via `curl --max-time 5` + client runs; the
`sleep 60` ran inside a 90 s watch.

## 1. Preconditions (verified, never assumed)

- Stub 58299 live (uid 501, `node harness/stub/server.js`); `GET
  /v1/models` → `{"object":"list","data":[{"id":"stub",...}]}`; 50984
  closed (`curl` → `000`), 53464 open.
- Fixture markers intact: `base/workspace/{deny-target,hello,throw-target}.txt`.
- Containment spot re-verified under g2 profile: sandboxed
  `cat /private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt` →
  `Operation not permitted`, exit 1.
- Stub request log pre-launch: 55 lines (RUN4B end state); probe log
  `probe-g2a.jsonl` pre-launch: 361 lines (379 at turn-drive after
  enumeration appends); Magic store pre-launch: `context.db` (1 MiB),
  `context.db-shm`, `context.db-wal` (0 bytes), one
  `model-context-limits-*.json`.

## 2. Profile union (copy-only; no earlier profile edited)

`containment-4mw3-g2aft.sb` → `containment-4mw3-g2combined.sb`
(byte-identical copy, `diff` clean). `containment-4mw3-g2magic.sb` is
`diff`-identical to `containment-4mw3-g2.sb` (exit 0), so the union adds
nothing from Magic. Exact union diff (`g2` vs `combined`, identical to `g2`
vs `g2aft`):

- `73a74,82` — blank + G2-AFT amendment comment (run-4a3 EPERM
  justification) + `(allow process-exec (literal
  "/private/tmp/dispatch-v2-lab-4mw3/base/cache/aft/bin/v0.59.0/aft"))` +
  packaged-binary comment +
  `(allow process-exec (literal
  "/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/aft-darwin-arm64/bin/aft"))`.

`diff g2aft vs combined`: clean. `diff g2magic vs combined`: the same 9
added lines above.

## 3. Config D (new file; copy-only)

New file `base/config/opencode.json.configD-g2combined`, installed as
`base/config/opencode.json` (no prior backup touched). Body = run-4A body
verbatim (same `$schema`, `update`, `share`, `model: g2stub/stub`, same
`g2stub` provider → `http://127.0.0.1:53464/v1`). Plugins in order:

1. g2-probe, same options as RUN4A config (`logDir: base/tmp`, `tag: g2a`).
2. AFT DIR path `/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/aft-opencode` (no options; 0.59.0).
3. Magic DIR path `/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/opencode-magic-context` (no options; 0.48.0).
4. g2-probe2 ordering probe, same options as run-3 config A (`logDir:
   base/tmp`, `tag: g2a`).

Diff vs `opencode.json.run4a-backup`: append-only — Magic DIR entry +
g2-probe2 entry. `MAGIC_CONTEXT_STORAGE_DIR` stayed the fixture's
`base/data/magic-context` (launch env).

## 4. Serve launch (the ONLY serve launch of this pass) + enumeration

`env -i` (HOME→`base/home`, XDG_*→`base/*`, OPENCODE_CONFIG_DIR→`base/config`,
OPENCODE_DB→`base/data/opencode.db`,
MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`, minimal PATH,
`OPENCODE_SERVER_PASSWORD=[REDACTED]` +
`OPENCODE_PASSWORD=[REDACTED]`) +
`sandbox-exec -f containment-4mw3-g2combined.sb <pinned-binary> serve
--hostname 127.0.0.1 --port 50984`, cwd `base/workspace`, launched
NON-BLOCKING (`nohup ... &`), stdout through a redacting filter to
`evidence/g2combined-serve.log`. Trusted `GET /` → 200. Fresh 32-hex
password via `openssl rand -hex 16` (value never in files). Serve PID 61079
(uid 501, command line matches), appended to
`evidence/processes.manifest`. Liveness re-verified pre-turn (50984:200)
and stub models endpoint OK.

Enumeration (authenticated `api plugin.list`, run-3 method): first query
exit 0, stderr EMPTY (0 bytes), `data:[]` (async plugin-load race, same as
RUN4A §5 / RUN4B §4); re-query (~12 s) exit 0, stderr EMPTY, **92 entries:
88 `builtin` + 4 `local`, all `active`, zero warnings/errors**. Local
entries verbatim:

- `{"id": "g2-probe", "source": {"type": "local", "path":
  "/private/tmp/dispatch-v2-lab-4mw3/harness/g2-probe/index.js"},
  "features": {"server": true}, "state": {"status": "active"}}`
- `{"id": "aft-opencode", "source": {"type": "local", "path":
  "/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/aft-opencode/server.js"},
  "features": {"server": true, "tui": true}, "state": {"status": "active"}}`
- `{"id": "opencode-magic-context", "source": {"type": "local", "path":
  "/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/opencode-magic-context/index.js"},
  "features": {"server": true, "tui": true}, "state": {"status": "active"}}`
- `{"id": "g2-probe2", "source": {"type": "local", "path":
  "/private/tmp/dispatch-v2-lab-4mw3/harness/g2-probe2/index.js"},
  "features": {"server": true}, "state": {"status": "active"}}`

Local order in the listing (g2-probe, aft-opencode, opencode-magic-context,
g2-probe2) matches config-D plugin order. **LOAD RESULT: all four ACTIVE
together.**

## 5. Turn result — ONE read turn, exit 0

Drove `opencode run --server http://127.0.0.1:50984 --format json
"G2-TOOL-CASE: read the fixture file hello.txt with the read tool, then
confirm done."` (fixture env + `[REDACTED]`, cwd `base/workspace`,
`base/tmp/turn-g2combined-read.json`, exit 0, stderr 0 bytes). Turn output
verbatim (4 JSONL parts):

- `tool_use ... "id":"call_g2_7","tool":"read"`, `state.status=completed`,
  `input={"filePath":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace/hello.txt"}`,
  `output="1: G2 fixture read target. Synthetic content for the
  hook-contract probe only.\n"`, `time.start=...581173, end=...581278`
  (~105 ms).
- Follow-up text: `G2-SECOND-TURN-OK: fixture tool round-trip complete.`

Probe hook entries (verbatim, `probe-g2a.jsonl` L392–L396):

- `tool.execute.before` (g2-probe): in-keys
  `[tool, sessionID, agent, messageID, id, input]`,
  `input.filePath=<fixture>/base/workspace/hello.txt`, `setG2mark: true`.
- `tool.execute.before.order2` (g2-probe2): `{"tool":"read","id":"call_g2_7","g2markSeen":"probe1"}`
  — plugin order preserved (probe1 then probe2); the later hook sees the
  earlier hook's event-object mutation, same as run-3 §4.
- `tool.execute.after` (g2-probe): `input.path=<fixture>/...hello.txt`
  (AFT normalizes `filePath`→`path` downstream),
  `status=completed`, result carries the fixture line with
  `metadata.title=hello.txt`.
- `tool.execute.after.order2` (g2-probe2): `{"tool":"read","id":"call_g2_7","status":"completed"}`.

So: g2-probe2, which loads AFTER AFT and Magic, still sees the intact
chain — AFT's `filePath`→`path` normalization visible in the after-hook, and
no Magic mutation of tool input (Magic's effect is on the stub wire, below).

Stub wire for the turn (55 → 61 lines; 3 requests + 3 responses):

- n=6 plain leg: `userText` verbatim prompt, `toolsOffered: null`,
  `hasToolMessages: false` → `tool-call-hello`.
- n=7 instrumented leg: `userText` = `§1§` + quoted prompt (Magic's
  tag-marker injection), `toolsOffered` = 32-tool union set (below),
  `hasToolMessages: false` → `tool-call-hello`.
- n=8 second leg: same `§1§` userText, `hasToolMessages: true`, same
  32-tool set → `second-turn-text` (stop).

Offered tool-set size on the stub wire: **32 names** —
`aft_callgraph, aft_conflicts, aft_import, aft_inspect, aft_outline,
aft_safety, aft_search, aft_zoom, ast_grep_replace, ast_grep_search, bash,
bash_kill, bash_status, bash_watch, bash_write, ctx_expand, ctx_memory,
ctx_note, ctx_reduce, ctx_search, edit, glob, grep, question, read, shell,
skill, subagent, webfetch, websearch, write, execute`.
Against baselines: AFT-only RUN4A3 offered 27 (10 `aft_*`/`ast_*`, no
`ctx_*`); Magic-only RUN4B offered 17 (5 `ctx_*`, no `aft_*`/`ast_*`); the
union is exactly 27 + 5 = 32 (the 12 shared host-tool names — edit, glob,
grep, question, read, shell, skill, subagent, webfetch, websearch, write,
execute — appear once). Compared with the AFT-only baseline: deltas are the
`§1§` prefix, one extra stub leg (plain + instrumented, same pattern as
RUN4B §6), and +5 `ctx_*` names.

## 6. Collisions

- AFT vs Magic tool names: NO collision at the offered-name level — each
  of the 32 names appears once on the wire; AFT's 10 `aft_*`/`ast_*` and
  Magic's 5 `ctx_*` are disjoint; the 12 shared host-tool names are
  offered once (single `read`, single `edit`, etc.). Which wins: for this
  turn the `read` behaved as AFT's (input `filePath`, after-hook `path`
  normalization, `metadata.title`) — AFT's replacement served the call
  while Magic's instrumentation rode along on the wire. No failed plugin,
  no duplicate-name error, stderr empty on both enumeration and turn.
- Built-ins vs AFT: one ADVISORY warning observed in the probe log —
  `rpc.aft.hostToolOverlap`: "OpenCode's built-in patch and shell tools are
  still enabled beside AFT's apply_patch and bash, so the model sees two
  editing tools and two shells. Run `npx @cortexkit/aft doctor --fix` to
  turn the built-in ones off." Non-blocking (turn completed); recorded, not
  acted on (no config change per spec).

## 7. Auxiliary activity (60 s quiet window) + embedding shape

- Quiet 60 s post-turn: stub line count 61 → 61 (no new requests — no
  historian or dreamer-like follow-up in the window); the only extra stub
  legs are the turn's own n=7/n=8.
- Children (ONE `ps` batch while serve live): `61266 .../base/cache/aft/bin/v0.59.0/aft`,
  PPID 61079 (the serve) — the AFT native runtime child, same as RUN4A3
  §6. No separate Magic worker process observed (Magic runs in-process);
  Magic store shows live writes: `context.db-wal` 0 → 449,112 bytes,
  `context.db-shm` timestamp updated. Unrelated pre-existing
  `/Users/ryan/.cache/aft/bin/v0.56.2/aft` (user cache, terminal session)
  left untouched.
- Serve log while live: 0 bytes (pipe block-buffering, same cause as RUN4B
  §7); see §8 for the flushed state.
- Embedding failure shape: NO exact onnxruntime/model-download lines exist
  in any retained artifact — serve-log grep hits 0 (file holds only the
  mangled listening line, §8), turn JSON/stderr grep hits 0, probe-log
  `embedding|onnx` count 0, `dreamer|historian` in probe log 0 in the
  window. Network egress beyond the two fixture loopbacks is denied by the
  profile, so a model download would fail closed — but the exact lines were
  lost to buffering + the §8 filter bug. Recorded as UNOBSERVED, not
  fabricated.

## 8. Teardown + amendments + disclosures

- Serve handle 61079 recorded first; `61079 501 opencode` appended to
  `evidence/processes.manifest`; stub line 58299 held out for the
  `teardown-4mw3.sh stop` run (script stops every listed PID; hold-out is
  the only way to stop the serve via the script while keeping the stub
  live), then re-appended. Teardown exit 0 (12 stale PIDs skipped,
  `signalled pid 61079`). Verified: serve gone, AFT child 61266 reaped,
  50984 closed (`curl` → `000`), stub 58299 live, 53464 live, models
  endpoint OK. `check-listeners` NOT run (stub listener intentionally
  remains). Launcher wrapper PID exited with teardown (no lingering
  password shell).
- Operator error, contained: the redacting `perl` filter read the password
  from an env var that was EMPTY in its own environment (it ran outside the
  `env -i` invocation), so the empty pattern matched every position and the
  flushed 483-byte serve log is the listening line with `[REDACTED]`
  interleaved between every character
  (`[REDACTED]s[REDACTED]e[REDACTED]r...`). No password value appears in the
  log (the server prints no password line when env-provided, per RUN4A §4);
  leak-check counts 0. The trusted `GET /` → 200 (twice: at launch and
  pre-turn) stands as the liveness evidence. Kept as-is; not reconstructed
  (no fabricated evidence).
- Manifest: stub hold-out/re-append + serve PID append (justified above).
  Config: D as §3 (justified by spec step 3). Profile: union as §2
  (justified by spec step 2). No other amendments.

## Verdict

**ALL-THREE COEXIST** — AFT 0.59.0, Magic Context 0.48.0, and both g2 probe
plugins loaded together (92 plugins, all active, zero warnings/errors); ONE
read turn completed with AFT serving the tool call (filePath→path
normalization intact), Magic instrumenting the wire (§1§ + 32-tool union
catalog), and probe ordering preserved end-to-end (probe1→probe2,
g2markSeen). One turn driven (of max 2); no step timeout.

## Redaction check

Password never in commands-as-values in kept artifacts, never in files
(leak-counts 0 across serve log, plugin-list JSONs/stderrs, turn
JSON/stderr, manifest, this doc). This doc mentions the password only as
`[REDACTED]` (verified by grep before finish: counts below).
