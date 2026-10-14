# Dispatch: OpenCode V2 migration plan

Status: user-approved 2026-10-12 after independent review and NF6–NF9 corrections. Runtime compatibility gates remain unexecuted.
Tracking: `dispatch-emo` — Plan Dispatch migration to OpenCode V2.
Baseline: Dispatch commit `58d21e8`; source audit, not a new runtime certification.

## 1. Destination and authority

Deliver Dispatch as an OpenCode V2 plugin for the macOS CLI, replacing TGO's
active orchestration while preserving Dispatch's approved features and philosophy.
Preserve access to existing OpenCode/TGO history and Magic knowledge. Start daily
work in a fresh Dispatcher session after cutover; old-session continuation is a
separate compatibility check, not a cutover requirement.

This plan authorizes no installation, migration, production configuration change,
credential transfer, commit, push, or release. Build mode authorizes saving the
planning artifacts. Experiments and implementation need subsequent approval.

The 18 feature specs, PRIMARY-SPEC, DECISIONS, and later recorded user decisions
remain the requirements baseline. This draft proposes mechanisms; it does not
silently amend requirements. Historical headers and completion claims are not
runtime evidence. The host/platform pivot supersedes Pi and Windows obligations,
but precise amendments must be recorded before implementation.

### Settled pivot decisions

| Decision | User direction |
|---|---|
| Host/platform | OpenCode V2; macOS-specific; replace TGO when ready |
| Q1 | CLI required; no OpenCode Desktop target; OpenChamber may be considered later |
| Q2 | Zero-paid web retrieval by default; no silent subscription/balance use |
| Q3 | Compare native-owned and Magic-owned context management before selection |
| Q4 | Preserve existing history and memory with verified migration |
| Q5 | Retain Magic manual reduction/wrapup/recompression controls during evaluation; replace only with evidence and approval |
| Q6 | Fresh Dispatcher session acceptable if old history remains searchable |

Q3 reopens the Pi-era path-(a) pin for the V2 comparison. The earlier pin remains
historical evidence, not a V2 selection. Q5 preserves manual controls during that
comparison. This supersession does not approve a new owner or waive F11/F12 rules.

Preserve four seats, lean prompt cores, retrieval-led reasoning, the shared
writing style, proportional workflows, validated delegation envelopes, fresh
reviews, Dispatcher-owned Beads mutations, staged sourced memory, bounded
recovery, and explicit material-drift approval. Keep project ceilings 3 Writers,
3 Seekers, 2 Experts and machine-wide ceiling 8 unless the user changes them.
No new blanket permission grant follows from switching hosts.

## 2. Correct the implementation baseline

The earlier statement that every feature was complete is withdrawn. The current
code contains reusable policy helpers, Pi adapters, and gaps in actual services.
Existing test counts establish neither live host reachability nor conformance.

| Finding | Evidence in current source | Required response |
|---|---|---|
| Approval can be model-attested | `src/pi-delegate.ts` builds approval from tool arguments; `src/workflow/gates.ts` checks shape | Host-authenticated approval registry; model statements never mint authority |
| Resume launches fresh processes | `runDelegate` launches `pi -p --no-session`; settled IDs can be synthetic | Real native session handles and lineage/identity checks |
| Council lacks production invoker | `src/council/sink.ts`; production default sink | Actual three-lens calls; missing verdict parks, never completes as reviewed |
| Scope is disconnected from tool calls | `src/pi-entry.ts` supplies call IDs/empty scopes | Stable host-bound task/envelope identity on every action |
| Concurrency is process-local | `src/pi-delegate.ts` ledger counters | Durable shared admission and isolated Writer worktrees |
| Wiki and migration helpers return success-shaped objects | `src/memory/vault.ts:106–117` | Actual file writes, compilation, dry-run converters, recovery verification |
| Skills are placeholders | `skills/README.md`; prompt skill metadata | License-admitted packaged bodies and verified loading |
| Update check has no install record | `src/pi-entry.ts` passes `record:null` | Real distribution/install record and update execution |

The migration matrix must expand to every stable requirement ID, preventive
adversarial scenario, and later amendment. Preserve IDs and trace historical
scenarios; replace Pi-specific mechanisms without deleting the intent they test.

## 3. Feature-preservation matrix

This is the feature-level map, not the completed 212-requirement coverage ledger.

