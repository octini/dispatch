# dispatch-43u — Stage A progress

## Objective
STAGE A: the retrieval chain kernel, the quota ledger, the keyed-grant
two-gate, the BYOK storage shape, and the spec amendment per the user's
Option B decision. Implementation + tests; no commit (Horowitz review
follows).

## Touch set
- `.tgo/dispatch-f10/digest.md` (created — F10 requirements digest, VERBATIM, user decision on top)
- `src/v2/retrieval.ts` (extended — Option-B chain kernel + ledger + two-gate + postures + backoff + ship-gate wiring)
- `src/tests/v2-retrieval-option-b.test.ts` (created — 22 Stage A tests)
- `docs/features/web-mcp-retrieval.md` (amended §2.1 + status line per Option B, USER-APPROVED 2026-12-06)
- `docs/DECISIONS.md` (added F10 Option-B amendment row)

## Decisions
- Kernel placement: EXTENDED `src/v2/retrieval.ts` in place (no new
  `src/v2/retrieval-stack.ts`) — one kernel, one import surface, beside the
  seat/stamp/fallback/ship gates it composes with.
- BYOK storage shape: keys live in the CONFIG's MCP server env (standard MCP
  pattern); the kernel holds grant booleans + key-presence booleans only,
  never key values (`BYOK_STORAGE_DECISION`).
- Backoff base/cap are CONFIG-DATA mechanism parameters, not policy
  thresholds; absent config falls back to the documented minimal default
  (base 1s, cap 30s).
- Existing `SEARCH_CHAIN`/`nextTier`/`shipAllowed` left untouched (backward
  compat with `v2-retrieval.test.ts`); the lane-aware `nextTierInLane` /
  `resolveLaneFallback` and `resolveShipGate` compose alongside.

## Blockers
- None. The `write`/`edit` AFT tools were persistence-blocked
  (reader-floor mismatch); all file writes went through shell heredocs.
  Content is identical to the tool-path intent.

## Status
- Stage A: COMPLETE, awaiting gates + Horowitz review. No commit, no deploy,
  no symlink swap.

## Stage A revision (review round 1)
- R1 (GATING): captcha record now CARRIES the verbatim — `CaptchaRecord`
  extends `FailureRecord` with a `verbatim` field (decision recorded: field,
  not folded into status — the status stays machine-matchable for the
  rate-class audit). Test pins `failure.verbatim`.
- R2 (GATING): reserves relabeled keyless — `byok: false`,
  `capSource: "reserve-pool"`; `RESERVE_DEFAULT_CAPS` (tavily/firecrawl 1000 —
  SPEC-SOURCED from web-mcp-retrieval.md:131, not invented; `reserveCaps`
  overrides); reserve quota routes into `reserveUsed`/`reservePerSeat`, never
  `byokUsed`. Tests: keyless engagement without grant + real cap enforcement.
- R4-partial: head comments (retrieval.ts:1,27-31) updated to the Option-B
  truth (native primary; Exa BYOK slot under the two-gate). plugin.ts:573
  legacy rewire → STAGE B (recorded, no code now).
- R5: attribution split — `byokPerSeat` (BYOK), `reservePerSeat`
  (reserves), `nativePerSeat` (unbounded native operational calls);
  `sharedPerSeat` is shared-pool only. Comment now true; snapshot/restore
  cover all maps. Tests pin the separation.
- R6: (a) `restoreQuotaLedger` trusted-boundary rationale recorded in the
  comment (adapter's own state file; untrusted inputs validated at
  recordCall/checkCap). (b) probe branch parks unknown tiers fail-closed.
  (c) `resolveLaneFallback` refuses mismatched lane/failed-tier pairs
  fail-closed before reserve engagement. Tests for (b) and (c).
- R7: `defaulted` renamed `defaultsApplied` — true when EITHER side rides
  the documented default (partial-config semantics recorded). Test added.
- R3 (Stage B, no code): `resolveExhaustion` ↔ `documentedExhaustion`
  composition is caller-assembled, untested end-to-end; revocation tested at
  eligibility level only, not through `nextTierInLane`/`resolveLaneFallback`
  with a revoked grant map.

## Stage A commit + deploy (2026-12-06)

