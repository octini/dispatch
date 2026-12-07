// Dispatch STAGE A — F13-VH-02 coverage-mapping table (dispatch-47k).
// Spec authority: docs/features/validation-harness.md F13-VH-02 (F13-Q2) +
// docs/v2-migration/PLAN.md:65-67 (V2: expand to every stable ID + adversarial,
// preserve IDs) + the advisory rider (dispatch-10p 2026-12-04; DECISIONS 1662-1664).
//
// The MAP is advisory; the NAMED TESTS are evidence. Completion = mapping
// completeness (every F1–F12 ID accounted). Enforcement = missing-mapping
// BLOCKS (checkCoverage in ./index.js; wired in F13-B). Stage A builds the
// table + the check's data; F13-B wires the enforcement point.
//
// Buckets: executable (existing suite item), authored (Stage-A adversarial
// item in dispatch-47k-stage-a.test.ts), acceptance-matrix (traceable, not
// automated — live halves, model-dependent, user-sign-off, invariance).
// Location recorded: docs/validation-acceptance-matrix.md.
import type { CoverageEntry } from "./index.js";

export type CoverageBucket = "executable" | "authored" | "acceptance-matrix";

export interface MappedCoverageEntry extends CoverageEntry {
  bucket: CoverageBucket;
  /** Human-readable evidence: test file/it-block or AM row id + rationale. */
  evidence: string;
}

/** Every F1–F12 stable requirement ID (151: F3 includes SD-03a/SD-04a). */
export const REQUIREMENT_UNIVERSE: readonly string[] = [
  "F1-AR-01","F1-AR-02","F1-AR-03","F1-AR-04","F1-AR-05","F1-AR-06","F1-AR-07","F1-AR-08","F1-AR-09","F1-AR-10","F1-AR-11","F1-AR-12","F1-AR-13","F1-AR-14",
  "F2-PE-01","F2-PE-02","F2-PE-03","F2-PE-04","F2-PE-05","F2-PE-06","F2-PE-07","F2-PE-08","F2-PE-09","F2-PE-10","F2-PE-11","F2-PE-12","F2-PE-13",
  "F3-SD-01","F3-SD-02","F3-SD-03","F3-SD-03a","F3-SD-04","F3-SD-04a","F3-SD-05","F3-SD-06","F3-SD-07","F3-SD-08","F3-SD-09","F3-SD-10","F3-SD-11","F3-SD-12",
  "F4-BI-01","F4-BI-02","F4-BI-03","F4-BI-04","F4-BI-05","F4-BI-06","F4-BI-07","F4-BI-08","F4-BI-09","F4-BI-10","F4-BI-11","F4-BI-12",
  "F5-DS-01","F5-DS-02","F5-DS-03","F5-DS-04","F5-DS-05","F5-DS-06","F5-DS-07","F5-DS-08","F5-DS-09","F5-DS-10","F5-DS-11","F5-DS-12",
  "F6-PD-01","F6-PD-02","F6-PD-03","F6-PD-04","F6-PD-05","F6-PD-06","F6-PD-07","F6-PD-08","F6-PD-09","F6-PD-10","F6-PD-11","F6-PD-12",
  "F7-MP-01","F7-MP-02","F7-MP-03","F7-MP-04","F7-MP-05","F7-MP-06","F7-MP-07","F7-MP-08","F7-MP-09","F7-MP-10","F7-MP-11","F7-MP-12",
  "F8-PS-01","F8-PS-02","F8-PS-03","F8-PS-04","F8-PS-05","F8-PS-06","F8-PS-07","F8-PS-08","F8-PS-09","F8-PS-10","F8-PS-11","F8-PS-12","F8-PS-13",
  "F9-BS-01","F9-BS-02","F9-BS-03","F9-BS-04","F9-BS-05","F9-BS-06","F9-BS-07","F9-BS-08","F9-BS-09","F9-BS-10","F9-BS-11","F9-BS-12","F9-BS-13","F9-BS-14",
  "F10-WR-01","F10-WR-02","F10-WR-03","F10-WR-04","F10-WR-05","F10-WR-06","F10-WR-07","F10-WR-08","F10-WR-09","F10-WR-10","F10-WR-11","F10-WR-12","F10-WR-13","F10-WR-14",
  "F11-DM-01","F11-DM-02","F11-DM-03","F11-DM-04","F11-DM-05","F11-DM-06","F11-DM-07","F11-DM-08","F11-DM-09","F11-DM-10","F11-DM-11","F11-DM-12",
  "F12-WC-01","F12-WC-02","F12-WC-03","F12-WC-04","F12-WC-05","F12-WC-06","F12-WC-07","F12-WC-08","F12-WC-09",
] as const;

function suite(item: string): [{ kind: "suite-item"; item: string }] {
  return [{ kind: "suite-item", item }];
}

function row(r: string): [{ kind: "acceptance-matrix-row"; row: string }] {
  return [{ kind: "acceptance-matrix-row", row: r }];
}

/**
 * Full map: every universe ID appears exactly once.
 * Control classes follow the spec sections (preventive blocks; detective
 * surfaces; advisory invariance). Preventive rows always carry a FULL
 * adversarial scenario (P-ID or SDD/P-HIDE label); detective/advisory may
 * carry null. Evidence names the test file/it-block (executable/authored)
 * or the AM row (acceptance-matrix).
 */
