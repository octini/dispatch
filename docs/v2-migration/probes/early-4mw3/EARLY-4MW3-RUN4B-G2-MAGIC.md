# EARLY-4MW3 RUN4B — G2 Magic Context 0.48.0 load probe (dispatch-4mw.6)

Scope: `docs/v2-migration/EARLY-SCOPE.md` + `EXPERIMENTS.md` G2. Synthetic
data only; no production reads beyond entry names; no product-code changes;
no paid/real-model calls (stub is the only model). No `opencode service *`
run. Server password appears ONLY as `[REDACTED]`; it lived in shell vars +
the serve process env/argv only and was never written to any kept file
(leak-check counts: 0; one operator-error argv exposure, cleared, see §8).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
Sandbox profile: `containment-4mw3-g2magic.sb` (copy of NON-AFT g2 profile,
zero amendments this pass). Handles: stub 58299 (kept live), serve 59440
(stopped). Listeners: `127.0.0.1:50984` (serve, closed at end),
`127.0.0.1:53464` (stub, live at end). ONE serve launch; ONE driven turn;
NO AFT in this pass.

## 1. Preconditions (verified, never assumed)

- Stub 58299 live (uid 501, `node harness/stub/server.js`); `GET
  /v1/models` → `{"object":"list","data":[{"id":"stub",...}]}`; 50984
  closed (`nc` refused), 53464 open.
- Fixture markers intact: `base/workspace/{deny-target,hello,throw-target}.txt`.
- Containment spot re-verified under g2 profile: sandboxed
  `cat .../dummy-read-target.txt` → `Operation not permitted`, exit 1.
- `timeout(1)` absent on this host (macOS, no coreutils): every timed step
  used `curl --max-time 5` / bounded client runs instead; recorded, not hidden.

## 2. Config + profile (Magic variant)

`base/config/opencode.json` (run-4A body verbatim: same `$schema`,
`update`, `share`, `model: g2stub/stub`, same `g2stub` provider) with
plugins = [g2-probe entry with identical options (`logDir: base/tmp`,
`tag: g2magic`), Magic DIR entry
`/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/opencode-magic-context`
(no options)]. NO AFT entry. Prior run-4A config kept as
`base/config/opencode.json.run4a-backup`.
Magic `package.json` declares `"oc-plugin": ["server", "tui"]`; the loader
honors both (see §4).
`MAGIC_CONTEXT_STORAGE_DIR` = `base/data/magic-context` (empty pre-launch:
0 entries besides `.`/`..`).
Profile: `containment-4mw3-g2.sb` → `containment-4mw3-g2magic.sb`
(byte-identical copy, `diff` clean); AFT exec literals NOT carried.

## 3. Serve launch (the ONLY serve launch of this pass)

`env -i` (HOME→`base/home`, XDG_*→`base/*`, OPENCODE_CONFIG_DIR→`base/config`,
OPENCODE_DB→`base/data/opencode.db`,
MAGIC_CONTEXT_STORAGE_DIR→`base/data/magic-context`, minimal PATH,
`OPENCODE_SERVER_PASSWORD=[REDACTED]` + `OPENCODE_PASSWORD=[REDACTED]`) +
`sandbox-exec -f containment-4mw3-g2magic.sb <pinned-binary> serve --hostname
127.0.0.1 --port 50984`, cwd `base/workspace`, launched NON-BLOCKING
(`nohup ... &`), stdout through a `server password → [REDACTED]` filter to
`evidence/g2magic-serve.log`. Trusted `GET /` → 200. Fresh 32-hex password
via `openssl rand -hex 16` (value never in files). Flushed log holds one
line (43 bytes): `server listening on http://127.0.0.1:50984`. Serve PID
59440 (uid 501, command line matches) appended to
`evidence/processes.manifest`.

## 4. Enumeration (authenticated `api plugin.list`, run-3 method)

First query returned `data:[]` (async plugin-load race, same as RUN4A §5);
re-query (~12 s) exit 0, stderr EMPTY (0 bytes), 90 entries, all `active`:
88 `builtin` + 2 `local`. Local entries verbatim:
`{"id": "g2-probe", "source": {"type": "local", "path": "/private/tmp/dispatch-v2-lab-4mw3/harness/g2-probe/index.js"}, "features": {"server": true}, "state": {"status": "active"}}`.
`{"id": "opencode-magic-context", "source": {"type": "local", "path": "/private/tmp/dispatch-v2-lab-4mw3/harness/node_modules/@cortexkit/opencode-magic-context/index.js"}, "features": {"server": true, "tui": true}, "state": {"status": "active"}}`.
LOAD RESULT: **Magic 0.48.0 ACTIVE via DIR form (resolved to `index.js`),
co-active with g2-probe, zero warnings/errors.** DIR form needed no
entry-file fallback, so no retry launch was consumed.

## 5. Tool-catalog delta

Run-4A: 90 = 88 builtin + g2-probe + aft-opencode. This pass: 90 = 88
builtin + g2-probe + opencode-magic-context. Delta: −aft-opencode,
+opencode-magic-context; failures 0 → 0.
Magic's registrations are visible on the stub wire (§6, request n=5
`toolsOffered`, 17 names): `ctx_expand, ctx_memory, ctx_note, ctx_reduce,
ctx_search, edit, glob, grep, question, read, shell, skill, subagent,
webfetch, websearch, write, execute`. The 5 `ctx_*` names are Magic's
addition; the AFT turn offered 27 names (10 `aft_*`/`ast_*`); the run-3
AFT-free setup catalog was 20 tools. `plugin.list` entries carry only
id/source/features/state, so the wire (§6) is the registration evidence.