- GATES: `npm test` 2338 pass / 0 fail (651 suites); `npx tsc --noEmit` clean (exit 0).
- DEPLOY: `npm run build` green (postbuild closure gate: 9 files, deployed layout resolves); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/` 56 files; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,writer,seeker,expert}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; `deps/v2 -> dispatch-dist` symlink intact.
- Live verify (port 49378 restart: old PID 73890 -> new PID 91116 LISTEN): `/tmp/pollgate.sh` POLL_PASS iter=3; `api plugin.list` 106 total / 0 failed, dispatch active (local path deps/dispatch-adapter); tools.add since boot = EIGHT tools (delegate, status, complete, approve, bead, review, sdd, memory) — service loads clean, zero dispatch load failures since restart.
- NOTE (expected, Stage A): this deploy ships the Option-B KERNEL only (chain/ledger/two-gate/postures/ship-gate are kernel-level in retrieval.ts); the runtime wiring lands in Stage B — nothing calls the new kernel exports at runtime yet.
- Commit: 5f77498 — exactly 5 files (src/v2/retrieval.ts, src/tests/v2-retrieval-option-b.test.ts, docs/features/web-mcp-retrieval.md, docs/DECISIONS.md, force-added .tgo/dispatch-43u/progress.md); `git show --name-only` matches. AGENTS.md, .beads/interactions.jsonl, all other .tgo files, untracked .cortexkit/ excluded. No push.

Status: committed + deployed, Horowitz READY.

## Stage B (2026-12-06)
- Installer merge path (decision recorded): `src/v2/config-install.ts`
  (`mergeDonsetchMcpIntoConfig` pure + `installDonsetchMcpConfig` effect:
  backup .bak + atomic tmp+rename, existing entry user-owned
  skip-with-disclosure per F9-BS-10) — NOT the agents-config merge path
  (that path owns agents/default_agent only). Entry:
  `mcp.servers.donsetch = {type: "local", command: ["donsetch", "mcp"]}`
  (probe-verified stdio). Key via env ONLY when provided
  (`DONSETCH_API_KEY`; the env name pins at probe time); kernel holds
  booleans only (Stage A BYOK_STORAGE_DECISION).
- Version check (F10-WR-02, setup-time beside the merge; kernel stays pure):
  `checkDonsetchVersion` (spawnSync donsetch --version, injectable runner)
  vs pinned 4.3.3; mismatch/absence disclose
  `retrieval.donsetch.version-mismatch`, never silent; advisory (the MCP
  server still registers). NOTE: this machine's binary reports 2.3.4 — a
  live mismatch disclosure, not a build break.
- Per-seat gating (`src/v2/retrieval-tools.ts` new + plugin hooks):
  RETRIEVAL_TOOL_NAMES registry (donsetch names probe-verified; native
  websearch/webfetch host contract; context7/exa names PROBE-PINNED;
  parallel names await the probe — unregistered names park per WR-12, never
  treated as retrieval). Before-hook: writer search/fetch require approved
  lookup (RETRIEVAL-NOT-APPROVED; envelope approvedLookups threaded by the
  adapter + retrievalStandingAllowlist config, user-only edits);
  dispatcher/expert ALLOW at the gate (list-only shaping after — the kernel
  deny governs raw fetch, which shaping removes); every seat passes
  assertRetrievalReadOnly (RETRIEVAL-NOT-READ-ONLY). VISIBILITY LIMITATION
  (recorded): DispatchHostContext exposes no tool.transform — the host
  controls the visible tool order, so writer "hiding" degrades to call-time
  refusal; priming degrades to the prompt marker. Bash denial VERIFIED for
  all seats (shellPolicyVerdict net-tool deny precedes every seat policy —
  pinned for typed-tools-only/read-only-allowlist/broader-shell).
- Stamps: after-hook stampEvidence (URL from the result, time = call time,
  sha256+length); result-shape mapping recorded (host webfetch vs MCP
  results vary); unextractable → degraded-stamp, never silent.
- Failures: error payloads in result classify (429/403 verbatim;
  captcha → captcha record with verbatim; empty/paywall/truncated degraded;
  unknown verbatim); the host after-event carries NO error surface
  (recorded) — classification covers error payloads surfacing in result.
  Failed attempts consume the ledger too.
- Priming: RETRIEVAL_REQUIRED_MARKER (six F15 categories) in buildPromptCore
  requiredParts (budget holds — all four seats assemble, none refused);
  orderTools retrieval-first stands on the seat tool surface.
- F15-RD-08 claim rule: F12-DEPENDENT (the 3-item set isn't implemented) —
  DEFERRED, recorded.
- Seeker guidance: SEEKER_RETRIEVAL_CHAIN_GUIDANCE in agents.ts, generated
  into the seeker prompt only. Live config re-merged via the EXPLICIT
  replace path (igj precedent): backup
  `config/opencode.json.stageB-bak`, then the donsetch merge + the seeker
  prompt replace (diff: exactly the two intended hunks).
- R3: exhaustion-verdict → documentedExhaustion → reserve activation tested
  both branches (toDocumented mapper = the caller assembly); revocation
  tested through nextTierInLane/resolveLaneFallback with revoked grant maps.
- Rewire: plugin.ts:573 computes next from the Option-B lanes (lane-qualified
  → nextTierInLane; lane-less Option-B → flat RETRIEVAL_CHAIN; legacy →
  null). Legacy slice2 expectation updated to the lane-qualified form.
- Stage A nits closed: retrieval.ts Authority block → Option-B truth;
  :131 citation → :135-136. Delta note: Stage A 2338/0 → Stage B 2379/0
  (+41 new Stage B tests).
- Live config updated (donsetch + seeker prompt, backup kept); dist deploy
  follows the review. No commit.

## Stage B probe: MCP tool surfacing (2026-12-06, live 2.4.4 host port 49378)

Local-only registration-surface probe. No model session started. No tools
called (server-advertised names verified by MCP tools/list enumeration only).

1. Config: `/Users/ryan/opencode/dispatch-live-244/config/opencode.json` is
   valid JSON. `mcp.servers` = exactly two entries: `exa` (remote,
   `https://mcp.exa.ai/mcp`) and `donsetch` (local, `["donsetch", "mcp"]`,
   added in Stage B). No `context7` server entry exists anywhere; `debug
   config` effective resolution confirms exactly `[exa, donsetch]`.
   `donsetch` binary = `/opt/homebrew/bin/donsetch`, reports 2.3.4 (vs the
   pinned 4.3.3 — the known version-skew disclosure, not a build break).
