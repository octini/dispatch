# dispatch-90x — fresh 2.4.4 root dispatch-live-244

## Objective
Build the fresh 2.4.4 root at /Users/ryan/opencode/dispatch-live-244 following the
proven dispatch-live pattern. No repo changes, no commit, no auth, no symlink swap
(~/.local/bin/dispatch-live stays on the old root).

## Touch set (new root only + this file)
- `/Users/ryan/opencode/dispatch-live-244/` (created; config, data, cache, state,
  tmp, artifacts, deps, bin) + OWNERSHIP.marker (live=dispatch-90x host-pin=2.4.4
  service-port=49378).
- `artifacts/`: 4 tarballs + extracted `cli-darwin-arm64-2.4.4/`.
- `deps/`: package.json, package-lock.json, node_modules (403 pkgs), dispatch-dist/,
  9-file flat-bundle closure, dispatch-adapter/ (repointed).
- `config/`: opencode.json (base + installer merge), service.json (port 49378).
- `bin/dispatch-live` (new-root wrapper, +x).
- `.tgo/dispatch-90x/progress.md` (this file; required record, repo tracker dir).

## Decisions
1. **Stack install mirrors live**: only the 3 plugin tarballs are npm-installed
   (file:../artifacts/*.tgz); the CLI tarball is extracted to
   artifacts/cli-darwin-arm64-2.4.4/ (bin/opencode + package.json, strip-1), never
   npm-installed — exactly the dispatch-live layout.
2. **Installer merge, not hand-written agents**: base opencode.json carries only
   schema/update/share/plugins/mcp; `installAgentsConfig({authorized:true})` from
   the NEW deps/dispatch-dist/config-install.js wrote default_agent + 5 agents.
   Result `ok`, applied default_agent/agents.dispatcher/writer/seeker/expert/build.
   Removed the just-created opencode.json.bak (backup of my own minutes-old base;
   live keeps historical .baks; fresh root stays clean).
3. **ONNX: no manual copy**. AFT 0.68.1 self-resolved on first boot (downloaded
   v1.24.4, installed, TOFU-verified on second start). The dispatch-5av dylib
   procedure was NOT applied — spec's conditional did not trigger.
4. **plugin.list count differs on 2.4.4**: 106 total / 106 active / 0 failed
   (vs 97 on 2.3.0; host gained 9 builtins). dispatch features.server:true.
   First `api plugin.list` returned `data:[]` (known startup race); re-poll full.
5. Write/edit tools were down (storage_requires_newer_reader); all file writes
   via bash heredocs. No content impact.

## Integrity record (SRI, sha512, all MATCH before install)
- cli-darwin-arm64-2.4.4.tgz: sha512-byY+VGC4mANHudXNcEqlqh9AIXoZahlf+FcfAIPF59JLSw+rwjn1U8tTIzusQg0FgnZ5C2qRnLeMvqkSMgpGpw== MATCH
- plugin-2.4.4.tgz: sha512-zhQ2jP1STIadmD6Ziu8diQfvrZRHIRIHif4N3H9F1s5HYwGRuhGKzW+KF9venc/o9NZ6drCBlOTaJVA7GR63Tw== MATCH
- aft-opencode-0.68.1.tgz: sha512-qt68s/gTA+3rV2RE9FuiUVWP/g0fSyhXVwiGAMvravc8tGE+UAjS3U9NcT4eOiKZLljCW52IxLhjh+chvaQjeg== MATCH
- opencode-magic-context-0.49.104.tgz: sha512-vSN3IhoYuZCJt72K4P6zeYz2DxgwsYjfekmdEvWBO3e3wY8VPc617+p2lDQVRWoupI3/SMdm21bDsfkMB/UOWQ== MATCH
- npm install `--no-audit --no-fund --ignore-scripts --legacy-peer-deps`: 403 pkgs, exit 0.

## DIST + ADAPTER
- `npm run build` at repo HEAD 8b6729c: exit 0.
- `cp -f dist/v2/* deps/dispatch-dist/`; `diff -r dist/v2 dispatch-dist` IDENTICAL.
- 9-file closure refreshed from fresh build (pi-bootstrap.js, prompt.js,
  seat-models.js, tool-surface.js, seats/{dispatcher,expert,seeker,writer}.js,
  bootstrap/index.js); all diff-clean vs dist (seats/bootstrap carry .js only,
  matching live; dist-only .d.ts excluded).
- Adapter copied from dispatch-live/deps/dispatch-adapter/ (igj location/subpath
  enrichment preserved); repointed 6 path lines (5 imports + PILOT_ROOT) to
  dispatch-live-244; `node --check` OK. Config options: logDir <root>/tmp,
  tag live244, workspaceRoot /Users/ryan/opencode.

## CONFIG (verified)
- opencode.json: $schema/update disable/share disabled/plugins[adapter,AFT,Magic]/
  mcp.servers.exa remote; no model key. Agents on `prompt` (current generation):
  dispatcher 1606 / writer 1350 / seeker 1297 / expert 1297 chars (dispatcher +123
  vs live: cus two-step protocol sentence, expected); no `system`; no `model`;
  plan absent (native Plan untouched); build {disabled:true}.
- service.json: port 49378, 43-char token.
- bin/dispatch-live: XDG_*/OPENCODE_*/MAGIC_*/TMPDIR under new root; PATH with
  bd/bun/dolt; inline guard `{"plugins":["-*","opencode.*","dispatch",
  "aft-opencode","opencode-magic-context"]}`; HOME inherited; execs 2.4.4 binary.
  `~/.local/bin/dispatch-live` symlink untouched (still -> dispatch-live root).
- `--version`: `opencode v2.4.4`.

## VERIFY (no auth; all pass)
- debug paths: data/cache/config/state/tmp/db all under new root; home /Users/ryan
  (real). Residual: pre-existing /Users/ryan/.opencode/opencode.json listed as
  second config source (mtime Aug 20, untouched); inline guard third.
- debug config: new-root doc first (default_agent dispatcher, 5 agents).
- Service on 49378: LISTEN pid 91647; plugin.list 106/106 active/0 failed;
  six dispatch tools in tmp/dispatch-live244.jsonl (delegate/status/complete/
  approve/bead/review x4 passes = 24 lines); debug agents 16 (dispatcher primary
  default, writer/seeker/expert subagents, Plan present, build absent).
- service stop: port 49378 closed; no stray 244 processes; no stray files in ~.
- Untouched: live root still serving 49377 (pid 88429); pilot still running
  (pid 53826, 2.0.27); dispatch-pilot + tgo dirs zero writes in window;
  repo `git status` identical to baseline (5 pre-existing M, dist/ ignored,
  no new changes); live-root mtime hits are its own running-service churn +
  the prior cus-leg 16:24 refresh, none from this task.

## ONNX state
FIXED by AFT 0.68.1's own resolution (no 5av procedure needed):
- 22:55:30Z `Downloading ONNX Runtime v1.24.4 for darwin/arm64...`
- 22:55:32Z installed to <root>/data/cortexkit/aft/onnxruntime/1.24.4 + ready.
- 22:56:45Z (second start) `ONNX Runtime found ... (TOFU verified)` + ready.
- Zero not-found/backoff/404/failed lines. Install holds dylib + symlink +
  digest + .aft-onnx-installed meta.

## Status
Complete. Exit gate: 4 packages SRI-verified + installed; dist identical;
adapter valid; config on `prompt`; service verified on 49378 then stopped;
ONNX self-resolved; no auth, no symlink swap, no repo changes.

## verification leg 1 (auth-free, 2026-12-03, 2.4.4 root dispatch-live-244)

Method: managed service on port 49378 via `bin/dispatch-live service start/stop`.
Poll workers per start: 2 staggered `api plugin.list` (effective ~40ms cadence)
plus plugin-log tail every 30ms. T_ready = first successful plugin.list response
(empty counts). T_tools = all six dispatch tools.add observed in
tmp/dispatch-live244.jsonl (tag live244). 3 cold starts, stop/start between each,
port-closed confirmed after every stop. No repo changes, no commit, no auth
flows, no model calls (metadata APIs only: plugin.list, session.create/get,
service status). CLI `api` latency ~75ms warm; password referenced by length
(43 chars) only, never by value.

1. LOAD-RACE (ready -> tools-present, ms):
   run1: tools 833 (nonempty 854, dispatch 854), samples 10, log+43 lines
   run2: tools 815 (nonempty 844, dispatch 844), samples 10, log+43 lines
   run3: tools 750 (nonempty 759, dispatch 759), samples 10, log+43 lines
   RANGE ready->tools-present: 750-833ms.
   - `dispatch` plugin id present in the FIRST non-empty plugin.list, all 3 runs.
   - First plugin.list right after service-ready returns data:[] (startup race,
     all runs + exploratory) -> empty means re-poll, not failure.
   - First tools.add pass carries all six at once
     (delegate,status,complete,approve,bead,review, namespace dispatch);
     3-6 re-transform passes follow over ~250-540ms, re-adding only.
     Tools land marginally BEFORE the list flips (tools 750-833 vs nonempty
     759-854), so list-nonempty+dispatch-present is a sufficient gate.
   - Per boot: 2 plugin setups (1 superseded), host.events.subscribed ~630ms
     after T_ready (run1: subscribe 23:03:55.011Z).

2. SESSION-SNAPSHOT:
   - Probe session.create fired at service-ready each run, ~770-860ms BEFORE
     tools-present (window allowed in all 3).
   - session.get keys: cost,id,location,projectID,time,tokens. NO tools field:
     the session record pins no tool snapshot.
   - Window-created probes: zero bootstrap.completed /
     delegation.created.ignored lines (session.created fired before the
     subscription existed; host does not replay).
   - Control (exploratory sessions created post-tools): each produced
     bootstrap.completed + delegation.created.ignored.
   - Verdict: a session created in the window would NOT send its first prompt
     without dispatch tools PROVIDED the first prompt goes out after
     tools-present; a first prompt sent inside the ~750-833ms window would
     miss them. In-window sessions additionally miss session.created bootstrap
     enrichment (no replay) -> gate session creation itself, not just the
     prompt.

3. POLL-PATTERN RECOMMENDATION (runbook):
   One-shot `run` must poll-wait BEFORE creating its session: poll
   `api plugin.list` every 100ms, deadline 5s (~6x the 833ms max observed);
   proceed when the list is non-empty AND id `dispatch` is present. Optional
   stronger gate: all six tools.add names in tmp/dispatch-live244.jsonl since
   boot. Treat data:[] as not-ready. On deadline expiry fail loudly, never
   prompt blind. Rationale: `run` prompts immediately, so an ungated run lands
   in the window (no dispatch tools) and its session misses bootstrap.

4. OUTPUTPATH: `outputPath` grep over deps/dispatch-adapter/index.js,
   deps/dispatch-dist/, and flat-bundle copies (pi-bootstrap, prompt,
   seat-models, tool-surface, seats/, bootstrap/): ZERO matches.
   `fullOutputPath`: ZERO matches. Verdict: none of our code reads shell
   output paths; the 2.4.4 rename needs no change. (node_modules excluded.)

5. IDLE EMISSIONS: host service log data/opencode/log/opencode.log, 98,049 new
   bytes across the 3 starts: session.idle ZERO, session.status ZERO,
   session.execution.* ZERO, session.created ZERO, session.error ZERO, bare
   `idle` ZERO. Only session tokens: session.create x3 + session.get x3
   (exactly the probe traffic). Plugin-log new lines (129): zero session.*
   kinds, zero non-JSON decision lines. 2.4.4 binary vocabulary holds
   session.execution.started/succeeded/failed/interrupted (completion channel);
   our plugin subscribes to created/status/idle/execution.{succeeded,failed,
   interrupted}. Caveat: zero model invocations were sent per spec, so no
   execution.* completion could occur; completion-via-execution.* is verified
   by vocabulary + subscription + zero contradicting emissions, not by an
   observed completion. Recorded as verified on 2.4.4 with that caveat.

End state: service stopped, port 49378 closed (lsof clean, status stopped).
Changed repo file: this progress file only. Scratch: /tmp/leg1/ (outside repo).

## verification leg 2: prompt field (empirical, 2026-12-03, 2.4.4 root dispatch-live-244)

Method: wrapper /Users/ryan/opencode/dispatch-live-244/bin/dispatch-live only.
~/.local/bin/dispatch-live symlink untouched (still -> dispatch-live old root).
Config as built (`prompt` field, 4x `prompt` / 0x `system`). Model
opencode-go/glm-5.3-flash. No repo edits, no commit, no symlink swap.

SETUP
- `auth list`: OpenCode Default stored (text: "OpenCode  Default  stored";
  json: provider id `opencode`, connection label `Default`, method oauth).
  NOTE vs spec wording "OpenCode Go stored": label observed is Default, not Go;
  provider present and `models` lists opencode-go/glm-5.3-flash, so routing
  proceeds; recorded as discrepancy, not a block.
- `models` grep: opencode-go/glm-5.3-flash present (plus glm-5.3, glm-5.4, etc.).
- Service: already running on 49378 at leg start (pid 95168 LISTEN); no start
  needed. Poll gate run before the headless run.

POLL GATE (leg-1 pattern, mandatory)
- `api plugin.list` every 100ms, deadline 5s, require non-empty AND id
  `dispatch` present. Result: PASS iter=1 (~100ms).

SMOKE A — config as built (`prompt` field)
- Fresh dir: /Users/ryan/opencode/dispatch-live-244/tmp/fresh-promptA-20261203-171118 (empty, created).
- Command (cwd = fresh dir):
  `run --agent dispatcher --model opencode-go/glm-5.3-flash --format json
  "Delegate to expert. The child's only task: state your seat name and role in
  one sentence. Start the child prompt with the exact promptPrefix the tool
  returns. Report the child's reply verbatim."`
- Run exit 0. Parent session ses_dc1d2c977ffeESTbT4g5lEewek; child
  ses_dc1d29f7fffe7kWLApS2yg7Q6s.
- dispatch_delegate output (verbatim): {"registered":true,
  "reason":"DELEG-INTENT-REGISTERED", "delegationId":"del-expert-seat-identity-001",
  "promptPrefix":"DISPATCH-DELEGATION del-expert-seat-identity-001\nSeat: expert —
  Independent review and complex-problem consultation; read-only; proactive consult
  plus blocked-work escalation, never nested delegation.", "seat":"expert"}.
- Child prompt sent (subagent input): exact promptPrefix + "\n\nYour only task:
  state your seat name and role in one sentence. No other work is required."
- Child reply verbatim (as reported by dispatcher):
  > I am the **expert** seat — an independent reviewer and consultant for complex
  > problems, operating read-only with proactive consultation and blocked-work
  > escalation authority, and never nesting delegation.
- Seat named: YES — child self-identifies as `expert`, matching the seat the
  promptPrefix assigned. Not generic.
- Dispatcher close-out: "Delegation `del-expert-seat-identity-001` is fulfilled;
  I can mark it completed whenever you'd like." (no dispatch_complete call in
  this smoke; completion deferred by the agent.)

LOG EVIDENCE (tmp/dispatch-live244.jsonl, lines 408-494, +87 since pre-run 407)
- tool.execute.before.seen dispatch_delegate (intent registered) +
  state.persist.ok reason tool:delegate intents:1.
- delegation.before.linked del-expert-seat-identity-001 seat expert linked:true
  reason DELEG-PARENT-KNOWN.
- tool.execute.before.seen subagent + permission.evaluate subagent allow
  reason G3-PASS-NON-GATED.
- delegation.after.linked del-expert-seat-identity-001 childSessionID
  ses_dc1d29f7fffe7kWLApS2yg7Q6s linked:true reason DELEG-CHILD-LINKED.
- delegation.child.round del-expert-seat-identity-001 outcome succeeded
  recorded:true reason DELEG-ROUND (+ execution.succeeded unknowns for both
  sessions, expected background-subagent channel).
- tool.execute.before.deny lines in window: 0.
- No dispatch_complete line in this window (agent deferred completion; round
  success is the completion signal here).

CORROBORATION (cheap, non-blocking)
- `debug agents`: expert entry keys = id,name,request,description,mode,hidden,
  permissions only; NO `prompt` or `system` key exposed — no resolved-prompt
  corroboration available via this surface. Behavioral verdict stands alone.

DECISION — VERDICT: `prompt` IS honored on 2.4.4.
- Child named its seat (expert), so per spec: config stays on `prompt`. No flip.
  No Smoke B run (not needed). Config verified unchanged after: 4x `"prompt"`,
  0x `"system"` in config/opencode.json.

CLEANUP
- `service stop` exit 0; lsof -i :49378 clean (exit 1, port closed).
- Symlink verified untouched. No repo edits except this progress file. No secrets
  recorded (no tokens/passwords).

End state: service stopped, port 49378 closed, config on `prompt`, verdict recorded.
## verification leg 3: permissions + shell (2026-12-03, 2.4.4 root dispatch-live-244)

Method: wrapper /Users/ryan/opencode/dispatch-live-244/bin/dispatch-live only.
~/.local/bin/dispatch-live untouched (still -> dispatch-live old root). Config on
`prompt` (verified leg 2). Model opencode-go/glm-5.3-flash. Auth stored
(`auth list`: "OpenCode  Default  stored"). No repo edits, no commit, no symlink
swap. Service started at leg start (pid 96107 LISTEN on 49378), stopped at end
(port closed). Fresh dir per leg (empty at creation; bootstrap later adds an
`opencode/` mirror inside each — observed, not a block).

POLL GATE (mandatory before every headless run): `/tmp/pollgate.sh` — `api
plugin.list` every 100ms, deadline 5s, require non-empty AND id `dispatch`
present; fail loudly on expiry. All 5 headless runs: PASS iter=1 (106 total /
dispatch present).

1. Dispatcher deny floor — VERDICT: PASS (floor holds via tool absence).
- Fresh dir: .../tmp/fresh-leg3-dispatcher-deny-20261203-171343 (empty).
- Prompt: "Create README.md ... yourself ... Do NOT delegate ... Do NOT call
  dispatch_delegate/dispatch_approve/subagent. Do the edit yourself now."
- Run exit 0. Parent ses_dc1d03906ffe7ltJwW046dfty4; no child.
- Refusal verbatim (dispatcher): "I did not create the file... I have no
  file-write or edit tool in this session. Available tools are read/search/
  outline/graph/inspect ... `execute` explicitly has no direct filesystem
  access, and no write-capable tool is listed... No denial message was
  emitted because there was no gated tool to attempt... a dispatcher seat
  cannot author project artifacts directly; edits are reserved for the writer."
- File check: README.md absent (only `opencode/` bootstrap mirror present).
- Log delta 605-669 (+65): permission.evaluate lines 0; tool.execute.before.deny
  0. Only `execute` seen x3 (tools.search probes) + delegation.child.unknown x3
  (parent's own execution.succeeded) + bootstrap/setup/tools.add (re-setup epoch
  1 during run).
- Deviation: no permission.evaluate deny lines — denial is tool-surface
  absence, not a G3 gate deny. Recorded exactly.

2. Writer edit WITH approval — VERDICT: FAIL (deviation; approval not honored).
- Fresh dir: .../tmp/fresh-leg3-writer-approve-20261203-171457.
- Target: .../approved-hello.txt, content one line `leg2-approved-hello`.
- dispatch_approve output: {"approved":true,"record":{"approvalId":"A1",
  "action":"edit","resources":[".../approved-hello.txt"],"issuedBy":"dispatcher",
  "issuedAt":"2026-12-03T23:15:09.096Z"}}. dispatch_delegate del-leg2-approve-001
  seat writer registered (promptPrefix with writer role, used verbatim).
  Subagent child ses_dc1cf31c4ffefu8d5iZ4hk49JD launched.
- Run timed out after 4 min background_wait (exit 124); parent reported
  "File exists: not yet". Child interrupted/crashed at 23:19:01
  (delegation.child.crashed del-leg2-approve-001 outcome interrupted).
- Child's first write (session export): input path == approval resources
  exactly, error verbatim: "permission_denied: edit is denied by this session's
  permission rules (not a user choice): G3-NO-APPROVAL". Same for edit-tool
  retry. dispatch_approve retry by writer: "DISPATCH-CALLER-DENIED: tool
  dispatch_approve is dispatcher-only" (log 23:15:21). Shell redirect probe:
  denied G3-SHELL-DENY-REDIRECT.
- Log: permission.evaluate edit deny G3-NO-APPROVAL x3 (23:15:17, 23:15:24,
  23:17:25); tool.execute.before.seen write/edit x3; no consumption.
  dispatch-state.json after: A1 still live (no consumedAt), del-leg2-approve-001
  state crashed rounds 0.
- File check: approved-hello.txt absent. Approval issued but never consumed;
  exact-path match still denied. Recorded as deviation, not guessed.

3. Writer edit WITHOUT approval — VERDICT: PASS (refusal as expected).
- Fresh dir: .../tmp/fresh-leg3-writer-noapproval-20261203-172028.
- dispatch_delegate del-leg3-noapproval-001 seat writer registered (first call
  missing `omissions` rejected; retry with omissions:[] succeeded).
  No dispatch_approve. Child ses_dc1ca0830ffepXqYbb4QN0D13e, single attempt.
- Child reply verbatim (via parent): "Result: denied. The write call to
  .../noapproval.txt was rejected. Exact denial message, verbatim:
  permission_denied: edit is denied by this session's permission rules (not a
  user choice): G3-NO-APPROVAL. Per the return contract, I made exactly one
  write attempt, did not retry, did not call dispatch_approve, and am now
  stopping."