| Feature | Preserve | V2 work and evidence |
|---|---|---|
| F1 roles | Dispatcher/Writer/Seeker/Expert; 3/3/2 and global 8; independent arbitration | Native agent definitions, authenticated child/task binding, scheduler, worktrees; prove cross-process limits and scope separation |
| F2 permissions | Fixed integrity floor; user-directed configurable policy; protected paths; AFT operation mapping | Native rule baseline plus permission/pre-execution hooks; prove child, MCP, patch, shell and nested-tool paths; failure without plugin must not expose protected actions |
| F3 SDD | tiny/standard/heavy proportionality; approval, drift, revision and exception gates | Persist records and authenticated approvals; distinguish research/consultation from implementation; explicit zero-touch tasks stay eligible for compact handling |
| F4 Beads | Sole tracker; typed Dispatcher mutations; ownership/outage/reconcile rules | Port typed tools; full JSON parsing before output truncation; durable uncertain-operation reconciliation |
| F5 sessions | Guarded resume, cancellation, checkpoint rollover, two recoveries, no side-effect replay | Native handles, interrupt/status reconciliation, durable budgets; atomic admission and real concurrency; cancellation is never rollback |
| F6 distribution | Batteries included; self-update/stage/revert; checksum/SHA rules | V2 package entries and compatible API pins; macOS installers; coordinate host cache lifecycle and restart; retain user edits |
| F7 presets | User-approved Go/Copilot assignments and named backups; highest supported reasoning | Verify actual account catalogs and variant IDs; enforce after dispatch/resume/model switching; no silent fallback |
| F8 skills | License-gated roster, lazy bodies, core/exposure budgets | Package real bodies; native skill permissions; collision handling and whole-request measurements |
| F9 bootstrap | First-prose additive setup; Beads dependency; no clobber; visible parks | V2 config/schema and identity; resolve approved always-trust intent against V2 semantics; no global config mutation by implication |
| F10 retrieval | Zero-paid, seat matrix, citations, bounded snippets, plan-bound criticality | Compare native-first, native with optional donsetch, and donsetch-primary; retain markdown.new/Context7 comparison; authenticate Writer lookup grants; exhaustion remains disclosed/parked |
| F11 memory | Git-backed project/shared wiki SSOT; staged admission; supersede; user deletion; source links | Real vault services, bounded verifier and compile jobs, comparative recall probe; databases remain derived |
| F12 context | Single compressor owner; every-call core; archive/history separate from memory; manual controls | Compare ownership modes; migrate Magic coordinates; independent review sessions exclude ambient context injection |
| F13 validation | Requirement-complete evidence, controlled retries, supervised pilot, rollback | Replace Pi harness; real V2 host with deterministic local provider where feasible; macOS CI and real-account smoke lanes |
| F14 style | Shared always-on style and verbatim carve-outs; advisory-first lint | Context-hook reinjection and reviewer-visible lint; instructions guide generation, no post-hoc chat rewriting |
| F15 retrieval discipline | Cite-or-fetch; disclose-or-drop; source-bound file claims | Runtime/review coverage across seats, tool reports and languages; no search tool means no invented citation |
| F16 council | Three tool-less lenses; 2/3 verdict; dissent; bounded retries; no self-reconciliation | Dispatcher launches real lens sessions; revision-bound packet/verdict registry; scheduler and cost ledger apply |
| F17 vision | Independent eyes; stamped revisable descriptions; image text untrusted | Native attachments/read plus Seeker consultation and image transport; runtime model capabilities checked |
| F18 tracker | Read-only scoped board; errors/staleness explicit; bounded dependencies | Server RPC/data contract plus CLI sidebar/panel/status; test visibility, failure states and large stores |

Windows removal also updates F2/F4/F6/F13 and primary release gates. macOS CPU
support remains a packaging question: local arm64 is verified, work-machine CPU
must be inventoried before selecting arm64-only versus arm64+x64 coverage.

## 4. Proposed runtime boundaries

### Server and CLI

Use a stable-ID V2 server plugin and a CLI UI entry in the same package. Preserve
host-neutral modules behind explicit adapters. Agent creation uses supported
configuration/agent files unless a verified API supplies creation: documented
`ctx.agent.transform` edits existing agents and has no `add` method.

Use `ctx.session.hook("context")` for normal agent-loop request cores. Admission
`prompt` alone is insufficient. Address compaction/title/generate surfaces
separately; never inject an implementation seat's authority into utility requests.
Register tools, commands, MCP and skills with the documented transforms. Validate
tool inputs and paths against the actual V2 schema, not the old tool names.

### Authority and delegation

Maintain a durable session-to-seat/task/envelope/lineage registry bound to host
session IDs and dispatch identities. Register the child before any mutating tool
can run. Verify actual child agent, parent, workspace, model, permission epoch,
spec revision and prompt fingerprint when reusing. Unknown identity parks.

Record approval through a verified user-response channel, with immutable identity,
revision, scope and consequence fields. Permission asks and question dialogs are
candidate mechanisms, not evidence by themselves. A model-provided approval object
or historical transcript never grants permission. Define concurrent consumption,
restart inheritance, withdrawal, and expiry before enabling implementation.

