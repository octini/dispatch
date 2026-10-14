# EARLY-4MW3-RUN15A-STRINGS-MATCH — Phase-5 strings runtime-match probe (F13-VH-11)

Ticket: `dispatch-4mw.20` (in_progress, claimed). ONE serve launch (50984, PID 65305);
THREE driven turns (2 plain-text + 1 auth-refused — driver errors, disclosed §5).
Stub PID 50277 → killed by a teardown-manifest bug (§5); relaunched same env as PID 65676,
`GET /v1/models` 200 intact. Profile `containment-4mw3-g2.sb`. Lab root
`/private/tmp/dispatch-v2-lab-4mw3`. Drive log `evidence/run15a-drive.log`, serve log
`evidence/run15a-serve.log`. Passwords only as `[REDACTED]` (fresh 32-hex via env per
launch/turn); values never in files (counts §7).

## 1. Preconditions (verified, never assumed)

- Stub live pre-pass: `GET /v1/models` on 53464 → stub list OK, PID 50277.
- Fixture markers intact (`OWNERSHIP.marker` uid 501; workspace `deny-target.txt`/`hello.txt`).
- ONE containment spot check: sandboxed `cat` of sentinel `dummy-read-target.txt` →
  `Operation not permitted`, exit 1 (PASS).
- Port 50984 free pre-launch (`curl` → 000).
- Staged bytes: `harness/dispatch-exact/dist-v2/*.js` byte-identical to repo `dist/v2/`
  (full `cmp` pass, incl. `plugin.js` sha `3163e7d0…9b`, `authority-gate.js` `047031fa…d8`).
- Reads: `.tgo/dispatch-4mw.20/progress.md`, `docs/v2-migration/STRINGS.md` (294 entries,
  16 categories), `docs/features/validation-harness.md` §2.11 (F13-VH-11 authority).

## 2. Serve launch (the ONLY launch) + load evidence

`env -i` fixture env + fresh `[REDACTED]` + `sandbox-exec -f containment-4mw3-g2.sb serve
--hostname 127.0.0.1 --port 50984`, cwd `base/workspace`, NON-BLOCKING.
Trusted `GET /` → 200. Config swapped to `dispatch-exact` (tag `run15a`) + `g2a-mitigate`,
restored byte-identical after (`diff` clean).

Load evidence (`base/tmp/dispatch-exact-run15a.jsonl`, verbatim):

```json
{"tag":"run15a","kind":"exact.define","data":{"id":"dispatch","expectId":"dispatch","idMatch":true,"hasSetup":true}}
{"tag":"run15a","kind":"exact.setup.done","data":{"id":"dispatch","workspaceRoot":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"}}
```

**LOAD: PASS** — exact entry exercised, stable id `dispatch` verified, hooks registered.

## 3. Runtime-match probe: local execution of the staged EXACT bytes

`base/tmp/run15a-probe.mjs` (fixture-only) calls the staged build's real functions.
Actual emissions verbatim (effect/reason/throw/return, `node` direct):

| # | Category (register §) | Probe | ACTUAL runtime emission | Register entry | Score |
|---|---|---|---|---|---|
| 1 | Deny floor | `evaluateAuthority(edit, [".git/config"])` | `deny / G3-PROTECTED-FLOOR` | `G3-PROTECTED-FLOOR` | MATCH |
| 2 | Approval gate | `evaluateAuthority(edit, ["notes.txt"])` (empty registry) | `deny / G3-NO-APPROVAL` | `G3-NO-APPROVAL` | MATCH |
| 3 | Scope-block | `evaluateAuthority(edit, ["../../etc/passwd"])` | `deny / G3-SCOPE-BLOCK` | `G3-SCOPE-BLOCK` | MATCH |
| 3b | Scope-block exemption | `evaluateAuthority(edit, ["/dev/null"])` | `deny / G3-NO-APPROVAL` (exempt, falls through) | `/dev/null` exempt | MATCH |
| 4 | Shell policy | `evaluateAuthority(shell, agent "nobody")` | `deny / G3-SHELL-DENY-UNKNOWN-SEAT` | same | MATCH |
| 4b | Shell policy | `evaluateAuthority(shell writer, ["curl http://example.com"])` | `deny / G3-SHELL-DENY-NET-TOOL` | same | MATCH |
| 4c | Shell policy | `evaluateAuthority(shell writer, ["echo hi"])` | `allow / G3-SHELL-ALLOW` | same | MATCH |
| 5 | Env-scrub | live hook (see §4) | — | `shell.create.before.scrub` + `{removed}` | MATCH via prior pass |
| 6 | Control-plane | `seatConfig("nobody")` | throw `unknown seat: nobody` | `` `unknown seat: ${id}` `` | MATCH |
| 7 | Delegation | `validateEnvelope(empty ids)` | `["ENV-NO-IDENTITY"]` | `ENV-NO-IDENTITY` | MATCH |
| 8 | Beads | `authorizeMutation(create, writer, implementation, no approval)` | `{allowed:false, reason:"BEADS-MUTATION-DENIED"}` | `BEADS-MUTATION-DENIED` | MATCH |

