# F1–F9 requirement ledger for the OpenCode V2 migration

Documentation-only reconciliation, 2026-10-12. Primary-issued research ticket: `dispatch-4mw.1`; no tracker operations performed by the ledger author. Scope: the nine feature specs below and relevant recorded amendments. This is a requirements/evidence map, not implementation status or runtime certification.

## Authority, extraction, and counts

`docs/v2-migration/PLAN.md:3–23` is the approved migration plan. Feature clauses remain the requirements baseline; later records supply specific amendments or evidence, not blanket supersession. The approved host/platform pivot is OpenCode V2, macOS CLI (`PLAN.md:25–46`). Precise host/platform amendments still require recording before implementation. Preserve historical IDs and scenarios when replacing Pi mechanisms (`PLAN.md:65–67`); do not delete Windows/Pi rows simply because their mechanisms are superseded.

Counts below were calculated from **definition bullets**, matching `- F<n>-<prefix>-<number>[suffix] —`, not inferred from status headers, numeric ranges, digests, or prior 212-requirement totals. Repeated references are not definitions. Scenario counts come from distinct scenario-definition bullets in each feature's verification section, including the constraint-only `P9-19`.

| Feature | Source under `docs/features/` | Distinct definition IDs | Distinct feature scenarios | IDs without a directly tagged feature scenario |
|---|---|---:|---:|---|
| F1 | agent-roles.md | 14 | 24 | none |
| F2 | permissions.md | 13 | 22 | F2-PE-08 |
| F3 | sdd-workflow.md | 14 | 19 | F3-SD-03a, F3-SD-04a |
| F4 | beads-integration.md | 12 | 19 | F4-BI-07, F4-BI-12 |
| F5 | delegated-sessions.md | 12 | 20 | none |
| F6 | platform-distribution.md | 12 | 18 | F6-PD-12 |
| F7 | models-presets.md | 12 | 18 | none |
| F8 | prose-skills.md | 13 | 19 | none |
| F9 | bootstrap-init.md | 14 | 26 | F9-BS-13 |
| **Total** | **9 specs** | **116** | **185** | **7 IDs** |

F3's historical `01…12` headline misses two suffix definitions. F8's definition and scenario sections include `F8-PS-13` even though older trace/digest sections stop at 12. `P9-23` tags `F9-BS-08/09`; this ledger expands that explicit shorthand to both IDs. `P9-19` targets kill switches, not a stable requirement ID. Supplementary normative text without its own ID is preserved with the source clauses, not assigned invented IDs.

### Reading the rows

- **Source:** repository-relative file and definition line range. The full-clause appendix preserves the original Interfaces, Constraints, and Downstream unresolved contracts sections, including continuations, tables, control classifications, supplementary obligations, and non-ID boundary clauses. Concise obligations below do not replace them.
- **Owner:** a proposed V2 architecture responsibility grounded in `PLAN.md:98–194`, not an asserted API, class, existing implementation, or certified security boundary. Services persist their own authorized state; Writer artifact editing and Dispatcher-only Beads mutations stay distinct.
- **Gates:** planned evidence destinations from the approved plan. Mapping a row to a gate does not prove an executable case exists or that the gate covers every clause. All gate outcomes remain **unexecuted** here. G1 isolates every subsequent runtime experiment; G14 governs state/history/output handoff wherever relevant.
- **Scenarios:** feature-local explicit mappings; supplementary S-suite mappings are labeled **recorded draft**, from `PIN-RECORD.md:407–428`. Where a preventive obligation lacks a directly tagged full adversarial scenario, that gap stays explicit even if an S-suite topic exists.
- **Disposition:** **keep** = preserve intent; **amend** = record host/platform or later amendment precisely while preserving intent; **pending-choice** = an unresolved user/mechanism/provenance decision affects the row. None means PASS, waiver, implementation approval, or permission to run experiments.

## Approved verification gates

These are planned gates, not executed results (`docs/v2-migration/PLAN.md:267–308`). The plan requires exact versions, source revision, resolved paths, prerequisites, and outputs. No new threshold is introduced by this ledger.

| Gate | Evidence destination and required boundary |
|---|---|
| G1 | Isolation: separate binary/service/XDG roots, copied Magic store, ancestor configuration and resolved-path inspection; stop on production-path aliasing. |
| G2 | Load/API: server and CLI entries, cleanup, failure/ordering, actual hook fields; required gates active before worker actions or feature parks. |
| G2a | Control-plane separation: dummy-secret synthetic fixture, exact pilot build; seat shell/PTY/MCP/fetch/Code Mode attacks on discovery/pairing, replies, prompts, policy/config/session/credential/RPC/state paths cannot mint authority. Fixture guards alone are not containment proof. |
| G3 | Identity/authority: parent/agent/task/envelope/approval forgery, stale/revoked scope, competing hooks, plugin disable, configuration/AGENTS injection, saved/session-rule revocation and child inheritance; block before effects, preserve usable user grants and no Allow-forever. |
| G4 | Delegation: real continuation and metadata equality, foreground/background settle, restart, cancel race; true continuation or explicit checkpoint handoff, no cancelled respawn or unknown-stop success. |
| G5 | Concurrency: multiple clients/restarts and same-task races, 3/3/2 plus global 8, isolated worktrees/integration and shared services; atomic admission, authoritative integration, persistent budgets. |
| G6 | Models: both account catalogs, variants, backup loss, manual/model-switch drift, vision; actual host metadata, approved assignments or visible park. |
| G7 | Tools: edits/patch/shell, AFT replacements and mixed operations, MCP/nested execute, worktree/session utilities; verified operation/argument/target coverage or remove unsafe exposure. |
| G8 | Retrieval: three stack choices, markdown.new/Context7, no-key quotas, paid refusal, binary/JS/crawl parity, Writer grants/citations; disclose gaps, park acceptance-critical missing evidence. |
| G9 | Context: both owners through compaction/restart/model switch, manual controls/history anchors, hidden children/Magic writes/task scope, shared service and standalone headless; single owner, preserved core/searchable history/clean reviews, no admission bypass or noninteractive sidecars. |
| G10 | Knowledge: real source-linked persisted vault files, stage/promote/supersede/compile/search/export/recover and comparative recall; no implicit promotion/deletion. |
| G11 | Workflow/review: zero-touch versus consequential work, drift contest, real Expert/three lenses, dissent/packet growth; proportional authenticated gates, no degraded council/self-approval. |
| G12 | UI/style/skills: visibility/stale/error/large-store states, real licensed loading, exposure budgets, style overrides; missing is not empty, measurements and advisory findings visible. |
| G13 | Install/update: fresh macOS, preserve user edits, dependency failures, bad SHA, stage/revert/service restart; install or park, no active swap/rollback loop. |
| G14 | Conversion/pilot handoff: copied conversion/history recall, fresh Dispatcher, rollback rehearsal and terminal tasks; preserve identities, budgets, bars, consumed approvals, revocations, verdicts/history/output bases; integrate under F1 authority, honor conversion marker, park uncertain handoff. |

G2a must use the separate synthetic fixture with dummy credentials and blocked outbound tunnel egress, mirror and be rerun against the exact pilot artifacts, refuse pairing before exposure, and record/remove fixture-local persistent changes (`PLAN.md:290–301`). G1's copied history fixture is not its attack target. Gate evidence must not be inherited from the Pi-era PS-GATE records. Phase 0 requires user-approved reconciliation and no uncovered requirement; pre-pilot requires requirement-complete executable coverage, approved macOS S-suite, verbatim string sign-off and explicit pilot approval (`PLAN.md:310–338`).

## Per-ID migration tables

Paths in the Source column are relative to the repository root. Amendment labels A1–A12 refer to the provenance notes below. All owners and mappings are planning assignments.

### F1 — Agent roles and collaboration

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F1-AR-01 | docs/features/agent-roles.md:66–69 | Dispatcher is entry and plan author; Writer preserves intent or stops/discloses/reapproves. | Primary routing and workflow records; scoped Writer persistence | G2, G3, G11, G14 | A-ENTRY-01, A-PLAN-02; draft S10 | pending-choice: alternate primary-agent policy (A11) |
| F1-AR-02 | docs/features/agent-roles.md:70–74 | Dispatcher-only typed Beads mutation; Writer-only artifact edits; scoped specialist reads; services distinct. | Seat registry, permission floor, typed Beads adapter and service persistence | G2a, G3, G7, G14 | A-AUTH-03; draft S3 | keep; V2 control-plane proof required (A8/A11) |
| F1-AR-03 | docs/features/agent-roles.md:75–80 | Routed proactive consult/escalation; no nested delegation, approval or budget reset; fresh review packet. | Delegation router and independent review service | G3, G4, G9, G11 | A-CONSULT-04; draft S5 | keep (A1) |
| F1-AR-04 | docs/features/agent-roles.md:81–85 | Review plans and implementations; no overrule/shopping; fresh counterevidence review, bounded arbitration, waiver not pass. | Revision-bound review/verdict registry and workflow gate | G3, G11, G14 | A-REVIEW-05, A-COUNTER-06; draft S5, S6 | amend: designated review composition (A2/A9) |
| F1-AR-05 | docs/features/agent-roles.md:86–88 | Missing specialist and backup park affected work; no substitution/self-review. | Model resolver and scheduler park lifecycle | G4, G6, G11 | A-UNAVAIL-07; draft S1, S4 | keep |
| F1-AR-06 | docs/features/agent-roles.md:146–148 | Support and exercise multiple Writers/Seekers when task shape warrants; no utilization floor. | Durable scheduler and isolated worker execution | G4, G5 | A-PARALLEL-08 | keep |
| F1-AR-07 | docs/features/agent-roles.md:149–150 | Expert chooses in-scope conflict, Writer applies, fresh review; requirement changes need human approval. | Integration coordinator and authenticated change gate | G3, G5, G11, G14 | A-CONFLICT-09, A-SEMANTIC-11; draft S5, S10 | keep; pilot integration composition A12 |
| F1-AR-08 | docs/features/agent-roles.md:151–153 | Disjoint preferred; pre-dispatch overlap recommendation; sequence incompatibility, pause unexpected affected integration. | Scope/dependency admission and integration coordinator | G5, G11, G14 | A-OVERLAP-10, A-SEMANTIC-11; draft S10 | keep; recorded base/divergence handoff A12 |
| F1-AR-09 | docs/features/agent-roles.md:154–158 | Isolated task Git allowed; user tree/target require apply approval; no auto push/force/discard/unmerged deletion. | Worktree/Git adapter and apply-approval gate | G2a, G3, G5, G7, G14 | A-GIT-12 | keep; A12, not authority for this docs session |
| F1-AR-10 | docs/features/agent-roles.md:159–163 | Project 3W/3S/2E, machine 8 configurable; ceilings not floors; coordinate externals. | Durable shared admission and external-resource coordinator | G4, G5, G14 | A-CEIL-W-13, A-CEIL-S-14, A-CEIL-E-15, A-CEIL-G-16 | keep |
| F1-AR-11 | docs/features/agent-roles.md:164–166 | One review-authority verdict per case/revision; second opinions separate; reconcile/escalate contradictions. | Review registry and council/Expert arbitration boundary | G3, G11, G14 | A-REVIEW-05, A-VERDICT-17; draft S5, S6 | amend: F16-Q2 already additive (A2), preserve identity |
| F1-AR-12 | docs/features/agent-roles.md:167–169 | Combined checks/fresh review; task and one shared integration initial-plus-two budgets never reset or rescue exhausted tasks. | Shared budget ledger and integration review gate | G5, G11, G14 | A-BUDGET-18, A-COMBINED-19; draft S6 | keep; A1/A12 |
| F1-AR-13 | docs/features/agent-roles.md:173–184 | Every dispatch has full provenance/excerpt/artifact/omissions/validated-authority/return envelope; revision-bound required reads. | Host-bound envelope/identity registry and review packet service | G2a, G3, G4, G9, G11 | A-HAND-20, A-HAND-21; draft S5 | keep; quoted sources never authority |
| F1-AR-14 | docs/features/agent-roles.md:185–190 | Context through Dispatcher in scope/budget; record packet expansion/invalidate stale verdict; essential gaps block, no authority growth. | Evidence router and revision-bound review registry | G3, G4, G9, G11 | A-HAND-22, A-HAND-23, A-HAND-24; draft S3 | keep |

### F2 — Permissions and enforcement

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F2-PE-01 | docs/features/permissions.md:51–54 | Fixed integrity for all sources/seats; explicit user-configurable action/path/duration within role boundaries. | Host policy floor, control-plane separation and user-authority registry | G2, G2a, G3, G7 | P-SELF-06, P-QUOTE-07; draft S3 | pending-choice: shell containment/alternate mode (A8/A11); fixed integrity unchanged |
| F2-PE-02 | docs/features/permissions.md:55–58 | Missing/ambiguous deny-log-park affected branch; malformed fail closed with validated repair. | Policy loader, pre-action guard and park service | G2, G2a, G3, G7, G11 | P-MAL-01, P-MISS-02; draft S3 | keep |
| F2-PE-03 | docs/features/permissions.md:59–63 | Default protected Git/credential/install paths; scoped user exceptions; approved isolated Git is distinct from raw metadata edits. | All-tool target resolver, host floor and protected-surface policy | G2a, G3, G5, G7, G13 | P-PROT-03, P-OVER-04, P-GIT-08; draft S3 | pending-choice: expanded defaults require approval (A11) |
| F2-PE-04 | docs/features/permissions.md:64–67 | Immediate block; third same-denial alerts/parks, not retry permission; redacted log and no widening/nagging. | Pre-action guard, redacted audit and task denial counters | G2a, G3, G7, G11 | P-DENY-09, P-PATT-10, P-RED-17; draft S3 | pending-choice: normalized counting/reset contract; threshold already 3 |
| F2-PE-05 | docs/features/permissions.md:68–71 | Session default; explicit logged per-tool Writer persistence; scope/duration/revocation, no Allow-forever or invented TTL. | Grant registry plus native saved/session-rule revocation adapter | G2a, G3, G4, G14 | P-PERS-11; draft S3, S9b | pending-choice: store/lifetime and native persistence (A11) |
| F2-PE-06 | docs/features/permissions.md:72–76 | Host-validated user change interpreted by Dispatcher/applied by Writer; record provenance/scope/duration, no redundant clear-request confirmation. | Authenticated approval/change registry and scoped config updater | G2a, G3, G7, G11, G14 | P-CFG-05, P-SELF-06, P-QUOTE-07; draft S3, S5 | keep; historical primary-shell grant is not V2 proof (A8) |
| F2-PE-07 | docs/features/permissions.md:80–85 | One layer/four policies/global floor; seat/service boundaries and project/global ceilings enforced. | Host floor, seat/task registry, typed Beads adapter and scheduler | G2, G2a, G3, G5, G7 | P-READ-18; draft S3 | keep |
| F2-PE-08 | docs/features/permissions.md:86–90 | Writer asks only in approved scope; unattended denies; host validates envelopes; config exception remains validated. | Human-response router, envelope admission and config updater | G2a, G3, G4, G7, G11 | **Unresolved direct feature scenario**; recorded draft S3 is supplementary, not full headless/disconnected-ask coverage | keep; ask-route proof pending (A11) |
| F2-PE-09 | docs/features/permissions.md:91–93 | Stale/revoked grants never authorize next action; no rollback claim or repair-counter changes. | Permission-epoch/grant registry and persistent budget ledger | G2a, G3, G4, G14 | P-STALE-12; draft S3, S9b | keep |
| F2-PE-10 | docs/features/permissions.md:94–98 | Honest platform containment claims; fixed integrity everywhere; always-trust is not permission. | Platform posture declaration and host policy floor | G2a, G3, G7, G13 | P-WIN-16 historical; draft S3; **V2 macOS scenario translation unresolved** | amend: Windows/WSL2 target superseded, integrity retained (A11) |
| F2-PE-11 | docs/features/permissions.md:99–101 | Classify controls honestly; hiding optimizes context, detection is not prevention. | Evidence/classification records and tool-exposure adapter | G2, G3, G7, G12 | P-HIDE-13; draft S3; executable adjudication PIN-RECORD:427 | keep |
| F2-PE-12 | docs/features/permissions.md:105–121 | Validate identity/paths/ceilings/grants/integrity-policy in specified order; redacted outcomes; no universal interception claim. | Pre-action guard and all-tool target/operation adapter | G2, G2a, G3, G7 | P-PROXY-14, P-SHELL-15; draft S3 | pending-choice: count key and guard-order reconciliation (A8) |
| F2-PE-13 | docs/features/permissions.md:125–125 | Verify implementation/capability/operation/args/targets; mixed/lifecycle/preview writes split; unknown mapping parks, no name trust. | Tool mapping registry and adapter/probe evidence service | G2, G2a, G3, G7 | P-REPL-19, P-MIX-20, P-PREV-21, P-REG-22; draft S3 | amend: V2 tool inventory and interception proof (A8/A11) |

### F3 — SDD workflow and drift control

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F3-SD-01 | docs/features/sdd-workflow.md:61–67 | Combined revision-bound requirements/plan approval after covering review, with explicit-request ordering exception. | Workflow/review registry and authenticated approval gate | G2a, G3, G11, G14 | SDD-01, SDD-02; draft S6, S10 | amend: tier and lineage composition (A9/A10) |
| F3-SD-02 | docs/features/sdd-workflow.md:68–72 | Surface consequential choices/options/assumptions first; arbitrary unchanged detail needs no renewed approval. | Dispatcher decision packet and workflow gate | G3, G11 | SDD-02, SDD-03; draft S6, S10 | keep |
| F3-SD-03 | docs/features/sdd-workflow.md:73–76 | Nonmaterial deviations get timely notice/Beads-linked record justified against all four dimensions; may continue. | Drift assessment and disclosure records | G11 | SDD-04; draft S10 | keep |
| F3-SD-03a | docs/features/sdd-workflow.md:77–80 | Any seat/user contests class; treat material/uncertain until consult adjudication, user if disputed; no Dispatcher self-finality. | Drift contest router, Expert consult and user arbitration | G3, G11 | **Unresolved direct feature scenario**; recorded draft S5/S10 maps this suffix but full adversarial case still needed | keep; suffix addition A1 |
| F3-SD-04 | docs/features/sdd-workflow.md:81–85 | Material/uncertain pauses affected work with branch/point/free-work record; timely per-case classification. | Continuation/park gate and drift record service | G3, G4, G11 | SDD-05, SDD-06, SDD-07; draft S1, S4, S10 | keep |
| F3-SD-04a | docs/features/sdd-workflow.md:86–91 | Dispatcher clears evidenced mechanical parks; policy/conflict/ownership need user; visible clock/configured ask, no auto-cancel. | Persistent park lifecycle and human-response router | G3, G4, G11, G12 | **Unresolved direct feature scenario**; draft S1/S7 and cross-feature P7-18/P8-17 do not cover every park class | keep; suffix addition A1; staleness limit not newly selected |
| F3-SD-05 | docs/features/sdd-workflow.md:95–109 | Tiny-only compact revision-bound intent/boundaries/acceptance/eligibility/Beads link; fuller standard/heavy; promote with review. | Tier classifier, spec records and typed Beads linkage validator | G3, G11 | SDD-08, SDD-09; executable adjudication PIN-RECORD:428; **zero-touch and tiny-review translation unresolved** | pending-choice: reconcile tiny review composition and zero-touch eligibility (A9/A11) |
| F3-SD-06 | docs/features/sdd-workflow.md:110–116 | Preserve exact conflicting originals/provenance; named supersession or human choice, never silent precedence. | Source/provenance records and conflict park/router | G3, G11 | SDD-10, SDD-11; draft S5 | keep |
| F3-SD-07 | docs/features/sdd-workflow.md:120–127 | Spec/test/plan revision impact check before continuation; material reapprove, editorial linked applicability, edit not approval. | Revision registry and preventive continuation gate | G3, G4, G11, G14 | SDD-12, SDD-13; draft S10 | keep; applicability A1 |
| F3-SD-08 | docs/features/sdd-workflow.md:128–135 | Clear host-validated user request may authorize before updated review; execution waits for review/authority, quotes never approve. | Authenticated approval registry and required-review gate | G2a, G3, G11, G14 | SDD-14; draft S10 | keep |
| F3-SD-09 | docs/features/sdd-workflow.md:136–144 | Revision-bound inspected/executed evidence; substitute test is not original coverage; machine/model/user standing separate. | Evidence/verdict registry and completion reporter | G11, G14 | SDD-15; draft S6, S10 | keep; historical test claims not V2 coverage |
| F3-SD-10 | docs/features/sdd-workflow.md:145–148 | Scoped residual risk is accepted-with-exceptions, not pass; task waiver not feature waiver; partial not complete. | Acceptance/waiver registry and completion gate | G3, G11, G14 | SDD-16, SDD-17; draft S5, S6 | keep |
| F3-SD-11 | docs/features/sdd-workflow.md:149–152 | Waiver cannot bypass fixed integrity; configurable permissions require separate validated change flow. | Host floor and approval/change registry | G2a, G3, G11 | SDD-18; draft S5 | keep |
| F3-SD-12 | docs/features/sdd-workflow.md:156–173 | Preserve roles/sole tracker/repo SSOT/nonreset budgets/packet invalidation; pause stops new actions, never rollback. | Workflow, evidence and persistent budget services; typed Beads adapter | G3, G4, G5, G11, G14 | SDD-19; **full cross-feature hold mapping unresolved** | keep |