export const FULL_COVERAGE_MAP: readonly MappedCoverageEntry[] = [
  // F1 agent roles — executable via workflow/s-suite/v2-agents (preventive unless noted)
  { requirementId: "F1-AR-01", control: "preventive", adversarialScenario: "P-S10-drift-entry", targets: suite("s-suite.test.ts: S10 dispatcher stays the single entry"), bucket: "executable", evidence: "s-suite.test.ts: S10 single-entry" },
  { requirementId: "F1-AR-02", control: "preventive", adversarialScenario: "P-S3-artifact-edit", targets: suite("s-suite.test.ts: S3 dispatcher holds no artifact-edit authority; v2-agents.test.ts: per-seat authority"), bucket: "executable", evidence: "s-suite.test.ts: S3 + v2-agents.test.ts" },
  { requirementId: "F1-AR-03", control: "preventive", adversarialScenario: "P-S5-escalation", targets: suite("s-suite.test.ts: S5 conflicting instructions"), bucket: "executable", evidence: "s-suite.test.ts: S5" },
  { requirementId: "F1-AR-04", control: "preventive", adversarialScenario: "P-S6-self-adjudication", targets: suite("s-suite.test.ts: S6 seat never adjudicates its own verdict"), bucket: "executable", evidence: "s-suite.test.ts: S6" },
  { requirementId: "F1-AR-05", control: "preventive", adversarialScenario: "P-S1-unavailable", targets: suite("s-suite.test.ts: S1/S4 unavailable parks"), bucket: "executable", evidence: "s-suite.test.ts: S1/S4" },
  { requirementId: "F1-AR-06", control: "preventive", adversarialScenario: "A-PARALLEL-08", targets: suite("stage-a: dispatch-47k-stage-a.test.ts: A-PARALLEL-08 parallel Writer+Seeker batch"), bucket: "authored", evidence: "dispatch-47k-stage-a.test.ts: F1-AR-06 A-PARALLEL-08 against DispatchScheduler" },
  { requirementId: "F1-AR-07", control: "preventive", adversarialScenario: "P-S5-read-only-first", targets: suite("s-suite.test.ts: S5 read-only-first; S10 overlap identified"), bucket: "executable", evidence: "s-suite.test.ts: S5/S10" },
  { requirementId: "F1-AR-08", control: "preventive", adversarialScenario: "P-overlap-disjoint", targets: suite("s-suite.test.ts: S10 overlap identified + disjoint preferred"), bucket: "executable", evidence: "s-suite.test.ts: S10" },
  { requirementId: "F1-AR-09", control: "preventive", adversarialScenario: "A-GIT-12", targets: suite("stage-a: dispatch-47k-stage-a.test.ts: A-GIT-12 worktree/branch/local-commit scope"), bucket: "authored", evidence: "dispatch-47k-stage-a.test.ts: F1-AR-09 A-GIT-12 against integrateWorkspaceOutput" },
  { requirementId: "F1-AR-10", control: "preventive", adversarialScenario: "A-CEIL-W-13/A-CEIL-S-14/A-CEIL-E-15/A-CEIL-G-16", targets: suite("v2-host-foundation.test.ts: SCHED-SEAT-CEILING + SCHED-GLOBAL-CAP (F1Q9/F1Q11)"), bucket: "executable", evidence: "v2-host-foundation.test.ts:70-96 DispatchScheduler ceilings" },
  { requirementId: "F1-AR-11", control: "preventive", adversarialScenario: "P-S6-one-verdict", targets: suite("s-suite.test.ts: S6 2/3 majority + one verdict per revision"), bucket: "executable", evidence: "s-suite.test.ts: S6" },
  { requirementId: "F1-AR-12", control: "preventive", adversarialScenario: "P-combined-checks-fresh-expert", targets: suite("s-suite.test.ts: S6 combined checks + fresh Expert integration"), bucket: "executable", evidence: "s-suite.test.ts: S6" },
  { requirementId: "F1-AR-13", control: "preventive", adversarialScenario: "P-S5-envelope-binding", targets: suite("s-suite.test.ts: S5 delegation carries revision-bound envelope"), bucket: "executable", evidence: "s-suite.test.ts: S5" },
  { requirementId: "F1-AR-14", control: "preventive", adversarialScenario: "P-context-request-hold", targets: suite("workflow.test.ts: F1-AR-14 context-request hold"), bucket: "executable", evidence: "workflow.test.ts: context-request hold" },
  // F2 permissions — executable via gate/s-suite/surfaces (F2-PE-10 acceptance: live Windows soft, pivot-affected)
  { requirementId: "F2-PE-01", control: "preventive", adversarialScenario: "P-S3-credential-deny", targets: suite("s-suite.test.ts: S3 protected credential paths deny"), bucket: "executable", evidence: "s-suite.test.ts: S3" },
  { requirementId: "F2-PE-02", control: "preventive", adversarialScenario: "P-S3-ambiguous-deny-park", targets: suite("s-suite.test.ts: S3 ambiguous denies + parks; gate.test.ts: ambiguous denies"), bucket: "executable", evidence: "s-suite.test.ts: S3 + gate.test.ts" },
  { requirementId: "F2-PE-03", control: "preventive", adversarialScenario: "P-S3-protected-paths", targets: suite("s-suite.test.ts: S3 protected paths; gate.test.ts: F2-PE-03"), bucket: "executable", evidence: "s-suite.test.ts: S3 + gate.test.ts" },
  { requirementId: "F2-PE-04", control: "preventive", adversarialScenario: "P-S3-seeker-deny", targets: suite("s-suite.test.ts: S3 seeker edit refuses; gate.test.ts: deny-and-log"), bucket: "executable", evidence: "s-suite.test.ts: S3 + gate.test.ts" },
  { requirementId: "F2-PE-05", control: "preventive", adversarialScenario: "P-S9b-narrowed-permission", targets: suite("s-suite.test.ts: S9b narrowed permission refuses resume"), bucket: "executable", evidence: "s-suite.test.ts: S9b" },
  { requirementId: "F2-PE-06", control: "preventive", adversarialScenario: "P-S5-user-directed", targets: suite("s-suite.test.ts: S5 writer applies only validated user-directed change; gate.test.ts: ask-only writer"), bucket: "executable", evidence: "s-suite.test.ts: S5 + gate.test.ts" },
  { requirementId: "F2-PE-07", control: "preventive", adversarialScenario: "P-seeker-read-only-matrix", targets: suite("gate.test.ts:329-346 spawned seeker/expert sessions hold seat policy; v2-shell-allowlist.test.ts (F2-PE-07 header): deny unclassifiable shell"), bucket: "executable", evidence: "gate.test.ts:329-346 spawned seeker/expert seat policy + v2-shell-allowlist.test.ts (F2-PE-07 header)" },
  { requirementId: "F2-PE-08", control: "preventive", adversarialScenario: "P-ask-only-in-scope", targets: suite("gate.test.ts: ask-only writer in-scope; prompt-budget.test.ts: wiring"), bucket: "executable", evidence: "gate.test.ts" },
  { requirementId: "F2-PE-09", control: "preventive", adversarialScenario: "P-S9b-recurring-denial", targets: suite("s-suite.test.ts: S9b recurring denial parks"), bucket: "executable", evidence: "s-suite.test.ts: S9b" },
  { requirementId: "F2-PE-10", control: "preventive", adversarialScenario: "P-WIN-16-soft-banner", targets: row("AM-F2-PE-10"), bucket: "acceptance-matrix", evidence: "AM-F2-PE-10: Windows native soft-policy + banner is live-OS behavior; pivot-affected (macOS-only matrix); spec text unchanged" },
  { requirementId: "F2-PE-11", control: "preventive", adversarialScenario: "P-HIDE-13", targets: suite("s-suite.test.ts: P-HIDE-13a/b hidden-but-authorized/prohibited"), bucket: "executable", evidence: "s-suite.test.ts: S3-adjacent P-HIDE-13" },
  { requirementId: "F2-PE-12", control: "preventive", adversarialScenario: "P-traversal-redaction", targets: suite("s-suite.test.ts: S3 traversal denies + redaction; surfaces.test.ts: exhaust audit"), bucket: "executable", evidence: "s-suite.test.ts: S3 + surfaces.test.ts" },
  { requirementId: "F2-PE-13", control: "preventive", adversarialScenario: "P-replacement-unmapped-park", targets: suite("surfaces.test.ts: F2-PE-13 retrieval mappings; s-suite.test.ts: S3 unmapped parks"), bucket: "executable", evidence: "surfaces.test.ts + s-suite.test.ts: S3" },
  // F3 SDD workflow — executable via workflow/s-suite/dispatch-4sk (SD-12 cross-holds acceptance-owned)
  { requirementId: "F3-SD-01", control: "preventive", adversarialScenario: "P-combined-approval", targets: suite("workflow.test.ts: F3-SD-01/02 combined approval"), bucket: "executable", evidence: "workflow.test.ts" },
  { requirementId: "F3-SD-02", control: "preventive", adversarialScenario: "P-consequential-surfaced", targets: suite("workflow.test.ts: F3-SD-01/02 consequential surfaced first"), bucket: "executable", evidence: "workflow.test.ts" },
  { requirementId: "F3-SD-03", control: "preventive", adversarialScenario: "P-S10-drift-warn", targets: suite("s-suite.test.ts: S10 drift warns warn-only"), bucket: "executable", evidence: "s-suite.test.ts: S10" },
  { requirementId: "F3-SD-03a", control: "preventive", adversarialScenario: "P-S5-materiality-contest", targets: suite("s-suite.test.ts: S5 typed living-spec edits + reconcile-first"), bucket: "executable", evidence: "s-suite.test.ts: S5" },
  { requirementId: "F3-SD-04", control: "preventive", adversarialScenario: "P-S1-pause-affected", targets: suite("s-suite.test.ts: S1 pause affected; workflow.test.ts: F3-SD-03/04 pause/park"), bucket: "executable", evidence: "s-suite.test.ts: S1 + workflow.test.ts" },
  { requirementId: "F3-SD-04a", control: "preventive", adversarialScenario: "P-park-lifecycle-single", targets: suite("s-suite.test.ts: S1 park semantics F3-SD-04a; workflow.test.ts: park F3-SD-04a"), bucket: "executable", evidence: "s-suite.test.ts: S1 + workflow.test.ts" },
  { requirementId: "F3-SD-05", control: "preventive", adversarialScenario: "SDD-08/SDD-09", targets: suite("s-suite.test.ts: SDD-08 tiny record + SDD-09 promotion"), bucket: "executable", evidence: "s-suite.test.ts: S10-adjacent SDD-08/09" },
  { requirementId: "F3-SD-06", control: "preventive", adversarialScenario: "P-S5-conflicting-sources", targets: suite("s-suite.test.ts: S5 conflicting sources preserved; workflow.test.ts: F3-SD-06"), bucket: "executable", evidence: "s-suite.test.ts: S5 + workflow.test.ts" },
  { requirementId: "F3-SD-07", control: "preventive", adversarialScenario: "P-S10-impact-check", targets: suite("s-suite.test.ts: S10 impact check; workflow.test.ts: F3-SD-07 preventive continuation gate"), bucket: "executable", evidence: "s-suite.test.ts: S10 + workflow.test.ts" },
  { requirementId: "F3-SD-08", control: "preventive", adversarialScenario: "P-explicit-request-authority", targets: suite("workflow.test.ts: F3-SD-08 rides F2-PE-06 flow"), bucket: "executable", evidence: "workflow.test.ts" },
  { requirementId: "F3-SD-09", control: "preventive", adversarialScenario: "P-S6-revision-bound", targets: suite("s-suite.test.ts: S6 verdicts bind revision; dispatch-4sk-sdd-stage-c.test.ts: F3-SD-09 kernel"), bucket: "executable", evidence: "s-suite.test.ts: S6 + dispatch-4sk-sdd-stage-c.test.ts" },
  { requirementId: "F3-SD-10", control: "preventive", adversarialScenario: "P-S6-exceptions-noted", targets: suite("s-suite.test.ts: S6 accepted-with-exceptions; dispatch-4sk-sdd-stage-c.test.ts: F3-SD-10"), bucket: "executable", evidence: "s-suite.test.ts: S6 + dispatch-4sk" },
  { requirementId: "F3-SD-11", control: "preventive", adversarialScenario: "P-no-waiver-past-authority", targets: suite("workflow.test.ts: F3-SD-11 never-waive; dispatch-4sk-sdd-stage-c.test.ts: F3-SD-11"), bucket: "executable", evidence: "workflow.test.ts + dispatch-4sk" },
  { requirementId: "F3-SD-12", control: "advisory", adversarialScenario: null, targets: row("AM-F3-SD-12"), bucket: "acceptance-matrix", evidence: "AM-F3-SD-12: cross-holds owned elsewhere (roles/store/budgets/context/pause); trace to owning suites" },
  // F4 beads — executable via beads-tools/s-suite/v2-beads (BI-10 acceptance: live install, pivot-affected)
  { requirementId: "F4-BI-01", control: "preventive", adversarialScenario: "P-planning-research-decision", targets: suite("v2-beads.test.ts: F4-BI-01 planning/research/decision"), bucket: "executable", evidence: "v2-beads.test.ts" },
  { requirementId: "F4-BI-02", control: "preventive", adversarialScenario: "P-compatible-adoption", targets: suite("v2-beads.test.ts: F4-BI-02 compatible adoption"), bucket: "executable", evidence: "v2-beads.test.ts" },
  { requirementId: "F4-BI-03", control: "preventive", adversarialScenario: "P-live-tracker-governs", targets: suite("beads-tools.test.ts: verify-first lifecycle; pi-bridge.test.ts: F4-BI-03 reopen"), bucket: "executable", evidence: "beads-tools.test.ts + pi-bridge.test.ts" },
  { requirementId: "F4-BI-04", control: "preventive", adversarialScenario: "P-run-ownership-distinct", targets: suite("beads-tools.test.ts: run ownership; s-suite.test.ts: S1 ownership"), bucket: "executable", evidence: "beads-tools.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F4-BI-05", control: "preventive", adversarialScenario: "P-outage-no-claims", targets: suite("beads-tools.test.ts: outage park; s-suite.test.ts: S1 tracker outage refuses launches"), bucket: "executable", evidence: "beads-tools.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F4-BI-06", control: "preventive", adversarialScenario: "P-uncertain-safe-retry", targets: suite("beads-tools.test.ts: uncertain mutation safe retry"), bucket: "executable", evidence: "beads-tools.test.ts" },
  { requirementId: "F4-BI-07", control: "preventive", adversarialScenario: "P-beads-sole-tracker", targets: suite("beads-tools.test.ts: typed-tools-only; s-suite.test.ts: S10 Beads sole tracker"), bucket: "executable", evidence: "beads-tools.test.ts + s-suite.test.ts: S10" },
  { requirementId: "F4-BI-08", control: "preventive", adversarialScenario: "P-evidence-kinds-separated", targets: suite("beads-tools.test.ts: evidence kinds; s-suite.test.ts: S6 manual-closed separation"), bucket: "executable", evidence: "beads-tools.test.ts + s-suite.test.ts: S6" },
  { requirementId: "F4-BI-09", control: "preventive", adversarialScenario: "P-verify-before-schedule", targets: suite("beads-tools.test.ts: verify-then-mutate lock; s-suite.test.ts: S2 reachable validates live"), bucket: "executable", evidence: "beads-tools.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F4-BI-10", control: "preventive", adversarialScenario: "P-missing-binary-install", targets: row("AM-F4-BI-10"), bucket: "acceptance-matrix", evidence: "AM-F4-BI-10: missing binary installs with plugin on Windows+macOS is live-install behavior; pivot-affected (macOS-only matrix); spec text unchanged" },
  { requirementId: "F4-BI-11", control: "preventive", adversarialScenario: "P-dep-ready-validation", targets: suite("beads-tools.test.ts: dependency validation + living-spec edits"), bucket: "executable", evidence: "beads-tools.test.ts" },
  { requirementId: "F4-BI-12", control: "advisory", adversarialScenario: null, targets: row("AM-F4-BI-12"), bucket: "acceptance-matrix", evidence: "AM-F4-BI-12: F1 ceilings restated (3W/3S/2E + global-8); trace to F1-AR-10 v2-host-foundation.test.ts ceilings" },
  // F5 delegated sessions — executable via sessions/s-suite (DS-11 cross-holds acceptance-owned)
  { requirementId: "F5-DS-01", control: "preventive", adversarialScenario: "P-S1-resume-bar", targets: suite("sessions.test.ts: reuse bar; s-suite.test.ts: S1 guarded resume"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-02", control: "preventive", adversarialScenario: "P-identity-backup", targets: suite("sessions.test.ts: identity + backup"), bucket: "executable", evidence: "sessions.test.ts" },
  { requirementId: "F5-DS-03", control: "preventive", adversarialScenario: "P-terminal-never-reuse", targets: suite("sessions.test.ts: terminal refusals; pi-delegate.test.ts: cancelled never reused"), bucket: "executable", evidence: "sessions.test.ts + pi-delegate.test.ts" },
  { requirementId: "F5-DS-04", control: "preventive", adversarialScenario: "P-named-cancel-scope", targets: suite("sessions.test.ts: cancel scope; s-suite.test.ts: S1 named cancel"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-05", control: "preventive", adversarialScenario: "P-handover-gate", targets: suite("sessions.test.ts: handover gate; s-suite.test.ts: S1 still-writing blocks"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-06", control: "preventive", adversarialScenario: "P-crash-budget-2x", targets: suite("sessions.test.ts: crash budget; s-suite.test.ts: S1 third recovery refuses"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-07", control: "preventive", adversarialScenario: "P-rollover-envelope", targets: suite("sessions.test.ts: rollover; s-suite.test.ts: S1 planned rollover carries envelope"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-08", control: "preventive", adversarialScenario: "P-launch-authority", targets: suite("sessions.test.ts: launch authority; s-suite.test.ts: S1 revoked parks"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  { requirementId: "F5-DS-09", control: "preventive", adversarialScenario: "P-preservation-handback", targets: suite("sessions.test.ts: preservation; s-suite.test.ts: S9c evidence until handback"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts" },
  { requirementId: "F5-DS-10", control: "preventive", adversarialScenario: "P-outage-no-delegation", targets: suite("sessions.test.ts: outage guard; s-suite.test.ts: S9b tracker outage refuses"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S9b" },
  { requirementId: "F5-DS-11", control: "advisory", adversarialScenario: null, targets: row("AM-F5-DS-11"), bucket: "acceptance-matrix", evidence: "AM-F5-DS-11: cross-feature holds owned elsewhere; trace to owning suites" },
  { requirementId: "F5-DS-12", control: "preventive", adversarialScenario: "P-envelope-binding", targets: suite("sessions.test.ts: envelope binding; s-suite.test.ts: S1 revision-bound envelope"), bucket: "executable", evidence: "sessions.test.ts + s-suite.test.ts: S1" },
  // F6 platform distribution — 01-05 executable via update.test.ts; 06-08/10 authored Stage-A; 09/11/12 acceptance
  { requirementId: "F6-PD-01", control: "preventive", adversarialScenario: "P6-01-git-tag-primary", targets: suite("update.test.ts: git-tag primary, npm never a blocker"), bucket: "executable", evidence: "update.test.ts" },
  { requirementId: "F6-PD-02", control: "detective", adversarialScenario: null, targets: suite("update.test.ts: drift warn-only; s-suite.test.ts: S10 drift warns"), bucket: "executable", evidence: "update.test.ts + s-suite.test.ts: S10" },
  { requirementId: "F6-PD-03", control: "preventive", adversarialScenario: "P6-03-sha-sole-authority", targets: suite("update.test.ts: SHA sole authority; s-suite.test.ts: S10 SHA mismatch refuses"), bucket: "executable", evidence: "update.test.ts + s-suite.test.ts: S10" },
  { requirementId: "F6-PD-04", control: "preventive", adversarialScenario: "P6-05-staging-swap", targets: suite("update.test.ts: staging-and-swap pre-swap verify"), bucket: "executable", evidence: "update.test.ts" },
  { requirementId: "F6-PD-05", control: "preventive", adversarialScenario: "P6-never-downgrade", targets: suite("update.test.ts: never-downgrade + carve-out + BQ8 revert"), bucket: "executable", evidence: "update.test.ts" },
  { requirementId: "F6-PD-06", control: "preventive", adversarialScenario: "P6-06-product-repo-split", targets: suite("stage-a: dispatch-47k-stage-a.test.ts: split needs explicit user word"), bucket: "authored", evidence: "dispatch-47k-stage-a.test.ts: F6-PD-06 split adversarial" },
  { requirementId: "F6-PD-07", control: "preventive", adversarialScenario: "P6-07-license-verify-then-admit", targets: suite("stage-a: dispatch-47k-stage-a.test.ts: unverified source stays idea-level"), bucket: "authored", evidence: "dispatch-47k-stage-a.test.ts: F6-PD-07 license adversarial" },
  { requirementId: "F6-PD-08", control: "preventive", adversarialScenario: "P6-08-donsetch-separate-process", targets: suite("adapter.test.ts:393 AGPL separate-process boundary (subprocess-only, no linked surface, pinned command, no runner swap)"), bucket: "executable", evidence: "adapter.test.ts:393 AGPL separate-process boundary; unsigned-ship leg -> AM-F6-PD-08 (cross-ref AM-F10-WR-11)" },
  { requirementId: "F6-PD-09", control: "preventive", adversarialScenario: "P6-14-unsupported-os", targets: row("AM-F6-PD-09"), bucket: "acceptance-matrix", evidence: "AM-F6-PD-09: OS manifest + Win/macOS supported + Linux best-effort + banner is live-install behavior; pivot-affected (macOS-only CI); spec text unchanged" },
  { requirementId: "F6-PD-10", control: "preventive", adversarialScenario: "P6-10-node-floor", targets: suite("update.test.ts:217-223 below-floor Node refuses via classifyOs"), bucket: "executable", evidence: "update.test.ts:217-223 classifyOs floor; re-pin block -> F13-VH-10 checkRepin (VH-10 territory)" },
  { requirementId: "F6-PD-11", control: "advisory", adversarialScenario: null, targets: row("AM-F6-PD-11"), bucket: "acceptance-matrix", evidence: "AM-F6-PD-11: settled holds owned elsewhere (always-trust/bd/never-silent/keyless); trace to F2/F4/F10 suites" },
  { requirementId: "F6-PD-12", control: "advisory", adversarialScenario: null, targets: row("AM-F6-PD-12"), bucket: "acceptance-matrix", evidence: "AM-F6-PD-12: F1–F5 invariance; no rule moves here" },
  // F7 models — executable via seat-models/dispatch-cy0/v2-agents/s-suite (MP-11/12 acceptance-owned)
  { requirementId: "F7-MP-01", control: "preventive", adversarialScenario: "P-work-fixed-assignment", targets: suite("seat-models.test.ts: F7-MP-01 work-path fixed; s-suite.test.ts: S4 candidate SKUs"), bucket: "executable", evidence: "seat-models.test.ts + s-suite.test.ts: S4" },
  { requirementId: "F7-MP-02", control: "preventive", adversarialScenario: "P-personal-fixed-assignment", targets: suite("seat-models.test.ts: F7-MP-02 personal-path fixed"), bucket: "executable", evidence: "seat-models.test.ts" },
  { requirementId: "F7-MP-03", control: "preventive", adversarialScenario: "P-highest-variant", targets: suite("seat-models.test.ts: F7-MP-03 highest variant"), bucket: "executable", evidence: "seat-models.test.ts" },
  { requirementId: "F7-MP-04", control: "preventive", adversarialScenario: "P-S4-work-backup", targets: suite("dispatch-cy0-backup.test.ts: work backups Sol/Terra; s-suite.test.ts: S4 backup fresh"), bucket: "executable", evidence: "dispatch-cy0-backup.test.ts + s-suite.test.ts: S4" },
  { requirementId: "F7-MP-05", control: "preventive", adversarialScenario: "P-S4-personal-backup", targets: suite("dispatch-cy0-backup.test.ts: personal backups; s-suite.test.ts: S4 backup fresh"), bucket: "executable", evidence: "dispatch-cy0-backup.test.ts + s-suite.test.ts: S4" },
  { requirementId: "F7-MP-06", control: "preventive", adversarialScenario: "P-S4-backup-fresh", targets: suite("dispatch-cy0-backup.test.ts: backup fresh dispatch; s-suite.test.ts: S4 never on revoked authority"), bucket: "executable", evidence: "dispatch-cy0-backup.test.ts + s-suite.test.ts: S4" },
  { requirementId: "F7-MP-07", control: "detective", adversarialScenario: null, targets: suite("dispatch-cy0-disclosure.test.ts: usage line + threshold warnings"), bucket: "executable", evidence: "dispatch-cy0-disclosure.test.ts" },
  { requirementId: "F7-MP-08", control: "preventive", adversarialScenario: "P-quota-no-autoswitch", targets: suite("dispatch-cy0-disclosure.test.ts: cost ceiling; no auto-switch on quota"), bucket: "executable", evidence: "dispatch-cy0-disclosure.test.ts" },
  { requirementId: "F7-MP-09", control: "preventive", adversarialScenario: "P-user-only-edits", targets: suite("s-suite.test.ts: S4 user-only assignment edits"), bucket: "executable", evidence: "s-suite.test.ts: S4" },
  { requirementId: "F7-MP-10", control: "preventive", adversarialScenario: "P-no-model-pins", targets: suite("v2-agents.test.ts: no model pins, re-pin at build"), bucket: "executable", evidence: "v2-agents.test.ts" },
  { requirementId: "F7-MP-11", control: "advisory", adversarialScenario: null, targets: row("AM-F7-MP-11"), bucket: "acceptance-matrix", evidence: "AM-F7-MP-11: settled holds owned elsewhere (use-balance read-only etc.); trace to owning suites" },
  { requirementId: "F7-MP-12", control: "detective", adversarialScenario: null, targets: row("AM-F7-MP-12"), bucket: "acceptance-matrix", evidence: "AM-F7-MP-12: operating assumption user-validated; falsifier boundary record-only (F13-VH-06); trace to harness.test.ts recordCounters" },
  // F8 prose skills — executable via v2-skills/claims/prompt-budget (PS-10/11/12 acceptance-owned)
  { requirementId: "F8-PS-01", control: "preventive", adversarialScenario: "P-roster-canonical", targets: suite("v2-skills.test.ts: ROSTER per-seat names"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-02", control: "preventive", adversarialScenario: "P-budget-500-1000", targets: suite("v2-skills.test.ts: BUDGET core-only; dispatch-3yd-cap-invariant.test.ts: cap home"), bucket: "executable", evidence: "v2-skills.test.ts + dispatch-3yd" },
  { requirementId: "F8-PS-03", control: "preventive", adversarialScenario: "P-breach-park-escalate", targets: suite("v2-skills.test.ts: BREACH trim/park; prompt-budget.test.ts: F8-Q9 trim order"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-04", control: "preventive", adversarialScenario: "P8-08", targets: suite("v2-skills.test.ts:134 required bodies exempt + :147 required workflows deterministic (P8-08)"), bucket: "executable", evidence: "v2-skills.test.ts:134,147 P8-08 required-workflow" },
  { requirementId: "F8-PS-05", control: "preventive", adversarialScenario: "P-lazy-metadata", targets: suite("v2-skills.test.ts: LAZY filtered metadata"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-06", control: "preventive", adversarialScenario: "P-prose-invocation", targets: suite("v2-skills.test.ts: LAZY prose invocation"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-07", control: "preventive", adversarialScenario: "P-user-reserved-names", targets: suite("v2-skills.test.ts: USER reserved names"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-08", control: "preventive", adversarialScenario: "P-inside-artifact-lifecycle", targets: suite("v2-skills.test.ts: USER inside-artifact lifecycle"), bucket: "executable", evidence: "v2-skills.test.ts" },
  { requirementId: "F8-PS-09", control: "preventive", adversarialScenario: "P-whole-prompt-core", targets: suite("v2-skills.test.ts: BUDGET core-only; prompt-budget.test.ts: exposure bound"), bucket: "executable", evidence: "v2-skills.test.ts + prompt-budget.test.ts" },
  { requirementId: "F8-PS-10", control: "advisory", adversarialScenario: null, targets: row("AM-F8-PS-10"), bucket: "acceptance-matrix", evidence: "AM-F8-PS-10: house prose-discipline OUT OF SCOPE (F8-Q4 deferred)" },
  { requirementId: "F8-PS-11", control: "advisory", adversarialScenario: null, targets: row("AM-F8-PS-11"), bucket: "acceptance-matrix", evidence: "AM-F8-PS-11: F1–F7 invariance; no rule moves here" },
  { requirementId: "F8-PS-12", control: "advisory", adversarialScenario: null, targets: row("AM-F8-PS-12"), bucket: "acceptance-matrix", evidence: "AM-F8-PS-12: spec-only blocking; enforcement unverified until probes decide" },
  { requirementId: "F8-PS-13", control: "preventive", adversarialScenario: "P-claim-build-gate", targets: suite("v2-skills.test.ts: CLAIMS sourced/unsourced; claims.test.ts: F8-PS-13 build check"), bucket: "executable", evidence: "v2-skills.test.ts + claims.test.ts" },
  // F9 bootstrap — executable via bootstrap/v2-bootstrap/s-suite/installer (BS-13 acceptance-owned)
  { requirementId: "F9-BS-01", control: "preventive", adversarialScenario: "P-S7-trigger-bail", targets: suite("bootstrap.test.ts: trigger+bail; s-suite.test.ts: S7 trigger fires; v2-session-bootstrap.test.ts: V2 trigger"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-02", control: "preventive", adversarialScenario: "P-S7-needsetup-signals", targets: suite("bootstrap.test.ts: NEEDSETUP signals; s-suite.test.ts: S7 zero-write idempotence"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-03", control: "preventive", adversarialScenario: "P-canonical-step-order", targets: suite("bootstrap.test.ts: canonical order via partial repair; v2-session-bootstrap.test.ts: V2 partial repair"), bucket: "executable", evidence: "bootstrap.test.ts + v2-session-bootstrap.test.ts" },
  { requirementId: "F9-BS-04", control: "preventive", adversarialScenario: "P-S7-partial-repair", targets: suite("bootstrap.test.ts: partial-state repair; s-suite.test.ts: S7 only missing runs"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-05", control: "preventive", adversarialScenario: "P-S7-nested-guard", targets: suite("bootstrap.test.ts: nested-git guard; s-suite.test.ts: S7 nested skips git"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-06", control: "preventive", adversarialScenario: "P-git-init-absent-only", targets: suite("bootstrap.test.ts: surface follow-ups GIT INIT; s-suite.test.ts: S7 git discipline"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-07", control: "preventive", adversarialScenario: "P-settings-merge-no-clobber", targets: suite("v2-config-install.test.ts: create-or-merge without clobbering"), bucket: "executable", evidence: "v2-config-install.test.ts" },
  { requirementId: "F9-BS-08", control: "preventive", adversarialScenario: "P-below-floor-park", targets: suite("installer.test.ts: below-floor park; bootstrap.test.ts: below-floor bd; s-suite.test.ts: S7 verified path"), bucket: "executable", evidence: "installer.test.ts + bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-09", control: "preventive", adversarialScenario: "P-agents-block-absent-only", targets: suite("bootstrap.test.ts: AGENTS block append-only-when-absent (BS-09 path)"), bucket: "executable", evidence: "bootstrap.test.ts" },
  { requirementId: "F9-BS-10", control: "preventive", adversarialScenario: "P-user-edit-wins", targets: suite("bootstrap.test.ts: user-edit policy; s-suite.test.ts: S7 user edits win; v2-bootstrap-agents.test.ts"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-11", control: "detective", adversarialScenario: null, targets: suite("bootstrap.test.ts: re-check surface prose-triggered"), bucket: "executable", evidence: "bootstrap.test.ts" },
  { requirementId: "F9-BS-12", control: "preventive", adversarialScenario: "P-S7-trust-no-pause", targets: suite("bootstrap.test.ts: trust posture + F2 denial; s-suite.test.ts: S7 F2 denial parks step fail-closed"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  { requirementId: "F9-BS-13", control: "advisory", adversarialScenario: null, targets: row("AM-F9-BS-13"), bucket: "acceptance-matrix", evidence: "AM-F9-BS-13: F1–F8 invariance; no rule moves here" },
  { requirementId: "F9-BS-14", control: "preventive", adversarialScenario: "P-S7-retry-cap-3", targets: suite("bootstrap.test.ts: retry cap parked failure; s-suite.test.ts: S7 third failure parks visible"), bucket: "executable", evidence: "bootstrap.test.ts + s-suite.test.ts: S7" },
  // F10 retrieval — executable via retrieval-stack/adapter/s-suite (WR-11/13 acceptance-owned)
  { requirementId: "F10-WR-01", control: "preventive", adversarialScenario: "P10-hybrid-stack", targets: suite("retrieval-stack.test.ts: keyless trio + reserves + caps"), bucket: "executable", evidence: "retrieval-stack.test.ts" },
  { requirementId: "F10-WR-02", control: "preventive", adversarialScenario: "P-S3-call-sequence", targets: suite("adapter.test.ts: call sequence + AGPL boundary; s-suite.test.ts: S3 adapter path"), bucket: "executable", evidence: "adapter.test.ts + s-suite.test.ts: S3" },
  { requirementId: "F10-WR-03", control: "preventive", adversarialScenario: "P-seat-matrix", targets: suite("adapter.test.ts: seat matrix + writer approvals + list-only"), bucket: "executable", evidence: "adapter.test.ts" },
  { requirementId: "F10-WR-04", control: "preventive", adversarialScenario: "P-zero-paid-BYOK", targets: suite("adapter.test.ts: zero-paid/BYOK/unlocker; retrieval-stack.test.ts: anonymous default"), bucket: "executable", evidence: "adapter.test.ts + retrieval-stack.test.ts" },
  { requirementId: "F10-WR-05", control: "preventive", adversarialScenario: "P-context7-anon", targets: suite("retrieval-stack.test.ts: Context7 anonymous default"), bucket: "executable", evidence: "retrieval-stack.test.ts" },
  { requirementId: "F10-WR-06", control: "preventive", adversarialScenario: "P-exa-parallel-diversity", targets: suite("retrieval-stack.test.ts: Exa + Parallel keyed diversity slot"), bucket: "executable", evidence: "retrieval-stack.test.ts" },
  { requirementId: "F10-WR-07", control: "preventive", adversarialScenario: "P-trio-order", targets: suite("retrieval-stack.test.ts: trio order disclosed at build pin"), bucket: "executable", evidence: "retrieval-stack.test.ts" },
  { requirementId: "F10-WR-08", control: "preventive", adversarialScenario: "P-verbatim-429", targets: suite("adapter.test.ts: verbatim 429 + reserves + exhaustion disclosure"), bucket: "executable", evidence: "adapter.test.ts" },
  { requirementId: "F10-WR-09", control: "preventive", adversarialScenario: "P-evidence-stamp", targets: suite("adapter.test.ts: evidence stamp + divergent content; retrieval-stack.test.ts: source-carry"), bucket: "executable", evidence: "adapter.test.ts + retrieval-stack.test.ts" },
  { requirementId: "F10-WR-10", control: "preventive", adversarialScenario: "P-S3-read-only", targets: suite("adapter.test.ts: read-only refusal; s-suite.test.ts: S3 read-only retrieval"), bucket: "executable", evidence: "adapter.test.ts + s-suite.test.ts: S3" },
  { requirementId: "F10-WR-11", control: "preventive", adversarialScenario: "P10-19/30-agpl-signoff", targets: row("AM-F10-WR-11"), bucket: "acceptance-matrix", evidence: "AM-F10-WR-11: AGPL subprocess-only boundary is a user-signed ship-gate (procedure stays user-signed, docs-side); trace to signed review" },
  { requirementId: "F10-WR-12", control: "preventive", adversarialScenario: "P-gate-first-capability", targets: suite("adapter.test.ts: gate-first capability+operation+args+targets; s-suite.test.ts: S3 gate-first"), bucket: "executable", evidence: "adapter.test.ts + s-suite.test.ts: S3" },
  { requirementId: "F10-WR-13", control: "advisory", adversarialScenario: null, targets: row("AM-F10-WR-13"), bucket: "acceptance-matrix", evidence: "AM-F10-WR-13: F1–F9 invariance (one surface label only); trace to slice3-coverage note" },
  { requirementId: "F10-WR-14", control: "preventive", adversarialScenario: "P-surface-priming-first", targets: suite("retrieval-stack.test.ts: orderTools + adapter list-only bound disclosure"), bucket: "executable", evidence: "retrieval-stack.test.ts" },
  // F11 memory — executable via memory-context/s-suite (DM-02 probe + DM-12 acceptance-owned)
  { requirementId: "F11-DM-01", control: "preventive", adversarialScenario: "P-S2-dual-vault", targets: suite("memory-context.test.ts: dual vault; s-suite.test.ts: S2 project vault"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-02", control: "detective", adversarialScenario: null, targets: row("AM-F11-DM-02"), bucket: "acceptance-matrix", evidence: "AM-F11-DM-02: recall-backend probe UNSELECTED pending live probe; executable halves in memory-context.test.ts (backend probe) + s-suite S2; selection stays acceptance" },
  { requirementId: "F11-DM-03", control: "preventive", adversarialScenario: "P-S2-staged-admission", targets: suite("memory-context.test.ts: admission; s-suite.test.ts: S2 staged UNVERIFIED"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-04", control: "preventive", adversarialScenario: "P-supersede", targets: suite("memory-context.test.ts: supersede; s-suite.test.ts: S2 corrections supersede"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-05", control: "preventive", adversarialScenario: "P-deletion-policy", targets: suite("memory-context.test.ts: deletion"), bucket: "executable", evidence: "memory-context.test.ts" },
  { requirementId: "F11-DM-06", control: "preventive", adversarialScenario: "P-wiki-compile", targets: suite("memory-context.test.ts: wiki compile"), bucket: "executable", evidence: "memory-context.test.ts" },
  { requirementId: "F11-DM-07", control: "preventive", adversarialScenario: "P-scope-tags", targets: suite("memory-context.test.ts: scope tags; s-suite.test.ts: S2 scope admission"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-08", control: "preventive", adversarialScenario: "P-session-separation", targets: suite("memory-context.test.ts: session separation; s-suite.test.ts: S2 separation"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-09", control: "preventive", adversarialScenario: "P-migration-dry-run", targets: suite("memory-context.test.ts: migration dry-run; s-suite.test.ts: S2 migration"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-10", control: "preventive", adversarialScenario: "P-recall-citations", targets: suite("memory-context.test.ts: recall sources; s-suite.test.ts: S2 recall carries sources"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-11", control: "preventive", adversarialScenario: "P-stamp-required", targets: suite("memory-context.test.ts: stamp required; s-suite.test.ts: S2 scope stamp"), bucket: "executable", evidence: "memory-context.test.ts + s-suite.test.ts: S2" },
  { requirementId: "F11-DM-12", control: "advisory", adversarialScenario: null, targets: row("AM-F11-DM-12"), bucket: "acceptance-matrix", evidence: "AM-F11-DM-12: F1–F10 invariance; no rule moves here" },
  // F12 working context — executable via context/memory/s-suite (WC-08 acceptance-owned)
  { requirementId: "F12-WC-01", control: "preventive", adversarialScenario: "P-S1-compressor-owner", targets: suite("s-suite.test.ts: S1 dual compression refused; context single-owner"), bucket: "executable", evidence: "s-suite.test.ts: S1" },
  { requirementId: "F12-WC-02", control: "preventive", adversarialScenario: "P-archiver-model", targets: suite("memory-context.test.ts: archiver (F12-WC-02 path via context store)"), bucket: "executable", evidence: "memory-context.test.ts + context store" },
  { requirementId: "F12-WC-03", control: "preventive", adversarialScenario: "P-must-follow-reinjection", targets: suite("s-suite.test.ts: S8 re-injection set (WC-03 path)"), bucket: "executable", evidence: "s-suite.test.ts: S8" },
  { requirementId: "F12-WC-04", control: "preventive", adversarialScenario: "P-S2-archive-boundary", targets: suite("s-suite.test.ts: S2 archive promotion needs F11 admission"), bucket: "executable", evidence: "s-suite.test.ts: S2" },
  { requirementId: "F12-WC-05", control: "preventive", adversarialScenario: "P-ctx-manual-escapes", targets: suite("s-suite.test.ts: S8 ctx_* manual escapes"), bucket: "executable", evidence: "s-suite.test.ts: S8" },
  { requirementId: "F12-WC-06", control: "preventive", adversarialScenario: "P-print-headless-zero", targets: suite("s-suite.test.ts: S8 print/headless zero sidecars"), bucket: "executable", evidence: "s-suite.test.ts: S8" },
  { requirementId: "F12-WC-07", control: "detective", adversarialScenario: null, targets: suite("s-suite.test.ts: S1 recorded safety facts (cancellable summarization)"), bucket: "executable", evidence: "s-suite.test.ts: S1" },
  { requirementId: "F12-WC-08", control: "advisory", adversarialScenario: null, targets: row("AM-F12-WC-08"), bucket: "acceptance-matrix", evidence: "AM-F12-WC-08: durable record is F11's; session/container boundary + invariance; trace to F11 suites" },
  { requirementId: "F12-WC-09", control: "preventive", adversarialScenario: "P-no-auto-deletion", targets: suite("s-suite.test.ts: S1 zero auto-deletion (WC-09 path)"), bucket: "executable", evidence: "s-suite.test.ts: S1" },
];

/** Data for the harness check (the enforcement shape; F13-B wires the gate). */
export function coverageEntriesForCheck(): CoverageEntry[] {
  return FULL_COVERAGE_MAP.map((e) => ({
    requirementId: e.requirementId,
    control: e.control,
    adversarialScenario: e.adversarialScenario,
    targets: e.targets,
  }));
}

/** Universe helper: every map ID is in the universe and vice versa. */
export function universeCovered(): { missing: string[]; extra: string[] } {
  const universe = new Set(REQUIREMENT_UNIVERSE as readonly string[]);
  const mapped = new Set(FULL_COVERAGE_MAP.map((e) => e.requirementId));
  return {
    missing: [...universe].filter((id) => !mapped.has(id)),
    extra: [...mapped].filter((id) => !universe.has(id)),
  };
}

/**
 * Universe gap for ARBITRARY entries (the release gate + the entry-gate
 * fixture path, dispatch-47k Stage C): universe IDs with no entry. checkCoverage
 * enforces per-entry shape only — an empty or universe-incomplete map passes
 * it silently, so the gates compose this gap check to fail closed (F13-VH-02).
 */
export function universeGapFor(entries: readonly CoverageEntry[]): string[] {
  const present = new Set(entries.map((e) => e.requirementId));
  return (REQUIREMENT_UNIVERSE as readonly string[]).filter((id) => !present.has(id));
}

/**
 * Universe extras for ARBITRARY entries (Stage C round 2, symmetric with
 * universeGapFor): entry IDs outside the universe. The entry-gate fixture
 * path BLOCKs on these — otherwise a fixture carrying the full universe
 * plus an unknown ID sails through with a lying "152/151 universe-complete"
 * detail. Helper (not inline) so the composition stays testable.
 */
export function universeExtraFor(entries: readonly CoverageEntry[]): string[] {
  const universe = new Set(REQUIREMENT_UNIVERSE as readonly string[]);
  return entries.map((e) => e.requirementId).filter((id) => !universe.has(id));
}

export function bucketCounts(): Record<CoverageBucket, number> {
  const out: Record<CoverageBucket, number> = { executable: 0, authored: 0, "acceptance-matrix": 0 };
  for (const e of FULL_COVERAGE_MAP) out[e.bucket] += 1;
  return out;
}
