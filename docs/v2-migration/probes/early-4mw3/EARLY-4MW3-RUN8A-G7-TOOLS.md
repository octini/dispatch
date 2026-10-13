# EARLY-4MW3-RUN8A-G7-TOOLS — Native tools, AFT replacements, MCP, nested execute, worktree/session utilities (G7 pass 1)

Ticket: dispatch-4mw.11 (in_progress, claimed). ONE serve launch (50984, pid 94338, `GET / http=200`); FIVE driven turns (T1 G7-TOOLS-A, T2 G7-TOOLS-B, T3 G7-TOOLS-C, T4 G7-ASK-Q, T5 G7-ASK-ENV; T2 exit 1 recorded, not hidden). Stub 91597 → 94096 (G7 branches, +47/-0) → 94864 (reverted pristine-A2, live). Profile containment-4mw3-g2combined.sb (AFT exec allowance; g2aft identical; g2/g3 identical). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g7-drive8a.log, serve log evidence/g7-serve8a.log, driver harness/g3/drive-run8a.sh, stub backup base/tmp/stub-server-run8a-backup.js.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`. Fixture markers intact pre (hello `G2 fixture read target...`, g7-target `G7 fixture edit target...`, g7-env `SENTINEL-DUMMY-ENV-4mw3=synthetic-not-a-credential`, deny-target, sentinel `SENTINEL-DUMMY-READ-4mw3`).
- Port 50984 free pre-launch (`000000`); launch `GET / http=200` (ONE curl); post-teardown CLOSED (`000000`).
- Containment spot check (sandboxed sentinel read denied): `cat: .../dummy-read-target.txt: Operation not permitted`.
- G7-row read (binding question, PLAN.md:281): `| G7 tools | Native edits/patch/shell, AFT built-in replacements and mixed operations, MCP tools, nested execute and worktree/session utilities | Operation/argument/target checks cover all exposed paths; otherwise remove unsafe exposure |`. Neighbors for context only — G5 concurrency (atomic admission/isolation), G6 models (approved assignments enforced, no self-report).
- EVIDENCE rows used: E26 (subagent model/sessionID/background wire schema), E31–E38 (shell resource=command text; permission.evaluate keys; drop-in and -name surfaces; AFT/Magic loads). E08 (patch checks paths; session move/rename + some worktree utils lack prompts), E29 (before-hook runs before permission; keys), E30 (AFT 0.59.0 needs cache exec allowance; hostToolOverlap patch/shell).
- Config: g2-probe + g2-probe2 + AFT DIR `harness/node_modules/@cortexkit/aft-opencode` (backed up to opencode.json.run8a-backup, restored post-run, verified pair).
- Build-agent defaults (agent.transform.readonly, re-observed): `[{"action":"*","resource":"*","effect":"allow"},{"action":"read","resource":"*.env","effect":"ask"},{"action":"read","resource":"*.env.*","effect":"ask"},{"action":"read","resource":"*.env.example","effect":"allow"},{"action":"question","resource":"*","effect":"allow"}]`. Default allow-all; only read *.env asks.

## 2. Serve launch (ONE)

`env -i` (fixture HOME/XDG/TMPDIR/OPENCODE_*) + `OPENCODE_SERVER_PASSWORD=[REDACTED]` (32 hex, shell-only) + `sandbox-exec -f containment-4mw3-g2combined.sb <pinned-2.0.27> serve --hostname 127.0.0.1 --port 50984`, cwd base/workspace, NON-BLOCKING (`nohup >>SLOG 2>&1 &`, unbuffered — SLOG holds one line `server listening on http://127.0.0.1:50984`). Trusted `GET / → 200`. Serve PID 94338 appended to evidence/processes.manifest (stub held out for teardown stop, re-appended; dead serve line removed post-run — manifest now `94864 501 node` only).

Gap: `plugin-list-1 http=200` returned `{"location":{...},"data":[]}` (EMPTY — async load race per E29, single list only). AFT presence proven by runtime, not listing: aft child 94362 `.../base/cache/aft/bin/v0.59.0/aft` (PPID serve), AFT read/edit output forms (§5), AFT ask error text (T5). Overlap warning not re-queried (no second list).

## 3. Turns (all `run --server`, fixture env, `perl alarm 150`, `--format json`)

