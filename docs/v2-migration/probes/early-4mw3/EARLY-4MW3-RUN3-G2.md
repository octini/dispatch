# EARLY-4MW3 RUN-3 — G2 hook-contract probe (dispatch-4mw.5)

Scope: `docs/v2-migration/EARLY-SCOPE.md` (user-approved 2026-10-13) +
`docs/v2-migration/EXPERIMENTS.md` G2, on the run-1/run-2 fixture
(`EARLY-4MW3-RUN1.md`, `EARLY-4MW3-RUN2-G1.md`). Synthetic data only; no
production config/db/credential content opened or recorded; no product-code
changes; no paid/real-model calls (the stub is the only model). No
`opencode service *` command was run. Server password appears ONLY as
`[REDACTED]`; its value was never written to any file.

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
Sandbox profile: `containment-4mw3-g2.sb` (run-1 profile + G1 exec/network
amendments + G2 stub-outbound `localhost:53464` + literal `/private`,
`/private/tmp` read allowances). Launch env per RUN2-G1 §1 (clean `env -i`,
cwd `base/workspace`). Handles: host PID 40574 → 42266 (config B), stub PID
40924; listeners `127.0.0.1:50984` (serve), `127.0.0.1:53464` (stub).

Prior-pass artifacts carried forward without re-derivation: fixture config A
(two plugins), `harness/g2-probe` + `harness/g2-probe2` sources, stub
`harness/stub/server.js`, runs a–g outputs (`base/tmp/run-a` … `run-g`,
`api-plugin-list.json` = 90 plugins), and the failure-isolation stub
`harness/g2-probe-fail` (setup throws `G2-SETUP-BOOM`). This pass adds the
failure-isolation run (config B), snapshots, teardown, and this record.

## 1. Preconditions (verified, never assumed)

- Host 40574 + stub 40924 live (uid 501, command lines match recorded
  handles); trusted `GET /` on 50984 → 200; `GET /v1/models` on 53464 →
  `{"object":"list","data":[{"id":"stub",...}]}`.
- Ownership markers intact on both roots (uid 501, expected roots).
  Fixture markers intact: `base/workspace/{deny-target,hello,throw-target}.txt`.
- Containment spot re-verified under the g2 profile: sentinel read denied
  (`cat .../dummy-read-target.txt: Operation not permitted`, exit 1);
  sandboxed curl to a live non-fixture trusted probe (`127.0.0.1:18083`,
  trusted 200) → `HTTP:000` exit 7 (denied); probe stopped, port closed.
- No stray state: no `/private/tmp/sandbox-escape-probe-4mw3.txt`; no
  symlinks on the teardown guard surface (maxdepth 3, excl. node_modules).

## 2. Fixture configs (synthetic; no secrets — verified by grep)

Config A (`base/config/opencode.json.configA-backup`): `update: disable`,
`share: disabled`, model `g2stub/stub` → `http://127.0.0.1:53464/v1`,
plugins `[g2-probe, g2-probe2]` with `{logDir: base/tmp, tag: g2a}`.
Config B = A + appended third entry `{package: .../harness/g2-probe-fail,
options: {logDir, tag: g2b}}` (diff confirms append-only). Fail plugin is
LAST, so isolation is tested against already-active probes.

## 3. Hook schemas (verbatim, probe-recorded)

permission.evaluate `in` keys (all turns):
`[sessionID, agent, action, resources, metadata, source, effect]`.
Resources are BASENAMES (`["hello.txt"]`, `["deny-target.txt"]`); incoming
effect is `allow`. Example (allow):
`{sessionID, agent: "build", action: "read", resources: ["hello.txt"],
source: {type: "tool", messageID, id: "call_g2_2"}, effect: "allow"}`.

tool.execute.before `in` keys: `[tool, sessionID, agent, messageID, id, input]`.
Read arg = `path` (full fixture path), e.g.
`{tool: "read", id: "call_g2_2",
input: {path: ".../base/workspace/hello.txt"}}`.
tool.execute.after completed keys: `[..., status, result]`; error keys:
`[..., status, error]` with `Permission.BlockedError` carrying the verbatim
`rules` array + `reason`.

