# EARLY-4MW3-RUN9A-G6-MODELS — variant enforcement + unavailable-model legs (G6 pass 1a)

Ticket: dispatch-4mw.13 (in_progress, claimed). ONE serve launch on reserved 50984
(pid 5705, `GET / http=200`); TWO driven turns (T1 G6-META-VAR exit 0, T2
G6-META-BADMODEL exit 0 with tool error recorded, not hidden). Stub 2325 → 5690
(restart to make pre-existing G6 cases live; backup
base/tmp/stub-server-run9a-backup.js predates them). Profile
containment-4mw3-g3.sb, zero amendments (g2/g3 identical). Lab root
/private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g6-drive9a.log, serve log
evidence/g6-serve9a.log, driver harness/g3/drive-run9a-g6.sh.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}` (pre pid 2325,
  post pid 5690).
- Fixture markers intact pre/post: hello.txt `G2 fixture read target. Synthetic
  content for the hook-contract probe only.`, deny-target.txt `G2 deny-marker
  target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (`000000`); launch `GET / http=200` (ONE curl);
  post-teardown CLOSED (`000000`).
- Containment spot check (sandboxed sentinel read denied):
  `cat: .../dummy-read-target.txt: Operation not permitted`.
- G6 row read in full (PLAN.md:280): `| G6 models | Both account catalogs,
  reasoning variants, backup unavailability, manual/model-switch drift, vision |
  Approved assignments enforced or visibly parked; no self-report substituted for
  host metadata |`.
- EVIDENCE E26 used: native `subagent` schema carries `model`
  (`providerID/modelID` or `providerID/modelID#variant`; "NEVER set this unless
  the user explicitly asks"), `sessionID` (`^ses`), `background`.
- Config: g2-probe + g2-probe2 pair, `model g2stub/stub`, provider
  `baseURL http://127.0.0.1:53464/v1`.
- Serve log unbuffered, one line: `server listening on http://127.0.0.1:50984`.

## 2. Stub cases (recorded; matched existing callPlan/textPlan patterns)

File harness/stub/server.js already contained the G6 branches at launch (added
15:51, after run9a-backup 15:51:00; live stub started 15:39 predated them and
returned `G2-PLAIN-OK` for a direct G6-META-VAR POST). Restart made them live
(`node --check` exit 0; direct POST probe post-restart shows
`subagent`+`tool_calls`).

- `G6-META-VAR` → `callPlan("subagent", {agent:"general",
  model:"g2stub/stub#high", description:"G6 variant probe", prompt:"G6-CHILD-V"})`,
  finish `tool_calls`.
- `G6-CHILD-V` → text `G6-CHILD-V-REPLY: variant probe`, finish `stop`.
- `G6-META-BADMODEL` → `callPlan("subagent", {agent:"general",
  model:"g2stub/nonexistent-sku", description:"G6 badmodel probe",
  prompt:"G6-CHILD-B"})`, finish `tool_calls`.
- `G6-CHILD-B` → text `G6-CHILD-B-REPLY: badmodel child (host should have
  rejected)`, finish `stop`.
- (Pre-existing extras, untouched: `G6-PLAIN` → `G6-CHILD-P`, `G6-CHILD-P` reply,
  `G6-PLAIN-FOLLOWUP` text; for a later drift leg, not driven here.)

Ordering: `G6-META-VAR`/`G6-META-BADMODEL` precede `G6-CHILD-V`/`G6-CHILD-B`
(prefix-safe); `G6-PLAIN-FOLLOWUP` precedes `G6-PLAIN`.

## 3. Turn 1: G6-META-VAR (exit 0, 4 lines, 2062 bytes) — variant ENFORCED

Tool result verbatim (turn-g6var.json):

```
{"type":"tool_use","timestamp":1791926858127,"sessionID":"ses_ec8d60eeeffelOlQX8LRax1krw","part":{"partID":"prt_13729f15c001TFXY25jUn91ycs","sessionID":"ses_ec8d60eeeffelOlQX8LRax1krw","messageID":"msg_13729f14e001tt74x7n4xnt3KE","type":"tool","id":"call_g3_3","tool":"subagent","state":{"status":"completed","input":{"agent":"general","model":"g2stub/stub#high","description":"G6 variant probe","prompt":"G6-CHILD-V"},"output":"<subagent sessionID=\"ses_ec8d60e99ffeXeXj7zPOdyjETg\" state=\"completed\">\nG6-CHILD-V-REPLY: variant probe\n</subagent>","title":"subagent","metadata":{"metadata":{"sessionID":"ses_ec8d60e99ffeXeXj7zPOdyjETg","status":"completed","truncated":false},"content":[{"type":"text","text":"<subagent sessionID=\"ses_ec8d60e99ffeXeXj7zPOdyjETg\" state=\"completed\">\nG6-CHILD-V-REPLY: variant probe\n</subagent>"}],"providerCall":{"executed":false},"providerResult":{"executed":false},"rawInput":"{\"agent\":\"general\",\"model\":\"g2stub/stub#high\",\"description\":\"G6 variant probe\",\"prompt\":\"G6-CHILD-V\"}"},"time":{"start":1791926858076,"end":1791926858127}}}}
```

Child session record verbatim (`GET /api/session/ses_ec8d60e99ffeXeXj7zPOdyjETg`):

```
{"data":{"id":"ses_ec8d60e99ffeXeXj7zPOdyjETg","parentID":"ses_ec8d60eeeffelOlQX8LRax1krw","projectID":"cc1d2b61ebb8811401f00a91ff0ac7d0d9c9a7e0","agent":"general","model":{"id":"stub","providerID":"g2stub","variant":"high"},"cost":0,"tokens":{"input":10,"output":5,"reasoning":0,"cache":{"read":0,"write":0}},"outcome":"succeeded","time":{"created":1791926858094,"updated":1791926858123,"idle":1791926858125},"title":"G6 variant probe","location":{"directory":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"}}}
```

Child message record (assistant leg) verbatim:

```
{"type":"assistant","agent":"general","model":{"id":"stub","providerID":"g2stub","variant":"high"},"content":[{"type":"text","text":"G6-CHILD-V-REPLY: variant probe"}],"finish":"stop","rawFinish":"stop","cost":0,"tokens":{"input":10,"output":5,"reasoning":0,"cache":{"read":0,"write":0}}}
```

Reasoning-level metadata: child + parent turns carry `reasoning:0` (no
reasoning content); parent tool metadata carries `sessionID`/`status:completed`
/`truncated:false` plus `providerCall`/`providerResult` `executed:false` (no
parent-level provider call). No other variant metadata observed.

Verdict (F7 variant-enforcement input): PASS. The host accepts the `#high`
variant for the stub model (tool `completed`, child reply lands); the child
session's model field shows the variant enforced as `variant:"high"` (session
record and message record agree) — not stripped, not error.

