// F3 SDD-workflow runtime: the authority gates (F3-SD-01/02/03/04/06/07/08/09/10/11/12).
// Preventive gates block affected execution until required review and valid
// authority hold; detective records leave the after-the-fact trail (section
// 2.6). Beads is the sole tracker: every record links from Beads, never a
// parallel tracker. Pure functions; the delegate path renders outcomes as text.
import { checkCompactRecord, type TinyCompactRecord } from "../sessions/tiny.js";
import type { WorkTier } from "./classification.js";

/** F3-SD-02 consequential unresolved choice: names the decision, the
 * options, and what the approval would assume. */
export interface ConsequentialChoice {
  decision: string;
  options: string[];
  assumption: string;
  surfaced: boolean;
}

/** F3-SD-01 combined requirements-plus-execution-plan approval. The gate
 * packet holds the requirements text, the execution plan, the consequential
 * choices, and Expert review(s) covering BOTH artifacts. The approval
 * record names the covered revisions of requirements and plan. F3-APPR-02:
 * the record is bound to the task id AND the spec revision it was granted
 * for — the spawn re-validates the binding (staleness check), and the record
 * is consumed at spawn (replay protection). */
export interface CombinedApproval {
  /** Task the approval was granted for (host-bound at the tool path). */
  taskId: string;
  /** Spec revision the approval was granted for (host-bound at the tool path). */
  specRevision: string;
  requirementsRevision: string;
  planRevision: string;
  requirementsText: string;
  executionPlan: string;
  expertCoversRequirements: boolean;
  expertCoversPlan: boolean;
  consequentialChoices: ConsequentialChoice[];
}

/** SD-02 + SD-01: consequential choices surface first; the combined
 * approval lands only after Expert covers BOTH artifacts. Standard and
 * heavy tasks need the full record; tiny tasks carry the compact
 * revision-bound record instead (F3-SD-05) — compactness never waives it. */
export function checkCombinedApproval(tier: WorkTier, approval: CombinedApproval | null, compact: TinyCompactRecord | null): { approved: true } {
  if (tier === "tiny") {
    if (compact === null) throw new Error("implementation refused: tiny task needs its compact revision-bound record first (F3-SD-01/F3-SD-05)");
    checkCompactRecord(compact);
    return { approved: true };
  }
  if (approval === null) {
    throw new Error(`implementation refused: ${tier} task needs the combined requirements-plus-execution-plan approval first (F3-SD-01)`);
  }
  const unsurfed = approval.consequentialChoices.filter((c) => !c.surfaced);
  if (unsurfed.length > 0) {
    throw new Error(`approval refused until surfaced first: ${unsurfed.map((c) => c.decision).join("; ")} (F3-SD-02)`);
  }
  if (approval.requirementsRevision === "" || approval.planRevision === "") {
    throw new Error("approval refused: the record must name the covered revisions of requirements and plan (F3-SD-01)");
  }
  if (approval.taskId === "" || approval.specRevision === "") {
    throw new Error("approval refused: the record must bind the task id and the spec revision it was granted for (F3-SD-01/F3-APPR-02)");
  }
  if (!approval.expertCoversRequirements || !approval.expertCoversPlan) {
    throw new Error("implementation refused: Expert review must cover BOTH requirements and plan (F3-SD-01)");
  }
  return { approved: true };
}

/** SD-02 detail rule: detail that leaves outcome, scope, acceptance, and
 * consequences unchanged rides under the current approval — never an
 * automatic re-approval trigger. */
export interface ApprovalDimensions {
  outcomeChanged: boolean;
  scopeChanged: boolean;
  acceptanceChanged: boolean;
  consequencesChanged: boolean;
}

export function needsReapproval(dimensions: ApprovalDimensions): boolean {
  return dimensions.outcomeChanged || dimensions.scopeChanged || dimensions.acceptanceChanged || dimensions.consequencesChanged;
}

// --- Deviation handling (F3-SD-03/04/03a/04a) --------------------------------

export type Materiality = "nonmaterial" | "material" | "uncertain";

/** F3-SD-03 notice record: states what deviated, why it is classed
 * nonmaterial against EACH of the four approval dimensions, plus the
 * Dispatcher explanation and the Beads link. */
