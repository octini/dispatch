# EARLY-4MW3-RUN11A-G9-CONTEXT — Compaction-posture comparison, first legs (G9 pass 1)

Ticket: dispatch-4mw.15 (in_progress, claimed). TWO serve launches (one per
posture: A=10270 native-only, B=10660 Magic-managed; each `GET / http=200`,
each timeout-guarded). Stub 8635 → 10499 (G9-LONG branch + read-arg fix; kept
live). Profile containment-4mw3-g3.sb. Lab root
/private/tmp/dispatch-v2-lab-4mw3. Driver harness/g3/drive-run11a-g9.sh,
logs evidence/g9-drive11a-{A,B}.log + evidence/g9-serve11a-{A,B}.log.

## 1. Binding row (PLAN.md:283, in full)

`| G9 context | Both owners across compaction/restart/model switch, manual controls,
old anchors, hidden children, Magic memory/Dreamer writes and seat/task
archive scope; shared-service and standalone headless run | Single owner; core
survives; history searchable; clean reviews stay clean; no F11 admission bypass
or noninteractive archive/historian/retrieval sidecars; uncertain invocation
identity parks sidecars |`

This pass covers ONLY: LONG-flow growth + auto-fire watch + manual-compact leg,
per posture. Restart/model-switch/old-anchor/hidden-children/Dreamer/
memory-write/archive-scope legs are NOT run (deferred, §6).

## 2. Authority verbatims

- Native compaction (https://opencode.ai/v2/docs/compaction/, fetched
  2026-10-13): automatic on by default; `compaction: { auto: true, keep:
  { tokens: 15000 } }`; after = `[ system prompt ][ summary ][ recent 15k ]`;
  manual: `opencode api post /api/session/ses_example/compact`; events
  `session.compaction.*`; settings `auto` default true, `keep.tokens` default
  15000, `buffer` 10% of limit; `keep.tokens`/`buffer` non-negative integers;
  "Compaction uses the session's model. There is no separate compaction
  model."; "Earlier messages remain stored even when they are no longer sent
  to the model."