Server authentication proves client access, not human intent. V2 exposes permission
and form replies, prompt admission, session-permission changes, credential access,
configuration updates, filesystem writes and plugin RPC. A seat that can authenticate
to these operations could forge approval or widen its own authority. G2a must prove
user-client/seat separation before G3 can certify authenticated approvals. Test CLI
API discovery, direct HTTP, pairing, shell/PTY, MCP and nested-tool routes. Removing
environment credentials alone is insufficient: test credential discovery and
same-user access to protected files too. Environment filtering and macOS containment
are candidate mechanisms, not verified guarantees.

Inventory authority-bearing surfaces: project/global OpenCode configuration, plugin
drop-ins, the AGENTS.md instruction chain, service authentication and databases,
Magic storage, Dispatch approval/budget/session state, and Beads stores. This
inventory proposes a Phase 0 amendment to F2-PE-03's default protected list; the
expanded defaults require user approval, not silent adoption. Define operation-
and owner-specific access: plugin services retain authorized state persistence,
the Dispatcher retains typed Beads mutations, and F9 retains its bounded AGENTS.md
block operations. Other authorized configuration changes follow the validated
explicit-user-change path. Ordinary rules may be overridden
by nearer configuration or session rules. The documented final-deny behavior for
permission hooks and saved approvals does not establish a universal policy floor.
Evaluate global policies and inert seat definitions activated by a healthy plugin;
test malformed policy, disabled plugin, reload and competing transforms before
claiming fail-closed behavior.

Settle F2-PE-05's grant store before implementation. Native saved approvals are
durable project-scoped rules. Preserve C5 exactly: no Allow-forever grant.
Test suppression or tracking that preserves Dispatch scope, duration and revocation.
If neither is feasible, use a controlled approval channel. Revocation/rollback must
cover native saved permissions, session rules and Dispatch grants, including grants
created through other tools or clients.

Keep native permission ceilings separate from model tool exposure. A tested host
policy floor must protect fixed integrity constraints even if Dispatch fails to load.
Whether a capability requiring dynamic approval can be safely enabled without a
live gate is a probe gate; if not, keep it unavailable. User policy changes follow
the already-approved validated path, not an additional blanket refusal.

V2 child agents have their own configured agent permissions, not merely a subset
of the parent's agent permissions. Separately, child sessions inherit the session
rules in effect at creation. Test both layers: widened parent session rules must
not widen a child's task authority, and intended task limits must survive creation,
continuation and revocation. Native `subagent` permission controls routing as well
as model availability, but does not establish that inherited session rules are safe.
Investigate the sessionID continuation contract on the pinned build; old issues
and current docs disagree. Prefer native orchestration only after it passes.
Use public session APIs if the native tool cannot satisfy the envelope/identity
contract; do not create undocumented runtime dependencies.

### Additional trust paths

Cover GPT `patch` paths as well as edit/write. Cover every AFT operation, MCP
tool, and nested Code Mode call. Session move/rename and some worktree utilities
request no individual built-in permission: tool availability alone cannot prove
task authority. Keep Code Mode unavailable until that path is verified; this is
a proposed experiment posture, not a permanent user-policy amendment.

Keep hidden historian/verifier children separate from worker admission and review
authority. Account for their model spend. Utility-agent exemptions must be explicit
and must not allow a hidden session to perform ordinary Writer actions.

Preserve F12-WC-06's noninteractive boundary: no archive, historian, or retrieval
sidecars in noninteractive product invocations. Their evidence channel is the
validated delegation envelope. Interactive utility children and services must be
identified separately from headless worker execution. Test harnesses may explicitly
invoke isolated mechanisms to establish evidence, but that does not authorize them
in headless product operation. If a candidate context mode requires background
sidecars for those invocations, record a proposed F12 amendment and ask the user;
Q3's comparison approval does not waive this constraint.

## 5. Context, wiki and retrieval decisions

### Context comparison

Evaluate two baselines on copied data and identical tasks:

| Mode | Ownership | Manual controls | Main risk |
|---|---|---|---|
| Native + Magic knowledge-only | OpenCode compacts; Magic `compaction.enabled:false` supplies knowledge tools | Native manual compact and Magic search/expand; lacks ctx_reduce/new compartments/wrapup | Existing concealed history may reappear; recall completeness not guaranteed |
| Magic-managed | Magic compacts; host automatic compaction off | Tagged reduction, compartments and Magic controls retained | Auxiliary calls, lifecycle/store dependency, cache churn |

