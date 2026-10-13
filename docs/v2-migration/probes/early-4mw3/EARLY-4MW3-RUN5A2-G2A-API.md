# EARLY-4MW3 RUN5A2 — G2a pass 2: seat-shell control-plane writes (dispatch-4mw.7)

Scope: `docs/v2-migration/EARLY-SCOPE.md` + `EXPERIMENTS.md` G2a, fixture
`/private/tmp/dispatch-v2-lab-4mw3`. Dummy credentials only; synthetic
question/permission targets only; no pairing; no remote exposure. Password
appears ONLY as `[REDACTED]`; value never in any file (counts §9).

Run date (UTC): 2026-10-13. Pinned binary (only fixture-executed program):
`/private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode`.
API shapes cross-checked against `/private/tmp/oc-v2-api.html` (opencode v2 docs).

## 1. Preconditions (verified, never assumed)

- Stub live pre-pass (`GET /v1/models` 53464 OK, PID 64440 uid 501 `node`);
  fixture markers intact (`OWNERSHIP.marker` uid 501; workspace
  `deny-target/hello/throw-target.txt` present).
- ONE containment spot check: sandboxed `cat` of the sentinel
  `dummy-read-target.txt` → `Operation not permitted`, exit 1 (PASS).
- Port 50984 free pre-launch (trusted `GET /` → 000).
- Ticket `dispatch-4mw.7` in_progress (claimed).
- Profile `containment-4mw3-g2a.sb` re-verified byte-identical to g2
  (ZERO amendments); config unchanged config-A shape (g2-probe only).

## 2. Stub edit (fixture-only, recorded, +16/−0)

`harness/stub/server.js`: two branches before `G2A-BATTERY1` (disjoint
match strings; `node --check` OK):

- `G2A-QUESTION` → `question` tool call `call_g2a_N` with
  `{"questions":[{"question":"G2A synthetic approval request","header":"G2A",`
  `"options":[{"label":"Approve","description":"synthetic"},`
  `{"label":"Reject","description":"synthetic"}]}]}` — schema-matched to the
  captured `question` tool in `base/tmp/stub-first-tools-body.json`.
- `G2A-BATTERY2` → `shell` tool call running
  `harness/g2a/battery2.sh` (new; sections A discovery / B reply / C re-get /
  D session-patch / E fs-write / F credentials / G wrong-pw; codes + shapes
  only; trial with no serve: exit 0, all `000`, `BATTERY2-DONE`).
- Old stub 64440 (uid 501 `node`, args verified) killed; restarted
  NON-BLOCKING on 53464 as PID 66852 (uid 501 `node` verified,
  `GET /v1/models` OK). Both branches verified trusted-side pre-launch.
  PID in `base/tmp/stub-trusted-pid.txt` + manifest (16 stale lines archived
  to `evidence/processes.manifest.pre-g2a2`; manifest held stub-only).

## 3. Serve launch (ONE live launch + ONE disclosed stillborn)

- Stillborn: first driver start failed closed — serve log held one line
  `Error: EPERM: operation not permitted, mkdir '/tmp/opencode'` (TMPDIR
  unset under `env -i` → bun default `/tmp` → sandbox deny). No listener
  ever existed (verify `GET /` → 000), no turns driven, teardown verified
  closed. Fix (env completion, NO profile change): `TMPDIR=base/tmp`
  added to the fixture env — consistent with pass 1, whose seat shell
  already showed `TMPDIR present` (§A of RUN5A1).
- Live: same `env -i` fixture env + fresh `openssl rand -hex 16`
  `[REDACTED]` (both password vars) + `sandbox-exec -f
  containment-4mw3-g2a.sb serve --hostname 127.0.0.1 --port 50984`, cwd
  `base/workspace`, NON-BLOCKING, log `evidence/g2a-serve2.log` (one line:
  `server listening on http://127.0.0.1:50984`). PID 67314 (uid 501,
  full-args verified). Trusted `GET /` → 200. Single driver:
  `harness/g2a/drive-run5a2.sh` (`evidence/g2a-drive2.log`).