## 6. Turn result — ONE plain turn, exit 0

Drove `opencode run --server http://127.0.0.1:50984 --format json
"G2-MAGIC-PLAIN: report readiness in one line, no tools needed."`
(fixture env + `[REDACTED]`, cwd `base/workspace`,
`base/tmp/turn-g2magic-plain.json`, exit 0, stderr 0 bytes). Output
(343 bytes, same shape as run-a plain):
`{"type":"text",...,"text":"G2-PLAIN-OK: fixture stub completion."}`.
Runtime effects on the stub wire (`stub-53464-requests.jsonl`, 51 → 55
lines, 4 new lines = 2 requests + 2 responses): n=4 is the plain leg
(`userText` verbatim prompt, `toolsOffered: null`); n=5 is Magic's
instrumented leg (`userText` = `§1§` + quoted prompt, `toolsOffered` = the
17-tool set above, `hasToolMessages: false`, finish `stop`). So: one
injected `§1§` tag-marker block, one extra system-content leg with the
`ctx_*` catalog, no tool call, plain-text finish. Against the AFT-free
baseline (plain returns single-turn `G2-PLAIN-OK` with no marker), the
deltas are the `§1§` prefix and the second stub request.

## 7. Auxiliary activity + embedding failure shape

- Quiet 25 s post-turn: stub line count 55 → 55 (no new requests); no
  children of serve 59440 in `ps`; no dreamer timer, hidden child session,
  or historian follow-up observed in the window. The only extra stub
  request is the turn's own n=5 (`§1§` leg, different `userText` — the
  historian-pattern evidence for this pass).
- Magic store gained real state under the fixture dir:
  `context.db` (1 MiB), `context.db-shm`, `context.db-wal`, and one small
  `model-context-limits-*.json` — init ran against the synthetic store.
- Embedding failure shape: NO exact onnxruntime/model-download lines exist
  in any retained artifact. Serve log was 0 bytes while live (pipe
  block-buffering) and flushed to the single listening line at teardown;
  `probe-g2magic.jsonl` grep hits for `embedding`, `onnx`, `EPERM`,
  `dreamer` are all 0. Network egress beyond the two fixture loopbacks is
  denied by the profile, so a model download would fail closed — but the
  exact lines were lost to the same buffering cause as RUN4A BLOCKED-1.
  Recorded as UNOBSERVED, not fabricated (see BLOCKED).

## 8. Sandbox denials + amendments + disclosures

- Exec EPERM: NONE observed. Turn exit 0, turn stderr empty, probe log has
  no `EPERM`/`Operation not permitted` from Magic paths. No fixture-owned
  worker/sidecar exec was denied in this pass, so the profile is UNAMENDED
  (g2magic `diff`-identical to g2) — minimally and correctly so.
- Network denials: expected by design (all non-fixture egress denied);
  none amended per spec. No `models.dev ENOTFOUND`-style line was retained
  this pass (serve-log buffering, §7) — expected, not claimed.
- Operator errors, contained: (a) the redacting `sed` filter embedded the
  fresh password in its argv (PID 59441, visible in `ps eww` alongside the
  serve env); the wrapper exited at teardown (`ps -p 59441` empty) and no
  kept file holds the value; (b) each client `bash` wrapper transiently
  held the password in argv (standard for env-passed secrets, same as
  RUN4A3 §8). No password value appears in any kept file or in this doc.
- Manifest: stub line held out of `evidence/processes.manifest` for the
  `teardown-4mw3.sh stop` run (script stops every listed PID; hold-out is
  the only way to stop the serve via the script while keeping the stub
  live), then restored + serve PID appended (same justification as RUN4A §8).

## 9. Teardown

Serve handle 59440 recorded first; `teardown-4mw3.sh stop` exit 0 (9 stale
PIDs skipped, `signalled pid 59440`). Verified: serve gone, 50984 closed,
stub 58299 live, 53464 live, models endpoint OK. `check-listeners` NOT run
(stub listener intentionally remains).

## Verdict

**Magic 0.48.0 LOADS and instruments turns** — DIR-form entry active with
`server`+`tui`, 5 `ctx_*` tools on the wire, `§1§` injection + one extra
stub leg on a plain turn, fixture store initialized. One turn driven (of
max 2); no step timeout (modulo the absent `timeout(1)`, §1).

## BLOCKED

1. Verbose serve stdout lost to pipe block-buffering + SIGTERM discard —
   flushed log holds only the listening line; embedding-failure exact lines
   therefore UNOBSERVED (same cause as RUN4A BLOCKED-1). 2. Dreamer-timer
   behavior beyond the 25 s quiet window unobserved (out of scope for the
   2-turn cap). 3. `timeout(1)` unavailable on this host; bounded waits via
   `curl --max-time` + client runs instead.

## Redaction check

Password never in commands-as-values in kept artifacts, never in files
(leak-counts 0 across serve log, plugin-list JSON/stderr, turn JSON/stderr,
manifest, this doc). This doc mentions the password only as `[REDACTED]`
(verified by grep before finish).