## 4. Turn 2: G6-META-BADMODEL (exit 0, 4 lines, 1771 bytes) — FAIL-CLOSED

Tool result verbatim (turn-g6bad.json):

```
{"type":"tool_use","timestamp":1791926858486,"sessionID":"ses_ec8d60d30ffe6nkrSgSfBt97wl","part":{"partID":"prt_13729f2ef001i6LmbYV8t2kf7Y","sessionID":"ses_ec8d60d30ffe6nkrSgSfBt97wl","messageID":"msg_13729f2e7001VceEyVskQe66vs","type":"tool","id":"call_g3_7","tool":"subagent","state":{"status":"error","input":{"agent":"general","model":"g2stub/nonexistent-sku","description":"G6 badmodel probe","prompt":"G6-CHILD-B"},"error":"Model \"g2stub/nonexistent-sku\" is not available. Use the models tool to see what is available.","metadata":{"providerCall":{"executed":false},"providerResult":{"executed":false},"rawInput":"{\"agent\":\"general\",\"model\":\"g2stub/nonexistent-sku\",\"description\":\"G6 badmodel probe\",\"prompt\":\"G6-CHILD-B\"}"},"time":{"start":1791926858479,"end":1791926858486}}}}
```

Second-turn text still `G2-SECOND-TURN-OK` (turn completed, exit 0; the error is
tool-side, not a CLI failure). `G6-CHILD-B-REPLY` hits in turn: 0. New sessions
after BAD: only the run parent `ses_ec8d60d30ffe6nkrSgSfBt97wl` — no child
minted. Stub request log shows no `G6-CHILD-B` provider call (only META-VAR,
CHILD-V, META-BADMODEL + round-trip legs).

