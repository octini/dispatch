// Phase-3 scaffold: the real Beads path (typed Dispatcher mutations + reconcile).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real
// Beads) + docs/features/beads-integration.md F4-BI-01 … F4-BI-12 +
// DECISIONS.md F4 digest F4Q1–F4Q6. G8–G12 are the exit obligation;
// Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected state: this module performs no I/O,
// launches no subprocess, and never invents tracker history. Order is
// load-bearing throughout: seat gate, then outage gate, then the
// pre-approval creation boundary. Issue text never authorizes execution;
// only the F3 combined approval plus valid authority does (F4-BI-01).

import type { SeatId } from "./seats.js";
import type { SddRegistry } from "./sdd.js";

/** Validated typed lifecycle mutation set (F4-BI-06). */
export type BeadMutation = "create" | "claim" | "close" | "update" | "dep" | "reopen";

/** Issue kinds for the pre-approval creation boundary (F4-BI-01). */
export type BeadIssueKind =
  | "planning"
  | "research"
  | "decision"
  | "proposed-implementation"
  | "implementation";

/** Tracker reachability: live board versus outage (F4-BI-05/09). */
export type TrackerReachability = "reachable" | "outage";

/** Kinds creatable before implementation approval; creation records
 * intent and never authorizes execution (F4-BI-01). */
const PRE_APPROVAL_KINDS: readonly BeadIssueKind[] = [
  "planning",
  "research",
  "decision",
  "proposed-implementation",
];

export interface MutationRequest {
  readonly mutation: BeadMutation;
  readonly seat: SeatId;
  /** Required for create; ignored otherwise. */
  readonly issueKind?: BeadIssueKind;
  /** F3 combined approval plus valid authority held. */
  readonly approvalHeld?: boolean;
  readonly tracker: TrackerReachability;
}

export interface MutationVerdict {
  readonly allowed: boolean;
  /** Machine-readable tag (BEADS-*). */
  readonly reason: string;
}

/**
 * Authorize one typed lifecycle mutation. Only the Dispatcher performs
 * typed validated mutations; specialists hold scoped reads, no mutation
 * (F4-BI-07). During an outage no new claim, delegation, lifecycle
 * mutation, or completion declaration proceeds (F4-BI-05).
 */
export function authorizeMutation(req: MutationRequest): MutationVerdict {
  if (req.seat !== "dispatcher") return { allowed: false, reason: "BEADS-MUTATION-DENIED" };
  if (req.tracker === "outage") return { allowed: false, reason: "BEADS-OUTAGE-PARK" };
  if (
    req.mutation === "create" &&
    req.issueKind !== undefined &&
    !PRE_APPROVAL_KINDS.includes(req.issueKind) &&
    req.approvalHeld !== true
  ) {
    return { allowed: false, reason: "BEADS-NEEDS-APPROVAL" };
  }
  return { allowed: true, reason: "BEADS-MUTATION-OK" };
}

/** Live evidence for an uncertain mutation outcome (F4-BI-06). */
export type OperationEvidence = "confirmed-success" | "confirmed-nonexecution" | "ambiguous";

export interface ReconcileVerdict {
  /** never = confirmed success reconciles without replay; allowed =
   * confirmed nonexecution may retry; parked = ambiguity parks. */
  readonly retry: "never" | "allowed" | "parked";
  readonly reason: string;
}

/**
 * Reconcile an uncertain typed-mutation outcome BEFORE retry. A retry is
 * safe only on operation identity plus live evidence — never on a bare
 * idempotency assertion; title/time similarity alone is not identity.
 * Budgets never grow on retry (F4-BI-06/12: no budget state lives here).
 */
export function reconcileUncertain(evidence: OperationEvidence): ReconcileVerdict {
  if (evidence === "confirmed-success") {
    return { retry: "never", reason: "BEADS-RECONCILED-NO-REPLAY" };
  }
  if (evidence === "confirmed-nonexecution") {
    return { retry: "allowed", reason: "BEADS-MAY-RETRY" };
  }
  return { retry: "parked", reason: "BEADS-PARK-AMBIGUOUS" };
}

/** Basis claimed for taking over a run held by another owner (F4-BI-04). */
export type OwnershipBasis = "verified-same-run" | "idleness" | "username-match" | "ambiguous";

/**
 * Adjudicate run ownership. Ownership stays distinct from the human
 * assignee: no takeover follows from idleness alone or a matching
 * username alone; a possible other-run owner or ambiguous collision
 * parks the conflicting assignment and asks before any transfer.
 */
export function adjudicateOwnership(basis: OwnershipBasis): MutationVerdict {
  if (basis === "verified-same-run") return { allowed: true, reason: "BEADS-RECOVERY-OK" };
  return { allowed: false, reason: "BEADS-PARK-OWNERSHIP" };
}

export interface SchedulingVerdict {
  readonly schedulable: boolean;
  readonly reason: string;
}

/**
 * Validate dependency edges before scheduling (F4-BI-11). A cycle or a
 * contradictory-ownership edge parks affected scheduling while
 * independent work proceeds; no automatic rewrite of user-authored
 * dependencies.
 */