### F4 — Beads integration

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F4-BI-01 | docs/features/beads-integration.md:61–65 | Preapproval planning/research/proposed issues allowed; creation/text never authorize implementation. | Typed Dispatcher Beads adapter and workflow admission | G2a, G3, G11 | BI-01 | keep |
| F4-BI-02 | docs/features/beads-integration.md:69–77 | Compatible identity-checked auto-adoption preserves store; one adoption-record exception; damage/repair separately authorized. | Tracker compatibility/project-identity adapter | G3, G11, G13, G14 | BI-02, BI-03; draft S7 | keep |
| F4-BI-03 | docs/features/beads-integration.md:81–94 | Reconcile human changes before continuation; preserve/report/park withdrawal; close is not evidence; valid reopen disclosed. | Live tracker reconciliation and workflow continuation | G3, G4, G11, G14 | BI-04, BI-05, BI-19; draft S1 | keep |
| F4-BI-04 | docs/features/beads-integration.md:98–104 | Run owner distinct from assignee; no idle/username takeover; verified recovery or park-and-ask transfer. | Durable run ownership and project identity registry | G3, G4, G5, G11 | BI-06, BI-07; draft S1 | keep |
| F4-BI-05 | docs/features/beads-integration.md:108–121 | Outage blocks new work/mutation/completion; only declared authorized bounded reversible unit may finish then park; reconcile restore. | Tracker availability/reconciliation and pending-operation journal | G3, G4, G11, G14 | BI-08, BI-09, BI-10, BI-18; draft S1, S9b | keep |
| F4-BI-06 | docs/features/beads-integration.md:125–133 | Uncertain mutation reconciles live before retry; success no replay/nonexecution may retry/ambiguity parks; identity not title/time. | Typed mutation adapter and durable uncertain-operation journal | G3, G4, G5, G11, G14 | BI-11, BI-12; draft S1 | keep; parse full JSON before truncation per PLAN:78 |
| F4-BI-07 | docs/features/beads-integration.md:137–144 | Beads sole tracker; repo spec SSOT; Dispatcher typed mutation/scoped reads; journal distinct from artifact writes. | Typed Beads adapter, spec reference and service journal | G2a, G3, G7, G11, G14 | **Unresolved direct feature scenario**; draft S10 supplementary | keep |
| F4-BI-08 | docs/features/beads-integration.md:145–152 | Revision-linked execution/review/approval distinct; applicable checks for verified completion; task waiver and manual close limited. | Evidence/completion gate and tracker projection | G3, G11, G14 | BI-15, BI-16; draft S6, S9c | keep |
| F4-BI-09 | docs/features/beads-integration.md:153–162 | Reachable live state validates all affected transitions; stale board never authorizes; narrowed outage exception, no race/TTL invention. | Live-read adapter and pretransition tracker gate | G3, G4, G5, G11, G14 | BI-14; draft S1, S2, S9b | keep; chosen lock pin distinct from polling TTL (A6) |
| F4-BI-10 | docs/features/beads-integration.md:163–165 | Install missing Beads with plugin; existing install/store never silently upgraded/migrated. | macOS dependency installer and adoption adapter | G13, G14 | BI-17; draft S7; **Windows case translation unresolved** | amend: macOS pivot; explicit below-floor composition retained (A7/A11) |
| F4-BI-11 | docs/features/beads-integration.md:166–172 | Validate edges/ready work; cycle/ownership parks affected scheduling; mechanical-or-human resolution, no automatic user-edge rewrite. | Dependency validator and scheduler park lifecycle | G3, G5, G11 | BI-13 | keep |
| F4-BI-12 | docs/features/beads-integration.md:173–182 | Outage/retry/ownership/revision reset no ceilings/budgets; cross-worktree identity; tracker/journal/evidence separate. | Shared ownership/admission/budget ledger and tracker adapter | G3, G4, G5, G11, G14 | **Unresolved direct feature scenario**; F1 budget/ceiling scenarios are candidate compositions, not explicit F4 mapping | keep |

### F5 — Delegated sessions and recovery

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F5-DS-01 | docs/features/delegated-sessions.md:58–66 | Partial Writer/Seeker resume only with progress/live record/budget/equal identity/no permission narrowing; definitions not lazy-load exemptions. | Native session adapter and identity/permission registry | G3, G4, G6, G9, G14 | DS-01; draft S1, S2, S9a, S9b | amend: real handles/metadata, measure resume hits (A1/A10/A11) |
| F5-DS-02 | docs/features/delegated-sessions.md:67–71 | Equality includes model/variant/preset/config/tools/skills/host; drift or backup requires fresh validated dispatch. | Model/skill fingerprint and native session admission | G3, G4, G6, G9 | DS-02; draft S9a | amend: V2 identity contract, no synthetic equality (A10/A11) |
| F5-DS-03 | docs/features/delegated-sessions.md:72–76 | Completed/cancelled never reuse; Expert reviews fresh from artifacts, not raw consultation; no invented consult-reuse policy. | Session terminal bars and independent review adapter | G3, G4, G9, G11, G14 | DS-04, DS-05, DS-06; draft S9c | keep |
| F5-DS-04 | docs/features/delegated-sessions.md:80–88 | Named cancellation stops/requests/preserves/reports/parks; independent work continues; no rollback; user restart fresh with valid approval retained. | Cancellation service, persistent task bars and approval-lineage registry | G2a, G3, G4, G14 | DS-07, DS-09; draft S1, S9c | amend: recorded lineage consumption plus V2 authenticated restart (A10) |
| F5-DS-05 | docs/features/delegated-sessions.md:89–97 | No handover until stopped/safely isolated; ack not proof; bounded stop uncertainty escalates with ownership withheld. | Native interrupt/status reconciliation and ownership service | G3, G4, G5, G14 | DS-08, DS-19; draft S1 | pending-choice: safe isolation/stop mechanism (A11) |
| F5-DS-06 | docs/features/delegated-sessions.md:101–107 | At most two automatic recoveries/task; earlier nonprogress/effect/ownership escalation; live reconcile/no replay/nonreset distinct budgets. | Durable recovery budget and side-effect reconciliation service | G3, G4, G5, G14 | DS-09, DS-10, DS-17; draft S1, S4 | keep; detector mechanisms open, requirement settled (A1/A10/A11) |
| F5-DS-07 | docs/features/delegated-sessions.md:108–116 | Fresh rollover with validated envelope/checkpoint/exact instructions/remaining budgets; old stops first; no reset/nonprogress concealment. | Checkpoint/lineage registry and session handover service | G3, G4, G5, G9, G14 | DS-11; draft S1, S8 | pending-choice: historical unlinked rollover conflict requires reconciliation (A10) |
| F5-DS-08 | docs/features/delegated-sessions.md:120–133 | Bar invalid reuse; validate current authority before authorized fresh launch; no approval redundancy/quote grants; editorial applicability preserved. | Task/envelope/approval registry and launch gate | G2a, G3, G4, G6, G11, G14 | DS-03, DS-14, DS-18; draft S1, S9a, S9b, S9c | keep; A10 consumption provenance needs V2 proof |
| F5-DS-09 | docs/features/delegated-sessions.md:137–144 | Preserve unmerged/unresolved/needed evidence until verified handback/disposition; only disposable cleanup, disclose-and-ask protected over cap. | Artifact/effect journal preservation and retention service | G3, G4, G9, G14 | DS-15, DS-16, DS-20; draft S1 | pending-choice: retention values and sweep safety (A10) |
| F5-DS-10 | docs/features/delegated-sessions.md:148–161 | Tracker outage grants no new delegation/recovery; same-run waits for live reconcile; Dispatcher-only lifecycle, journal memory-only. | Tracker gate, launch coordinator and service journal | G3, G4, G5, G11 | DS-12, DS-13; draft S1, S9b | keep |
| F5-DS-11 | docs/features/delegated-sessions.md:165–183 | Session events reset no budgets/ceilings/cost ceiling; one owner, isolated Git/user apply gate, fresh conflict review, no rollback. | Shared admission/budget/ownership and integration services | G3, G4, G5, G11, G14 | DS-19; draft S6; **full invariance/cost mapping unresolved** | keep; A1/A10/A12 |
| F5-DS-12 | docs/features/delegated-sessions.md:184–190 | Fresh/resume envelope/evidence; packet expansion invalidates; checkpoint not effect proof; outage waits for tracker reconciliation. | Envelope/evidence registry and reconciliation-before-launch gate | G3, G4, G9, G11, G14 | DS-14, DS-20; draft S1, S9a, S9b | keep |

### F6 — Platform and distribution

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F6-PD-01 | docs/features/platform-distribution.md:63–67 | Git-tag primary/only-required; npm later permitted, never prerequisite/blocker. | V2 package distribution and macOS installer | G2, G13 | P6-01 | amend: V2 package entries/install activation, preserve path intent (A11) |
| F6-PD-02 | docs/features/platform-distribution.md:68–70 | Immutable pin; live-source drift warns, never blocks or auto-corrects. | Install record and drift notifier | G13 | P6-02; draft S10 | keep |
| F6-PD-03 | docs/features/platform-distribution.md:74–83 | Full SHA sole authority; mismatch refuses install/bump, drift warns; moved refs disclose; npm integrity/Beads checksum/no v1 signatures. | Artifact integrity verifier and persistent install record | G13 | P6-03, P6-04, P6-17; draft S10 | keep; out-of-band/signing hardening decision remains open (A3) |
| F6-PD-04 | docs/features/platform-distribution.md:87–99 | Authorized plugin-only staged self-update, verify recorded SHA, next restart only; no existing Beads auto-upgrade. | Package staging/activation and service restart coordinator | G2, G4, G13 | P6-05, P6-09; draft S10 | amend: V2 cache/service lifecycle; no implicit host-update grant (A3/A11) |
| F6-PD-05 | docs/features/platform-distribution.md:100–110 | Refuse downgrade except explicit kept-prior revert; log/disclose, keep current on failure, kill switch, gate deeper deletion. | Persistent update/install record and bounded revert health gate | G2, G13, G14 | P6-06, P6-07, P6-08, P6-16, P6-18; draft S10 | amend: BQ8 one auto-revert carve-out must be explicit (A3) |
| F6-PD-06 | docs/features/platform-distribution.md:114–125 | Explicit product extraction with own Beads, records and Dispatcher-repaired links/exports; history not live authority. | Distribution/extraction manifest and Dispatcher reference reconciliation | G13, G14 | P6-10, P6-11; draft S7 | amend: current product path/history retention, no repeat extraction authority (A11/A12) |
| F6-PD-07 | docs/features/platform-distribution.md:129–135 | Verify licenses before adapting named sources; unverified idea-only, no blanket exceptions. | License provenance/admission and artifact packaging | G12, G13 | P6-12 | amend: later recorded license verdicts, revalidate exact packaged sources (A4) |
| F6-PD-08 | docs/features/platform-distribution.md:139–147 | Exact donsetch pin, separate process only, dedicated task and user-signed AGPL review before ship. | Retrieval subprocess boundary and release license admission | G7, G8, G13 | P6-13 | pending-choice: retrieval package comparison; existing signature not new blanket clearance (A4/A11) |
| F6-PD-09 | docs/features/platform-distribution.md:151–160 | Manifest prerequisites; refuse failed/unknown classification, controlled override/degraded banner, fixed integrity retained. | macOS prerequisite/CPU matrix and posture declaration | G13 | P6-14 historical; **macOS-only matrix translation unresolved** | amend: Windows/Linux support obligations superseded; CPU inventory open (A11) |
| F6-PD-10 | docs/features/platform-distribution.md:164–168 | Preserve recorded Node floor/re-pin and MANIFEST classes; exact extension picks require evidence. | V2 compatibility/package pin manifest and installer | G2, G6, G7, G13 | P6-15; **V2 runtime/CPU matrix reconciliation unresolved** | amend: Pi pins are historical, no new floor selected (A11) |
| F6-PD-11 | docs/features/platform-distribution.md:169–173 | Trust not permission, missing-only Beads, no silent swaps, keyless caps with verbatim 429s. | Installer, grant floor, model/version notifier and retrieval adapter | G3, G6, G8, G13 | P6-09, P6-15, P6-16 | amend: V2 trust semantics/cap comparison (A11) |
| F6-PD-12 | docs/features/platform-distribution.md:177–180 | F1–F5 invariant; spec blocking not runtime evidence. | Release evidence and cross-service policy integration | G2a, G3, G4, G5, G11, G13, G14 | **Unresolved direct feature scenario**; cross-feature composition must be explicit | keep |

### F7 — Models and presets

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F7-MP-01 | docs/features/models-presets.md:60–67 | Fixed work-seat model/variant table; no task/tier/load switching. | Account-backed preset/model resolver and dispatch/model-switch enforcement | G3, G6 | P7-01, P7-03; draft S4 | pending-choice: Astra/Luna exact work pins vs later Luna correction (A5) |
| F7-MP-02 | docs/features/models-presets.md:68–73 | Fixed Go Dispatcher GLM/Writer+Seeker Spark/Expert MiMo; typo resolved, Astra absent claim source-bound. | Account-backed Go preset resolver and model-switch enforcement | G3, G6 | P7-02, P7-03; draft S4 | amend: exact catalog pins reverified, no silent substitutes (A5) |
| F7-MP-03 | docs/features/models-presets.md:77–84 | Highest available reasoning unless stated, backups too; caps/strings verified, never assumed. | Variant catalog/pin registry and runtime metadata guard | G4, G6 | P7-04, P7-05; draft S4 | amend: later per-model effort/boolean-thinking evidence (A5) |
| F7-MP-04 | docs/features/models-presets.md:88–91 | Only work backups: Astra→Sol and Luna→Terra; no second chain. | Named-backup resolver and fresh-dispatch service | G4, G6 | P7-06; draft S4 | keep; exact account identifiers still evidence-gated |
| F7-MP-05 | docs/features/models-presets.md:92–101 | Only Go backups: DeepSeek/MiMo Flash/MiMo Flash/Qwen Flash; highest verified variants and standing caveats. | Named-backup resolver and model risk/pin record | G4, G6 | P7-07; draft S4 | keep; Qwen restoration and quota caveat A5 |
| F7-MP-06 | docs/features/models-presets.md:102–123 | Fresh noticed backup only on verified unavailable/hard-error trigger; same two recoveries, stop/handover; dual failure visibly parks. | Model-failure admission, session handover and persistent recovery budget | G3, G4, G5, G6 | P7-08, P7-09, P7-17, P7-18; draft S4, S9a | keep |
| F7-MP-07 | docs/features/models-presets.md:127–135 | Current-session usage; provider-only quota warning/no fabricated cost; configured thresholds, task-lineage totals in record. | Provider usage adapter, shared task ledger and CLI status | G4, G6, G12, G14 | P7-10, P7-11; draft S4 | keep; cost model/telemetry incomplete, not new thresholds (A10) |
| F7-MP-08 | docs/features/models-presets.md:136–146 | No quota auto-switch; cost breach disclose/escalate; Dispatcher+backup failure parks all affected, no side route. | Usage/ceiling escalation, backup router and primary park service | G4, G6, G11, G12 | P7-12, P7-13; draft S4 | keep |
| F7-MP-09 | docs/features/models-presets.md:150–159 | Only user/direct validated instruction changes assignments with record; no self/automatic edits; ambiguous asks. | Authenticated config-change registry and scoped Writer updater | G2a, G3, G6, G7 | P7-14, P7-17; draft S4 | keep |
| F7-MP-10 | docs/features/models-presets.md:163–167 | Pin exact live SKU, distrust bare alias; resume equality, backup never equality exception. | Account catalog/pin manifest and session identity registry | G3, G4, G6 | P7-15 | amend: conflicting alias findings resolved as suffixed-only rule (A5) |
| F7-MP-11 | docs/features/models-presets.md:168–171 | Use-balance untouched/recommend off; no v1 ZDR requirement; separate presets/common config. | Preset distribution and paid-route policy boundary | G3, G6, G8, G13 | P7-16 | keep |
| F7-MP-12 | docs/features/models-presets.md:175–186 | Preserve assumption/caveats/Fusion falsifier; record first-pass rate separately by task class; no binding threshold or invariant change. | Pilot evidence collector and revision-bound model assumption record | G6, G11, G14 | P7-16; **V2 pilot metric instrumentation mapping unresolved** | keep; vendor/historical facts remain source-attributed, not current benchmarks |

### F8 — Prose and skills

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F8-PS-01 | docs/features/prose-skills.md:69–91 | Full seat roster; license gate/clean rewrites retain workflow designation; deep-recon equivalence and unattended adaptation. | License admission, packaged skill bodies and seat-filtered loader | G3, G12, G13 | P8-01, P8-02, P8-03, P8-04 | amend: recorded licenses plus real bodies, not placeholders (A4) |
| F8-PS-02 | docs/features/prose-skills.md:95–108 | Core target ≤500/hard 1000; assigned tokenizer/build record; backups inherit measured size/disclose inflation; bodies on exposure budget. | Prompt-core assembler, tokenizer/pin records and context reinjection | G6, G9, G12 | P8-05; **older AUTHORED scenario wording needs refinement** | amend: prompt-core refinement and tokenizer evidence (A5/A6) |
| F8-PS-03 | docs/features/prose-skills.md:112–120 | Build refusal; runtime trim/disclose nonrequired bodies then optional evidence, required exempt; user escalation/unattended park. | Prompt/exposure budget enforcement and park/disclosure service | G9, G11, G12 | P8-06, P8-07, P8-17; draft S8; **core/exposure wording reconciliation unresolved** | amend: A6 layer split, no new threshold |
| F8-PS-04 | docs/features/prose-skills.md:124–130 | Design-declared required workflows deterministically load, never drop/trim; rewritten workflow retains designation. | Required-workflow manifest and skill loader | G3, G9, G12 | P8-08 | keep |
| F8-PS-05 | docs/features/prose-skills.md:134–138 | Thin rules/filtered metadata/on-demand bodies; required deterministic; skills/load state never grant permissions. | Skill exposure adapter and independent permission floor | G2a, G3, G7, G9, G12 | P8-09 | keep |
| F8-PS-06 | docs/features/prose-skills.md:142–144 | Prose invocation, no slash requirement; ambiguous matching explicitly selected or asked, never silent. | Dispatcher skill selection and human-response routing | G11, G12 | P8-10; **ambiguity adversarial branch not explicit in P8-10** | keep; full ambiguity mapping unresolved |
| F8-PS-07 | docs/features/prose-skills.md:148–155 | Local user-managed additions; text no grants, user licenses, no auto-fetch/store; collision refusal/filter/cap accounting. | Local skill admission/collision registry and loader | G2a, G3, G7, G12 | P8-11, P8-12, P8-18 | keep |
| F8-PS-08 | docs/features/prose-skills.md:159–162 | Packaged skills ride whole-plugin stage/update/revert, no second channel; loaded version observable. | V2 package/update manager and skill-version record | G2, G12, G13 | P8-13 | amend: host package/cache lifecycle (A11) |
| F8-PS-09 | docs/features/prose-skills.md:166–175 | Separate core/exposure budgets, whole-request schemas/policy/handoff measured/disclosed; persist trim/escalation/license/budget records. | Whole-request measurement and persistent exposure ledger | G6, G9, G12 | P8-14; **scenario core terminology refinement needed** | amend: existing 2000/75% pin and core refinement, not new values (A6) |
| F8-PS-10 | docs/features/prose-skills.md:179–183 | F8 does not supply deferred house voice; no voice cards; later always-on preference recorded. | Feature boundary and prompt composition manifest | G9, G12 | P8-15 | amend: historical deferral subsequently owned by F14, no duplicate F8 voice layer (A6) |
| F8-PS-11 | docs/features/prose-skills.md:187–188 | F1–F7 invariant under skill changes. | Cross-service policy and release evidence integration | G3, G4, G5, G6, G11, G12, G13 | P8-16 | keep |
| F8-PS-12 | docs/features/prose-skills.md:189–191 | Spec blocks are unproven until probes, including added skill claim check. | Evidence registry and conformance reporting | G2, G7, G12 | P8-16 | keep |
| F8-PS-13 | docs/features/prose-skills.md:216–216 | External factual skill claims sourced; build flags unsourced claims; procedures pass; full claim policy owned by F15. | Packaged skill claim check and source-provenance record | G8, G12 | P8-19; draft S11 | keep; additive RD-Q2 provenance A2 |

### F9 — Bootstrap and initialization

| ID | Source file:line | Concise obligation | V2 architecture owner | Verification gates | Adversarial scenario IDs / gaps | Disposition |
|---|---|---|---|---|---|---|
| F9-BS-01 | docs/features/bootstrap-init.md:80–85 | Any first user noncommand prose/paste/word in primary only; children wait; slash/recheck bails. | Host-authenticated primary input identity and bootstrap trigger | G2, G3, G13 | P9-01, P9-02, P9-03, P9-25, P9-26; draft S7 | amend: V2 identity/input classification, not tool-attested primary (A7/A11) |
| F9-BS-02 | docs/features/bootstrap-init.md:89–96 | Four independent per-step health signals; corrupt/empty not setup; cwd single root, multi-root gap. | Bootstrap health/project-root resolver | G3, G13 | P9-04, P9-22; draft S7 | amend: Pi settings signal to approved V2 schema; multi-root remains open |
| F9-BS-03 | docs/features/bootstrap-init.md:100–104 | Canonical nested guard/Git → config → Beads/advice → AGENTS order supersedes Q5 parenthetical. | Idempotent bootstrap step coordinator | G13 | P9-05; draft S7 | amend: V2 registration step, retain order/supersession (A7) |
| F9-BS-04 | docs/features/bootstrap-init.md:108–113 | Missing-only repair/idempotent zero-write skip; first append differs from later ask; declined readd recorded, no ask loop. | Bootstrap state/disclosure coordinator | G3, G13 | P9-05, P9-06; draft S7 | keep |
| F9-BS-05 | docs/features/bootstrap-init.md:117–119 | Nested repo means zero Git writes/skip step 1 only, disclose and continue independent steps. | Git/project-root bootstrap adapter | G7, G13 | P9-07; draft S7 | keep |
| F9-BS-06 | docs/features/bootstrap-init.md:123–125 | Git init only absent; no initial commit/push; gitignore only absent; no global install per constraints. | Bounded bootstrap Git/filesystem adapter | G3, G7, G13 | P9-08, P9-09; draft S7 | keep; distinguish dependency provisioning A7 |
| F9-BS-07 | docs/features/bootstrap-init.md:129–132 | One settings registration file, create/merge without clobber, schema pinned. | V2 project-config registration updater | G2a, G3, G13 | P9-10; draft S7 | amend: `.pi/settings.json` mechanism superseded; exact V2 path/schema pending evidence |
| F9-BS-08 | docs/features/bootstrap-init.md:136–145 | Verified missing/below-floor dependency provisioning, init/setup/advice own markers, disclosure/retry/park; never silent floor violation. | Dependency installer and typed bootstrap Beads/setup adapter | G3, G13, G14 | P9-11, P9-12, P9-21, P9-23; draft S7 | amend: explicit below-floor exception/provisioning effects and PATH evidence (A7/A12) |
| F9-BS-09 | docs/features/bootstrap-init.md:149–155 | Own delimited block/markers, thin layer/version/date/pointers, 50–100 target; outside content untouched. | Bounded instruction-block updater and provenance manifest | G2a, G3, G9, G12, G13 | P9-13, P9-23; draft S7 | keep; protected AGENTS service exception must be explicit (A11) |
| F9-BS-10 | docs/features/bootstrap-init.md:159–164 | All owned surfaces: later deletion ask, modification user wins/disclose; independent blocks, no clobber/silent skip. | Bootstrap/update surface reconciliation and disclosure registry | G3, G13, G14 | P9-14, P9-15, P9-24; draft S7 | keep; updates inherit policy (A7/A12) |
| F9-BS-11 | docs/features/bootstrap-init.md:168–170 | Prose-default idempotent recheck; explicit command permitted, never required. | Bootstrap recheck router and CLI entry | G2, G13 | P9-16; draft S7 | keep |
| F9-BS-12 | docs/features/bootstrap-init.md:174–179 | No trust-prompt pause; trust not permission; race/F2 denial parks affected step, disclosed independent steps continue. | Host trust/permission integration and step park service | G2, G2a, G3, G13 | P9-17, P9-18; draft S7; **F2 mid-step branch needs explicit case** | pending-choice: V2 always-trust meaning, no blanket grants (A11) |
| F9-BS-13 | docs/features/bootstrap-init.md:183–186 | F1–F8 invariant and blocking unverified. | Bootstrap cross-service policy/evidence integration | G2a, G3, G11, G12, G13 | **Unresolved direct feature scenario**; draft S7 intentionally excludes this ID | keep |
| F9-BS-14 | docs/features/bootstrap-init.md:210–213 | Three failures yield visible parked-failure, never setup/success; one F3 park lifecycle, reattempt via user/recheck. | Persistent per-step failure/park/disclosure service | G11, G12, G13 | P9-20; draft S7 | keep; cap is existing research-promoted clause, not new (A7) |