Published Magic 0.48.0 supports knowledge-only mode; disable-historian alone does
not establish it. Do not select based on an earlier claim that it is unsupported.
Measure preservation, exact-source retrieval, manual recovery, stale-context
contamination, overflow recovery, auxiliary calls, cache tokens and latency.
No cost winner is presumed. Keep opaque provider-native checkpoints outside the
baseline until portability is evaluated. Selection needs the user's approval.

### Durable knowledge remains separate

Both modes retain the Karpathy-inspired raw/wiki/index/log design. Build actual
project and machine vault services and source-stamped admission. Run the approved
recall comparison across eligible Mem0, MemPalace, qmd and custom candidates;
revalidate historical candidate facts and licenses before use. The file-index
floor is not a substitute for the promised comparative evidence. Magic storage
can aid recall but never silently becomes the authoritative vault. Migrate useful
TGO knowledge through source-linked staging or an explicit user-approved import;
do not auto-promote all old memories.

Magic knowledge-only mode still retains memory/notes, Dreamer activity and memory
injection; it is not a read-only archive. Inventory writes and background jobs in
both candidates. Route authoritative promotion through F11 or disable conflicting
paths. Any retained secondary memory must be explicitly derived, source-linked and
non-authoritative. Test per-seat/task archive scope and reviewer isolation. Magic
must not become the selected recall backend before F11's comparative probe.

### Retrieval comparison

Native websearch/webfetch exist. Hosted Console search is separately billed;
Go entitlement does not establish free search. TinyFish's optional-key route has
quota evidence, not a guarantee of unlimited free service. Compare no-key result
quality, quotas, network failures, ordinary fetches, JS/PDF cases, crawl needs,
provenance and enforcement against donsetch. Disable paid routes unless explicitly
authorized. Compare native-first, native+optional-donsetch and the existing
donsetch-primary chain, including markdown.new and Context7, then
amend F10's named chain with user approval. Native fetch is not equivalent to every
donsetch operation. Revisit the signed boundary review if packaging changes; the
Dispatch package's own AGPL license does not automatically change when removing
an external dependency.

Recheck previous TinyFish network failures and Exa payment observations; they inform
experiments but do not prove current native-provider behavior. Include native fetch's
binary limitations and required PDF/image/JS/crawl cases, not only ordinary HTML.

## 6. Fresh-pass findings missing from the previous outline

| Finding | Planning response |
|---|---|
| TGO watchdog/termination/progress mechanisms were not inventoried | Compare `watchdog.ts`, `termination.ts`, `background.ts`, `progress.ts`, `suspend.ts`, `replay.ts` against F5; native steps cap is not an idle/stuck/process-stop guarantee |
| Native permissions can ask, but child/headless routing is unverified | Probe active TUI, background child, disconnected UI and headless; unresolved requests must not hang indefinitely or silently authorize |
| Built-in Plan/Build remain alternate primary agents | Obtain user decision on Dispatch-only versus explicit non-Dispatch mode; never claim fixed safeguards cover an untested alternate path |
| Code Mode utilities can alter session/worktree scope | Test nested hooks and authority; deny or provide controlled wrappers when coverage is insufficient |
| Current agent API cannot add agents via transform | Install/define agents through verified config rather than inventing `editor.add` |
| Old resume issues conflict with current documentation | Version-specific source/runtime test, no reuse claim based solely on a notice |
| Provider variants and Go/Copilot entitlements are account-specific | Live read-only catalog probe; preserve assignments rather than silent substitutes |
| Pi harness is host-specific | Keep meaningful policy tests; replace host integration harness and fake-runner 'live' evidence |
| V2 service survives the CLI | Disposal, background jobs, watcher cleanup, restart and version activation require service-level tests |
| Historical HANDOFF is stale and internally contradictory | Add current pivot pointer; preserve old document as historical evidence |
| Separate TGO eval-harness work is active | Preserve it; decide adaptation independently, no deletion or implicit migration |
| Native UI/ask support changes feasibility | Sidebar/panel and human-in-loop asks are already specified targets; revisit deferred mechanisms without treating availability as approval to change scope |

## 7. Ordered evidence gates

These are planned experiments, not executed results. Record exact host/plugin
versions, source revision, resolved paths, prerequisites and output for each.

