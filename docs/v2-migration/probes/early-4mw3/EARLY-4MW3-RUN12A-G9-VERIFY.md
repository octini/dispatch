# EARLY-4MW3-RUN12A-G9-VERIFY — Phase-2 gate: V2-Magic auto-compaction at threshold

Ticket: dispatch-4mw.17 (in_progress, claimed). ONE serve launch (50984, `GET / http=200`,
timeout-guarded single curl check); 2 driven turns used of 3 (turn 1: 14 rounds, host
per-run step stop; turn 2: `--session` continue to 30/30 DONE). Stub restarted once
(19447→39436, G9-LONG loop 10→30 rounds, backup `base/tmp/stub-server-run12a-backup.js`;
PID file updated); stub kept live at teardown. Profile `containment-4mw3-g2magic.sb`
(Magic-amended variant; md5-identical to the g3 profile RUN11A used). Driver
`harness/g3/drive-run12a-g9verify.sh`; logs `evidence/g9-drive12a-verify.log` +
`evidence/g9-serve12a-verify.log`.

Binding row (PLAN.md:283): `| G9 context | Both owners across compaction/restart/model
switch, manual controls, old anchors, hidden children, Magic memory/Dreamer writes and
seat/task archive scope; shared-service and standalone headless run | Single owner; core
survives; history searchable; clean reviews stay clean; no F11 admission bypass or
noninteractive archive/historian/retrieval sidecars; uncertain invocation identity parks
sidecars |`. This pass covers ONLY the Phase-2 verification item (posture-B auto-fire
at threshold + summary shape + historian leg + never-both).

## 1. Config states (verbatim)

Host (`base/config/opencode.json` during probe):
`host-compaction-now= {"auto": false, "keep": {"tokens": 500}}`
`plugins-now=probe,probe2,magic-dir`