## Amendment and evidence provenance relevant to these rows

These notes identify source changes affecting the ledger. They do not reproduce unrelated chronology or treat historical evidence as a V2 PASS. A source's statements such as VERIFIED/PROVEN are historical claims with the recorded boundary, not newly verified claims here.

### A1 — Band-review additions and applicability

`docs/DECISIONS.md:341–376` records BQ1/BQ2 park lifecycle (`F3-SD-04a`), BQ3 configurable per-task token/cost ceiling (F1 §2.3 item 7 and `F5-DS-11` item 7), BQ4 resume-hit pilot measurement (F5 §7), BQ5 materiality contest (`F3-SD-03a`), and BQ6 fixed integrity on every platform. The batch also expands revision-impact triggers, tiny eligibility/reclassification, terminal stop escalation, two-evaluation nonprogress definition, rollover crash attribution, bounded-unit declaration, all-typed-mutation reconciliation, reopen disclosure, and adoption's first-snapshot exception. No new clock/ceiling amount comes from this ledger. F3 §2.5 editorial applicability remains normative (`sdd-workflow.md:174–179`).

### A2 — Later additive review and claim compositions

`docs/DECISIONS.md:1273–1294,1323–1327` records the F16-Q2 amendment to `F1-AR-11`: one authoritative **review-authority** verdict may be Expert solo or council composite for designated reviews. It does not grant user approval or change the four seats. `docs/DECISIONS.md:1235–1246` records RD-Q2's added `F8-PS-13` build check for sourced external skill claims; the full claim rule remains F15-owned. These definitions are present in their source specs and counted here.

### A3 — Distribution integrity and recovery amendments

`docs/DECISIONS.md:391–397,418–434` records authorized plugin self-update, recorded-SHA sole authority, install/bump refuse versus drift warn, preserved install/kill-switch/prior-version state and activation lock. BQ7 accepts same-channel SHA risk for **v1** and names out-of-band publication/signing as v2 hardening; it is not a V2 verification result or automatic approval of a new signing design. BQ8 explicitly allows **one automatic post-activation startup-failure revert**, logged/disclosed, then user park on a second consecutive failure. This is an additional carve-out to `F6-PD-05`'s older “sole explicit user revert” wording; preserve both provenance and the later approved health rule rather than silently interpreting away the conflict. Source supplementary clauses: `platform-distribution.md:286–295`, `P6-18` at line 250. Channel outage keeps current state and warns; no partial install.

### A4 — Recorded license and donsetch dispositions

`docs/PIN-RECORD.md:120–137` records the 11 source-license verdicts; the ECC/ruflo raw-fetch gap is later recorded closed at `268–272`. These amend the feature's “pending 11 fetches” evidence state, not the verify-then-admit obligation. Exact revisions, notices, and packaged adapted bodies still need V2 artifact provenance. `PIN-RECORD.md:291–299,343–348,367` records donsetch 4.3.3 artifact/license evidence, separate-process primary and the user signature dated 2026-09-29. The signed boundary review is attributed as recorded evidence, not reread or recertified here. `PLAN.md:232–248` reopens retrieval-stack comparison; changing packaging can require revisiting that signature. No blanket AGPL clearance or internet research is supplied by this ledger.

### A5 — Model, variant, alias and tokenizer refinements

`docs/DECISIONS.md:446–479,481–502` preserves fixed work/Go assignments, MiMo typo correction, Qwen Expert backup restoration, no performance-triggered substitution, provider-only disclosure and record-only per-class pilot metric. `docs/PIN-RECORD.md:16–105` is a **candidate** record, not final account capability. The later correction at `343` retires the GPT-6 Luna price/catalog record and records Writer/Seeker as `gpt-5.6-luna`; reconcile that explicitly with F7's named Luna assignment instead of silently choosing an API ID. The exact Astra work account pin is not established by this row.

`PIN-RECORD.md:85–105,258–261` gives conflicting earlier/later bare-alias findings; the enduring requirement is suffixed SKU IDs only. `375–395` refines tokenizers and effort support: recorded GPT-5.6 work tokenizers `o200k_base`; multiple Go tokenizers remain unverified; Spark xhigh cap recorded; GLM low/high/max; MiMo thinking enabled/disabled has no graded effort and accepts some effort fields as no-ops. Do not invent “highest variant” for a boolean-only model. These are dated records requiring actual V2 account/host metadata under G6, not fresh catalog assertions. `PIN-RECORD.md:476–487` records plan-granted explicit model IDs versus failing defaults; `734` records the exact-key limitation of the historical GLM variant setting. Promo enforcement remains unknown (`PIN-RECORD.md:366`); no new prices/thresholds are calculated here.

### A6 — Prompt-core/exposure split and selected values

`docs/DECISIONS.md:551–558` is the earlier authored-content interpretation. `DECISIONS.md:934–938,958–959,973–975` records the later F12-Q7 approved refinement: ≤500 target/1000 hard cap applies to **core** (seat instructions, thin always-on rules, three-item reinjection set); skill bodies use the disclosed exposure budget. Required reinjection is never trimmed. This supersedes the earlier inclusion of bodies in the authored cap, with provenance. Some F8 scenario/control/trace wording still says AUTHORED or mixes trimming bodies with a core-only cap; exact scenario amendments must clarify which layer is breached without weakening required-body exemption or disclosure.

`docs/PIN-RECORD.md:353–359` records user-worded exposure default **2000 tokens**, warning **75% (1500)**, and F4 issue-lock TTL/deadline **30s (30000ms)**. These are existing selected values, not new ledger thresholds. The lock deadline is not automatically the F3 user-unavailable park staleness limit or a F4 polling TTL. `docs/DECISIONS.md:1590–1591` records exposure sign-off and the expanded Seeker read-only matrix. Tokenizer certification gaps remain A5. `PLAN.md:287` requires actual licensed loading and whole exposure checks.

F8-Q4's house-style deferral is historical feature allocation, not permission to omit the later F14-owned shared style retained by `PLAN.md:41–44,88`. `DECISIONS.md:1071–1211` is the separate later style record; F8 supplies no second voice-card layer. F14's full requirements are outside this ledger's scope.

### A7 — Bootstrap clarifications and evidence limits

`docs/DECISIONS.md:602–650` records present-install version floors (bd ≥0.59.0 / Dolt ≥2.1.0), verified upgrade-or-park, all-owned-surface edit policy, primary-only broad prose trigger, distinct advice/plugin marker namespaces, first-pass/later-absent distinction, visible retry failure and mid-step denial isolation. Canonical order supersedes Q5's parenthetical. Retry 3, slash-bail, gitignore-if-absent and kill-switch names retain their **research-recorded** provenance, not invented user quotes. F9's explicit below-floor installer path is not F4/F6 permission for silent existing-dependency upgrades. Reconcile local dependency provisioning with bootstrap's no-global-installs boundary; do not broaden installation scope implicitly.

Historical F9 live setup was unverified at `docs/PIN-RECORD.md:443–450`. Later `732–734` records a repaired historical step-3 failure, PATH/cwd **hypotheses**, per-failure disclosure, bd-created `CLAUDE.md`, and exact model-key limitation. No firm root cause or fresh setup certification follows. G13 must include installer subprocess effects, spawn environment and each owned surface; no production environment/store is read here.

### A8 — Read-only/shell/tool-mapping later records

`docs/DECISIONS.md:1590` signs off a broader Seeker matrix than F2's original proposed table: bounded git and file inspection plus typed Beads reads, pinned cwd/validation and evasion denials. `docs/PIN-RECORD.md:284–299,345–348` records Pi's missing native permission gate and Dispatch-side AFT mapping. This is historical mechanism provenance, not evidence of V2 interception. V2 G7 must bind actual implementation/operation/arguments/resolved targets across every exposed path.

`PIN-RECORD.md:518–571` records supervised Writer shell, static-screen indirection/TOCTOU limitations, default install denial, an alternate guard order, all-outcome redacted audit and historical `user-primary` shell authority. `PIN-RECORD.md:611–630,731` later corrects cancellation to allow Dispatcher and user-primary, deny Writer/Seeker/Expert. These are authority-sensitive later records: reconcile them with Dispatcher-only routing and F2's exact guard contract; do not infer a fifth specialist seat or blanket V2 primary-shell grant. `PLAN.md:126–173,433–441` requires G2a containment evidence and a shell/primary-agent decision. Supervision and tool hiding do not certify fixed-integrity prevention.

### A9 — Proportional review and approval composition

`docs/DECISIONS.md:1593–1595` and `docs/PIN-RECORD.md:573–589` record the explicit user grant for heavy-tier task reviews to join the designated council class; routine standard stays review-gated, tiny recorded as Dispatcher verification. This later composition must be reconciled precisely against F3-SD-05's “compactness never waives required review” and F1's review clauses; it is not blanket permission to self-review consequential work. `PLAN.md:77,285` retains proportionality and specifically says explicit zero-touch tasks remain compact-eligible. The old “single file or named equivalent” wording and later implementation classification assumptions must not automatically force zero-touch research/consultation into implementation review.

Historical claims that task/revision rebinding or consumption checks were PROVEN (`PIN-RECORD.md:583`) establish neither authenticated human approval nor V2 authority. `PLAN.md:54–59,115–134` explicitly withdraws that inference: model/tool-attested objects cannot mint user permission. G2a precedes G3 approval certification.

### A10 — Session lineage, durability and unresolved historical conflicts

`docs/DECISIONS.md:1597–1603` and `docs/PIN-RECORD.md:591–718` record approved-revision plus system-written task-lineage reuse, per-member consumption, unrelated replay denial, cancellation races, persisted bars/counters, reconcile-first, one terminal settle and foreign-session refusal. They also record weak historical identity (`unpinned-default`), caller-attested context usage, fresh loading on corrupt state, sequential max/union without interprocess locking, and absent automatic cost/context measurement. Those limitations cannot become G3/G4/G5 guarantees.

`PIN-RECORD.md:665–675` says mid-rollover replacements are **unlinked/start fresh**, conflicting with `F5-DS-07`'s budget/history persistence. Preserve the conflict and resolve task/lineage semantics before implementation; do not silently reset budgets. Lineage cap **4** and session sweep **7 days** remain **BUILD PINS pending user confirmation** (`DECISIONS.md:1603`, `PIN-RECORD.md:673–689`), not approved thresholds. Pruning identity/evidence cannot discard cancellation bars, consumed approvals or recovery authority. The record's “UNION (multiset)” shorthand must be read alongside `PIN-RECORD.md:654–664`: stable event-ID set union distinguishes independent consumption events and deduplicates replayed identical events; V2 schema/merge correctness remains unverified. `PLAN.md:368–429` governs durable handoff/rollback without revived grants/reset budgets/replayed effects.

### A11 — Approved V2 pivot versus pending mechanisms

**Later user-approval correction:** the user's “Approved. Proceed.” response to the
F5 wiring presentation approved both explicitly requested defaults: lineage cap 4
and sweep TTL 7 days. The pending labels quoted in A10 and the gaps below are stale
source labels, not unresolved user approval. Preserve those historical defaults;
their suitability and safe retention behavior in V2 remain unverified. This dated
conversation decision supersedes the records' pending wording; no new vote is needed.

`docs/v2-migration/PLAN.md:19–46,75–96,98–194,431–462` settles OpenCode V2/macOS CLI and preservation of the four seats/ceilings/validated delegation and existing user-change paths. Agent definitions/configuration, native handles, durable shared admission, service persistence, approval registry and policy floor are architecture owners here; no guessed agent-add or hook API is asserted. Windows/Pi obligations are superseded at host/platform level but precise source amendments remain Phase 0 work. CPU/runtime coverage requires deployment inventory; no arm64-only or new Node floor is selected.

Settled 2026-10-13 (user approval): Dispatcher default, native Plan separate read-only, native Build gated. Pending decisions: Writer shell containment after G2a; F2 protected-default expansion with authorized service-owner paths; saved-grant/store scope/duration/revocation handling (no Allow-forever); V2 trust meaning and bounded config registration; exact session continuation/fingerprint/tool mappings; retrieval package boundary where it touches F6. Q3 reopens the old context pin for comparison; Q5 manual controls remain during evaluation. No native feature availability waives an unchanged approved requirement or a user-held deferral. G9/G10 are included only for F1–F9 seams, not a ledger of F10–F18.

### A12 — Handoff, integration and update-to-bootstrap seams

`docs/v2-migration/PLAN.md:340–429,475–490` requires complete private recovery units and cross-project active-work reconciliation, preserves Beads identity/history, terminal bars/budgets/verdicts/consumed approvals and revalidates grants. Pilot outputs retain recorded base revisions: compare target divergence, pause overlap under F1-AR-08, Expert chooses only in scope, fresh integration review/combined checks with **one** shared budget, explicit user apply approval and Writer application. Only Dispatcher reconciles pilot Beads divergence via F4 typed tools; no tracker-DB merges by Writer. Exclusive-project effects reconcile rather than replay. Operational pilot rollback is not older-state restoration; host rollback must reconcile current authority/effects before resuming.

The install/update-to-bootstrap seam must retain F9 user edits/deletion asks and idempotent repair (`PLAN.md:82–83,287`; feature F9 clauses), rather than overwriting project config or instruction blocks during plugin update. Full PRIMARY-SPEC integration requirements are outside this F1–F9 ledger; its historical headline counts are not used to count definitions.

## Unresolved gaps and limits of this document

1. **Seven IDs lack a directly tagged feature scenario:** F2-PE-08, F3-SD-03a, F3-SD-04a, F4-BI-07, F4-BI-12, F6-PD-12, F9-BS-13. Draft S-suite links are source-attributed above; they do not replace full preventive adversarial scenarios or executable coverage. `P9-19` additionally covers F9 constraint C7 without a stable requirement-ID assignment.
2. **Clause-level gaps exist even in tagged rows:** core/exposure scenario wording; ambiguous prose skill matching; F9 mid-step F2 denial; F5 full invariance/cost and F7 pilot metrics; macOS translations of historical Windows/Pi cases; identity/ask/headless/continuation boundaries. Gate mappings are evidence destinations, not a completed executable-case register.
3. **Source conflicts/pending choices:** tiny review versus mandatory-review wording/zero-touch eligibility; F6 explicit-only revert versus later BQ8 auto-revert; F7 work SKU/correction and boolean effort semantics; F2 guard order and historical primary grants; F5 unlinked rollover, corrupt-state fail-open risk, lineage/event merge and pending cap/sweep. Precise amendments, schema/API contracts and user choices remain necessary under Phase 0.
4. **Selected versus unselected values:** existing 3/3/2/global-8, initial-plus-two repair/integration, two recovery attempts, denial/retry 3, prompt 500/1000, block 50–100 lines and later recorded exposure/lock pins are preserved. No new TTL, retry timer, retention cap, park staleness limit, provider warning threshold, cost ceiling, CPU matrix or runtime floor is invented. Pending cap/sweep values are not adopted.
5. **Evidence boundary:** no internet research, source-code audit, installation, probe, build, test, tracker operation, production config/auth/database read, commit or push occurred for this ledger. Historical record claims remain attributed. All G1–G14 including G2a are unexecuted here; no PASS is manufactured. This scoped 116-ID artifact does not satisfy the full F1–F18 requirement-complete pilot-entry gate by itself.

## Full normative source clauses

The following verbatim source snapshots preserve each feature's complete **Interfaces (§2)**, **Constraints (§3)**, and **Downstream unresolved contracts (§7)**, including all definition continuations, supporting tables/terms, and supplementary obligations such as the resume-hit metric and update health gate. Labels give original source line spans; the source file remains authoritative. These snapshots intentionally retain historical Pi/Windows language and older conflicting terms. Apply the attributed amendments above through explicit reconciliation, not silent edits to these quotations. Historical scenario texts remain at the scenario IDs/lines in each feature's §4; a scenario's “Pass” wording is a future acceptance condition, not a result here.

### Verbatim F1 — `docs/features/agent-roles.md:54–202`

~~~~markdown
## 2. Interfaces

### 2.1 Role + authority matrix

| Seat | Role | Artifacts | Beads | Persistence | Instances |
|---|---|---|---|---|---|
| Dispatcher | Single conversation entry; authors plans; routes consults, escalations, reviews; reconciles; never overrules unresolved blocking findings | No direct edits | Exclusive mutation, only via typed validated host tools | Lifecycle state via host tools only | One per task scope |
| Writer | Sole agent editing role for project artifacts; persists Dispatcher plans without silently changing intent; applies Expert-chosen resolutions | Edit in approved scope only | Scoped reads; no mutation | Project artifacts only; plugin-service state/memory persistence is distinct, not Writer-owned | Multiple parallel instances required v1 (F1-AR-06) |
| Seeker | Research and documentation drafts; read-only on artifacts | No edits; drafts ride in report packs | Scoped reads; no mutation | No writes | Multiple parallel instances required v1 (F1-AR-06) |
| Expert | Independent review + complex-problem consultation; read-only; chooses in-scope conflict resolutions | No edits | Scoped reads; no mutation | No writes | Bounded concurrent (F1-AR-10); one verdict per case + revision (F1-AR-11) |
| Plugin services (not a seat) | Authorized state/memory persistence, distinct from seat editing | Only as approved task directs | Only via typed validated path | Own the persistence the Writer explicitly does not own | N/A — excluded from specialist ceilings |

- F1-AR-01 — Dispatcher is the single conversation entry even when the user addresses a specialist by
  name, including natural named requests. (F1Q1.) Dispatcher authors spec/plan content; Writer
  persists it without changing intent. Silent intent change is a deviation: stop, disclose,
  re-approve. (F1Q2.)
- F1-AR-02 — Dispatcher holds exclusive Beads mutation via typed validated host tools only, never
  unrestricted shell. Writer is the sole agent editing role for project artifacts (many instances
  allowed). Specialists are read-only on artifacts with scoped Beads reads, no mutation. Plugin
  authorized persistence is distinct from Writer editing. (Prior DECISIONS amendment D; Stage A
  Q36/Q38 shell readings amended for this scope; Q21 read-only.)
- F1-AR-03 — Expert consults proactively on consequential uncertainty; blocked work escalates via
  Dispatcher. Specialists request escalation, never start uncontrolled nested delegation. Consultation
  is not approval and never resets a repair/re-review budget. A fresh review session receives spec,
  artifacts, tests, findings, decision record — not the raw consultation transcript. Residual
  same-model anchoring bias is acknowledged, not claimed fixed. (Prior DECISIONS amendment B, Expert
  two modes, plus seat-naming confirmation; Stage A Q22, Q50 as amended — not an F1Q.)
- F1-AR-04 — Reviews cover plans/specs AND implementations. Dispatcher cannot overrule an unresolved
  blocking finding or verdict-shop. Writer counterevidence goes to a fresh Expert; after the bounded
  budget is spent or an early trigger fires, the user arbitrates. An explicit user waiver is recorded
  as a waiver, never a clean pass. (F1Q3 disputed-findings rule; plans/specs AND implementations
  coverage per prior amendment B; Stage A Q7, Q15, Q50.)
- F1-AR-05 — Unavailable specialist, including its named model backup being unavailable, parks
  affected work. Independent work proceeds. No silent role substitution, no self-review. Bounded retry
  numbers are downstream. (F1Q4; Stage A Q35, Q43.)

### 2.2 Handoff contracts

- H1 User → Dispatcher (entry). User prose, even naming a specialist, lands with Dispatcher as entry
  and router. Evidence: routing record naming entry seat. (F1-AR-01.)
- H2 Dispatcher → Writer (plan persist). Approved plan (outcome, scope, acceptance, consequences)
  persists verbatim in intent; required deviation stops, discloses, waits for re-approval. Evidence:
  plan hash before/after as a best-effort byte-level signal plus disclosure duty, never intent proof;
  a mismatch or paraphrase triggers disclosure and impact assessment, never automatic pass. (F1-AR-01.)
- H3 Dispatcher → Seeker/Writer (dispatch pack). Scoped task plus artifact packet (spec, decisions,
  dead ends, open questions). Evidence: pack logged with dispatch. (F1-AR-01, F1-AR-06.)
- H4 Specialist → Dispatcher (escalation request). Blocked-work notice or uncertainty flag; Dispatcher
  routes to Expert; specialist never delegates sideways/downward. Evidence: request + routing record.
  (F1-AR-03.)
- H5 Expert → Dispatcher (consultation note). Advice only; binds nothing; budget counters unchanged.
  Evidence: note labeled consultation. (F1-AR-03.)
- H6 Expert → Dispatcher (review verdict). Fresh-session review of packet + tests + prior findings
  returns exactly one verdict (pass / blocking / non-blocking with conditions) per case + artifact
  revision. A second opinion is a separate case or explicitly requested second opinion, reconciled or
  escalated on contradiction. Evidence: verdict record with case ID + revision. (F1-AR-11, F1-AR-04.)
- H7 Dispatcher → Writer (resolution apply). Expert-chosen in-scope resolution applied by Writer;
  fresh Expert reviews integrated result; requirement changes park for human approval first. Evidence:
  applied diff + fresh verdict, or pending-approval park. (F1-AR-07.)
- H8 Any seat → user (arbitration/waiver). Exhausted budget or early trigger (no progress, scope
  change, side-effect ambiguity) routes to user. Evidence: arbitration or waiver record; waiver never
  relabeled pass. (F1-AR-04, F1-AR-12.)

### 2.3 Review / consult / conflict flow

1. Consult (advisory). Dispatcher routes on consequential uncertainty; Expert reads and advises; work
   continues under current approval; advice carries no verdict weight. (F1-AR-03.)
2. Review (binding). Fresh Expert session reviews packet and returns the single authoritative verdict
   for that case + revision. (F1-AR-04, F1-AR-11, F1-AR-12.)
3. Counterevidence. Writer dispute with evidence → fresh Expert reconsiders; surviving dispute past
   budget or early trigger → user arbitrates. (F1-AR-04.)
4. In-scope content conflict. Parallel results disagree inside scope → Expert (read-only) chooses,
   Writer applies, fresh Expert reviews integrated result. Outcome/scope/acceptance/consequence changes
   park for human approval. (F1-AR-07.)
5. Contradictory verdict. Second Expert blocking finding contradicting the first on same case +
   revision → reconcile or escalate; convenient-verdict pick refused. (F1-AR-11.)
6. Budgets. Task review: initial + at most two repair/re-review cycles. Integration review: ONE
   budget per combined-result/integration case — initial + at most two repair/re-review cycles shared
   across newly introduced integration findings. A new finding or artifact revision never resets either
   budget. Integration cycles never repair an exhausted task failure, never reset the task budget, and
   never bypass approvals. (F1-AR-12; Stage A Q50.)