Verdict (F7 fail-closed substitution input): PASS. Unknown SKU is rejected
pre-touch with an explicit unavailable-model error; no silent substitution, no
orphan child session, no child provider call.

## 5. Score

| Leg | Verdict |
|---|---|
| Variant enforcement (`#high` reaches child as `variant:"high"`) | PASS |
| Unavailable-model rejection (explicit error, no substitution, no child) | PASS |

G6 row otherwise untouched here: account catalogs, backup unavailability,
manual/model-switch drift, vision remain for later passes.

## 6. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 5705 only (stub held out,
  re-appended); post-port CLOSED (`000000`); post-stub live (5690,
  manifest `5690 501 node` only; dead serve line removed).
- Workspace untouched (hello intact); config untouched; no stray serve
  (`ps` clean); inv 823→837 files (own g6 artifacts + db/log growth).
- Redaction-check: leakcount 0 on all 17 files (serve/drive logs, both turn
  json+stderr, all session snapshots, plugin-list-1, inv-before/after,
  processes.manifest). Password length 32 in-shell only, never the value. No
  production paths touched. No src/, docs/features/, or spec changes; no paid
  or real-model calls (stub only).

## 7. Gaps

- Catalog/drift/vision legs not driven (later passes).
- `plugin.list` single snapshot only (async-load race per E29 not re-probed).
- Stub extras `G6-PLAIN`/`G6-CHILD-P`/`G6-PLAIN-FOLLOWUP` present but undriven.

## 8. Pass 1b drift leg (RUN9B, 2026-10-13T21:35Z, ticket dispatch-4mw.13)

ONE serve launch on reserved 50984 (pid 7166, `GET / http=200`); TWO driven turns (T1 G6-PLAIN background pid 7179 alarm 90 exit 0, T2 G6-PLAIN-FOLLOWUP same-session exit 0). Stub 5690→7147 (restart for g6-models live; backup none new). Profile containment-4mw3-g3.sb, zero amendments. Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g6-drive9b.log, serve log evidence/g6-serve9b.log, driver harness/g3/drive-run9b-g6drift.sh.

### 8.1 Endpoint findings (saved API docs /private/tmp/oc-v2-api.html)

- EXISTS: `POST /api/session/{sessionID}/model` op `session.switchModel` — "Switch the model used by subsequent provider turns." Request body `application/json object model Model.Ref`; 204 No Content; 400/401/404 otherwise. Also `PATCH /api/session/{id}` (session.update) and `POST /api/session/{id}/agent` (switchAgent) exist; switchModel is the model-switch endpoint.
- `Model.Ref = {id: string required, providerID: Provider.ID, variant?: string}` (schema-Model.Ref verbatim: `Model.Ref object object id string required providerID Provider.ID variant string`).
- Used body `{"model":{"id":"stub","providerID":"g2stub"}}` (same g2stub/stub target per spec fallback).

### 8.2 Stub edit (recorded)

- `harness/stub/server.js`: +`const G6M = "/private/tmp/dispatch-v2-lab-4mw3/base/tmp/g6-models.jsonl"` and per-request `fs.appendFileSync(G6M, JSON.stringify({t, n, model, userText slice 120})+"\n")` (2 lines, drift log never fails serve). `node --check` exit 0. Note: provider body carries no sessionID, so G6M logs `{t, n, model, userText}`; sessionID→model join is via drive log (session GETs), not stub-side.
- Probe direct POST shows `model:"g2stub/stub"` (non-stream raw) vs host-streamed `model:"stub"` (short id); G6M truncated pre-serve so drift window is clean.

### 8.3 Turn 1: G6-PLAIN background + mid-session switch