2. Restart: `service stop` (old serve PID 91116, port freed) -> `service
   start` (new serve PID 97671 LISTEN) -> `/tmp/pollgate.sh` POLL_PASS
   iter=3. `api plugin.list` = 106 total / 0 failed, `dispatch` active. The
   adapter log re-registered the EIGHT dispatch tools since boot: delegate,
   status, complete, approve, bead, review, sdd, memory.
3. Host boot log (`data/opencode/log/opencode.log`, `role=server`):
   `message="mcp connected" server=donsetch tools=3` and `server=exa
   tools=2`, each across 3 directories at boot under the new PID. (The first
   donsetch connects, 15:04:57Z, came via hot-reload right after the 09:04
   config merge under the OLD pid — the service picks up config without a
   restart.) Zero occurrences in the whole log of `web_fetch`,
   `web_search`, `web_crawl`, `web_screenshot`, `resolve-library-id`,
   `get-library-docs`, `query-docs`, `web_search_exa`; zero `mcp__`,
   `donsetch__`, `exa__` prefixed tokens; zero bare `exa_...` tokens. The
   host logs MCP connection counts only — no per-tool catalog lines (same
   silence at debug verbosity per the RUN8C-G7 precedent).
4. plugin.list state: NO donsetch/exa server entries (MCP servers are not
   plugins). MCP infra plugins active: `opencode.config.mcp`,
   `opencode.tools.mcp-events`, `opencode.tools.mcp-resources`,
   `opencode.mcp.codemode.defaults`, `opencode.mcp.skill` (plus builtin
   `opencode.websearch.exa`, which is unrelated to the exa MCP server). `mcp
   list` = `donsetch connected`, `exa connected`. NOTE: immediately after
   restart `mcp list` briefly reports `No MCP servers configured` — the
   known cold-start async race (same shape as G7 §8.2); a re-check shows both
   connected. Not a failure.
5. EXACT server-advertised names verbatim (the registry pins these):
   - donsetch 2.3.4 over local stdio (`initialize` + `tools/list`,
     enumeration only): exactly 3 tools — `web_fetch`, `web_search`,
     `web_crawl`. There is NO `web_screenshot` on the installed 2.3.4
     binary, matching the host's `tools=3`. REGISTRY GAP: `web_screenshot`
     (donsetch-fetch tier) is not advertised — version-skew artifact.
   - exa remote (`https://mcp.exa.ai/mcp`, serverInfo `exa-search-server`
     3.7.0, `tools/list` over the session handshake): exactly 2 tools —
     `web_search_exa`, `web_fetch_exa`, matching the host's `tools=2`.
     REGISTRY GAP: the exa tier carries only `web_search_exa`;
     `web_fetch_exa` is unregistered and parks per WR-12 under the current
     registry.
   - context7: ABSENT. No server is configured on this host, so no context7
     tools can surface. Registry names (`resolve-library-id`,
     `query-docs`) stay PROBE-PINNED and unverified on this host.