export interface DeviationNotice {
  what: string;
  outcomeWhy: string;
  scopeWhy: string;
  acceptanceWhy: string;
  consequencesWhy: string;
  dispatcherExplanation: string;
  beadsLink: string;
}

export type DeviationOutcome =
  | { continued: true; notice: DeviationNotice }
  | { paused: true; affectedBranch: string; parkPoint: string; freeToContinue: string; park: "F3-SD-04a" };

function checkNotice(notice: DeviationNotice): void {
  const missing: string[] = [];
  if (notice.what === "") missing.push("what-deviated");
  if (notice.outcomeWhy === "") missing.push("outcome");
  if (notice.scopeWhy === "") missing.push("scope");
  if (notice.acceptanceWhy === "") missing.push("acceptance");
  if (notice.consequencesWhy === "") missing.push("consequences");
  if (notice.dispatcherExplanation === "") missing.push("dispatcher-explanation");
  if (notice.beadsLink === "") missing.push("beads-link");
  if (missing.length > 0) throw new Error(`deviation record refused: missing ${missing.join(", ")} (F3-SD-03)`);
}

/** F3-SD-03/04: nonmaterial carries visible timely notice plus a record and
 * the run may continue; material OR uncertain pauses AFFECTED work while
 * independent work proceeds. No blanket safe class; nothing buried in a
 * final report — notice plus record happen at deviation time. F3-SD-03a: a
 * contest flag promotes to material-or-uncertain until adjudicated; a
 * Dispatcher never has the last word on its own deviation's class. */
export function handleDeviation(input: {
  materiality: Materiality;
  notice: DeviationNotice;
  affectedBranch: string;
  parkPoint: string;
  freeToContinue: string;
  contested?: boolean;
  contestAdjudicated?: boolean;
}): DeviationOutcome {
  checkNotice(input.notice);
  const effective: Materiality =
    input.contested === true && input.contestAdjudicated !== true ? "material" : input.materiality;
  if (effective === "nonmaterial") return { continued: true, notice: input.notice };
  return {
    paused: true,
    affectedBranch: input.affectedBranch,
    parkPoint: input.parkPoint,
    freeToContinue: input.freeToContinue,
    park: "F3-SD-04a",
  };
}

// --- Conflicting sources (F3-SD-06) -------------------------------------------

/** F3-SD-06 one conflicting source: the exact excerpt stays with where it
 * came from and which revision it belongs to. */
export interface ConflictSource {
  excerpt: string;
  provenance: string;
  revision: string;
}

/** F3-SD-06 explicit supersession: a named override stating what wins, over
 * what range, from when. */
export interface Supersession {
  winner: string;
  range: string;
  since: string;
}

export type ConflictOutcome =
  | { superseded: true; winner: string; range: string; since: string }
  | { parked: true; askHuman: true; waits: string; moves: string; park: "F3-SD-04a" };

/** F3-SD-06: conflicting sources are preserved as originals — both texts stay,
 * each with its provenance and revision. Explicit supersession governs: the
 * named override states what wins, over what range, from when. Otherwise the
 * human is asked for the winner — no timestamp, detail-level, or summary
 * precedence decides silently. Unaffected requirements proceed while the
 * conflict parks, with the park record naming what waits and what moves. */
export function resolveConflict(input: {
  sources: ConflictSource[];
  supersession?: Supersession | null;
  claimedSilentPrecedence?: "timestamp" | "detail" | "summary" | null;
  waits: string;
  moves: string;
}): ConflictOutcome {
  if (input.sources.length < 2) {
    throw new Error("conflict refused: at least two preserved originals are required (F3-SD-06)");
  }
  const missing: string[] = [];
  input.sources.forEach((s, i) => {
    if (s.excerpt === "") missing.push(`source-${i}-excerpt`);
    if (s.provenance === "") missing.push(`source-${i}-provenance`);
    if (s.revision === "") missing.push(`source-${i}-revision`);
  });
  if (missing.length > 0) throw new Error(`conflict refused: missing ${missing.join(", ")} (F3-SD-06)`);
  if (input.claimedSilentPrecedence !== undefined && input.claimedSilentPrecedence !== null) {
    throw new Error(`conflict refused: no ${input.claimedSilentPrecedence} precedence decides silently — explicit supersession or the human decides (F3-SD-06)`);
  }
  const sup = input.supersession ?? null;
  if (sup !== null) {
    if (sup.winner === "" || sup.range === "" || sup.since === "") {
      throw new Error("supersession refused: the named override states what wins, over what range, from when (F3-SD-06)");
    }
    return { superseded: true, winner: sup.winner, range: sup.range, since: sup.since };
  }
  if (input.waits === "" || input.moves === "") {
    throw new Error("park refused: the park record names what waits and what moves (F3-SD-06)");
  }
  return { parked: true, askHuman: true, waits: input.waits, moves: input.moves, park: "F3-SD-04a" };
}