export function validateScheduling(
  taskId: string,
  dependsOn: readonly string[],
  ownershipContradicted: boolean,
): SchedulingVerdict {
  if (ownershipContradicted) return { schedulable: false, reason: "BEADS-PARK-EDGE" };
  if (dependsOn.includes(taskId)) return { schedulable: false, reason: "BEADS-PARK-CYCLE" };
  return { schedulable: true, reason: "BEADS-SCHEDULE-OK" };
}

export interface CompletionEvidence {
  readonly requiredChecksPassed: boolean;
  readonly coveringReviewHeld: boolean;
  readonly approvalValid: boolean;
  /** True when the only evidence is a manual tracker close. */
  readonly manualCloseOnly: boolean;
}

/** Completion declaration (F3-SD-10): the level being declared plus the
 * open blockers and the acceptance covering them, if any. */
export interface CompletionDeclaration {
  readonly level: "task" | "feature";
  readonly openBlockers: readonly string[];
  readonly acceptanceId?: string;
}

/**
 * Authorize a completion declaration. A manual close never reads as
 * tests-passed, Expert verdict, or deployment permission (F4-BI-03);
 * verified completion needs the required checks plus covering review
 * plus valid approval (F4-BI-08). With open blockers (F3-SD-10), the
 * declaration needs a covering accepted-with-exceptions record from the
 * SDD registry (the service bindings — same optional-registry pattern as
 * the delegation kernel): task-scoped for a task completion,
 * feature-scoped only for a feature-level declaration — a task waiver is
 * never a feature waiver — and the acceptance's exceptions must name
 * every open blocker. Without it the existing block stands. The
 * clean-pass refusal stands: the AcceptanceRecord has no clean-pass
 * variant by construction.
 */
export function authorizeCompletionDeclaration(
  ev: CompletionEvidence,
  declaration?: CompletionDeclaration,
  sdd?: SddRegistry,
): MutationVerdict {
  if (ev.manualCloseOnly) return { allowed: false, reason: "BEADS-MANUAL-CLOSE-NOT-PROOF" };
  if (!ev.requiredChecksPassed || !ev.coveringReviewHeld || !ev.approvalValid) {
    return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
  }
  const blockers = declaration?.openBlockers ?? [];
  if (blockers.length === 0) return { allowed: true, reason: "BEADS-COMPLETION-OK" };
  // Round 1 F3: the scope check only runs on the task/feature literals — a
  // level-less (or otherwise non-literal) declaration with open blockers
  // refuses fail-closed instead of falling through to ACCEPTED.
  if (declaration?.level !== "task" && declaration?.level !== "feature") {
    return { allowed: false, reason: "BEADS-COMPLETION-LEVEL-INVALID" };
  }
  const acceptanceId = declaration?.acceptanceId;
  if (sdd === undefined || acceptanceId === undefined || acceptanceId.length === 0) {
    return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
  }
  const acceptance = sdd.getAcceptance(acceptanceId);
  if (acceptance === undefined) {
    return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
  }
  if (declaration !== undefined) {
    if (declaration.level === "task" && acceptance.scope !== "task") {
      return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
    }
    if (declaration.level === "feature" && acceptance.scope !== "feature") {
      return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
    }
  }
  if (!blockers.every((blocker) => acceptance.exceptions.includes(blocker))) {
    return { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" };
  }
  return { allowed: true, reason: "BEADS-COMPLETION-ACCEPTED" };
}

export interface OperationSnapshot {
  readonly version: 1;
  readonly operations: Readonly<Record<string, OperationEvidence | "uncertain">>;
}

/**
 * Dispatch-owned operation ledger: operation identity plus live evidence
 * for safe retry (F4-BI-06). Memory only — the durable journal never
 * becomes a second task authority (F4-BI-05); no offline completed
 * claims are recorded here.
 */
export class BeadOperationLedger {
  private readonly operations = new Map<string, OperationEvidence | "uncertain">();

  begin(operationId: string): { recorded: boolean; reason: string } {
    if (this.operations.has(operationId)) {
      return { recorded: false, reason: "BEADS-OP-DUPLICATE" };
    }
    this.operations.set(operationId, "uncertain");
    return { recorded: true, reason: "BEADS-OP-RECORDED" };
  }

  /** Live read for duplicate reconcile (F4-BI-06): undefined = no record. */
  read(operationId: string): OperationEvidence | "uncertain" | undefined {
    return this.operations.get(operationId);
  }

  confirm(operationId: string, evidence: OperationEvidence): ReconcileVerdict {
    if (!this.operations.has(operationId)) {
      return { retry: "parked", reason: "BEADS-NO-RECORD" };
    }
    this.operations.set(operationId, evidence);
    return reconcileUncertain(evidence);
  }

  snapshot(): OperationSnapshot {
    return { version: 1, operations: Object.fromEntries(this.operations) };
  }

  restore(snapshot: OperationSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported beads snapshot");
    this.operations.clear();
    for (const [id, outcome] of Object.entries(snapshot.operations)) {
      this.operations.set(id, outcome);
    }
  }
}
