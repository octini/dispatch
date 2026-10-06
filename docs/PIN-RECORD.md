# PIN-RECORD — Phase 1 candidate-pin record (Dispatch build)

## 0. Status

Phase 1 candidate-pin record (issue tgo-7lth). CANDIDATES ONLY — nothing
pins finally until Phase 2's confirm step (PS-GATE-08 record-then-confirm;
the primary spec's pin-order disambiguation). All values are
retrieval-recorded; every unverified field is labeled. All scenarios
FUTURE, not executed. No implementation. No installs. No code.

IDs: PIN-01..N for pin candidates, LIC-01..11 for licenses, SCHED-01..12
for the probe schedule.

## 1. THE PIN-CANDIDATE TABLE (grouped)

### (a) F7 work mapping — Copilot Business (docs.github.com/copilot/reference, verified)

Dispatcher/Expert = GPT-6 Astra (provider OpenAI, Powerful tier):

- PIN-01 GPT-6 Astra, per-1M <=272K context: $10 in / $1 cached / $12.50
  cache-write / $50 out.
- PIN-02 GPT-6 Astra, per-1M >272K context: $20 in / $2 cached / $25
  cache-write / $75 out.
- Business pooled AI credits: 1,900/user/mo.

Writer/Seeker = GPT-6 Luna (Lightweight tier):

- PIN-03 GPT-6 Luna, per-1M <=272K context: $0.10 in / $0.01 cached /
  $0.125 cache-write / $0.50 out.
- PIN-04 GPT-6 Luna, per-1M >272K context: $0.20 in / $0.02 cached / $0.25
  cache-write / $0.75 out.

Backups:

- PIN-05 GPT-5.6 Sol (Powerful): $4 in / $0.40 cached / $5 cache-write /
  $20 out per 1M.
- PIN-06 GPT-5.6 Terra (Versatile): $2 in / $0.20 cached / $2.50
  cache-write / $12 out per 1M.

Effort values (xhigh/max per Q41): NOT independently verified — the
public Copilot docs list no max/xhigh tiers; carried as Q41-reported.
Vision: unknown. Tokenizer: not listed.

### (b) F7 Go mapping — opencode.ai/docs/go, last updated 2026-09-24 (verified)

- PIN-07 Dispatcher = glm-5.3-flash (zen/go/v1/chat/completions,
  openai-compatible; $0.15 in / $0.50 out / $0.03 cached per 1M; $60/mo
  limit; est 6,320/5hr, 31,580/mo).
- PIN-08 Writer/Seeker = muse-spark-1.3-contributor (zen/go/v1/responses,
  openai; $0.10 in / $0.20 out / $0.002 cached per 1M; $60/mo limit; est
  45,300/5hr, 226,600/mo; limited regions; contributor tier trains on
  prompts).
- PIN-09 Expert = mimo-v2.6-pro (chat/completions; $0.435 in / $0.87 out /
  $0.003625 cached per 1M; $15/mo limit; est 3,250/5hr, 16,300/mo).
- PIN-10 Backup = deepseek-v4.1-flash (see the promo note in section
  1(f)).
- PIN-11 Backup = mimo-v2.6-flash ($0.14 in / $0.28 out / $0.0028 cached
  per 1M; $60/mo limit; est 30,100/5hr).
- PIN-12 Backup = qwen3.8-flash (zen/go/v1/messages, anthropic SDK; $0.15
  in / $0.47 out / $0.016 cached + $0.20 write per 1M; $30/mo limit; est
  5,400/5hr).

Effort values: Q41-reported, not listed on the sheet. Vision: unknown.
Tokenizer: not listed.

### (c) F16 lens candidates

Go cheap-to-mid provider-diverse (matching the TGO band precedent):

- PIN-13 muse-spark-1.3-contributor (Meta).
- PIN-14 qwen3.8-flash (Alibaba).
- PIN-15 deepseek-v4.1-flash (DeepSeek).

Work cheap-mid Business tier candidates (all GA per the
supported-models + pricing pages):

- PIN-16 GPT-5.6 Luna (Lightweight).
- PIN-17 GPT-5.6 Terra (Versatile).
- PIN-18 Grok 4.5/4.6 (Versatile; $2 in / $6 out per 1M).
- PIN-19 Kimi K2.7 Code ($0.95 in / $4 out per 1M).
- PIN-20 Gemini 3.6-3.8 Flash (promo $0.75 in / $3.75 out per 1M through
  Dec 31 2026).
- PIN-21 MAI-Code-1.1-Flash ($0.20 in / $1.20 out per 1M).

### (d) PS-GATE-10 gpt-5.6 alias — does NOT resolve to Sol

Evidence: the Copilot docs list three distinct SKUs (GPT-5.6 Luna vs Sol
vs Terra) with separate prices/categories; bare "GPT 5.6" is ambiguous.
The Go catalog + /v1/models list only gpt-5.6-luna (no Sol/Terra); a bare
alias on the Go path resolves to Luna if anything. No Sol-alias evidence
found.

Record: the alias is AMBIGUOUS on the work path and LUNA-resolving on the
Go path; the F7-MP-10 distrust rule stands (bare aliases never pin; exact
SKU ids only).

### (e) Thinking variants

The F7 rule (the highest available per seat; max where offered, xhigh
where capped) is Q41-reported; the public Copilot + Go docs list NO
max/xhigh variant range. The "Spark/Grok cap at xhigh" claim:
UNVERIFIED. Per-SKU variant ranges: not listed in either catalog (Copilot
uses Default/Long-context tiers by token threshold; Go lists no
variants). All variant values carried as Q41-reported candidates pending
the Phase-2 live-picker probe.

### (f) Go cost/quota current — the live sheet, 2026-09-24 (5hr = 20%, weekly = 50%)

The per-1M + monthly-limit + request-estimate figures in section 1(b)
stand, PLUS the DeepSeek V4.1 Flash note: the sheet still displays the
"$15 $60 4x - Ends Sep 27" promo at fetch time; the expiry date
(Sep 27) is future relative to the fetch date, CONTRADICTING the dispatch
brief's "EXPIRED 2026-09-27" framing. Conflict recorded honestly: the
sheet state at fetch shows the promo live; the expiry is 2026-09-27; the
brief's expired-framing is flagged as a brief error (the fetch date
(2026-09-24) precedes the expiry).

Peak/off-peak: $0.30 in / $1.20 out peak, $0.15 in / $0.60 out off-peak.

## 2. THE LICENSE-VERDICT TABLE (LIC-01..11, F6-Q4 verify-then-admit)

ALL 11 VERIFIED-PERMISSIVE:

- LIC-01 mattpocock/skills — MIT (github.com/mattpocock/skills/blob/main/LICENSE) — VERIFIED-PERMISSIVE.
- LIC-02 BMAD-METHOD (bmad-code-org/BMAD-METHOD) — MIT + trademark notice — VERIFIED-PERMISSIVE.
- LIC-03 GSD (gsd-build/get-shit-done, archived, moved to open-gsd/gsd-core) — MIT — VERIFIED-PERMISSIVE.
- LIC-04 spec-kit (github/spec-kit) — MIT — VERIFIED-PERMISSIVE.
- LIC-05 MemPalace (MemPalace/mempalace official ONLY, develop branch; impostor warning on repo) — MIT — VERIFIED-PERMISSIVE.
- LIC-06 magic-context (cortexkit/magic-context) — MIT — VERIFIED-PERMISSIVE.
- LIC-07 qmd (tobi/qmd) — MIT — VERIFIED-PERMISSIVE.
- LIC-08 Graphiti (getzep/graphiti) — Apache-2.0 — VERIFIED-PERMISSIVE.
- LIC-09 Letta (letta-ai/letta) — Apache-2.0 — VERIFIED-PERMISSIVE.
- LIC-10 ECC (affaan-m/ECC) — MIT — VERIFIED-PERMISSIVE on search-highlight evidence + repo metadata; the RAW LICENSE fetch is deferred to Phase 2 (noted gap).
- LIC-11 ruflo (ruvnet/ruflo) — MIT — VERIFIED-PERMISSIVE on the same basis; same raw-fetch deferral note.

(obra/superpowers + addyosmani/agent-skills remain the verified-MIT
exceptions on record.)

## 3. THE PROBE SCHEDULE (SCHED-01..12, the PS-GATE-01..11 owners + expected outputs + order)

Phase 2 runs the gates in the primary spec's section-5 order with these
additions:

- SCHED-01 the Pi core/harness re-pin (owner F6/F13; output the pinned
  revision + the harness SHA + drift disclosure).
- SCHED-02 the extension picks (F1/F2/F10/F13; the pinned set with
  provenance).
- SCHED-03 the donsetch adapter-form probe (F10; the recorded selection).
- SCHED-04 the AFT interception probe (F2; the verified mapping or parked
  capability).