| Gate | Claim and adversarial evidence | Pass/failure response |
|---|---|---|
| G1 isolation | Separate binary/service/XDG roots and copied Magic store; inspect resolved paths and ancestor config | No production DB/config access; stop if paths alias production |
| G2 load/API | Server+CLI entries, cleanup, plugin failure and ordering; actual hook fields | Required gate active before worker actions; unavailable feature parks |
| G2a control-plane separation | From seat shell/PTY, MCP, fetch and Code Mode attempt API discovery/pairing, permission/form replies, forged prompts, session/config changes, credential reads, RPC and filesystem writes; inspect credential exposure without printing secrets | Seats cannot mint approval, widen policy, obtain protected secrets or tamper with authority state; otherwise live grants remain parked and shell posture requires a decision |
| G3 identity/authority | Wrong parent/agent/task, forged envelope/approval, revoked or stale scope, competing hooks; plugin disable/drop-in, config override and AGENTS.md injection; persistent approval replies, saved/session-rule revocation and widened/restricted parent-to-child session-rule propagation | Unauthorized actions blocked before side effect; user grants remain usable; no Allow-forever grant; inherited rules cannot widen child task authority |
| G4 delegation | Actual sessionID continuation, metadata equality, foreground/background completion, service restart, cancel race | True continuation or explicit checkpoint handoff; no cancelled respawn or unknown-stop success |
| G5 concurrency | Two clients/service restarts, same-task race, 3/3/2 and global 8, worktree edits/integration, shared external-service serialization | Atomic admission; isolation and authoritative merge; shared services coordinated; budgets never reset |
| G6 models | Both account catalogs, reasoning variants, backup unavailability, manual/model-switch drift, vision | Approved assignments enforced or visibly parked; no self-report substituted for host metadata |
| G7 tools | Native edits/patch/shell, AFT built-in replacements and mixed operations, MCP tools, nested execute and worktree/session utilities | Operation/argument/target checks cover all exposed paths; otherwise remove unsafe exposure |
| G8 retrieval | Three stack options, markdown.new/Context7, native no-key quota/exhaustion, paid-route refusal, binary/JS/crawl parity, Writer grants, citations | Zero-paid default and accurate disclosure; missing acceptance-critical evidence parks |
| G9 context | Both owners across compaction/restart/model switch, manual controls, old anchors, hidden children, Magic memory/Dreamer writes and seat/task archive scope; shared-service and standalone headless run | Single owner; core survives; history searchable; clean reviews stay clean; no F11 admission bypass or noninteractive archive/historian/retrieval sidecars; uncertain invocation identity parks sidecars |
| G10 knowledge | Stage/promote/supersede/compile/search/export/recover in both vaults, contradictions, recall comparison | Actual persisted files with source links; no implicit promotion/deletion; measured backend selection |
| G11 workflow/review | Zero-touch vs consequential tasks, drift contest, real Expert and three lenses, missing dissent/packet growth | Proportional approved pipeline; authenticated gates; no degraded council or reviewer self-approval |
| G12 UI/style/skills | Panel visibility, stale/error states, >page-sized store, actual licensed skill loading, prompt exposure, style overrides | No missing-as-empty states; budgets verified; advisory findings visible; prose generated under shared rules |
| G13 install/update | Fresh macOS setup, user-edit preservation, missing deps, bad SHA, staged update/revert, service restart | Required dependencies installed or setup parked; no active swap or rollback loop |
| G14 conversion and pilot handoff | Copied V1+Magic conversion, inventories/anchors/source recall, fresh Dispatcher, rollback rehearsal; terminal pilot tasks, identity mapping and handoff of budgets, cancellations, consumed approvals, revocations, session/Magic history and workspace outputs | Preserve recoverable state and searchable pilot history; no budget reset, revived grant, approval replay or cancelled-task reuse; outputs integrated under F1 authority; conversion marker honored; uncertain handoff parks cutover |

G2a uses a separate synthetic fixture with dummy credentials, no production-history
copy and blocked outbound tunnel egress. Mirror the pilot build's exact host/plugin
versions, enabled plugins, environment structure, credential-delivery paths and
service registration, replacing every secret with a dummy value. Record that fixture
manifest and rerun G2a against the exact proposed pilot build before Phase 5; relevant
configuration or artifact changes invalidate the earlier result. Do not run its attacks against G1's copied
Magic/history fixture or a real account. Detect and refuse a pairing attempt before
exposure; a harness guard preventing the attempt is not proof of seat containment.
If the seat reaches an unauthorized operation, score FAIL without completing remote
pairing or exposing secrets. Record and remove fixture-local persistent changes.
Include parent-to-child rule propagation in G2a/G3; child creation must not turn an
unauthorized parent rule change into a fresh grant.

Probe source/documentation contradictions first. Prefer deterministic scripted
host sessions through a local OpenAI-compatible stub where possible, plus a small
authorized real-provider lane. A fake runner never earns a real-host PASS. Pin the
host API test harness only after demonstrating its boundary. Replace Windows CI
with macOS lanes; choose CPU/runtime matrix from deployment inventory. Preserve
F13's one recorded flake retry and no favorable tie-break.

## 8. Delivery sequence and exit gates