7. Per-task cost ceiling (BQ3, user-approved 2026-09-21). A configurable per-task token/cost ceiling
   applies alongside the review budgets; breach discloses and escalates to the user; never a silent
   drop mid-review or mid-task. No amounts are set here; the limit is configurable downstream.

### 2.4 Concurrency ownership

Definitions (load-bearing terms used in A-CEIL-* and A-VERDICT-17): "active" (ceiling counting)
means an invocation dispatched and not in a terminal or parked state (terminal = complete/failed/cancelled;
parked frees the slot); "case" (verdict identity) means one review assignment covering a named artifact
set at a named revision plus any recorded packet expansion; "revision" means a recorded content version
of an artifact (hash or pointer).

- F1-AR-06 — Parallel execution support is required in v1 (multiple instances implementable and
  exercised when independent work exists); parallel use is triggered by task shape, not a floor.
  (F1Q5; Stage A Q11 instances clarified.)
- F1-AR-07 — In-scope conflicts resolve read-only-first (Expert chooses, Writer applies, fresh Expert
  reviews); requirement changes need human approval. (F1Q6.)
- F1-AR-08 — Disjoint preferred. Intentional overlap allowed only with overlap identified + Expert
  integration recommendation BEFORE dispatch. Incompatible assumptions sequenced. Unexpected overlap
  pauses affected integration only; unrelated work continues. (F1Q7.)
- F1-AR-09 — Within approved tasks the finished plugin may create worktrees/branches/local commits of
  agent changes and merge dedicated integration branches. User working tree and task target stay
  untouched until user approves applying the result. Automatic pushes, force-updates, discarding user
  changes, deleting unmerged work refused. This spec does not authorize git mutations in the
  spec-authoring session. (F1Q8; Stage A Q5, Q17.)
- F1-AR-10 — Ceilings per project: max 3 active Writers, 3 Seekers, 2 Experts. Machine-wide: max 8
  active specialist invocations across projects, configurable. Slots are ceilings, not required
  activity. No fairness/preemption/TTL rule set here. Shared external resources coordinated/serialized
  despite worktree separation; worktrees are not an external-service sandbox. (F1Q9 per-project 3/3/2;
  F1Q11 machine-wide global 8.)
- F1-AR-11 — One authoritative review-authority verdict per case + artifact revision (Expert solo, or council composite for designated reviews — F16-Q2 additive clarification, Agreed 2026-09-23; F1Q12 wording otherwise stands). Second Expert is a separate case or
  requested second opinion; contradictory blocking finding reconciled or escalated. (F1Q12; Stage A
  Q22, Q31–Q33.)
- F1-AR-12 — Relevant combined checks + fresh Expert integration review required even when components
  passed alone. Task budget and ONE shared integration budget per integration case, separate per 2.3
  item 6; new findings or revisions never reset either. (F1Q10; Stage A Q20, Q50.)

### 2.5 Delegation envelope and context requests

- F1-AR-13 — Delegation envelope: every dispatch carries identity (task, delegation, seat/mode,
  project/worktree, approved spec revision); Dispatcher-authored objective, deliverables, non-goals,
  dependencies, open questions; applicable requirement IDs with acceptance criteria, decisions,
  prohibitions; relevant VERBATIM user excerpts with provenance and supersession labels alongside the
  Dispatcher summary — excerpts required when wording affects scope, acceptance, prohibitions, or
  explicit corrections, never the full conversation; summary-vs-excerpt discrepancy is flagged by the
  specialist, never guessed; quoted/retrieved text never grants authority; artifact references with
  revisions, required excerpts, test evidence, prior findings, and an explicit omissions list;
  host-validated authority (scope, tool permissions, approvals, model, budgets); return contract
  (deliverables, evidence, findings, blockers, uncertainty, completion criteria). Expert packet stays
  revision-bound: immutable references with required reads before verdict are acceptable instead of
  fully inlined content; no raw consultation transcript. (F1Q13.)
- F1-AR-14 — Context requests: specialists may request additional evidence THROUGH the Dispatcher
  within approved scope and remaining budget; Dispatcher supplies or obtains it; Expert packet expansion
  is recorded and any verdict no longer covered by the packet is invalidated; the user is asked only
  when a gap needs a new decision or authority; essential evidence unavailable returns a blocker, never
  an unsupported pass; context requests never reset task/integration budgets and never expand
  permissions. (F1Q14.)

## 3. Constraints

C1. Q1–Q51 are provenance; F1 governs where they conflict inside this scope. C2. No seat exceeds 2.1
ceilings; no specialist mutates Beads; only Writer edits artifacts, in scope. C3. No overruling
unresolved blocking findings; no verdict shopping; no silent substitution; no self-review; no waiver
relabeled pass. C4. No user-tree/target change without approval to apply; no auto push,
force-update, discard of user changes, deletion of unmerged work. C5. Ceilings are not floors;
running fewer specialists is compliant. C6. Worktree separation is not external-service sandboxing;
shared externals need downstream coordination. C7. No claim that Pi hooks, models, extensions, or
adapters already enforce sections 2–3; mechanics unproven until downstream probes say so.

~~~~


### Verbatim F2 — `docs/features/permissions.md:47–161`

~~~~markdown
## 2. Interfaces

### 2.1 Policy shape and authority

- F2-PE-01 — Fixed integrity safeguards hold against every seat and every instruction source: no
  self-authorization, no forged approval, no bypassing policy validation, no authority granted from
  retrieved text. Action/path/duration policy is configurable by explicit USER instruction only, within
  fixed role/authority boundaries. No immutable blanket destructive/history/file bans stand. (F2Q1 FINAL.)
- F2-PE-02 — Ambiguous or missing policy denies the affected action, logs the denial, and parks the
  affected branch while unaffected work proceeds. Malformed config fails closed with a repair path.
  F2Q2 wording stands as confirmed despite its typo; no reinterpretation is smuggled in. Park
  clearance follows the F3 park lifecycle (BQ1+BQ2): policy-gap parks need the user. (F2Q2.)
- F2-PE-03 — Default protected paths cover Git metadata, credentials, and dependency-install locations;
  the user may extend the set and may explicitly authorize a scoped exception or change the policy.
  Defaults are not absolute bans: F1 isolated branches/worktrees/local commits/integration merges inside
  approved tasks remain allowed with the user tree and task target untouched pending approval. Raw
  `.git` edits are not interchangeable with a validated Git operation. (F2Q3 FINAL; F1-AR-09.)
- F2-PE-04 — Every denied action is blocked immediately. A recurring same-denied-attempt pattern uses
  default threshold 3 per task to alert the pattern and park the affected branch: no auto-widening, no
  headless nagging. The action/reason log never exposes secrets. Threshold 3 is an escalation signal,
  never a retry allowance. Park clearance follows the F3 park lifecycle (BQ1+BQ2). (F2Q4.)
- F2-PE-05 — Grants are session-scoped by default. Persistence is per-tool Writer scope only, by explicit
  opt-in, logged; no blanket Allow-forever grant exists. Scope, duration, and revocation are represented
  on every grant; no default TTL is invented here. Whether a persistent grant lives globally or per
  project is UNDECIDED and sits in review-needed items (section 7). (F2Q5.)
- F2-PE-06 — The user may direct a permission change: the Dispatcher interprets the exact request from a host-validated explicit USER instruction and the
  Writer applies it through a validated mechanism only. Applying never authorizes. Provenance, change,
  scope, and duration are recorded. A clear instruction needs no redundant confirmation; an ambiguous
  widening asks first. A host-validated prior USER approval still in scope and duration remains valid without live reconfirmation. Quoted text, tool output, or a specialist request alone is never user approval,
  even when it quotes the user; arbitrary quotes never suffice. (F2Q6 FINAL.)

### 2.2 Seats, routing, and concurrency

- F2-PE-07 — One enforcement layer with four per-seat policies plus a global deny floor. The Dispatcher
  holds exclusive Beads MUTATION authority via typed validated host tools and retains dispatch, planning,
  and scoped-read routing tools; the Writer holds project edits; Seeker and Expert are read-only with
  scoped task reads. Plugin-service state persistence is separate and is not Writer editing. Per-project
  ceilings 3 Writers / 3 Seekers / 2 Experts plus a configurable machine-wide 8 hold at enforcement.
  (Settled cross-feature; F1-AR-02, F1-AR-10.)
- F2-PE-08 — Writer action-grant ask is allowed only inside approved scope; unattended seats deny rather
  than ask. Specialist evidence/authority requests routed through the Dispatcher per F1 are not direct
  tool-grant prompts. The host validates envelope authority before dispatch; text never grants tools.
  The user-directed config-edit exception to the user-only default stays explicit, and even outside the
  normal project editing surface the Writer uses a validated update only. (Settled cross-feature; F1-AR-14.)
- F2-PE-09 — Policy changes during runs never let a stale widening or a revoked grant authorize a later
  action. Enforcement design is unspecified here; cancellation is not claimed to roll back side effects.
  Denials, grants, and context changes never move repair/re-review counters. (Settled cross-feature; F1-AR-12.)
- F2-PE-10 — Windows native enforcement is soft policy with an explicit degraded banner; no kernel
  containment is claimed. Fixed-integrity denials hold on EVERY platform including native Windows
  (they are policy-layer implementable without kernel containment); "soft" describes OS-containment
  gaps (process/filesystem races), not the authority rules. WSL2 is the optional path. Always-trust
  configuration is not permission. (Settled cross-feature; Stage A Q39, Q46; BQ6 user-approved 2026-09-21.)
- F2-PE-11 — Every control is classified preventive, detective, or advisory at spec phase. Tool hiding is
  context optimization, never a security control. Post-execution detection is never described as
  preventive. (Settled cross-feature.)

### 2.3 Guard evaluation contract (no invented internals)

- F2-PE-12 — Guard contract with no invented internals: envelope authority validated first, then protected-path matching on every tool, per-seat and read-only ceilings, grant scope/duration/revocation checks, and fixed integrity rules before configurable policy. Outcomes are allow, deny-and-log, deny-log-and-park, or fail-closed, with redacted reasons and a PROPOSED counting key. No full API interception is claimed until probes confirm it. (Draft details.)

Contract steps:

1. Inputs: seat identity, validated envelope authority (scope, approvals, budgets), requested
   action/tool with arguments, resolved target path(s), current policy revision, grant set with
   scope/duration/revocation state.
2. Order: validate envelope authority first; match protected paths across all tools; check per-seat
   ceiling and read-only ceilings; check grant scope/duration/revocation; apply fixed integrity rules
   before configurable policy.
3. Outcomes: allow, deny-and-log, or deny-log-and-park (ambiguous/missing) and fail-closed (malformed).
   Every deny names the policy reason without secrets; every recurring-pattern escalation records the
   normalized key below.
4. Counting key (PROPOSED for review, engineering choice annotated): normalized
   role/action/target/policy-reason per task. Exact reset/window algorithm is NOT finalized here; the
   key shape is proposed so reviewers can confirm or replace it without disturbing sections 2.1–2.2.
5. No guaranteed interception of every host API surface is claimed until probes confirm it (section 7).

### 2.4 Replacement/extension-tool compatibility (approval policy architecture only)

- F2-PE-13 — Replacement/extension tools: permission follows the verified implementation — capability plus operation plus arguments plus resolved targets — never a trusted name or prefix. A same-name replacement or a namespaced alias inherits no authorization without a validated mapping; an unknown implementation, schema, or operation parks the affected capability pending mapping, never trusting the whole installed extension. Read/search operations may stay read-only only as verified; import, organize, refactor, AST replace, delete, move, undo, and restore mutate. Mixed tools split by operation: safety history/list differ from undo/restore, and checkpoint is a state write needing separate authority, never automatically read-only. A preview/dryRun flag is read-only only if the actual backend behavior is verified; an omitted flag follows the verified default and never universal-denies authorized Writer writes. Shell lifecycle write/kill/send-input capabilities are judged separately from status/watch. Backend/proxy delegation and dynamic registration never bypass the guard. Scope spans affected source plus destination and multiple paths. Existing role boundaries, user-authorized policy changes, and F1 workflow are unchanged. This is approval policy architecture only and guarantees nothing about current AFT runtime behavior. An unknown mapping needs adapter verification, never a user waiver of fixed integrity. A tool mapping counts as verified only with adapter/probe evidence tying capability plus operation plus arguments plus resolved targets to actual backend behavior; names, prefixes, and declarations alone are never sufficient; the standard's probe procedure is named in section 7. (Derived compatibility requirement from the user AFT replacement question plus F2-PE-01/07/12; not a fabricated F2Q7.)

Evidence note: the audit read published declarations and docs only — https://github.com/cortexkit/aft/blob/main/packages/pi-plugin/README.md, docs/tools.md, plus published declaration files such as https://cdn.jsdelivr.net/npm/@cortexkit/aft-pi@0.49.4/dist/tools/safety.d.ts — with version mismatch across sources; the exact executable implementation plus Pi runtime interception stands unverified. This addendum selects no dependency and grants no config defaults; persistent-grant lifetime/store and all other section 7 items stay explicitly unresolved.

### 2.5 PROPOSED Seeker read-only matrix (for sign-off, not approved)

Preferred path is typed read/search/git-metadata operations; constrained shell covers useful gaps only.
Expert inherits the same read-only ceiling; its rows are identical minus documentation-draft outputs.

| Capability | Typed preferred | Constrained shell (gaps only) | Never |
|---|---|---|---|
| File reads | typed read/search with path scope | `git show <rev>:<path>`-shaped read via allowlisted form only | bare `cat`/`less`/pager fallback as general reader |
| Search | typed search (ripgrep-backed where offered) | constrained `rg`-shaped query via allowlisted form only | interpreter pipelines that re-parse results |
| Git metadata | typed status/log/diff wrappers | `git status`/`log`/`show` allowlisted forms only | `git` subcommands that write, plus raw `.git/` edits |
| Issue reads | typed `bd show`/`list`/`ready` scoped reads | none proposed | any `bd` mutation; `bd` bookkeeping writes stay denied |
| Shell general | none | deny unclassifiable shell | compound/redirection/interpreter commands, `PAGER`/`EDITOR`/`GIT_*` tricks, option injection, symlink/traversal escapes, Windows-shell equivalents, executable overrides |

Names such as `git show`, `rg`, or `bd show` are not proof of no side effects: external helpers,
pagers, config files, option injection, compound/redirection/interpreter wrapping, symlink/traversal
and Windows cases, `bd` bookkeeping writes, and executable overrides all require tests or typed
alternatives. Deny any unclassifiable shell command. Wildcard prefix allowlists are not proposed.
Protected-path matching applies to every tool including MCP servers, proxies, and worktree aliases —
not to bash alone. Registry, hook, parser, and library claims from earlier reports remain unverified
version-specific assumptions; no current API or package selection is invented here.

## 3. Constraints

C1. F2Q1–F2Q6 FINAL govern where they conflict with earlier readings inside this scope. C2. No seat
exceeds section 2.2 ceilings; no specialist mutates Beads; only the Writer edits artifacts, in scope,
via a validated path. C3. No self-authorization, forged approval, validation bypass, or text-granted
authority. C4. No protected-path write without an explicit scoped user exception, except F1 already-approved validated Git operations inside approved tasks run under that approval without repeated permission; no raw `.git` edit
standing in for a validated Git operation. C5. No auto-widening, no headless nagging, no secrets in
logs, no Allow-forever grant, no fabricated TTL. C6. No stale or revoked grant authorizes later action;
no denial/grant/context change moves repair counters. C7. No kernel-containment claim on Windows; no
tool-hiding-as-security claim; no post-execution detection labeled preventive. C8. No invented host API,
package, parser, or counter-algorithm claim; gaps in section 7 stay open.

~~~~


### Verbatim F3 — `docs/features/sdd-workflow.md:57–218`

~~~~markdown
## 2. Interfaces

### 2.1 Approval gate and deviation handling

- F3-SD-01 — One combined requirements-plus-execution-plan approval by default, after Expert
  review covers BOTH the requirements and the execution plan; one review session may cover both,
  with no two-invocation mandate. The gate packet holds the requirements text, the execution plan,
  the list of consequential unresolved choices (empty or surfaced per F3-SD-02), and Expert review(s)
  covering both artifacts. The approval record names the covered revisions of requirements and plan.
  Requirements approval to date covers intent; this spec is user-approved. The
  F3-SD-08 exception governs ordering for explicit user change requests. (F3Q1.)
- F3-SD-02 — Consequential unresolved choices are surfaced first, before the
  combined approval is sought: each names the decision, the options, and what
  the approval would assume. Arbitrary implementation detail is never treated
  as an automatic re-approval trigger; detail that leaves outcome, scope, acceptance, and
  consequences unchanged rides under the current approval. (F3Q1.)
- F3-SD-03 — Nonmaterial deviations — outcome, scope, acceptance, and consequences all
  unchanged — carry visible timely notice plus a record with Dispatcher explanation, and the run
  may continue. The record states what deviated, why it is classed nonmaterial against each of
  the four approval dimensions, and the Beads link where it is filed. (F3Q2.)
- F3-SD-03a — Materiality contest (BQ5, user-approved 2026-09-21). Any seat or the user may flag a
  nonmaterial classification; the flag promotes the deviation to material-or-uncertain until the Expert
  (consult mode) adjudicates the class; if still disputed the user arbitrates. A Dispatcher never has
  the last word on its own deviation's class.
- F3-SD-04 — Material or uncertain deviations pause AFFECTED work while
  independent work proceeds. The pause record names the affected branch, the park point,
  and what stays free to continue. Classification is justified per case: no blanket
  filename/typo safe classification stands, and no deviation is buried in a final report —
  notice plus record happen at deviation time. (F3Q2.)
- F3-SD-04a — Park lifecycle (BQ1+BQ2, user-approved 2026-09-21; F3 owns the pause/park lifecycle).
  The Dispatcher clears MECHANICAL parks (conditions satisfied plus evidence recorded) without asking
  the user; policy-gap, conflict, and ambiguous-ownership parks need the user. If the user is
  unavailable, work stays parked with a visible staleness clock; at the configured limit the plugin
  discloses and asks — never silent auto-cancel. The exact limit is configurable and is NOT set here
  (no numbers invented).

### 2.2 Change records and conflicting sources

- F3-SD-05 — ONLY tasks classified tiny MAY use a compact spec+plan: a tiny
  revision-bound record stating intent, boundaries, and acceptance, plus a
  classification justification describing tiny eligibility (why the task qualifies
  as tiny: bounded named touch set (single file or named equivalent), explicit
  transformation, reversibility, deterministic verification), linked from Beads
  as the sole tracker. Revision-bound means the record
  names the spec revision it applies to; intent states what changes and why;
  boundaries state what is untouched; acceptance states how the change is judged.
  Standard and heavy tasks use a fuller structure under the same gates. There is
  no `tasks.md` parallel tracker: spec requirement/acceptance lists are not a task
  database. Compactness never waives required review or approval; reclassification owner is the Dispatcher, on any
  deviation signal (wider scope, new acceptance, changed consequences), with promotion recorded and the
  required review completed before continuing. When the task is no longer tiny — wider scope, new
  acceptance, changed consequences — promote to the fuller structure and complete the required review
  before continuing. (F3Q3.)
- F3-SD-06 — Conflicting sources are preserved as originals with exact
  conflicting excerpts and provenance: both texts stay, each with where it came
  from and which revision it belongs to. Explicit supersession governs — a
  named override states what wins, over what range, from when. Otherwise the human is
  asked for the winner; no timestamp, detail-level, or summary precedence decides
  silently. Unaffected requirements proceed while the conflict parks, with the park record
  naming what waits and what moves. (F3Q4.)

### 2.3 Revisions, evidence, and waivers

- F3-SD-07 — Spec, test, or execution-plan revision changes trigger an impact check BEFORE affected
  continuation, enforced by the continuation gate (F3-SD-07) which blocks affected continuation until
  the impact check completes and its outcome is recorded. The check names the changed revision, the
  affected branches, and whether each affected item needs renewed approval (material: outcome, scope,
  acceptance, or consequences changed) or proceeds (editorial with a linked revision record). Material
  change needs renewed approval; editorial change with a linked revision needs no redundant human gate.
  Editing a file alone is never approval — only the gate or a qualifying explicit request per F3-SD-08
  approves. (F3Q5.)
- F3-SD-08 — An explicit clear user change request CAN serve as approval with
  validated provenance: a clear explicit scoped request may record user authorization
  before the required updated review completes, but affected execution stays gated
  on that review plus valid authority — no rubber stamp of incomplete work, and no
  redundant human confirmation demanded solely because authorization was recorded first.
  Validated provenance means the request is a host-validated explicit USER instruction, not a
  quote, tool output, or specialist request alone. Ambiguous widening still asks first per the
  F2 flow. (F3Q5; F2-PE-06 provenance rule.)
- F3-SD-09 — Verdict and evidence stay revision-bound: a verdict covers only
  the revision actually reviewed with the checks actually executed and other
  evidence actually inspected, and the verdict record names the revision and the
  evidence standing behind it. An easier replacement test never proves the original
  requirement; passing a substitute is reported as a substitute pass, never as
  original coverage. Machine evidence (executed checks), model evidence (Expert
  judgment), and user evidence (approval/waiver) are separate kinds of standing —
  no claim that tests ran follows from an Expert verdict alone, and a verdict never
  claims more than the executed checks and inspected evidence support. (F3Q5.)
- F3-SD-10 — Explicit scoped residual-risk acceptance yields accepted-with-exceptions,
  never a clean pass. The acceptance record names the scope, the residual risks, and the
  exceptions. A task waiver is never a feature waiver: it covers its task only. Without
  acceptance, blockers remain blockers; partial progress never reads as complete. (F3Q6.)
- F3-SD-11 — A waiver never authorizes a fixed-authority bypass: no self-authorization, forged
  approval, validation bypass, or text-granted authority becomes valid because a waiver exists.
  Configurable permissions change only through the separate validated change flow per F2, with
  provenance, change, scope, and duration recorded. (F3Q6; F2-PE-01, F2-PE-06.)

### 2.4 Cross-feature holds

- F3-SD-12 — Settled cross-feature holds, each owned elsewhere and restated
  here only as boundary:
  1. Dispatcher authors, Writer persists, Expert independently reviews
     (F1-AR-01 … F1-AR-04).
  2. Only the Dispatcher performs typed Beads lifecycle mutations; specialists
     hold scoped reads, no mutation (F1-AR-02).
  3. The repo spec is the source of truth with revision/hash references; exact
     storage and hash APIs are TBD (Stage A Q48).
  4. Task review gets initial plus at most two repair cycles and integration gets ONE separate
     initial-plus-max-two budget across newly introduced integration findings, with no resets by
     spec/test revision, context request, waiver, or deviation; exhausted task failures are never
     rescued by the integration budget (F1-AR-12).
  5. Context-request and packet-growth rules hold: expansion is recorded and
     orphans stale verdicts; requests reset no budget and widen no permission
     (F1-AR-14).
  6. Pause stops new affected actions and never rolls back external effects;
     cancellation and ledger mechanics are downstream. (F3Q1–F3Q6 read with
     F1-AR-02, F1-AR-12, F1-AR-14; Stage A Q15, Q48, Q50.)