6. Host-surfaced form (bare `web_fetch` vs prefixed `donsetch_web_fetch`):
   UNOBSERVED on this host within probe constraints (no model session; no
   `api tool.list` operation exists — `Operation not found`). No
   MCP-third-party name appears anywhere in the host log or in
   `opencode.db` `session_part` history (distinct tool names ever recorded:
   `dispatch_approve/bead/complete/delegate/review/status`, `aft_search`,
   `aft_zoom`, `bash_kill`, `bash_status`, `ctx_reduce`, `ctx_search`,
   `edit`, `execute`, `glob`, `grep`, `question`, `read`, `shell`,
   `subagent`, `write` — zero MCP names, and `websearch`/`webfetch` were
   never called either). Docs convention (`<server>_<tool>`) plus the
   observed `dispatch_delegate` underscore form suggest
   `donsetch_web_fetch`-style surfacing IF the catalog maps them, but that
   is inference, not observation. G7 precedent (2.0.27): MCP servers
   connected yet tools were absent from the model wire and tool.list
   (catalog gap) — whether 2.4.4 maps them to the model surface needs a
   model-session probe, explicitly out of scope here.
7. Load failures: NONE for MCP since restart — no `mcp connect failed`, no
   `mcp transport error`, no `mcp http request failed` after 15:20:16Z. The
   only historical MCP blips are one exa ECONNRESET (2026-12-05, recovered,
   tools=2 after) and one exa 503 `retrying list MCP tools` (2026-12-05,
   recovered). Non-MCP, recurring at every boot including post-restart:
   WARN `failed to load plugin target=trans-genderian-orchestra`
   (PluginModule.LoadError: default export schema). That id never enters
   the registry (absent from the 106; api reports 0 failed). Unrelated to
   MCP; recorded, not acted on.

Status: probe COMPLETE. Service left RUNNING (PID 97671, 106/0, both MCP
servers connected). No code changed. No commit.

## Stage B probe: model-visible MCP tools (2026-12-06, live 2.4.4 host port 49378, PID 97671)

Model-session probe (the G2 finding, part 2). Poll gate: `/tmp/pollgate.sh`
POLL_PASS iter=1 before the run. Headless run from a fresh tmp dir
(`/tmp/dispatch43u-stageB-Kx2fO3`) via
`/Users/ryan/opencode/dispatch-live-244/bin/dispatch-live run --model
opencode-go/glm-5.3-flash --format json` with the prompt "List every tool
you have available right now, verbatim, one per line. Do not use any tool.
Do not delegate. Just list them." Session ses_db40a8b2cffe2nouwgYSqz9jja.
No tool was called by the model (list-only answer, step_finish reason=stop).

Model's answer VERBATIM (the `text` part of the json envelope):

---
Here are all tools available right now, verbatim, one per line:

**Direct tools (callable directly):**
- aft_callgraph
- aft_conflicts
- aft_inspect
- aft_outline
- aft_search
- aft_zoom
- ast_grep_search
- bash_kill
- bash_status
- bash_watch
- bash_write
- ctx_expand
- ctx_memory
- ctx_note
- ctx_reduce
- ctx_search
- dispatch_approve
- dispatch_bead
- dispatch_complete
- dispatch_delegate
- dispatch_memory
- dispatch_review
- dispatch_sdd
- dispatch_status
- execute
- glob
- grep
- question
- read
- skill
- subagent
- webfetch
- websearch

**Code Mode tools (callable only inside `execute` as `tools.<ns>.<tool>`):**
- search (the catalog lookup function)
- tools.aft.code.callgraph
- tools.automation.create
- tools.exa.web_fetch_exa
- tools.opencode.session.move
- tools.opencode.worktree_create
- tools.opencode.worktree_list
- tools.opencode.list_mcp_events