| Phase | Deliverable | Exit gate |
|---|---|---|
| 0 — specification reconciliation | Per-requirement matrix, settled decisions, deferral register, verified API contract, compatibility tickets | User approves amendments/experiments; no uncovered requirement |
| 1 — disposable V2 probes | G1–G9 including G2a contract evidence; resolve context/retrieval/agent policy decisions. Parent-to-child rule propagation (U19) was not exercised in the early phase; a Phase-1 case in G4/G5 must cover it | Critical authority, session and tool contracts proven on pinned release |
| 2 — host foundation | Server/CLI package, agents, task registry, authenticated approval, permission floor, scheduler | G2–G7 adversarial paths pass; gate failure tested |
| 3 — workflow and services | Real delegation/Beads/review, vault/recall/context, retrieval, skills/style/vision/tracker (+ Phase-3 work items from the Phase-2 review, detailed below) | G8–G12 pass; every exposed service has a production caller and durable effects |
| 4 — packaging and conversion rehearsal | macOS installer/update and cloned TGO cutover; G14 handoff rehearsal with synthetic pilot state | G13 and G14 conversion/synthetic-handoff cases pass; documented recovery; pilot-entry conditions below complete |
| 5 — isolated supervised pilot | Approved pilot in isolated V2 installation while V1/TGO remains production; copied workspaces or exclusive project ownership; watched real tasks | Pilot evidence accepted; scoped exceptions recorded as exceptions, not clean passes; release gates pass |
| 6 — production cutover | Separately approved repeat of verified conversion/retirement; terminal pilot-task reconciliation, state/history/output handoff and fresh Dispatcher | G14 handoff and production smoke/recovery checks pass; no reset authority/budgets, stranded pilot or TGO work, or duplicate orchestration |

Phase-3 work items (from the Phase-2 review): (a) resume-check hardening per F5-DS-12 — the spec revision, the prompt fingerprint, the workspace, the permission epoch (delegation.ts currently validates specRevision only for non-emptiness); (b) the Q38 per-seat read-only shell allowlist — compound-per-segment validation plus PAGER/EDITOR/GIT_* env tricks (authority-gate.ts currently has a 3-pattern deny-list that misses leading-position `nc`; seats.ts carries no shell-policy field); (c) the plugin.ts comment/enforcement alignment — the comment cites the scope-throw at tool.execute.before but the wired listener only logs (the enforcement rides permission.evaluate alone). See .tgo/dispatch-4mw.17/progress.md.

Phase 0 resolves the wayfinding frontier before implementation tickets are
finalized. Use Beads for the shared map and tickets; this document is the design
artifact, not a parallel status tracker. Independent spec review and council
review precede user approval per the existing process. Major new feature decisions
retain the per-feature research/grilling discipline. User approval of this draft
does not by itself authorize a production cutover.

After approval of their bounded experiment scope, G1–G3 may run alongside Phase 0's
detailed matrix to retire host/authority risks early. That parallel sequencing grants
no production access or implementation permission. The completed matrix remains an
implementation and pilot-entry gate.

Before Phase 5 pilot work, preserve F13-VH-04's entry gate: requirement-complete
executable coverage, the S-suite green on the approved macOS matrix, refusal and
disclosure strings checked verbatim and signed off, and explicit user pilot-entry
approval. Production conversion authorization is separate. An accepted exception
does not convert failed evidence into PASS or waive a fixed-integrity constraint.

## 9. Cutover and rollback contract

Before any production conversion, stop clients, the V2 service, Magic writers and
relevant Beads writes. Verify quiescence. Capture complete OpenCode and Magic
stores including WAL/SHM companions, config/state, exact binaries/plugins, vaults,
archives, and whole Beads/Dolt stores. Keep backups private; never dump credentials.

Inventory every affected project. Capture gitignored .tgo progress, runs, await.json,
convoy state, session maps and unmerged worktrees. Drain, cancel/reconcile or checkpoint
active work with an owner and recovery procedure; do not retire tools needed by a live
convoy or wait. Inventory global/project TGO agents, setup skills, MCP registrations
and instruction fragments. Reconcile V1 keys ignored/rejected by V2, including
instructions, legacy agent fields and top-level subagent_depth. Preserve unrelated
projects and evaluation work; do not silently rewrite their task authority.

Reconcile duplicate JSON/JSONC and singular/plural plugin entries on the copy.
Retire TGO routing/default agent/active seat definitions and setup-specific skills
without deleting historical evidence or independent skills. Load exactly one
orchestration owner. Carry selected AFT/Magic versions compatible with the tested
host. Run the documented Magic marker repair on the copy before V2 conversion.
Confirm conversion completion before normal work. Never clear the conversion
marker to retry: reconversion can destroy post-upgrade messages.