Magic (`base/config/cortexkit/magic-context.jsonc` during probe, removed at teardown):
```json
{
  "$schema": "https://raw.githubusercontent.com/cortexkit/magic-context/master/assets/magic-context.schema.json",
  "compaction": { "enabled": true },
  "historian": { "opencode": { "model": "g2stub/stub" } },
  "execute_threshold_tokens": { "default": 5000, "g2stub/stub": 5000 }
}
```
Rationale on record: stub-model limit pins `g2stub/stub → 200000` in
`base/data/magic-context/model-context-limits-opencode2.json`, so the default 65%
threshold = 130,000 tokens (why RUN11A's ~60K-token window never fired).
`execute_threshold_tokens` schema min = 5,000 (installed source
`src/config/schema/magic-context.ts`), so 5,000 ≈ ~20 KB is the lowest reachable
tuning; host `keep.tokens=500` is inert under `auto:false`, recorded per the packet.

CONFIGURATION.md findings (authority): E12 — Magic 0.48.0 supports compaction-off
knowledge-only mode, `historian.disable` distinct; RUN11A §2 installed-source verbatims
(`isCompactionEnabled = config.compaction?.enabled !== false`; project-tier
`compaction.enabled` stripped for security; "Magic Context manages context itself. The
host's compaction would interfere with its cache-aware deferred operations and
double-compress."; manual setup `"compaction": { "auto": false, "prune": false }`).

## 2. Preconditions (verbatim)

- `stub-live-pre=[{"object":"list","data":[{"id":"stub",...}]}]`, `stub-loop=[1]` (30-round active)
- `hello-pre=[G2 fixture read target. ...]`, deny marker intact, `payload-bytes=18480`
- `containment-spotcheck-sandboxed-read=[cat: ...dummy-read-target.txt: Operation not permitted]`
- `pre-port-50984=[000000]` (FREE), `verify-GET / http=200`, `serve-pid=[39564]`
- `magic-store-pre=[context.db context.db-shm context.db-wal model-context-limits-opencode2.json]`

## 3. The long flow (verbatim)

- Turn 1 exit 0 (43 lines), session `ses_ec7f15fdfffezG0lSut21dvVMl`; turn 2 exit 0
  (49 lines, `--session` continue) ending `G9-LONG-DONE: long-flow complete after 30
  tool rounds.` 30/30 reads `completed`, 19,658 chars each.
- Wire context rawLen `2445 → 645193` bytes (monotonic growth, NO reduction at any point).
- Every primary request from n=3 carries the `§1§` tag-marker prefix verbatim with
  `sysLen 13666` and `ctx_reduce` offered (5 ctx_* tools); first request pre-injection
  (`sysLen 2119`, async-load race, same as RUN11A).
- Stub parity 34 g9req : 35 request : 35 response. The single extra request (n=18) is
  NOT a historian child — verbatim userText:
  `§16§ <system-reminder>\nYour next step: call ctx_reduce on the outputs you've already
  used (spent tool outputs (~53k tokens)). Then continue your task.\n</system-reminder>`
  (`sysLen=13666`). The model never called `ctx_reduce` (all 30 tool messages are reads;
  `g9-payload ×60` in session messages).
- Session messages (619,386 bytes) markers: `## Objective:0, summary:0, compact:0,
  Magic Context:0, G9-LONG-DONE:1, g9-payload:60, session-history:0` — no summary, no
  compartment content, no `## Objective` from either owner during the flow.
- Accounting split (mechanism evidence): session record
  `tokens:{input:350, output:175}` (stub-reported 10/5 per leg) vs Magic's own count
  `~53k tokens` in the reminder. Host-side accounting would never cross any threshold;
  Magic self-counts — yet at ~53k (10× the tuned 5,000 threshold, ~40% of the default
  130,000) it issued only the ctx_reduce nudge, never historian execution.

## 4. Manual fallback shape (verbatim, owner-uncertain as in RUN11A-B)

`POST /api/session/.../compact → compact-http=200`
`{"data":{"id":"msg_1380ea806001DvEbo1Lsucn54c",...,"type":"compaction","payload":{},"delivery":"steer"}}`
Stored: `{"type":"compaction",...,"status":"completed","reason":"manual",
"model":{"id":"stub","providerID":"g2stub"},"summary":"<session-history></session-history>",
"recent":"[User]: \"G9-LONG: resume ...\"\n\n[Assistant tool call]: read({...})\n[Tool result]:
Read file ... lines 1-240\n1: G9-PAYLOAD-LINE-0000 ..."}` — completed-EMPTY summary,
raw-transcript `recent`, ZERO subsequent stub legs (no summary-generation requests at
all). messages2 markers: `summary:1 (the empty-tag key), compact:1, session-history:2,
G9-LONG-DONE:2, ## Objective:0, Magic Context:0`. Native template flow (RUN11A-A shape)
absent → never-both holds: no dual compression, no native summary while Magic owns.

## 5. Verdict: NOT VERIFIED → posture A fallback

V2-Magic auto-compaction did NOT fire at threshold: no compaction event, no summary, no
context reduction across 2.4 KB → 645 KB wire (≈160K tokens, past both the tuned 5,000
and the default 130,000 thresholds), no historian child legs (1:1:1 parity + one
reminder leg), Magic store `context.db` byte-identical pre/post (mtime Oct 13 17:03).
What fired instead: Magic-managed markers (§1§, ctx_reduce offered) + one ctx_reduce
system-reminder — management signaling, not auto-compaction. Per the settled slate
(DECISIONS.md item 5) posture A (native-owned) is the fallback. Probable mechanism
(fixture-limitation-flavored, not proven): the historian-execution path did not engage
for the stub-model pairing despite Magic's own ~53k count crossing the tuned threshold;
stub-reported usage (350/175) additionally blinds host-side accounting.

## 6. Teardown + redaction

Serve 39564 signalled via `teardown-4mw3.sh stop` (stale 19447 already gone);
`post-port-50984=000` CLOSED; `opencode.json` restored (compaction ABSENT, probe-only
plugins re-verified); Magic user config removed; stub 39436 live (`/v1/models` stub
list); markers intact. Serve-log gap persists: `serve-log-total-lines=1` (stdbuf -o0
-e0 did not unbuffer; same buffering gap as RUN11A). Redaction-check: 0 secret-value
hits on all new files (password shell-only, `pw-len=32` length-only in drive log).