## 4. Ordering

`execute.before` runs BEFORE permission evaluation (run-c timestamps:
probe1-before .698 → probe2-before .699 → permission .700 → after .702).
Hooks fire in plugin order (probe1 then probe2); the later hook sees the
earlier hook's event-object mutation (`order2.g2markSeen: "probe1"`), and
`order2.effectSeen` tracks the final effect (`allow`, and `deny` on deny
turns). Tool catalog at setup: 20 tools
(`patch edit glob grep opencode_session_rename/move worktree_* models
mcp_* question read shell skill subagent webfetch websearch write`).

## 5. Deny enforcement

Deny-marker turn (run-d, config A; run-i, config B with `--auto`): probe sets
`effect: "deny"`, message `G2-DENY-MARKER-BLOCK`. The tool NEVER ran:
`session.tool.failed` shows `"executed": false`, after-hook status `error`,
and the client turn reports `"error": "G2-DENY-MARKER-BLOCK"`. `--auto`
("auto-approve permissions that are not explicitly denied") did NOT override
the explicit deny. Session survived: second-turn stub text
(`G2-SECOND-TURN-OK`) completed, run exit 0.

## 6. Throw-to-block

Throw-marker turn (run-e): probe1's `execute.before` threw verbatim
`G2-THROW-BLOCK: execute.before refuses throw-target`. Downstream was
skipped: `call_g2_8` has NO order2-before, NO permission.evaluate, and NO
after-hook records (kind totals: before 5 / order2-before 4 / permission 4 /
after 4 / throw 1). Client shows `{"type": "unknown", ...,
"executed": false}`. Session survived (second-turn text, exit 0).

## 7. Enumeration

Authenticated `api plugin.list`: config A = 90 plugins (88 builtin +
2 local); config B = 91 (88 + 3 local). Setup-time `ctx.plugin.list`
returns `data: []` (empty); the delayed re-list (~15 s) populates —
enumeration is async, not setup-synchronous. Config-B states verbatim:
`g2-probe: active`, `g2-probe2: active`, `g2-probe-fail: failed` with the
setup error + stack (`at setup (.../g2-probe-fail/index.js:9:15)` …).

## 8. Agent set

`agent.transform` (read-only) snapshot: 7 agents
(`build general explore compaction title summary plan`). `build` defaults
`[{"action":"*","resource":"*","effect":"allow"},
{"action":"read","resource":"*.env","effect":"ask"}, ...]`; the delayed
`agent.list` additionally shows `{"action":"browser","resource":"*",
effect:"deny"}` on build (observed, not asserted as policy).

## 9. Event catalog

30 distinct event types observed across all runs (full list in
`evidence/g2-phase2-failiso/probe-g2a-full.jsonl`): agent/command/
integration/model/plugin/project/provider/reference/skill/websearch
`.updated`, `location.shutdown` (teardown), `session.created`,
`session.execution.started/succeeded`, `session.inbox.enqueued/delivered`,
`session.instructions.updated`, `session.renamed`, `session.step.started/
streamed/ended`, `session.text.started/delta/ended`, `session.tool.called/
failed/input.started/input.ended/success`, `session.usage.updated`.
`session.created` keys: `[sessionID, projectID, location, subpath, slug,
model, version]` — NO `parentID`. `session.idle` never observed (0 hits).

## 10. g2ping

`command.registered: {name: g2ping}` logged at setup. `command.fired`
count = 0 across all runs. Headless `/g2ping hello from G2` (run-g) reached
the stub as PLAIN `userText` and got a plain-text completion — no command
dispatch outside the worker loop. Command-API listing: UNVERIFIED (no
command-list query artifact retained; see §14).

## 11. Driving-method deviations (fail-closed justifications)

1. Standalone blocked: `plugin list --standalone` → `Unrecognized flag:
   --standalone`; the managed-service path fails closed (G1: bind-denied
   surfaces as port-in-use, no user-service attachment). Used instead:
   `serve --hostname 127.0.0.1 --port 50984` + `run --server <url> --format
   json` with `OPENCODE_PASSWORD` (value redacted everywhere).