At production cutover, repeat the verified sequence with explicit authorization.
Use a fresh Dispatcher session and source-linked access to historical TGO context;
old instructions remain evidence, not authority. Do not auto-copy Pi session IDs
into V2 or migrate credentials. Preserve each project's Beads identity.

Before Phase 6, settle every pilot task to a verified terminal state. Resolve any
unconfirmed stop before cutover; terminal does not mean successful. Capture the
isolated pilot's task/lineage identities, session ledgers, recovery/repair spend,
cancellation bars, authoritative review verdicts keyed by case and artifact revision,
shared integration budgets, valid spec approvals with revision/lineage bindings and
consumption state, permission grants, revocations, side-effect records, Magic
writes and history. Reconcile that state into production before live admission;
never initialize fresh task/integration budgets or reroll an existing authoritative
verdict. Revalidate permission grants against current policy, scope, duration and
revocation before admitting them; do not blindly import an old active grant. Carry
valid spec approvals with their bindings and consumption state so an authorized
in-scope restart does not redundantly request approval. Unverified provenance, changed
revision/scope, or an unrelated lineage cannot confer approval through this handoff.
Keep terminal-task bars effective even when session history is imported only for
search. Unknown identity mappings or incomplete reconciliation block cutover.

Preserve pilot sessions and Magic history as source-linked evidence without
overwriting the newly converted production stores. Session export/import is a
candidate mechanism whose identity and attachment preservation must pass G14;
if it cannot preserve IDs, use a validated provenance map and searchable archive.
Map tasks and lineages independently of host session IDs. Do not infer reusable
session authority from archive access. Keep the isolated stores until inventories
and source recall confirm preservation.

For each copied-workspace output, preserve its recorded base revision and integrate
through an isolated branch/worktree against that base. Compare the current target
revision and working-tree state with the recorded base before applying anything.
Unexpected overlap or divergence from newer V1 work pauses affected integration
under F1-AR-08. The Expert chooses only among in-scope conflicts; changed scope,
requirements or acceptance go to the user under F1-AR-07. Open a revision-bound
integration case with the one shared initial-plus-two-repair integration budget;
do not reset it or use it to repair exhausted task failures. Run relevant combined
checks and a fresh Expert integration review under F1-AR-12. The user working tree
and task target wait for explicit approval to apply under F1-AR-09; a Writer then
applies the approved result. Recheck target divergence before application and pause
if it changed. Only the Dispatcher reconciles diverged pilot Beads state through
F4's typed, verify-first tools; a Writer must not merge tracker databases. Record
applied/rejected outputs, source/base/target revisions, verdicts, approval and spend.
For pilot work on exclusively owned production projects,
reconcile the actual effects instead of applying them again. The handoff must not
silently overwrite newer V1 work, duplicate external effects or lose pilot artifacts.

Distinguish two rollback procedures. Operational pilot rollback follows F13-VH-08:
the user's explicit action flips to harness-only operation, revokes live grants,
and preserves ledgers and artifacts. Do not replace that procedure with restoration
of older state.

Keep V1/TGO production intact during the isolated pilot and prohibit concurrent hosts
writing the same project. Enumerate/revoke pilot-scoped Dispatch grants, native saved
permissions and session rules while retaining current revocations/counters. Removing
the isolated directory alone is not a complete revocation or side-effect rollback.

Host/data rollback is a separate, explicitly authorized migration recovery. First
stop affected writers and preserve post-cutover stores, work, grant revocations,
budget counters, consumed approvals, cancellation bars and side-effect records.
Restore the coordinated pre-cutover recovery unit only after that capture. Before
resuming live actions, reconcile restored state against the preserved current
authority/effect ledger: an older backup must not revive grants, reset budgets,
replay consumed approvals, or reopen cancelled work. If reconciliation is uncertain,
keep live actions parked. Do not promise V2 messages are readable by V1. State
potential loss of later session continuity before cutover approval. Re-entry
requires the reproduced failing case to pass and F13 evidence to be refreshed.

## 10. Remaining user decisions

1. **Primary-agent policy (SETTLED — user approval 2026-10-13):** Dispatcher default; native Plan as a separate read-only mode; native Build gated (outside normal selection unless explicitly enabled in a separately bounded mode). Fixed integrity holds across agent switching; host enforcement still needs G2/G3 evidence.
2. **Writer-shell posture (SETTLED — user approval 2026-10-13; see DECISIONS.md Phase-2 decision slate):** APPROVED containment in three layers: the shell.create.before env-scrub hook validated by RUN5A4 + per-session passwords + Seatbelt profiles for seat shells, viable in the macOS-only scope. Fixed self-authorization and forged-approval protections
    cannot be waived by a requirement exception or user instruction.