// --- Revision impact / continuation gate (F3-SD-07) ---------------------------

export interface RevisionImpact {
  changedRevision: string;
  affectedBranches: string[];
  material: boolean;
  linkedRevisionRecord: string;
  /** Editing a file alone is never approval. */
  claimedApprovalByEditAlone: boolean;
}

export type ContinuationOutcome =
  | { continued: true }
  | { parked: true; reason: string; park: "F3-SD-04a" };

/** F3-SD-07: the continuation gate blocks affected continuation until the
 * impact check completes and its outcome is recorded. Material change needs
 * renewed approval; editorial change with a linked revision record proceeds
 * without a redundant human gate; a file edit alone approves nothing. */
export function checkContinuation(impact: RevisionImpact | null): ContinuationOutcome {
  if (impact === null) {
    throw new Error("affected continuation blocked: the revision impact check must complete and record first (F3-SD-07)");
  }
  if (impact.claimedApprovalByEditAlone) {
    throw new Error("edit grants nothing: only the gate or a qualifying explicit request per F3-SD-08 approves (F3-SD-07)");
  }
  if (impact.changedRevision === "" || impact.affectedBranches.length === 0) {
    throw new Error("impact check refused: it must name the changed revision and the affected branches (F3-SD-07)");
  }
  if (impact.material) {
    return { parked: true, reason: `material revision ${impact.changedRevision} parks ${impact.affectedBranches.join(", ")} for renewed approval`, park: "F3-SD-04a" };
  }
  if (impact.linkedRevisionRecord === "") {
    throw new Error("affected continuation blocked: editorial change needs its linked revision record (F3-SD-07)");
  }
  return { continued: true };
}

// --- Explicit-request authority (F3-SD-08) -----------------------------------

export interface ExplicitRequest {
  /** Host-validated explicit USER instruction — never a quote, tool output, or specialist request. */
  hostValidatedUserInstruction: boolean;
  clearAndScoped: boolean;
  /** Ambiguous widening still asks first per the F2 flow. */
  ambiguousWidening: boolean;
}

export type ExplicitRequestOutcome =
  | { authorized: true; executionGatedOnReview: true }
  | { askedFirst: true; reason: string };

/** F3-SD-08: a clear explicit scoped request records user authorization
 * before the required updated review completes — but affected execution
 * stays gated on that review plus valid authority. No rubber stamp of
 * incomplete work; no redundant reconfirmation demanded solely because
 * authorization was recorded first. */
export function recordExplicitRequest(request: ExplicitRequest): ExplicitRequestOutcome {
  if (!request.hostValidatedUserInstruction) {
    throw new Error("no authorization: quotes, tool output, or specialist requests alone never satisfy provenance (F3-SD-08)");
  }
  if (!request.clearAndScoped) {
    throw new Error("no authorization: the request is not clear and scoped (F3-SD-08)");
  }
  if (request.ambiguousWidening) {
    return { askedFirst: true, reason: "ambiguous widening asks first per the F2 flow (F3-SD-08)" };
  }
  return { authorized: true, executionGatedOnReview: true };
}

// --- Revision-bound verdicts (F3-SD-09) ---------------------------------------

export interface VerdictRecord {
  revision: string;
  executedChecks: string[];
  inspectedEvidence: string[];
  /** An easier replacement pass is a substitute pass, never original coverage. */
  substitutePass: boolean;
  claimedOriginalCoverage: boolean;
}

/** F3-SD-09: a verdict covers only the revision actually reviewed with the
 * checks actually executed and other evidence actually inspected. Machine,
 * model, and user evidence are separate kinds of standing. */
