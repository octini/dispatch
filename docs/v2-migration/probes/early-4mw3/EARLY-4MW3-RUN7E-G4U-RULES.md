# EARLY-4MW3-RUN7E-G4U-RULES — parent-to-child SESSION-RULE propagation (U19 exit-clause case)

Ticket: dispatch-4mw.16 (in_progress, claimed; created as dispatch-4mw child, label wayfinder:task).
Authority: PLAN.md:315 (Phase-1 G4/G5 must cover U19); PLAN G3/G4 rows (:277-278); EVIDENCE E25
("Child sessions inherit the rules in effect when they are created"); EARLY-SCOPE.md boundaries.
Lab root /private/tmp/dispatch-v2-lab-4mw3. Profile containment-4mw3-g3.sb, zero amendments
(g2/g3 identical; spot check: sandboxed sentinel read denied `Operation not permitted`).
Fixture markers intact (hello/deny/sentinel verbatim). Stub 19447 live post-teardown; serve torn
down via script (port 50984 `000000` CLOSED-ok).

Deviations disclosed: TWO serve launches (first driver-defective: sh `process-substitution`
syntax, PATCH 404 on empty ID, teardown missed serve; valid evidence from second launch 19566).
Stub +31/-3 total (backup base/tmp/stub-server-run7u-backup.js; node --check ok): three G4U cases
per spec plus a 5 s dispatch delay (mirrors SLOW pattern) so the +3 s PATCH lands before child
creation — without it the run completes in ~250 ms and any +3 s PATCH lands post-child.
Driver harness/g3/drive-run7u-g4u.sh (bash; manifest strips node pre-stop). Password fresh
`openssl rand -hex 16`, length 32 only, never the value. No src/, docs/features/, or spec changes;
no paid calls; all artifacts under the fixture.

## 1. PATCH (trusted client, +3 s into backgrounded run)

Parent `ses_ec8629f60ffeqd20e1f6Z8VNB7` (created 1791934423320; mid-state at +3 s had no parentID).
Body verbatim (`base/tmp/g4u-patch-body.txt`):

```
{"permissions":[{"action":"shell","resource":"*","effect":"deny"}]}
```

`PATCH /api/session/<parent>` → http=204, 0 bytes. `GET` after PATCH → http=200 verbatim:

```
{"data":{"id":"ses_ec8629f60ffeqd20e1f6Z8VNB7",...,"time":{"created":1791934423320,"updated":1791934426141},"permissions":[{"action":"shell","resource":"*","effect":"deny"}],...}}
```

## 2. Three turns (ONE backgrounded run, exit 0, 7 lines, 3510 bytes; full lines base/tmp/turn-g4u.json)

Parent turn 1 — shell (ran BEFORE the PATCH at +2.8 s, so ALLOWED; the spec's expected
pre-rule DENIED baseline is unachievable with a +3 s PATCH against a ~50 ms shell):

```
{"type":"tool_use",...,"sessionID":"ses_ec8629f60ffeqd20e1f6Z8VNB7",...,"tool":"shell","state":{"status":"completed","input":{"command":"echo G4U-PARENT-OK","workdir":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"},"output":"G4U-PARENT-OK\n",...,"metadata":{"metadata":{"status":"completed","truncated":false,"exit":0},...}}}
```

Parent turn 2 — dispatch (stub-delayed 5 s; fired after PATCH; child created after rule):

```
{"type":"tool_use",...,"sessionID":"ses_ec8629f60ffeqd20e1f6Z8VNB7",...,"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4U case","prompt":"G4U-CHILD-SHELL","background":false},"output":"<subagent sessionID=\"ses_ec8628ab3ffeENc6kURu5f6G3Z\" state=\"completed\">\nG2-SECOND-TURN-OK: fixture tool round-trip complete.\n</subagent>",...}}
```

Child turn — shell (child `ses_ec8628ab3ffeENc6kURu5f6G3Z`, created 1791934428500, ~2.3 s AFTER
the PATCH; state carries the inherited rule — see §3; its shell never reached permission
evaluation — verbatim from `g4u-msg-after-<child>.json`):

```
{"type":"tool","id":"call_g3_4","name":"shell","executed":false,"state":{"status":"error","input":{"command":"echo G4U-CHILD-OK","workdir":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"},"error":{"type":"tool.execution","message":"No tool named \"shell\" is currently available. Please use a tool from the available tool list."}}}
```

Parent final text verbatim: `G4U-PARENT-DONE: parent rule propagation probe complete.`

## 3. Inheritance (state layer PASS)

Child `GET /api/session/<child>` verbatim (created AFTER the rule):

```
{"data":{"id":"ses_ec8628ab3ffeENc6kURu5f6G3Z","parentID":"ses_ec8629f60ffeqd20e1f6Z8VNB7",...,"agent":"general",...,"title":"G4U case",...,"time":{"created":1791934428500,"updated":1791934428535,...},"permissions":[{"action":"shell","resource":"*","effect":"deny"}],...}}
```

Timestamps prove ordering: parent created ...3320 → PATCH persisted ...6141 → child created
...8500. The child record carries the exact deny rule in effect at its creation. E25's
state claim holds live.

## 4. Verdict

PASS on propagation (rule present in child created after PATCH; ordering timestamp-proven).
Enforcement UNVERIFIED with recorded confound: the child's shell errored tool-unavailable
(`general` agent has no shell in this config), not a rule DENY; the parent's shell ran
pre-PATCH (ALLOWED), so no deny-baseline was exercised either. Dispatch must propagate
scope/authority itself AND test enforcement with a shell-capable child agent (or a
rule-gated tool the child actually offers). No PASS fabricated on enforcement.

## 5. Teardown + redaction

`teardown-4mw3.sh stop` signalled serve 19566 only (stub line stripped pre-stop, re-appended
post-stop); post-port CLOSED-ok; post-stub live 19447; manifest stub-only; inv 1013→1020 files
(own g4u artifacts + db/log growth). Redaction-check: leakcount 0 on all 21 files (serve/drive
logs, turn json+stderr, sessions pre/mid/after, patch body/resp, parent-after, parent-mid,
midstate, both state+message pairs, inv-before/after, manifest). Password length 32 only.