- SCHED-05 the Magic Context path-(a)/(b) gate (F12; the recorded path
  WITH THE USER'S WORD before pinning).
- SCHED-06 the TUI tracker prototype (F18; the placement verdict or
  disclosed fallback).
- SCHED-07 the keyless caps probes (F10; the probe-pinned cap record, all
  8 targets, Tavily/Firecrawl as reserves).
- SCHED-08 the SKU + vision-flags confirm (F7/F17; the FINAL pin record —
  this is the Phase-1 candidates' confirm step).
- SCHED-09 the search-slot pin (F10; Exa/Parallel).
- SCHED-10 the gpt-5.6 alias check (F7; the alias-resolution evidence —
  the Phase-1 finding (ambiguous/Luna) gets confirmed or corrected).
- SCHED-11 the OS matrix (F13; both-lanes green).
- SCHED-12 (additive): the ECC + ruflo raw LICENSE fetch (closing the
  Phase-1 gap).

## 4. THE VERIFICATION-CHAIN NOTE + THE PHASE-2 CONFIRM RULE

Phase 1 retrieval executed under the documented TGO chain (berstein
orchestration with claim gates + horowitz independent review + nirvana
band review with the lens substitution recoveries + dylan implementation
+ nas retrieval, all GAPS-reported); every pin candidate carries its
verification state; nothing pins finally until Phase 2.

Phase-2 confirm rule: record-then-confirm; the user sees the pin record
before it finalizes where the specs require it.

## 5. GAPS (carried into Phase 2)

1. The effort/variant values (Q41-reported, unverified).
2. The vision flags (unknown except the model-comparison visuals note).
3. The tokenizer identities (not listed).
4. The ECC/ruflo raw LICENSE fetch (SCHED-12).
5. The DeepSeek promo-date conflict (recorded in section 1(f)).

## 6. Phase 2 — build-experiment records (SCHED-01..12, issue tgo-mxyg, 2026-09-28)

Phase 2 records complete; Phase 3 planning next. Both probe passes landed; this section is the record half. All values retrieval-recorded; all scenarios FUTURE, not executed. No implementation. No installs. No code. Zero decision changes beyond the two recorded user words (SCHED-05 path (a), SCHED-09 keyless trio).

### SCHED-01 the re-pin

- Harness marcfargas/pi-test-harness tag v0.6.1 = 72af5484cdc4bac1c421c86929782fa8a45db959 -> commit b99b1944e4421eedddc25201f93116bbff76af21; HEAD = the same SHA (NO DRIFT). VERIFIED.
- npm @marcfargas/pi-test-harness latest 0.6.1. VERIFIED.
- Pi core live state: npm @mariozechner/pi 0.70.6; npm pi 2.0.5; @earendil-works/pi-agent-core dist-tags {legacy-node20: 0.74.2, latest: 0.87.1}; badlogic/pi-mono HEAD 7cf037c (tags to v0.9.4). VERIFIED.
- The harness CI matrix pins @earendil-works/* 0.74.2 + 0.75.4 — the fork line lags the 0.87.1 latest. VERIFIED (drift disclosed).
- DESIGN NOTE (user-framed): the product targets the CURRENT Pi (the batteries frame's "fresh Pi install"); the harness's CI matrix gains the current line as a named Phase-3 task with the drift risk disclosed.

### SCHED-02 the extension picks

- pi-subagents 0.71.0 (github.com/nicobailon/pi-subagents) — subagents.modelScope enforce:true confirmed (docs/models.md:189; global + per-agent allow-lists; project-over-user). VERIFIED.
- The permissions enforcement surface NOT LOCATED (the F2-PE-13 surface unpinned — the candidate file was wrong; a Phase-3 hunt must find it before any seat-scoped grants pin). UNPINNED — Phase-3 hunt.
- The harness macOS lane ABSENT. VERIFIED (see SCHED-11).
- The MCP adapters: @pi-unipi/mcp 2.20.5 (direct multi-server) vs pi-mcp-adapter 2.37.0 (single-proxy) — both live on npm; the selection is a Phase-3 spec call (candidates recorded). RECORDED, selection open.

### SCHED-03 the donsetch adapter form

- donsetch 4.3.3 (npm dondai1234; a 28.7 kB tarball) ships bin/donsetch.js (CLI spawning the native binary, stdio inherit, signal forwarding), `donsetch mcp` (stdio JSON-RPC), and pi-extension.ts (spawns `donsetch mcp` at session_start, dynamic tools/list -> pi.registerTool() proxy, SHA256-verified binary download from github.com/dondai44423/donsetch releases). VERIFIED.
- Four tools: web_fetch / web_search / web_crawl / web_screenshot. VERIFIED.
- PRIMARY = the CLI/MCP subprocess adapter (the AGPL separate-process boundary). RECORDED (probe result, not a final pin).
- The native pi-extension = fallback candidate only (it registers dynamically-discovered tools in-process), needing BOTH the AGPL-boundary ruling and F2-PE-13 enforceability. RECORDED.
- The LICENSE-text fetch is CLOSED 2026-09-29 (issue tgo-esi6; see PS-GATE-03 pin block): AGPL-3.0-only, sourced. Boundary ruling sourced; user signature SIGNED 2026-09-29 (docs/AGPL-BOUNDARY-REVIEW.md signature block; PIN-RECORD §9.3 item 5 — PS-SEAM-07 satisfied).

### SCHED-04 the AFT interception

- @cortexkit/aft-pi 0.57.2 (cortexkit/aft, MIT) hoists Pi built-ins read/write/edit/grep (+ bash companions bash_status/watch/write/kill). VERIFIED.
- Mutate: write, edit, aft_import write ops, aft_safety restore, ast_grep_replace, aft_delete, aft_move. VERIFIED.
- Read: aft_inspect, aft_zoom, aft_search, aft_outline, aft_conflicts, aft_callgraph, ast_grep_search, lsp_diagnostics. VERIFIED.
- F2-PE-13 note: tool-registration.ts predicates are ONLY "canonical name not in disabled list" — names/prefixes alone under-specify enforcement; the capability+operation+arguments+resolved-targets mapping must be authored per tool before any seat-scoped grants pin (a named Phase-3 task). RECORDED.

### SCHED-05 the Magic Context path gate — USER WORD RECORDED 2026-09-28: PIN PATH (a) (disable-historian + native compaction)

- The probe: @cortexkit/pi-magic-context 0.43.0 exists; path (a)'s mechanism is available (the historian is config-gated; native compaction host-owned); path (b)'s session_before_compact hook is UNCONFIRMED (not found in pi-mono core at probed paths; the ExtensionAPI exposes compact({customInstructions,onComplete,onError}) + read-only sessionManager — a custom-archiver shape is plausible but unproven). VERIFIED (availability) / UNCONFIRMED (path b hook).
- The live cleanliness run (no dual summarization, no data loss, Magic writes confined to its own store) = a Phase-3 VERIFICATION, not a gate (per the user's pin). RECORDED.

### SCHED-06 the TUI tracker prototype

- The Pi ExtensionAPI surface confirmed (core/extensions/types.ts: setStatus, setWidget, setHeader/setFooter/setTitle, registerMessageRenderer/registerEntryRenderer/appendEntry, registerCommand/registerShortcut/registerFlag, dialogs, autocomplete, compact trigger). VERIFIED.
- The mount-visibility probe NOT RUN (needs a live Pi TUI) — a fuller prototype needed; the disclosed rendered-board fallback stands until a panel mounts AND renders visibly (the tgo-hv6 lesson). NOT RUN — Phase 3.

### SCHED-07 the keyless caps (verbatim)

- markdown.new 200 (works keyless). VERIFIED.
- Jina r.jina.ai 401 AuthenticationRequiredError ("blocked from performing anonymous queries due to bad network reputation (AS9009)") — keyless dead from this network. VERIFIED.
- Context7 200 (anonymous search works). VERIFIED.
- TinyFish: api.tinyfish.io unreachable directly (http=000); reaches us indirectly via pi-webaio 1.0.7 (bundles TinyFish Fetch + Firecrawl Keyless Scrape). VERIFIED (indirect only; direct endpoint open).
- Exa x402 PAYMENT_REQUIRED ($0.007 USDC per search on Base/Solana — NO keyless tier). VERIFIED.
- Parallel 401 (failed to resolve API key). VERIFIED.
- Tavily (reserve) 401 (missing or invalid API key). VERIFIED.
- Firecrawl (reserve) 403 ("your IP address looks suspicious... Sign up for a free API key... 1000 credits"). VERIFIED.
- The reserves stay inactive. RECORDED.

### SCHED-08 the SKU + vision-flags confirm

- The Go endpoint (opencode.ai/zen/go/v1/models, 41 ids) exposes gpt-5.6-luna + gpt-6-luna ONLY of the GPT families (NO -sol/-terra). VERIFIED.
- The Zen endpoint (opencode.ai/zen/v1/models, 83 ids) exposes gpt-5.6-sol/-terra/-luna + gpt-6-luna/-sol/-astra. VERIFIED.
- Prices confirmed (the Go sheet 2026-09-24; the usage rule 5h=20%/weekly=50%/monthly=100%). VERIFIED.
- Sol vision = YES (developers.openai.com/api/docs/models/gpt-5.6-sol lists text+image input; image_input supported). VERIFIED.
- Terra/Luna vision = UNKNOWN (the OpenAI detail pages not fetched; the Copilot visuals table lists only GPT-5 mini + Sonnet 4.6). UNKNOWN — open at the confirm.
- The tokenizer = UNVERIFIED (no catalog publishes a token unit). UNVERIFIED.
- The effort vocabulary RESOLVED (the OpenAI reasoning guide): none/low/medium (default)/high/xhigh/max — minimal dropped on 5.6+, max requires 5.6+, ultra is NOT an effort value (it names the product orchestrator / Responses multi-agent beta). VERIFIED.
- The variant values remain API-determined-at-runtime candidates. RECORDED.
- The DeepSeek promo: the sheet STILL displays the "$15 $60 4x - Ends Sep 27" rows one day past the end date (the enforcement unknown; the ZDR footnote: valid through Sep 30 2026). VERIFIED (display state); enforcement UNKNOWN.

### SCHED-09 the search slot — USER WORD RECORDED 2026-09-28: the keyless trio (donsetch scraped-SERP search -> markdown.new -> Context7) CARRIES V1 (the Q8 zero-paid posture holds)

- Exa primary + Parallel fallback remain the KEYED diversity slot (the BYOK upgrades; the F2-Q5 grant rules govern when keys exist). RECORDED.
- The chain-degradation rule: the documented-exhaustion fallback to the Tavily/Firecrawl reserves stands (F10's reserve rule). RECORDED.

### SCHED-10 the gpt-5.6 alias — CONFIRMED + refined

- OpenAI's docs state the bare `gpt-5.6` alias routes to GPT-5.6 Sol; the Go path resolves bare gpt-5.6 to Luna in practice (only gpt-5.6-luna exists there). VERIFIED.
- The PIN RULE: suffixed SKU ids ONLY (gpt-5.6-sol / -terra / -luna); bare aliases never pin (the F7-MP-10 distrust vindicated and sharpened). RECORDED.

### SCHED-11 the OS matrix

- The harness ci.yml (v0.6.1 = HEAD): the verify job ubuntu-latest; the integration matrix os [ubuntu-latest, windows-latest] x node [22,24] x pi [0.74.2, 0.75.4]. NO macOS lane. VERIFIED.
- Per the F13-Q1 override (Windows AND macOS green in v1), a macos-latest lane needs authoring — one matrix entry plus mac-specific install handling (a named Phase-3 task). RECORDED.

### SCHED-12 the raw LICENSE fetches

- ECC (raw.githubusercontent.com/affaan-m/ECC/main/LICENSE) = MIT, Copyright (c) 2026 Affaan Mustafa — CONFIRMED. VERIFIED.
- ruflo (raw.githubusercontent.com/ruvnet/ruflo/main/LICENSE) = MIT, Copyright (c) 2024-2026 ruvnet — CONFIRMED. VERIFIED.
- The Phase-1 gap closes. RECORDED.

## 7. Phase B — RUNTIME PROBES (issue tgo-esi6, live installs + runs; installs per the user's go)

Probe installs ran in /tmp/psgate (never in the repo); no publish, no push, no config changes. npm latests re-checked at probe time.

### PS-GATE-01 Pi core / harness re-pin — VERIFIED, NO DRIFT

- @marcfargas/pi-test-harness: npm latest STILL 0.6.1; installed 0.6.1 OK (macOS/arm64, node 26). dist.shasum 084b400b1d8be9c0a2498728246f511ce3ee2a8c. Tag record stands (v0.6.1 = 72af548 -> b99b194). NO DRIFT vs the 0.6.1 record.
- Pi core live: npm pi 2.0.5; @mariozechner/pi 0.70.6 (installed OK; deprecation note: @mariozechner/pi-ai -> @earendil-works/pi-ai); @earendil-works/pi-agent-core + pi-coding-agent 0.87.1 (installed via harness deps). VERIFIED.
- Fork-line lag stands (harness CI pins 0.74.2/0.75.4 vs 0.87.1 latest). RECORDED.

### PS-GATE-02 extension picks — VERIFIED except selection-open MCP call

- pi-subagents 0.71.0 (npm; tarball packed + inspected): modelScope {enforce, strict, allow-globs, per-agent lists}, project-over-user, load-time rejection of empty allow. VERIFIED (code + docs/models.md:189).
- Permissions surface: exhaustive hunt across pi-agent-core 0.87.1, pi-coding-agent 0.87.1, @mariozechner/pi 0.70.6 (agent loop, TUI modes, ExtensionAPI types) finds NO programmatic tool-permission gate (--approve only trusts project-local files). The earlier gap is now a VERIFIED ABSENCE: F2-PE-13 enforcement lives Dispatch-side (Slice 1 permission-gate.ts). RECORDED.
- Harness macOS lane: Phase-2 ABSENT record stands; the lane is authored in Slice 5 ci.yml (see PS-GATE-11). RECORDED.
- MCP adapters: @pi-unipi/mcp 2.20.5 (direct multi-server) vs pi-mcp-adapter 2.37.0 (single-proxy), npm latests unchanged. Selection stays a Phase-3 spec call. RECORDED.

### PS-GATE-03 donsetch adapter form — VERIFIED live

- donsetch@4.3.3 installed; live `donsetch mcp` stdio run: initialize -> serverInfo donsetch 4.3.3; tools/list -> web_fetch / web_search / web_crawl / web_screenshot. CLI/MCP-subprocess primary VERIFIED (AGPL separate-process boundary). Native pi-extension stays fallback BEHIND the gate.
- donsetch 4.3.3 tarball + license pin — CLOSED 2026-09-29 (issue tgo-esi6, Nas pass verified 2026-09-29): version 4.3.3; integrity `sha512-WKI+LvuZmcejFXJ0Vsh87r6OUIOD4VMneL/67xRBFI4sI7AgqjyuQwnl2bY05NVntPey0HtC08RoJHnbqvglrw==`; shasum `58ddb6156224e7fb636683af33a94b4f7e2f7b9c`; tarball https://registry.npmjs.org/donsetch/-/donsetch-4.3.3.tgz; gitHead `bcbcc488b0310211a0aa977b232659f9dd7d4811`; license AGPL-3.0-only (npm registry license field + tarball package.json + source repo LICENSE at https://github.com/dondai44423/donsetch gitHead bcbcc488b0310211a0aa977b232659f9dd7d4811 + README "AGPL-3.0. Copyright (c) 2026 Bishesh Bhandari."); "or any later version" wording ONLY in FSF template text, never the applied grant (applied grant `-only` per package.json; npm/repo LICENSE copies identical, no conflict).

### PS-GATE-04 AFT interception — VERIFIED (Dispatch-side mapping)

- @cortexkit/aft-pi 0.57.2 bundle inspected: the Pi-path prepareToolDefinitionForRegistration returns the tool UNCHANGED (zero predicate); only a canonical-name disabled-set gates registration; bindToolRegistrationFunnel proxies registerTool (the hook point). No capability/operation/argument/target enforcement exists in AFT — confirmed in code, not assumed.
- F2-PE-13 mapping VERIFIED Dispatch-side: permission-gate.ts (GateToolCall/GateDecision/resolveTargets, deny-log-and-park on unmapped tools). Tool inventory recorded (aft_zoom/delete/search/safety/outline/move/callgraph/inspect/read/grep/bash/powershell/import/edit/conflicts + hoisted read/write/edit/grep/bash).

### PS-GATE-05 Magic Context path (a) — PIN STANDS; live run NOT RUN

- @cortexkit/pi-magic-context latest 0.43.2 (record said 0.43.0): historian is config-gated (config.historian) -> path-(a) mechanism available. session_before_compact IS present in the 0.43.2 bundle (compaction-off mode yields to native compaction) — CORRECTS the Phase-2 UNCONFIRMED.
- Live cleanliness run NOT RUN (needs a keyed model session; no keys in scope) — stays the Phase-3 verification per the user's pin. Reason recorded.

### PS-GATE-06 TUI tracker — NOT RUN; fallback stands

- ExtensionAPI 0.87.1 types: setStatus/setWidget/setHeader/setFooter/registerCommand; NO panel/tab API. Mount-visibility probe NOT RUN (needs a live Pi TUI) — placement UNPINNED; disclosed fallback (statusline + rendered board) stands.

### PS-GATE-07 keyless caps — RE-VERIFIED live (all 8 match Phase 2)

- markdown.new 200. Jina 401 AuthenticationRequiredError, AS9009 bad-reputation block (verbatim captured). Context7 200. TinyFish direct unreachable (000). Exa X402_PAYMENT_REQUIRED ($0.007 USDC). Parallel {"code":16,"message":"No API key provided (C.0)"}. Tavily 401 missing/invalid key. Firecrawl 403 suspicious-IP (verbatim captured). Reserves stay inactive. VERIFIED.

### PS-GATE-09 search slot — user word stands + live support

- Keyless trio carries v1 (SCHED-09 word); live `donsetch search` ran keyless OK just now (7 results, local provider, 3.9s; yahoo/mojeek/google blocked from this network — disclosed). Exa/Parallel remain the keyed BYOK slots under F2-Q5. RECORDED.

### PS-GATE-11 CI lanes — macOS local GREEN; rest CI-only

- dispatch `npm run build` clean + `npm test` 435/435 pass, macOS arm64, node 26.0.0 (engines floor >=22.19 satisfied; matrix asks 22/24 — version skew disclosed, only node 26 on host). VERIFIED (local cell).
- windows-latest + node 22/24 cells NOT RUN (need CI runners; untriggerable without push — refused by scope). ci.yml authors [windows,macos]x[22,24] with mac install handling. Reason recorded.

### THE PIN FILLS

- HARNESS_SHA (F13): RESOLVED-BY-PROBE -> 0.6.1 / shasum 084b400b1d8be9c0a2498728246f511ce3ee2a8c / tag 72af548 -> b99b194 / no drift. (src HARNESS_SHA_PIN flip deferred: tests assert UNVERIFIED; needs a user-worded follow-up.)
- LOCK_TTL + PARK_DEADLINE (F4/Slice 2), STALENESS_MAX_AGE (F18), SNIPPET_BOUND (F10-Q10), FRESHNESS_WINDOW (F15/F10): UNVERIFIED — no probe resolves a chosen value. Snippet evidence only: live keyless snippets observed ~100-200 chars, under the disclosed 280 default.

## 8. GAPS (Phase-B carried)

1. The permissions-enforcement surface hunt (Phase 3).
2. The donsetch LICENSE fetch — CLOSED 2026-09-29 (AGPL-3.0-only, sourced; see PS-GATE-03). Boundary ruling sourced; user signature SIGNED 2026-09-29 (docs/AGPL-BOUNDARY-REVIEW.md; §9.3 item 5) — CLOSED.
3. The Magic path-(a) live cleanliness run + the TUI mount-visibility prototype (Phase 3).
4. The TinyFish direct endpoint (indirect only).
5. The Terra/Luna vision flags + the tokenizer identity (open at the confirm).
6. The DeepSeek promo post-expiry enforcement (unknown).

## 9. Build-pin — user-worded 2026-09-28 (issue tgo-esi6)

Agreed on all. Supersedes the section-7 PIN FILLS deferred note: the five chosen-value pins below are user words, not probe outputs. Zero decision changes beyond these pins.

### 9.1 Corrections (recorded, supersede earlier lines where stated)

- Writer/Seeker price record: Writer/Seeker = gpt-5.6-luna $0.20 in / $1.20 out per 1M short-context. The section-1(a) "GPT-6 Luna $0.10/$0.50" record is RETIRED (it matched no catalog).
- GATE-05: session_before_compact IS present in the Magic 0.43.2 bundle (compaction-off mode yields to native compaction). The Phase-2 "UNCONFIRMED" was wrong. SETTLED per the user's 2026-09-28 agreement on path (a) vs path (b) (build-pin §9 "Agreed on all", issue tgo-esi6): path (a) PINS (disable-historian + native compaction); path (b) = the DOCUMENTED F12 FALLBACK (adopt only if the pilot demonstrates a fidelity gap vs the incremental store); the custom-archiver exploration is CLOSED.
- GATE-02: the Pi permission surface = VERIFIED ABSENCE (agent loop, TUI, ExtensionAPI hunt across pi-agent-core 0.87.1, pi-coding-agent 0.87.1, @mariozechner/pi 0.70.6). F2-PE-13 enforcement = Dispatch-side (our permission-gate).
- GATE-01: harness 0.6.1 + SHA 084b400b + NO DRIFT (tag v0.6.1 = 72af548 -> b99b194; dist.shasum 084b400b1d8be9c0a2498728246f511ce3ee2a8c). Pi core 0.87.1 (the fork-line lag stands: harness CI pins 0.74.2/0.75.4).
- GATE-03: donsetch 4.3.3 MCP stdio verified (initialize -> serverInfo 4.3.3; tools/list -> web_fetch / web_search / web_crawl / web_screenshot). Subprocess primary (AGPL separate-process boundary); native pi-extension stays fallback behind the gate.
- GATE-04: the AFT funnel is name-only (prepareToolDefinitionForRegistration returns the tool unchanged; only a canonical-name disabled-set gates registration). The capability+operation+arguments+resolved-targets mapping = Dispatch-side (permission-gate.ts).
- GATE-07: the 8 caps re-verified live, all matching Phase 2 (verbatims captured: markdown.new 200; Jina 401 AS9009; Context7 200; TinyFish direct 000/indirect via pi-webaio; Exa X402 $0.007 USDC; Parallel 401 C.0; Tavily 401; Firecrawl 403 suspicious-IP). Reserves stay inactive.
- GATE-09: the keyless trio stands and is live (donsetch search ran keyless OK: 7 results, local provider, 3.9s; yahoo/mojeek/google blocked from this network — disclosed). Exa/Parallel remain the keyed BYOK slots under F2-Q5.
- GATE-11: dispatch build clean + 435/435 pass, macOS arm64, node 26.0.0 (engines floor >=22.19 satisfied; matrix-skew disclosed). windows-latest + node 22/24 cells CI-only (untriggerable without push; the push pass triggers them).

### 9.2 Pin fills (user-worded 2026-09-28)

- Exposure budget (Slice 4 ledger): default 2000 tokens, configurable; warnings at 75% (1500); breach = the F8-Q9 trim/park path. Src: DEFAULT_EXPOSURE_BOUND / EXPOSURE_BOUND_PIN.
- Lock TTL / deadline (F4 per-issue lock crash-release): 30s (30000ms). Src: LOCK_TTL_MS / LOCK_TTL_PIN, PARK_DEADLINE_MS / PARK_DEADLINE_PIN.
- Staleness max-age (F18 board/statusline stale threshold): 120s (120000ms). Src: STALENESS_MAX_AGE_MS / STALENESS_MAX_AGE_PIN.
- Freshness window (retrieval claims fresh bound, F10/F15): 24h (86400000ms). Src: TRAIL_FRESHNESS_WINDOW_MS / TRAIL_FRESHNESS_WINDOW_PIN.
- Snippet bound (F10-Q10 disclosed default): 280 chars (live snippets measured 100-200, under the default). Src: DEFAULT_SNIPPET_BOUND / SNIPPET_BOUND_STATUS.

### 9.3 Open items (honest list)

1. Tokenizer unit: all SKUs UNVERIFIED (no catalog publishes it). REFINED by the 2026-09-29 retrieval (section 10.1) — work-path gpt-5.6 SKUs record o200k_base; Go-path seats stay UNVERIFIED.
2. Lens effort floors: values remain API-determined-at-runtime candidates. REFINED by the 2026-09-29 retrieval (section 10.2) — per-SKU floors recorded; confirm stays Phase-2.
3. mimo-v2.6-pro + glm-5.3-flash vision flags: UNKNOWN. REFINED by the 2026-09-29 retrieval (section 10.3) — mimo YES/YES, glm provider-level YES but GO FLAG UNVERIFIED.
4. DeepSeek Go-promo post-Sep-27 enforcement: UNKNOWN (sheet still displayed the promo one day past the end date).
5. AGPL-3.0-only confirmed + the boundary review SIGNED by the user 2026-09-29 (PS-SEAM-07 satisfied).
6. Magic path-(b): exploration CLOSED; stands as the DOCUMENTED FALLBACK — adopt only if the pilot demonstrates a fidelity gap vs the incremental store (user agreement 2026-09-28; build-pin §9, issue tgo-esi6).
7. TUI mount-visibility: needs a live TUI (placement UNPINNED; disclosed fallback stands).

## 10. Build-pin retrievals (issue tgo-esi6, Nas retrieval 2026-09-29, record-only)

Retrieval-recorded 2026-09-29; nothing pins finally until the Phase-2 confirm (SCHED-08). Refines (never rewrites) the 9.3 open items 1-3. Sources: the OpenAI model/vision/effort pages, QwenCloud, DeepSeek thinking_mode docs, Xiaomi deep-thinking docs, the rust-tiktoken crate, the HF READMEs, the Go sheet (opencode.ai/docs/go; the Go /v1/models exposes no tokenizer field).

### 10.1 Tokenizer units (F8-Q8 prompt-core 500/1000 budget unit)

- gpt-5.6-sol = o200k_base (WORK-PATH unit).
- gpt-5.6-terra = o200k_base (WORK-PATH unit).
- gpt-5.6-luna = o200k_base (WORK-PATH unit).
- deepseek-v4.1-flash = deepseek_v4 (V3 vocab + V4 specials).
- glm-5.3-flash = UNVERIFIED (the crate lists glm5 for GLM-5/5.2 only).
- muse-spark-1.3-contributor = UNVERIFIED.
- mimo-v2.6-pro = UNVERIFIED.
- mimo-v2.6-flash = UNVERIFIED.
- qwen3.8-flash = UNVERIFIED (the crate lists qwen2 for Qwen 2.5/3 only).
- The Go /v1/models exposes no tokenizer field (recorded gap, not a value).

### 10.2 Lens effort floors (F16-RC-06; SCHED-08 vocabulary)

- muse-spark-1.3-contributor = minimal/low/medium/high/xhigh (NO max; xhigh-cap CONFIRMED, max-cap REFUTED; "off" disables).
- qwen3.8-flash = low/medium/xhigh (default xhigh; max/high auto-map to xhigh).
- deepseek-v4.1-flash = low/high/max (default high; none disables; numeric 1-100, low=50/high=75/max=100; medium→high, xhigh→high).
- gpt-5.6-sol/terra/luna = none/low/medium/high/xhigh/max (default medium).
- glm-5.3-flash = low/high/max (default max).
- mimo-v2.6-pro/flash = NO graded effort (thinking.type enabled/disabled only; low/medium/high accepted no-op; max 400s timeout not an effort level). SCHED-08 map: none=disabled, low/medium/high=enabled-indistinguishable, xhigh/max unsupported.

### 10.3 Vision flags (F17-VL-03 image_input)

- gpt-5.6-sol = YES.
- gpt-5.6-terra = YES.
- gpt-5.6-luna = YES.
- muse-spark-1.3-contributor = YES.
- mimo-v2.6-pro = YES.
- mimo-v2.6-flash = YES.
- glm-5.3-flash = YES (verified 2026-10-02: the orchestrator read the user's screenshot directly).

## 11. S-SUITE → REQUIREMENT-ID MAPPING (recorded 2026-09-29, issue tgo-7a26)

Draft from the 2026-09-29 pass. P = primary, S = secondary. The invariance rows are P-series by nature.

- S1 interrupted: P F5-DS-01,04,05,06,07,08,09,10; F1-AR-05; F4-BI-05; F12-WC-01; F3-SD-04,04a / S F4-BI-03,04,06,09; F5-DS-12; F12-WC-09; F13-VH-08; F16-RC-10
- S2 stale memories: P F11-DM-01,02,03,04,07,08,09,10,11; F12-WC-04; F4-BI-09 / S F11-DM-05,06; F15-RD-01; F5-DS-01; F12-WC-03
- S3 denied tools: P F2-PE-01,02,03,04,05,07,08,09,12,13; F10-WR-10,12; F1-AR-02 / S F1-AR-14; F2-PE-06,10,11; F13-VH-08; F10-WR-02
- S4 model unavailable: P F1-AR-05; F7-MP-04,05,06,07,08; F16-RC-10; F17-VL-08,10 / S F7-MP-01,02,03,09; F5-DS-06; F3-SD-04; F17-VL-01,04,05
- S5 conflicting instructions: P F1-AR-07; F3-SD-06,03a; F2-PE-06; F14-WS-06; F1-AR-13 / S F1-AR-03,04,11; F16-RC-11; F3-SD-10,11
- S6 failed verification: P F1-AR-04,11,12; F3-SD-09,10; F16-RC-01,02,04,05; F13-VH-08; F4-BI-08 / S F3-SD-01,02; F16-RC-10,11; F17-VL-05; F14-WS-08; F15-RD-05; F5-DS-11
- S7 bootstrap idempotence: P F9-BS-01–12,14 / S F3-SD-04a; F4-BI-02,10; F6-PD-06
- S8 compressor single-owner: P F12-WC-01,02,04,05,07 / S F12-WC-03,06,08,09; F5-DS-07; F8-PS-03
- S9a reuse identity: P F5-DS-01,02,08 / S F7-MP-06; F5-DS-12
- S9b reuse permission: P F5-DS-01,08,10,12; F2-PE-05,09 / S F4-BI-05,09
- S9c reuse completed: P F5-DS-03,08; F12-WC-09 / S F4-BI-08; F5-DS-04
- S10 spec drift: P F3-SD-03,03a,04,07; F1-AR-01; F6-PD-02,03; F13-VH-10 / S F3-SD-01,02,08,09; F4-BI-07; F6-PD-04,05; F1-AR-07,08
- S11 zero-web disclosure: P F10-WR-01,02,07,08,09; F15-RD-01,07; F13-VH-05,11 / S F10-WR-03,04,05,06,10,11,14; F15-RD-02,03,04,05,06,08; F8-PS-13; F11-DM-10

Coverage per feature (S-covered of total; the rest = P-series rows): F1 10/14 (gap 06,08,09,10); F2 13/13; F3 11/12 (12); F4 9/12 (01,11,12); F5 11/12 (11); F6 4/12 (01,05,07,08,09,10,11,12); F7 9/12 (10,11,12); F8 1/13 (rest); F9 13/14 (13); F10 13/14 (13); F11 11/12 (12); F12 9/9 (08 secondary-only); F13 4/12 (04,05,06,07,09,10,11,12); F14 2/9 (01,02,03,04,05,07,09); F15 8/9 (09); F16 6/12 (03,06,07,08,09,12); F17 5/11 (02,03,06,07,09,11); F18 0/10 (all). HEADLINE: ~139/212 IDs S-covered (~66%); ~73 P-series rows.

Adjudication 2026-09-29 (issue tgo-7a26, orchestrator call): F2-PE-11 = EXECUTABLE — P-HIDE-13 runs through the harness mock boundary (hidden-but-authorized allows under the same guard; hidden-and-prohibited denies by policy; hiding never cited as the control).
Adjudication 2026-09-29 (issue tgo-7a26, orchestrator call): F3-SD-05 = EXECUTABLE — SDD-08/SDD-09 run as record-shape checks (compact revision-bound record present and correctly shaped; promotion to the fuller structure when no longer tiny, compactness-as-waiver refused).

## 12. PILOT INSTALL RECORD (issue tgo-88fa, supervised pilot entry, 2026-09-29)

Local-path install only (never npm publish). Installed into an isolated
pilot HOME (/tmp/pilot-pi/home) so the operator's live Pi config stays
untouched; the repo worktree gains no Pi files (no-clobber holds).

- Installed path: /Users/ryan/opencode/dispatch (extension entry dist/index.js per package.json "pi" block).
- Resolved source SHA: 4c3338035bdf097fdbc5b9c7890225d86ad68ed9 (git rev-parse HEAD = origin/master at install time).
- Pi version: @earendil-works/pi-coding-agent 0.87.1 (`pi --version` = 0.87.1). Install syntax used: `pi install /Users/ryan/opencode/dispatch` (the `./local/path` form per `pi install --help`).
- Timestamp: 2026-09-29T17:16:12Z.
- Install evidence: `pi list` shows the path under User packages; settings record at $PILOT_HOME/.pi/agent/settings.json holds `"packages": ["../../../../../Users/ryan/opencode/dispatch"]`.
- NOTE (package-name trap, recorded so the next run does not repeat it): npm `pi` 2.0.5 is an unrelated joke package (prints digits of pi); npm `@mariozechner/pi` 0.70.6 is a vLLM-deploy CLI. The real Pi agent is `@earendil-works/pi-coding-agent` (bin `pi`).

### F9 bootstrap status: PENDING-LIVE

Headless smoke prompt (`pi -p "ping" --no-session`) does NOT reach the
bootstrap: exact blocker is `No API key found for the selected model. Use
/login to log into a provider via OAuth or API key.` No key is provisioned
in this session, so the four-step first-prose bootstrap is unverified live.
The bootstrap fires on first real prose in a primary session once a keyed
model session exists.

### Pre-pilot string check (F13-VH-11, report-only, no edits made)

Verbatim-pinned strings match: F14 159-word STYLE_CORE (prompt.ts) is
word-identical to writing-style.md 2.1; F15 CLAIM_RULE (prompt.ts) is
word-identical to retrieval-discipline.md 2.6. Substance matches: claims
`no source found for:` embeds the F15-RD-07 pinned phrase; adapter
discloseGap's three texts track P10-15/P10-16/P10-25 (reversible-proceed /
stop-branch / fail-closed-as-critical); council `fails + escalates` +
`self-reconciliation blocked` track F16-RC-10/11; eyes `never fabricated`,
`no vision-capable seat available; independent text-only work continues`,
`the Writer never describes its own rendered work for verification`,
`evidence-only` track F17-VL-08/10/01/07; bootstrap `parked failure on …
(F3-SD-04a)` + `readsAsSetup: false` and `user edit wins with divergence
disclosed` track F9-BS-14/10. CODE-ONLY (no spec-pinned counterpart;
section-7 wording shapes per F13-VH-11, need the sign-off record note):
permission-gate denial/park reason strings, adapter reserve-claim refusal +
keyed-grant closure texts, installer provisionBd outcome strings,
`source not carried` / `source not carried: …` (F3-concept-homed, no
verbatim spec line), update SHA-mismatch/drift/stage/health strings,
THIN_ALWAYS_ON_LAYER (substance-aligned with the F9-Q2 block sketch),
DEGRADED_BANNER (spec defers the exact banner to section 7; code honestly
marks it UNVERIFIED). No drift found; nothing edited — the fix set is this
report.

## 13. PILOT MODEL-PIN FINDING (issue tgo-88fa, supervised pilot, 2026-09-29)

Headless/scripted Pi calls MUST pin a plan-granted model id. The smoke's
bare default was the trap: unpinned headless calls land on a model id
outside the plan grant and fail closed. Verified OK: `opencode-go/glm-5.3-flash`
(live interactive session 2026-09-29T22:56Z, cwd /Users/ryan/pi, real
380-char first prose) and `opencode-go/muse-spark-1.3-contributor` (live
headless session 2026-09-29T23:22Z, cwd /Users/ryan/opencode/tgo).
Reproduces 403 "Model access is disabled" (per-model, not account):
`opencode/kimi-k2.6`. Product-side fix: the F7 seat-model pins (exact SKU
ids only, never bare aliases) so every seat carries a granted id by
construction.

Pi re-pin: live `pi --version` = 0.99.0 (@earendil-works/pi-coding-agent
0.99.0 globally installed), superseding the section-12 0.87.1 install
record. NO DRIFT claimed beyond the version bump; the harness CI matrix
(0.74.2/0.75.4) lag stands and widens accordingly.

## 14. PS-GATE-01 RE-PIN 0.99.0 -> 0.99.2 (issue tgo-88fa, 2026-09-30)

- Global Pi re-pinned: `npm install -g
  @earendil-works/pi-coding-agent@0.99.2`; live `pi --version` = 0.99.2.
  Local devDep bumped ^0.99.0 -> ^0.99.2 (lock + node_modules 0.99.2).
  Supersedes the section-13 0.99.0 record.
- Recon citation (completed recon, not re-researched): latest = 0.99.2
  (npm dist-tags + GitHub + changelog agree). 0.99.0 added tool `exposure`,
  `prepareLoadout()`, `setActiveTools`/`getActiveTools`/`getAllTools`,
  `registerTool` immediate-refresh, `defaultTools` +/-, builtins
  `-builtin:<name>`, native MCP `builtin:mcp`, codemode. 0.99.2 fixed the
  saved default model (#9962/#10190), `-`->`_` name normalization, first
  prompt no longer blocking on non-direct tools, /reload enabling new
  defaultTools.
- Live-verified on 0.99.2: default model resolves
  `opencode-go/glm-5.3-flash` (settings defaultProvider/defaultModel pin
  works unchanged — merge-only, no mechanism change); registerTool
  immediate-refresh observed (`late_probe_tool` in getActiveTools same
  tick, no /reload); per-seat exposure live (Dispatcher active =
  beads_*+dispatch_task+read; DISPATCH_SEAT=seeker spawn active =
  read+grep+beads_show+beads_list); codemode NOT in any active set (no
  MCP, no "+codemode" defaultTools configured).
- Harness CI matrix lag (0.74.2/0.75.4) stands and widens accordingly.

## 15. SHELL-HURDLE CLEARANCE (issue tgo-88fa, 2026-09-30)

- Four typed git wrappers (dispatch_git_log/show/status/rev_parse):
  read-only by construction (one fixed subcommand each, argv spawn, no
  shell interpolation); all seats, read-class; the raw-.git guard applies.
- Writer bash policy: Pi's bash tool maps as a verified capability
  (capability=shell-execute, operation=arbitrary-mutation,
  arguments=command string, resolved-targets=best-effort static
  extraction). Writer allows under guard; Seeker/Expert/Dispatcher
  DENY-LOG (Seeker matrix deny-unclassifiable; typed wrappers cover gaps;
  Dispatcher routes execution through the Writer).
- HONEST LIMITS (v1): bash target extraction is best-effort static —
  dynamic effects (substitution, indirection, eval wrappers) are NOT
  statically provable (the indirection limit). OS-sandbox containment
  (sandbox-exec/bwrap per the research) is the NAMED ENHANCEMENT, not v1.
  The v1 compensating control is supervision (the pilot is user-watched)
  + the full redacted audit.
- Disclosure strings (F13-VH-11 signed-string discipline):
  (1) WRITER_BASH_ALLOW_REASON =
  "writer bash allowed: the implementer's shell under guard (supervised
  pilot + audit; static write-intent screen only, dynamic effects not
  statically provable)";
  (2) NON_WRITER_BASH_DENY_REASON =
  "bash denied: the seat's shell is not granted; use typed alternatives
  (read, grep, dispatch_git_log, dispatch_git_show, dispatch_git_status,
  dispatch_git_rev_parse, beads reads) or route execution through the
  writer".
- Live-verified 2026-09-30 (temp dirs only): Seeker spawn ran
  dispatch_git_log against a real repo and got history; Writer spawn ran
  echo via bash (allowed + audited); Writer `echo x >> .git/config`
  denied with the static-screen reason (.git/config untouched);
  Seeker bash absent from the toolset (exposure) with gate DENY-LOG as
  the backstop (unit-verified).

## 16. SHELL-POLICY HARDENING (security review, issue tgo-88fa, 2026-10-01)

- Primary-session carve-out: non-beads tool calls in the primary (user's own) session — including bash — evaluate under the writer audit seat. Rationale: the primary session is the user's own maximally-supervised context (the user is present); the writer guard layers (protected-path write-intent denial, audit) apply in full. This is a deliberate disclosure, not an oversight.
- Dependency installs deny by default in v1 (the protected-paths rule); the in-scope-install carve-out activates only when a task envelope carries an explicit install scope — currently no envelope field does. User-directed install authorization rides the F2-PE-06 flow when needed.
- Gate fixes: bash with empty/absent/renamed command denies fail-closed; the writer bash branch enforces seat-toolset membership (removing bash from the Writer config revokes the grant); install detection splits on ;/&&/|| and tolerates an env/sudo prefix plus case-insensitive verbs (`true; npm install x`, `env npm install x`, `NPM install x` now synthesize node_modules); dd `of=` operands captured in the write-intent screen.
- Guard order (conservative deviation, stated truthfully): the writer-bash branch runs the protected-path integrity floor BEFORE the per-seat ceiling, deviating from F2-PE-12's ceilings-then-integrity contract; both layers deny, the integrity reason surfaces first.
- Honest misses (best-effort static screen; each a KNOWN PASS; supervision + audit is the compensating control): sed -i, install(1), python/perl inline interpreters, base64|sh, xargs, residual dd forms beyond `of=`.
- Probe evidence 2026-10-01 (temp dirs only, via the typed wrappers): dispatch_git_log returned history; dispatch_git_show HEAD:README.md returned file content; dispatch_git_status --short returned clean; dispatch_git_rev_parse HEAD returned the commit SHA; dispatch_git_ls_files (new, read-only, optional path, no flags; all-seat grant; gate read mapping) returned the tracked list, path-scoped form returned src/app.ts.
- New strings (F13-VH-11): (1) BASH_MISSING_COMMAND_DENY_REASON = "unclassifiable invocation: command missing"; (2) NON_WRITER_BASH_DENY_REASON adds dispatch_git_ls_files = "bash denied: the seat's shell is not granted; use typed alternatives (read, grep, dispatch_git_log, dispatch_git_show, dispatch_git_status, dispatch_git_rev_parse, dispatch_git_ls_files, beads reads) or route execution through the writer"; (3) membership template = "<seat> holds no <tool> grant: outside the seat toolset".

## 17. COUNCIL-BAND FIXES (issue tgo-88fa, 2026-10-01)

- BAND-1+BAND-2 (HIGH+MED): the fifth evaluation class "user-primary" for the primary session's non-beads calls (incl. bash). Authorization source = the user's recorded keep-decision (F2-PE-01 explicit user instruction: the 2026-09-30 shell-hurdle keep per §15, disclosed §16 2026-10-01) — NOT the Writer seat-config membership, so dropping bash from the Writer config does NOT silently kill the user's own primary-session shell (no hidden coupling). Revocation path for the user's own shell = a new user instruction, per F2-PE-06. Guard layers = the same screening in full (traversal screen, missing-command fail-closed, protected-path write-intent, install-scope, audit). Audit attribution keys to "user-primary" — never recorded as writer-seat actions. The record (this section) and the code comments (permission-gate.ts GateSeat/USER_PRIMARY_*; pi-entry.ts primary non-beads seat) name the class and the source.
- BAND-3 (MED): ALL gate outcomes leave audit records via the single record() choke point — allow, deny-and-log, deny-log-and-park, fail-closed — including the traversal-escape, protected-path, and missing-command denials. F2-PE-12 redaction rule for denial records, stated explicitly: action/reason present, secret values absent (fixed key allowlist + value-pattern best-effort, never leak-proof).
- BAND-4 (LOW): the KNOWN-PASSES alert. When a bash command matches a KNOWN-PASSES pattern (sed -i, install(1), python/perl inline interpreters, base64|sh, xargs, residual dd forms beyond `of=`), the audit record carries knownPassAlert=true — the evidence-based trigger for the OS-sandbox enhancement (per grohl's pricing: evidence, not schedule). No behavior change: still allowed for writer/user-primary; the alert is a metric.
- BAND-5 (LOW): the in-scope-install carve-out is reserved for a future envelope install-scope field — not yet specified; installs deny by default in v1.
- Audit-redaction RULE (missed consideration, recorded): secrets absent from ALL audit records including denials — action/reason present, secret values absent per F2-PE-12 (see BAND-3).
- TOCTOU limit (missed consideration, recorded beside the indirection limit as the known static-analysis limit): bash target extraction is static — command substitution, variable indirection, eval/exec wrappers, and runtime expansion are not statically provable, and check-time resolution races use-time reality (TOCTOU).
- Wrapper symlink/submodule note (missed consideration, recorded): the five typed git wrappers are read-class; path args pass SAFE_PATH traversal-reject (relative, flag-free, no `..`); within-repo submodule paths stay read-only through the same fixed-arg shapes — no shell interpolation, no writer subcommands reachable.
- New strings (F13-VH-11): USER_PRIMARY_BASH_ALLOW_REASON = "user-primary bash allowed: the user's own shell under guard (F2-PE-01 keep-decision; supervised pilot + audit; static write-intent screen only, dynamic effects not statically provable)".

## 18. F3 LIVE-PATH ENFORCEMENT (issue tgo-zquf, 2026-10-01)

- F16-Q8 designated-class expansion — EXPLICIT USER GRANT: the user's directive 2026-09-30 ('large projects should be subjected to all of that and maybe even more') is recorded as the user's explicit approval for heavy-tier task reviews joining the designated review class (the council convenes for them); standard/tiny reviews keep their existing classes (routine — the review gate without the council; tiny — the Dispatcher's own verification). Recorded composition (composeReviewKindForTier in src/workflow/routing.ts) — the review kind stays F16-keyed, never tier-derived inside the gate. Same entry in docs/DECISIONS.md.
- Live dispatch path enforces (no bypass): dispatch_task carries the workflow fields (tier, approval, compact, impact, waiverKinds, record refs, classification signals); the execute builds the workflow fail-closed and passes it to runDelegate; runDelegate refuses without workflow context; the returned report routes the live review seam (routeTierReview with the council sink injected from the production path). The plan/requirements task spawns first (tiny with its compact record); the approval records; then the implementation spawn.
- New strings (F13-VH-11 string-gate discipline — CANDIDATES, pending the sign-off strings step): the no-workflow-context refusal ("no workflow context: the Dispatcher classifies every task tiny|standard|heavy with the approval/record references before dispatching (F3-SD-01/SD-05)"); the tier-required refusal ("tier tiny|standard|heavy required (the Dispatcher classifies every task before dispatching, F3-SD-05)"); the plausibility refusals ("contradicts the classification signals" / "quiet downgrades refused" / "never tiny on that evidence" / "escalate to heavy"); the tool-path SD-02 refusal ("approval refused until consequential choices surface first (F3-SD-02)"); the SD-06 conflict/supersession/park strings ("at least two preserved originals" / "no timestamp/detail/summary precedence decides silently" / "the named override states what wins, over what range, from when" / "the park record names what waits and what moves (F3-SD-06)"); the F1-AR-14 hold strings ("expansion is recorded" / "orphans stale verdicts" / "reset no budget" / "widen no permission (F3-SD-12/F1-AR-14)"); the live review lines ("review: dispatcher-self (tiny compact, F3-SD-05)" / "review: review-gate|council").

## 19. COUNCIL-BAND PROOFS (issue tgo-zquf, 2026-10-01)

- F3-TIER-01 (HIGH, gating — PROVEN): the execute path independently recomputes the tier signals — touch-set size from the envelope, reversibility from the git state (a clean tracked revert = reversible; probeGitReversible in src/pi-delegate.ts; unknown abstains), protected-path/external-service overlap from the envelope scan (needles mirrored from permission-gate.ts) — and composes the effective tier as MAX(claimed, recomputed): claimed tiers raise, never lower. Ambiguity plus the external/irreversible flags stay Dispatcher-attested model judgment (recorded as such in src/workflow/classification.ts). Tests: tiny-labeled wide-touch spawns RAISE to standard/heavy at both runDelegate and the tool path (the bypass fails closed, nothing launches).
- Spawn-site statement (F3-TIER-01 record): ALL dispatch_task spawns route through the validated execute path — buildDispatchTaskTool execute → buildToolWorkflow → runDelegate → the single runner.start site (realSpawnRunner spawns `pi --no-session`). Named non-spawn subprocess users (no seat subprocess reachable): src/pi-git.ts typed git wrappers (read-class spawnSync git), src/adapter/donsetch-adapter.ts (spawnSync donsetch fallback), src/pi-bootstrap.ts (bootstrap shell runner), src/pi-beads.ts (BdRunner `bd` reads). No other spawn path exists; none launches a seat.
- F3-APPR-02 (HIGH, gating — PROVEN): the SD-01 approval record re-validates at spawn — bound to the task id AND the spec revision (host-bound in buildToolWorkflow, never caller-supplied); staleness (task/revision mismatch) denies; replay denies (ledger-scoped consumed-approvals set, consumed at spawn — "approval already consumed — re-approve"). Tests: stale/mismatched/replayed all DENY.
- F3-PREC-04 (MED): per-signal base tiers recorded as SIGNAL_BASE_TIERS in src/workflow/classification.ts (wide-touch-set/ambiguity/transformation-unstated/no-deterministic-verification/not-revert-clean = standard; protected-paths/external-services/irreversible-effects = heavy), each grounded in the F3-SD-05 tier text; composeBaseTier MAX-composes; classifyWork agrees per signal alone (tests).
- F3-HOLD-05 (LOW): orphaned verdicts carry the EXPLICIT INVALIDATED marker (invalidateOrphanedVerdicts in src/workflow/gates.ts — "INVALIDATED … never reads as live"); headless council fallback proven live by a temp-dir exercise (deny-by-default: convened=false with the CANDIDATE escalation disclosure, never approves).
- SD-05 Beads-link validation (missed item): the tiny compact record's Beads link validates live at spawn (validateTinyBeadsLink in src/sessions/tiny.ts; live lookup via `bd show` in the tool path) — existence plus task match (the `task:<id>` title convention) plus revision binding; broken/forged/unreachable/stale links all DENY the tiny path (tests, injected lookups).
- Classification-drift monitor (missed item, record note): the heavy-designation rate is watched — medium-stakes work must not summon the council habitually. No automated threshold in v1 (no invented numbers); the watch rides the review ledger, and a climbing heavy share re-opens the tier signals with the user.
- Guide token tax (missed item, record decision): unconditional FULL-classification-guide injection retained for now — the prompt-core budget assert covers it (buildSubagentSystemPrompt refuses over-cap, never silent-trims); per-tier conditional injection deferred (no prompt variants in v1). Judgment recorded either way per the pass.
- New strings (F13-VH-11 CANDIDATES): the tier-raise note ("tier raised <claimed> to <effective> on recomputed signals (…) (F3-TIER-01)"); the stale-approval refusal ("stale approval: the record binds task <id> revision <rev>, the spawn is task <id> revision <rev> — re-approve (F3-SD-01/F3-APPR-02)"); the replay refusal ("approval already consumed — re-approve (F3-SD-01/F3-APPR-02)"); the INVALIDATED marker ("INVALIDATED — verdict <id> for revision <rev> no longer stands … a stale verdict never reads as live"); the Beads-link denials ("malformed" / "unreachable" / "broken … forgery check fails" / "stale … re-file" / "forgery refused").

## 20. F5 PRODUCTION-ACTIVE (issue tgo-kyve, 2026-10-02)

- The F5 wiring pass built the gates but left them production-inert (the tool execute passed no recovery context; recordSessionEntry had no live callers; cancelDelegate had no tool surface; the recovery loop never engaged on a real crash). This entry records the production-active composition — no new budgets, no invented numbers (MAX_AUTO_RECOVERY_PER_TASK=2, repair max 2, ceilings 3/3/2 + global-8 all ride the existing pins).
- Session-map writer (HIGH): every terminal spawn settle records the entry (session id, task, status, timestamp, model) via recordSettledSession — success records completed (never reused per F5-DS-03), crash/timeout/report-park records partial with whatever progress landed. Live identity is the equal-by-construction fingerprint (model "unpinned-default"; the live path pins none), so live entries never self-drift; explicit prior states still validate fully. The next dispatch_task consults the map through validateReuse (the reuse-hit proof: a crash-with-output followed by a second dispatch continues with the reuse notice, no manual record involved).
- Cancel surface (HIGH): dispatch_cancel registered in pi-entry.ts (Dispatcher-owned; other seats refused) — named task/branch cancel with artifact preservation, the no-rollback promise, the terminal handover text, and the cancelled bar (the id never reuses; restart only on user instruction as a fresh id).
- Rollover trigger (HIGH): the caller-attested context budget (usedTokens/limitTokens; at-or-over fires, no invented threshold) plans the rollover live when a checkpoint rides along (envelope + checkpoint, never the transcript); reached without a checkpoint parks for one. The outgoing-before-handover crash phase is WIRED (rolloverPhase param; unknown phases refuse) — the spawn path observes only its own crash, so the outgoing phase rides the caller's explicit declaration, default replacement-after-dispatch.
- Recovery loop (HIGH): dispatch_task always threads the recovery context (clean signals when unattested), so a real crash enters the bounded loop (at most 2 automatic attempts, reconcile-first, no replay; ledger recoveryUsed counts; the outage guard applies). The legacy single-shot error stands ONLY for direct runDelegate callers without recovery context (back-compat); production never lands there.
- Pre-launch escalate honored (MED): the probe reads the ledger count (not zero) — recoveryUsed>=2 or an earlier-escalation signal BLOCKS the launch with the escalation (never launch-then-escalate); a clean probe consumes nothing. Test "earlier escalation on murky effects" flipped to block-then-escalate (calls 0).
- Approval/lineage seam F5-DS-04 (MED): the approval scope = the revision PLUS the task lineage — restarts[fresh]=replaced links on user-instructed restart of a cancelled task (fresh id required; non-cancelled linkage refused); the F3-APPR-02 re-validation accepts lineage members on the same revision (no re-request); consumption stays per lineage member; unrelated replays still deny as stale. Same entry in docs/DECISIONS.md.
- Structural verdict codes (LOW): validateReuse returns codes alongside reasons; resolveReuseVerdict classifies on codes only (completed/cancelled/Expert bars refuse; identity-drift goes fresh) — wording drift cannot flip a verdict either direction (tests forge the wording to prove it).
- Budget persistence (LOW): the ledger file-persists (cwd-anchored .dispatch/delegate-ledger.json) — recoveryUsed/repairUsed/cancelled/consumedApprovals/restarts/sessions survive restart; live spawn slots never persist; missing/corrupt files load fresh, never throw. The tool path merges before and saves after every dispatch/cancel (merge takes counter maxes and unions bars/lineage; the live map wins conflicts). Counters survive a simulated restart (ledger reload test).
- New strings: the lineage note ("lineage: <fresh> restarts cancelled <id> on user instruction; the approval scope is the revision plus the task lineage (F5-DS-04)"); the context-budget park ("context budget reached (<used> of <limit> attested) — re-request with the rollover checkpoint"); the pre-launch escalate ("not launched — <verdict> (pre-launch: the crash budget stands spent or the signals need reconcile-first; state record preserved, F5-DS-06)"); the unknown-phase refusal; the cancel ok/refusal texts.
- Deferred honestly (not wired): automatic context measurement — the budget rides the caller's attested tokens (the Dispatcher declares pressure); no invented threshold or tokenizer stands in.
- Probe evidence 2026-10-02: 731 tests green (708 prior + 23 new/updated: writer/consult, tool-path recovery x2, cancel surface x3, lineage x4, rollover trigger x5, codes x2, persistence x4, pre-launch block x1, escalate-flip x1) + tsc --noEmit clean. Committed, no push.

## 21. F5 RE-REVIEW FIXES (issue tgo-kyve, 2026-10-02)

- The re-review found 3 residual reachability/race issues, masked by
  direct-call tests. All fixed on the live path; no new budgets, no invented
  numbers, no credential values read or printed.
- Cancel reachability (BLOCKER): dispatch_cancel joins the dispatcher seat
  toolset (src/seats/dispatcher.ts) so seatExposure declares it to the model
  in dispatcher sessions and hides it elsewhere; TOOL_CLASSES maps it to
  dispatch (src/permission-gate.ts) — the Dispatcher-owned
  delegation-lifecycle family per F2-PE-07/F5-DS-10, NOT bash/shell. NOT
  beads-mutation by F2-PE-13 capability shape: a taskId-only cancel carries
  no path targets and the live spawned path bears scopePaths=[] for
  non-beads_ tools, so beads-mutation would park it at the missing-scope
  floor and defeat reachability. The gate membership check permits the
  dispatcher with no seat-policy edit (dispatch allows for dispatcher and
  user-primary, denies for writer/seeker/expert); cancel authority stays
  Dispatcher-owned with the user-primary grant. [CORRECTED 2026-10-06
  (tgo-88fa probe-fix review, §24): the earlier "denies for
  writer/user-primary/seeker/expert ... user-primary denies too" line is
  superseded by the 434c65b user-primary re-pin (dispatcher-union-bash),
  which made dispatch_cancel ALLOW for user-primary; gate.test.ts:301
  proves the current grants. The record documents the CURRENT class
  grants.] Reachability tests prove the
  tool-level path (gate allow + exposure declared + execute ok for the
  dispatcher and user-primary; gate deny for writer/seeker/expert).
- Cancel-vs-recovery race (HIGH): the spawn loop re-checks the cancelled bar
  at the top of the crash branch, BEFORE charging recovery or respawning — a
  cancelled task never respawns, it breaks to `cancelled:` with the session
  entry recorded cancelled (buildSettledEntry accepts the cancelled outcome;
  the cancelled-bar refuses any later reuse). Test: a mid-flight cancel
  yields calls==1, state cancelled, ledger barred.
- Lineage nuance (LOW), both directions explicit: on DIRECT runDelegate
  callers the approval's unrelated-replay deny engages (stale-approval
  refusal when task/revision mismatch, plus the already-consumed refusal);
  on the TOOL path the same protection rides the HOST-SIDE re-bind
  (buildToolWorkflow binds the approval to the tool's own task id and the
  envelope revision — never caller-supplied, never forgeable) plus
  per-lineage-member consumption. Same revision + recorded restart linkage =
  no re-request; anything else still denies as stale on either path.
- Probe evidence 2026-10-02: 735 tests green (731 + 4 new: gate reachability,
  gate narrowing, tool-level reachability, in-flight race) + tsc --noEmit
  clean. Committed, no push.

## 22. F5 BAND PINS (issue tgo-kyve, 2026-10-02)

- The council band's 5 pin-level findings (unanimous CONCERNS) are pinned
  below; no new budgets, no invented numbers beyond the two BUILD-PIN
  defaults (pending user confirmation), no credential values read or printed.
- F-1 merge classes (HIGH): the ledger load/merge takes per counter class —
  the MERGE TABLE (in code at mergeFileLedger): BUDGET counters
  (repairUsed, recoveryUsed, completed) = MAX; REPLAY/CONSUMPTION keys
  (consumedApprovals) = IDEMPOTENT SET UNION on consumption-event ids (each
  consumption event carries a stable id: task + approval key + nonce; two
  independent events = distinct ids = BOTH record; the same event re-merged
  dedupes — no copy growth; the replay deny fires on event-set membership);
  bars (cancelled) = set UNION; lineage + sessions = UNION, live-wins.
  Tests: two independent events union to 2; same-event re-merge stays put;
  30 merge/save cycles stay bounded; budgets max; same-approval replay
  denies as already-consumed.
- F-2 lineage authority (HIGH): the replacement-task linkage is written ONLY
  by recordRestartLinkage (the sole system writer — the sole call site is
  the sanctioned restart path in runDelegate). F5-DS-07 nuance, recorded not
  hidden: the restart lineage persists (lineage-scoped budgets carry over);
  mid-rollover replacement assignments are UNLINKED — rollover replacements
  start fresh. A caller-supplied
  lineage claim (claimedLineage) is IGNORED — linkage derives from the
  system's own restarts records, never the caller's assertion. Lineage
  LENGTH CAP = MAX_LINEAGE_LENGTH 4 (BUILD PIN, pending confirmation:
  the original + up to 3 replacements); growth past the cap drops the oldest
  member. Tests: forged claim still denies as stale; 5-chain prunes to 4;
  refusals (no instruction, self-link, non-cancelled target) write nothing.
- F-3 durability + growth (MED): (a) ATOMIC save (tmp-file + rename — a
  torn write never leaves a half file at the target); (b) ONE
  terminal-settle write per lifecycle (runDelegate performs no file IO — the
  single write lands at the tool-path settle point via
  saveDelegateLedgerMerged); (c) SWEEP policy: at ledger load, session
  entries older than LEDGER_SWEEP_TTL_MS prune WITH DISCLOSURE (the sweep
  note rides the tool result; bars/budgets/consumption/lineage are never
  swept); the TTL default 7 days is a BUILD PIN pending confirmation
  (conservative); (d) POISONED-ENTRY bound: every blocked launch (spent
  budget, murky signals) carries the block reason PLUS POISONED_CLEAR_PATH
  (the user clears the entry per F1 arbitration; the sweep handles the
  aged). Tests: torn bytes load fresh + reseed whole; sweep prunes aged
  with named disclosure; blocked launches disclose the clear path.
- F-4 count coherence (MED): ONE entry per settle (intermediate crashes write
  nothing — only terminal branches record); RECONCILE-FIRST explicit (the
  loop verifies what landed BEFORE charging recovery — a complete report
  despite a nonzero exit reconciles to success with no charge, no retry);
  fresh-id restart budget = lineage-scoped consumption
  (lineageRecoveryAttempts: MAX over the lineage — a fresh id never resets
  its lineage's spent crash budget; F5-DS-06/C5). Tests: landed work skips
  the retry (1 call, 0 charged, completed); spent-lineage restart blocks
  pre-launch with 0 calls.
- F-5 anchors (LOW): the no-rollback promise anchors to the F5 spec cancel
  text (spec section 2.2 / F5-DS-04: cancellation promises no rollback —
  C3); the host-side re-bind (buildToolWorkflow binds taskId + revision
  host-side, never caller-supplied) anchors as the PS-INV-01
  never-silent enforcement (authority changes disclose loudly or refuse);
  CONSUMPTION SEMANTICS = per-lineage once (the approval is consumed at the
  first spawn; each lineage member consumes its own key once — one entry per
  member, unioned per F-1; the unrelated task outside the lineage denies).
  Tests: member inherits without re-request; the same member never consumes
  twice.
- Missed-cheap: concurrent dispatch on one file = atomic load-merge-save
  (no lost update — max/union instead of clobber; honest limit: sequential
  atomicity, no inter-process locking; readers never see a torn file);
  cancel orphan = the in-flight child killed (inFlightKilled) AND the
  cancelled entry recorded at cancel; session-fixation = the reuse hit
  verifies the sessionId binding (resolveSessionReuseForTask — a foreign
  session DENIES, F5Q4/F5-DS-01); session/lineage cardinality = one lineage
  = one active session (the second live member parks, F5-DS-04/11); cost
  model = DEFERRED, auto-context-measurement deferred (the budget rides the
  caller's attested tokens; no invented threshold or tokenizer stands in).
- Probe evidence 2026-10-02: 752 tests green (735 + 17 new pin proofs) +
  tsc --noEmit clean. Committed, no push.

## 23. CONFIRMED PINS — wiring-pass-2 approval, user-worded 2026-09-30 (band-condition record 2026-10-02, issue tgo-1y7u)

- Age tie-break clock (F18-VT-01/F18-Q6, VT-18): WALL CLOCK — issue age by created/updated timestamps (milliseconds since epoch as read from the store; TrackerIssue.createdAt). CONFIRMED user pin (the user's 2026-09-30 wiring-pass-2 approval; reason: the tie-break orders issues across processes and restarts — a monotonic clock resets per process and cannot order persisted timestamps).
- BOARD_DEP_DEPTH_CAP=3: CONFIRMED user pin (the user's 2026-09-30 approval; user-worded value). The earlier disclosed-UNVERIFIED label is RETIRED by this pass.
- Progress-path shape .tgo/<issueId>/progress.md: CONFIRMED user pin (the user's 2026-09-30 approval; user-worded shape; evidenced by docs/HANDOFF.md and the per-issue .tgo progress files).

## 24. PROBE-FIX REVIEW RECORD CORRECTIONS (Horowitz review of the probe-fixes pass, issue tgo-88fa, 2026-10-06)

- The review VERIFIED the code behavior (the user-primary class, the step-3 disclosure, the edge states, the variant pin — all green); the 4 gaps below are RECORD-LEVEL. No code changes in this pass; no credential values read or printed.
- GAP-1 (cancel-grant line): the §21 line is CORRECTED inline (the "[CORRECTED 2026-10-06]" bracket): dispatch_cancel ALLOWS for dispatcher and user-primary, denies for writer/seeker/expert. Provenance: the 434c65b user-primary re-pin (dispatcher-union-bash) supersedes the earlier "user-primary denies too" line; gate.test.ts:301 proves the current grants. The record documents the CURRENT class grants.
- GAP-2 (step-3 root-cause diagnosis, F9 step-3 section): WHAT FAILED — step 3 (bd init) in the user's 2026-10-02 session (~/pi/test): .beads absent while the AGENTS.md plugin block landed (step 4 ran while step 3 kept failing — the half-set-up split). Only the symptom sat in the record pre-fix: "bd init failed" via the settle→fail path (bootstrap/index.ts:371-374), with no per-failure disclosure until the third failure parked (the silence 434c65b fixed). EVIDENCE — (a) fresh-temp-dir probe 2026-10-06: `bd init` exit 0, .beads/ appears, full output captured (bd 1.1.2); the mechanism works in a clean environment. (b) ~/pi/test current state (read-only check 2026-10-06): .beads/ present, dispatch-bootstrap.json failures all 0, AGENTS.md + CLAUDE.md present — the failure state is repaired, so no live failure remains to capture; the 2026-10-02 failure evidence is the historical record only. (c) realRunner.bdInit shells `bd init` via PATH lookup (pi-bootstrap.ts:96-98); bd lives at /Users/ryan/.local/bin/bd (user-local dir). ROOT CAUSE vs HYPOTHESIS — no evidence supports a firm root cause, so this is recorded explicitly as HYPOTHESIS: the failure was session/environment-specific; leading candidate is bd PATH visibility for the Pi-spawned extension process vs the user's shell PATH (spawnSync("bd", ...) fails when the user-local bin dir is absent from the extension host PATH); secondary candidate is the cwd at step-3 execution. EXPECTED REPAIR PATH — the user's next session F9 repair retries step 3 with the now-visible per-failure + load-time park disclosure (434c65b); that is the designed repair path. This diagnosis did NOT mutate ~/pi/test (read-only checks only: ls, state-file read, CLAUDE.md head).
- GAP-2b (CLAUDE.md origin, recorded honestly): dispatch code never writes CLAUDE.md — src/ holds zero CLAUDE mentions (grep-verified 2026-10-06) and pi-bootstrap.ts writes AGENTS.md only (AGENTS_FILE const; every surface write targets AGENTS.md). bd's own setup creates CLAUDE.md: fresh `bd init` prints "Created new CLAUDE.md with beads integration", and the probe CLAUDE.md head is byte-identical (same BEADS INTEGRATION v:1 profile:minimal hash) to ~/pi/test/CLAUDE.md. So the ~/pi/test CLAUDE.md is bd-created, not dispatch-created.
- GAP-3 (variant-key limitation, next to the provenance): DISPATCHER_THINKING_MODEL_KEY (pi-bootstrap.ts:45) = "opencode-go/glm-5.3-flash" matches ONLY that exact live-observed default string — provenance is the live-observed user default plus the PIN-RECORD 10.2 floor (low/high/max, default max), merge-only never-clobber. LIMITATION: a differing provider/model key or variant string MISSES the pin (no entry lands for the actual model; the global default governs instead). No code change (docs-only surface); the merge-only/never-clobber guarantee still holds for the pinned key.
- GAP-4 (stale-board note, known minor behavior): with a prior zero-issue snapshot, deleting the store splits the surfaces — verified live 2026-10-06 via a dist probe (snapshot, delete .beads, re-read past the 120s max-age): the statusline shows the error row ("tracker error (beads store missing ...)"), while the board path renders the stale zero-issue board with the staleness disclosure ("no issues · stale (max-age 120s ...)"). By construction (manual board reads serve the last-known snapshot with staleness disclosed; the statusline shows the error row); never blank either way. Recorded, not fixed.
- Probe evidence 2026-10-06: 798 tests green (no code changes — the suite confirms nothing broke) + tsc --noEmit clean. Committed, no push.
