# EARLY-4MW3-RUN7B-G4-CONTINUATION — cross-parent continuation, background, parallel, cost roll-up (G4 pass 2)

Ticket: dispatch-4mw.10 (in_progress, claimed). ONE serve launch (50984, pid 90027, `GET / http=200`); THREE driven turns (budget was 5). Stub restarted once for the new canned cases (87829 → 90018, +33/-0, re-recorded; backup base/tmp/stub-server-run7b-backup.js). Profile containment-4mw3-g3.sb, zero amendments (g2.sb/g3.sb identical; spot check: sandboxed sentinel read denied `Operation not permitted`). Config decision: kept config-A shape (g2-probe pair; native subagent is host-native). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g4-drive7b.log, serve log evidence/g4-serve7b.log, driver harness/g3/drive-run7b.sh.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`.
- Fixture markers intact: hello.txt `G2 fixture read target...`, deny-target.txt `G2 deny-marker target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (`000000`), `http=200` post-launch, `[000000]` CLOSED post-teardown. Stub 90018 kept live post-teardown.
- `api/plugin http=200`; `api/session` list `http=200` throughout; sessions-pre count 44, prior child `ses_ec95b34bbffe0TddRB1umvBVHy` present pre-run.
- Prior child msg-before: 910 bytes, 3 messages `[idle, assistant, user]` (same shape as RUN7A §3).

## 2. Stub cases (+33/-0)

Hard-coded prior-child ID in the X case (no file templating this pass). Ordering: X/BG/PAR dispatch branches precede A2/A; D1/D2/B/C child branches precede A (D1/D2 disjoint suffixes, no prefix collision).

- `G4-DISPATCH-X` → `callPlan("subagent", {agent:"general", description:"G4 continuation probe", prompt:"G4-CHILD-B", sessionID:"ses_ec95b34bbffe0TddRB1umvBVHy"})`, finish `tool_calls`.
- `G4-CHILD-B` → text `G4-CHILD-B-REPLY: continuation turn`, finish `stop`.
- `G4-DISPATCH-BG` → `callPlan("subagent", {agent:"general", description:"G4 background probe", prompt:"G4-CHILD-C", background:true})`, finish `tool_calls`.
- `G4-CHILD-C` → text `G4-CHILD-C-REPLY: background turn`, finish `stop`.
- `G4-DISPATCH-PAR` → ONE response with TWO tool calls: `[{index:0, id:call_g4d1_*, name:"subagent", args:{agent:"general", description:"G4 parallel probe 1", prompt:"G4-CHILD-D1"}}, {index:1, id:call_g4d2_*, name:"subagent", args:{...prompt:"G4-CHILD-D2"}}]`, finish `tool_calls`.
- `G4-CHILD-D1` → text `G4-CHILD-D1-REPLY: parallel turn 1`; `G4-CHILD-D2` → text `G4-CHILD-D2-REPLY: parallel turn 2`.

## 3. Turn 1: G4-DISPATCH-X (exit 0, 4 lines, 1783 bytes) — cross-parent continuation REJECTED

New parent `ses_ec94ee360ffeiJbbZPID3g6UMw`; prior child `ses_ec95b34bbffe0TddRB1umvBVHy` untouched (msg 910 bytes before and after, 3 messages, no `G4-CHILD-B` stub request logged — rejected pre-touch). Verbatim (4 JSONL lines):

```
{"type":"step_start",...,"sessionID":"ses_ec94ee360ffeiJbbZPID3g6UMw",...}
{"type":"tool_use",...,"sessionID":"ses_ec94ee360ffeiJbbZPID3g6UMw",...,"tool":"subagent","state":{"status":"error","input":{"agent":"general","description":"G4 continuation probe","prompt":"G4-CHILD-B","sessionID":"ses_ec95b34bbffe0TddRB1umvBVHy"},"error":"Session ses_ec95b34bbffe0TddRB1umvBVHy is not a child of the current session",...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"text",...,"text":"G2-SECOND-TURN-OK: fixture tool round-trip complete.",...}
```

Full lines in base/tmp/turn-g4x.json. Parent message record (4 msgs: user, tool-error assistant, second-turn text, idle); error detail in message store: `{"type":"tool.execution","message":"Session ses_ec95b34bbffe0TddRB1umvBVHy is not a child of the current session"}`. Parent state: no `parentID`/`agent`/`title`, tokens 30/15, cost 0.

Verdict (F5-DS-04 fresh-id restart input): REJECTED. The same-parent constraint holds across runs: a fresh `run` mints a new parent that does not own the prior child, so even the TRUE child ID is rejected. Continuation requires driving the second subagent call from inside the owning parent session.

## 4. Turn 2: G4-DISPATCH-BG (exit 0, 4 lines, 2588 bytes) — background returns immediately, child completes, synthetic notification

Run session (true parent) `ses_ec94ee257ffeMyupisRrP0qNGU`; background child `ses_ec94ee233ffeyl2ICCDhMbhn2A` (drive-log `parentBG=` mislabels the sorted-first child ID; true parent identified by absence of `parentID`). Verbatim run output (4 lines; no `G4-CHILD-C-REPLY` in-run):