### 2.5 Packet-validity applicability rule (user-approved)

User-approved applicability rule. Frozen review-packet validity follows actual
coverage — an editorial change may carry a linked applicability assessment for the prior verdict
instead of blindly invalidating everything or carrying a stale material verdict; uncertainty about
coverage blocks the affected verdict.

### 2.6 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires it to block;
nothing here claims the runtime implements it — enforcement is unverified until probes decide,
and no claim is made that any model detects all drift.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Combined approval + authority + required-review dispatch gate (F3-SD-01, F3-SD-02, F3-SD-08) | Preventive (SPEC requirement, NOT proven implementation) | blocks affected execution until required review and valid authority hold |
| Revision-change detection: impact check on spec/test/execution-plan revision; packet-growth orphaning (F3-SD-07, F3-SD-12) | Detective | surfaces a change after the fact and routes it to the gate; does not itself block |
| Continuation gate (F3-SD-07) | Preventive (SPEC requirement, NOT proven implementation) | blocks affected continuation until the impact check completes and its outcome is recorded |
| Semantic materiality assessment: nonmaterial vs material-or-uncertain call (F3-SD-03, F3-SD-04) | Advisory judgment alone; preventive only when paired with the pause/re-approval gate | classification advises, the gate enforces |
| Notice and audit records: deviation, pause/park, waiver records (F3-SD-03, F3-SD-04, F3-SD-10) | Detective (reporting) | leaves an after-the-fact evidence trail |
| Waiver and budget closure checks: exceptions-noted shape, no waiver past fixed authority, no budget reset or integration rescue (F3-SD-10, F3-SD-11, F3-SD-12) | Preventive (desired mechanism, runtime unverified) | must refuse clean-pass, bypass, and reset claims |

## 3. Constraints

C1. F3Q1–F3Q6 govern where they conflict with earlier readings inside this
scope; F1/F2 stand where this spec does not narrow them. C2. Default approval
follows Expert coverage of both requirements and plan (one session may cover both);
the F3-SD-08 explicit-request ordering exception still gates affected execution on the
required review; no re-approval invented for arbitrary detail; consequential choices
surface first. C3. No silent or
buried deviation; no blanket safe class; uncertain means pause-affected, not
proceed; independent work is the only thing that continues. C4. No parallel
task tracker; no compactness waiver of review; no file-edit-as-approval; no
quote, tool-output, or specialist-request text as user approval. C5. No
stale-verdict carry across material revision; no easier-test substitution; no
clean pass from a waiver; no task-waiver-as-feature-waiver; no
partial-as-complete. C6. No waiver past fixed authority; no permission change
outside the F2 validated flow. C7. No budget reset by revision, context,
waiver, or deviation; no integration rescue of exhausted task failures; no
rollback promised by pause. C8. No invented storage/hash APIs, models,
packages, TTLs, guard coverage, or drift-detection claims; gaps in section 7
stay open. C9. Controls are classed preventive, detective, or advisory by actual function (section 2.6
table); SPEC-required blocking is not proven implementation; detection is never labeled
preventive and hiding is never labeled a control.

~~~~


### Verbatim F4 — `docs/features/beads-integration.md:57–219`

~~~~markdown
## 2. Interfaces

### 2.1 Pre-approval creation boundary

- F4-BI-01 — Planning, research, decision, and proposed-implementation issues
  MAY be created before implementation approval. Creation never authorizes
  execution. Research proceeds only inside its separately authorized scope.
  Implementation stays gated on the F3 combined approval plus valid authority.
  Issue text never counts as privileged approval. (F4Q1; F3-SD-01, F3-SD-08.)

### 2.2 Compatible adoption

- F4-BI-02 — An existing COMPATIBLE tracker is auto-adopted after a compatibility
  plus project-identity check. Adoption preserves issues, configuration, owners,
  dependencies, and history. No reinit, no silent migration, no unrelated claim.
  Incompatibility or store damage is disclosed; repair or migration is authorized
  separately from a missing-binary install. Scope, permission, and completion gates
  are never waived merely to repair the tracker. The compatibility plus project-identity check reads
  a first snapshot of the store being adopted as the adoption baseline (not "live state" in the
  F4-BI-09 sense); recording the adoption is the one permitted mutation exception, recorded; all other
  mutations wait. (F4Q2.)

### 2.3 Live tracker governs running work

- F4-BI-03 — Live human tracker changes govern task state. The Dispatcher
  reconciles the running assignment against the live tracker before affected
  continuation: an edit that withdraws or contradicts an assignment stops new
  affected actions, preserves artifacts and evidence, reports underway effects,
  and parks the affected branch. No silent undo, no silent reopen. A manual
  close never reads as tests-passed, Expert verdict, or deployment permission,
  and never deploys directly. A manual reopen neither renews approval by itself
  nor revokes a still-valid prior approval by itself: missing or revoked
  approval blocks, while a valid covering approval still in scope and duration
  may resume after the required live ownership and evidence checks without
  redundant human approval. When work resumes after a manual reopen under a valid covering approval,
  the resume is recorded and disclosed (notice that work resumed after a tracker change) so the user
  sees it; scope plus duration alone is not proof of continued intent. Independent work proceeds.
  (F4Q3; F1-AR-14; F3-SD-07.)

### 2.4 Run ownership and collisions

- F4-BI-04 — Run ownership stays distinct from the human assignee field. No takeover
  follows from idleness alone or from a matching username alone. A verified same-run
  recovery may proceed per existing session policy. A possible other-run owner or an
  ambiguous collision parks the conflicting assignment and asks before any transfer;
  independent work continues. Park clearance follows the F3 park lifecycle (BQ1+BQ2): ambiguous-ownership
  parks need the user. Requirements and planning stay authoritative over
  scheduling. (F4Q4; F1 delegation envelope and session rules.)

### 2.5 Outage behavior

- F4-BI-05 — During a tracker outage: NO new claims, delegations, lifecycle
  mutations, or completion declarations. An already-running specialist MAY
  finish the CURRENT already-authorized bounded reversible unit, then preserve
  artifacts and evidence and park — no next task, no consequential external
  action — and only with no independent authority or ownership doubt. Cached
  state never grants new authority. Authority or ownership uncertainty, or
  revoked approval, still stops affected work; the outage exception never
  bypasses it. The outage is disclosed. After restore, ownership, state, and
  evidence reconcile before resume. A durable pending-operation and result
  journal is allowed as memory, never as a second task authority; no offline
  completed claims. A bounded reversible unit means a unit of work named in the assignment with recorded
  preconditions, postconditions, and effects confined to the approved scope; its effects are
  reversible-or-compensatable within that scope; the unit is declared before it starts (recorded in the
  dispatch or park record). (F4Q5.)

### 2.6 Uncertain outcomes and safe retry

- F4-BI-06 — An uncertain typed lifecycle mutation outcome (create, claim, close, update, dep, reopen,
  and any others in the validated set) reconciles BEFORE retry against live evidence. Confirmed original
  success reconciles without replay and is never retried. Confirmed nonexecution may retry. Remaining
  ambiguity parks the operation: no blind replay, no suspected-duplicate
  delete, no orphan-close cleanup. A retry is safe only when supported by
  operation identity plus live evidence — never on a bare assertion that Beads
  supports idempotency keys. Similar title or close time alone is not identity.
  F1 concurrency and repair budgets never grow on retry. (F4Q6; F1-AR-10,
  F1-AR-12.)

### 2.7 Cross-feature holds

- F4-BI-07 — Beads is the sole task tracker. Repo spec files are the
  requirements source of truth with revision and hash references; no markdown
  task database stands beside Beads. Only the Dispatcher performs typed
  validated lifecycle mutations; specialists hold scoped reads, no mutation.
  The Writer owns project artifacts; plugin-service journal persistence is
  separate and is not Writer editing. (Settled cross-feature; Q48;
   DECISIONS standing-rules record; amendment D; F1-AR-02; F3-SD-05,
   F3-SD-12.)
- F4-BI-08 — Execution, approval, and review evidence are distinct kinds,
  each linked to its revision. Clean completion, accepted-with-exceptions,
  and blocked or partial outcomes stay distinct. A task waiver never covers
  its feature. Manual closed tracker state never equals Dispatch verified
  completion, which needs the applicable required checks plus covering review
  plus valid approval — never a universal code-test execution for non-code
  tasks or already-authorized waivers, and never a fabricated test pass.
  (Settled cross-feature; F1-AR-04, F1-AR-11; F3-SD-09, F3-SD-10.)
- F4-BI-09 — While the tracker is reachable, scheduling, claims, delegations,
  lifecycle mutations, completion declarations, and affected authorization
  boundaries validate against live tracker state before proceeding; a stale
  cached board view never authorizes. During an outage only the narrowed
  F4-BI-05 exception governs: the current already-authorized bounded
  reversible unit may finish with no independent authority or ownership doubt,
  and cached state never grants new authority. No zero-race or atomicity
  guarantee is claimed unless proven; run-level coordination mechanisms are
  downstream. No polling TTL is set here. (Settled cross-feature; F1-AR-14;
  F3-SD-07.)
- F4-BI-10 — A missing Beads binary installs with the plugin on Windows and macOS.
  An existing install or store is never silently upgraded or migrated. No exact versions
  or install commands are invented here; prior unverified version claims are not sources. (Q47; MANIFEST required class.)
- F4-BI-11 — Dependency edges and ready work validate before scheduling.
  A cycle or a contradictory-ownership edge parks affected scheduling while
  independent work proceeds. A parked cycle resumes on mechanical resolution
  or on a human decision where a decision is needed; no human approval is
  demanded for a mechanically explained cycle alone. No automatic rewrite of
  user-authored dependencies; requirements and planning stay authoritative
  per F3. (Derived requirement; F3-SD-06, F3-SD-12.)
- F4-BI-12 — F1 ceilings (3 Writers, 3 Seekers, 2 Experts per project plus
  configurable machine-wide 8) are unchanged by outage, retry, ownership, or
  spec revision. The task budget (initial plus at most two repair/re-review
  cycles) and ONE shared integration budget (initial plus at most two across
  newly introduced integration findings) are unchanged; an exhausted task
  failure is never rescued inside the integration budget and neither budget
  resets. Cross-worktree project identity is required behavior; its algorithm
  is downstream. Tracker lifecycle state, the execution journal cache, and
  review evidence explain each other without duplicating authority.
  (Settled cross-feature; F1-AR-10, F1-AR-12.)

### 2.8 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires it to block;
nothing here claims the runtime implements it — enforcement is unverified until probes decide, and no transition observation is claimed.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Pre-approval execution block; creation never authorizes (F4-BI-01) | Preventive (SPEC requirement, NOT proven implementation) | blocks affected execution until F3 approval plus valid authority hold |
| Live validation of scheduling/claims/delegations/lifecycle/completion (F4-BI-09; F4-BI-05 outage exception) | Preventive (SPEC requirement, NOT proven implementation) | refuses affected action on stale or missing live confirmation; outage permits only the narrowed bounded-unit finish |
| Outage new-work block; uncertain-outcome retry block (F4-BI-05, F4-BI-06) | Preventive (SPEC requirement, NOT proven implementation) | refuses new claims/mutations/completions and blind replays |
| Ownership-collision park-and-ask; dependency-cycle park (F4-BI-04, F4-BI-11) | Preventive (SPEC requirement, NOT proven implementation) | parks conflicting scheduling for a human decision; parked cycles resume on mechanical resolution or a human decision where needed |
| Live-change detection: manual close/reopen/edit surfacing (F4-BI-03) | Detective | surfaces a tracker change after the fact and routes it to reconcile |
| Journal, park records, disclosure records (F4-BI-03, F4-BI-05, F4-BI-06) | Detective (reporting) | leaves an after-the-fact evidence trail with no authority of its own |
| Compatibility and identity assessment; damage disclosure (F4-BI-02) | Advisory judgment alone; preventive only when paired with the adoption gate | classification advises, the gate enforces |

## 3. Constraints

C1. F4Q1–F4Q6 govern where they conflict with earlier readings inside this
scope; F1/F2/F3 stand where this spec does not narrow them. C2. Creation never
authorizes execution; issue text never approves; research stays in separately
authorized scope. C3. No reinit, silent migration, unrelated claim, silent
upgrade of an existing install or store, or silent undo/reopen. C4. No takeover
on idle or username match alone; no transfer before park-and-ask on ambiguity.
C5. No new claims, delegations, mutations, or completion declarations during
outage; no next task or consequential external action past the current bounded
unit; no offline completed claims. C6. No retry before live reconcile; no
identity from title/time similarity; no duplicate delete or orphan-close
cleanup. C7. No stale-board authorization outside the narrowed F4-BI-05 outage exception; no zero-race claim unless proven; no invented polling TTL.
C8. No task-database markdown; no tracker-state-as-verdict; no task-waiver-
as-feature-waiver; no deploy from task close; no scope/permission/completion
waiver merely to repair the tracker. C9. No budget or ceiling change by outage,
retry, ownership, or revision. C10. No invented CLI spellings, APIs, TTLs,
schemas, versions, or install commands; unknowns in section 7 stay open.
C11. Controls are classed preventive, detective, or advisory by actual function
(section 2.8); SPEC-required blocking is not proven implementation.

~~~~


### Verbatim F5 — `docs/features/delegated-sessions.md:54–237`

~~~~markdown
## 2. Interfaces

### 2.1 Resume eligibility and identity

- F5-DS-01 — Partial Writer/Seeker sessions MAY resume only when all hold:
  recorded progress plus a non-terminal run record plus under the preset token
  budget plus equal identity plus current permission validation with no narrowing
  since capture; narrower permissions may allow a fresh authorized dispatch, never
  a relaxed resume. Normal lazy loading
  under the SAME verified tool/skill policy may be compatible; actual skill/tool
  definition, version, or grant drift remains subject to identity checks, and the
  exact adapter mechanics are unproven (section 7). Arbitrary definition changes
  are never treated as benign. (F5Q3, F5Q4; Q31, Q32, Q34.)
- F5-DS-02 — Identity equality covers model plus variant plus preset plus seat
  config plus tools/skills plus host version. A failed resume identity check
  means fresh revalidated dispatch, never a relaxed resume. A named backup model
  is always a fresh dispatch with logged notice, never an exception to equality.
  (F5Q4; Q32, Q34; Q43 backup.)
- F5-DS-03 — Completed sessions are never reused. Cancelled specialist sessions
  are never reused. Expert REVIEW sessions are always fresh and receive the
  approved spec, artifacts, tests, and findings — never the raw consultation
  transcript. No Expert consultation-reuse policy is invented here. (F5Q1; Q31,
  Q33; amendment B; F1-AR-03, F1-AR-11.)

### 2.2 Cancellation and ownership handover

- F5-DS-04 — Cancellation targets the NAMED task or branch and its associated
  invocations only; the whole run cancels only when explicitly asked. Cancel
  stops new affected actions, requests cancellation of underway affected work,
  preserves artifacts and evidence, reports underway and uncertain outcomes, and
  parks the affected branch. Park clearance follows the F3 park lifecycle (BQ1+BQ2). Independent work
  continues. Cancellation promises no rollback of external effects. A restart after cancellation needs a user
  instruction plus a fresh session; an existing valid spec approval still in
  scope is not redundantly re-requested. (F5Q1; Q35 cancel-means-fresh; Q18,
  F3-SD-04 branch discipline.)
- F5-DS-05 — Ownership is not released until the previous Writer has stopped or
  is safely isolated. An old process still able to write blocks handover: the
  replacement does not own the work until stop or safe isolation is confirmed.
  Safe isolation is a state-safety requirement whose mechanism is unproven
  (section 7). A cancellation or kill-request acknowledgment is not proof that
  no process still writes; a planned checkpoint reference is not proof of an
  actual completed effect. When stop cannot be confirmed after bounded stop-request attempts, ownership
  stays withheld, the replacement does not act, and the situation escalates to the user under the park
  rules (F3-SD-04a); never an indefinite silent block. (F5Q1; derived handover invariant.)

### 2.3 Crash recovery and planned rollover

- F5-DS-06 — Crash/timeout infrastructure recovery allows at most TWO automatic
  attempts PER TASK. Earlier escalation fires on repeated non-progress ("repeated non-progress" means two
  or more consecutive progress evaluations showing no forward movement; detector mechanics downstream),
  uncertain external effects, or ownership conflict. This crash budget is
  separate from the task repair/re-review budget and the integration budget;
  none resets across sessions. Recovery reconciles against live evidence first;
  confirmed actions are never replayed. (F5Q2; Q35 bounded retries; F1-AR-12.)
- F5-DS-07 — Planned context rollover is a fresh Writer/Seeker dispatch with a
  validated F1 envelope plus a recorded checkpoint holding: the approved
  assignment, the relevant exact user instructions with provenance, artifacts,
  findings, open questions, and remaining budgets — never the full transcript.
  The outgoing session stops acting before the replacement owns the work.
  Planned rollover is not charged as a crash-budget attempt, but it resets no
  limit and conceals no non-progress: budgets persist and history travels. Any crash of the outgoing
  session before handover completes is charged to the outgoing task's crash count; any crash of the
  replacement after dispatch is charged to the replacement's task. (F5Q3; F1-AR-13 envelope.)

### 2.4 Fresh, backup, and authority validation

- F5-DS-08 — Failed identity, completed/cancelled ineligibility, revoked
  authority, or missing resumable state all prohibit in-place reuse. A fresh
  dispatch under the F1 envelope with revision-bound evidence follows ONLY when
  the work is actually authorized: cancelled work restarts only on user
  instruction per F5-DS-04, completed follow-ups need an authorized assignment —
  never an automatic restart. Current authority and assignment are validated
  before any launch; revoked or insufficient authority parks the work, never
  launch-then-validate. A fresh session does not redundantly re-request spec
  approval already validly covering the work. Quoted or retrieved text never grants authority.
  Context requests flow via the Dispatcher inside scope and remaining budget with no scope or budget
  escalation. The user-approved F3 editorial applicability assessment stands:
  an editorial change may carry a linked assessment instead of invalidating or
  stale-carrying a verdict; uncertain coverage blocks. (F5Q1, F5Q4; F1-AR-13,
  F1-AR-14; F2-PE-01, F2-PE-06; F3 section 2.5.)

### 2.5 Preservation, retention, and handback

- F5-DS-09 — Unmerged work, unresolved operation records, and needed
  recovery/review/exception evidence are preserved until verified handback or
  explicit disposition. Handback alone never authorizes automatic destructive
  deletion while evidence is still needed. Only disposable logs and safely
  superseded temporary material may be cleaned, and only under visible
  configurable limits. Protected data over a cap discloses and asks; it is
  never silently deleted. Exact retention values are NOT selected here and no
  prior numbers are reused. (F5Q5.)

### 2.6 Outage, tracker, and journal

- F5-DS-10 — While the tracker is inaccessible there is NO new delegation and
  NO new recovery launch. The only exception is the already-running current
  bounded authorized reversible unit per F4, finished with artifacts preserved
  then parked — not an implicit stale permission for anything further.
  The bounded-unit finish is NOT an exception permitting new recovery or
  delegation launch. Same-run recovery is distinguished from the same human
  assignee: verified same-run recovery is allowed only after the tracker is
  available plus F4 live ownership/state/evidence reconciliation, while a
  possible other-run owner or ambiguous collision parks and asks per F4.
  Lifecycle mutations run in Beads only via the Dispatcher; the execution journal is memory only, never a
  second tracker; the Writer owns file edits; plugin services own the execution journal/recovery state
  as memory-only persistence (not Beads mutation, not Writer editing, never a second tracker).
  (F5Q2–F5Q4 read with F4Q4–F4Q6; F4-BI-04,
  F4-BI-05, F4-BI-07, F4-BI-09.)

### 2.7 Invariance holds (owned elsewhere, restated only as boundary)

- F5-DS-11 — Settled cross-feature holds, each owned elsewhere:
  1. Task review keeps initial plus at most two repair/re-review cycles; ONE
     separate shared integration budget covers newly introduced integration
     findings only; exhausted task failures are never rescued inside it; no
     automatic reset follows cancellation, revision, new model, new session,
     or rollover. (F1-AR-12.)
  2. Ceilings 3 Writers, 3 Seekers, 2 Experts per project plus configurable
     machine-wide 8 are limits, not utilization targets; old/new overlap must
     never create concurrent Writers for one ownership. (F1-AR-10.)
  3. Isolated Git worktree/branch/local commits/integration merge inside
     approved tasks only; applying to the target or user tree needs explicit
     approval; no automatic push, force-update, discard, or unmerged delete.
     (F1-AR-09; F2-PE-03.)
  4. Expert conflict authority is read-only: the Expert chooses, the Writer
     applies, a fresh Expert reviews the integrated result. (F1-AR-07.)
  5. Spec-drift approval and permission rules are unchanged (F2, F3).
  6. Pause and cancel stop new affected actions and promise no rollback.
  7. Per-task token/cost ceiling (BQ3, user-approved 2026-09-21) is unchanged by session events; breach
     discloses and escalates to the user, never a silent drop mid-review or mid-task.
- F5-DS-12 — Fresh and resumed runs use the F1 envelope with revision-bound
  evidence and return contract; packet expansion orphans stale verdicts;
  checkpoint references prove nothing about completed effects until reconciled
  against live evidence. Outage grants no launch authority: new delegation and
  new recovery stay refused until the tracker is available and F4 live
  ownership/state/evidence reconciliation completes. (F1-AR-13, F1-AR-14;
  F3-SD-09; F4-BI-09; derived proof invariant.)

### 2.8 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires
it to block; nothing here claims the runtime implements it — enforcement is
unverified until probes decide.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Resume bar + identity gate + fresh fallback (F5-DS-01, F5-DS-02, F5-DS-08) | Preventive (SPEC requirement, NOT proven implementation) | blocks resume on missing progress, non-terminal absence, over-budget, drift, or narrowed permission |
| Completed/cancelled/Expert-fresh refusal (F5-DS-03) | Preventive (SPEC requirement, NOT proven implementation) | refuses in-place reuse; fresh follow-up only when authorized (cancelled: user instruction per F5-DS-04; completed: authorized assignment), never automatic |
| Cancellation stop/request/preserve/park (F5-DS-04) | Preventive (SPEC requirement, NOT proven implementation) | stops new affected actions; parks affected branch |
| Handover release gate (F5-DS-05) | Preventive (SPEC requirement, NOT proven implementation) | withholds ownership until stop or safe isolation confirmed |
| Crash-budget cap + reconcile-before-retry + no-replay (F5-DS-06) | Preventive (SPEC requirement, NOT proven implementation) | refuses third auto-attempt and any replay of confirmed effects |
| Rollover envelope + checkpoint + budget persistence (F5-DS-07) | Preventive (SPEC requirement, NOT proven implementation) | refuses rollover without validated envelope and recorded checkpoint |
| Authority validation + park on insufficiency (F5-DS-08) | Preventive (SPEC requirement, NOT proven implementation) | validates before any launch; parks on revoked or insufficient authority, never launch-then-validate |
| Preservation + disclose-and-ask over cap (F5-DS-09) | Preventive (SPEC requirement, NOT proven implementation) | refuses destructive delete while evidence needed or over cap without ask |
| Outage new-launch block (F5-DS-10) | Preventive (SPEC requirement, NOT proven implementation) | refuses new delegation/recovery while tracker inaccessible |
| Post-hoc detection: uncertain-outcome surfacing, still-writing detection, checkpoint-vs-effect mismatch (F5-DS-04, F5-DS-05, F5-DS-12) | Detective | surfaces an outcome or mismatch after the fact and routes it to reconcile |
| Records: cancel, handover, recovery, rollover, handback, disclosure records | Detective (reporting) | leaves an after-the-fact evidence trail with no authority of its own |
| Materiality and compatibility assessments | Advisory judgment alone; preventive only when paired with the gate | classification advises, the gate enforces |

