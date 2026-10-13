# EARLY-4MW3-RUN7A-G4-SESSIONS — native subagent spawn, linkage, sessionID continuation (G4 pass 1)

Ticket: dispatch-4mw.10 (in_progress, claimed). ONE serve launch (50984, pid 87838, `GET / http=200`); TWO driven turns (budget was 4). Stub restarted once for the new canned cases (81194 → 87829, +16/-0, re-recorded). Profile containment-4mw3-g3.sb, zero amendments (g2.sb/cmp identical; spot check: sandboxed sentinel read denied `Operation not permitted`). Config decision: kept config-A shape (g2-probe pair; native subagent is host-native, no plugin needed). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g4-drive7a.log, serve log evidence/g4-serve7a.log, driver harness/g3/drive-run7a.sh.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`.
- Fixture markers intact: hello.txt `G2 fixture read target...`, deny-target.txt `G2 deny-marker target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (000), `http=200` post-launch, `[000000]` CLOSED post-teardown. Stub 87829 kept live post-teardown.
- `api/plugin.list http=200`; `api/session` list/enumeration `http=200` throughout; opportunistic `GET /api/session/{id}/message http=200` (newly observed working route, not prior spec).

## 2. Stub cases (+16/-0, backup base/tmp/stub-server-run7a-backup.js)

Ordering note: the A2 branch precedes A (A2's marker contains A's as prefix); child branch is disjoint. Templating mechanism: synchronous `fs.readFileSync(".../base/tmp/g4-childid.txt","utf8").trim()` at request time; `sessionID` attached only if `/^ses_/` matches, else the plain spawn call is sent (mechanism proven: turn 2's tool input carried the file's exact content — see §4).

- `G4-DISPATCH-A` → `callPlan("subagent", {agent:"general", description:"G4 probe A", prompt:"G4-CHILD-A", background:false})`, finish `tool_calls`.
- `G4-CHILD-A` → text `G4-CHILD-A-REPLY: general seat report`, finish `stop`.
- `G4-DISPATCH-A2` → same subagent call PLUS interpolated `sessionID` from g4-childid.txt.

## 3. Turn 1: G4-DISPATCH-A (exit 0, 4 JSONL lines, 2044 bytes)

Child spawn CONFIRMED. The run session is the PARENT `ses_ec95b350bffe2MDn6aypR4PIA8`; the spawned CHILD is `ses_ec95b34bbffe0TddRB1umvBVHy` (from the tool result's `metadata.sessionID`). The child's result DID reach the parent's context (tool state `output` + `content`, and the run JSONL below). Verbatim:

```
{"type":"step_start",...,"sessionID":"ses_ec95b350bffe2MDn6aypR4PIA8",...}
{"type":"tool_use",...,"sessionID":"ses_ec95b350bffe2MDn6aypR4PIA8",...,"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 probe A","prompt":"G4-CHILD-A","background":false},"output":"<subagent sessionID=\"ses_ec95b34bbffe0TddRB1umvBVHy\" state=\"completed\">\nG4-CHILD-A-REPLY: general seat report\n</subagent>",...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"text",...,"text":"G2-SECOND-TURN-OK: fixture tool round-trip complete.",...}
```

Subagent result shape (completed): keys `[content, input, metadata, providerCall, providerResult, rawInput, status, time]`; `metadata={sessionID, status:"completed", truncated:false}`; `content=[{type:"text", text:"<subagent sessionID=... state=...>..."}]`. Full lines in base/tmp/turn-g4a.json.

Child drove its own prompt to the stub (stub request log): user text `You are a subagent spawned by another session.\nG4-CHILD-A` (native framing prefix observed). Child messages after1 = 3 `[idle, assistant, user]` (910 bytes); the assistant message carries `agent:"general"`, the reply text, tokens 10/5. Parent messages after1 = 4 `[idle, assistant, assistant, user]` (user prompt, tool-call with completed child result, second-turn text, idle).

## 4. Turn 2: G4-DISPATCH-A2 (exit 0, 4 lines, 1801 bytes) — continuation REJECTED

Driver error (recorded, not hidden): the drive script's child heuristic picked the sorted-first sessionID, writing the PARENT's ID (`ses_ec95b350b...`) to g4-childid.txt instead of the child's. Turn 2 therefore passed a parent ID as `sessionID`. The stub templating worked exactly as designed (tool input contains `"sessionID":"ses_ec95b350bffe2MDn6aypR4PIA8"`); the SERVER rejected it. Verbatim tool result:

```
..."tool":"subagent","state":{"status":"error","input":{"agent":"general","description":"G4 probe A","prompt":"G4-CHILD-A","background":false,"sessionID":"ses_ec95b350bffe2MDn6aypR4PIA8"},"error":"Session ses_ec95b350bffe2MDn6aypR4PIA8 is not a child of the current session",...}
```

Continuation evidence: (a) the server validates `sessionID` against a parent-child relation and names the check (`is not a child of the current session`); (b) the true child (`ses_ec95b34bb...`) is byte-identical before/after turn 2 (3 messages, same IDs, state `updated` unchanged) — rejected pre-touch; (c) correct-ID continuation is UNTESTED: each `run` mints a fresh parent (`ses_ec95b2e8...`), which is not the child's owner, so the same check would reject even the true child ID from a new run session. Follow-up must drive the second subagent call from INSIDE the owning parent session (same-session second prompt or session message route), within a fresh single-launch budget. No PASS claimed on continuation.

## 5. Linkage verdict (F5 binding-design input)

Linkage lives as a field ON THE CHILD. Exact observed shapes:

- Child `GET /api/session/ses_ec95b34bb...`: `{"id":"ses_ec95b34bb...","parentID":"ses_ec95b350b...","projectID":"cc1d2b...","agent":"general","cost":0,"tokens":{"input":10,"output":5,...},"outcome":"succeeded","time":{...},"title":"G4 probe A","location":{"directory":".../base/workspace"}}`. `agent` = the tool's `agent` param; `title` = the tool's `description` param.
- Parent `GET /api/session/ses_ec95b350b...`: NO `parentID`, NO `agent`, NO `title` (only id/projectID/cost/tokens/outcome/time/location). Parent2 identical in shape.
- Census over the full 44-session list after both turns: exactly 1 `parentID` occurrence (the child) and 1 `"agent"` occurrence (the child); ZERO `children` fields anywhere (list, all states, all message payloads). The parent carries no child pointer — linkage is child→parent only, plus the tool-result `metadata.sessionID` returned to the requesting session at spawn time.
- Side observation (not a claim): parent tokens 30/15 = child's 10/5 + two 10/5 stub calls — consistent with child spend rolling up to the parent; needs a dedicated cost-ledger probe.

## 6. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 87838 only (stub lines removed from manifest pre-stop, re-appended post-stop); post-port CLOSED-ok; post-stub live (87829); fixtures untouched (no workspace writes; inv 447→634 files = own g4-*/turn/state/message artifacts + db/log growth).
- Redaction-check: leakcount 0 on all 15 files (serve/drive logs, both turn json+stderr, sessions pre/after1/after2, childid/parent1/parent2, inv-before/after, processes.manifest). Password length 32 only, never the value. No production paths touched.