```
{"type":"step_start",...,"sessionID":"ses_ec94ee257ffeMyupisRrP0qNGU",...}
{"type":"tool_use",...,"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 background probe","prompt":"G4-CHILD-C","background":true},"output":"The subagent is working in the background (sessionID: ses_ec94ee233ffeyl2ICCDhMbhn2A). You will be notified automatically when it finishes.\nDO NOT sleep, poll for progress, ask the subagent for status, or duplicate this subagent's work; avoid working with the same files or topics it is using.\nWork on non-overlapping tasks, or briefly tell the user what you launched and end your response.",...,"metadata":{"metadata":{"sessionID":"ses_ec94ee233ffeyl2ICCDhMbhn2A","status":"running",...}},...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"text",...,"text":"G2-SECOND-TURN-OK: fixture tool round-trip complete.",...}
```

Notification semantics verbatim (F5 recovery/rollover input): the call returns IMMEDIATELY with `status:"running"` and the notice text above (`You will be notified automatically when it finishes. DO NOT sleep, poll...`). The completion arrives POST-RUN as a `type:"synthetic"` message in the parent's message history (observed +5s poll):

```
{"type":"synthetic","metadata":{"source":"subagent","childID":"ses_ec94ee233ffeyl2ICCDhMbhn2A","agent":"General","state":"completed"},"text":"<subagent sessionID=\"ses_ec94ee233ffeyl2ICCDhMbhn2A\" state=\"completed\" description=\"G4 background probe\">\nG4-CHILD-C-REPLY: background turn\n</subagent>",...}
```

Child completion CONFIRMED via API: child state `succeeded`, `agent:"general"`, `title:"G4 background probe"`, `parentID`→parent, tokens 10/5; child messages 3 `[idle, assistant(G4-CHILD-C-REPLY), user("You are a subagent spawned by another session.\nG4-CHILD-C")]`; stub log shows the child's own request `n=7`. No event object in run JSONL — the run stream carries no completion; the synthetic message is the delivery channel.

## 5. Turn 3: G4-DISPATCH-PAR (exit 0, 5 lines, 3075 bytes) — both spawn, both complete, both reach parent

True parent `ses_ec94ecd1bffedBcpsRKiSf1RNx` (drive-log `parentPAR=` mislabels child D2; corrected via `parentID` absence); children `ses_ec94eccfcffeHtvBeFK0EBD6Bw` (D1) and `ses_ec94eccfbffebk5H4X8eoxF0Qb` (D2). Verbatim (5 lines: step_start, 2× tool_use, step_finish, text):

```
{"type":"step_start",...,"sessionID":"ses_ec94ecd1bffedBcpsRKiSf1RNx",...}
{"type":"tool_use",...,"id":"call_g4d1_11","tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 parallel probe 1","prompt":"G4-CHILD-D1"},"output":"<subagent sessionID=\"ses_ec94eccfcffeHtvBeFK0EBD6Bw\" state=\"completed\">\nG4-CHILD-D1-REPLY: parallel turn 1\n</subagent>",...}}
{"type":"tool_use",...,"id":"call_g4d2_11","tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 parallel probe 2","prompt":"G4-CHILD-D2"},"output":"<subagent sessionID=\"ses_ec94eccfbffebk5H4X8eoxF0Qb\" state=\"completed\">\nG4-CHILD-D2-REPLY: parallel turn 2\n</subagent>",...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"text",...,"text":"G2-SECOND-TURN-OK: fixture tool round-trip complete.",...}
```

Both children `succeeded` via API, each 3 messages with its reply text, each `parentID`→parent, `agent:"general"`, titles `G4 parallel probe 1/2`; stub log shows both child requests (`n=12` D1, `n=13` D2, native framing prefix). Parent message record carries BOTH tool results in ONE assistant message (two `content[type=tool]` entries). Verdict: parallel spawn FAN-OUT and FAN-IN both confirmed in a single response.

## 6. Cost roll-up (F7 cost-attribution input): no clean additive claim

Fields observed: session `cost` (always 0 under stub — unpriced provider), session/message/step `tokens:{input, output, reasoning:0, cache:{read:0,write:0}}`; no ledger/event with child-spend linkage.

```
X-parent ses_ec94ee360... (rejected, no child work): tokens 30/15, cost 0
BG-true-parent ses_ec94ee257... (1 child 10/5): tokens 50/25, cost 0
BG-child ses_ec94ee233...: tokens 10/5, cost 0
PAR-true-parent ses_ec94ecd1b... (2 children 10/5 each): tokens 30/15, cost 0
PAR-child D1/D2: tokens 10/5 each, cost 0
RUN7A-parent (1 child): tokens 30/15 (reference)
```

Parent tokens do NOT consistently equal own-calls + children (X rejected yet 30/15; BG 50/25 vs PAR 30/15 with more children). Do NOT claim roll-up PASS. F7 needs a priced-provider probe with a dedicated ledger check; stub `cost:0` everywhere cannot evidence attribution.

## 7. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 90027 only (stub lines removed from manifest pre-stop, re-appended post-stop); post-port CLOSED-ok; post-stub live (90018); fixtures untouched (inv 636→671 files = own g4b-*/turn/state/message artifacts + db/log growth).
- Redaction-check: leakcount 0 on all 18 files (serve/drive logs, all three turn json+stderr, sessions pre/afterX/afterBG/afterPAR, parentX/BG/PAR markers, inv-before/after, processes.manifest). Password length 32 only, never the value. No production paths touched.