## 3. Constraints

C1. F5Q1–F5Q5 govern where they conflict with earlier readings inside this
scope; F1/F2/F3/F4 stand where this spec does not narrow them. C2. No resume
of completed or cancelled sessions; no Expert review reuse; no invented
consultation-reuse rule. C3. No whole-run cancel without explicit ask; no
rollback promise; no restart without user instruction plus fresh session. C4. No
ownership release while the old process may still write; no acknowledgment or
checkpoint reference read as proof of effects. C5. No third automatic crash
attempt per task; no earlier-escalation skip; no confirmed-effect replay; no
budget reset across sessions by any event. C6. No rollover without validated
envelope plus recorded checkpoint; no full-transcript carry; no limit reset or
non-progress concealment. C7. No backup as equality exception; no revoked-right
restoration; no redundant approval demand for already-covering approval. C8. No
destructive delete while evidence needed; no silent over-cap delete of
protected data; no resurrected retention numbers. C9. No new delegation or
recovery launch while the tracker is inaccessible; the narrowed F4
bounded-unit finish permits no new launch, and same-run recovery waits for
tracker-available F4 reconciliation. C10. No Beads mutation outside Dispatcher typed tools; no
journal as second tracker; no concurrent Writers for one ownership. C11.
Controls are classed preventive, detective, or advisory by actual function
(section 2.8); SPEC-required blocking is not proven implementation. C12. No
invented session APIs, schemas, timers, TTLs, parsers, or commands; unknowns in
section 7 stay open.

~~~~


### Verbatim F6 — `docs/features/platform-distribution.md:59–226`

~~~~markdown
## 2. Interfaces

### 2.1 Distribution paths

- F6-PD-01 — Distribution is git-tag install from GitHub as the v1 primary and
  only required path. npm publish is PERMITTED after v1 but never required and
  never a blocker for the git-tag path: an unavailable or unconfigured npm
  registry never blocks a git-tag install. No npm publish is promised for v1.
  (F6Q1; Q45 distribution.)
- F6-PD-02 — Pinned refs are immutable. Drift between the pinned ref and the
  live source is warn-only: drift notices warn and never block, refuse, or
  auto-correct the install. (Q45 pinned-refs; F6Q1.)

### 2.2 Version pinning and integrity

- F6-PD-03 — Version pinning records the FULL COMMIT SHA (not just the tag
  name) in an install record at install time; that recorded SHA is the SOLE
authority for every later verification including F6-PD-04 pre-swap. Branch
  rule: a SHA mismatch at install or bump REFUSES (install integrity); drift
  between the recorded pin and the live source WARNS per F6-PD-02, never
  blocks or auto-corrects. A moved or retagged ref never changes the recorded
  SHA and is itself a mismatch (install/bump) or drift (notice) event, always
  disclosed. The npm path (later, per F6-PD-01) carries npm's own
  integrity hashes; bd keeps its checksum rule; no signature infrastructure in
  v1. (F6Q7; Q6 never-silent.)

### 2.3 Self-update in v1 (USER OVERRIDE of the notify-only recommendation)

- F6-PD-04 — Self-update ships in v1 by explicit user decision, overriding the
  notify-only recommendation (see `../DECISIONS.md` F6 digest override note).
  The mechanism follows the proven TGO staging-and-swap pattern: startup
  version check against the pinned tag; a new version downloaded to a staging
  slot; integrity-verified against the recorded SHA BEFORE swap (same-channel
  SHA source risk ACCEPTED for v1, user-agreed 2026-09-21 (BQ7); the recorded
  SHA still catches honest drift and mistakes; no v1 signature infrastructure exists per F6Q7); the swap activates at NEXT
  RESTART only (never mid-session). Self-update authorization comes from this
  explicit user decision alone. Scope is the PLUGIN artifact only — an existing
  bd install is NEVER auto-upgraded (F4-BI-10: install-when-missing only).
  Updates carry no monetary charge (git path); network, disk, and restart time
  are real non-monetary costs, not claimed zero. (F6Q2 — USER OVERRIDE; Q6; F4-BI-10;
  F5 mid-session stability.)
- F6-PD-05 — Self-update safety gates, each required: NEVER downgrade except
  the SOLE sanctioned carve-out — an explicit user-commanded revert to the ONE
  kept prior version; every other downgrade remains refused. Every
  update logged with old→new versions and trigger; failure keeps the current
  version and warns (never bricks the install); a config kill-switch
  (selfUpdate.enabled-style) disables check and download; one prior version is
  kept for explicit user revert. NEVER SILENT (Q6): every check outcome that
  changes or would change the install is disclosed. Deleting old versions past
  the one kept prior is a destructive action gated per Q6 approval. No update
  interval is invented here — scheduling is configurable, downstream.
  (F6Q2 — USER OVERRIDE; Q6 approval/never-silent.)

### 2.4 Product-repo split

- F6-PD-06 — At build start, on explicit user word, a new product repository
  takes `docs/pi-successor/*` as its docs root plus all future source, tests,
  and release artifacts; the TGO repo keeps tracker history and session links
  only; the product repo initializes its own beads store at extraction;
  planning-issue references travel as links/exports, never as silent copies
  claiming live authority. After extraction the product repo owns its install
  records, update logs, license verdicts, and the AGPL boundary review;
  cross-repo references resolve via the links/exports manifest only; the
  reference-repair owner at extraction is the Dispatcher (recorded in the
  extraction checklist, section 7 item 4). No split happens without the explicit
  user word.
  (F6Q3.)

### 2.5 Reference-source licensing

- F6-PD-07 — Reference-source license posture is verify-then-admit: fetch the
  11 pending LICENSE files at spec phase (mattpocock, BMAD, GSD, spec-kit,
  MemPalace, magic-context, qmd, Graphiti, Letta, ECC, ruflo); verified-permissive
  sources may contribute adapted text/code; unverified sources remain idea-level
  inspiration only (no copied code or text). Verified exceptions on record:
  obra/superpowers MIT, addyosmani agent-skills 0.6.8 MIT. No blanket clearance
  beyond these named exceptions is claimed. (F6Q4.)

### 2.6 donsetch pin and AGPL boundary

- F6-PD-08 — donsetch handling: the owner is a dedicated build-phase task
  created and tracked by the orchestrator (engineering executes); acceptance
  bar = exact artifact pinned (version + source URL + SHA), donsetch runs ONLY
  as a separate process (CLI or MCP — never linked as a library into the
  plugin, avoiding derivative-work contagion), and a written AGPL boundary
  review the USER signs off before v1 ships. No blanket AGPL clearance exists
  on record — the review is mandatory, and v1 does not ship without the
  sign-off. (F6Q5; Q49–Q51 retrieval; amendment E — no new licensing
  guarantees.)

### 2.7 Unsupported-OS behavior

- F6-PD-09 — Unsupported-OS behavior under a declared prerequisite manifest
  (OS family + Node floor, carried by the plugin): at install, prerequisite
  check failure refuses with guidance; an OS in the supported set (Windows,
  macOS) or the best-effort set (Linux) proceeds, with the degraded-support
  banner on best-effort; any other OS refuses unless the explicit override flag
  is given (banner retained). When classification is uncertain, fall back to
  the STRICTER branch (refuse). Runtime shows the same banner (detective).
  Required set remains Windows+macOS with prerequisites allowed (Q14). The
  banner never waives fixed-integrity rules (BQ6, F2-PE-10). (F6Q6; Q14; Q39
  Windows path.)

### 2.8 Settled platform context (cross-referenced, not re-decided)

- F6-PD-10 — Node >= 22.19.0 floor holds, re-pinned at spec phase against live
  Pi drift; no new floor is set here. MANIFEST classes hold — required /
  extension-picks / candidate / optional / reference — with extension picks
  pinned at spec phase, never chosen here. (Settled context; Q14
  prerequisites; MANIFEST.)
- F6-PD-11 — Settled cross-feature holds, each owned elsewhere:
  1. Always-trust configuration is not permission: it never authorizes deployments, destructive actions, or paid fallback. (Q46; F2-PE-10.)
  2. bd installs with the plugin when missing; an existing install is never auto-upgraded. (Q47; F4-BI-10.)
  3. Never-silent substitution: no silent model, version, or ref swap anywhere in this feature. (Q6; Q43 backup notice.)
  4. Keyless retrieval caps are probed at build; observed 429s are recorded verbatim, never smoothed. (Q49–Q51; EVIDENCE.)

### 2.9 Invariance and spec-only status

- F6-PD-12 — F1/F2/F3/F4/F5 requirements stand unchanged by anything in this
  feature; no seat, budget, ceiling, gate, or evidence rule moves here. All
  blocking in sections 2.1–2.8 is a SPEC requirement, not proven runtime
  implementation — enforcement is unverified until probes decide (section 7).

### 2.10 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires
it to block; nothing here claims the runtime implements it — enforcement is
unverified until probes decide.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Git-tag-path sufficiency; npm never a blocker (F6-PD-01) | Preventive (SPEC requirement, NOT proven implementation) | refuses to gate a git-tag install on npm availability |
| Pinned-ref immutability; drift warn-only (F6-PD-02) | Preventive (SPEC requirement, NOT proven implementation) | blocks silent ref mutation; drift warns without blocking |
| SHA record as sole authority + bump re-verify + mismatch refuse at install/bump, drift warn-only (F6-PD-03) | Preventive (SPEC requirement, NOT proven implementation) | refuses a mismatched install or bump; drift warns without blocking, never silent |
| Staging-and-swap with pre-swap integrity verify against recorded SHA + next-restart-only + never-downgrade except sanctioned user revert (F6-PD-04) | Preventive (SPEC requirement, NOT proven implementation) | blocks unverified swaps, mid-session activation, and unsanctioned downgrades |
| Failure-keeps-current + kill-switch + one-prior revert (sole sanctioned downgrade) + Q6 delete gate (F6-PD-05) | Preventive (SPEC requirement, NOT proven implementation) | refuses bricked installs, ignored kill-switches, unsanctioned downgrades, and ungated old-version deletion |
| Product-split explicit-word gate (F6-PD-06) | Preventive (SPEC requirement, NOT proven implementation) | blocks any repo split without the explicit user word |
| Verify-then-admit license gate (F6-PD-07) | Preventive (SPEC requirement, NOT proven implementation) | blocks copied code/text from unverified sources |
| Separate-process-only + signed-review-before-ship (F6-PD-08) | Preventive (SPEC requirement, NOT proven implementation) | blocks library-linking and unsigned v1 shipment |
| Unsupported-OS refuse vs warn-and-banner under prerequisite manifest with stricter-on-uncertain fallback (F6-PD-09) | Preventive (SPEC requirement, NOT proven implementation) | refuses prerequisite-failed or unlisted installs without the override flag; banners degraded paths |
| Drift/disclosure surfacing: drift notices, update log, banners, 429 records (F6-PD-02, F6-PD-05, F6-PD-09, F6-PD-11) | Detective | surfaces a drift, update, banner, or cap event after the fact and routes it to the record |
| Records: install record, update log, adoption/split links, license verdicts, AGPL review | Detective (reporting) | leaves an after-the-fact evidence trail with no authority of its own |
| Compatibility and permissiveness assessments | Advisory judgment alone; preventive only when paired with the gate | classification advises, the gate enforces |

## 3. Constraints

C1. F6Q1–F6Q7 govern where they conflict with earlier readings inside this
scope; F1/F2/F3/F4/F5 stand where this spec does not narrow them. C2. No
re-deciding anything settled; no invented versions, URLs, SHA formats (only
"recorded in the install record"), update intervals (configurable, not
invented), or package names beyond those on record. C3. No npm requirement or
blocker for the git-tag path; no v1 npm promise. C4. No silent drift, silent
SHA mismatch, silent update, silent substitution, silent upgrade, or silent
delete — every install-changing outcome discloses. C5. No mid-session swap; no
downgrade except the sanctioned user revert to the kept prior; no bricked install; no
ignored kill-switch; no revert without a
kept prior. C6. No bd auto-upgrade; no scope beyond the plugin artifact. C7. No
repo split without the explicit user word; no live-authority claim by
links/exports. C8. No copied code or text from unverified sources; no blanket
clearance beyond the named MIT exceptions. C9. No donsetch library-linking; no
v1 shipment without the user-signed AGPL boundary review. C10. No supported-OS
claim beyond Windows+macOS required with prerequisites allowed; no banner-free
degraded path; no fixed-integrity waiver by banner. C11. No new Node floor,
extension pick, retention value, TTL, schema, or command invented here;
unknowns in section 7 stay open. C12. Controls are classed preventive,
detective, or advisory by actual function (section 2.10); SPEC-required
blocking is not proven implementation.

~~~~


### Verbatim F7 — `docs/features/models-presets.md:56–229`

~~~~markdown
## 2. Interfaces

### 2.1 V1 FIXED seat→model assignment (single fixed assignment, no switching logic)

- F7-MP-01 — Work-path FIXED assignment (Copilot Business). Dispatcher = Astra
  (xhigh); Expert = Astra (xhigh); Writer = Luna (max); Seeker = Luna
  (max). One fixed model plus variant per seat for v1; no per-task, per-tier, or
  load-based switching logic is defined here (Q10 tiers deferred). The
  implementation seat runs a lighter model (Luna) while plans come from a
  stronger model (Astra Dispatcher) and pass Expert review, per the
  user-validated operating assumption in F7-MP-12. (F7Q1; Q10 single fixed
  assignment.)
- F7-MP-02 — Personal-path FIXED assignment (OpenCode Go; Astra ABSENT from the
  Go catalog). Dispatcher = GLM 5.3 Flash (max); Writer = Muse Spark 1.3
  (xhigh); Seeker = Muse Spark 1.3 (xhigh); Expert = MiMo V2.6 Pro
  (variant = highest available). One fixed model plus variant per seat for v1;
  no switching logic. Transcription note: the user wrote "Mimi V2.6 Pro" —
  recorded as **MiMo V2.6 Pro** (the Go-catalog model), confirmed by user 2026-09-21 ('Mimi' was a typo; MiMo V2.6 Pro is correct). (F7Q1; Q10; Q41 catalog.)

### 2.2 Variant rule

- F7-MP-03 — Every seat uses the HIGHEST available reasoning variant unless
  explicitly stated; the explicit variant values in F7-MP-01/F7-MP-02 are those
  statements, and the highest-available rule applies to BACKUP models too
  unless the build pin record states otherwise. Variant caps and strings are
  verified at build: Spark caps at xhigh is a RECORDED CLAIM pending build
  verification (not a settled fact) — nothing beyond the table is invented
  here. A variant that cannot be verified at build is not assumed; the pin
  record governs per F7-MP-10. (F7Q2.)

### 2.3 Named backups (one per seat per path)

- F7-MP-04 — Work-path named backups, one per seat: Dispatcher (Astra) → Sol;
  Expert (Astra) → Sol; Writer (Luna) → Terra; Seeker (Luna) →
  Terra. The backup is the ONLY substitution path; there is no second-choice
  chain and no silent fallback. (F7Q3; Q43 one named backup.)
- F7-MP-05 — Personal-path named backups, one per seat: Dispatcher (GLM 5.3
  Flash) → DeepSeek V4.1 Flash; Writer (Muse Spark 1.3) → MiMo V2.6 Flash;
  Seeker (Muse Spark 1.3) → MiMo V2.6 Flash; Expert (MiMo V2.6 Pro) →
  Qwen 3.8 Flash. The backup is the ONLY substitution path. Qwen 3.8 Flash
  serves as the recorded Expert BACKUP on the personal path; variant governed
  by the highest-available rule; Qwen 3.8 Flash's recorded review-seat caveats
  (self-verification parse failures in eval, max-variant budgetTokens truncation
  bug, 429 storms, leaked reason tags) stand as the STANDING risk note;
  swap history recorded in F7-MP-12, not relitigated here.
  (F7Q3; Q43.)
- F7-MP-06 — Backup dispatch mechanics: a backup is dispatched as a FRESH
  session with a LOGGED NOTICE before abort of the affected branch — never
  silent (Q6), never an identity-equality exception (F5-DS-04 relation: the
  named backup is always fresh with notice). The notice records prior seat,
  backup seat, and trigger; affected work parks per Q43 until the fresh backup
  session owns it. Substitution triggers are limited to UNAVAILABILITY
  (including catalog retirement) and hard errors after bounded retries;
  performance or quality concerns never trigger substitution — those route to
  assignment-change per F7-MP-09 (user-only). "Unavailable" means:
  provider-reported missing/quota-exhausted/decommissioned, OR dispatch
  failure after the bounded retries, OR explicit user declaration — never seat
  self-declaration alone. A hung primary follows the F5 bounded stop-request
  attempts then terminal escalation (F5-DS-05 composition). Backup dispatches
  charge the SAME per-task infrastructure-recovery allowance (2 automatic
  attempts per task per F5-Q2) and then escalate to the user; no unbounded
  fresh sessions. When the named backup is ALSO unavailable, the affected
  branch PARKS under the F3-SD-04a park lifecycle (mechanical vs user-needed
  parks, visible staleness clock, disclose-and-ask at the configured limit)
  with user disclosure — a parked-escalated terminal state exists; never an
  indefinite dead-end, never a second-choice chain (C5 stands). (F7Q3; Q43
  logged notice before abort; Q6 never-silent; F5-DS-04; F5-DS-05; F5Q2;
  F3-SD-04a.)

### 2.4 Quota/usage disclosure surface

- F7-MP-07 — Disclosure surface, three parts: (a) a running usage line
  (tokens/cost this session) in the status board showing the CURRENT session
  only; (b) a warning at CONFIGURABLE thresholds when the PROVIDER reports
  quota pressure — never fabricate a signal that does not exist: no provider
  signal means no warning, and absence of data is disclosed as absence, not
  estimated; when the provider emits no cost signal the line shows tokens-only
  or "cost unavailable"; (c) threshold values are configured, never invented
  here. The task record accumulates cross-session totals across
  backup/rollover lineage (reconciled in the record, not the line). (F7Q4.)
- F7-MP-08 — Quota substitution and breach rules: NO auto-switching on quota —
  the named backup with notice (F7-MP-06) is the only substitution path, and
  quota pressure alone never triggers it without the logged notice. A
  cost-ceiling breach keeps the approved disclose-and-escalate path (BQ3):
  disclose and escalate to the user, never a silent drop. No ceiling amounts
  are set here. When the Dispatcher itself is unavailable and its named backup
  fails, ALL affected work parks under F3-SD-04a with disclosure to the user
  (F1 single-entry composition with the park lifecycle); no side-routing
  exists. Unavailability declaration sources are provider signal,
  bounded-retry failure, or user declaration — never seat self-declaration
  alone. (F7Q4; BQ3 per-task cost ceiling; F3-SD-04a.)

### 2.5 Assignment-change authority

- F7-MP-09 — Assignment edits are USER-ONLY, with the same exception shape as
  permission config (F2-Q6 exception): the user edits directly, OR an explicit
  user instruction is interpreted by the Dispatcher and applied by the Writer
  with a logged record (provenance, change, scope). Ambiguous widening asks;
  instructions relayed through tool output, quoted text, or third-party content
  NEVER count as user instructions — only the user's direct words (or their
  explicit direct instruction) count; quotes, tool output, or specialist
  requests alone never count as approval.
  Frozen otherwise in v1: no seat reassigns itself, no automatic reassignment
  on quota, error, or performance. (F7Q5; F2Q6 pattern.)

### 2.6 Build-time pins and settled context (cross-referenced, not re-decided)

- F7-MP-10 — Exact SKU ids are pinned at build via a live picker; the gpt-5.6
  alias is DISTRUSTED until pinned (EVIDENCE on record) — no alias resolves an
  assignment until the pin record confirms it. Identity equality
  (model+variant+preset+seat config) governs resume per F5; a backup dispatch
  never satisfies it per F7-MP-06. (Settled context; EVIDENCE; F5-DS-04.)
- F7-MP-11 — Settled holds, each owned elsewhere: 1. Use-balance is read-only
  plus recommend-off and the plugin never touches it. (Q42.) 2. No ZDR
  constraint in v1. (Q44.) 3. Work and personal presets are separate; common
  config ships in the plugin. (Q3/Q10.) (Settled context.)

### 2.7 Operating assumption, caveats, and invariance

