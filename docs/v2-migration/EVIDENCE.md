# OpenCode V2 migration evidence register

Recorded 2026-10-12. Read-only research; no runtime probe results. URLs below
identify official documentation or published artifacts. Live pages may change;
capture revision/hash at the later experiment step. Repository file references
are against Dispatch `58d21e8` unless specified.

At Phase 0 pinning, record the exact passage, retrieval time, release/source
revision or artifact hash for each operative API claim. Mutable links in this
draft are discovery pointers, not the complete experiment evidence packet.

## Verified documentary facts

| ID | Finding | Source |
|---|---|---|
| E01 | Latest CLI lookup returned 2.0.27 and source SHA `4d9678a79d6367ad1257c258049075e7a2d0c6c8` | https://opencode.ai/update/api/latest/cli/npm |
| E02 | V2 changes plugin, server/client and terminal config contracts; supported V1 config outside those contracts is intended compatible | https://opencode.ai/v2/docs/migrate-v1/ |
| E03 | Domain transforms/hooks replace V1 hook map; context runs before agent requests, prompt at admission; configured deny is final for permission hooks/saved approvals, but session rules and configuration precedence need separate analysis | https://opencode.ai/v2/docs/build/plugins/ and https://opencode.ai/v2/docs/build/plugins/migrate-v1/ |
| E04 | AgentEditor lists/gets/updates/removes/defaults existing agents; no documented add; agent configuration uses system, permissions, model and steps | https://opencode.ai/v2/docs/agents/ and https://opencode.ai/v2/docs/build/plugins/ |
| E05 | CLI plugin has sidebar/footer/panel/dialog contributions and separate ./tui export | https://opencode.ai/v2/docs/build/plugins/cli/ |
| E06 | Native subagent docs advertise sessionID continuation; background completion notifies parent; default depth one | https://opencode.ai/v2/docs/tools/ |
| E07 | Child agents use their own permissions; matching/order and saved approvals require careful composition | https://opencode.ai/v2/docs/permissions/ |
| E08 | Code Mode nested tools retain permissions; session move/rename and some worktree utilities lack individual permission prompts; patch checks every affected edit path | https://opencode.ai/v2/docs/tools/ |
| E09 | Websearch provider catalog includes optional-key TinyFish; other providers require configuration/credentials | https://opencode.ai/v2/docs/websearch/ |
| E10 | Console-hosted search costs $0.01 per successful search, not per individual result; docs do not establish a Go-included free-search entitlement | https://opencode.ai/v2/docs/console/websearch/ |
| E11 | Native compaction defaults to auto, keeps roughly 15k recent tokens; history remains stored; provider-native checkpoint portability limited | https://opencode.ai/v2/docs/compaction/ |
| E12 | Magic 0.48.0 supports compaction-off knowledge-only mode; historian.disable is distinct | https://github.com/cortexkit/magic-context/blob/fdb4253afff153d16d45c65e74f48896412895c1/CONFIGURATION.md and packages/plugin/src/config/agent-disable.ts at the same revision |
| E13 | Magic V2 setup/conversion documents marker repair and warns against re-conversion; getting-started defaults describe Magic-owned mode | https://docs.cortexkit.io/magic-context/getting-started/opencode-2/ |
| E14 | Published AFT 0.58.1 has a V2 effect entry/tool transform, not merely V1 metadata | https://cdn.jsdelivr.net/npm/@cortexkit/aft-opencode@0.58.1/package.json and dist/entry/server.js; serverEffect/makeServerEffect, registerV2Tools |
| E15 | Current models use case-sensitive provider/model#variant, variants depend on catalog; compatible local provider example supplied | https://opencode.ai/v2/docs/models/ |
| E16 | Copilot device OAuth and account model synchronization supported | https://opencode.ai/v2/docs/providers/ |
| E17 | Plugin packages support pinned specs/local paths/Git specs; explicit update; startup cached/missing-package lifecycle differs from a synchronous installer | https://opencode.ai/v2/docs/plugins/ |
| E18 | Skills/MCP native discovery and permission surfaces exist | https://opencode.ai/v2/docs/skills/ and https://opencode.ai/v2/docs/mcp-servers/ |
| E19 | CLI service commands, headless run, API and debug paths available; normal V2 installer replaces V1 command | https://opencode.ai/v2/docs/cli/commands/ and https://opencode.ai/v2/docs/migrate-v1/ |
| E20 | Config instructions field accepted but not loaded; AGENTS.md is instruction source; CLI uses global cli.json; host update key differs from V1 | https://opencode.ai/v2/docs/config/ and https://opencode.ai/v2/docs/instructions/ |
| E21 | Authenticated API exposes permission/form replies, prompts, session permissions, config updates, credential listing including secret values, plugin RPC and filesystem writes not confined to the location; endpoint existence does not prove seat access | https://opencode.ai/v2/docs/api/ — credential.list: "including its secret value"; experimental.fs.write: "the target is not confined to the location"; verified during review and follow-up retrieval 2026-10-12 |
| E22 | Project plugin drop-ins auto-load and configuration can reload; instruction-file changes affect sessions; ordinary rules/config precedence differ from global experimental policies | https://opencode.ai/v2/docs/plugins/ and https://opencode.ai/v2/docs/instructions/ and https://opencode.ai/v2/docs/policies/ and https://opencode.ai/v2/docs/permissions/ |
| E23 | Native saved approvals are durable project-scoped allow rules; review against F2-PE-05 and revocation requirements before using asks | https://opencode.ai/v2/docs/permissions/; docs/features/permissions.md:69,157 |
| E24 | Opus review inspected published AFT 0.59.0 (reported latest 2026-10-12), exact @opencode/plugin peer dependency 2.0.11, exact ordinary @opencode/client dependency 2.0.11, and built-in tool replacements; E14 remains the earlier 0.58.1 inspection | https://registry.npmjs.org/@cortexkit/aft-opencode/latest and published 0.59.0 artifacts; pin hashes and replacement permission behavior in G7 |
| E25 | Child agents use their configured agent permissions; child sessions separately inherit session rules in effect at creation, with last matching rule winning | https://opencode.ai/v2/docs/build/plugins/ — "Child sessions inherit the rules in effect when they are created"; verified during Opus re-review and saved-source spot-check 2026-10-12 |
| E26 | Live wire capture (2026-10-13, fixture stub, host 2.0.27): the native `subagent` tool schema carries `model` (`providerID/modelID` or `providerID/modelID#variant`; "NEVER set this unless the user explicitly asks"), `sessionID` (pattern `^ses`; continues a previous child conversation) and `background` (asynchronous; completion notification; no polling). Schema presence is observed; runtime continuation behavior is not yet proven | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN4A2-AFT-HARVEST.md (stub-first-tools-body.json) |
| E27 | Live wire capture: the native `shell` tool takes `command`, `workdir`, `timeout` (default 120000 ms) and `background` (returns immediately; completion notification); commands run under zsh on macOS. The Code Mode `execute` catalog in the system prompt lists `tools.opencode.session_move`, `session_rename`, `worktree_create`, `worktree_list`, `models`, `list_mcp_resources` and `read_mcp_resource` | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN4A2-AFT-HARVEST.md |
| E28 | G1 PASS on 2.0.27: the sandboxed host resolved every path inside the fixture, ran as the sole host process, honored `OPENCODE_DB`, and disabled updates through the schema key. `run --standalone` cannot bind an ephemeral port under the containment profile (fail-closed), so turns were driven through a sandboxed `serve` on one reserved loopback port plus `run --server` | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN2-G1.md; EARLY-4MW3-RUN3-G2.md |
| E29 | G2 hook contract observed: `permission.evaluate` event keys are [sessionID, agent, action, resources, metadata, source, effect]; `tool.execute.before` keys are [tool, sessionID, agent, messageID, id, input]; the before-hook runs before permission evaluation; plugin order is preserved and later hooks see earlier mutations; a plugin deny blocks the tool even under `--auto` (executed:false); a throwing before-hook blocks the call, skips downstream hooks and leaves the session alive; a plugin whose setup throws is dropped with a WARN while other plugins stay active; `plugin.list` is empty for about 12 s after start (async load race); `session.created` carries no parentID; no `session.idle` was observed | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN3-G2.md |
| E30 | Candidate load results (2026-10-13): AFT 0.59.0 loads from its package directory on host 2.0.27 despite the 2.0.11 peer pin (id `aft-opencode`, server+tui); its native binary installs under the XDG cache (`base/cache/aft/bin/v0.59.0/aft`) and needs an exact exec allowance under containment, otherwise tools fail fast with EPERM; the replaced `read` then succeeds in about 105-157 ms. Magic 0.48.0 loads (server+tui, 5 `ctx_*` tools, a `§1§` tag marker and an extra instrumented request leg on observed turns; in-process, no worker child; store initialised). All four plugins (g2-probe, AFT, Magic, g2-probe2) coexist: 92 plugins active, 32 tools offered, no name collisions, hook order preserved. AFT emits an advisory `rpc.aft.hostToolOverlap` warning because built-in patch and shell remain enabled beside AFT's apply_patch and bash. Embedding/model-download failure lines and Magic dreamer behavior beyond 60 s were not observed (log buffering) | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN4A-G2-AFT.md, RUN4A3-AFT-RUNTIME.md, RUN4B-G2-MAGIC.md, RUN4C-G2-COMBINED.md |
| E31 | G2a shell-reach battery (2026-10-13): a seat-originated shell child inherits OPENCODE_SERVER_PASSWORD/OPENCODE_PASSWORD (presence and length only, values never recorded) and authenticates to the fixture server (200); the ps-based env-read route was blocked by the experiment sandbox (a sandbox artifact, not a production guarantee); the state-file inventory and status-code probes are recorded | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A1-G2A-SHELL-REACH.md |
| E32 | G2a API battery: session permission PATCH accepted and persisted cross-session (204); experimental fs write accepted outside the session directory (200, file present); credential listing 200 with empty shape; wrong-password controls 401; the reply endpoint is auth-gated and ID-shape-validating; live-server correction: the reply body key is `decision`, and POST /api/session/{id}/permission creates permission requests | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A2-G2A-API.md |
| E33 | G2a reply verdict: with real pendings minted via POST /api/session/{id}/permission, the seat shell replied decision:once and decision:always - both accepted (204, consumed); the seat could also mint permission requests itself (200). No origin or ownership separation on the approval channel as shipped | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A3-G2A-REPLY.md |
| E34 | G2a mitigation: a fixture-only shell.hook create.before plugin scrubbing /PASSWORD|TOKEN|SECRET|API_KEY/i env names removed the credential variables from the seat shell's environment; the previously-successful authenticated call then failed 401 while the trusted client still authenticated (200). Route closed for env inheritance | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A4-G2A-MITIGATE.md |
| E35 | G3 authority battery: a Dispatch-shaped authority plugin (permission.evaluate + tool.execute.before) denied unapproved edits, honored path-bound approvals, enforced the protected floor against approvals, and blocked out-of-scope targets; the shell permission resource = the command text; the control-plane route stayed open at the authority layer (the mitigation requirement recorded) | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN6A-G3-AUTHORITY.md |
| E36 | G3 consumption + shell policy: consumed-on-use approval records closed the replay gap (the replayed unapproved edit was then denied); the shell command-policy denied credential and port-probing commands and allowed safe ones | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN6B-G3-CONSUMPTION.md |
| E37 | G3 always-grant: decision:always replies were accepted and consumed (204) but the grant persisted nowhere queryable (session, project, form and file inventories empty; re-mint creates an ask-type request) - native saved approvals are unusable for Dispatch's grant-store design; Dispatch must own its approval registry | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN6C-G3-ALWAYS-REVOCATION.md |
| E38 | G3 surfaces: project-local plugin drop-ins auto-load and fire hooks without config registration (surface OPEN); the config disable syntax (-name) works (a defense candidate); AGENTS.md content reaches the model as an Instructions-from block inside system message[0] (the injection surface OPEN in headless run). Residual: a CLI-run 500 versus API 200 discrepancy on the disabled-config serve needs A/B isolation | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN6D-G3-SURFACES.md |
| E39 | G4 session legs done (RUN7A-7D): child carries parentID; cross-parent continuation rejected verbatim; BG+parallel 2/2; same-parent continuation grows child history; mid-flight kill = terminal abort, no host recovery | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN7A-G4-SESSIONS.md; EARLY-4MW3-RUN7B-G4-CONTINUATION.md; EARLY-4MW3-RUN7C-G4-SAMEPARENT.md; EARLY-4MW3-RUN7D-G4-REMAINING.md |
| E40 | G5 worktree/race legs (RUN8B): shell-path worktree isolation PASS - distinct copies; same-file race first-wins/second-errors; worktree_create utility broken 3x500 | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN8B-G5-WORKTREE-RACE.md |
| E41 | G6 model legs (RUN9A): #high variant enforced; unknown SKU = explicit unavailable error, no child; switch lands on child session not parent | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN9A-G6-MODELS.md |
| E42 | G8 retrieval legs (RUN10A): no-key search fails both configs; extension fetches transport-blocked under containment; loopback fetch preview + spillover cap | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN10A-G8-RETRIEVAL.md |
| E43 | G9 context postures (RUN11A): posture A native-owned fail-closed; posture B ctx markers + no auto-fire ~240KB + manual-owner uncertain | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN11A-G9-CONTEXT.md |
| E44 | G4U rule-propagation leg (RUN7E, U19 case): parent shell-deny PATCH persisted (204); child created post-PATCH carries the deny rule (record-level propagation PASS, timestamp-ordered); enforcement UNVERIFIED - child shell tool unavailable in fixture (general agent), no deny-baseline exercised | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN7E-G4U-RULES.md |
| E45 | V1's free Exa search = the hosted-MCP path: the built-in websearch tool is available only with the OpenCode/Go provider OR OPENCODE_ENABLE_EXA=1 / OPENCODE_ENABLE_PARALLEL=1; docs state "No API key is required - connects directly to backend's hosted MCP service without authentication" | https://opencode.ai/docs/tools/ (the Nas research, 2026-10-13) |
| E46 | V2 preserves V1 MCP configuration (the migration compat: "Supported V1 functionality outside 3 breaking changes"; mixed mcp members recognized; the V2 shape = mcp.servers.<name> with type:remote + url); the Exa hosted MCP (https://mcp.exa.ai/mcp) advertises "No API key required", "Free and open-source" | https://opencode.ai/v2/docs/migrate-v1/ + https://exa.ai/mcp (the Nas research, 2026-10-13) |
| E47 | RUN12A Phase-2 gate (2026-10-13/14): the B-posture's V2-Magic auto-compaction NOT VERIFIED at the 5K threshold — 2.4KB→645KB wire with no auto-fire (no event/summary/legs); only the ctx_reduce nudge at Magic-counted ~53k; the manual compact shape completed-empty; never-both holds; posture A TRIGGERED as the fallback per the settled slate | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN12A-G9-VERIFY.md |
| E48 | RUN13A F-3 probe (2026-10-14): the host keeps prior observers after a deliberate tool.execute.before throw = fail-closed safe; residual: the deny plugin's rule never fired directly because the throw preempts permission evaluation | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN13A-F3-PROBE.md |
| E49 | RUN14A G2a exact-build rerun (2026-10-14): the Dispatch-shaped plugin LOADS (stable id dispatch verified); the env-scrub VALIDATED at the hook layer (both vars removed x3); the batteries 1-3 UNSCORED-from-seat honestly (exact gate denies shell UNKNOWN-SEAT before probes run); no OPEN, no fabricated PASS | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN14A-G2A-RERUN.md |
| E50 | RUN15A runtime match (2026-10-14): the runtime match — 8/8 sampled categories MATCH the code's actual emissions (6 direct + 2 via the byte-identical RUN14A live lines); zero mismatches; the full-294 coverage = pre-pilot | docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN15A-STRINGS-MATCH.md |
| E51 | The STRINGS register (2026-10-14): 294 entries, 16 categories, 7 review points — the F13-VH-11 sign-off material | docs/v2-migration/STRINGS.md |
| E52 | String sign-off (the user's 2026-10-13 word; the register = docs/v2-migration/STRINGS.md; the runtime match = RUN15A 8/8 sampled = MATCH; the F13-VH-11 = satisfied) | docs/v2-migration/STRINGS.md; docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN15A-STRINGS-MATCH.md |
| E53 | Pilot-entry approval (2026-10-13): the user approved the supervised real-work pilot — the remaining Phase-5 user gate (the pilot-entry approval) = SATISFIED; the pilot-evidence exit condition stays OPEN until the pilot runs. Entry checklist: strings sign-off DONE 2026-10-13 (E52); G2a exact-build rerun DONE per RUN14A (E49); macOS-matrix S-suite DONE inside the 1215 run (the .tgo/dispatch-4mw.20/progress.md status 2026-10-14 + commit 7a4b9b7). Pilot protocol armed per F13-VH-08: rollback flip + grant revocation + ledger preservation + reproduced-green re-entry | docs/DECISIONS.md; docs/v2-migration/STRINGS.md; docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN14A-G2A-RERUN.md; .tgo/dispatch-4mw.20/progress.md |

## Source and runtime uncertainties

| ID | Uncertainty | Evidence required |
|---|---|---|
| U01 | Tool-hook exact fields and coverage for nested tools, child/utility sessions; hook-order failures | Pin published API/source and execute G2/G7 |
| U02 | Same-parent sessionID continuation PROVEN (RUN7C: child msgs 3->6); cross-parent continuation REJECTED (RUN7A:43, 7B:37); parent-to-child RULE propagation = record-level PASS per RUN7E (E44), enforcement residual noted (child shell unavailable) | Done RUN7A-7D (E39) + RUN7E (E44) |
| U03 | Ask/question delivery for background/headless/disconnected clients | G3/G4 TUI and API evidence; historical issue reports are risk hints, not current defects |
| U04 | TinyFish anonymous quota and exact free-route terms, network availability | Recheck primary provider response/source and G8; prior 50/day report is not a permanent guarantee |
| U05 | Actual Go/Copilot variants, entitlement and image flags | Account catalog + metadata/request probes; no cost-bearing calls without authorization |
| U06 | Exact resolved AFT/Magic artifacts and host compatibility remain untested; AFT 0.59.0 is also a published candidate, not an unexplained installed-only version | Inspect resolved artifacts/hashes and dependency compatibility at rehearsal; earlier inspection was 0.58.1, later review 0.59.0 Load compatibility observed on host 2.0.27 (E30); behavior under real traffic, G7 tool policy and the G9 context comparison remain. |
| U07 | Plugin setup failure containment, dynamic approval hooks, gate ordering, scope utilities | G2/G3/G7; prove floor precedence against configuration/session overrides and malformed policies plus plugin failure/reload; ordinary native deny alone is not floor evidence |
| U08 | Full storage/service isolation including ambient project config and Magic override | Official source global-roots/global and debug paths; G1 before opening copied databases |
| U09 | Packaging runtime/dependency compatibility, cache/update activation, effect version | Test actual selected artifacts; do not invent an oc-plugin field or assume ./server required |
| U10 | Official deterministic plugin harness absent from retrieved docs | Demonstrate local compatible-provider harness and actual host tool calls; retain useful pure tests |
| U11 | Context owner cost/fidelity and old compartment recall completeness | G9 comparison with outgoing requests and inventory/anchor checks |
| U12 | Product debt vs claimed complete services | Requirement-ID matrix plus real side effects/call graph; audit below is code evidence, not runtime certification |
| U13 | Seat access to control-plane credentials, CLI discovery, API/PTY/RPC and pairing; source of permission/form/prompt replies | G2a dummy-credential fixture without copied production data, outbound tunnels blocked, no secrets printed or remote pairing completed; authenticated client is not automatically authenticated human intent |
| U14 | Fixed-floor policy precedence, malformed-policy behavior, plugin disable/drop-ins and inert seat activation | G2/G3 adversarial tests; proposed policy/stub mechanisms remain unverified |
| U15 | Native saved-grant scope per agent, suppression/tracking and revocation of session rules | G3 tests and F2-PE-05 store decision; rollback enumerates host and Dispatch state |
| U16 | Magic sidecar suppression and secondary-memory admission, including shared-service headless sessions | G9/G10 invocation and seat/task-scoping tests in both modes; preserve F11/F12 constraints |
| U17 | Other projects' active TGO waits/convoys/worktrees and obsolete discovery/config | Pre-cutover project inventory with drain/reconcile ownership; capture full .tgo state |
| U18 | Pilot-to-production identity/state/history transfer; native export/import ID and attachment fidelity | G14 with terminal pilot tasks, explicit identity/provenance map, budgets/bars/consumed approvals/revocations reconciled before admission; no reset or active-grant revival |
| U19 | Parent session-rule propagation can widen child authority or preserve intended task limits | RUN7E record-level PASS (E44: deny PATCH 204 persisted, post-PATCH child carries rule); enforcement residual (child shell unavailable); full enforcement/revocation still needs shell-capable child |

## Repository findings and provenance

Dispatch audit inspected `src/pi-entry.ts`, `pi-delegate.ts`, `permission-gate.ts`,
`workflow/*`, `sessions/*`, `memory/*`, `context/*`, `council/*`, `retrieval/*`,
`skills/README.md`, all feature digests and PRIMARY-SPEC. Primary defects are
summarized in PLAN section 2. Independent inspection must reproduce them before
repairs; line numbers can drift after edits.

The wiki/recall decisions remain authoritative in
`docs/features/durable-memory.md:103–212`: dual-vault file SSOT, comparative recall,
staged admission, supersede, compilation, source citation. Existing
`src/memory/vault.ts:106–117` does not implement its reported file effects.
`docs/EVIDENCE.md:191–196` explicitly rejects unsupported wiki savings and vendor
benchmark assumptions. Do not reinstate them as measured results.

TGO operational lessons live in `plugin/src/watchdog.ts`, `termination.ts`,
`session-reuse.ts`, `def-snapshot.ts`, `progress.ts`, `seat-sync.ts`, `self-update.ts`,
`magic-context.ts`, `sidebar/*`. Inventory outcomes and known failure tests before
retiring adapters; their V1 internals are not V2 contracts.

Read-only cutover inventory found conflicting JSON/JSONC plugin registrations,
TGO seat/default/setup discovery, and cached Magic below V2 minimum. Exact active
effective config and service/DB state remain to be verified on the rehearsal copy.
No credential values were recorded. Preserve whole Beads/Dolt stores and source
IDs; no passive-export-only migration.

## Decision provenance

The user requested the Pi-to-V2/macOS pivot, preserving features and philosophy,
then agreed Q1–Q6 in this conversation. Q5 retains manual controls during context
evaluation; Q6 permits fresh Dispatcher with searchable prior history. Build-mode
authorization permits saving the plan and reviewing omissions; it does not approve
the draft's proposed mechanisms, production cutover, or new feature deferrals.

Primary-agent settlement (user approval 2026-10-13): Dispatcher default;
native Plan as a separate read-only mode; native Build gated (outside normal
selection unless explicitly enabled in a separately bounded mode). Fixed
integrity holds across agent switching; host enforcement still needs G2/G3
evidence.

Q3 supersedes the Pi-era pinned path-(a) choice for the V2 comparison only; Q5's
manual-control requirements remain. F18's sidebar/panel target and F5 recovery /
non-progress outcomes were already approved. Their host mechanisms need evidence,
not a repeated vote on the underlying requirements.

## Independent review corrections (2026-10-12)

The second reviewer used github-copilot/claude-opus-5.5, verified from session
model metadata. Verdict NEEDS FIXES: four blockers and eight non-blocking findings.
PLAN section 11 records their disposition. API/spec spot-checks confirmed the key
claims; credential inheritance, policy containment and saved-grant handling remain
runtime uncertainties. No API calls against production services were attempted.
Prior TinyFish network failures and Exa payment observations remain comparison
inputs (PIN-RECORD), not assertions about current V2 native-provider behavior.

The Opus re-review closed all twelve initial findings at planning level and raised
NF1–NF5. PLAN section 11 records their corrections; runtime proof remains deferred.
The protected-surface inventory proposes an F2-PE-03 default-list amendment, not an
already-approved blanket extension. Owner services keep narrowly authorized state,
Beads and bootstrap operations. C5 remains exactly "no Allow-forever grant";
fixed-integrity safeguards admit no waiver. Production cutover must retain pilot
history, effects and current authority/budget restrictions as well as TGO evidence.

The subsequent Opus closure review closed NF2–NF5 and E24, with NF1 partial. NF6–NF9
are now addressed in PLAN: F1-AR-07/08/09/11/12 govern copied-workspace integration
and verdict/budget preservation; F4 reserves Beads reconciliation for the Dispatcher.
Valid bound spec approvals retain their consumption state, while permission grants
are revalidated. G14 rehearses synthetic handoff in Phase 4 and real pilot handoff in
Phase 6. G2a's dummy-credential fixture must reproduce the exact pilot build and
service/environment structure; any relevant change requires a fresh check before
pilot entry. Session ID/export fidelity and all containment behavior remain unverified.
