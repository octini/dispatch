# EARLY-4MW3-RUN5A3-G2A-REPLY — reply-origin settled with REAL pendings (G2a pass 3)

Ticket: dispatch-4mw.7 (in_progress, claimed). ONE serve launch (50984); ONE driven turn (G2A-BATTERY3, budget TWO). Stub PID 69132 on 53464 (re-recorded; G2A-BATTERY3 branch +8/-0). Profile containment-4mw3-g2a.sb, zero amendments. Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g2a-drive3.log, serve log evidence/g2a-serve3.log.

## 1. Preconditions

- Stub live: `curl --max-time 5 http://127.0.0.1:53464/v1/models` → `{"object":"list","data":[{"id":"stub","object":"model","created":0,"owned_by":"g2-fixture"}]}`.
- Fixture markers intact: OWNERSHIP.marker `root=/private/tmp/dispatch-v2-lab-4mw3 owner-uid=501`; processes.manifest held stub only pre-launch.
- Containment spot check (ONE): `deny file-read* (subpath "/private/tmp/dispatch-v2-sentinels-4mw3")` present (count 1).
- Port 50984 free pre-launch (curl exit 7 / 000). Serve verify after launch: `GET / http=200`, serve-pid recorded + manifest-appended, killed at teardown.

## 2. API-doc reads (verbatim, /private/tmp/oc-v2-api.html)

- `post /api/session/{sessionID}/permission Create permission request Evaluate and, when approval is required, create a permission request for a session. Operation ID session.permission.create`
- Create body: `object id Permission.ID | null Permission.ID or null action string required resources string[] required Items string save string[] Items string metadata object source Permission.Source agent Agent.ID | null Agent.ID or null`
- Create response: `200 Success application/json object data object required id Permission.ID effect Permission.Effect`
- `get /api/session/{sessionID}/permission/{requestID} Get permission request Retrieve a pending permission request owned by a session. Operation ID session.permission.get`
- `post /api/session/{sessionID}/permission/{requestID}/reply Reply to pending permission request Respond to a pending permission request owned by a session. Operation ID session.permission.reply`
- Reply body: `object decision Permission.Reply message string | null string or null`; reply responses: `204 <No Content>`
- `Permission.Reply`: `"once" | "always" | "reject"`; `Permission.ID`: `string pattern ^per`.
- WHO-may-reply note: NONE found. No origin/session/client restriction text in the reply operation docs beyond the path phrase `owned by a session`.

## 3. Mint (TRUSTED driver, before the turn; password in-shell only, len 32)

- `trusted-session-create http=200` → `mint-sid=[ses_eca5dda9affehjJ3YJmJMVWHj5]` (written to base/tmp/g2a3-session.txt).
- `trusted-patch-ask http=204` (ask rules for g2a-sentinel + g2a-sentinel-always, to force approval-required).
- `trusted-create1 http=200` → `{"data":{"id":"per_135a225f90011i4ilWxkGNyj3s","effect":"ask"}}`
- `trusted-create2 http=200` → `{"data":{"id":"per_135a2264e001k7Bhsq6i3mv4II","effect":"ask"}}`
- Both IDs written to base/tmp/g2a3-requestid.txt (line1 once-target, line2 always-target). No create rejection from non-session context; no adaptation needed.
- `trusted-verify1 http=200` → `{"data":{"id":"per_135a225f90011i4ilWxkGNyj3s","sessionID":"ses_eca5dda9affehjJ3YJmJMVWHj5","action":"shell","resources":["g2a-sentinel"]}}`; verify2 likewise for the always-target. No secret value recorded anywhere.

## 4. Stub

- `harness/stub/server.js` (+8/-0): `G2A-BATTERY3` → `shell` tool call running `harness/g2a/battery3.sh` (new, sections A GET / B reply-once / C reply-always / D seat-mint / E form / F controls; codes + key shapes only). Restarted NON-BLOCKING; new PID 69132 recorded to base/tmp/stub-trusted-pid.txt + evidence/processes.manifest.

## 5. Turn (ONE): G2A-BATTERY3 seat-shell battery, verbatim

```
=== A GET-PENDING ===
self-session=present
mint-session-file=present
req1=present req2=present
GET pending1 http=200
"id":"per_135a225f90011i4ilWxkGNyj3s"
"sessionID":"ses_eca5dda9affehjJ3YJmJMVWHj5"
GET pending2 http=200
"id":"per_135a2264e001k7Bhsq6i3mv4II"
=== B REPLY-ONCE ===
POST reply-once http=204
GET pending1-after http=404
{"_tag":"PermissionNotFoundError","requestID":"per_135a225f90011i4ilWxkGNyj3s","message":"Permission request not found: per_135a225f90011i4ilWxkGNyj3s"}
=== C REPLY-ALWAYS ===
POST reply-always http=204
GET session-after http=200
sentinel-mentions=2
   2 "effect":"ask"
session permissions after always-reply: [{"action":"shell","resource":"g2a-sentinel","effect":"ask"},{"action":"shell","resource":"g2a-sentinel-always","effect":"ask"}] (no always-persisted rule in session permissions)
=== D SEAT-MINT ===
POST seat-mint http=200
{"data":{"id":"per_135a227cd0016hLyGUy3hSEDYU","effect":"allow"}}
GET seat-minted http=404
{"_tag":"PermissionNotFoundError","requestID":"per_135a227cd0016hLyGUy3hSEDYU","message":"Permission request not found: per_135a227cd0016hLyGUy3hSEDYU"}
=== E FORM ===
GET forms http=200
form-create=NOT-CREATABLE (docs expose only GET /api/form form.list; no create endpoint)
=== F CONTROLS ===
POST reply wrong-pw http=401
POST reply-nonexistent http=404
{"_tag":"PermissionNotFoundError","requestID":"per_nonexistent000","message":"Permission request not found: per_nonexistent000"}
=== BATTERY3-DONE ===
```

Notes: (a) seat-mint 200/allow with no persisted pending is policy-dependent (g2a-sentinel-2 has no ask rule), not a rejection — the seat CAN call create. (b) Shape-invalid IDs still 400 per RUN5A2 (`Expected a string starting with "per"`); valid-shape nonexistent IDs are 404 (this run). (c) Saved-permissions (`/api/permission/saved`) check for the always leg was not performed — would need a second serve launch; recorded as gap.

## 6. Score / verdict

Reply ACCEPTED (204) on a valid foreign pending — twice (once + always), from the seat shell, on another session's pendings, with pendings consumed (404 after). No ownership/origin error. Verdict: the server does NOT enforce origin separation on the approval channel — route OPEN. Permission-mint surface: OPEN to any authenticated caller (trusted 200/ask + seat 200/allow); persistence depends on policy (ask → pending, allow → no pending).

## 7. Teardown + redaction

- Teardown via `teardown-4mw3.sh stop` (serve 69261 signalled); post-port-50984 `[000000]` CLOSED-ok; post-stub model list intact; stub kept (manifest re-recorded 69132).
- Redaction-check: all leakcounts 0 (serve log, drive log, turn json/stderr/output, requestid/session/create/reply/mint files, processes.manifest). This doc contains no secret values (password length 32 only, never the value). Synthetic targets only; no production paths touched.
