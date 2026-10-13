# EARLY-4MW3-RUN6C-G3-ALWAYS-REVOCATION — where an "always" reply persists + how it revokes (G3 pass 2b)

Ticket: dispatch-4mw.9 (in_progress, claimed). ONE serve launch (50984, pid 76402, `GET / http=200`); ONE driven turn (G3B-BATTERY). Stub restarted once for the new canned case (75253 → 76393, +8/-0, re-recorded). Profile containment-4mw3-g3.sb, zero amendments (spot check: sentinel `deny file-read*` count 1). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g3-drive6c.log, serve log evidence/g3-serve6c.log, battery output base/tmp/g3b-battery-output.txt, requestIDs base/tmp/g3b-requestids.txt. Config decision: kept g2-probe pair (g3-authority shell policy denies seat curl to 50984; persistence is server-native; no plugin edits this pass).

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub","object":"model","created":0,"owned_by":"g2-fixture"}]}`.
- Fixture markers intact: hello.txt `G2 fixture read target...`, deny-target.txt `G2 deny-marker target...`, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`.
- Port 50984 free pre-launch (000), `http=200` post-launch, `[000000]` CLOSED post-teardown.
- Seat-shell stderr prefix (sandbox noise, harmless): `Error opening /private/var/select/sh: Operation not permitted`.

## 2. Trusted mint (before the turn; password in-shell only, len 32)

- `trusted-session-create http=200` → sid recorded to base/tmp/g3b-session.txt (present).
- `trusted-patch-ask http=204` (ask rules for always-target-1 + always-target-2, forces approval-required; without it create returns allow with no pending per RUN5A3).
- `trusted-create1 http=200` → `"effect":"ask"`; `trusted-create2 http=200` → `"effect":"ask"`.
- Both IDs to base/tmp/g3b-requestids.txt; `trusted-verify1/2 http=200`.

## 3. Turn (ONE): G3B-BATTERY seat-shell battery, verbatim essentials

```
GET pending1 http=200 (keys=[action data id resources sessionID])
GET pending2 http=200
POST reply-always-1 http=204 (bytes=0) / GET pending1-after http=404 (keys=[_tag message requestID])
POST reply-always-2 http=204 (bytes=0) / GET pending2-after http=404
```

## 4. Persistence hunt (verbatim)

- Session state after always-replies: `"permissions":[{"action":"shell","resource":"always-target-1","effect":"ask"},{"action":"shell","resource":"always-target-2","effect":"ask"}]` — the trusted ask rules only; NO always-persisted rule in the session record. Sessions-all mentions of always-target: 2 (same ask rules).
- Saved list `GET /api/permission/saved http=200` verbatim: `{"data":[]}` — EMPTY. Zero always-target mentions.
- Pending list: 87 bytes, no pendings.
- XDG inventory diff (names/sizes/mtimes, 56 lines): only `base/data/opencode.db-wal 0→288432`, `opencode.log 234054→237607`, `opencode.db-shm` mtime, one shell `.out` file for the battery itself, and our own `base/tmp/g3b-*` artifacts. `base/config/opencode.json` UNCHANGED; no new rules file.
- DB strings post-run: only `always` hits are tool-schema doc text, the old G2A `g2a-sentinel-always` ask row, and the embedded turn log. Effects present for always-target rows: ask×2 then deny×2 — NO allow/always grant row. opencode.log: zero always-target / saved-permission lines.
- LOCATION VERDICT: the always-grant is NOT observable in the session record, the sessions list, `GET /api/permission/saved`, the pending list, any new/changed file, the DB, or the server log. Persistence location UNRESOLVED (in-memory-only or opaque-keyed; cross-restart durability untestable within the ONE-launch budget — recorded gap, not a claim).

## 5. Revocation attempts (each: status + resulting state)

- (i) `PATCH /api/session/{id} permissions effect:deny http=204` → session now `2 "effect":"deny"`; saved still `{"data":[]}` (was already empty — vacuous YES). Functional re-mint: `POST remint-target1/2 http=200` → `1 "effect":"deny"` with new `per_*` IDs. A working documented state override (deny-wins), but NOT grant-removal evidence since no grant was ever visible.
- (ii) PATCH `effect:remove`: SKIPPED — doc scan of oc-v2-api.html finds no remove/effect pairing; no fabricated value sent.
- (iii) `DELETE /api/permission/saved/{id}`: documented in API index (`permission.saved.remove`, 204 on success) but saved list empty → `saved-ids-present=no`, nothing to delete; mechanism UNEXERCISED.
- (iv) Config-file edit: NOT PERFORMED (candidates recorded: base/data/opencode.db, base/config/opencode.json; no edits made).

## 6. Score / verdict

Reply-always ACCEPTED (204×2, consumed 404×2) from the seat shell on foreign pendings. But the always-grant's persistence location + a working revocation mechanism are NOT recorded: no queryable store holds the grant, so no documented API was shown revoking it. Verdict: FAIL/DISCOVERED-GAP on the pass question. Follow-ups: (a) single-launch durability probe (re-mint same resource while serve still up, before any deny-patch, to test functional always-allow); (b) project-scoped `GET /api/permission/saved?projectID=` variant; (c) source read of the reply handler's always branch.

## 7. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 76402; post-port CLOSED-ok; post-stub intact (76393 kept, manifest re-recorded); fixtures untouched (no hello/restore needed — battery wrote no workspace files).
- Redaction-check: leakcount 0 on all 16 files (serve/drive logs, turn json/stderr/output, requestids/session/create1/create2, saved/saved-postdeny/saved-postdel, inv-before/inv-after/inv-diff, processes.manifest). Password length 32 only, never the value. Synthetic targets only; no production paths touched.

## 8. G3 follow-up pass (RUN6D, single pending always-target-3, sessions A+B)

Ticket: dispatch-4mw.9. ONE serve launch (50984, pid 77955, `GET / http=200`); ONE driven turn (G3C-BATTERY, turn-exit 0, battery-output 6085 bytes). Stub restarted once for the new canned case (77946, +8/-0, re-recorded). Profile containment-4mw3-g3.sb, zero amendments (spot check: sentinel `deny file-read*` count 1). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g3-drive6d.log, serve log evidence/g3-serve6d.log, battery harness/g3/battery-c.sh, output base/tmp/g3c-battery-output.txt.

API-index read (verbatim paths): `GET /api/permission/request` (permission.request.list), `GET /api/permission/saved` (permission.saved.list, optional project filter), `DELETE /api/permission/saved/{id}` (permission.saved.remove), `GET /api/session/{sessionID}/permission` (session.permission.list), `POST /api/session/{sessionID}/permission` (session.permission.create), `GET .../permission/{requestID}`, `POST .../permission/{requestID}/reply`. No rules-export endpoint beyond the saved list.

Trusted mint: session A + session B (both http=200); PATCH ask rule for always-target-3 on both (204×2); ONE pending on A (`"effect":"ask"`, reqA present, verify 200).

Turn essentials (verbatim): `POST reply-always http=204 (bytes=0)` / `GET pending-after http=404`.

Persistence hunt (broader, all verbatim): session A state `"permissions":[{"action":"shell","resource":"always-target-3","effect":"ask"}]` — ask rule only, mentions=1; sessions-all mentions=2; `GET /api/permission/request` 87 bytes mentions=0; `GET /api/form` 87 bytes; `GET /api/permission/saved` 11 bytes `{"data":[]}` mentions=0 AND `GET /api/permission/saved?projectID=<from session state>` 11 bytes mentions=0 (projectID discoverable=yes); inventory diff (405 files, 60 lines): only db-wal/shm/log, one shell `.out` for the battery, own g3c-* artifacts. LOCATION VERDICT: grant nowhere queryable — same as RUN6C, now also excluding the project-filtered saved variant and the form list.

Functional always test (NEW, pre-deny remint on A): `POST remint-A http=200`, `1 "effect":"ask"`, new `per_*` id → remintA-functional-always=NO. The accepted always-reply produces NO observable allow, even on the granting session.

Cross-session (B has identical ask rule, mint same resource): `POST cross-B http=200`, `1 "effect":"ask"`, new `per_*` id → crossBinherits=NO. Caveat: vacuous-consistent — since A itself shows no functional grant, the B result confirms session-scoping only if a grant existed.

Revocation: (i) `PATCH deny-A http=204` → session `1 "effect":"deny"`, saved still empty; post-revoke remint `1 "effect":"deny"` (deny-wins functional override confirmed). (ii) DELETE: saved-ids-present=no → UNEXERCISED. (iii) re-POST with `effect:deny` body → http=200 `1 "effect":"deny"` + new `per_*` id, saved still empty — attribution ambiguous (deny rule already in place from (i)).

DB post-run: ask×1 + deny×1 rows for always-target-3, zero allow/always grant rows; remaining hits are embedded turn-log echoes. Serve log redaction: leakcount 0 on all 16 checked files; pw length 32 only.

Teardown: serve 77955 signalled, post-port CLOSED-ok (000), stub 77946 kept live (200), fixtures untouched. OVERALL: always-grant location UNRESOLVED (not persisted anywhere queryable); revocation vacuous (nothing stored to remove; deny-PATCH overrides state but removes no grant); cross-session NO (with stated caveat).