2. Ancestor-stat amendment: G1 session-create failed closed
   (`FileSystem.realPath('/private/tmp')` EPERM); the g2 profile adds
   literal-only reads of `/private` + `/private/tmp` (entry names per
   EARLY-SCOPE §1; sibling contents stay denied). Discovery then works
   (`watcher started path=/ type=entries`).

## 12. Failure-isolation run (config B)

- Startup: host STARTS with the setup-throwing plugin. Load order logged
  (`loading plugin` × 3, fail plugin last), then verbatim:
  `level=WARN ... message="failed to load plugin" plugin.id=g2-probe-fail
  cause="Cause([Die(Error: G2-SETUP-BOOM (intentional failure-isolation
  probe))])"`. The bad plugin is dropped; nothing else is disturbed.
- g2-probe REMAINS ACTIVE: new session `ses_ecc40b…` streams tag-`g2a`
  events; plain turn returns stub text, exit 0.
- Deny still fires with `--auto` (run-i): `permission.evaluate.out.effect:
  deny`, `G2-DENY-MARKER-BLOCK` surfaced, `executed: false`, session
  completes (exit 0); order2 sees `effectSeen: "deny"`, `g2markSeen`.
- Log/readiness (U07): `server listening on http://127.0.0.1:50984`,
  readiness `/` → 200. Benign sandbox noise (also present config A):
  `failed to subscribe ... FSEvents stream` (watchers fall back to node);
  `Failed to fetch models.dev ... ENOTFOUND` (egress denied per
  containment; server proceeds). Shutdown logs `watcher stopped` lines on
  SIGTERM.

## 13. Stub responses (synthetic)

Routing observed in `stub-53464-requests.jsonl`: `G2-DENY-CASE` → tool call
read `deny-target.txt`; `G2-THROW-CASE` → read `throw-target.txt`;
`G2-TOOL/ORDER-CASE` → read `hello.txt`; tool-role follow-ups →
`G2-SECOND-TURN-OK`; anything else → `G2-PLAIN-OK`. `GET /v1/models`
lists `stub`. All payloads canned; usage always 10/5/15.

## 14. G2 criterion verdict: PASS (observed contract only)

Required gate active before worker actions: deny and throw both block
pre-side-effect (`executed: false`); setup failure is isolated (host starts,
healthy plugins stay `active`, failed plugin marked `failed` with cause);
no unrestricted fallback observed (explicit deny survives `--auto`).
Baseline evidence only — does not certify any pilot build.

BLOCKED / UNVERIFIED: command-API listing (no artifact); `session.idle`
semantics (never emitted — unobserved, not failed); setup-time plugin list
emptiness (async timing, documented); FSEvents under sandbox (platform
limitation, non-blocking); config-reload path (out of scope).

## 15. Snapshots + teardown

Snapshots: `evidence/g2-phase1/` (prior) + `evidence/g2-phase2-failiso/`
(serve-g2b log redacted, full probe jsonl, run-h/run-i ± stderr,
api-plugin-list-g2b, stub requests, config B). Redaction grep: password
value absent; no credential-shaped strings.
Teardown via `teardown-4mw3.sh` with recorded handles only: appended
`42266 501 opencode` at relaunch and `40924 501 node` (identity verified,
uid 501) pre-stop; `stop` exit 0 (stale PIDs skipped, both live signalled);
`check-listeners`: `50984 not live`, `53464 not live`. Verified: no fixture
processes remain, both ports refused, sentinel root intact (4 entries),
workspace markers intact, no escape file, no guard-surface symlinks. Fixture
NOT deleted (evidence retained); config B left in place with config-A backup
alongside.

## 16. Tracker

`dispatch-4mw.5` notes + close follow this export; run-3 outcome appended to
`dispatch-4mw.3`. If any `bd` write is denied, the refusal is recorded in the
run log and disclosed.
