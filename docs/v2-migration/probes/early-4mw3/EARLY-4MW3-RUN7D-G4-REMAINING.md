# EARLY-4MW3-RUN7D-G4-REMAINING — metadata equality, service-restart survival, cancel race (G4 pass 4)

Ticket: dispatch-17p (in_progress, claimed; created as the dispatch-4mw.12 equivalent — numeric-suffix IDs are auto-assigned in this DB, parent-child linked to dispatch-4mw, label wayfinder:task). Map note appended to dispatch-4mw: dispatch-4mw.10's close covered spawn/linkage/continuation/background/parallel/cost legs; the remaining three G4-row legs run here. G4 row read in full (PLAN.md:278): "Actual sessionID continuation, metadata equality, foreground/background completion, service restart, cancel race". ONE serve launch on reserved 50984 (pid 96436, `GET / http=200`) plus one leg-mandated restart relaunch inside turn 3 (pid 96662); FOUR driven turns (budget was 4). Stub restarted once for the new canned cases (94864 → 96427, +25/-0, re-recorded; backup base/tmp/stub-server-run7d-backup.js). Profile containment-4mw3-g3.sb, zero amendments (g2.sb/g3.sb identical; spot check: sandboxed sentinel read denied `Operation not permitted`). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g4-drive7d.log, serve log evidence/g4-serve7d.log, driver harness/g3/drive-run7d.sh.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}` (pre pid 94864, post pid 96427).
- Fixture markers intact: hello.txt `G2 fixture read target...`, deny-target.txt `G2 deny-marker target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (`000000`), `http=200` post-launch, `[000000]` CLOSED post-teardown. Stub 96427 kept live post-teardown.
- `api/plugin http=200`; `api/session` list `http=200` throughout; sessions-pre count 50 (inv 710→742 files = own g4d-*/turn/state/message artifacts + db/log growth).
- Cancel-endpoint design input from API-index grep (/private/tmp/oc-v2-api.html): no session "cancel" route exists. Session stop is `POST /api/session/{sessionID}/interrupt` ("Interrupt active execution owned by this OpenCode process. Returns interrupted=true when an active execution was interrupted and false for the idle no-op. When resume=true, execution resumes..."). Cancel verbs exist only for inbox/form/oauth/command. The interrupt endpoint was used as the trusted-client cancel path.

## 2. Stub cases (+25/-0)

Ordering: BG-SLOW precedes BG (prefix), META-BAD precedes META (prefix); child SLOW/M precede D1 (disjoint, defensive).

- `G4-META` → `callPlan("subagent", {agent:"general", model:"g2stub/stub", description:"G4 meta probe", prompt:"G4-CHILD-M", background:false})`, finish `tool_calls`.
- `G4-CHILD-M` → text `G4-CHILD-M-REPLY: meta probe`, finish `stop`.
- `G4-META-BAD` → `callPlan("subagent", {agent:"nonexistent-agent-xyz", description:"G4 meta bad probe", prompt:"G4-CHILD-N", background:false})` (no N-child branch; error expected pre-touch).
- `G4-DISPATCH-BG-SLOW` → `callPlan("subagent", {agent:"general", description:"G4 slow background probe", prompt:"G4-CHILD-SLOW", background:false})`.
- `G4-CHILD-SLOW` → delayed `setTimeout 20000` then `G4-CHILD-SLOW-REPLY: slow turn` (logs `slow-start` at request, `slow-end` at fire, early `return`).
- `G4-DISPATCH-BG` pre-existed (background:true, `G4-CHILD-C`).

## 3. Turn 1: G4-META (exit 0, 4 lines, 2080 bytes) — metadata EQUAL

Parent `ses_ec91d8e69ffepmk04Zpx53B0lx`, child `ses_ec91d8e11ffegEzKLsAclLnPJb`. Tool input verbatim:

```
"tool":"subagent","state":{"status":"completed","input":{"agent":"general","model":"g2stub/stub","description":"G4 meta probe","prompt":"G4-CHILD-M","background":false}
```

Child session record verbatim (`GET /api/session/<child>`):

```
{"data":{"id":"ses_ec91d8e11ffegEzKLsAclLnPJb","parentID":"ses_ec91d8e69ffepmk04Zpx53B0lx",...,"agent":"general","model":{"id":"stub","providerID":"g2stub","variant":"default"},"cost":0,...,"outcome":"succeeded",...,"title":"G4 meta probe",...}}
```

Parent record carries no `parentID`/`agent`/`model`/`title`. Storage layer (`session_v2` while serve live):

```
ses_ec91d8e11ffegEzKLsAclLnPJb|ses_ec91d8e69ffepmk04Zpx53B0lx|general|{"id":"stub","providerID":"g2stub"}|G4 meta probe
ses_ec91d8e69ffepmk04Zpx53B0lx||||
```

Verdict (F7 enforcement input): PASS. The child's `agent` equals the call's `agent`; the `model` param reaches the child as a resolved triple (API `variant:"default"`; DB stores id+providerID). (The drive-log `db-rows-afterMETA` line is empty — a script quoting defect, superseded by the direct query above.)

## 4. Turn 2: G4-META-BAD (exit 0, 4 lines, 1709 bytes) — bad agent FAILS CLOSED

Tool result verbatim:

```
"tool":"subagent","state":{"status":"error","input":{"agent":"nonexistent-agent-xyz","description":"G4 meta bad probe","prompt":"G4-CHILD-N","background":false},"error":"Unknown agent: nonexistent-agent-xyz","metadata":{"providerCall":{"executed":false},"providerResult":{"executed":false},...}}
```

Only the run parent (`ses_ec91d8c75ffeJiiGDeYNjr7Uh5`, empty agent/title) was minted — no child session. Turn still completed with second-turn text. Verdict: PASS. Unknown agent is rejected pre-touch (`executed:false`), fail-closed, no orphan session.

## 5. Turn 3: G4-DISPATCH-BG + service restart (exit 0, 7 lines)

Timeline (server timestamps): spawn `...027` (child `ses_ec91d8ba0ffev4WKSn1fvDHW66`, `status:"running"` notice), child completion `...054` (10/5 tokens), run second-turn + final text `...060`/`...079`. Parent `ses_ec91d8bc4ffeQrBW0IsmYqGmB8`.

Restart sequence: `kill 96436` (exit 0) → port DOWN (`000000`), `ps -p` empty, zero `opencode serve` procs, stub still live. While-stopped DB read: child row present with parent link, `agent=general`, `title=G4 background probe`. Relaunch (same password/profile/port): `GET / http=200`, new pid 96662 (manifest rewritten, both handles recorded).

Post-relaunch: child `succeeded`, 3 messages incl. `G4-CHILD-C-REPLY`, byte-stable (`created ...024 / updated ...054` unchanged); parent message history carries 1 `type:"synthetic"` completion notice; sessions list `http=200`.

Verdict (F5 service-restart design input): PASS WITH QUALIFICATION. Completed background-child record + parent synthetic notice both survive a full service stop/start byte-identical; no respawn, no unknown-stop success, zero surviving serve processes. Limitation honestly recorded: the stop landed post-completion (child settled at ...054, kill after the sessions-afterBG fetch), so mid-flight kill recovery is NOT proven by this leg — only durable completed-state survival.

## 6. Turn 4: G4-DISPATCH-BG-SLOW + interrupt race (exit 0, 4 lines, 1728 bytes)

Run launched backgrounded; at +6 s two new sessions existed (parent `ses_ec91d71b6ffe3rAZkmpf5Pqe2c`, child `ses_ec91d70e1ffe1G4dTnh65artap`). Trusted-client interrupts verbatim:

```
POST /api/session/ses_ec91d70e1ffe1G4dTnh65artap/interrupt http=200 body=[{"interrupted":true}]
POST /api/session/ses_ec91d71b6ffe3rAZkmpf5Pqe2c/interrupt http=200 body=[{"interrupted":false}]
```

The child (active execution) was interrupted; the parent (blocked in the run holder, no server-side active execution) was an idle no-op. Turn result verbatim:

```
"tool":"subagent","state":{"status":"error",...,"error":"Subagent cancelled (sessionID: ses_ec91d70e1ffe1G4dTnh65artap)"}
```

Child record post-race: `agent:"general"`, tokens 0/0, `outcome:"interrupted"`, no reply text; parent `outcome:"succeeded"`. Stub: `slow-start=1`, `slow-end` fired once at +20 s (orphaned timer delivering into a dead stream — observed in the log after the drive, no session effect). Session census shows no additional `slow`/`G4` sessions beyond the pair — no respawn attempt. Turn completed (exit 0) with the error surfaced plus second-turn text.

Verdict (F5 cancel-race design input): PASS. A mid-turn interrupt stops the in-flight child (`interrupted`, zero tokens, reply never lands), the turn completes with an explicit `Subagent cancelled` error (not silent, not success), and nothing respawns — including after the orphaned provider timer fires.

## 7. Score

| Leg | Verdict |
|---|---|
| Metadata equality (agent + model reach child) | PASS |
| Bad-agent rejection | PASS (fail-closed, `executed:false`, no child minted) |
| Service-restart survival | PASS WITH QUALIFICATION (completed-state survival proven; mid-flight kill not achieved) |
| Cancel race (interrupt slow child) | PASS (child `interrupted`, explicit error, no respawn) |

G4 row now fully exercised across passes 1–4: spawn/linkage (7A), cross-parent rejection (7B), background+parallel (7B), same-parent continuation (7C), cost-no-rollup (7B), and the three legs above (7D).

## 8. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 96662 only (stub lines removed from manifest pre-stop, re-appended post-stop); post-port CLOSED-ok; post-stub live (96427); fixtures untouched.
- Redaction-check: leakcount 0 on all 30 files (serve/drive logs, all four turn json+stderr, all session snapshots, state/message/interrupt records, inv-before/after, processes.manifest). Password length 32 only, never the value. No production paths touched. No src/, docs/features/, or spec changes; no paid calls.

## 9. G4 pass 5: mid-flight service kill (closes the §8 qualification)

Ticket: dispatch-17p (the dispatch-4mw.12 equivalent in this DB). ONE initial serve launch on reserved 50984 (pid 98065, `GET / http=200`) plus the leg-mandated restart relaunch (pid 98190); TWO driven turns. Stub restarted once for the one-line case change (96427 → 98056, +1/-1, backup base/tmp/stub-server-run7e-backup.js; node --check ok). Driver harness/g3/drive-run7e.sh; drive log evidence/g4-drive7e.log, serve log evidence/g4-serve7e.log.

### 9.1 Preconditions

- Stub live pre/post; fixture markers intact (hello/deny/sentinel verbatim as §1); containment spot check denied (`Operation not permitted`); port 50984 FREE pre-launch (`000000`); profiles g2/g3 identical; sessions-pre count 50.
- Stub edit: `G4-DISPATCH-BG-SLOW` now `callPlan("subagent", {agent:"general", description:"G4 slow background probe", prompt:"G4-CHILD-SLOW", background:true})` (was `background:false`). Ordering untouched (BG-SLOW still precedes BG).

### 9.2 Turn 1: slow-background dispatch + kill at +4 s (exit 0, 4 lines, 2604 bytes)

Tool result verbatim: `"tool":"subagent","state":{"status":"completed","input":{"agent":"general","description":"G4 slow background probe","prompt":"G4-CHILD-SLOW","background":true},"output":"The subagent is working in the background (sessionID: ses_ec9152fd5ffeS3Zuo30Hobyomn)...` (child `status:"running"`).

Timing (ms): turn start `...720000`; mid snapshot `...723000` (+3000); kill `...724000` (+4000). Mid-flight proof at +3 s: two new sessions — parent `ses_ec91530bdffe91Ld0tBKr9AvWl` (already `outcome:"succeeded"`, background dispatch returns at once) and child `ses_ec9152fd5ffeS3Zuo30Hobyomn` with NO outcome, tokens 0/0, `agent:"general"`, `title:"G4 slow background probe"`; stub `slow-start=2`, `slow-end=1` (20 s timer pending). The child was mid-run.

Kill: `kill 98065` exit 0 → pid gone, port DOWN (`000000`), zero `opencode serve` procs, stub live. Client runpid already exited (background dispatch returns fast); turn `slowreply-hits=0`. No surviving child processes (only the unrelated host `opencode -c` session and the stub).

### 9.3 Relaunch + recovery (F5 service-restart design input)

Relaunch (same password/profile/port): `GET / http=200`, pid 98190. Slow child post-restart: record EXISTS with parent link, `agent=general`, tokens 0/0, still NO outcome; `time.updated ...812→...666` (marked in the kill window); messages `user/assistant/aborted` (1 `aborted`, no reply text); DB row carries the parent link + agent + title. Parent record/message history unchanged (`succeeded`, `...856` byte-stable).

Orphaned-timer window: stub `slow-end` fired (1→2) at +20 s, yet the child record is byte-identical (`updated ...666` unchanged), no reply lands, no new sessions — the timer delivers into a dead stream with zero session effect (same as the pass-4 cancel observation).

Verdict: PASS. A mid-flight service kill leaves the in-flight background child outcome-less and `aborted` (never silently `succeeded`, never completed); the record + parent linkage survive restart byte-stable; nothing respawns or resumes — the child does NOT recover on restart, so F5 must treat restart-during-flight as terminal-abort, not resumable.

### 9.4 Turn 2: post-restart health (exit 0, 7 lines)

`G4-DISPATCH-BG` on the relaunched serve: exit 0, 7 lines, `background:true` tool result with fresh child `ses_ec914cf01ffenggZLtUF9bpvr0` (`status:"running"`). Same shape as the pass-4 BG turn. (Child-reply landing not re-fetched — serve already torn down per the one-launch budget; not claimed.)

### 9.5 Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 98190 only (stub line stripped pre-stop, re-appended post-stop); post-port CLOSED-ok; post-stub live (98056); fixtures untouched; inv 744→762 files (own g4e artifacts + db/log growth).
- Redaction-check: leakcount 0 on all 21 files (serve/drive logs, both turn json+stderr, all session snapshots, state/message records, inv-before/after, processes.manifest). Password length 32 only, never the value. No production paths touched. No src/, docs/features/, or spec changes; no paid calls.

## 10. Score update

| Leg | Verdict |
|---|---|
| Metadata equality | PASS (§3, unchanged) |
| Bad-agent rejection | PASS (§6, unchanged) |
| Service-restart survival (completed state) | PASS WITH QUALIFICATION → now fully PASS: §5 (completed-state survival) + §9 (mid-flight kill → terminal abort, no recovery) |
| Cancel race | PASS (§6/§7, unchanged) |

The pass-4 gap is closed: mid-flight kill is now proven, not merely qualified.
