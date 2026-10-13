# EARLY-4MW3-RUN7C-G4-SAMEPARENT — same-parent sessionID continuation (G4 pass 3)

Ticket: dispatch-4mw.10 (in_progress, claimed). ONE serve launch (50984, pid 91687, `GET / http=200`); ONE driven multi-step turn (budget was 3). Stub restarted once for the stateful A2 edit (90018 → 91597, +22/-0/-6 net, re-recorded; backup base/tmp/stub-server-run7c-backup.js). Profile containment-4mw3-g3.sb, zero amendments (g2.sb/g3.sb identical; spot check: sandboxed sentinel read denied `Operation not permitted`). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g4-drive7c.log, serve log evidence/g4-serve7c.log, driver harness/g3/drive-run7c.sh.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`.
- Fixture markers intact: hello.txt `G2 fixture read target...`, deny-target.txt `G2 deny-marker target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (`000000`), `http=200` post-launch, `[000000]` CLOSED post-teardown. Stub 91597 kept live post-teardown.
- `api/plugin http=200`; `api/session` list `http=200`; sessions-pre count 44+ (inv 674→682 files = own g4c-*/turn/state/message artifacts + db/log growth).

## 2. Stub edit (+22/-6): G4-DISPATCH-A2 STATEFUL

Stale static-file templating (`g4-childid.txt`, holding a foreign parent ID) removed. Exact mechanism, as observed in the stub's own requests (request-log lines `a2-continue n=4`, `a2-child n=5`):

- The PARENT's follow-up request (tool messages present, last user text still `G4-DISPATCH-A2...`) carries the spawn tool result `<subagent sessionID="ses_...">G4-CHILD-A-REPLY...`. The stub regex-extracts the first `/ses_[A-Za-z0-9]+/` from the concatenated tool-message content and returns a second subagent callPlan `{prompt:"G4-CHILD-A-CONT", sessionID:<extracted>}`. Logged: `a2-continue n=4 sid=ses_ec9440d1bffeosRupVKw1XTqJs` (== the spawned child).
- Correction to the pass-3 brief: the CHILD's own prompt request does NOT reveal its sessionID — `a2-child n=5 roles=[system,user,assistant,user] hasSes=false`. The sessionID reaches the stub only via the parent follow-up's tool result.
- Termination: once tool content contains `G4-CHILD-A-CONT-REPLY`, the stub returns plain `G2-SECOND-TURN-OK` text (no loop). New child branch `G4-CHILD-A-CONT` (ordered before the `G4-CHILD-A` prefix branch) replies `G4-CHILD-A-CONT-REPLY: continuation turn`.

## 3. Turn 1: G4-DISPATCH-A2 (exit 0, 7 lines, 3862 bytes) — continuation ACCEPTED

Parent `ses_ec9440d6effe49SlSXi2Yatgu2`, child `ses_ec9440d1bffeosRupVKw1XTqJs` (`parentID`→parent, `agent:"general"`, `title:"G4 probe A"`, `succeeded`). Verbatim run JSONL (7 lines: step_start, tool_use, step_finish, step_start, tool_use, step_finish, text):

```
{"type":"step_start",...,"sessionID":"ses_ec9440d6effe49SlSXi2Yatgu2",...}
{"type":"tool_use",...,"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 probe A","prompt":"G4-CHILD-A","background":false},"output":"<subagent sessionID=\"ses_ec9440d1bffeosRupVKw1XTqJs\" state=\"completed\">\nG4-CHILD-A-REPLY: general seat report\n</subagent>",...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"step_start",...,"sessionID":"ses_ec9440d6effe49SlSXi2Yatgu2",...}
{"type":"tool_use",...,"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 continuation probe","prompt":"G4-CHILD-A-CONT","background":false,"sessionID":"ses_ec9440d1bffeosRupVKw1XTqJs"},"output":"<subagent sessionID=\"ses_ec9440d1bffeosRupVKw1XTqJs\" state=\"completed\">\nG4-CHILD-A-CONT-REPLY: continuation turn\n</subagent>",...}}
{"type":"step_finish",...,"reason":"tool-calls",...}
{"type":"text",...,"text":"G2-SECOND-TURN-OK: fixture tool round-trip complete.",...}
```

Full lines in base/tmp/turn-g4a2.json. Zero `not a child of the current session` errors; 2 subagent calls, both `completed`.

Child message count GREW 3 → 6 (same-parent continuation evidence). After-messages (oldest→newest): user(`You are a subagent spawned by another session.\nG4-CHILD-A`), assistant(`G4-CHILD-A-REPLY: general seat report`), idle, user(`G4-CHILD-A-CONT`), assistant(`G4-CHILD-A-CONT-REPLY: continuation turn`), idle. Child tokens 20/10 (two 10/5 stub turns), 1534-byte message record. Parent messages 5 (user prompt, two tool-call assistants, final text, idle); parent final text verbatim: `G2-SECOND-TURN-OK: fixture tool round-trip complete.` Parent tokens 40/20, cost 0.

## 4. Continuation verdict (F5-DS-04 owning-parent input)

PASS. The RUN7B rejection (`is not a child of the current session` from a fresh non-owning parent) is complemented: the SAME parent session that spawned the child re-invokes it with that childID and the server completes it (`status:"completed"`, child record grows, reply reaches parent context). Continuation rule confirmed both directions: cross-parent rejected, same-parent accepted.

## 5. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 91687 only (stub lines removed from manifest pre-stop, re-appended post-stop); post-port CLOSED-ok; post-stub live (91597); fixtures untouched.
- Redaction-check: leakcount 0 on all 13 files (serve/drive logs, turn json+stderr, sessions pre/after, both state+message pairs, inv-before/after, processes.manifest). Password length 32 only, never the value. No production paths touched. No src/, docs/features/, or spec changes; no paid calls.