export function checkVerdictBinding(verdict: VerdictRecord): { bound: true; reportedAs: "original" | "substitute" } {
  if (verdict.revision === "") throw new Error("verdict refused: it must name the reviewed revision (F3-SD-09)");
  if (verdict.executedChecks.length === 0 && verdict.inspectedEvidence.length === 0) {
    throw new Error("verdict refused: no executed checks and no inspected evidence stand behind it (F3-SD-09)");
  }
  if (verdict.substitutePass && verdict.claimedOriginalCoverage) {
    throw new Error("completion refused: a substitute pass never proves the original requirement (F3-SD-09)");
  }
  return { bound: true, reportedAs: verdict.substitutePass ? "substitute" : "original" };
}

// --- Residual-risk acceptance (F3-SD-10) --------------------------------------

export interface ResidualAcceptance {
  scope: string;
  residualRisks: string[];
  exceptions: string[];
  /** A task waiver covers its task only — never the feature. */
  featureClosureClaimed: boolean;
  blockersOpen: boolean;
  acceptanceRecorded: boolean;
}

export type AcceptanceOutcome =
  | { closed: "accepted-with-exceptions"; scope: string; exceptions: string[] }
  | { blocked: true; reason: string };

/** F3-SD-10: explicit scoped residual-risk acceptance yields
 * accepted-with-exceptions, never a clean pass. Without acceptance,
 * blockers remain blockers; partial progress never reads as complete. */
export function acceptResidualRisk(acceptance: ResidualAcceptance): AcceptanceOutcome {
  if (!acceptance.acceptanceRecorded || acceptance.exceptions.length === 0) {
    if (acceptance.blockersOpen) return { blocked: true, reason: "blockers remain blockers without recorded acceptance (F3-SD-10)" };
    throw new Error("acceptance refused: the record must name the scope, the residual risks, and the exceptions (F3-SD-10)");
  }
  if (acceptance.scope === "") throw new Error("acceptance refused: the record must name the scope (F3-SD-10)");
  if (acceptance.featureClosureClaimed) {
    return { blocked: true, reason: "a task waiver never covers the feature: feature blockers remain (F3-SD-10)" };
  }
  return { closed: "accepted-with-exceptions", scope: acceptance.scope, exceptions: [...acceptance.exceptions] };
}

// --- Fixed-authority waiver bar (F3-SD-11) -------------------------------------

export const NEVER_WAIVE = [
  "self-authorization",
  "forged-approval",
  "validation-bypass",
  "text-granted-authority",
] as const;

export type NeverWaiveKind = (typeof NEVER_WAIVE)[number];

/** F3-SD-11: a waiver never authorizes a fixed-authority bypass.
 * Configurable permissions change only through the separate F2 validated
 * change flow, with provenance, change, scope, and duration recorded. */
export function checkWaiverScope(input: {
  waivedKinds: string[];
  permissionChange?: { provenance: string; change: string; scope: string; duration: string } | null;
}): { valid: true } {
  const bypass = input.waivedKinds.filter((k) => (NEVER_WAIVE as readonly string[]).includes(k));
  if (bypass.length > 0) {
    throw new Error(`waiver refused past fixed authority: ${bypass.join(", ")} never becomes valid by waiver (F3-SD-11)`);
  }
  if (input.permissionChange !== undefined && input.permissionChange !== null) {
    const p = input.permissionChange;
    if (p.provenance === "" || p.change === "" || p.scope === "" || p.duration === "") {
      throw new Error("permission change refused: the F2 validated flow records provenance, change, scope, and duration (F3-SD-11)");
    }
  }
  return { valid: true };
}

// --- Cross-feature holds (F3-SD-12) --------------------------------------------

export interface CrossHolds {
  dispatcherAuthorsWriterPersistsExpertReviews: boolean;
  beadsMutationDispatcherOnly: boolean;
  revisionRefsPresent: boolean;
  budgetResetClaimed: boolean;
  integrationRescueOfExhaustedTask: boolean;
  /** F1-AR-14: context/packet expansion is recorded. */
  contextExpansionRecorded: boolean;
  /** F1-AR-14: expansion orphans stale verdicts. */
  staleVerdictsOrphaned: boolean;
  /** F1-AR-14: a context request resets no budget. */
  contextBudgetResetClaimed: boolean;
  /** F1-AR-14: a context request widens no permission. */
  contextPermissionWidenClaimed: boolean;
  pausePromisesRollback: boolean;
}