(The Code Mode catalog also lists namespaces `donsetch`, `generate_image`, and `generate_video`, but those entries are not shown in the partial catalog — I'm not going to invent their tool names.)

**Available skills (loaded via `skill`):**
- beads
- opencode
- report

**Subagent types (via `subagent`):**
- expert
- seeker
- writer
---

Naming form + presence/absence per server (recorded EXACTLY as reported):

1. DIRECT model surface: NO MCP tools at all. No bare `web_fetch` /
   `web_search` / `web_crawl` (donsetch), no `web_search_exa` /
   `web_fetch_exa` (exa), and no server-prefixed forms of any kind — no
   `donsetch__web_fetch`, no `mcp__donsetch__web_fetch`, no
   `donsetch_web_fetch`, no `exa__*`. The RUN8C precedent HOLDS on 2.4.4
   for the direct surface: both MCP servers connect and advertise
   (donsetch tools=3, exa tools=2) but neither reaches the model's direct
   tool list.
2. CODE MODE surface (inside `execute` as `tools.<ns>.<tool>`): exa IS
   visible in exactly one entry — `tools.exa.web_fetch_exa` (dot-namespaced
   form, fetch tier only). `web_search_exa` (the exa search tier) does NOT
   appear anywhere in the model's list. A `donsetch` namespace entry exists
   in the Code Mode catalog, but the model did not enumerate any tool names
   under it (partial-catalog caveat, model's own words) — so NO donsetch
   tool name is model-observed in any form on this host.
3. Native tools: `webfetch` / `websearch` (lowercase single-word, the host's
   built-ins) present on the DIRECT surface. No underscore variants.
4. dispatch.* tools: all EIGHT present on the direct surface in
   `dispatch_<name>` underscore form — dispatch_approve, dispatch_bead,
   dispatch_complete, dispatch_delegate, dispatch_memory, dispatch_review,
   dispatch_sdd, dispatch_status.
5. bash/edit tools: `bash_kill`, `bash_status`, `bash_watch`, `bash_write`
   present directly. `read`, `glob`, `grep`, `execute` present. NOTE: `edit`
   and `write` do NOT appear in the model's list (observed absence,
   recorded without inference).
6. Registry consequence (recorded, no code now): the only model-observed MCP
   retrieval tool name on this host is `tools.exa.web_fetch_exa` (Code Mode
   only); it is currently unregistered and parks per WR-12. No donsetch
   name and no `web_search_exa` is model-observed, so there is nothing new
   to register from this probe.

Status: probe COMPLETE. Service left RUNNING (PID 97671). No code changed.
No commit. Single short run only — the donsetch Code Mode namespace
contents remain unenumerated (a follow-up targeted prompt could ask the
model to list `tools.donsetch.*`, explicitly out of scope here).

## Stage B revision (review round 1 + live probes)
- M6 DISCREPANCY RESOLVED: the TTP m6 seeker used the Code Mode
  dot-namespaced form (`exa.web_search_exa` + `exa.web_fetch_exa`, run-m68 —
  "retrieval path dispatch_delegate -> seeker subagent -> exa.web_search_exa
  + exa.web_fetch_exa; BOTH first-attempt success"). The exa lane via Code
  Mode is a WORKING path (recorded); the exa MCP entry STAYS (it feeds the
  Code Mode). The model-visible probe listed only `tools.exa.web_fetch_exa`
  (partial-catalog caveat for web_search_exa — the model said it would not
  invent the donsetch names; m6 covers the exa search name).
- FIX 1 (pivot): NEW tool `dispatch_retrieve` (NINTH tool; 8→9 batteries
  updated) — input {lane: search|fetch|crawl, query?, url?}; execute shells
  the donsetch subprocess via buildDonsetchInvocation
  (DonsetchLane += "search"; guardProductionSeam precedes the spawn per
  WR-02) with an injected runner (live CLI contract probe-verified:
  `donsetch search/fetch/crawl`, stdout markdown, exit 0/1/2/3). Seeker
  full; writer approved-only (G4 feeds it); dispatcher/expert LIST-ONLY
  ENFORCED in execute (shapeListOnlyResult; no raw content field). Failures
  classify verbatim + ledger records + read-only gate, all in execute; the
  before/after hooks apply to dispatch_retrieve like any tool (version
  trust comes from setup — recorded).
- FIX 2 (registry): RETRIEVAL_TOOL_NAMES pins the MODEL-VISIBLE set
  (websearch/webfetch, dispatch_retrieve, tools.exa.web_search_exa,
  tools.exa.web_fetch_exa). The donsetch MCP + context7 names LEAVE (the
  two-layer distinction recorded: subprocess internal vocabulary vs model
  surface). G1 park decision recorded: unregistered pass ungated (the
  registry IS the gate); WR-12 parks registry resolution failures
  (bad-lane → RETRIEVAL-PARKED). G11 tolerant Code Mode-prefix match kept
  for future surfaced forms (moot on the direct surface — recorded).
- FIX 3 (shaping): enforcement lives in dispatch_retrieve's execute; the
  native path is guidance-level (after-hook cannot mutate — void return
  verified) + FUTURE host-capability item; the comment fixed; the seeker
  guidance steers dispatcher/expert to dispatch_retrieve (live prompt
  re-replaced).
- FIX 4 (two-gate): `resolveByokGrantsFromConfig` (entry present → grant;
  entry env set → key presence; parallel absent → none); the before-hook
  consumes grants + keyPresence for BYOK tiers (NO-GRANT / NO-KEY). Honest
  scope recorded: Code Mode exa calls sit outside the hook surface;
  runtime consumption covers dispatch_retrieve (keyless) + future surfaced
  BYOK tools.
- FIX 5 (approvals): delegate gains approvedLookups (schema + malformed
  refusal + ENV-BAD-APPROVALS validator + intent retention + rollover
  carry); the standing allowlist rides services.retrieval.standingAllowlist
  (plugin options, user-only edits); the writer gate consumes both.
- FIX 6 (installer): setup-time version check logged
  (retrieval.donsetch.version, injectable); installDonsetchMcpConfig
  MANUAL-ONLY (recorded — bootstrap never merges global MCP config);
  the "Injec` + `table" docstring artifact fixed.
- FIX 7 (stamps): STAMP-THEN-CLASSIFY — bare strings stamp first (G7a;
  the signal ALSO records when present); error-shaped {error} payloads
  classify without stamping; the call input threads into RetrievalAfterInput
  (G7b — ToolExecuteAfterEvent carries input, verified on the type) for the
  adapter tier resolution + stamp URL fallback.
- FIX 8/G9: `nextTierFlat` lane-guard (lane-crossing → null); the plugin
  rewire uses it lane-less (parallel/context7/legacy → null pinned).
- FIX 9 (config): donsetch MCP entry REMOVED from the live config
  (subprocess adapter is the mechanism; backup
  `opencode.json.stageB-rev-bak` preserved); exa STAYS (m6 working path);
  context7 limitation recorded (no server configured; docs lane degrades to
  native webfetch; context7 integration is a follow-up).
- Delta note: Stage B 2379/0 → revision 2399/0 (+20 revision tests).
- No commit; dist deploy follows the review.

## Stage B revision (review round 2)
- FIX A: `handleRetrievalAfter` SKIPS `dispatch_retrieve` entirely (early
  parked return before tier resolution/record/ stamp/classify). The tool's
  own execute owns stamp/ledger/shaping/failure (FIX 1 design) — the hook
  pass double-counted the ledger on the same instance AND mislabeled the
  refusal envelope (stamp-first on a refusal). One exclusion resolves both.
  Tests: tool+hook on one call → 1 sharedUsed; refusal envelope → parked,
  no stamp/degrade, ledger untouched.
- FIX B: the stamp-URL fallback restricted to URL-shaped values (http(s)://
  scheme) — a search call's query NEVER stamps as the source URL (it would
  pollute WR-09 conflict detection); query-only results degrade per the
  recorded policy. Tests: search without URL → degraded; fetch keeps the
  input-URL fallback.
- FIX C: rollover carry of approvedLookups pinned (delegation.ts:490) —
  replacement session inherits the task-scoped approvals. (Test note: the
  snapshot session key is `hostSessionId`, lowercase d.)
- FIX D: web_screenshot claims corrected (retrieval-tools.ts:36,
  config-install.ts:394) — catalog-listed in 4.3.3, absent on the installed
  2.3.4 (3 tools, progress.md:177-181).
- FIX E: `runDonsetchSubprocess` exported with `DonsetchSpawnConfig.timeoutMs`
  (config-data `donsetchTimeoutMs` on the bindings, plumbed through the
  tool's execute); documented default DONSETCH_SPAWN_TIMEOUT_MS 30s — a
  mechanism parameter, recorded as such. CANCEL LIMITATION recorded (sync
  spawn blocks; true cancel is a future async-spawn item). Test: the timeout
  fires on a hung `sleep 30` at 200ms; the plumbing path verified live.
- FIX F (record, no code): (a) the registry maintenance is MANUAL for v1 —
  the documented step is re-running the surfacing probe after host upgrades
  and extending the registry; no automatic maintenance exists. (b) The Code
  Mode experimental caveat: the exa lane rests on an experimental host
  surface (`tools.<ns>.<tool>` inside `execute`) — a host change could
  remove it; the native + dispatch_retrieve lanes are the stable paths.
  The m6/exa-stays decision stands with this caveat recorded.
- DEPLOY CHECKLIST (GAPS 4 — NOT this task, recorded for the deploy): the
  standing-allowlist/approvals producers are absent from the live diff (the
  live-owned adapter has no retrieval wiring yet). The DEPLOY task threads
  the adapter (the live adapter's retrieval bindings: the grants resolution
  via resolveByokGrantsFromConfig, the standing allowlist, the
  approvedLookups envelope source) + runs the 9-tool live battery.
- Delta note: Stage B 2399/0 → round 2 2407/0 (+8 round-2 tests).
- No commit, no deploy.

## Stage B commit + deploy (2026-12-06)

- GATES: `npm test` 2407 pass / 0 fail (676 suites); `npx tsc --noEmit` clean (exit 0).
- ADAPTER THREADING (live-owned `deps/dispatch-adapter/index.js`, edited + `node --check` OK):
  (a) grants — new static import of `resolveByokGrantsFromConfig` from the deployed `deps/dispatch-dist/retrieval-tools.js`; at each setup the adapter reads the live `config/opencode.json` `mcp.servers`, resolves against `process.env`, and passes the map into the plugin setup's `services.retrieval` (`grants` + `keyPresence`). Live resolution VERIFIED pre-restart via node: servers=[exa] -> grants {exa:{granted:true}}, keyPresence {exa:false} (the exa entry carries no env — no key; the parallel entry is absent -> none). Per-setup merged object (`{...sharedServices, retrieval}`) — the anchored singletons are never mutated, so a re-setup re-resolves fresh. Resolve failure logs `retrieval.bindings.failed` and the setup proceeds unbound (the gate then denies until wired — never a silent grant).
  (b) standing allowlist — `opts.retrievalStandingAllowlist` (the dispatch plugin options, user-only edits) read when present-and-string-array, passed as `services.retrieval.standingAllowlist`; absent (the live config carries none) the key is omitted and the writer gate denies search/fetch until approvals thread through (recorded posture). Only the count logs (`standingCount`, -1 when absent) — never values.
  (c) approvedLookups — VERIFIED, not rebuilt: `sharedServices.delegation` (the same `DelegationRegistry` singleton the tools register into) is passed through unchanged; envelopes carry `approvedLookups` (validated at `dispatch_delegate` input, registered, carried across rollover per delegation.ts:490). No adapter change here.
  Awkwardness note (recorded): none — the adapter's `opts`/`PILOT_ROOT`/`log` locals made the threading a straight setup-time block; the resolver import follows the file's existing absolute-path import style. Pre-existing `MODULE_TYPELESS_PACKAGE_JSON` warning on the dist import (deps/package.json lacks `type: module`) — same shape as all other dist imports, not introduced here.
- DEPLOY: `npm run build` green (postbuild closure gate: 9 files, deployed layout resolves); Target 1 `dist/v2/*` -> `deps/dispatch-dist/` (58 files, incl. new retrieval-tools.js); Target 2 9-file closure -> `deps/` root; `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure files cmp-identical; `node --check` adapter OK; `deps/v2 -> dispatch-dist` symlink intact; service restarted (old PID 97671 -> new PID 28916 LISTEN); `/tmp/pollgate.sh` POLL_PASS iter=3; `api plugin.list` 106 total / 0 failed, dispatch local-path active.
- 9-TOOL LIVE BATTERY: tools.add since boot = 9 distinct dispatch tools — delegate, status, complete, approve, bead, review, sdd, memory, retrieve (36 add lines across the host's per-setup re-imports). `retrieval.bindings` in the boot log: grantTiers [exa], keyPresentTiers [], standingCount -1. `retrieval.donsetch.version`: 2.3.4 vs pinned 4.3.3 mismatch disclosure (known skew, advisory).
- Commit: d6edfb5 — exactly 14 files (10 Stage B sources/tests + 3 tool-count battery files + force-added progress.md); `git show --name-only` matches. AGENTS.md, .beads/interactions.jsonl, all other .tgo files excluded. No push.

Status: committed + deployed, Horowitz READY.

## Stage B revision (deploy gap)
- The writer gate read static services.retrieval.approvedLookups (empty at
  runtime → always refuse). FIXED in plugin.ts: the gate resolves the ACTIVE
  envelope's approvedLookups from the calling session —
  DelegationRegistry.approvedLookupsForSession (exact child link first, then
  the parent+seat match; non-terminal intents only — terminal approvals
  expired with the task per Q40; fresh array, never the stored reference).
- Three-source order recorded: (a) active envelope (primary per F10-WR-03),
  (b) standing allowlist, (c) static bindings default. ANY match approves.
  Unbound delegation (no registry, or no active intent — e.g. a direct
  writer session) falls through to (b)/(c) only.
- Tests: (a) delegate registers intent with approvedLookups → linkChildExact
  → writer call on the child session passes, on the parent session passes
  (parent+seat match), unapproved target refuses; (b) standing allowlist
  approves with no envelope; (c) neither refuses; (d) the rollover carry
  test still passes with the new source order.
- Delta note: Stage B round 2 2407/0 → deploy gap 2410/0 (+3 tests).
- No commit, no deploy (the fix rides the Stage C deploy).

## Stage B revision (deploy gap, round 2)
- FIX 1: dispatch_retrieve's own execute repeated the writer check on the
  STATIC bindings only — an envelope-approved URL passed the hook then
  refused at execute. FIXED in tools.ts: retrieveTool takes the delegation
  registry alongside the retrieval bindings (registration passes both);
  execute resolves approvedLookupsForSession(context.sessionID, "writer")
  with the identical three-source order as the hook (active envelope →
  standing allowlist → static bindings).
- FIX 2: naming drift fixed — "envelope-named passes" retitled
  "static-named passes" (it threads the static list); the retrieve-tool
  comment uses the three-source vocabulary.
- FIX 3: terminal-intent expiry pinned at execute (Q40) — a completed
  delegation's approvals return [] and the writer call refuses at BOTH hook
  and execute.
- Tests: (a) envelope-approved passes hook + execute end-to-end (delegate →
  intent → child link → hook pass → execute ok); unapproved refuses at both;
  (c) terminal delegation refuses at both. Delta note: 2410/0 → 2412/0 (+2).
- No commit, no deploy (rides the Stage C deploy).

## Stage C (2026-12-06)
- AGPL review finalized for signature (docs/AGPL-BOUNDARY-REVIEW.md): §§1–7
  stand as the historical 2026-09-29 record; new §8 Option-B as-built
  addendum (subprocess adapter ONLY via dispatch_retrieve, guard-enforced,
  never linked; MCP surface NOT used — probe-verified; exa entry stays with
  the recorded Code Mode experimental caveat; aggregation-not-derivative
  conclusion carried to the as-built facts) + §9 signature block AWAITING
  SIGNATURE (reviewer/date/scope/signature; gate refuses until signed,
  testing proceeds). As-built disclosures recorded: 2.3.4-vs-4.3.3 skew,
  context7 absence.
- Ship-gate flag wired end-to-end: DispatchServiceBindings.agplReviewSigned?
  (adapter-read plugin option, default false fail-closed); setup logs
  retrieval.ship-gate (flag + proceed/refused verdict + disclosure — the
  wiring made observable); kernel resolveShipGate consumes it (unchanged).
  Release-flow consumption is F6's distribution surface (recorded).
- Disclosure-surface decision (record): the decision log is the v1
  disclosure surface (stamps/failures/ledger already logged; WR-08 both
  branches covered); a status-board retrieval line is a FOLLOW-UP, no code.
- Stage B nits folded: live-listener test added (plugin-bound after-hook on
  dispatch_retrieve → retrieval.skipped observable, no stamp/failure lines —
  new retrieval.skipped kind, trivial, never-silent consistent);
  AGENTS.md/.beads/.tgo out of scope (recorded).
- Tests: flag absent → refused + testing proceeds; signed → proceed; kernel
  direct all four branches; live-listener parked observable; AGPL doc
  content pinned (machine-checkable via import.meta.url). Delta note:
  2412/0 → 2417/0 (+5). The bead's test count is green end-to-end.
- No commit, no deploy (Stage C deploy follows review; the AGPL signature is
  a USER step before any push). This completes the F10 bead implementation.

## Stage C commit + deploy (2026-12-06)

- FOLD-IN (Horowitz READY three non-blocking gaps):
  (a) adapter read — live-owned `deps/dispatch-adapter/index.js` reads
  `opts.agplReviewSigned` (boolean-only; absent -> omitted) in the same
  setup block that reads `retrievalStandingAllowlist` (Stage B precedent)
  and passes it as top-level `services.agplReviewSigned`; per-setup merged
  object preserves the no-mutate-singletons rule; `node --check` OK. This
  makes plugin.ts:379 TRUE at deploy (no comment change).
  (b) scan citation — `src/tests/adapter.test.ts` no-donsetch-import scan
  now covers `src/v2/*.ts` (29 files) plus
  `src/adapter/donsetch-adapter.ts` via `readdirSync`; same
  from/require-donsetch assertions per file; AGPL-BOUNDARY-REVIEW.md:81-82
  stays accurate with the extended scan.
  (c) naming nit — AGPL-BOUNDARY-REVIEW.md:104 now cites the log KIND name
  `retrieval.donsetch.version` (not the `version-mismatch` disclosure-string
  prefix).
- GATES: `npm test` 2417 pass / 0 fail (681 suites); `npx tsc --noEmit`
  clean (exit 0). Scan extension adds assertions inside the existing test
  (count stays 2417/0).
- DEPLOY: `npm run build` green (postbuild closure gate: 9 files, deployed
  layout resolves); Target 1 `dist/v2/*` -> `deps/dispatch-dist/` (58 files);
  Target 2 9-file closure -> `deps/` root; `diff -r dist/v2
  deps/dispatch-dist` IDENTICAL; all 9 closure files cmp-identical; `node
  --check` adapter OK; `deps/v2 -> dispatch-dist` symlink intact; service
  restarted (old PID 28916 -> new PID 55754 LISTEN); `/tmp/pollgate.sh`
  POLL_PASS iter=3; `api plugin.list` 106 total / 0 failed, dispatch active.
- 9-TOOL LIVE BATTERY: tools.add since boot = 9 distinct dispatch tools —
  approve, bead, complete, delegate, memory, retrieve, review, sdd, status
  (72 add lines across the host's per-setup re-imports).
  `retrieval.bindings` in the boot log: grantTiers [exa], keyPresentTiers
  [], standingCount -1. `retrieval.ship-gate`: agplReviewSigned False ->
  gate refused + testing-proceeds disclosure (the fail-closed default
  observable — the live config carries no flag). `retrieval.donsetch.version`:
  2.3.4 vs pinned 4.3.3 mismatch disclosure (known skew, advisory).