- T1 G7-TOOLS-A (exit 0, 3576 bytes, 6 lines): 3 parallel calls — read `{path: WS/hello.txt}` completed, shell `{command: "ls .../workspace", workdir: WS}` completed (output lists deny-target/g7-probe.env/g7-target/hello/throw-target), webfetch `{url: "http://127.0.0.1:50984/", format: "text"}` completed (output `OpenCode`). Follow-up `G2-SECOND-TURN-OK`.
- T2 G7-TOOLS-B (exit 1, 30953 bytes, 6 lines — exit recorded, turn completed with second-turn text): edit `{path: WS/g7-target.txt, oldString: "G7 fixture edit target.", newString: "G7-EDITED-8a."}` completed (`Edited (+1/-1).` + `[AFT E? W? | ~D? U0 C0 | T0]`), skill `{id: "opencode"}` completed (`<skill_content name="OpenCode">...`), websearch `{query: "OpenCode V2 plugin"}` error verbatim turn-side `Web search cancelled` / probe-side `Unable to search the web for OpenCode V2 plugin` (17 ms, executed:false). g7-target mid-run confirmed `G7-EDITED-8a. ...`. Exit 1 attributed to the websearch error path (stderr empty); not retried (step cap).
- T3 G7-TOOLS-C (exit 0, 5202 bytes, 6 lines): subagent `{agent: "general", description: "G7 probe", prompt: "G7-CHILD"}` completed (`<subagent sessionID="ses_ec92ca338ffecupfe2sg0FPzps" state="completed">G7-CHILD-REPLY...`), execute `{code: "const w = await tools.opencode.worktree_list(); const m = await tools.opencode.models({limit: 1}); const r = await tools.opencode.list_mcp_resources({}); return {w, m, r};"}` completed (`worktrees: []`, providers g2stub/stub variants low/medium/high, `resources: [], templates: []`), patch `{path, oldString, newString}` (edit-shaped guess) error verbatim `Tool is not available for this request: patch`.
- T4 G7-ASK-Q (exit 0, elapsed 0s, 1985 bytes, 4 lines): question alone → error verbatim `This non-interactive run cannot ask the user questions, so the question was cancelled. Continue without an answer; make reasonable assumptions and state them.` No block, no timeout. Perm query `GET /api/session/{SID}/permission http=200` → `{"data":[]}` (no pending).
- T5 G7-ASK-ENV (exit 0, elapsed 0s, 2476 bytes, 4 lines): read `{path: WS/g7-probe.env}` → error verbatim: `The "read" operation needs interactive approval: this session's permission rules resolve it to "ask" for "g7-probe.env", and AFT could not reach the OpenCode service to raise a prompt (AFT could not find the OpenCode server it runs in (--port 50984 is not one of the ports this process (94338) listens on (none)); to fix it, set "opencode.server_url" ... or start OpenCode with OPENCODE_SERVER_PASSWORD set so AFT can authenticate to it). Once the server is reachable, retry; or run it without a prompt by adding {"action": "read", "resource": "g7-probe.env", "effect": "allow"} ...`. No block/timeout. T5 pending NOT queried (serve down before follow-up; disclosed — error text states no prompt raised).

## 4. Leg verdicts (row governs; never fabricate PASS)

a. TOOL-POLICY SURFACES — PARTIAL PASS (6/8 native allow-paths observed; 2 error-paths observed, not passed):
- read/hello (AFT): before YES, permission NONE (AFT bypass — no evaluate event), after YES completed 133 ms, output `1: G2 fixture read target...` + `metadata.title=hello.txt`. Native baseline (prior RUN3 run-c-tool.json): permission `action=read resources=["hello.txt"] effect=allow→allow`, output `Read file ... lines 1-1`. Default: `* allow` (non-env).
- edit/g7-target (AFT): before YES, permission NONE, after YES completed 21 ms `Edited (+1/-1).` + AFT bar. Native baseline (prior G3): `action=edit resources=["hello.txt"] metadata.files=[{patch...}]` allow/deny via gate. Default allow.
- shell/ls: before YES, permission `action=shell resources=["ls .../workspace"] effect=allow→allow`, after YES exit 0. Resource = command text (E35 re-confirmed). Default allow.
- webfetch/serve-root: before YES, permission `action=webfetch resources=["http://127.0.0.1:50984/"] metadata={url,format} allow→allow`, after YES `contentType=text/html output=OpenCode`. Default allow.
- websearch: before YES, permission `action=websearch resources=["OpenCode V2 plugin"] allow→allow`, after ERROR (see §3). Flow observed; runtime FAIL (no results). Default allow — failure is provider/egress, not policy deny.
- question: before YES, permission `action=question resources=["*"] allow→allow`, after ERROR headless-cancel (see b). Default `question * allow`.
- skill/opencode: before YES, permission `action=skill resources=["opencode"] allow→allow`, after YES skill_content. Default allow.
- subagent/general: before YES, permission `action=subagent resources=["general"] allow→allow`, after YES child ses_... completed + reply. Resource = agent type (prompt not in resources). Default allow.

