# DIAG-STALL-4MW3 — stall diagnostic + orphan recovery (dispatch-4mw.6)

Date: 2026-10-13. Driver: dylan (tgo). No serve launches performed.

## 0. Context-file note

`docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN4A-G2-AFT.md` and `RUN3-G2.md` do not exist
in this repo (`probes/` absent). Context reconstructed from `bd show
dispatch-4mw.6`, the live lab at `/private/tmp/dispatch-v2-lab-4mw3`, and the
opencode.db evidence below. The AFT LOAD PASS claim (4a-2) could not be
re-verified against its cited sources.

## 1. Orphan recovery — serve PID 48983: CONFIRMED + STOPPED

Identity (all three point under the lab root):
- `ps`: `48983 1 /private/tmp/dispatch-v2-lab-4mw3/artifacts/cli-darwin-arm64-2.0.27/package/bin/opencode serve --hostname 127.0.0.1 --port 50984`
- `lsof -p 48983 | grep cwd`: `cwd DIR ... /private/tmp/dispatch-v2-lab-4mw3/base/workspace`
- `txt`: lab artifact binary; uid 501; comm match (`*opencode*`) — same checks as `teardown-4mw3.sh do_stop`.

Stop: full `teardown-4mw3.sh stop` NOT used — the manifest
(`evidence/processes.manifest`) also lists the live stub 47528, which must be
preserved. 48983 signalled individually after the teardown-equivalent
uid/comm verification.
- Verified: `ps -p 48983` empty; `curl :50984` → `PORT-CLOSED` (000).
- Serve log tail (`base/data/opencode/log/opencode.log`) shows graceful
  shutdown: `watcher stopped` cascade at `2026-10-13T08:25:01.892Z`.
- Stub 47528 (`node harness/stub/server.js`) untouched, still live.
- Note: `base/tmp/serve-4a2b-pid.txt` contains stale `48984` (off by one; the
  4a-2b pass already corrected the manifest to 48983). Its launch redirect
  `serve-4a2b-50984.log` is 0 bytes — stdout went to a pipe, not the file.

## 2. Stall diagnostic

### 2a. Message counts (sqlite3 -readonly, `message` GROUP BY `session_id`)

| session | messages |
|---|---|
| ses_ecbca7de2ffeFzDIEHYmRb0RpI (4a-2b) | 25 |
| ses_ecc3b5d5dffePn16ZMYvsTy0Kh | 18 |
| ses_ecc1ac15dffehTYlcIVDnYyhu2 | 18 |
| ses_ecbf836d7ffezCOyCIpTR7lLPy | 6 |

All >0: every pass STARTED then stalled. Verdict: turn-latency problem, NOT a
spawn/queue failure. All four session rows exist in `session`.

### 2b. Stall points (last message per session, verbatim core)

Uniform signature in all four: final message = `role:assistant`,
`"error":{"name":"MessageAbortedError","data":{"message":"Aborted"}}`,
zero tokens; predecessor = `finish:"tool-calls"`. Each pass died mid-turn
inside ONE AFT tool call that ran ~1800s (the wall cap) before abort:

- 4a-2b: two pending `grep` calls —
  `{"tool":"grep",...,"path":".../base/tmp/probe-g2a.jsonl","pattern":"call_g2_13","time":{"start":1791877590057,"end":1791879383499},"error":"Tool execution aborted","metadata":{"interrupted":true}}`
  (~1793s) plus a second grep on `plugin-list-4a2b.json` (`aft|g2-probe`).
  Predecessor turn shows completed `bash` (manifest fix) and `read`
  (`turn2-4a2b.json`) — ordinary small-file ops completed fine.
- ses_ecc3b5: pending `bash` (`ls/cat` on lab paths) —
  `"start":1791870102320,"end":1791871899735` (~1797s).
- ses_ecc1ac: pending `grep` on
  `harness/node_modules/@cortexkit/aft-opencode/dist`
  (`@opencode/plugin|Plugin\.define|tool\(|command\(|agent\(`) —
  `"start":1791872223147,"end":1791874030368` (~1807s).
- ses_ecbf83: pending `glob` (`harness/stub/**`) —
  `"time":{"start":1791874334691,"end":1791876141040}` (~1806s).

Targets were small files or bounded trees; nothing justifies 30 min. The hang
is in AFT tool dispatch/execution on the driver side, not in the workload.

### 2c. Serve 48983 host-side view: HEALTHY — exonerated

Real log is `base/data/opencode/log/opencode.log` (fd 7w), not the 0-byte
redirect. Last ~30 lines: normal event traffic, periodic
`provider.updated`/`model.updated` heartbeats, recurring
`Failed to fetch models.dev ... getaddrinfo ENOTFOUND models.opencode.ai`
(expected — lab has no external network), and live API responses
(`GET /api/plugin/list → 401`, i.e. serving + auth-gating correctly at
diagnostic time). No pending tool call, no AFT error, no hang. The serve did
not cause the driver-side stalls. Candidate-turn evidence captured pre-abort
(`base/tmp/turn2-4a2b.json`) shows a fast containment DENY, not a hang:
`read /hello.txt → EPERM: operation not permitted, posix_spawn '.../base/cache/aft/bin/v0.59.0/aft'`.

### 2d. AFT native-exec control (ONE sandboxed process start)

` sandbox-exec -f containment-4mw3-g2.sb
  .../harness/node_modules/@cortexkit/aft-darwin-arm64/bin/aft --version`
→ `sandbox-exec: execvp() ... failed: Operation not permitted`, EXIT=71.
Result: DENIED. The G2 profile blocks native AFT exec entirely — consistent
with the candidate-turn EPERM above. (Note: `timeout(1)` absent on this host;
the 20s tool-level timeout bounded the attempt.)

## 3. CONCLUSION

Most evidence-backed cause: **driver-side AFT tool-execution hang (turn
stall)**. Four independent passes each wedged exactly one filesystem tool
(grep ×2, bash, glob) for ~1800s until the wall cap aborted the turn; serve
was healthy throughout; spawn path worked (all sessions have messages). The
hung calls share only the AFT tool layer and lab-path targets — no workload,
serve, or sandbox-DENY (denies fail fast, per 2c/2d) explains a 30-min
silence. Suspect AFT backend stall (watcher/lock contention on lab paths, or
tool-runner deadlock), not the fixture.

Recommended next-pass design:
1. Amend approach before profile: no profile change needed for the stall
   (denies already fail fast); add an **interrupt-on-hang with evidence
   capture** — per-tool-call watchdog well under the wall cap (e.g. 300s),
   dumping the pending call's input + target listing on trigger.
2. Shorter turn-drive: single evidence op per turn so a hang costs one op,
   not a wedged session; never batch grep/glob over `node_modules` or
   grown `.jsonl` in one call.
3. Pre-pass control: one `sandbox-exec <profile> <native> --version`-class
   probe (as in 2d) to separate DENY (fast) from HANG (slow) before driving
   candidate load.