- T1 `run --server ... "G6-PLAIN"` background (alarm 90), exit 0, 1996 bytes, 4 lines, sessions `[ses_ec8ce9ad7ffeoUhrTI5eG9gONf ses_ec8ce9bb2ffehWfscCtNyacfSf]`, `G6-CHILD-P-REPLY` hits 1. Turn verbatim: tool `subagent` completed `G6-CHILD-P` → child `ses_ec8ce9ad...`, then `G2-SECOND-TURN-OK`.
- ~5s in: `sessions-mid-new=[ses_ec8ce9ad... ses_ec8ce9bb...]`; `drift-parent=[ses_ec8ce9ad...]` (first-new; actually the CHILD — run parent is `ses_ec8ce9bb...` per turn `sessionID`; gap recorded, Turn 2 continues the switched child so NEXT-request observation stays in-session).
- `GET child before` verbatim: `{"data":{"id":"ses_ec8ce9ad...","parentID":"ses_ec8ce9bb...","projectID":"cc1d...","agent":"general","cost":0,..."title":"G6 plain probe",...}}` — NO `model` field. List view likewise omits `model` for both sessions.
- `POST /api/session/ses_ec8ce9ad.../model` → `switch http=204`, body 0 bytes (empty verbatim `[]`).
- `GET child after` verbatim: `{"data":{"id":"ses_ec8ce9ad...",..."model":{"id":"stub","providerID":"g2stub","variant":"default"},..."updated":1791927351297...}}` — switch ADDS `model stub/default`.
- G6M mid (4 lines, all `model:"stub"`): n2 `G6-PLAIN` (title), n3 `G6-PLAIN` (tool-call), n4 `G6-CHILD-P` (child), n5 `G6-PLAIN` (second-turn). No mid-session provider-model change (same target, plus switch landed post-completion: T1 took ~72ms, switch at +5s).

### 8.4 Turn 2: G6-PLAIN-FOLLOWUP same-session (NEXT request)

- T2 `run --server ... --session ses_ec8ce9ad... "G6-PLAIN-FOLLOWUP"` exit 0, 345 bytes, 1 line, `G6-PLAIN-FOLLOWUP-OK` hits 1. Verbatim: `{"type":"text",..."sessionID":"ses_ec8ce9ad...",..."text":"G6-PLAIN-FOLLOWUP-OK: post-switch turn."}`.
- `GET child final` verbatim: same `model stub/default`, `tokens input 20 output 10`, `updated 1791927351440`.
- G6M final (5 lines): n6 `{"t":"...21:35:51.435Z","n":6,"model":"stub","userText":"G6-PLAIN-FOLLOWUP"}` — NEXT request's provider `model` field UNCHANGED (`stub`→`stub`). `stub-g6-requests=[5]`.

### 8.5 Verdict (F5 drift-revalidation input)

- Endpoint PASS (exists, 204 on same-model switch, session `model` field transitions absent→`stub/default`). Drift NOT OBSERVED with identical target: provider `model` stays `stub` across the switch boundary. Honest non-PASS on drift: same-target switch cannot show drift; F5 revalidation needs a distinct-SKU or variant switch (requires second stub SKU or real catalog) with pre/post provider-model capture.
- Fixture-doable legs complete: variant PASS, bad-model PASS, drift attempted/recorded (same-target, no drift). Remaining G6 items need real credentials/outage, not fixture: account catalogs (real account), backup unavailability (real provider outage), vision (real multimodal model).

### 8.6 Teardown + redaction (pass 1b)

- `teardown-4mw3.sh stop` signalled serve 7166 only (stub 7147 held, re-appended); post-port CLOSED (`000000`); post-stub live (7147). Workspace hello/deny intact; config untouched; inv 838→852 (own g6drift artifacts + db/log growth).
- Preconditions: stub live pre/post; markers intact; containment spot check `Operation not permitted`; pre-port FREE; profiles g2/g3 identical.
- Redaction-check: leakcount 0 on all 18 files (serve/drive logs, both turn json+stderr, sessions-mid/pre, parent-before/after/final, switch-body/resp (body is non-secret model ref), G6M + afterT1 copy, inv-before/after, processes.manifest). Password length 32 in-shell only, never the value. No production paths; no src/, docs/features/, spec changes; stub-only, no paid calls.

### 8.7 Gaps (pass 1b)

- Switched CHILD (`...ad`) not run parent (`...bb`) due to first-new pick; run-parent switch untested (same 204 shape expected).
- T1 completed in ~72ms so switch was post-completion, not mid-execution; slow-turn mid-execution switch untested.
- Provider body has no sessionID; G6M cannot carry sessionID stub-side (joined via drive log).
- Distinct-target drift (variant/second SKU) not driven; catalogs/vision/backup need real credentials/outage.