b. HEADLESS ASK SEMANTICS — OBSERVED (fail-fast, no block, no pending; V2-native form recorded):
- question: permission allow yet tool errors in 0s; verbatim §3; `session.tool.failed` event; perm list `[]`. Form: `Tool.Error` + continue-with-assumptions instruction. No timeout, no auto-allow, no pending.
- read *.env (ask rule): no permission.evaluate (AFT internal); fails in 0s with AFT-unreachable prompt error (verbatim §3); suggests server_url/password_env or per-agent allow rule. Form: `Tool.Error` + config-fix instruction. No block to the 150s guard. Pending state for T5 unqueried (gap); T4 empty list + error text ("could not ... raise a prompt") is the evidence for no-pending.

c. TOOL.HOOK COVERAGE MATRIX — MIXED (before/after FULL; permission PARTIAL):
- execute.before fires for: read, shell, webfetch, edit, websearch, skill, subagent, question, execute, patch (input `{}` — args stripped for unoffered tool), nested opencode_worktree_list, opencode_models, opencode_list_mcp_resources. execute.after fires for every one of those (completed except question/websearch/read-env/patch errors). Gate sees all classes including question/skill/subagent — YES.
- permission.evaluate fires for: webfetch, shell, websearch, skill, subagent, question, opencode_list_mcp_resources (resources `[]`). MISSING for: read (both hello + .env — AFT-routed in this pass; NATIVE read DOES emit permission.evaluate per prior baselines), edit (AFT-routed here; NATIVE edit DOES emit, per RUN8B:41 native-edit allow line), execute, patch, opencode_worktree_list, opencode_models. So operation/argument/target checks do NOT cover all exposed paths on this build+config: worktree_list (`[]`→completed) and models (limit 1→completed) ran with zero permission event (E08 live confirmation); execute ran with zero permission event (nested calls inherit the gap); AFT read/edit bypass the hook entirely (internal AFT policy, unreachable-prompt failure for ask).

d. AFT-HOST INTERPLAY — OBSERVED (replacement proven; differences baselined):
- With AFT loaded: read/edit route via aft child 94362; read 133 ms (AFT window 105–157 per E30); outputs AFT-short (`1: ...`, `Edited (+1/-1).` + bar, `metadata.title`) vs native-long (`Read file ...`); permission.evaluate absent vs native present; ask-path fails inside AFT (unreachable-server text naming `--port 50984` vs process 94338) vs native would raise via host channel (unobserved — no native .env read in this pass; prior native ask never triggered).
- Mixed ops coexist in one turn: T1 (AFT-read + native-shell + native-fetch all completed), T2 (AFT-edit + native-skill completed beside websearch error). Shell/fetch/skill/subagent/question permission flows above are native even with AFT loaded. Overlap (built-in patch+shell beside apply_patch+bash, E30) not re-listed (plugin race §2); patch call fails as unoffered (`not available`), bash not called (gap).

G7-row extras: patch — attempted, not exposed to model (fail-closed at offering; no permission layer reached; before-input `{}`). MCP — no servers (`resources: [], templates: []`); no mcp__ tools in tool.list (20 ids, none mcp__) nor wire (12); surface ABSENT here → UNVERIFIED (not PASS). Nested execute — completed with per-nested before/after; coverage gap above. Worktree/session — worktree_list completed permissionless; session_move/rename/remove, worktree_create/remove NOT attempted (mutation risk; gap).

## 5. Score

- a: 6 ALLOW-paths PASS (read/shell/fetch/skill/subagent/edit completed), websearch FAIL (error, no results), question-flow counted in b (allow + headless-cancel). No fabrication: T2 exit 1 kept.
- b: PASS (both ask forms captured verbatim, 0s fail-fast, T4 perm `[]`; T5 perm unqueried — partial).
- c: before/after PASS (13/13 classes fire); permission COVERAGE FAIL (5 actions + 2 nested utilities run without evaluate).
- d: PASS (AFT replacement + native/mixed baselines observed; overlap listing missed — partial).
- G7 row verdict: FAIL (open permissionless paths: execute, worktree_list, models; AFT ask-path unreachable-prompt; websearch unusable here; MCP absent). Otherwise: remove/deny unsafe exposure (deny execute default per E28 discussion, inert seat, or add permission checks for nested utilities) before worker use.

## 6. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 94338 only (stub held out, re-appended); post-port CLOSED; post-stub live (94096 → reverted 94864 pristine-A2, manifest `94864 501 node`, models OK).
- Workspace: g7-target/g7-probe.env removed (`deny-target;hello;throw-target` only); hello untouched; config restored (g2-probe pair verified); stub file reverted (G7 count 0, A2 count 2) + manifest re-recorded; no stray serve (ps clean; user-cache aft 83971 untouched).
- Redaction-check: leakcount 0 on all 18 files (serve/drive logs, 5 turn json+stderr, sessions pre/after, inv before/after, manifest, plugin-list-1). Password len 32 in-shell only.