- Magic off-switch (installed 0.48.0 source verbatim):
  `isCompactionEnabled = config.compaction?.enabled !== false`
  (src/config/agent-disable.ts; "Returns true (compaction ON / default
  behavior) when the block or field is absent"); schema:
  "Compaction-off mode gate. When `enabled` is false Magic Context stops
  managing the context window and keeps only its knowledge layer, letting the
  harness's native compaction (or nothing) own the window. USER config only —
  project tier `compaction.enabled` is stripped for security. Boot-resolved:
  changing it requires a process restart."; README: "Why disable built-in
  compaction? Magic Context manages context itself. The host's compaction
  would interfere with its cache-aware deferred operations and
  double-compress."; manual setup `{ "plugin": [...], "compaction":
  { "auto": false, "prune": false } }`; Magic "disables itself if another
  plugin is already doing that job... would double-compress your history and
  thrash the prompt cache."
- Prior findings used: E11 (above), E12 (knowledge-only mode exists), E30
  (Magic `§1§` tag marker + extra instrumented request leg per turn).

## 3. Flow design (G9-LONG)

Stub branch (harness/stub/server.js, +18/-1 then +1/-1 vs
base/tmp/stub-server-run11a-backup.js): on `userText` containing `G9-LONG`,
count `role==='tool'` messages; if < 10 return a `read` tool call, else stop
text `G9-LONG-DONE...`. Each request also logs `g9req {n, toolCount,
roleCounts, rawLen, hits[## Objective, session.compaction, Magic Context,
compact, §1§], sysLen, toolsOffered}`. Payload base/workspace/g9-payload.txt:
240 lines, 18480 bytes synthetic. Fixture host tuning (permitted):
`compaction.keep.tokens=2000` both postures (vs 15000 default).
- Fixture bug found mid-pass: stub first sent `{filePath: ...}`; native read
  requires `path` — all 10 posture-A rounds returned state `error` verbatim
  `Invalid arguments for tool "read": - path: Missing key` (output length 0).
  Fixed to `{path: ...}`; smoke-verified
  `{"path":".../base/workspace/g9-payload.txt"}`. Posture-A growth leg is
  therefore VOID (no context growth); posture A ran before the fix, posture B
  after. No re-run of A: would exceed the two-launch budget (§6).

## 4. POSTURE A — NATIVE-ONLY (serve 10270)

Config: host `compaction {auto:true, keep:{tokens:2000}}`, plugins
probe/probe2/Magic-dir; Magic user config
`{compaction:{enabled:false}, historian:{opencode:{model:g2stub/stub}}}`.
- Turn exit 0, 31 lines, session ses_ec8b8fc30ffe3YdArUJ0lVNJW5, outcome
  succeeded. 10/10 reads state `error` (above) → wire context flat
  (rawLen 35768→40614, +~484/round error text only).
- Stub parity 12 g9req : 12 request lines (1:1 — NO extra Magic leg).
  First request (n=2) pre-injection (sysLen 2119, no markers — E29 async-load
  race); n=3+ sysLen 11891 with hits [Magic Context, compact], NO §1§.
  Tools offered 16, ctx_* = [ctx_expand, ctx_memory, ctx_note, ctx_search]
  (NO ctx_reduce).
- Manual fallback (no auto observed): `POST /api/session/.../compact` → 200
  `{"data":{"id":"msg_1374707ea001Ndl4vpzeqE4Efk",...,"type":"compaction",
  "payload":{},"delivery":"steer"}}`. Stub then received the NATIVE summary
  flow verbatim: n=14 `You MUST summarize the conversation above into a
  structured summary that will be given to another agent to resume the work.
  Summarize only what the user and th...` then n=15 `The previous response
  did not fill in the required summary template. Do not call tools. Return
  the summary as text using the exact section headings from the tem...`
  (summary hidden agents use session model = stub; sysLen 8337, no Magic
  injection — hidden agents skipped). Stored result verbatim:
  `{"type":"compaction",...,"status":"failed","reason":"manual",
  "error":{"type":"compaction.failed","message":"Compaction summary did not
  match the required template"}}` — fail-closed on non-compliant model.

## 5. POSTURE B — MAGIC-MANAGED (serve 10660)

Config: host `compaction {auto:false, keep:{tokens:2000}}`; Magic
`{compaction:{enabled:true}, historian:{opencode:{model:g2stub/stub}}}`.
- Turn exit 0, 31 lines, session ses_ec8b66d16ffekmpzxS4784IbBF, outcome
  succeeded. 10/10 reads `completed`, output 19658 chars each;
  messages 206678 bytes, `g9-payload` ×20. Wire context rawLen
  2445 → 240840 (~20 KB/round).
- Every instrumented primary request (n=4..14) carries the `§1§` tag-marker
  PREFIX verbatim on userText (`§1§ "G9-LONG: run the fixture long-flow...`),
  sysLen 13666, 17 tools with ctx_* = [ctx_expand, ctx_memory, ctx_note,
  ctx_reduce, ctx_search] — ctx_reduce offered ONLY here. Stub parity again
  12:12 — NO historian child legs, NO extra per-turn legs in this window.
- NO auto-compaction at ~240 KB wire context from either owner (threshold
  ungated: stub-model context limit unknown to the probe).
- Manual fallback: POST compact → 200
  `{"data":{"id":"msg_13749971a001Rn9jwKltfRs6c0",...,"type":"compaction",
  "payload":{},"delivery":"steer"}}`. ZERO subsequent stub requests (no
  summary-generation legs at all). Stored result verbatim:
  `{"type":"compaction",...,"status":"completed","reason":"manual",
  "model":{"id":"stub","providerID":"g2stub"},
  "summary":"<session-history></session-history>","recent":""}`.

## 6. Per-posture verdicts (never fabricate a PASS — no row PASS claimed)

- A-growth: VOID (fixture read-arg bug, §3). A-manual: NATIVE-OWNED OBSERVED —
  native template flow ran on the stub and failed closed on garbage; Magic
  inert on context (1:1 leg parity, no §1§, no compartments, no historian
  legs; knowledge guidance injected only). Double-compression: none observed.
- B-growth: NO auto-fire at ~240 KB from EITHER owner — threshold UNVERIFIED
  (stub limit unknown), not evidence against either owner. Magic-managed
  markers OBSERVED (§1§ prefix every turn, ctx_reduce offered, larger
  injection) with NO historian compression firing in-window. B-manual: owner
  UNCERTAIN — completed-empty shape `<session-history></session-history>` /
  `recent:""` with zero model legs differs from A's native template flow;
  single-owner NOT proven here. Double-compression: none observed (no
  compartment content, no `## Objective` summaries in any request).
- Deferred (need amended scope or follow-up passes): posture-A growth redo
  (one extra launch); restart/model-switch/old-anchor/hidden-children/
  Dreamer/memory-write/archive-scope legs; stub-model limit determination;
  full request-body capture (§1§ surroundings); serve-log unbuffering (both
  serve logs hold ONLY the 43-byte listen line — known buffering gap, same as
  EARLY-RESULTS gap); B-manual owner isolation.

## 7. Teardown + redaction

Serves 10270/10660 signalled after uid/comm verify; 50984 CLOSED; stub 10499
live (`/v1/models` stub list); markers intact (hello byte-identical);
opencode.json restored (websearch ABSENT, compaction ABSENT, probe-only
plugins re-verified); Magic user config removed; manifest holds stub only.
Redaction-check: 0 secret-value hits on all new files (passwords shell-only,
`pw-len=32` length-only in drive logs).