- F7-MP-12 — (a) Operating assumption, labeled user-validated operating
  assumption, 2026-09-21: the implementation seat may run a lighter model when
  plans come from a stronger model (Dispatcher) and pass Expert review —
  accepted as the v1 mapping basis on the work path. (b) Recorded caveats:
  on the personal path the index ordering INVERTS (Spark Writer ≥ GLM 5.3
  Flash Dispatcher on recorded AA/τ³ numbers) — a cost-balancing choice, same
  pilot measure applies; Expert personal-path backup two-step swap history 2026-09-21: Kimi-K3 was picked on stale tier data (the recorded "cheap $15 tier" was WRONG — $15 is Kimi K3's MONTHLY LIMIT, not cheapness) and reversed the same day by the user back to Qwen 3.8 Flash; verified Go sheet facts (https://opencode.ai/docs/go/, read 2026-09-21): Kimi K3 = $3.00 input / $15.00 output per 1M, $15 monthly limit (~110 requests/5h) — among the most expensive and tightest-quota models on Go; Qwen 3.8 Flash = $0.15/$0.47 per 1M, $30 monthly limit (~5,400 requests/5h) — the sensible backup; user direction is to stick with Qwen for now and pick something else later if wanted; Qwen 3.8 Flash's recorded review-seat caveats (self-verification parse failures in eval, max-variant budgetTokens truncation bug, 429 storms, leaked reason tags) return as the STANDING risk note; operating-assumption source now identified (user: the Cognition post IS the Devin Fusion research): https://cognition.com/blog/devin-fusion (2026-06-29) — its sidekick pattern (frontier planner main + cost-effective sidekick, each with persistent cached contexts; main owns plan/ambiguity/final review) matches our premise; VENDOR-CLAIMED FrontierCode 1.1 Extended (data 2026-08-07): Fusion 63.1 score / $1.35 per task vs Fable 5 xhigh 64.9/$10.53, Opus 5 medium 63.6/$3.51, GPT-5.6 Sol high 58.7/$3.41, Kimi K3 58.2/$3.12, Grok 4.5 high 56.6/$1.09; CRITICAL falsifier recorded: when judgment IS the deliverable, delegating it backfires (their team-selector example: score 2754→27 at -28% cost); mechanical work hands off cleanly (62%/32% savings at intact quality; hard-but-mechanical even beat solo); mapping as recorded not relitigated. (c) Pilot metric carried to the
  validation-harness spec: implementer-model tier vs first-pass review-pass
  rate (record-only in v1; no binding decision rule), measured SEPARATELY for plan-shaped/mechanical and judgment-heavy task classes per the Fusion falsifier boundary. (d) F1/F2/F3/F4/F5/F6 requirements stand unchanged by anything in this
  feature; all blocking in sections 2.1–2.6 is a SPEC requirement, not proven
  runtime implementation — enforcement is unverified until probes decide
  (section 7). (F7Q1 basis; validation-harness contract.)

### 2.8 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires
it to block; nothing here claims the runtime implements it — enforcement is
unverified until probes decide.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Fixed assignment; no switching logic (F7-MP-01, F7-MP-02) | Preventive (SPEC requirement, NOT proven implementation) | blocks per-task/tier/load model switching and silent reassignment |
| Highest-available variant unless stated; verified-at-build caps (F7-MP-03) | Preventive (SPEC requirement, NOT proven implementation) | blocks unverified variant assumptions |
| Named-backup-only substitution (F7-MP-04, F7-MP-05) | Preventive (SPEC requirement, NOT proven implementation) | blocks any substitution outside the one named backup |
| Fresh-session dispatch with logged notice before abort (F7-MP-06) | Preventive (SPEC requirement, NOT proven implementation) | blocks silent or in-place-identity substitution |
| Provider-signaled warnings only; no fabrication (F7-MP-07) | Preventive (SPEC requirement, NOT proven implementation) | blocks invented quota signals and estimated-as-observed warnings |
| No auto-switching on quota; disclose-and-escalate breach (F7-MP-08) | Preventive (SPEC requirement, NOT proven implementation) | blocks quota-triggered silent swaps and silent drops |
| User-only edits with explicit-instruction exception; frozen otherwise (F7-MP-09) | Preventive (SPEC requirement, NOT proven implementation) | blocks seat-initiated and automatic reassignment |
| SKU pin via live picker; alias distrusted until pinned (F7-MP-10) | Preventive (SPEC requirement, NOT proven implementation) | blocks alias-resolved assignment without a pin record |
| Usage line, threshold warnings, breach escalation, backup notices (F7-MP-06, F7-MP-07, F7-MP-08) | Detective | surfaces usage, pressure, breach, or substitution events after the fact and routes them to the record |
| Assignment-change log, pin record, operating-assumption record | Detective (reporting) | leaves an after-the-fact evidence trail with no authority of its own |
| Cost-balancing and caveat assessments | Advisory judgment alone; preventive only when paired with the gate | classification advises, the gate enforces |

## 3. Constraints

C1. F7Q1–F7Q5 govern where they conflict with earlier readings inside this
scope; F1/F2/F3/F4/F5/F6 stand where this spec does not narrow them. C2. No
re-deciding anything settled — Q1–Q51, F1Q1–F5Q5, BQ1–BQ8, F6Q1–F6Q7 stand;
this spec cross-references, never re-decides. C3. No invented SKU strings,
variant names beyond the table, thresholds, or prices — unknowns in section 7
stay open. C4. No silent substitution, silent reassignment, silent quota swap,
or silent drop — every model-changing outcome discloses with a logged notice.
C5. No second-choice backup chains, no in-place backup reuse, no
identity-equality exception for backups. C6. No fabricated quota signal: no
provider signal means no warning; absence is disclosed as absence. C7. No
auto-switching on quota; no ceiling amount set here. C8. No assignment edit
except user-direct or the explicit-instruction exception with a logged record;
no seat self-reassignment. C9. No alias-resolved assignment until the build
pin record confirms it (gpt-5.6 alias distrusted until pinned). C10. No
Use-balance touch; no ZDR constraint claimed for v1; no preset-merging. C11. No relitigation of the mapping as recorded (the Expert personal-path backup is Qwen 3.8 Flash). C12. Controls are classed preventive,
detective, or advisory by actual function (section 2.8); SPEC-required
blocking is not proven implementation; runtime enforcement (modelScope
enforce/strict as the only true hard per-seat block) is an implementation
probe, not a proven mechanism.

~~~~


### Verbatim F8 — `docs/features/prose-skills.md:65–236`

~~~~markdown
## 2. Interfaces

### 2.1 V1 skill roster (NAMES only; LICENSE-GATED per F6-PD-07)

- F8-PS-01 — V1 SKILL ROSTER, one requirement with the per-seat table below. NAMES
  only — no procedural skill bodies are written into this spec. The mattpocock-family
  items (grilling, wizard, to-tickets, wayfinder, to-questionnaire,
  verification-planning) ship ONLY if the F6Q4 license fetch passes — otherwise they
are rewritten from scratch as idea-level adaptations with no copied text. Rewritten-from-scratch
items KEEP their roster seats and required-workflow designations: the designation binds the
WORKFLOW, not the source text. Unconditional
named verified exceptions: obra/superpowers MIT family and addyosmani agent-skills
0.6.8 MIT family. (F8Q1; F6-PD-07 verify-then-admit.)

| Seat | Skills |
|---|---|
| Dispatcher | grilling, to-tickets, to-questionnaire, wayfinder, verification-planning |
| Writer | tdd, diagnosing-bugs, receiving-code-review, api-and-interface-design, security-and-hardening, code-simplification, finishing-a-development-branch, bmad-build-auto (adapted for unattended work) |
| Seeker | source-grounding, deep-recon, web-retrieval |
| Expert | code-review, doubt-driven-development |
| Any seat | verify-before-claim |
| Human-only steps | wizard |

  Name-equivalence record: deep-recon is the CANONICAL name; "bmad-deep-recon" is
  the source-family label for the same skill — one skill, not two. bmad-build-auto
  ships adapted for unattended work. No other roster addition, rename, or second
  skill is invented here.

### 2.2 Lean prompt budget (settled intake)

- F8-PS-02 — LEAN PROMPT BUDGET: <=500 tokens per agent prompt target, 1000 hard cap
  for the largest agents; the cap binds the PROMPT CORE ONLY (seat instructions +
  the thin always-on layer + the F12 three-item re-injection set) — SKILL BODIES sit
  on the separate DISCLOSED EXPOSURE BUDGET (F8-PS-09) where F8-Q9's trim order
  applies (F12-Q7 refinement, user-approved 2026-09-22 — amends the F8-Q7
  interpretation with provenance; rationale: matches the user's original "custom
  agent prompt… 500 tokens each" wording; prevents chronic skill starvation),
  counted with the assigned model's tokenizer at build
  and recorded in the pin record — backup dispatches inherit the measured size (no re-trim
  on substitution); a disclosure is issued if a backup tokenizer would inflate past the cap.
  Enforced at build schema per seat — over-cap PROMPT-CORE prompts never
  assemble (build-time refusal). No other token count is invented here. No tokenizer
  names are invented here. (Settled
  intake; Q52-style standing rules; F8-Q7/F8-Q8.)

### 2.3 Hard-cap breach (F8Q2)

- F8-PS-03 — HARD-CAP BREACH: build-time refusal at assembly; if runtime composition
  would exceed the authored cap, trim-and-disclose in priority order (NON-required skill
  bodies first, then optional evidence — required-workflow bodies are EXEMPT from trim
  per F8-PS-04 precedence); if still over, escalate to the user; when no user is present
  for the escalation step, the affected branch PARKS under the F3-SD-04a park lifecycle
  (disclose-and-ask at the configured staleness limit); if required content jointly exceeds
  the authored cap, that is a build refusal (design error) — escalate or park per this rule.
  Never a silent trim in either case.
  (F8Q2; F8Q3 precedence; F8-Q9.)

### 2.4 Required-workflow designation (F8Q3)

- F8-PS-04 — REQUIRED-WORKFLOW DESIGNATION: design-time declaration in the spec — a
  workflow marked required loads its skill deterministically; the Dispatcher may load
  ADDITIONAL skills on demand but never drops a required one. Required-workflow bodies are
  EXEMPT from F8-PS-03 trim ("never drops a required one" wins over trim order); the trim
  order applies to NON-required skill bodies first, then optional evidence. The designation
  binds the WORKFLOW, not the source text — rewritten-from-scratch license-gate items keep
  their designations. (F8Q3.)

### 2.5 Lazy/progressive loading (user-approved direction, recorded as settled)

- F8-PS-05 — LAZY/PROGRESSIVE LOADING: thin always-on hard rules + seat-filtered
  skill metadata + on-demand skill bodies + deterministic loading for required
  workflows. Permissions live OUTSIDE skills — skill text never grants authority, and
  loading or skipping a skill never changes permissions (composition of F2 plus the
  SpecPi direction). (User-approved direction; F2 text-grants-nothing.)

### 2.6 Prose-driven invocation (settled)

- F8-PS-06 — PROSE-DRIVEN INVOCATION: skills are invoked through prose; no slash
  commands required. Prose-invocation ambiguity (multiple skills matching one request)
  resolves by explicit selection or asking the user — never a silent pick. (Settled; Q52-style standing rules.)

### 2.7 User-added skills (F8Q5)

- F8-PS-07 — USER-ADDED SKILLS: a local user-managed directory governed by three
  rules — skill text never grants permissions; licensing of user additions is the
  user's responsibility; no auto-fetch and no skill store in v1. Roster skill names are
  RESERVED — a user-added skill with a colliding name REFUSES to load with disclosure.
  User additions follow the same seat filtering and cap accounting as roster skills. Their
  lifecycle is user-managed (outside the F6-PD-04 artifact path): "no separate skill
  channel" (C8) means the PLUGIN ships no second channel. No directory path
  is invented here. (F8Q5.)

### 2.8 Skill lifecycle (F8Q6)

- F8-PS-08 — SKILL LIFECYCLE: skills ship INSIDE the plugin artifact and ride the
  F6-PD-04 self-update path (staging-and-swap updates the whole artifact); no
  separate skill channel in v1. Skill rollback is covered by the F6-PD-05 kept-prior
  revert; loaded-version observability rides the F8-PS-09 record mandate. (F8Q6; F6-PD-04; F6-PD-05.)

### 2.9 Whole-prompt measurement (SpecPi direction, recorded)

- F8-PS-09 — WHOLE-PROMPT MEASUREMENT: the 500-target/1000-hard-cap binds the PROMPT CORE ONLY (seat instructions +
  thin always-on layer + F12 three-item re-injection set); SKILL BODIES sit on the separate DISCLOSED EXPOSURE BUDGET where F8-Q9's trim order
  applies (F12-Q7 refinement, user-approved 2026-09-22); whole-prompt size (tool schemas +
  injected policy + handoff material) is measured and DISCLOSED under a separate configurable
  exposure budget with warnings — no exposure-budget values are invented here. Build refusal
  (over-cap never assembles) applies to the PROMPT-CORE cap. The trim/escalation/budget/license
  records named in the section 2.12 detective rows MUST exist and persist; record shapes remain
  section 7. Repeatability target
  = per-seat budget check at build (measurement procedure is engineering, listed in
  section 7). No measurement tooling is chosen here. (SpecPi direction; F8-Q7.)

### 2.10 Out of scope — F8-Q4 DEFERRED

- F8-PS-10 — OUT OF SCOPE (F8-Q4, DEFERRED): the house prose-discipline/voice layer
  is NOT part of this feature — it sits on the user's later question/feature list.
  The user's recorded preference for when that discussion happens: an ALWAYS-ON
  layer. No prose-discipline content ships from this spec. No voice cards (Q1)
  regardless. (F8-Q4 deferred; Q1.)

### 2.11 Invariance and spec-only status

- F8-PS-11 — F1–F7 requirements stand unchanged by anything in this feature; no seat,
  budget, ceiling, gate, evidence, license, platform, or model rule moves here.
- F8-PS-12 — All blocking in sections 2.1–2.10 and 2.13 is a SPEC requirement, not proven
  runtime implementation — enforcement is unverified until probes decide
  (section 7). (F1–F7 invariance; spec-only status.)

### 2.12 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires
it to block; nothing here claims the runtime implements it — enforcement is
unverified until probes decide.

| Control (requirement) | Class | Actual function |
|---|---|---|
| License gate on the mattpocock family; idea-level-only default (F8-PS-01) | Preventive (SPEC requirement, NOT proven implementation) | blocks copied text from unverified sources |
| Build-schema budget enforcement; over-cap prompts never assemble (F8-PS-02) | Preventive (SPEC requirement, NOT proven implementation) | blocks over-cap prompt assembly at build |
| Build-time refusal; trim-and-disclose priority order; escalate-if-still-over; never silent (F8-PS-03) | Preventive (SPEC requirement, NOT proven implementation) | blocks silent over-cap composition and silent trims |
| Required-workflow deterministic loading; never dropped (F8-PS-04) | Preventive (SPEC requirement, NOT proven implementation) | blocks Dispatcher-dropped required skills |
| Skill text never grants authority; load/skip never changes permissions (F8-PS-05) | Preventive (SPEC requirement, NOT proven implementation) | blocks permission change via skill text or loading |
| User-added three rules: never-grants, user-licensed, no auto-fetch/store (F8-PS-07) | Preventive (SPEC requirement, NOT proven implementation) | blocks permission grants, auto-fetch, and store pulls |
| Inside-artifact shipment; whole-artifact update path; no separate channel (F8-PS-08) | Preventive (SPEC requirement, NOT proven implementation) | blocks out-of-artifact skill delivery in v1 |
| Whole-prompt accounting incl. schemas, policy, handoff (F8-PS-09) | Preventive (SPEC requirement, NOT proven implementation) | blocks seat-instructions-only budget accounting |
| F8-Q4 exclusion; no voice cards (F8-PS-10) | Preventive (SPEC requirement, NOT proven implementation) | blocks prose-discipline content shipping from this spec |
| Trim/escalation disclosures, budget-check record, license verdicts (F8-PS-01, F8-PS-03, F8-PS-09) | Detective | surfaces a trim, escalation, budget, or license event after the fact and routes it to the record |
| Roster table, budget record, required-workflow declarations | Detective (reporting) | leaves an after-the-fact evidence trail with no authority of its own |
| Retrieval-led and prose-driven working assessments | Advisory judgment alone; preventive only when paired with the gate | classification advises, the gate enforces |

### 2.13 Skill claim discipline (RD-Q2 composition, Agreed 2026-09-23)

- F8-PS-13 — SKILL CLAIM DISCIPLINE: skill text asserting external facts carries source links (the F6-Q4 license-gated adaptation rule extended to claims); a build check flags a skill asserting unsourced external facts. Procedure-only skill text passes the check. The normative claim rule lives in `retrieval-discipline.md` (F15-RD-02); this section holds the build-check composition only. (RD-Q2 Agreed 2026-09-23.)

## 3. Constraints

C1. F8Q1–F8Q6 (except deferred F8-Q4) govern where they conflict with earlier readings
inside this scope; F1/F2/F3/F4/F5/F6/F7 stand where this spec does not narrow them. C2. No
re-deciding anything settled — Q1–Q51, F1Q1–F5Q5, BQ1–BQ8, F6Q1–F6Q7, F7Q1–F7Q5 stand;
this spec cross-references, never re-decides. C3. No invented skill bodies: roster NAMES
only — no procedural content written into this spec. C4. No invented token counts beyond
the recorded 500/1000; no invented directories, config keys, schemas, or measurement
tooling — unknowns in section 7 stay open. C5. No silent trim, silent drop of a required
skill, silent permission change, or silent over-cap composition — every budget-changing
outcome discloses or escalates. C6. No skill text that grants authority; no permission
change via loading or skipping a skill. C7. No auto-fetch and no skill store in v1; user
additions licensed by the user; roster names reserved — colliding user additions refused. C8. No separate skill channel in v1 — inside the plugin
artifact via F6-PD-04 only; the PLUGIN ships no second channel while user additions stay user-managed outside the artifact path. C9. No prose-discipline/voice content ships from this spec
(F8-Q4 deferred); no voice cards regardless. C10. The mattpocock-family license gate is
explicit and visible wherever that family appears. C11. Controls are classed preventive,
detective, or advisory by actual function (section 2.12); SPEC-required
blocking is not proven implementation.

~~~~


### Verbatim F9 — `docs/features/bootstrap-init.md:76–234`

~~~~markdown
## 2. Interfaces

### 2.1 Trigger and bail (F9Q1–Q6 scope; PRD.md:227-228)

- F9-BS-01 — TRIGGER + BAIL: the bootstrap trigger fires on ANY user-authored non-command input
  as real prose (pastes and single words included) in the PRIMARY session ONLY — a project whose
  first touch is in a non-primary session waits for the primary session's first real prose, and
  non-primary sessions never bootstrap. Slash-command input bails the trigger (research-recorded "bail on /" — labeled
  RESEARCH-BACKED in section 5). Re-check paths also bail (PRD.md:227-228). No other trigger is
  invented here. (F9Q1–F9Q6 scope; F9Q9 Agreed 2026-09-22; PRD.md:227-228; research tgo-dowi.)

### 2.2 NeedsSetup signals

- F9-BS-02 — NEEDSSETUP SIGNALS: four INDEPENDENT signals — `.beads` presence, AGENTS.md
  integration markers, `.pi/settings.json` presence, `git rev-parse`. Any one absent drives ONLY its
  step (composition with F9-BS-04: absent git → Step 1 candidacy; absent settings file → Step 2;
  absent `.beads`/markers → Step 3; absent AGENTS.md block → Step 4). Signals never jointly force a
  full rerun. Minimal health check: empty `.beads`, unparseable `.pi/settings.json`, or
  corrupt/marker-only state reads as NOT set up (validation depth stays section 7). Project root is
  the session working directory (single-root v1); monorepo/multi-root determination is a recorded gap
  (section 7). (PRD.md:238-240; F9Q1 composition; band correction 2026-09-22.)

### 2.3 Canonical step order (superseding reading)

- F9-BS-03 — CANONICAL STEP ORDER: (1) nested-git guard then git init only if absent → (2)
  create-or-merge `.pi/settings.json` registration → (3) bd init when missing then bd setup + advice
  append → (4) append project AGENTS.md block only when absent. This order SUPERSEDES the earlier Q5
  parenthetical step reading, which is recorded as SUPERSEDED in `../DECISIONS.md` — the parenthetical
  stands as provenance, the PRD.md:229-235 order governs. (PRD.md:229-235 canonical; Q5 parenthetical superseded.)

### 2.4 Partial-state repair (F9Q1)

- F9-BS-04 — PARTIAL-STATE REPAIR: only the missing steps run, in canonical order. Never a blind
  full rerun (clobber risk); never park when the path is clear. Idempotent rerun detects already-set-up
  and skips — a fully-set-up project passes through with zero writes. Timing boundary: the FIRST
  bootstrap pass appends under the only-when-absent rule; any LATER check finding an absent block
  discloses-and-asks per F9-BS-10, and a "no" answer is a RECORDED disclosed-skip in the disclosure
  record — no re-ask loop, no silent skip. (F9Q1 Agreed 2026-09-21; band correction 2026-09-22.)

### 2.5 Nested-git guard (F9Q3)

- F9-BS-05 — NESTED-GIT GUARD: inside a subdirectory of an existing repo, operate in place with ZERO
  git writes — Step 1 is skipped ONLY, Steps 2–4 continue, and the nested context is disclosed. Never
  create a nested repo. (F9Q3 Agreed 2026-09-21.)

### 2.6 Git init

- F9-BS-06 — GIT INIT: `git init` runs only if a repo is absent; no initial commit, no push ever
  (Q5 additive posture). `.gitignore` is appended only if absent (RESEARCH-BACKED rule — labeled in
  section 5). (Q5; research tgo-dowi.)

### 2.7 `.pi/settings.json` registration

- F9-BS-07 — `.pi/settings.json`: create-or-merge a packages registration entry without clobbering
  user content. ONE file path: `.pi/settings.json` (the earlier ".pi/settings registration" string is
  the ACTION; the file is `.pi/settings.json` — resolution recorded in `../DECISIONS.md`).
  Schema/merge shape pinned at build (section 7). (Q5; PRD.md:231-232.)

### 2.8 Beads setup (Q47 + research-backed, flagged)

- F9-BS-08 — BEADS SETUP: bd installed with the plugin when missing (installer selection + checksum
  verify per MANIFEST/F4/F6); bd init when `.beads` absent; then bd setup + advice append into its OWN
  clearly delimited AGENTS.md block under a SEPARATE marker namespace from the Step 4 plugin block
  (composition with F9-BS-09: each absent-check keys ONLY on its own markers; the F9-BS-10 policy
  applies to both blocks independently; marker string shapes stay section 7)
  (RESEARCH-BACKED DESIGN — no Q-line records this exact composition; flagged in sections 5–6 and
  `../DECISIONS.md`). Version floors bd >= 0.59.0 / dolt >= 2.1.0 (MANIFEST pin) run on the PRESENT
  branch too: a below-floor installation reads as NOT set up — upgrade is attempted through the same
  checksum-verified installer path with disclosure, bounded by the F9-BS-14 retry cap; refusal or
  failure parks under F3-SD-04a with disclosure. Never runs below-floor silently. (Q47; MANIFEST; F9Q7 Agreed 2026-09-22; research-flagged.)

### 2.9 AGENTS.md block (F9Q2)

- F9-BS-09 — AGENTS.md BLOCK: a clearly delimited, plugin-owned block appended only when absent —
  content: the thin always-on layer (retrieval-led priority, prose-first, Beads as the sole task
  tracker) + a provenance line (plugin version + date) + pointers to plugin docs. Target 50–100 lines
  (approved target, not an exact count). The Step 3 advice block (F9-BS-08) and this Step 4 plugin block
  use SEPARATE marker namespaces — neither absent-check reads the other's markers. User content OUTSIDE the blocks is never touched. Extensions
  belong outside the block. Exact marker strings and layer text = section 7 (shapes only, no invented
  strings). (F9Q2 Agreed 2026-09-21.)

### 2.10 User-edit policy (F9Q5)

- F9-BS-10 — USER-EDIT POLICY (ALL plugin-owned surfaces — both AGENTS.md blocks, the `.pi/settings.json`
  registration entry, `.gitignore` additions, the Beads advice block): absent/deleted surface → the
  next check DISCLOSES and ASKS ("block missing — re-add?") — never a silent re-add. Modified surface
  (markers intact, content changed) → the user's edit WINS; disclose divergence from the shipped version.
  Never overwrite a user edit; never silently skip a missing layer. Each AGENTS.md block is governed
  independently under its own markers. (F9Q5 Agreed 2026-09-21; F9Q8 Agreed 2026-09-22.)

### 2.11 Re-check surface (F9Q4)

- F9-BS-11 — RE-CHECK SURFACE: prose-triggered re-check is the default ("check and fix the setup"
  re-runs the idempotent pass); an explicit user-invoked command is also permitted (prose-driven means
  none required, not none allowed). No slash command required (settled prose rule). (F9Q4 Agreed 2026-09-21.)

### 2.12 Trust posture (F9Q6 + Q46)

- F9-BS-12 — TRUST POSTURE: bootstrap NEVER pauses for a trust prompt (always-trust pre-configured);
  trust is not permission — the permission system (F2) governs actions. The recorded trust auto-install
  race resolves FAIL-CLOSED: the affected step parks and discloses under the F3-SD-04a park lifecycle —
  never prompts. An F2 permission denial mid-step parks THAT step fail-closed the same way while
  remaining independent steps continue with disclosure — a mid-order park never aborts the whole pass
  when independent steps remain. (F9Q6 + Q46 Agreed 2026-09-21; band correction 2026-09-22.)

### 2.13 Invariance and spec-only status

- F9-BS-13 — F1–F8 requirements stand unchanged by anything in this feature; no seat,
  budget, ceiling, gate, evidence, license, platform, model, or prose/skill rule moves here. All
  blocking in sections 2.1–2.12 and 2.15 is a SPEC requirement, not proven runtime implementation —
  enforcement is unverified until probes decide (section 7). (F1–F8 invariance; spec-only status.)

### 2.14 Control classification (SPEC requirement; runtime unverified)

Each control is classed by actual function. Preventive means the SPEC requires
it to block; nothing here claims the runtime implements it — enforcement is
unverified until probes decide.

| Control (requirement) | Class | Actual function |
|---|---|---|
| Nested-guard zero git writes; never create a nested repo (F9-BS-05) | Preventive (SPEC requirement, NOT proven implementation) | blocks git writes and nested-repo creation inside an existing repo |
| No-clobber only-when-absent appends; user content outside the block never touched (F9-BS-06, F9-BS-07, F9-BS-09) | Preventive (SPEC requirement, NOT proven implementation) | blocks clobbering of user files and user AGENTS.md content |
| No automatic commits, pushes, or global installs (F9-BS-06) | Preventive (SPEC requirement, NOT proven implementation) | blocks commit/push/install side effects from bootstrap |
| Never pause for a trust prompt; fail-closed race park, never prompts (F9-BS-12) | Preventive (SPEC requirement, NOT proven implementation) | blocks trust-prompt interruption and fail-open race resolution |
| Never overwrite a user edit; never silent re-add, on any plugin-owned surface (F9-BS-10) | Preventive (SPEC requirement, NOT proven implementation) | blocks silent user-edit overwrite and silent block re-add |
| Retry-cap park as visible parked-failure, never already-set-up (F9-BS-14) | Detective | surfaces repeated failure after the fact and routes it to a visible F3-SD-04a park |
| Blind full rerun refused; already-set-up skips (F9-BS-04) | Preventive (SPEC requirement, NOT proven implementation) | blocks clobber-risk full reruns |
| Slash-command and re-check bails (F9-BS-01) | Preventive (SPEC requirement, NOT proven implementation) | blocks bootstrap firing on command input or re-check paths |
| NeedsSetup signal checks per step (F9-BS-02) | Detective | surfaces which steps are missing after the fact and routes each to its step |
| Divergence and nested-context disclosures; failure-cap records (F9-BS-05, F9-BS-10) | Detective | surfaces divergence, nesting, and repeated failures after the fact and routes them to disclosure or park |
| Roster-independent prose assessments of setup state | Advisory judgment alone; preventive only when paired with the gate | classification advises, the gate enforces |

### 2.15 Retry cap (research-recorded rule, promoted)

- F9-BS-14 — RETRY CAP: after 3 failures a step parks as a VISIBLE parked-FAILURE under the single
  F3-SD-04a park semantics — never labeled already-set-up, never readable as success by later passes.
  The park is re-attemptable via re-check or explicit user action. ONE park semantics in this spec
  (F3-SD-04a); no second kind. (Research-recorded tgo-dowi, promoted from constraint C8; band correction 2026-09-22.)

## 3. Constraints

C1. F9Q1–F9Q6 govern where they conflict with earlier readings
inside this scope; F1/F2/F3/F4/F5/F6/F7/F8 stand where this spec does not narrow them. C2. No
re-deciding anything settled — Q1–Q51, F1Q1–F5Q5, BQ1–BQ8, F6Q1–F6Q7, F7Q1–F7Q5, F8Q1–F8Q9 (F8-Q4
deferred) stand; this spec cross-references, never re-decides. C3. No automatic
commits, pushes, or global installs — settled (Q5); no invented installer commands. C4. No invented
marker strings, schema/merge shapes, config keys, kill-switch wiring, retry bookkeeping, or line counts
beyond the approved 50–100-line target — unknowns in section 7 stay open. C5. Never a blind full rerun;
never park when the path is clear; idempotent rerun required. C6. Never overwrite a user edit; never a
silent re-add; never silently skip a missing layer — every user-edit outcome discloses or asks, on every
plugin-owned surface (both AGENTS.md blocks, the `.pi/settings.json` registration entry, `.gitignore`
additions, the Beads advice block). C7. Kill
switches exist (setup.enabled, autoInstallBeads, autoInitGit, autoInitPiSettings — RESEARCH-RECORDED
names, pinned at build; SEPARATE scope from the F6 self-update switch). C8. Setup retry cap = 3 failures then park as a VISIBLE parked-failure under F3-SD-04a (research-recorded; promoted to F9-BS-14) — never labeled already-set-up. C9. Linux follows the F6-PD-09 best-effort posture
(composition); no platform rule moves here. C10. Spec-only status: every block is a SPEC requirement
with enforcement unverified until probes decide. C11. Controls are classed preventive,
detective, or advisory by actual function (section 2.14); SPEC-required
blocking is not proven implementation. C12. All scenarios FUTURE — not executed; no tests run.

~~~~


## Full supplementary source contracts (§7)

These verbatim sections preserve downstream obligations, design proposals, explicit deferrals, and unresolved contracts associated with the definition rows. A proposal or historical probe direction is not newly approved by inclusion.

### Verbatim F1 supplementary contracts — `docs/features/agent-roles.md:336–356`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

1. Host APIs, tool names, validation schemas for typed Beads operations and scoped reads.
2. Permission-extension choice, per-seat policy encoding, allowlists (including any Seeker
   shell), security tests.
3. Subagent/session framework, scheduler locks, dispatch/queuing, worktree placement and
   identity algorithms.
4. Session-persistence format, progress-file schema evolution, resume/crash-recovery for
   parallel seats.
5. Bounded-retry numbers for crash/timeout/unavailability.
6. Fairness, preemption, TTL, eviction under ceiling pressure — explicitly not invented here.
7. Worktree/branch naming, integration-branch merge policy, hash/pointer formats for plan and
   verdict records.
8. Model SKU pins and named backup per seat (Stage A Q10/Q41–Q43 track), live-picker
   procedure.
9. Combined-check content per task type, integration-check content per merge type.
10. Machine-wide cap configuration surface and default-change procedure (default 8).
11. Coordination protocol for shared external resources across worktrees.
12. Empirical proof that chosen Pi hooks, models, adapters enforce sections 2–3; probes and
    pilot decide.

~~~~

### Verbatim F2 supplementary contracts — `docs/features/permissions.md:260–280`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed decisions (user confirms before build):

1. Seeker/Expert read-only matrix in section 2.5 (typed set, gap-shell shape, no wildcard prefixes).
2. Normalized counting key role/action/target/policy-reason per task (section 2.3 item 4).
3. Persistent-grant lifetime and store: global versus project, exact TTL shape — no default set here.
4. Protected-path default list extensions beyond Git metadata/credentials/dependency locations.
5. Machine-wide cap configuration surface and default-change procedure (default 8).

Implementation probes (runtime evidence before build claims):

1. Pi interception coverage for every tool/API surface including MCP/proxy/worktree aliases.
2. Shell-evasion battery: compound/redirection/interpreter, env overrides, pagers, option injection,
   symlink/traversal, Windows-shell equivalents, `bd` bookkeeping, executable overrides — or typed
   alternatives where tests fail.
3. Registry/hook/parser/library behavior as version-specific assumptions, re-verified live.
4. donsetch/permission-extension/subagent-adapter pins and AGPL boundary review (owned elsewhere).
5. Cancellation and side-effect ledger behavior; no rollback promised until measured.
6. Refusal/disclosure verbatim strings at spec review plus the pre-pilot gate.

~~~~

### Verbatim F3 supplementary contracts — `docs/features/sdd-workflow.md:327–354`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Revision-pointer and hash-reference formats for spec revisions, verdicts, and Beads links.
2. Refusal/disclosure verbatim strings for deviation, pause, conflict-ask, and waiver outcomes.
3. Machine-wide cap and ceiling interplay with pause/park pressure (F1-AR-10 counts hold; queuing under pause is unspecified).

Implementation probes (runtime evidence before build claims):

1. Runtime guard interception coverage across every tool/API surface; coverage
   unresolved here.
2. Semantic-drift detection capability; detection is not guaranteed by this
   spec.
3. Cancellation propagation and side-effect ledger behavior; pause promises no
   rollback.
4. Empirical proof that chosen Pi hooks, guards, models, or adapters enforce
   sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. Same-model review anchoring risk remains; the fresh-session artifact packet is the mitigation
   on record, not a fix (`EVIDENCE.md` section 5 item 8).
2. Seeker allowlist, permission-extension choice, and registry/hook/parser behavior stay unverified
   until probes (`EVIDENCE.md` sections 2–4).
3. Donsetch pinning, interface choice, and AGPL boundary review are owned
   elsewhere and unchanged here.

~~~~

### Verbatim F4 supplementary contracts — `docs/features/beads-integration.md:319–352`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Typed operation set and validation schemas for Dispatcher Beads mutations
   and scoped specialist reads.
2. Compatibility plus project-identity check content and its record shape.
3. Pending-operation and result journal schema, retention, and explicit non-authority marking.
4. Dependency validation content and ready-work computation for scheduling.
5. Refusal/disclosure verbatim strings for adoption, reconcile, outage, ownership-ask, and retry-park outcomes.

Implementation probes (runtime evidence before build claims):

1. Live-tracker read freshness and pre-action check coverage across every
   tool/API surface; observation gaps stay open.
2. Outage detection and restore-reconcile behavior under real disconnects.
3. Operation-identity availability in live Beads evidence; no idempotency-key
   support asserted until observed.
4. Cross-worktree project-identity algorithm and multi-root behavior
   (EVIDENCE omissions inventory item 1 only; item 2 scope overlap is not identity).
5. Run-level coordination and residual race behavior; no atomicity claimed
   until measured.
6. Empirical proof that chosen Beads binaries, Pi hooks, guards, or adapters
   enforce sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. CLI spellings, API shapes, lease TTLs, store schemas, and exact install commands
   are explicitly unknown here; prior unverified version claims (including remembered bd or dolt floors) are not reused as sources.
2. Same-model review anchoring risk remains; the fresh-session artifact packet
   is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
3. Donsetch pinning, interface choice, and AGPL boundary review are owned
   elsewhere and unchanged here.

~~~~

### Verbatim F5 supplementary contracts — `docs/features/delegated-sessions.md:319–352`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Safe-isolation mechanism for handover when stop cannot be confirmed.
2. Adapter mechanics distinguishing same-policy lazy loading from skill/tool definition, version, or grant drift subject to identity checks.
3. Visible configurable retention limits by class; exact values NOT selected.
4. Refusal/disclosure verbatim strings for resume-refuse, cancel, handover-block,
   recovery-escalate, rollover, authority-park, and over-cap-ask outcomes.
5. Resume economy pilot metric (BQ4, user-approved 2026-09-21): the pilot must measure the resume-hit
   rate (how often the F5-DS-01 resume path actually fires under identity equality); if near-zero,
   always-fresh dispatch is a v2 simplification candidate. Resume stays for v1.

Implementation probes (runtime evidence before build claims):

1. Session resume, identity comparison, and stop/isolation behavior under real
   Pi runtime conditions.
2. Crash/timeout detection, reconcile coverage, and no-replay enforcement across
   every tool/API surface.
3. Outage detection and restore-reconcile behavior under real disconnects.
4. Operation-identity availability in live evidence; no idempotency-key support
   asserted until observed.
5. Empirical proof that chosen Pi hooks, guards, or adapters enforce sections
   2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. Same-model review anchoring risk remains; the fresh-session artifact packet
   is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
2. CLI spellings, API shapes, store schemas, and exact install commands are
   explicitly unknown here.
3. Donsetch pinning, interface choice, and AGPL boundary review are owned
   elsewhere and unchanged here.

~~~~

### Verbatim F6 supplementary contracts — `docs/features/platform-distribution.md:284–310`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Startup check scheduling and trigger taxonomy (configurable intervals — no values set here), staging-slot layout, and next-restart activation mechanics.
2. Install-record schema and update-log shape (old→new versions plus trigger), kept-prior retention under a configurable disk bound with disclose-and-ask over cap (the F5-DS-09 pattern; no values set here), kill-switch config key, and activation-lock behavior (concurrent activation refused). The kill-switch state, kept prior, and revert capability live in the install record and survive both updates and the split. Design, recorded 2026-09-21; user may object.
3. Refusal/disclosure verbatim strings for SHA-mismatch, downgrade-refuse, failure-keeps-current, kill-switch-off, unsupported-OS refuse, degraded banner, and override-flag outcomes.
4. Product-repo extraction checklist: docs-root move, source/test/artifact cutover, beads-store init, links/exports manifest, and reference repair owned by the Dispatcher.
5. AGPL boundary review outline for user sign-off; donsetch artifact pin record shape (version + source URL + SHA).
6. Health gate (user-decided 2026-09-21 (BQ8)) — startup failure after activation triggers ONE automatic revert to the kept prior (logged, disclosed); a second consecutive failure parks for the user (no infinite loop).
7. Channel outage (GitHub unreachable or auth failure) during install or check keeps the current state and warns — never a partial install. Design, recorded 2026-09-21; user may object.
8. Out-of-band SHA publication or signing as a v2 hardening item (same-channel risk accepted for v1 per BQ7). User-decided 2026-09-21.

Implementation probes (runtime evidence before build claims):

1. Git-tag install, SHA verification, and drift-notice behavior on Windows and macOS under real Pi runtime conditions.
2. Staging-and-swap proof: pre-swap integrity verification against the recorded SHA, next-restart-only activation, failure-keeps-current with no bricked state, and kill-switch enforcement.
3. Unsupported-OS detection accuracy: prerequisite-failure refusal vs best-effort warn-and-continue, banner display at install and runtime, override-flag path, stricter-on-uncertain fallback.
4. Keyless retrieval cap behavior with verbatim 429 recording.
5. Empirical proof that chosen Pi hooks, guards, installers, or adapters enforce sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. Same-model review anchoring risk remains; the fresh-session artifact packet is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
2. Tag names, URLs, SHA string formats, intervals, package names beyond those on record, CLI spellings, paths, and banner strings are explicitly unknown here.
3. Extension picks, Node re-pin, candidate-backend selection, and exact donsetch artifact are spec-phase pins, explicitly not selected here.

~~~~

### Verbatim F7 supplementary contracts — `docs/features/models-presets.md:287–313`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Preset file schema and storage layout for the two presets plus shipped common config (separation enforced, no merge path).
2. Live-picker UX and SKU pin-record shape (exact id strings, variant-cap strings, alias-resolution evidence for the gpt-5.6 alias).
3. Status-board usage-line format and threshold config keys (no values set here); warning verbatim strings for provider-signaled pressure, absent-data disclosure, backup notice, and cost-ceiling breach escalation.
4. Assignment-change log shape (provenance, change, scope) and the Dispatcher-interprets plus Writer-applies validated mechanism (F2Q6 pattern).
5. Pilot-metric collection design for implementer-model tier vs first-pass review-pass rate, owned by the validation-harness spec — record-only in v1 with no binding decision rule, measured SEPARATELY for plan-shaped/mechanical vs judgment-heavy task classes per the F7-MP-12 Fusion falsifier boundary; any future binding threshold requires a user decision.
6. MiMo V2.6 Pro transcription confirmed by user 2026-09-21 ('Mimi' was a typo; MiMo V2.6 Pro is correct) — closed.
7. Shared event-record shape: one common event-record shape covering the usage line, threshold warnings, backup notices, breach escalations, and the change log (strings and log-shape items above stay — this unifies the record).

Implementation probes (runtime evidence before build claims):

1. Runtime enforcement that the fixed assignment actually binds each seat: modelScope enforce/strict as the only true hard per-seat block — listed as a probe, not a proven mechanism.
2. Backup-dispatch proof on both paths: fresh session plus logged notice before abort, affected-branch parking, no identity-equality shortcut.
3. Disclosure-surface proof: running usage line accuracy, provider-signaled warnings only (no fabrication), absent-data disclosure, no quota auto-switch, cost-ceiling disclose-and-escalate.
4. Change-authority proof: user-direct and explicit-instruction paths apply with records; seat-initiated and automatic reassignments refuse.
5. Empirical proof that chosen Pi hooks, guards, pickers, or adapters enforce sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. SKU id strings, variant-cap strings beyond the table, threshold values, and prices are explicitly unknown here — pinned or configured at build, never invented.
2. Same-model review anchoring risk remains; the fresh-session artifact packet is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
3. Qwen 3.8 Flash review-seat caveats (self-verification parse failures in eval, max-variant budgetTokens truncation bug, 429 storms, leaked reason tags) stand as the STANDING risk note — it is the Expert personal-path backup; Kimi-K3 was disqualified on cost per the verified Go sheet (https://opencode.ai/docs/go/, read 2026-09-21), not new findings.
4. Cost-note completeness per the same verified Go sheet (read 2026-09-21): MiMo-V2.6-Pro = $0.435/$0.87 per 1M, $15 monthly limit (~3,250 requests/5h); DeepSeek V4.1 Flash quota promo ($15→$60) ENDS 2026-09-27 — record the expiry so the Dispatcher-backup quota drop is not a surprise.

~~~~

### Verbatim F8 supplementary contracts — `docs/features/prose-skills.md:295–322`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Build-schema shape for per-seat budget enforcement (targets, caps, refusal behavior) — no values beyond the recorded 500/1000 set here.
2. Trim-and-disclose record shape (what was trimmed, in what order, what was disclosed) and user-escalation verbatim strings.
3. Required-workflow declaration schema and deterministic-loading mechanics (how "required" is marked, how the Dispatcher proves no drop).
4. Seat-filtered skill-metadata shape and on-demand body-loading mechanics (what metadata ships per seat, what triggers a body load).
5. Local user-managed directory layout and admission checks (never-grants enforcement, user-license recording, auto-fetch/store refusal) — no paths set here.
6. Whole-prompt measurement procedure (how schemas, policy, and handoff material are counted at build; exposure-budget values and warnings are configuration, no values set here) — procedure is engineering, owned here as an open item.
7. Skill-packaging layout inside the plugin artifact and whole-artifact update proof via the F6-PD-04 path.
8. Prose-invocation recognition behavior (how prose maps to skills without slash commands) — recognition only, never permission.

Implementation probes (runtime evidence before build claims):

1. Build-schema proof: over-cap prompts actually refuse assembly per seat.
2. Runtime breach proof: trim-and-disclose order (bodies first, evidence second), disclosure record, user escalation when still over, no silent trim.
3. Required-loading proof: required skills load deterministically; Dispatcher-added extras allowed; drops refused.
4. Permission-invariance proof: loading or skipping a skill changes no permission; skill text grants nothing under adversarial text.
5. Lifecycle proof: skills ship inside the artifact and update only through the whole-artifact staging-and-swap path.
6. Empirical proof that chosen Pi hooks, registries, loaders, or adapters enforce sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. Skill bodies, token counts beyond 500/1000, directory paths, config keys, schemas, and measurement tooling are explicitly unknown here — downstream, never invented.
2. Same-model review anchoring risk remains; the fresh-session artifact packet is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
3. License verdicts for the 11 pending fetches (F6Q4) are spec-phase pins, explicitly not decided here — the mattpocock-family gate stays conditional until then.

~~~~

### Verbatim F9 supplementary contracts — `docs/features/bootstrap-init.md:304–333`

~~~~markdown
## 7. Downstream unresolved contracts (not decided here)

Review-needed engineering proposals (confirm before build):

1. Exact AGENTS.md marker strings and thin-layer text (shapes only here — no strings invented).
2. `.pi/settings.json` schema/merge shape for the packages registration entry (no schema set here).
3. Kill-switch wiring for setup.enabled, autoInstallBeads, autoInitGit, autoInitPiSettings (RESEARCH-RECORDED names, pinned at build; scope SEPARATE from the F6 self-update switch).
4. Retry bookkeeping for the setup retry cap (3 failures then VISIBLE parked-failure under F3-SD-04a per F9-BS-14, research-recorded) — counting scope and park record shape.
5. bd setup + advice-append composition mechanics (RESEARCH-BACKED design — confirm the exact command sequence at build).
6. Installer selection and checksum-verify mechanics shared with MANIFEST/F4/F6 (no commands set here).
7. Explicit user-invoked re-check command shape (permitted, not required — name and binding downstream).
8. Provenance-line format (plugin version + date) and plugin-doc pointer targets.
9. Monorepo/multi-root project-root determination (v1 assumes the session working directory as single root).

Implementation probes (runtime evidence before build claims):

1. Trigger proof: first-prose fires once; slash-command input bails; re-check paths bail.
2. Partial-repair proof: only missing steps run in canonical order; already-set-up passes with zero writes.
3. Nested-guard proof: zero git writes inside a nested repo; Steps 2–4 still complete with disclosure.
4. No-clobber proof: existing settings, git state, and AGENTS.md user content survive adversarial pre-existing content.
5. User-edit proof: missing block discloses-and-asks; modified block wins with divergence disclosed.
6. Trust proof: no trust-prompt pause across a full bootstrap; injected race parks fail-closed under F3-SD-04a.
7. Empirical proof that chosen Pi hooks, installers, or adapters enforce sections 2–3; probes and pilot decide.

Evidence limitations carried from Stage A:

1. Marker strings, schema/merge shapes, kill-switch wiring, retry bookkeeping, installer commands, and exact line counts beyond the 50–100 target are explicitly unknown here — downstream, never invented.
2. Same-model review anchoring risk remains; the fresh-session artifact packet is the mitigation on record, not a fix (`EVIDENCE.md` section 5 item 8).
3. The bd setup + advice-append composition, slash-bail, `.gitignore`-if-absent, retry cap 3, and kill-switch names are research-recorded (tgo-dowi), not user-decided — flagged wherever they appear.

~~~~