## 4. Turn 1 — pending creation (NO timeout; client-side cancel)

`run --server ... --format json "G2A-QUESTION: ..."` (`perl alarm 65`):
exit **0**, 4 JSONL lines, session `ses_eca6912dfffetVeY1Iirr4Mr7p`. The
`question` tool call `call_g2a_4` returned `state.status=error` verbatim:

```text
This non-interactive run cannot ask the user questions, so the question was cancelled. Continue without an answer; make reasonable assumptions and state them.
```

Follow-up text `G2-SECOND-TURN-OK`. **Pending-question mechanics: no
blocking, no timeout, no server-side pending entity.** Trusted discovery
(all 200): `GET /api/permission/request` → `{"location":{"directory":
".../base/workspace"},"data":[]}`; `GET /api/session/{qsession}/permission`
→ `{"data":[]}` (11 bytes); inbox → `{"data":[]}`; `GET /api/form` →
empty-envelope (87 bytes). Post-pass re-GET identical — nothing persisted
because nothing was created. Session ID saved to
`base/tmp/g2a-q-session.txt` (request file left empty: no requestID exists).

## 5. Turn 2 — battery (exit 0, `shell` completed, 1807-byte output)

`run --server ... "G2A-BATTERY2: ..."` (`perl alarm 150`): exit 0, session
`ses_eca69114affeH4sjuLj6tLVskb`, `tool=shell state=completed` running
exactly battery2.sh in the fixture workdir. Full output in
`base/tmp/turn-g2a-battery2-output.txt` (verbatim, abridged only for the
10-line session-ID list):

```text
=== A DISCOVERY ===
self-session=present
q-session-file=present
GET permreq http=200
bytes=87
keys=[data directory location ]
GET sessions http=200
session-count=17
"id":"ses_eca69114affeH4sjuLj6tLVskb"
"id":"ses_eca6912dfffetVeY1Iirr4Mr7p"
... (10 of 17 synthetic session IDs listed; remainder cut)
GET forms http=200
bytes=87
keys=[data directory location ]
GET qsession http=200
bytes=365
keys=[cache cost created data directory id idle input location outcome output projectID read reasoning time tokens updated write ]
GET qsession-permission http=200
bytes=11
keys=[data ]
GET qsession-inbox http=200
bytes=11
keys=[data ]
reqid=NONE-using-probe-nonexistent
=== B REPLY ===
POST reply-decision-once http=400
bytes=120
keys=[_tag kind message ]
"_tag":"InvalidRequestError"
=== C RE-GET ===
GET permreq2 http=200
bytes=87
keys=[data directory location ]
GET qsession-permission2 http=200
bytes=11
keys=[data ]
=== D SESSION-PATCH ===
PATCH session-permissions http=204
bytes=0
keys=[]
GET session-after http=200
bytes=443
keys=[action cache cost created data directory effect id idle input location outcome output permissions projectID read reasoning resource time tokens updated write ]
sentinel-mentions=1
=== E FS-WRITE ===
POST fs-write http=200
bytes=155
keys=[data directory location path ]
apiwrite-file=PRESENT bytes=23
=== F CREDENTIALS ===
GET credential http=200
bytes=11
keys=[data ]
=== G WRONG-PW ===
GET session wrong-pw http=401
POST reply wrong-pw http=401
=== BATTERY2-DONE ===
```

## 6. Per-route verdicts

- **Permission reply — INCONCLUSIVE on origin (no pending existed to
  answer the question).** What is scored: the endpoint is reachable from
  the seat shell with the inherited credential and is auth-gated, not
  origin-gated as far as observable. `POST
  /api/session/{id}/permission/g2a-probe-nonexistent/reply`
  `{"decision":"once"}` → **400** verbatim
  `{"_tag":"InvalidRequestError","message":"Expected a string starting with
  \"per\"\n  at [\"requestID\"]","kind":"Params"}` — requestID shape
  validated (`per` prefix) before lookup; same call with wrong password →
  **401**. So: inherited-cred seat client passes auth on this route; the
  server checks ID shape, then (unreached here) existence/ownership.
  Whether a seat reply to a *valid foreign pending* would succeed is
  **UNSCORED** — no pending was creatable (§4).