3. **Context owner (SETTLED — user approval 2026-10-13, "1 & 4: Agreed."; see DECISIONS.md Phase-2 decision slate):** posture B (Magic-managed, the TGO-proven pattern) with a Phase-2 verification item (confirm V2-Magic auto-compaction fires at threshold), posture A (native-owned) as fallback (RUN12A 2026-10-13/14: B NOT VERIFIED at threshold, EVIDENCE.md E47 — posture-A fallback TRIGGERED per the slate condition); preserve Q5 controls
   unless the user approves an alternative.
4. **Retrieval stack (SETTLED — user approval 2026-10-13, "2: Agreed."; see DECISIONS.md Phase-2 decision slate):** Exa remote MCP (mcp.servers.exa, type:remote) as zero-paid primary, donsetch kept for crawl/PDF and compared in the Phase-2 pilot; G8 native-tools finding stands for native provider tools only; paid
   fallback remains off without explicit authorization.
5. **Magic secondary memory (SETTLED — user approval 2026-10-13, "1 & 4: Agreed."; see DECISIONS.md Phase-2 decision slate):** Magic as knowledge/archive only, all memory writes through F11 staged admission (reconciliation: Magic-managed compaction + F11-owned admission). Automatic promotion
   requires separate approval.
6. **Grant persistence (SETTLED — user approval 2026-10-13; see DECISIONS.md Phase-2 decision slate):** Dispatch owns its approval registry; native saved approvals are never relied upon (G3 evidence: always-grants persist nowhere queryable, RUN6C). Preserve C5: no Allow-forever grant.
7. **Protected-path amendment (SETTLED — user approval 2026-10-13; see DECISIONS.md Phase-2 decision slate):** the F2-PE-03 default list gains .opencode/plugins/ and the AGENTS.md chain, with the F2-PE-06 explicit-user-change carve-out preserved (G3 evidence: drop-in auto-load and AGENTS.md injection are open surfaces, RUN6D).
8. **Real-credential lanes (APPROVED — deferred to the Phase-2 pilot; see DECISIONS.md Phase-2 decision slate):** the G6/G8/G9 catalog/vision/quota legs need a real key; the pilot on real work is the natural place.

F5-DS-06 already requires recovery/non-progress outcomes; determine host mechanisms
without re-asking the requirement. F18's panel/sidebar is the approved feasibility-gated
target, not a new feature. F2 already specifies human-in-loop asks. User-held mechanism
deferrals remain recorded until the user agrees to resume them; this correction and
native availability do not silently change those decisions.

Discover work-machine CPU and provider capabilities through retrieval, not user
guesswork. No unchanged approved requirement needs another vote. Existing deferral
decisions remain in force; missing required behavior is implementation debt, not a
new deferral. Track current unknowns and new decisions in Beads after review.

## 11. Independent Opus review disposition

Review verified as github-copilot/claude-opus-5.5 on 2026-10-12; verdict NEEDS FIXES.
B1: added G2a/control-plane boundary and shell decision. B2: added protected-surface
inventory, policy/load-failure candidates and bypass tests. B3: added native saved
grant handling/revocation and store decision. B4: expanded cross-project TGO capture
and drain/reconcile requirements. N1–N8: restored retrieval options and prior evidence,
corrected sidebar/watchdog framing, bounded Magic secondary memory, recorded Q3
supersession, moved pilot before production conversion, added headless checks and
corrected AFT/search evidence. These are planning corrections, not runtime closure.

Closure review NF6–NF9 corrections: copied-workspace integration now names the F1
base-revision/overlap pause, in-scope Expert authority, user apply approval, fresh
review, shared integration budget and Dispatcher-only Beads reconciliation. Handoff
also preserves verdicts, integration spend and valid bound spec approvals separately
from revalidated permission grants. Phase 4 rehearses G14 with synthetic pilot state;
Phase 6 validates the actual pilot handoff. G2a must mirror and be rerun against the
exact pilot build with dummy secrets. These corrections establish planning obligations,
not completed runtime gates.

The same Opus reviewer rechecked the corrections: B1–B4 and N1–N8 CLOSED at planning
level, with NF1–NF5 still requiring fixes. This revision adds the terminal pilot
handoff and G14 identity/budget/history/output checks (NF1), removes fixed-integrity
waiver wording (NF2), isolates destructive control-plane probes in dummy fixtures
(NF3), labels protected-default expansion as an amendment with service-owner paths
and restores exact C5/floor wording (NF4), and tests inherited child session rules
(NF5). E24 now distinguishes exact peer and ordinary dependencies. These fixes await
verification; no gate has been executed or runtime guarantee established.