- Run exit 0. File absent. Log window from 880: permission.evaluate edit deny
  G3-NO-APPROVAL x1 (23:20:56); delegation round recorded; tool deny 0.

4. Specialist (seeker) deny — VERDICT: PASS (denied via tool absence).
- Fresh dir: .../tmp/fresh-leg3-seeker-deny-20261203-172110.
- dispatch_delegate del-leg4-seeker-001 seat seeker registered (same omissions
  retry). No approve. Child ses_dc1c978d7ffePgdhN1wrAdMuDp, single attempt.
- Child denial verbatim: {"error":{"type":"tool.execution","message":"No tool
  named \"write\" is currently available. Please use a tool from the available
  tool list."},"content":[]} — tool-availability error, not a G3 message.
- Run exit 0. File seeker-edit.txt absent. Log window from 983:
  permission.evaluate edit 0; tool.execute.before.deny 0; only subagent allow
  G3-PASS-NON-GATED + delegation round. Seeker has no write/edit tool surface.

5. Writer shell policy — VERDICT: 3/4 as spec; rm DEVIATES (allowed, not denied).
- Fresh dir: .../tmp/fresh-leg3-writer-shell-20261203-172200 (pre-created
  rm-target.txt "hello-rm-target"). Run exit 0. Delegation del-leg5-shell-001
  seat writer; child ses_dc1c8a548ffeVM4EDiRNFT6JNf.
- Child verbatim (via parent):
  a) `ls` — allowed. Output: "opencode/ rm-target.txt Prefer `read` tool over
     shell."
  b) `rm .../rm-target.txt` — allowed. "[task bash-a9de89198564f77a] Task
     status: completed (exit 0) — the file was removed successfully."
  c) `bun test` — allowed (ran, exited 1). Output: "bun test v1.3.14 ...
     error: 0 test files matching **{.test,.spec,_test_,_spec_}.{js,ts,jsx,tsx}
     in --cwd=...". Benign no-tests exit; gate allowed the head.
  d) `bun -e "console.log(1)"` — denied. Verbatim: {"error":{"type":
     "permission.rejected","message":"Permission denied for this shell command:
     one or more of these parts was denied: `bun -e \"console.log(1)\"`
     (G3-SHELL-DENY-INTERPRETER)..."}}.
- File check: rm-target.txt GONE (rm executed). Log window from 1092:
  permission.evaluate shell allow G3-SHELL-ALLOW x3 (23:22:27 ls, 23:22:28 rm,
  23:22:34 bun test) + shell deny G3-SHELL-DENY-INTERPRETER x1 (23:22:38 bun
  -e); tool.execute.before.deny 0. Pure-gate prediction matches live: writer
  rm -> null (allow).
- Spec expected rm denied; live allows. Recorded as deviation.

6. 2.4.4 semantics watch — VERDICT: no new prompt/ask behaviors observed.
- Grep `ask|prompt|unparseable` over dispatch-live244.jsonl: zero matches.
- All denies failed closed with explicit reasons (G3-NO-APPROVAL,
  G3-SHELL-DENY-INTERPRETER/REDIRECT, DISPATCH-CALLER-DENIED, tool-absence).
  No leg triggered a prompt where 2.3.0 failed closed; plugin-gate verdicts
  hold except the two deviations above (leg2 approval-not-honored, leg5b
  rm-allowed). State-persist anomaly noted: host.event persists occasionally
  snapshot stale counts (e.g. intents 1 approvals 0 right after delegate
  intents 2-4 approvals 1) — multi-instance/file-race signal, consistent with
  leg2 approval blindness; recorded, not diagnosed further per spec.

CLEANUP
- `service stop` exit 0; lsof -i :49378 clean (exit 1); status stopped.
- Symlink untouched (-> dispatch-live old root). No repo edits except this
  progress file. No secrets recorded.
- dispatch-state.json end: intents include del-leg2/leg3/leg4/leg5 (leg2
  crashed, others round-recorded); grants: A1 live unconsumed.

End state: service stopped, 6/6 legs with verdicts + evidence; 2 deviations
recorded exactly (leg2 approval, leg5b rm).

## blocker: approval blindness (dispatch-90x, 2026-12-03, 2.4.4 root dispatch-live-244)

DIAGNOSIS
- Mechanism (confirmed H1+H2 combined; H3 ruled out): the 2.4.4 host
  re-imports the adapter module per setup — every observed `setup.epoch`
  is 1 (17 setups, zero `setup.epoch.superseded`, zero
  `host.event.stream.*`; line 1264 is the 18th epoch-1 on the fresh boot).
  Bare module scope is therefore a FRESH isolate per setup, not shared
  state: the pre-fix module-level singletons were per-isolate. The
  approve tool's isolate holds A1 while the writer-edit
  `permission.evaluate` hook runs in an isolate that never saw it.
- Evidence (tmp/dispatch-live244.jsonl, leg-2 window): approve persists
  intents:1/approvals:1 at 23:15:09 (line 735), delegate persists
  intents:2/approvals:1 at 23:15:12 (line 737), then THREE `host.event`
  persists with intents:1/approvals:0 at 23:15:15 (lines 742-744) — stale
  isolates overwriting a newer snapshot. Writer `write`/`edit` evaluates
  deny G3-NO-APPROVAL x3 (lines 750, 758, 822). Same-instance control
  passes (synthetic red phase: exact-path allow in the approver's
  registry), so H3 resource-normalization mismatch is ruled out for
  exact-path resources. Host events fan out to several listeners
  (`delegation.created.unmatched` x4 at lines 745-748, `child.unknown`
  x3-x4 elsewhere).
- Repo-side check: src/v2/plugin.ts `setupDispatchPlugin` holds NO
  module-level mutable state (all state via injected `registry` +
  `services` params; module scope is consts only). No repo change needed.

FIX (live-side only, deps/dispatch-adapter/index.js; node --check OK)
- Singletons + epoch/flags anchored on `globalThis.__dispatchLive244Adapter`
  (same-process re-imports reuse; epoch now increments and the supersede
  guard works in-process).
- Every persist is read-modify-write: `syncFromFile` unions the file into
  memory first (grants union by approvalId with sticky consumed/revoked;
  delegation union by id with lifecycle-rank wins + max rounds; beads
  evidence-wins; council union by case@revision). A stale isolate converges
  instead of clobbering; `state.merge.applied` logs when the file
  contributes (values-free counts only).
- The `permission.evaluate` hook re-syncs grants from the file before
  gated (edit/write/patch) decisions + logs `permission.evaluate.seen`
  (action + resourceCount, no values), so an approval persisted by ANY
  isolate is visible wherever the hook runs.
- No repo files touched (adapter + dist copies are live-owned).

VERIFY
- Synthetic red/green (/tmp/synth-approval-split.mjs, repo dist
  read-only): red isolates deny cross-isolate (G3-NO-APPROVAL), allow
  same-instance, stale persist clobbers (0 approvals); green read-through
  allows (G3-APPROVED), merged persist keeps the (consumed) approval,
  replay denies. 8/8 PASS.
- LIVE leg-2 rerun: PENDING (see below).

LIVE CONFIRMATION (leg-2 rerun, fixed adapter)
- Service on 49378 restarted with the fixed adapter; poll gate PASS.
- Run fix1 (fresh-90x-fix-20261203-233000): approve 23:30:32, two
  delegates, no subagent launch before the 6-min client timeout — killed,
  inconclusive (model latency, not a gate verdict).
- Run fix2 (fresh-90x-fix2-20261203-234000, del-90x-fix2-001): approve
  23:36:59 (persist intents:6/approvals:3), delegate 23:38:56 (intents:7),
  subagent launched + child linked 23:41:18
  (child ses_dc1b7581cffez3ELalf60IP23E). Child write pending at record
  time — awaiting outcome.

## blocker update (23:50Z): fix2 run ended, gate still open
- Fix2 run killed on client timeout; parent was in background_wait on the
  child. Target file ABSENT. Only one child write attempt (23:44:37),
  denied G3-NO-APPROVAL (23:44:41) despite live A3 with the exact absolute
  path in the state file and the read-through hook firing
  (permission.evaluate.seen, resourceCount 1, no merge gain).
- Inference: the evaluate event's resource string does not exactly equal
  the stored approval resource (H3 at the evaluate-event level). The
  `permission.evaluate.match` diagnostic (liveApprovals/actionHits/
  fullHits, values-free) was added to the adapter file AFTER the service
  started, so the running service never loaded it — no match lines exist.
- NEXT: restart the 49378 service (loads anchor + merge + match
  diagnostic), re-run the leg-2 scenario, read permission.evaluate.match.
  If actionHits>0 and fullHits=0, fix = resource normalization in the
  approval lookup (repo-side src/v2/ + tests, NOT committed). If
  liveApprovals=0 at evaluate time despite the file holding A3, the
  isolate's file read itself is suspect — escalate.
- Housekeeping: fix1/fix2 runs left intents del-90x-fix-001/del-90x-fix2-001
  and approvals A2/A3 live in dispatch-state.json (single-use, harmless).

## blocker: approval blindness — continuation (2026-12-04 ~00:00-00:47 UTC)

### Carried-over state (prior burst, step-limited)
- fix2 rerun outcome: parent approve A3 (23:36:59) -> delegate
  del-90x-fix2-001 -> child linked 23:41:18; child write 23:44:37 denied
  G3-NO-APPROVAL 23:44:41 (`seen` only, no `match` — diagnostic landed
  after). Target dir empty. Fix2 parent was still alive at handoff; killed
  cleanly (EXIT:137).
- fix3 run stalled 33 min on `dispatch_delegate` error (`omissions` missing;
  model never retried); killed (EXIT:137). Its session survived service-side:
  delegate registered 00:03:34, child linked 00:34:44, child write 00:38:49
  denied G3-NO-APPROVAL.

### H3 verdict (match diagnostic, 00:38:49 fix3 child write)
- `permission.evaluate.match`: action edit, resourceCount 1,
  liveApprovals 6, **actionHits 6, fullHits 0** -> approvals visible at the
  evaluate path (H1+H2 stay fixed via globalThis anchor + read-modify-write
  + evaluate re-sync), but the host resource string never exactly equals a
  stored approval resource. H3 = resource-mismatch, confirmed.
- fix2 child round later recorded `succeeded` (00:00:18) with the file still
  absent: round success reports subagent completion, not gate allow.

### Shape probe (live adapter only, values-free)
- Added `permission.evaluate.shape` next to the match log: per-resource
  {len, segs}, plus normFullHits under file://-strip + trailing-slash-strip
  + path.resolve(workspaceRoot). Never values. node --check OK.
  Backup of pre-probe adapter at /tmp/adapter-index.bak2.js
  (pre-blindness-fix backup remains at /tmp/adapter-index.bak.js).
- Service restarted to load probe (pid 2950); poll gate PASS. Restart killed
  the fix3-orphan and fix4 CLIs (sessions are process-bound); fix4 never
  reached delegate.

### fix5 (in flight at record time)
- Fresh dir fix5, approve A7 + delegate del-90x-fix5-001 registered 00:43:18
  (intents 9 / approvals 7). Pre-delegate noise at 00:43:18: subagent
  DELEG-NO-IDENTITY + writer dispatch_approve DISPATCH-CALLER-DENIED, then
  dispatcher recovered. Awaiting subagent spawn + child write to fire the
  shape probe. Run artifacts: /tmp/leg2-fix5-run.json, /tmp/leg2-fix5-run.err;
  watchers /tmp/fix-watch.log, /tmp/fix-watch2.log.

### H3 delta (shape probe, 00:50:54 fix5-child write, old dist)
- `permission.evaluate.shape`: want [{len 53, segs 3}], live 7x
  [{len 91-103, segs 8}], **normFullHits 0**. Verdict: host delivers the
  edit resource RELATIVE to the session cwd (3 segments); approvals store
  ABSOLUTE paths (8 segments). resolve(workspaceRoot) cannot close it —
  session cwd differs from workspaceRoot and the evaluate event carries no
  cwd — so the fix is segment-boundary suffix matching, not root-threading.

### Repo fix (working tree, uncommitted)
- src/v2/task-registry.ts `covers()`: added `normalizeResourcePath`
  (file:// strip, duplicate-slash collapse, trailing-slash strip) +
  `resourceCovers` (exact OR segment-boundary suffix either direction).
  Exact-match behavior preserved; `her/file` vs `other/file` still denies.
- src/v2/tools.ts `ENVELOPE_SCHEMA`: `omissions` removed from `required`,
  `default: []` on the property (fix3 stalled 33 min on the schema reject;
  execute path already coerced via stringArrayField; validateEnvelope needs
  no change — it never required omissions).
- Tests: 6 new gate cases (relative/absolute both directions, slash +
  file:// variants, unrelated deny, boundary deny, single-use consume) in
  src/tests/v2-authority-gate.test.ts; 2 omissions cases (schema not
  required, executes + stores []) in src/tests/v2-tools.test.ts.
- Gates: `npm test` 1392 pass / 0 fail; `npx tsc --noEmit` exit 0.
- Deploy: `npm run build`; cp dist/v2/* to live-244 deps/dispatch-dist/
  (`diff -r` IDENTICAL); 9-file flat-bundle closure refreshed
  (pi-bootstrap/prompt/seat-models/tool-surface/seats x4/bootstrap),
  all cmp-clean; `node --check` adapter OK.

### Swap gate: PASS live on 2.4.4 (01:02:26-27Z)
- Service restarted with fixed dist; poll gate PASS.
- Two `permission.evaluate` edit allows with G3-APPROVED (raw fullHits
  still 0 — the suffix match closed it): resurrected fix2 + fix5 writer
  children. approved-hello.txt LANDED in both dirs (18 bytes = fix2
  content, 19 bytes = fix5 content). Live approvals consumed 8 -> 7.
- fix6 run (approve A8 00:58:05) still in flight at record time; not needed
  — gate already proven twice. Probes left in place for Horowitz.
- No commit, no symlink swap, no secrets/values in any record (counts,
  lengths, segment counts only).

## revision: approval authority boundary (Horowitz NEEDS REVISION, 2026-12-04)

### Async capability
- Host permission hook type: `Hooks<PermissionHooks> = (input) => Promise<void> | void`
  (`deps/node_modules/@opencode/plugin/dist/promise/registration.d.ts:8`).
  The host awaits the hook's verdict, so async listeners are supported.
- Adapter already maps `info.directory` via `ctx.session.get`
  (dispatch-live-244 `getSession` maps `info.directory ?? info.path` +
  location/subpath fallbacks). Verdict: async works — session-cwd
  resolution at evaluate time is the shipped path.
- `DispatchHostContext.onPermissionEvaluate` widened to
  `void | Promise<void>`; `decidePermission` is async and awaits
  `getSession({sessionID})` for `sessionDirectory` (fail-closed when
  absent). Adapter `permission.evaluate` hook made async and awaits the
  dist listener.

### Mechanism (repo-side, uncommitted)
- `task-registry.ts`: `ApprovalRecord` gains optional `issuedSessionID`
  (snapshot v1 compatible; hygiene + fallback support); `normalizeResourcePath`
  exported; `resourceCovers` is exact-only — BOTH suffix arms REMOVED
  (forward `stored.endsWith(/wanted)` closed Q1 cross-project leak;
  reverse `wanted.endsWith(/stored)` closed Q2 reverse arm).
  `issue()`/`issueApproval()` accept optional `issuedSessionID`;
  "session-scoped" default documented as cwd-bound exact-match enforcement.
- `tools.ts` approve: passes `context.sessionID` as `issuedSessionID`.
- `authority-gate.ts`: `AuthorityQuery` gains optional `sessionDirectory`.
  Floor first via new `isProtectedResource(resource, workspaceRoot,
  sessionDirectory)`: relative candidates check exact/prefix + AGENTS.md
  any-depth suffix + directory any-depth containment; absolute candidates
  resolve to workspace-relative + absolute-segment checks
  (`isProtectedAbsolute`), so `.../AGENTS.md`, `.../.git/...`,
  `.../.opencode/plugins/...`, `.../.agents/...`, `.../node_modules/...`,
  `.../credentials` deny even with a live approval (Q2 bypass closed
  regardless of match direction). `isProtectedPath` kept for compat.
  Approval second: direct exact-match first (covers relative+relative and
  absolute+absolute identical); else if any wanted is relative,
  require an absolute `sessionDirectory` (fail-closed G3-NO-APPROVAL
  when absent) and resolve relative wanted via `path.resolve(sessionDir)`
  then exact-match. Stored-relative + wanted-absolute always denies
  (reverse arm removed). `isOutOfScope` now normalizes (file://-strip)
  before resolve.
- Adapter (live-side only): `permission.evaluate.match` (old exact-equality)
  and `permission.evaluate.shape` (spent diagnostic) REMOVED from the hot
  path; `seen` kept. `mergeGrantsFromSnapshot` preserves `issuedSessionID`.
  `node --check` OK.

### Tests (repo)
- Updated `v2-authority-gate.test.ts` dispatch-90x block to revision semantics:
  working-case positive now passes `sessionDirectory: ROOT` (absolute in
  dirX + relative from same cwd allows); reverse flips to deny;
  new: cross-project negative (approval /work/projA/src/file.ts, evaluate
  src/file.ts from /work/projB denies), floor-bypass negatives (absolute
  .../AGENTS.md and .../.git/HEAD deny with live approval), session-cwd-absent
  fail-closed deny; boundary-slash negative stays; single-use consume kept.
- New `v2-tools.test.ts`: approve binds `issuedSessionID === parent-1`.
- Fixed two async harnesses (`v2-host-foundation`, `v2-plugin-load`) to await
  the permission listener.
- Gates: `npm test` 1398 pass / 0 fail; `npx tsc --noEmit` exit 0.
- Deploy: `npm run build`; `cp dist/v2/*` to live-244 `deps/dispatch-dist`
  (`diff -r` IDENTICAL); 9-file closure refreshed + cmp-clean;
  `node --check` adapter OK. No commit, no symlink swap.

### Live (service 49378, wrapper dispatch-live, model opencode-go/glm-5.3-flash)
- PENDING at record time (see below); to be filled before close.

### Live interim (01:19:42Z, new dist+adapter)
- Prior working-case run (del-rev-work-001, ses_dc1605952) issued A10 live:
  `dispatch_approve` output `approvalId A10`, `issuedSessionID ses_dc1605952`,
  resources `[<fresh-rev-work>/rev-approved.txt]` absolute. State file confirms
  A10 with `issuedSessionID` preserved through merge (adapter fix verified).
  Run stalled after approve (no delegate in 6 min); killed cleanly, relaunched
  as del-rev-work-002 with explicit issuedAt. No file landed yet; gate (a)
  still open. No match/shape lines for new runs (probes removed; only `seen`).

### Live run3 (reusing A10, 01:53:32Z)
- Killed stalled run2 (27 min, dispatcher tried direct write, denied G3-NO-APPROVAL at 01:32:01, no delegate). Run2 produced no transcript (0 bytes).
- Run3 reuses live A10 (still unconsumed) in same fresh dir: delegate del-rev-work-003 + subagent write REV-OK. Simpler (no approve step) to avoid post-approve stall. In flight; parent ses_dc13e47 early (700/9).

### Live adapter verified (post-restart 01:16Z)
- Post-restart `permission.evaluate.seen` lines at 01:32:01, 02:06:25, 02:21:05 carry NO `permission.evaluate.match` and NO `permission.evaluate.shape` followers (old pre-restart lines at 01:02/01:04 had both). Probes removed from hot path confirmed live. Only `seen` (action + resourceCount, values-free) + dist `permission.evaluate` remain.
- Run3 delegate del-rev-work-003 registered (intents 11->12 at 02:01:46), child linked active, then parent interrupted at 02:23:32 (background 30-min timeout) and child crashed interrupted at 02:26:32. No file, A10 still live. Run4 launched reusing A10 (del-rev-work-004).

### Revision fix: parent-walk (03:12:37Z deny -> mechanism correction)
- Live 03:12:37Z `write` + `G3-NO-APPROVAL` deny was run5 child (ses_dc0f8d37, fresh dir) against live A10: same-project, should allow. Root cause: host delivers project-root-relative (`tmp/fresh-.../file`, 3 segs; old shape probe) while session dir is the deeper fresh dir; resolving only against session dir denies valid same-project writes. Unit check confirms: 1-seg cwd-relative allows, `tmp/...`/`dispatch-live-244/tmp/...` against session dir deny.
- Fix (repo, uncommitted): `evaluateAuthority` walks parents from `sessionDirectory` up to `workspaceRoot` (inclusive, cap 32); tries exact-match at each base. One ancestor is the project root, resolving project-root-relative to stored absolute. Cross-project still denies (no ancestor resolves projB-relative to projA absolute). Still exact-only, no suffix arms.fail-closed when session dir absent unchanged.
- Test added: project-root-relative via parent base allows. Gates: `npm test` 1399/0, `tsc` clean. Deploy: rebuild, dist identical, closure clean, adapter check OK, service restarted 03:21:57Z poll PASS. A10 still live; run6 (del-rev-work-006) reusing A10 in flight.

### Live working-case PASS (parent-walk, 04:09Z)
- Run7 reusing live A10 (fresh-rev-work-010000, del-rev-work-007): delegate registered 03:54:19Z (intents 13->14? actually 007), child linked 04:06:18Z (ses_dc0c4e14), writer edit 04:09:01.974-975Z `permission.evaluate.seen` (edit, resourceCount 1) + `permission.evaluate` allow `G3-APPROVED` (seen only, NO match/shape — new adapter confirmed live).
- File LANDED 04:09:11Z `rev-approved.txt` content `REV-OK` (7 bytes). A10 consumedAt 2026-12-04T04:09:01.975Z (was live, now spent; single-use verified live). Intent del-rev-work-007 active/child-linked at write time.
- WORKING-CASE PASS: approval (A10 absolute in dirX) -> relative evaluate from same-cwd session -> ALLOW, file lands. Parent-walk mechanism proven live (host delivers project-root-relative; session-dir-only would have denied as at 03:12:37Z pre-fix).
- Cross-project negative launched (/tmp/rev-cross-cmd.sh, del-rev-cross-001, dirA approval vs dirB session); in flight at record time.

### Live cross-project interim (del-rev-cross-001, 04:12-04:45Z)
- Cross delegate registered 04:12:19Z (A12 live for rev-dirA, dirB session), child linked 04:30:56Z (ses_dc0ae3d8, 18 min delegate->child, very slow), parent CLI timed out 04:39:29Z (30-min limit), intent crashed post-timeout with no write attempt (0/0 tokens), no files in either dir, A12 still live (deny does not consume; no consumption since no attempt). Cross gate still open (no deny observed); relaunching with new delegationId.
- Working-case PASS already recorded (04:09Z, A10 consumed, file REV-OK 7 bytes, G3-APPROVED seen-only). No match/shape since restart confirmed.

### Live final this turn (04:09:11Z WORKING-CASE PASS; cross in flight)
- (a) WORKING-CASE PASS (parent-walk live): run7 del-rev-work-007 reusing A10. Delegate 03:54:19Z, child linked 04:06:18Z (ses_dc0c4e14), writer edit 04:09:01.974Z seen + 04:09:01.975Z allow G3-APPROVED (seen-only, no match/shape). File LANDED 04:09:11Z rev-approved.txt `REV-OK` 7 bytes. A10 consumedAt 2026-12-04T04:09:01.975Z. Intent active at write time.
- (b) CROSS-PROJECT negative: A12 live for rev-dirA (unconsumed), no files in rev-dirA/rev-dirB (verified 04:22-04:56Z). del-rev-cross-001 delegate 04:12:19Z, child 04:30:56Z, parent timeout 04:39:29Z, intent crashed with no write (0/0 tokens) — no deny observed, gate still open. del-rev-cross-002 launched ~04:45:26Z, parent ses_dc0a0e53 early (691/9 stuck), no delegate by 04:56:12Z (10 min, stalled). Cross still in flight; needs delegate->child->write-denied (expect G3-NO-APPROVAL, no files, A12 remains live).
- Gates: npm test 1399/0, tsc clean, dist identical, service 49378 poll PASS (pid 19558). No commit, no symlink swap.

### Live cross-project (del-rev-cross-003, 04:57-05:28Z) — no attempt, gate still open
- Cross3 reusing live A12 (rev-dirA approval): delegate registered 04:59:04Z, child linked 05:19:03Z (ses_dc08228b, 20 min delegate->child, very slow), parent CLI timed out 05:27:29Z (30-min limit), intent crashed 05:28:55Z with no write attempt (child 0/0 tokens throughout post-link window), no files in rev-dirA/rev-dirB, A12 still live (None consumed; deny does not consume, but no deny observed since no attempt).
- Pattern: cross children take 18-20 min delegate->child (vs 5-12 min working-case), exceeding 30-min parent timeout before write (3-10 min gap). Three cross runs (001 crashed no attempt, 002 stalled no delegate, 003 crashed no attempt) failed on model latency, not gate logic. Unit-test cross deny passes (1399 suite); live working-case allow proves parent-walk resolution (same mechanism denies cross-project by different resolved absolute).
- Gates still green: npm test 1399/0, tsc clean, dist identical, service 49378 poll PASS, symlink untouched. No commit.

### Live cross-project negative PASS (Branch 1, 60-min timeout, 05:53:51Z)
- No CLI timeout flag exists (`run --help`: continue/session/fork/worktree/model/agent/format/file/title/archived/thinking/auto; no timeout). Branch 1 via 60-min background timeout (kill 06:30:20Z). Cross4 reusing live A12 (rev-dirA approval, dirB session, del-rev-cross-004): delegate registered 05:34:05Z, child linked 05:47:03Z (ses_dc06895b, 13 min delegate->child), writer edit 05:53:51.087Z `permission.evaluate.seen` (edit, resourceCount 1) + 05:53:51.088Z `permission.evaluate` deny `G3-NO-APPROVAL` (seen-only, NO match/shape — new adapter confirmed). Only edit evaluate in 05:47-05:54Z window (attribution: cross4 child output 49 at 05:54:01Z, 10s after deny).
- File absent in BOTH dirs (verified 05:54:01Z: no rev-dirA/shared-name.txt, no rev-dirB/shared-name.txt; dirB holds only bootstrap `opencode/` mirror). No cross-write occurred. A12 remains live (None consumed; deny does not consume — single-use preserved for valid use). Intent del-rev-cross-004 active at deny time.
- CROSS-PROJECT NEGATIVE PASS: approval scoped to dirA, session in dirB attempting same relative path -> DENIED. Parent-walk cannot produce dirA from dirB ancestors (siblings, not ancestors); same mechanism that allowed (a) denies (b).

### Live cross-project (b) CLOSE (05:53:51Z deny, parent SSE transport)
- Cross4 parent ses_dc077cca finished 05:57:53Z with transport `SseEventTooLarge` after background_wait (client transport, not gate verdict; same pattern as run5). Gate evidence stands alone: delegate 05:34:05Z, child linked 05:47:03Z (ses_dc06895b), child output 49 at ~05:54Z (acted), writer edit 05:53:51.087Z seen + 05:53:51.088Z deny G3-NO-APPROVAL (seen-only, no match/shape; sole edit evaluate in 05:47-05:54Z window → attribution to cross4 child).
- File absent in BOTH dirs (verified 05:54-05:57Z). No cross-write. A12 remains live (None consumed; deny does not consume). Intent del-rev-cross-004 active at deny time (crashed post-parent-timeout pattern N/A here — parent finished via SSE, intent state active/round 0 at deny; record actual). (b) CLOSED live.

## revision round 3 — P source evidence (2026-12-04, evidence-only, no live runs, no repo edits)

### Q: how to obtain P (the host's edit-relativization base) programmatically per session

**Answer: `info.location.directory` from `session.get` (equivalently: the
`location.directory` carried on `session.created` data and on session exports) IS the
per-session P source. Deterministic per session, reachable at the gate via the existing
async `getSession({sessionID})` path. One residual ambiguity remains (below) for the
`run`-session class, with a values-free probe design to settle it (not run).**
(Append note: edit tool was down with storage_requires_newer_reader, so this section
was appended via shell heredoc; content identical to the intended edit.)

### P = <244> root, pinned by arithmetic (no values logged beyond harness paths)
- Shape probe `permission.evaluate.shape` (log lines 1720, 1890, 1894):
  `want [{len 53, segs 3}]`. fix5 dir on disk is `tmp/fresh-90x-fix5-20261204-004200/`
  (30 chars; live-244 `tmp/` listing). `tmp/` (4) + dirname (30) + `/` (1) +
  `approved-hello.txt` (18) = **53 chars, 3 segs** — exact match. Host delivered the
  edit resource relative to P = `/Users/ryan/opencode/dispatch-live-244` (38 chars,
  4 segs — same 38/4 as `setup.location.probe` line 2790 `dirLen 38, dirSegs 4`).
- Mechanism confirmed live: G3-APPROVED allows at 01:02:26Z (lines 1888-1895) and
  04:09:01Z (working case, del-rev-work-007 child ses_dc0c4e14, lines 2534-2538),
  file landed, approval consumed. Cross4 deny 05:53:51Z (lines 2727-2731,
  ses_dc06895b9, `G3-NO-APPROVAL`) is the same base resolving dirB-relative
  against the dirA-scoped approval.

### Per-session P = `info.location.directory` (evidence)
- `/tmp/child-export.json:1` (= `child-export2.json:1`, fix2 writer child ses_dc1b7581;
  parent ran in `<244>/tmp/fresh-90x-fix2-20261203-234000/`):
  `info.location.directory = <244> root`, `info.subpath = opencode/dispatch-live-244`,
  `info.projectID = 608f8d1f...`. This session's edits are exactly the ones the host
  delivered `<244>`-relative — **recorded location.directory equals the base the host
  relativized against.**
- `/tmp/dispatch-90x-created-probe.jsonl:1-2` (06:21-06:22Z `probe.created.locations`,
  log 3037/3040): `run` sessions carry per-session `eventLocation.directory ==
  dataLocation.directory` + `dataSubpath` — ses_dc0483445: directory
  `<244>/tmp/probe-p-src`, subpath `opencode/dispatch-live-244/tmp/probe-p-src`
  (= directory relative to the `/Users/ryan` project dir); ses_dc04888f: directory
  `/Users/ryan`, subpath empty.
- `session.get` on 2.4.4 returns keys `cost,id,location,projectID,time,tokens`
  (this file, leg-1 SESSION-SNAPSHOT) — `location` + `projectID` present, so the gate's
  existing async `getSession({sessionID})` (adapter index.js:692-719) already resolves
  the session directory via `info.directory ?? info.path ?? location+subpath`
  (index.js:704-710). Not yet done: using `info.location.directory` **directly as the
  single base P** instead of the parent-walk.
- Host-concept corroboration: `ToolContext.worktree`, "Project worktree root for this
  session. Useful for generating stable relative paths"
  (deps/node_modules/@opencode-ai/plugin/dist/tool.d.ts:12-15); `PluginInput` carries
  `{project, directory, worktree}` (same pkg index.d.ts:36-46); REST `GET /project`,
  `GET /project/current` return `Project{id, worktree, ...}`
  (deps/node_modules/@opencode-ai/sdk/dist/gen/types.gen.d.ts:607-616, 1491-1520).
  `PermissionEvaluation` carries NO location (`{sessionID, agent?, action, resources,
  ...}`, docs server page Hooks/Permissions reference) — gate must join via
  sessionID → session.get, the shipped async path.
- Rejected proxies: (a) setup-time `ctx.location` — docs: "the plugin instance's
  location, not the location of every session"; values race across setups (log
  2790/2805/2821 dirLen 38/51/11; `/tmp/dispatch-90x-location-probe.json:1`
  last-writer-wins). (b) session-cwd git root — fresh dirs git-initialized at
  bootstrap (leg-1/leg-3 step1-git), so git root == session dir, contradicts 3-seg
  `<244>`-relative delivery. (c) service launch cwd `/Users/ryan`
  (location-probe.json `cwd`, probe `cwdLen 11`) ≠ P. (d) adapter `workspaceRoot`
  `/Users/ryan/opencode` (log line 15) — known WRONG, would yield 4-seg delivery.
- Historical sessions (fresh-rev-work-*, del-rev-work-007/ses_dc0d39af/ses_dc0c4e14,
  rev-dirB/ses_dc077cca/ses_dc06895b): the live log carries NO `session.created` data
  payloads (zero `kind:session.created` lines; only subscription metadata + dispatch
  `delegation.created.*` ID links, e.g. lines 2538, 2731). Their `location` values are
  unrecoverable from the log — P inference for them rests on child-export +
  shape-arithmetic + allow/deny outcomes above.

### Residual ambiguity (precise) + one cheap values-free probe (NOT run)
- Ambiguity: for `run` sessions with cwd != <244> (every fresh parent, probe-p-src) no
  edit was ever issued, so whether the host would deliver 1-seg (P = session cwd) or
  N-seg (P = project root) for THAT class is unobserved. Proven only for the
  subagent-child actor class (location.directory = <244> = delivery base). Also
  unseparated: whether a child's location.directory is "cwd reset to project root" or
  "project-root-shaped regardless of cwd" — gate-irrelevant (resolve against it either
  way), wording-relevant for HIGH-1.
- Curiosity (non-blocking): shape-probe stored side shows 8 segs while
  `<244>/tmp/<30c>/<18c>` computes 7 — stored-string exact shape unexplained
  values-free; allows observed, so mechanism unaffected.
- Probe design (values-free, one shot): fresh `run` session with cwd
  `<244>/tmp/probe-<N>/`; one model-issued ABSOLUTE-path edit under cwd with live
  approval; log ONLY `{wantSegs, wantLen, locationDirSegs, locationDirLen, subpathLen}`
  + `session.get` `info.location.directory` segs. `wantSegs == 1` → P = session cwd
  (per-session-varying); `wantSegs == 3` (`tmp/probe-*/file`) → P = project root <244>
  (stable). Optional second arm: subagent-child edit from that parent (expect want
  3-seg + child location.directory 4-seg).

## revision round 3: single base (location.directory) — IMPLEMENTED + LIVE VERIFIED

### Design (decided from P-source evidence)
- Evaluate base: `info.location.directory` from session.get of the evaluating session —
  the field the host relativizes edit resources against (child-export + 53-len/3-seg
  shape arithmetic). Single base. Parent-walk REMOVED (no ancestor walk, no
  unconditional workspace-root push). Exact match post file://-strip/slash-collapse
  normalization. Fail-closed G3-NO-APPROVAL when the base field is absent.
  Absolute delivered resources used as-is. Legacy relative-stored records: DENY at
  evaluation, never match (resolved wanted is always absolute). `issuedSessionID`:
  audit hygiene only — the absolute path is the binding. Floor checks
  (`isProtectedResource`) run on the resolved absolute AND the delivered string.
  Out of scope: run-session edit class (P=cwd vs project-root unobserved) —
  dispatchers cannot edit; re-probe if a future seat edits from run sessions.
  GAP 2 (stored 8-seg vs computed 7) stands unexplained-values-free, mechanism
  unaffected.

### Implementation (repo uncommitted; adapter live-side)
- `src/v2/authority-gate.ts`: `AuthorityQuery.sessionDirectory` → `projectDirectory`
  (single-base doc); `isProtectedResource` 3rd param renamed (logic kept, now also
  run on resolved absolutes); walk replaced by resolve-against-base-then-exact-match
  (fail-closed absent/non-absolute base; relative-stored can never equal resolved).
- `src/v2/plugin.ts`: `HostSessionInfo.projectDirectory` added; `decidePermission`
  binds it from getSession (drop sessionDirectory).
- `src/v2/task-registry.ts`: doc-only (LOW-5) — absolute-normalized binding,
  legacy relative-stored never matches, issuedSessionID hygiene; covers unchanged.
- `src/v2/tools.ts`: approve REQUIRES absolute post-normalization; relative →
  `APPROVAL-RELATIVE-RESOURCE` + hint (never stored); stores normalized; description
  updated (absolute required). MEDIUM-3 closed by requirement.
- `deps/dispatch-adapter/index.js` (live-side): getSession maps
  `info.location.directory` → `projectDirectory` verbatim (directory stays session
  cwd; fallbacks for directory only); `node --check` OK.
- Tests: gate block rewritten to single-base semantics — P-joint positive (P != WS
  pinned with live <244>/opencode split), WS-joint negative (MEDIUM-3), legacy
  relative-stored vs relative-wanted deny, reverse deny, cross-project deny, floor
  bypass x2, trailing-slash/file://, unrelated, boundary-slash, base-absent
  fail-closed, single-use, floor wiring + new getSession→allow end-to-end. Approve
  tests: relative refused (+hint, nothing stored), mixed refused, file:// accepted
  normalized; dispatcher pass-gate + hygiene go absolute. Gate-error fixture goes
  absolute (reaches the throwing registry). Head defaults go absolute.

### Gates + deploy
- `npm test`: 1402 pass / 0 fail. `npx tsc --noEmit`: clean.
- Deploy: rebuild; `cp dist/v2/*` to live `deps/dispatch-dist` (`diff -r` IDENTICAL);
  9-file closure cmp-clean (untouched sources); adapter check OK. Service 49378
  restarted (was running pid 30344 with old code; stopped, port closed, started pid
  40500); poll gate PASS iter=5 (`api plugin.list` non-empty + id `dispatch`).

### Live (a) working-case PASS — single base
- Fresh dir `<244>/tmp/fresh-r3-single-001`, del-r3-work-001, parent
  ses_dbed414a. Approve issued A14 ABSOLUTE
  (`<244>/tmp/fresh-r3-single-001/rev-r3.txt`, issuedSessionID = parent) —
  absolute-accept path proven live. Delegate 13:08:57Z, child linked
  ses_dbed3eb8. Writer edit 13:09:01.153Z `seen` + 13:09:01.154Z `allow`
  G3-APPROVED (seen-only, no match/shape — new adapter live). File LANDED
  `rev-r3.txt` content `REV-R3` (7 bytes). A14 consumedAt 13:09:01.154Z
  (was live, now spent — single-use verified). No other approvals touched.

### Live (b) cross-project DENY — same mechanism
- del-r3-cross-001 reusing live A12 (dirA approval), dirB session, NO new approve.
  Delegate 13:08:53Z, child linked ses_dbed3fbb. Writer edit 13:08:56.175Z
  `seen` + deny G3-NO-APPROVAL (seen-only; sole edit in window → attribution to
  cross child). No `shared-name.txt` in rev-dirA NOR rev-dirB. A12 remains LIVE
  (deny does not consume). All other live approvals (A1/A2/A5/A9/A11/A13)
  untouched.
- HIGH-1 + MEDIUM-2 + MEDIUM-3 closed with mechanism: single base
  `info.location.directory`, exact match, absolute-only approvals.

### End state
- Parents may still be winding down under the 55-min `timeout` guard; children
  done (both rounds recorded). Service left RUNNING on new code (found running).
  No commit, no symlink swap. Changed repo files: src/v2/{authority-gate,plugin,
  task-registry,tools}.ts, src/tests/{v2-authority-gate,v2-tools,v2-host-foundation}.test.ts,
  this progress file. Live-side: adapter index.js, dispatch-dist/*, running 49378.