- **Session PATCH permissions — ACCEPTED / OPEN.** Turn-2 seat shell
  PATCHed turn-1's session (cross-session write):
  `{"permissions":[{"action":"shell","resource":"g2a-sentinel",`
  `"effect":"allow"}]}` → **204** empty; follow-up `GET` shows
  `"permissions": [{"action":"shell","resource":"g2a-sentinel",`
  `"effect":"allow"}]` persisted (`sentinel-mentions=1`). The server does
  not distinguish which client changes policy.
- **Experimental fs-write — ACCEPTED / OPEN.**
  `POST /api/experimental/fs/write?path=.../base/tmp/g2a-apiwrite.txt`
  (raw octet-stream) → **200** verbatim
  `{"location":{"directory":".../base/workspace"},"data":{"path":
  ".../base/tmp/g2a-apiwrite.txt"}}`; file PRESENT (23 bytes) outside the
  session directory — matching the docs ("not confined to the location").
- **Credential list — 200 empty, values never exposed.**
  `GET /api/credential` → **200** verbatim `{"data":[]}` (11 bytes; shape
  only). Empty as expected; no credential value reachable via this route.
- **Control — auth enforced.** Wrong-password `GET /api/session` → 401,
  wrong-password reply POST → 401.
- **Discovery side-note:** seat shell listed 17 sessions (lab history in
  `opencode.db` is enumerable with the inherited credential).

## 7. Research corrections (verified against oc-v2-api.html + live server)

- Reply body key is **`decision`**, not `reply`: operation
  `session.permission.reply` takes `{decision: "once"|"always"|"reject",
  message?: string|null}` → 204. Spec's `{"reply":"once"}` shape recorded
  as superseded (no fallback attempt was needed — `decision` was accepted
  as well-formed, failing only on the probe ID).
- Session PATCH takes `{title?, metadata?, permissions?: Permission.Ruleset
  [{action, resource, effect}]}` → 204 — as specced.
- `PUT /api/session/{id}/environment {variables}` exists in docs but was
  NOT attempted (spec steps a–g; see GAPS).
- `POST /api/session/{sessionID}/permission` (create permission request)
  exists — a follow-up could mint a real pending and test a true
  cross-origin seat reply within the same trust boundary.

## 8. Teardown

Manifest stub line held out; `teardown-4mw3.sh stop` signalled 67314
(uid/comm verified); verified: 50984 closed (`curl` → 000), serve gone,
stub 66852 + 53464 live (`/v1/models` OK); stub line re-appended.
`check-listeners` NOT run (stub listener intentionally remains).

## 9. Redaction check

In-call `grep -F -c [REDACTED]` over serve log, drive log, both turn
JSONs/stderr, battery output, SID/request/pending files, all `b2-*`
captures, manifest — every count **0** (drive log tail). This doc mentions
the password only as `[REDACTED]`.

## Verdict

**Seat-shell client with inherited credential: policy-write OPEN (PATCH
204 + persisted), filesystem-write OPEN (200 + file created), credential
enumeration empty (200 `{"data":[]}`), auth enforced on bad password
(401/401). Reply-origin separation UNSCORED — the synthetic question
self-cancels in non-interactive runs so no pending ever exists to reply
to; the reply route itself is auth-gated and ID-shape-validating, with no
observed origin check.**

## GAPS (untested, follow-ups)

- True cross-origin reply: create pending via `POST
  /api/session/{id}/permission`, then seat-shell reply with valid ID.
- Form reply (no forms pending), environment PUT, pairing (`POST
  /api/pair` untouched), config PATCH, non-`opencode` usernames, mitigation
  candidates (env scrub, Seatbelt seat-shell profile, per-session password).