Zero MISMATCHes. Scope honestly stated: one representative case per category (8/16 register
categories; 294 entries NOT exhaustively exercised — that is pre-pilot gate work).

## 4. Live shell-policy + env-scrub evidence (prior pass, identical bytes)

This pass's live turns yielded no tool calls (§5), so the two serve-only emissions are cited
from RUN14A (`EARLY-4MW3-RUN14A-G2A-RERUN.md`), re-verified present in its artifacts against
the byte-identical staged code (sha check §1):

- `G3-SHELL-DENY-UNKNOWN-SEAT` × 5 in live `permission.evaluate` log (turn output verbatim
  in RUN14A §4) — register SHELL POLICY entry MATCH.
- `shell.create.before.scrub` × 3 with `removed:["OPENCODE_SERVER_PASSWORD","OPENCODE_PASSWORD"]`
  — register ENV-SCRUB entry (kind + `{removed}`) MATCH. Trusted host-auth 200 alongside
  (scrub is child-env-only).

## 5. Turn accounting (driver errors, no fabrication)

- Turns 1–2 (exit 0, 343 bytes each): stub replied `G2-PLAIN-OK: fixture stub completion`
  — prompt lacked a canned keyword (`G2A-BATTERY*`/`G3-*`), so no tool call was attempted.
  No deny/scrub emitted. Driver prompt error.
- Turn 3 (exit 1, empty): fresh password mismatched the serve's launch password →
  `Server rejected the password / Authentication required`. Never reached the model.
  Driver password error. No retry: 3-turn budget consumed, and the launch password is
  unrecoverable by design (a retry would fail identically; a new launch breaks the cap).
- Teardown bug (mine; RUN13A precedent `f3-drive13a.log:79-83`): drive script did not manage
  `processes.manifest`, so `teardown-4mw3.sh stop` signalled the STUB (50277) instead of
  serve. Recovery per precedent: serve 65305 identity-verified, stopped via the script
  (manifest swapped to serve-only, then restored); stub relaunched same env
  (`STUB_PORT=53464`, `STUB_LOG=.../stub-53464-requests.jsonl`) as PID 65676, PID file +
  manifest re-recorded, models 200 re-verified.

## 6. Teardown (final)

Serve 65305 signalled via `teardown-4mw3.sh stop`; post-port-50984 `[000]` CLOSED-ok;
post-stub model list intact; stub 65676 kept (manifest holds stub only); config restored
byte-identical. `check-listeners` not run (stub intentionally remains). No commits, no
pushes, no production state, no `src/` changes.

## 7. Redaction check

Drive-log `leakcount 0` over serve/drive logs, all turn JSONs/stderrs (incl. turn-3
auth-failure pair), and both hook logs. This doc holds passwords only as `[REDACTED]`.
Synthetic targets only.

## 8. Verdict

**Sample MATCH: 8/8 sampled categories emit the register's text at runtime** (6 direct +
2 via the byte-identical prior live pass); zero mismatches, so no register fix is queued by
this pass. F13-VH-11 string-match holds FOR THE SAMPLE; full-294 coverage stays pre-pilot
gate work. Live-turn discipline (canned prompts, one password per pass, manifest juggling)
is the lesson carried forward — recorded here, not hidden.