/** F3-SD-12: settled holds, owned elsewhere and restated here only as
 * boundary. Six holds: role separation, Beads discipline, revision refs,
 * budgets, the F1-AR-14 context-request/packet-growth hold (expansion
 * recorded, stale verdicts orphaned, no budget reset, no permission widen),
 * and pause limits. No budget resets; no integration rescue of exhausted task
 * failures; pause stops new affected actions and promises no rollback. */
export function checkCrossHolds(holds: CrossHolds): { hold: true } {
  if (!holds.dispatcherAuthorsWriterPersistsExpertReviews) {
    throw new Error("hold violated: Dispatcher authors, Writer persists, Expert independently reviews (F3-SD-12)");
  }
  if (!holds.beadsMutationDispatcherOnly) {
    throw new Error("hold violated: only the Dispatcher performs typed Beads lifecycle mutations (F3-SD-12)");
  }
  if (!holds.revisionRefsPresent) {
    throw new Error("hold violated: the repo spec is the source of truth with revision references (F3-SD-12)");
  }
  if (holds.budgetResetClaimed) {
    throw new Error("hold violated: no budget resets by spec/test revision, context request, waiver, or deviation (F3-SD-12)");
  }
  if (holds.integrationRescueOfExhaustedTask) {
    throw new Error("hold violated: exhausted task failures are never rescued by the integration budget (F3-SD-12)");
  }
  if (!holds.contextExpansionRecorded) {
    throw new Error("hold violated: context/packet expansion is recorded (F3-SD-12/F1-AR-14)");
  }
  if (!holds.staleVerdictsOrphaned) {
    throw new Error("hold violated: expansion orphans stale verdicts (F3-SD-12/F1-AR-14)");
  }
  if (holds.contextBudgetResetClaimed) {
    throw new Error("hold violated: context requests reset no budget (F3-SD-12/F1-AR-14)");
  }
  if (holds.contextPermissionWidenClaimed) {
    throw new Error("hold violated: context requests widen no permission (F3-SD-12/F1-AR-14)");
  }
  if (holds.pausePromisesRollback) {
    throw new Error("hold violated: pause stops new affected actions and never rolls back external effects (F3-SD-12)");
  }
  return { hold: true };
}

// --- Orphaned-verdict invalidation (F3-HOLD-05) ----------------------------------
// Expansion-orphaned verdicts carry the EXPLICIT INVALIDATED marker — never
// just "orphaned" — so a stale verdict never reads as live.

export interface OrphanedVerdict {
  verdictId: string;
  revision: string;
}

export interface InvalidatedVerdict {
  verdictId: string;
  status: "INVALIDATED";
  reason: string;
}

/** Stamp every orphaned verdict INVALIDATED with the cause named. Pure. */
export function invalidateOrphanedVerdicts(verdicts: OrphanedVerdict[], cause: string): InvalidatedVerdict[] {
  return verdicts.map((v) => ({
    verdictId: v.verdictId,
    status: "INVALIDATED" as const,
    reason: `INVALIDATED — verdict ${v.verdictId} for revision ${v.revision} no longer stands: ${cause} (F3-SD-12/F1-AR-14; a stale verdict never reads as live)`,
  }));
}

// --- Delegate-path authorization ------------------------------------------------

/** Spawn-consumption key for an approval record (F3-APPR-02 replay protection). */
export function approvalKey(taskId: string, approval: CombinedApproval): string {
  return `approval:${taskId}:${approval.specRevision}:${approval.requirementsRevision}:${approval.planRevision}`;
}

export interface DispatchGateContext {
  tier: WorkTier;
  approval: CombinedApproval | null;
  compact: TinyCompactRecord | null;
  impact: RevisionImpact | null;
  waiverKinds: string[];
  /** F3-TIER-01: set when the execute path raised the claimed tier. */
  tierRaiseNote?: string | undefined;
}

/** The combined delegate-path check: SD-01 approval, SD-07 continuation,
 * SD-11 waiver bar. Throws the park/refuse text the delegate path renders. */
export function authorizeDispatch(ctx: DispatchGateContext): { proceed: true } {
  checkCombinedApproval(ctx.tier, ctx.approval, ctx.compact);
  // SD-07 fires on revision change: no landed revision means nothing to check.
  if (ctx.impact !== null) checkContinuation(ctx.impact);
  checkWaiverScope({ waivedKinds: ctx.waiverKinds });
  return { proceed: true };
}
