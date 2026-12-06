// Stage A data layer: SDD/drift record schemas, the four-dimension
// materiality classifier, contest routing, and the hash-pointer store
// (dispatch-4sk).
//
// Authority: docs/features/sdd-workflow.md via .tgo/dispatch-f3/digest.md
// (F3-SD-01 … F3-SD-12). Stage A built the DATA LAYER: record schemas,
// the four-dimension classifier (F3-SD-02/03), contest routing
// (F3-SD-03a), and the hash-pointer store (F3-SD-12/Q48). Stage B adds
// the LIFECYCLE: park lifecycle (F3-SD-04/04a), continuation gates
// (F3-SD-03/04/07), tiny classifier + compact + promotion (F3-SD-05),
// ordering state (F3-SD-08), and G1/G2 provenance. Verdict/acceptance
// wiring is Stage C.
//
// Pure in-memory kernel over injected values: this module performs no I/O
// and launches nothing. Order is load-bearing throughout: validation
// before storage, existence before transition, state before authority.
// Refusals are tags, never throws — except restore, which throws on a
// malformed snapshot like the other registries.
//
// Records are append-only evidence: once recorded, fields never change.
// The only mutation is the deviation status line, advanced exclusively
// through the contest routing methods (contest → adjudicate → arbitrate).

import { DISPATCH_SEATS, type SeatId } from "./seats.js";

/** One of the four materiality dimensions (F3-SD-02/03): a change to ANY
 * of outcome, scope, acceptance, or consequences is material. */
export type MaterialityDimension = "outcome" | "scope" | "acceptance" | "consequences";

/** Per-dimension state for one observed deviation. */
export type DimensionState = "changed" | "unchanged" | "uncertain";

export interface MaterialityInput {
  readonly outcome: DimensionState;
  readonly scope: DimensionState;
  readonly acceptance: DimensionState;
  readonly consequences: DimensionState;
}

export type MaterialityVerdict = "material" | "uncertain" | "nonmaterial";

/**
 * Pure, deterministic four-dimension classifier (F3-SD-02/03). Any
 * dimension changed = material; uncertain input = uncertain (uncertain
 * pauses-as-material per F3-SD-04); all four unchanged = nonmaterial.
 * The signature takes ONLY the four dimensions — there is no filename,
 * typo, or detail parameter, so no blanket safe class can apply
 * (F3-SD-04: per-case justification, never buried).
 */
export function classifyMateriality(input: MaterialityInput): MaterialityVerdict {
  const states: readonly DimensionState[] = [
    input.outcome,
    input.scope,
    input.acceptance,
    input.consequences,
  ];
  if (states.includes("changed")) return "material";
  if (states.includes("uncertain")) return "uncertain";
  return "nonmaterial";
}

/**
 * M3: internal classification consistency (no materiality input needed):
 * nonmaterial records carry a nonmaterial outcome; material-or-uncertain
 * records carry a material/uncertain outcome; every routed status
 * (contested, adjudicated-*, user-arbitrated-*) descends from a
 * nonmaterial recording — contest promotes nonmaterial only.
 */
export function validateDeviationClassification(record: DeviationRecord): string[] {
  const outcome = record.classifierOutcome;
  switch (record.status) {
    case "nonmaterial":
      return outcome === "nonmaterial" ? [] : ["SDD-DEVIATION-CLASS-MISMATCH"];
    case "material-or-uncertain":
      return outcome === "material" || outcome === "uncertain"
        ? []
        : ["SDD-DEVIATION-CLASS-MISMATCH"];
    case "contested":
    case "adjudicated-material":
    case "adjudicated-nonmaterial":
    case "user-arbitrated-material":
    case "user-arbitrated-nonmaterial":
      return outcome === "nonmaterial" ? [] : ["SDD-DEVIATION-CLASS-MISMATCH"];
    default:
      return ["SDD-DEVIATION-CLASS-MISMATCH"];
  }
}

/** Shape validation for a classifier input: every dimension must name a
 * valid state. A malformed input refuses (never a silent default). */
export function validateMaterialityInput(input: MaterialityInput): string[] {
  // N1-adjacent: untrusted input may be null — never a TypeError.
  if (input === undefined || input === null) return ["SDD-DEVIATION-BAD-MATERIALITY"];
  const states: readonly unknown[] = [input.outcome, input.scope, input.acceptance, input.consequences];
  if (
    states.some((state) => state !== "changed" && state !== "unchanged" && state !== "uncertain")
  ) {
    return ["SDD-DEVIATION-BAD-MATERIALITY"];
  }
  return [];
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

const ISO_8601_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/**
 * M7: the tool stamps the `at` fields (ISO 8601 at the tool layer — the
 * kernel is clock-less by design) and the kernel validates the format on
 * receipt. Caller free-text timestamps never persist verbatim.
 */
export function isIsoTimestamp(value: unknown): value is string {
  return typeof value === "string" && ISO_8601_UTC.test(value) && !Number.isNaN(Date.parse(value));
}

// ---------------------------------------------------------------------------
// DeviationRecord (F3-SD-03 + contest states F3-SD-03a)
// ---------------------------------------------------------------------------

/** Deviation lifecycle: recorded as nonmaterial (run may continue) or
 * material-or-uncertain (pause per F3-SD-04); a flag promotes nonmaterial
 * to contested; Expert adjudication yields adjudicated-*; user arbitration
 * of a disputed adjudication is terminal (user-arbitrated-*). */
export type DeviationStatus =
  | "nonmaterial"
  | "contested"
  | "material-or-uncertain"
  | "adjudicated-material"
  | "adjudicated-nonmaterial"
  | "user-arbitrated-material"
  | "user-arbitrated-nonmaterial";

/** Why-nonmaterial against ALL FOUR dimensions (F3-SD-03): every
 * dimension is named, never implied. */
export interface FourDimensionJustification {
  readonly outcome: string;
  readonly scope: string;
  readonly acceptance: string;
  readonly consequences: string;
}

export interface DeviationRecord {
  readonly id: string;
  readonly delegationId: string;
  readonly taskId: string;
  /** M8: the reporting seat. The auto-park derives the `${seat}/${taskId}`
   * branch key from it (the delegation.ts branch convention) — a miskeyed
   * auto-park is impossible. */
  readonly seat: SeatId;
  readonly whatDeviated: string;
  readonly justification: FourDimensionJustification;
  readonly beadsLink: string;
  readonly dispatcherSignature: string;
  readonly recordedAt: string;
  readonly status: DeviationStatus;
  /** Stage B (G1): the classifier outcome RUN at record time — stored
   * from classifyMateriality, never caller free text. recordDeviation
   * requires the stored value to equal the classifier output. */
  readonly classifierOutcome: MaterialityVerdict;
  /** Contest/adjudication/arbitration provenance (G2): the VERIFIED
   * caller seat plus when/why, persisted at transition time. Absent
   * until the routing step runs. */
  readonly contest?: DeviationContest;
  readonly adjudication?: DeviationAdjudication;
  readonly arbitration?: DeviationArbitration;
}

/** A seat (or the user) that may flag a classification (F3-SD-03a).
 * The registry stores the VERIFIED caller, never a free-text label. */
export type ContestSeat = SeatId | "user";

/** Persisted contest provenance: who flagged, why, and when. */
export interface DeviationContest {
  readonly seat: ContestSeat;
  readonly reason: string;
  readonly at?: string;
}

/** Persisted Expert adjudication provenance. */
export interface DeviationAdjudication {
  readonly seat: SeatId;
  readonly verdict: ClassVerdict;
  readonly at?: string;
}

/** Persisted user arbitration provenance (F2-Q6 pattern): the user's
 * direct instruction verbatim plus its kind — never a quote, tool
 * output, or specialist request. */
export interface DeviationArbitration {
  readonly kind: "user-direct" | "explicit-instruction";
  readonly instruction: string;
  readonly at?: string;
}

/** The auto-park input a material/uncertain deviation MUST carry
 * (F3-SD-04): the affected branch parks automatically at record time —
 * the pause record names the branch, park point, and what stays free. */
export interface AutoParkInput {
  readonly affectedBranch: string;
  readonly parkPoint: string;
  readonly whatStaysFree: string;
  readonly perCaseMaterialityJustification: string;
  readonly class: ParkClass;
}

const DEVIATION_STATUSES: readonly DeviationStatus[] = [
  "nonmaterial",
  "contested",
  "material-or-uncertain",
  "adjudicated-material",
  "adjudicated-nonmaterial",
  "user-arbitrated-material",
  "user-arbitrated-nonmaterial",
];

/** Shape validation for a deviation record (any status). Returns
 * machine-readable error tags; empty = valid. */
export function validateDeviationRecord(record: DeviationRecord): string[] {
  // N1: untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-DEVIATION-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-DEVIATION-NO-ID");
  if (!nonEmpty(record.delegationId)) errors.push("SDD-DEVIATION-NO-DELEGATION");
  if (!nonEmpty(record.taskId)) errors.push("SDD-DEVIATION-NO-TASK");
  if (!DISPATCH_SEATS.some((seat) => seat.id === record.seat)) {
    errors.push("SDD-DEVIATION-NO-SEAT");
  }
  if (!nonEmpty(record.whatDeviated)) errors.push("SDD-DEVIATION-NO-DESCRIPTION");
  const justification = record.justification;
  if (
    justification === undefined ||
    justification === null ||
    typeof justification !== "object" ||
    !nonEmpty(justification.outcome) ||
    !nonEmpty(justification.scope) ||
    !nonEmpty(justification.acceptance) ||
    !nonEmpty(justification.consequences)
  ) {
    errors.push("SDD-DEVIATION-NO-JUSTIFICATION");
  }
  if (!nonEmpty(record.beadsLink)) errors.push("SDD-DEVIATION-NO-BEADS-LINK");
  if (!nonEmpty(record.dispatcherSignature)) errors.push("SDD-DEVIATION-NO-SIGNATURE");
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-DEVIATION-NO-TIMESTAMP");
  if (!DEVIATION_STATUSES.includes(record.status)) errors.push("SDD-DEVIATION-BAD-STATUS");
  if (
    record.classifierOutcome !== "material" &&
    record.classifierOutcome !== "uncertain" &&
    record.classifierOutcome !== "nonmaterial"
  ) {
    errors.push("SDD-DEVIATION-NO-CLASSIFIER");
  }
  return errors;
}

/** Statuses a deviation may be RECORDED with: routing-only statuses
 * (contested, adjudicated-*, user-arbitrated-*) arise exclusively through
 * the contest methods below, never at record time. */
const RECORDABLE_DEVIATION_STATUSES: readonly DeviationStatus[] = [
  "nonmaterial",
  "material-or-uncertain",
];

function freezeDeviation(record: DeviationRecord): DeviationRecord {
  return Object.freeze({
    ...record,
    justification: Object.freeze({ ...record.justification }),
    ...(record.contest === undefined ? {} : { contest: Object.freeze({ ...record.contest }) }),
    ...(record.adjudication === undefined
      ? {}
      : { adjudication: Object.freeze({ ...record.adjudication }) }),
    ...(record.arbitration === undefined
      ? {}
      : { arbitration: Object.freeze({ ...record.arbitration }) }),
  });
}

// ---------------------------------------------------------------------------
// ParkRecord (F3-SD-04/04a — SCHEMA ONLY; the lifecycle is Stage B)
// ---------------------------------------------------------------------------

/** Park class (F3-SD-04a): mechanical parks clear on conditions +
 * evidence; user-needed parks wait for the user. */
export type ParkClass = "mechanical" | "user-needed";

export interface ParkRecord {
  readonly id: string;
  readonly affectedBranch: string;
  readonly parkPoint: string;
  readonly whatStaysFree: string;
  /** Per-case materiality justification (F3-SD-04): no blanket classes. */
  readonly perCaseMaterialityJustification: string;
  readonly class: ParkClass;
  readonly parkedAt: string;
  readonly clearedAt?: string;
  readonly clearedBy?: string;
  readonly clearEvidence?: string;
  /** Stage B (F3-SD-04a/F7-MP-06): the parked-escalated terminal flag —
   * set only by markParkEscalated. A cleared park is never escalated. */
  readonly escalated?: boolean;
  readonly escalatedAt?: string;
  /** M2: the user release provenance — the user's direct instruction
   * verbatim plus its kind. Present only on user-cleared parks. */
  readonly userClearance?: ParkUserClearance;
}

/** M2: the persisted user release (F2-Q6 pattern): the user's direct
 * instruction verbatim plus its kind — never a quote, tool output, or
 * specialist request. */
export interface ParkUserClearance {
  readonly kind: "user-direct" | "explicit-instruction";
  readonly instruction: string;
  readonly at?: string;
}

/** Shape validation for a park record. The cleared trio is lifecycle
 * output (Stage B): absent while parked, all-or-nothing when present. */
export function validateParkRecord(record: ParkRecord): string[] {
  // N1-adjacent: untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-PARK-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-PARK-NO-ID");
  if (!nonEmpty(record.affectedBranch)) errors.push("SDD-PARK-NO-BRANCH");
  if (!nonEmpty(record.parkPoint)) errors.push("SDD-PARK-NO-POINT");
  if (!nonEmpty(record.whatStaysFree)) errors.push("SDD-PARK-NO-FREE");
  if (!nonEmpty(record.perCaseMaterialityJustification)) {
    errors.push("SDD-PARK-NO-JUSTIFICATION");
  }
  if (record.class !== "mechanical" && record.class !== "user-needed") {
    errors.push("SDD-PARK-BAD-CLASS");
  }
  if (!nonEmpty(record.parkedAt)) errors.push("SDD-PARK-NO-TIMESTAMP");
  const clearedParts = [record.clearedAt, record.clearedBy, record.clearEvidence];
  const presentParts = clearedParts.filter((part) => part !== undefined);
  if (presentParts.length > 0) {
    if (presentParts.length < 3 || presentParts.some((part) => !nonEmpty(part))) {
      errors.push("SDD-PARK-BAD-CLEARANCE");
    }
  }
  if (record.escalated === true && presentParts.length > 0) {
    errors.push("SDD-PARK-BAD-ESCALATION");
  }
  return errors;
}

function freezePark(record: ParkRecord): ParkRecord {
  return Object.freeze({
    ...record,
    ...(record.userClearance === undefined
      ? {}
      : { userClearance: Object.freeze({ ...record.userClearance }) }),
  });
}

// ---------------------------------------------------------------------------
// ConflictRecord (F3-SD-06)
// ---------------------------------------------------------------------------

/** One conflicting excerpt with its provenance (text/origin/revision
 * each, per F3-SD-06 + F1-AR-13 verbatim excerpts). */
export interface ConflictExcerpt {
  readonly text: string;
  readonly origin: string;
  readonly revision: string;
}

/** Explicit supersession (what wins / over what range / from when). */
export interface Supersession {
  readonly whatWins: string;
  readonly overRange: string;
  readonly fromWhen: string;
}

export interface ConflictRecord {
  readonly id: string;
  /** The preserved originals (never overwritten, Q27). */
  readonly originals: readonly string[];
  /** Exact conflicting excerpts, verbatim, each with provenance. */
  readonly excerpts: readonly ConflictExcerpt[];
  /** Present when supersession governs; absent when a human must be asked. */
  readonly supersession?: Supersession;
  /** True when no supersession governs and a human must be asked. */
  readonly askHuman: boolean;
  readonly linkedParkId?: string;
  readonly recordedAt: string;
}

/** Shape validation: askHuman must be a boolean (restore takes untrusted
 * JSON); supersession XOR askHuman (one governs, never both, never
 * neither); at least two excerpts (a conflict takes two sides); every
 * excerpt carries full provenance. */
export function validateConflictRecord(record: ConflictRecord): string[] {
  // N1: untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-CONFLICT-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-CONFLICT-NO-ID");
  const originals = record.originals;
  if (
    !Array.isArray(originals) ||
    originals.length === 0 ||
    originals.some((o) => !nonEmpty(o))
  ) {
    errors.push("SDD-CONFLICT-NO-ORIGINALS");
  }
  const excerpts = record.excerpts;
  if (!Array.isArray(excerpts) || excerpts.length < 2) {
    errors.push("SDD-CONFLICT-NEEDS-EXCERPTS");
  } else if (
    excerpts.some(
      (excerpt) =>
        excerpt === undefined ||
        excerpt === null ||
        typeof excerpt !== "object" ||
        !nonEmpty(excerpt.text) ||
        !nonEmpty(excerpt.origin) ||
        !nonEmpty(excerpt.revision),
    )
  ) {
    errors.push("SDD-CONFLICT-NO-PROVENANCE");
  }
  if (typeof record.askHuman !== "boolean") {
    errors.push("SDD-CONFLICT-ASKHUMAN-TYPE");
  }
  const hasSupersession = record.supersession !== undefined;
  if (hasSupersession === record.askHuman) {
    errors.push("SDD-CONFLICT-NO-RESOLUTION");
  }
  if (
    hasSupersession &&
    record.supersession !== undefined &&
    (!nonEmpty(record.supersession.whatWins) ||
      !nonEmpty(record.supersession.overRange) ||
      !nonEmpty(record.supersession.fromWhen))
  ) {
    errors.push("SDD-CONFLICT-BAD-SUPERSESSION");
  }
  if (record.linkedParkId !== undefined && !nonEmpty(record.linkedParkId)) {
    errors.push("SDD-CONFLICT-BAD-PARK-LINK");
  }
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-CONFLICT-NO-TIMESTAMP");
  return errors;
}

function freezeConflict(record: ConflictRecord): ConflictRecord {
  const base: ConflictRecord = {
    ...record,
    originals: Object.freeze([...record.originals]),
    excerpts: Object.freeze(record.excerpts.map((excerpt) => Object.freeze({ ...excerpt }))),
  };
  if (record.supersession === undefined) return Object.freeze(base);
  return Object.freeze({
    ...base,
    supersession: Object.freeze({ ...record.supersession }),
  });
}

// ---------------------------------------------------------------------------
// ImpactCheckRecord (F3-SD-07 — SCHEMA ONLY; the continuation gate is Stage B)
// ---------------------------------------------------------------------------

/** Per-item renewed-approval need: material (outcome/scope/acceptance/
 * consequences changed) vs proceed-editorial (editorial + linked
 * applicability assessment, never uncertainty). */
export type RenewalNeed = "material" | "proceed-editorial";

export interface ImpactItemNeed {
  readonly branch: string;
  readonly need: RenewalNeed;
  /** Required for proceed-editorial (the linked applicability assessment,
   * sdd-workflow.md 2.5); optional for material. */
  readonly applicabilityAssessment?: string;
}

export interface ImpactCheckRecord {
  readonly id: string;
  readonly changedRevision: string;
  readonly affectedBranches: readonly string[];
  readonly perItemNeed: readonly ImpactItemNeed[];
  readonly outcome: string;
  readonly recordedAt: string;
}

/** Shape validation: every affected branch carries a per-item need, and
 * every proceed-editorial item carries its linked assessment. */
export function validateImpactCheckRecord(record: ImpactCheckRecord): string[] {
  // N1: untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-IMPACT-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-IMPACT-NO-ID");
  if (!nonEmpty(record.changedRevision)) errors.push("SDD-IMPACT-NO-REVISION");
  const branches = record.affectedBranches;
  const branchesOk = Array.isArray(branches);
  if (!branchesOk || branches.length === 0 || branches.some((b) => !nonEmpty(b))) {
    errors.push("SDD-IMPACT-NO-BRANCHES");
  }
  const items = record.perItemNeed;
  const itemsOk = Array.isArray(items);
  if (!itemsOk || items.length === 0) {
    errors.push("SDD-IMPACT-NO-ITEMS");
  } else {
    for (const item of items) {
      if (item === undefined || item === null || typeof item !== "object" || !nonEmpty(item.branch)) {
        errors.push("SDD-IMPACT-NO-ITEM-BRANCH");
      }
      else if (branchesOk && !branches.includes(item.branch)) {
        errors.push("SDD-IMPACT-UNKNOWN-BRANCH");
      }
      // N1: a null/non-object item already failed above — never read it here.
      if (
        item !== undefined &&
        item !== null &&
        typeof item === "object" &&
        item.need !== "material" &&
        item.need !== "proceed-editorial"
      ) {
        errors.push("SDD-IMPACT-BAD-NEED");
      }
      if (
        item !== undefined &&
        item !== null &&
        typeof item === "object" &&
        item.need === "proceed-editorial" &&
        !nonEmpty(item.applicabilityAssessment)
      ) {
        errors.push("SDD-IMPACT-NO-ASSESSMENT");
      }
    }
  }
  if (branchesOk && itemsOk) {
    for (const branch of branches) {
      if (
        typeof branch === "string" &&
        !items.some((item) => item !== undefined && item !== null && item.branch === branch)
      ) {
        errors.push("SDD-IMPACT-BRANCH-UNCOVERED");
      }
    }
  }
  if (!nonEmpty(record.outcome)) errors.push("SDD-IMPACT-NO-OUTCOME");
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-IMPACT-NO-TIMESTAMP");
  return errors;
}

function freezeImpactCheck(record: ImpactCheckRecord): ImpactCheckRecord {
  return Object.freeze({
    ...record,
    affectedBranches: Object.freeze([...record.affectedBranches]),
    perItemNeed: Object.freeze(record.perItemNeed.map((item) => Object.freeze({ ...item }))),
  });
}

// ---------------------------------------------------------------------------
// AcceptanceRecord (F3-SD-10 — SCHEMA ONLY; the completion wiring is Stage C)
// ---------------------------------------------------------------------------

/** Waiver scope: a task waiver is never a feature waiver. */
export type AcceptanceScope = "task" | "feature";

/** Who accepted: the user directly, or an explicit instruction carrying
 * its provenance (never a quote, tool output, or specialist request). */
export type AcceptedBy =
  | { readonly kind: "user-direct" }
  | { readonly kind: "explicit-instruction"; readonly provenance: string };

export interface AcceptanceRecord {
  readonly id: string;
  readonly scope: AcceptanceScope;
  readonly residualRisks: readonly string[];
  readonly exceptions: readonly string[];
  readonly acceptedBy: AcceptedBy;
  readonly recordedAt: string;
}

/**
 * Shape validation for an accepted-with-exceptions record (F3-SD-10).
 * The type has NO clean-pass variant by construction — there is no
 * verdict field to set — and validation refuses empty residual risks or
 * empty exceptions, so a partial can never read as complete.
 */
export function validateAcceptanceRecord(record: AcceptanceRecord): string[] {
  // N1: untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-ACCEPTANCE-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-ACCEPTANCE-NO-ID");
  if (record.scope !== "task" && record.scope !== "feature") {
    errors.push("SDD-ACCEPTANCE-BAD-SCOPE");
  }
  const residualRisks = record.residualRisks;
  if (
    !Array.isArray(residualRisks) ||
    residualRisks.length === 0 ||
    residualRisks.some((r) => !nonEmpty(r))
  ) {
    errors.push("SDD-ACCEPTANCE-NO-RISKS");
  }
  const exceptions = record.exceptions;
  if (
    !Array.isArray(exceptions) ||
    exceptions.length === 0 ||
    exceptions.some((e) => !nonEmpty(e))
  ) {
    errors.push("SDD-ACCEPTANCE-NO-EXCEPTIONS");
  }
  const acceptedBy = record.acceptedBy;
  if (
    acceptedBy === undefined ||
    acceptedBy === null ||
    typeof acceptedBy !== "object" ||
    (acceptedBy.kind !== "user-direct" && acceptedBy.kind !== "explicit-instruction")
  ) {
    errors.push("SDD-ACCEPTANCE-NO-ACCEPTOR");
  } else if (acceptedBy.kind === "explicit-instruction" && !nonEmpty(acceptedBy.provenance)) {
    errors.push("SDD-ACCEPTANCE-NO-PROVENANCE");
  }
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-ACCEPTANCE-NO-TIMESTAMP");
  return errors;
}

// ---------------------------------------------------------------------------
// Waiver-vs-fixed-authority check (F3-SD-11 — Stage C)
// ---------------------------------------------------------------------------

/** Validated F2 change-flow evidence a configurable change must carry:
 * provenance + change + scope + duration (F2-PE-06). */
export interface WaiverChangeFlow {
  readonly provenance: string;
  readonly change: string;
  readonly scope: string;
  readonly duration: string;
}

/** Waiver scope (F3-SD-11, review round 1): CONTROLLED VOCABULARY. The
 * free-text claim is gone — a paraphrase ("self authorization", "approve
 * my own work", "policy change") is not schema-valid and can never reach
 * the check. The only passing scope is a configurable change carrying the
 * full F2 validated change flow. */
export type WaiverScope =
  | "self-authorization"
  | "forged-approval"
  | "validation-bypass"
  | "text-granted-authority"
  | "configurable-change";

export const WAIVER_SCOPES: readonly WaiverScope[] = [
  "self-authorization",
  "forged-approval",
  "validation-bypass",
  "text-granted-authority",
  "configurable-change",
];

/** A recorded waiver (F1-AR-04 shape): the controlled-vocabulary scope it
 * claims, plus the F2 validated change flow when the scope is a
 * configurable change. */
export interface WaiverRequest {
  readonly id: string;
  readonly scope: WaiverScope;
  readonly changeFlow?: WaiverChangeFlow;
}

/**
 * Waiver-vs-fixed-authority check (F3-SD-11, review round 1: enum, no
 * regex — the vocabulary replaces free-text matching, not defense in
 * depth behind it). A waiver scoped to self-authorization, forged
 * approval, validation bypass, or text-granted authority REFUSES (the
 * fixed-authority floor, authority-gate.ts semantics). A configurable
 * change without the full F2 validated change flow
 * (provenance/change/scope/duration) refuses. A configurable change WITH
 * the flow passes. Returns machine-readable error tags; empty = valid.
 */
export function validateWaiverAuthority(waiver: WaiverRequest): string[] {
  // Untrusted input may be null — never a TypeError.
  if (waiver === undefined || waiver === null) return ["SDD-WAIVER-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(waiver.id)) errors.push("SDD-WAIVER-NO-ID");
  if (!WAIVER_SCOPES.includes(waiver.scope)) errors.push("SDD-WAIVER-BAD-SCOPE");
  if (errors.length > 0) return errors;
  if (waiver.scope !== "configurable-change") {
    return ["SDD-WAIVER-FIXED-AUTHORITY"];
  }
  const flow = waiver.changeFlow;
  if (
    flow === undefined ||
    flow === null ||
    typeof flow !== "object" ||
    !nonEmpty(flow.provenance) ||
    !nonEmpty(flow.change) ||
    !nonEmpty(flow.scope) ||
    !nonEmpty(flow.duration)
  ) {
    return ["SDD-WAIVER-NO-CHANGE-FLOW"];
  }
  return [];
}

function freezeAcceptance(record: AcceptanceRecord): AcceptanceRecord {
  return Object.freeze({
    ...record,
    residualRisks: Object.freeze([...record.residualRisks]),
    exceptions: Object.freeze([...record.exceptions]),
    acceptedBy:
      record.acceptedBy.kind === "user-direct"
        ? Object.freeze({ kind: "user-direct" as const })
        : Object.freeze({
            kind: "explicit-instruction" as const,
            provenance: record.acceptedBy.provenance,
          }),
  });
}

// ---------------------------------------------------------------------------
// Hash-pointer store (F3-SD-12/Q48)
// ---------------------------------------------------------------------------

/** A pointer into the repo spec file, which stays the source of truth:
 * the store holds pointers only, never spec content. */
export interface SpecPointer {
  readonly specPath: string;
  readonly sha256: string;
  readonly revisionId: string;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Shape validation for a spec pointer. */
export function validateSpecPointer(pointer: SpecPointer): string[] {
  const errors: string[] = [];
  if (pointer === undefined || pointer === null) return ["SDD-POINTER-BAD"];
  if (!nonEmpty(pointer.specPath)) errors.push("SDD-POINTER-NO-PATH");
  if (typeof pointer.sha256 !== "string" || !SHA256_HEX.test(pointer.sha256)) {
    errors.push("SDD-POINTER-BAD-HASH");
  }
  if (!nonEmpty(pointer.revisionId)) errors.push("SDD-POINTER-NO-REVISION");
  return errors;
}

// ---------------------------------------------------------------------------
// Contest routing (F3-SD-03a)
// ---------------------------------------------------------------------------

/** Who may adjudicate a contested deviation: the Expert consult only.
 * The Dispatcher never has the last word on its own deviation. */
export type Adjudicator = SeatId;

export type ClassVerdict = "material" | "nonmaterial";

// ---------------------------------------------------------------------------
// SddRegistry
// ---------------------------------------------------------------------------

export interface SddSnapshot {
  readonly version: 1;
  readonly deviations: readonly DeviationRecord[];
  readonly parks: readonly ParkRecord[];
  readonly conflicts: readonly ConflictRecord[];
  readonly impactChecks: readonly ImpactCheckRecord[];
  readonly acceptances: readonly AcceptanceRecord[];
  readonly pointers: readonly SpecPointer[];
  /** Stage B additions: absent in Stage A snapshots — restore reads
   * them as empty (validate-then-load stays fail-closed). */
  readonly compacts?: readonly CompactSpecRecord[];
  readonly authorizations?: readonly AuthorizationRecord[];
}

/**
 * SDD evidence registry: holds all Stage A records plus spec pointers,
 * tiny compacts, and authorization orderings. Append-only: record
 * methods refuse duplicates and invalid shapes; deviation status
 * advances exclusively through contestDeviation / adjudicateDeviation /
 * userArbitrate. persist() yields a plain object and restore() takes
 * one back; the live adapter carries the snapshot (Stage B wiring).
 */
export class SddRegistry {
  private readonly deviations = new Map<string, DeviationRecord>();
  private readonly parks = new Map<string, ParkRecord>();
  private readonly conflicts = new Map<string, ConflictRecord>();
  private readonly impactChecks = new Map<string, ImpactCheckRecord>();
  private readonly acceptances = new Map<string, AcceptanceRecord>();
  private readonly pointers = new Map<string, SpecPointer>();
  private readonly compacts = new Map<string, CompactSpecRecord>();
  private readonly authorizations = new Map<string, AuthorizationRecord>();

  /**
   * Record a deviation with its classifier outcome (F3-SD-03/04, G1). The
   * classifier runs FIRST: the stored classifierOutcome must equal
   * classifyMateriality(materiality), and the status must follow the
   * verdict — nonmaterial continues, material/uncertain pauses. A
   * material/uncertain deviation MUST carry its auto-park: the affected
   * branch parks at record time (F3-SD-04), parked as
   * `park-<deviation-id>` at the deviation timestamp.
   */
  recordDeviation(
    record: DeviationRecord,
    materiality: MaterialityInput,
    autoPark?: AutoParkInput,
  ): { recorded: boolean; reason: string } {
    if (validateDeviationRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-DEVIATION-INVALID" };
    }
    if (!RECORDABLE_DEVIATION_STATUSES.includes(record.status)) {
      return { recorded: false, reason: "SDD-DEVIATION-BAD-STATUS" };
    }
    if (validateMaterialityInput(materiality).length > 0) {
      return { recorded: false, reason: "SDD-DEVIATION-BAD-MATERIALITY" };
    }
    // G1 structural tie: stored classification equals classifier output,
    // never caller free text; status follows the verdict.
    const verdict = classifyMateriality(materiality);
    if (record.classifierOutcome !== verdict) {
      return { recorded: false, reason: "SDD-DEVIATION-CLASS-MISMATCH" };
    }
    const pauses = verdict === "material" || verdict === "uncertain";
    if (pauses !== (record.status === "material-or-uncertain")) {
      return { recorded: false, reason: "SDD-DEVIATION-CLASS-MISMATCH" };
    }
    if (this.deviations.has(record.id)) return { recorded: false, reason: "SDD-DEVIATION-DUPLICATE" };
    if (pauses) {
      if (autoPark === undefined) return { recorded: false, reason: "SDD-DEVIATION-NO-PARK" };
      // M8: the branch key is derived single-sourced from the reporting
      // seat — a supplied auto-park on any other branch is refused.
      if (autoPark.affectedBranch !== `${record.seat}/${record.taskId}`) {
        return { recorded: false, reason: "SDD-DEVIATION-PARK-MISMATCH" };
      }
      const park: ParkRecord = {
        id: `park-${record.id}`,
        affectedBranch: `${record.seat}/${record.taskId}`,
        parkPoint: autoPark.parkPoint,
        whatStaysFree: autoPark.whatStaysFree,
        perCaseMaterialityJustification: autoPark.perCaseMaterialityJustification,
        class: autoPark.class,
        parkedAt: record.recordedAt,
      };
      if (validateParkRecord(park).length > 0) {
        return { recorded: false, reason: "SDD-DEVIATION-NO-PARK" };
      }
      if (this.parks.has(park.id)) return { recorded: false, reason: "SDD-PARK-DUPLICATE" };
      this.parks.set(park.id, freezePark(park));
    }
    this.deviations.set(record.id, freezeDeviation(record));
    return { recorded: true, reason: "SDD-DEVIATION-RECORDED" };
  }

  recordPark(record: ParkRecord): { recorded: boolean; reason: string } {
    if (validateParkRecord(record).length > 0) return { recorded: false, reason: "SDD-PARK-INVALID" };
    if (this.parks.has(record.id)) return { recorded: false, reason: "SDD-PARK-DUPLICATE" };
    this.parks.set(record.id, freezePark(record));
    return { recorded: true, reason: "SDD-PARK-RECORDED" };
  }

  recordConflict(record: ConflictRecord): { recorded: boolean; reason: string } {
    if (validateConflictRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-CONFLICT-INVALID" };
    }
    if (this.conflicts.has(record.id)) return { recorded: false, reason: "SDD-CONFLICT-DUPLICATE" };
    this.conflicts.set(record.id, freezeConflict(record));
    return { recorded: true, reason: "SDD-CONFLICT-RECORDED" };
  }

  recordImpactCheck(record: ImpactCheckRecord): { recorded: boolean; reason: string } {
    if (validateImpactCheckRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-IMPACT-INVALID" };
    }
    // Stage C advisory: recordedAt is ISO-validated at the METHOD level so
    // the promotion comparison below stays safe. The validator stays
    // nonEmpty-only (restore semantics stable for legacy records).
    if (!isIsoTimestamp(record.recordedAt)) {
      return { recorded: false, reason: "SDD-IMPACT-BAD-TIME" };
    }
    if (this.impactChecks.has(record.id)) {
      return { recorded: false, reason: "SDD-IMPACT-DUPLICATE" };
    }
    this.impactChecks.set(record.id, freezeImpactCheck(record));
    return { recorded: true, reason: "SDD-IMPACT-RECORDED" };
  }

  recordAcceptance(record: AcceptanceRecord): { recorded: boolean; reason: string } {
    if (validateAcceptanceRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-ACCEPTANCE-INVALID" };
    }
    if (this.acceptances.has(record.id)) {
      return { recorded: false, reason: "SDD-ACCEPTANCE-DUPLICATE" };
    }
    this.acceptances.set(record.id, freezeAcceptance(record));
    return { recorded: true, reason: "SDD-ACCEPTANCE-RECORDED" };
  }

  /**
   * Flag a recorded nonmaterial classification (F3-SD-03a, G2). ANY seat
   * or the user may flag. The caller is the VERIFIED seat identity — the
   * tool binds it from the authenticated context agent, never a free-text
   * flagger label — and the who/when/why provenance persists on the
   * record. A flag promotes nonmaterial to contested; every other status
   * refuses (already paused, routed, or terminal).
   */
  contestDeviation(
    recordId: string,
    caller: ContestSeat,
    reason: string,
    at?: string,
  ): { contested: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { contested: false, reason: "SDD-NO-RECORD" };
    if (caller !== "user" && !DISPATCH_SEATS.some((seat) => seat.id === caller)) {
      return { contested: false, reason: "SDD-CONTEST-NO-FLAGGER" };
    }
    if (!nonEmpty(reason)) return { contested: false, reason: "SDD-CONTEST-NO-REASON" };
    if (at !== undefined && !isIsoTimestamp(at)) {
      return { contested: false, reason: "SDD-CONTEST-BAD-TIME" };
    }
    if (record.status !== "nonmaterial") return { contested: false, reason: "SDD-CONTEST-STATE" };
    const contest: DeviationContest =
      at === undefined ? { seat: caller, reason } : { seat: caller, reason, at };
    this.deviations.set(recordId, freezeDeviation({ ...record, status: "contested", contest }));
    return { contested: true, reason: "SDD-CONTESTED" };
  }

  /**
   * Expert-consult adjudication of a contested deviation (F3-SD-03a, G2).
   * Only the VERIFIED Expert seat adjudicates: the Dispatcher (or any
   * other seat) attempting to rule on the classification is refused —
   * the Dispatcher never has the last word on its own deviation. The
   * tool binds the caller from the authenticated context agent, so the
   * seat label is unforgeable; the who/when/why persists on the record.
   */
  adjudicateDeviation(
    recordId: string,
    adjudicator: Adjudicator,
    verdict: ClassVerdict,
    at?: string,
  ): { adjudicated: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { adjudicated: false, reason: "SDD-NO-RECORD" };
    if (adjudicator !== "expert") return { adjudicated: false, reason: "SDD-ADJUDICATE-DENIED" };
    if (verdict !== "material" && verdict !== "nonmaterial") {
      return { adjudicated: false, reason: "SDD-ADJUDICATE-BAD-VERDICT" };
    }
    if (at !== undefined && !isIsoTimestamp(at)) {
      return { adjudicated: false, reason: "SDD-ADJUDICATE-BAD-TIME" };
    }
    if (record.status !== "contested") {
      return { adjudicated: false, reason: "SDD-ADJUDICATE-STATE" };
    }
    const status: DeviationStatus =
      verdict === "material" ? "adjudicated-material" : "adjudicated-nonmaterial";
    const adjudication: DeviationAdjudication =
      at === undefined ? { seat: adjudicator, verdict } : { seat: adjudicator, verdict, at };
    this.deviations.set(recordId, freezeDeviation({ ...record, status, adjudication }));
    return { adjudicated: true, reason: "SDD-ADJUDICATED" };
  }

  /**
   * User arbitration of a disputed adjudication (F3-SD-03a, G2/F2-Q6).
   * Runs only after a contested adjudication; the outcome is TERMINAL —
   * no further contest, adjudication, or arbitration on the record. The
   * provenance carries the user's direct instruction VERBATIM plus its
   * kind — user-direct or explicit-instruction only, never a quote, tool
   * output, or specialist request (the quote-never-grants rule). The
   * tool always supplies provenance; the registry validates its shape
   * whenever present.
   */
  userArbitrate(
    recordId: string,
    verdict: ClassVerdict,
    provenance?: { readonly kind: string; readonly instruction?: string },
    at?: string,
  ): { arbitrated: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { arbitrated: false, reason: "SDD-NO-RECORD" };
    if (verdict !== "material" && verdict !== "nonmaterial") {
      return { arbitrated: false, reason: "SDD-ARBITRATE-BAD-VERDICT" };
    }
    if (at !== undefined && !isIsoTimestamp(at)) {
      return { arbitrated: false, reason: "SDD-ARBITRATE-BAD-TIME" };
    }
    if (record.status !== "adjudicated-material" && record.status !== "adjudicated-nonmaterial") {
      return { arbitrated: false, reason: "SDD-ARBITRATE-STATE" };
    }
    let arbitration: DeviationArbitration | undefined;
    if (provenance !== undefined) {
      if (provenance.kind !== "user-direct" && provenance.kind !== "explicit-instruction") {
        return { arbitrated: false, reason: "SDD-ARBITRATE-BAD-PROVENANCE" };
      }
      if (!nonEmpty(provenance.instruction)) {
        return { arbitrated: false, reason: "SDD-ARBITRATE-NO-INSTRUCTION" };
      }
      arbitration =
        at === undefined
          ? { kind: provenance.kind, instruction: provenance.instruction }
          : { kind: provenance.kind, instruction: provenance.instruction, at };
    }
    const status: DeviationStatus =
      verdict === "material" ? "user-arbitrated-material" : "user-arbitrated-nonmaterial";
    this.deviations.set(
      recordId,
      freezeDeviation({
        ...record,
        status,
        ...(arbitration === undefined ? {} : { arbitration }),
      }),
    );
    return { arbitrated: true, reason: "SDD-ARBITRATED" };
  }

  /**
   * Park a branch (F3-SD-04/04a lifecycle constructor). The class is a
   * per-case decision: mechanical when the clearing conditions are
   * satisfiable without user input (e.g. a test failure fixed by a
   * rerun); user-needed on policy gap, conflict, or ambiguous
   * ownership. The per-case materiality justification is mandatory —
   * no blanket safe class (F3-SD-04).
   */
  parkBranch(record: ParkRecord): { parked: boolean; reason: string } {
    if (validateParkRecord(record).length > 0) return { parked: false, reason: "SDD-PARK-INVALID" };
    if (this.parks.has(record.id)) return { parked: false, reason: "SDD-PARK-DUPLICATE" };
    this.parks.set(record.id, freezePark(record));
    return { parked: true, reason: "SDD-PARK-RECORDED" };
  }

  /**
   * Clear a park (F3-SD-04a). MECHANICAL parks clear without asking
   * once the clearing conditions hold and the clear evidence is
   * recorded. USER-NEEDED parks refuse a dispatcher clear
   * (SDD-PARK-USER-ONLY) — only the user releases them. Cleared and
   * escalated parks are terminal: no further transition.
   */
  clearPark(
    recordId: string,
    input: { readonly clearEvidence: string; readonly clearedBy?: string; readonly clearedAt: string },
  ): { cleared: boolean; reason: string } {
    const record = this.parks.get(recordId);
    if (record === undefined) return { cleared: false, reason: "SDD-NO-RECORD" };
    if (record.clearedAt !== undefined || record.escalated === true) {
      return { cleared: false, reason: "SDD-PARK-STATE" };
    }
    if (record.class === "user-needed") return { cleared: false, reason: "SDD-PARK-USER-ONLY" };
    if (!nonEmpty(input.clearEvidence)) return { cleared: false, reason: "SDD-PARK-NO-EVIDENCE" };
    if (!nonEmpty(input.clearedAt)) return { cleared: false, reason: "SDD-PARK-NO-TIMESTAMP" };
    // Round 2 residue: caller free-text timestamps never persist — the tool
    // stamps clearedAt (ISO 8601) and the kernel validates the format.
    if (!isIsoTimestamp(input.clearedAt)) return { cleared: false, reason: "SDD-PARK-BAD-TIME" };
    this.parks.set(
      recordId,
      freezePark({
        ...record,
        clearedAt: input.clearedAt,
        clearedBy: input.clearedBy ?? "dispatcher",
        clearEvidence: input.clearEvidence,
      }),
    );
    return { cleared: true, reason: "SDD-PARK-CLEARED" };
  }

  /**
   * Clear a user-needed park by user release (F3-SD-04a, M2/F2-Q6).
   * The dispatcher records the clearance, but the AUTHORITY is the
   * user's direct instruction — carried verbatim plus its kind
   * (user-direct or explicit-instruction only, never quote/tool-output/
   * specialist) and persisted as userClearance evidence. User-needed
   * parks clear ONLY via this path (SDD-PARK-USER-ONLY on clearPark);
   * mechanical parks clear ONLY via clearPark (SDD-PARK-MECHANICAL-PATH
   * here). Cleared and escalated parks are terminal: no transition.
   */
  clearParkUser(
    recordId: string,
    input: {
      readonly userInstruction: string;
      readonly provenanceKind: string;
      readonly clearedAt: string;
      readonly clearedBy?: string;
    },
  ): { cleared: boolean; reason: string } {
    const record = this.parks.get(recordId);
    if (record === undefined) return { cleared: false, reason: "SDD-NO-RECORD" };
    if (record.clearedAt !== undefined || record.escalated === true) {
      return { cleared: false, reason: "SDD-PARK-STATE" };
    }
    if (record.class === "mechanical") {
      return { cleared: false, reason: "SDD-PARK-MECHANICAL-PATH" };
    }
    if (input.provenanceKind !== "user-direct" && input.provenanceKind !== "explicit-instruction") {
      return { cleared: false, reason: "SDD-PARK-BAD-PROVENANCE" };
    }
    if (!nonEmpty(input.userInstruction)) {
      return { cleared: false, reason: "SDD-PARK-NO-INSTRUCTION" };
    }
    if (!nonEmpty(input.clearedAt)) return { cleared: false, reason: "SDD-PARK-NO-TIMESTAMP" };
    if (!isIsoTimestamp(input.clearedAt)) return { cleared: false, reason: "SDD-PARK-BAD-TIME" };
    const userClearance: ParkUserClearance = {
      kind: input.provenanceKind,
      instruction: input.userInstruction,
      at: input.clearedAt,
    };
    this.parks.set(
      recordId,
      freezePark({
        ...record,
        clearedAt: input.clearedAt,
        clearedBy: input.clearedBy ?? "dispatcher",
        // The user's instruction IS the clearance evidence.
        clearEvidence: input.userInstruction,
        userClearance,
      }),
    );
    return { cleared: true, reason: "SDD-PARK-USER-CLEARED" };
  }

  /**
   * Derive the staleness clock at query time (F3-SD-04a): no timers —
   * the plugin is event-driven, so age is Date(now) minus parkedAt on
   * every read. Returns the age in whole milliseconds.
   */
  parkAge(recordId: string, now: string): { found: boolean; ageMs: number; reason: string } {
    const record = this.parks.get(recordId);
    if (record === undefined) return { found: false, ageMs: 0, reason: "SDD-NO-RECORD" };
    const parkedAt = Date.parse(record.parkedAt);
    const at = Date.parse(now);
    if (Number.isNaN(parkedAt) || Number.isNaN(at) || at < parkedAt) {
      return { found: false, ageMs: 0, reason: "SDD-PARK-BAD-TIME" };
    }
    return { found: true, ageMs: at - parkedAt, reason: "SDD-PARK-AGE" };
  }

  /**
   * Evaluate the disclose-and-ask limit at query time (F3-SD-04a). When
   * the age exceeds the configured limit the disclosure FIRES — the
   * park itself never auto-cancels; a cleared park never discloses. The
   * limit is an OPTIONAL plugin option: when absent, the clock stays
   * visible via parkAge but the disclosure never fires (SDD-PARK-NO-LIMIT).
   * There is deliberately no hardcoded default — the limit is configured
   * downstream, not set here (digest F3-SD-04a).
   */
  parkDisclosure(
    recordId: string,
    now: string,
    limitMs?: number,
  ): { fires: boolean; reason: string; ageMs?: number } {
    const record = this.parks.get(recordId);
    if (record === undefined) return { fires: false, reason: "SDD-NO-RECORD" };
    if (record.clearedAt !== undefined) return { fires: false, reason: "SDD-PARK-CLEARED" };
    // M6: the escalated terminal never re-discloses — the disclosure fired
    // (or the limit never applied) before escalation; after the terminal
    // there is nothing left to ask.
    if (record.escalated === true) return { fires: false, reason: "SDD-PARK-ESCALATED" };
    if (limitMs === undefined) return { fires: false, reason: "SDD-PARK-NO-LIMIT" };
    if (typeof limitMs !== "number" || Number.isNaN(limitMs) || limitMs < 0) {
      return { fires: false, reason: "SDD-PARK-BAD-LIMIT" };
    }
    const age = this.parkAge(recordId, now);
    if (!age.found) return { fires: false, reason: age.reason };
    if (age.ageMs > limitMs) return { fires: true, reason: "SDD-PARK-DISCLOSE", ageMs: age.ageMs };
    return { fires: false, reason: "SDD-PARK-WITHIN-LIMIT", ageMs: age.ageMs };
  }

  /**
   * Mark the dual-unavailable terminal (F3-SD-04a/F7-MP-06 composition):
   * the park stays parked — visible, never a dead end, never a second
   * chain — and no further transition (clear or re-escalate) applies.
   */
  markParkEscalated(recordId: string, at: string): { escalated: boolean; reason: string } {
    const record = this.parks.get(recordId);
    if (record === undefined) return { escalated: false, reason: "SDD-NO-RECORD" };
    if (record.clearedAt !== undefined || record.escalated === true) {
      return { escalated: false, reason: "SDD-PARK-STATE" };
    }
    if (!nonEmpty(at)) return { escalated: false, reason: "SDD-PARK-NO-TIMESTAMP" };
    if (!isIsoTimestamp(at)) return { escalated: false, reason: "SDD-PARK-BAD-TIME" };
    this.parks.set(recordId, freezePark({ ...record, escalated: true, escalatedAt: at }));
    return { escalated: true, reason: "SDD-PARK-ESCALATED" };
  }

  /**
   * Park gate (F3-SD-04): a branch is parked while ANY park on it is
   * uncleared. Escalated parks still count — the work stays parked,
   * visible, never silently freed. The delegation create/resume paths
   * consult this; independent branches proceed.
   */
  isBranchParked(branchId: string): boolean {
    for (const park of this.parks.values()) {
      if (park.affectedBranch === branchId && park.clearedAt === undefined) return true;
    }
    return false;
  }

  /**
   * Impact-check gate query (F3-SD-07): the recorded ImpactCheckRecord
   * covering (changedRevision, branch), if any. Either per-item need —
   * material with renewed-approval outcome or proceed-editorial with its
   * linked applicability assessment — satisfies continuation per its
   * items once recorded here.
   */
  impactCoversRevision(
    changedRevision: string,
    branch: string,
  ): { covered: boolean; need?: RenewalNeed; reason: string } {
    for (const check of this.impactChecks.values()) {
      if (check.changedRevision !== changedRevision) continue;
      const item = check.perItemNeed.find((entry) => entry.branch === branch);
      if (item === undefined) continue;
      return {
        covered: true,
        need: item.need,
        reason:
          item.need === "material" ? "SDD-IMPACT-MATERIAL-COVERED" : "SDD-IMPACT-EDITORIAL-COVERED",
      };
    }
    return { covered: false, reason: "SDD-IMPACT-NOT-COVERED" };
  }

  /** Register a hash pointer (F3-SD-12/Q48): one pointer per revision.
   * Stored frozen; lookupByRevision returns the frozen evidence. */
  registerSpecPointer(pointer: SpecPointer): { registered: boolean; reason: string } {
    if (validateSpecPointer(pointer).length > 0) {
      return { registered: false, reason: "SDD-POINTER-BAD" };
    }
    if (this.pointers.has(pointer.revisionId)) {
      return { registered: false, reason: "SDD-POINTER-DUPLICATE" };
    }
    this.pointers.set(pointer.revisionId, Object.freeze({ ...pointer }));
    return { registered: true, reason: "SDD-POINTER-REGISTERED" };
  }

  getDeviation(id: string): DeviationRecord | undefined {
    return this.deviations.get(id);
  }

  getPark(id: string): ParkRecord | undefined {
    return this.parks.get(id);
  }

  getConflict(id: string): ConflictRecord | undefined {
    return this.conflicts.get(id);
  }

  getImpactCheck(id: string): ImpactCheckRecord | undefined {
    return this.impactChecks.get(id);
  }

  getAcceptance(id: string): AcceptanceRecord | undefined {
    return this.acceptances.get(id);
  }

  getCompact(id: string): CompactSpecRecord | undefined {
    return this.compacts.get(id);
  }

  getAuthorization(id: string): AuthorizationRecord | undefined {
    return this.authorizations.get(id);
  }

  lookupByRevision(revisionId: string): SpecPointer | undefined {
    return this.pointers.get(revisionId);
  }

  /**
   * Record a tiny-only compact spec+plan (F3-SD-05). ONLY tiny tasks
   * may carry one: all four eligibility criteria must hold, or the
   * fuller structure is required (SDD-COMPACT-NOT-TINY).
   */
  recordCompact(record: CompactSpecRecord): { recorded: boolean; reason: string } {
    if (validateCompactSpecRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-COMPACT-INVALID" };
    }
    if (this.compacts.has(record.id)) return { recorded: false, reason: "SDD-COMPACT-DUPLICATE" };
    this.compacts.set(record.id, freezeCompact(record));
    return { recorded: true, reason: "SDD-COMPACT-RECORDED" };
  }

  /**
   * Promote a compact on reclassification signal (F3-SD-05): wider
   * scope, new acceptance, or changed consequences — the same
   * four-dimension classifier run over the compact's acceptance vs the
   * observed deviation. A material/uncertain signal supersedes the
   * compact by the fuller requirement; a nonmaterial signal refuses
   * (no promotion needed). Continuation stays blocked until the
   * required review is recorded (promotionBlocksContinuation reuses
   * the impact-check gate shape).
   */
  promoteCompact(
    recordId: string,
    materiality: MaterialityInput,
    fullerRequirement: string,
    promotedAt: string,
  ): { promoted: boolean; reason: string } {
    const record = this.compacts.get(recordId);
    if (record === undefined) return { promoted: false, reason: "SDD-NO-RECORD" };
    if (record.promotion !== undefined) return { promoted: false, reason: "SDD-PROMOTE-STATE" };
    if (validateMaterialityInput(materiality).length > 0) {
      return { promoted: false, reason: "SDD-DEVIATION-BAD-MATERIALITY" };
    }
    if (classifyMateriality(materiality) === "nonmaterial") {
      return { promoted: false, reason: "SDD-PROMOTE-NOT-NEEDED" };
    }
    if (!nonEmpty(fullerRequirement)) return { promoted: false, reason: "SDD-PROMOTE-NO-REQUIREMENT" };
    if (!nonEmpty(promotedAt)) return { promoted: false, reason: "SDD-PROMOTE-NO-TIMESTAMP" };
    if (!isIsoTimestamp(promotedAt)) return { promoted: false, reason: "SDD-PROMOTE-BAD-TIME" };
    this.compacts.set(
      recordId,
      freezeCompact({ ...record, promotion: { fullerRequirement, promotedAt } }),
    );
    return { promoted: true, reason: "SDD-PROMOTED" };
  }

  /**
   * Promotion gate: a promoted compact blocks continuation until a
   * recorded impact check covers its spec revision at or after the
   * promotion. Unpromoted compacts never block; unknown ids block
   * nothing (no requirement is known).
   */
  promotionBlocksContinuation(compactId: string): { blocked: boolean; reason: string } {
    const record = this.compacts.get(compactId);
    if (record === undefined) return { blocked: false, reason: "SDD-NO-RECORD" };
    if (record.promotion === undefined) return { blocked: false, reason: "SDD-PROMOTE-CLEAR" };
    for (const check of this.impactChecks.values()) {
      if (check.changedRevision !== record.specRevision) continue;
      // Stage C advisory: a legacy free-text recordedAt (loaded via
      // restore, which stays nonEmpty-only) never lifts the block — only an
      // ISO timestamp at/after the promotion counts.
      if (!isIsoTimestamp(check.recordedAt)) continue;
      if (check.recordedAt >= record.promotion.promotedAt) {
        return { blocked: false, reason: "SDD-PROMOTE-REVIEWED" };
      }
    }
    return { blocked: true, reason: "SDD-PROMOTE-BLOCKED" };
  }

  /**
   * Record an explicit user change request as authorization (F3-SD-08):
   * authorization is recorded BEFORE the required updated review
   * completes, but execution stays gated until the review plus valid
   * authority. Provenance must be user-direct or explicit-instruction —
   * never quote, tool output, or specialist request.
   */
  recordAuthorization(input: {
    readonly id: string;
    readonly requestedChange: string;
    readonly provenance: { readonly kind: string; readonly instruction?: string };
    readonly recordedAt: string;
  }): { recorded: boolean; reason: string } {
    if (input === undefined || input === null) return { recorded: false, reason: "SDD-AUTH-INVALID" };
    const provenanceErrors = validateAuthorizationProvenance(input.provenance);
    const errors = [
      ...(nonEmpty(input.id) ? [] : ["SDD-AUTH-NO-ID"]),
      ...(nonEmpty(input.requestedChange) ? [] : ["SDD-AUTH-NO-CHANGE"]),
      ...provenanceErrors,
      ...(nonEmpty(input.recordedAt) ? [] : ["SDD-AUTH-NO-TIMESTAMP"]),
    ];
    if (errors.length > 0) return { recorded: false, reason: "SDD-AUTH-INVALID" };
    if (this.authorizations.has(input.id)) return { recorded: false, reason: "SDD-AUTH-DUPLICATE" };
    const kind = input.provenance.kind;
    const provenance: AuthorizationProvenance =
      kind === "explicit-instruction"
        ? { kind, instruction: input.provenance.instruction as string }
        : { kind: "user-direct" };
    this.authorizations.set(
      input.id,
      freezeAuthorization({
        id: input.id,
        requestedChange: input.requestedChange,
        provenance,
        status: "authorization-recorded",
        recordedAt: input.recordedAt,
      }),
    );
    return { recorded: true, reason: "SDD-AUTH-RECORDED" };
  }

  /**
   * Complete the ordering state (F3-SD-08): the required updated review
   * reference lifts the execution gate. Execution is gated until this
   * review completes — completion unblocks, never backdates.
   */
  completeAuthorization(
    recordId: string,
    reviewRef: string,
    completedAt: string,
  ): { completed: boolean; reason: string } {
    const record = this.authorizations.get(recordId);
    if (record === undefined) return { completed: false, reason: "SDD-NO-RECORD" };
    if (record.status === "review-completed") return { completed: false, reason: "SDD-AUTH-STATE" };
    if (!nonEmpty(reviewRef)) return { completed: false, reason: "SDD-AUTH-NO-REVIEW" };
    if (!nonEmpty(completedAt)) return { completed: false, reason: "SDD-AUTH-NO-TIMESTAMP" };
    if (!isIsoTimestamp(completedAt)) return { completed: false, reason: "SDD-AUTH-BAD-TIME" };
    this.authorizations.set(
      recordId,
      freezeAuthorization({ ...record, status: "review-completed", reviewRef, reviewCompletedAt: completedAt }),
    );
    return { completed: true, reason: "SDD-AUTH-REVIEWED" };
  }

  /**
   * Ordering-state execution query (F3-SD-08): authorization-recorded
   * GATES execution; review-completed (plus valid authority, checked by
   * the caller) allows it. Unknown ids gate fail-closed.
   */
  executionAllowed(recordId: string): { allowed: boolean; reason: string } {
    const record = this.authorizations.get(recordId);
    if (record === undefined) return { allowed: false, reason: "SDD-NO-RECORD" };
    if (record.status === "authorization-recorded") {
      return { allowed: false, reason: "SDD-AUTH-GATED" };
    }
    return { allowed: true, reason: "SDD-AUTH-COMPLETE" };
  }

  snapshot(): SddSnapshot {
    return {
      version: 1,
      deviations: [...this.deviations.values()],
      parks: [...this.parks.values()],
      conflicts: [...this.conflicts.values()],
      impactChecks: [...this.impactChecks.values()],
      acceptances: [...this.acceptances.values()],
      pointers: [...this.pointers.values()],
      compacts: [...this.compacts.values()],
      authorizations: [...this.authorizations.values()],
    };
  }

  restore(snapshot: SddSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported sdd snapshot");
    for (const record of snapshot.deviations ?? []) {
      if (validateDeviationRecord(record).length > 0) throw new Error("malformed sdd snapshot");
      // M3: the classifierOutcome/status tie holds at rest too — a crafted
      // state file with a nonmaterial status over a material outcome (or
      // any other inconsistent pair) is malformed, never loaded.
      if (validateDeviationClassification(record).length > 0) {
        throw new Error("malformed sdd snapshot");
      }
    }
    for (const record of snapshot.parks ?? []) {
      if (validateParkRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const record of snapshot.conflicts ?? []) {
      if (validateConflictRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const record of snapshot.impactChecks ?? []) {
      if (validateImpactCheckRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const record of snapshot.acceptances ?? []) {
      if (validateAcceptanceRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const pointer of snapshot.pointers ?? []) {
      if (validateSpecPointer(pointer).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const record of snapshot.compacts ?? []) {
      if (validateCompactSpecRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    for (const record of snapshot.authorizations ?? []) {
      if (validateAuthorizationRecord(record).length > 0) throw new Error("malformed sdd snapshot");
    }
    this.deviations.clear();
    this.parks.clear();
    this.conflicts.clear();
    this.impactChecks.clear();
    this.acceptances.clear();
    this.pointers.clear();
    this.compacts.clear();
    this.authorizations.clear();
    for (const record of snapshot.deviations ?? []) {
      this.deviations.set(record.id, freezeDeviation(record));
    }
    for (const record of snapshot.parks ?? []) {
      this.parks.set(record.id, freezePark(record));
    }
    for (const record of snapshot.conflicts ?? []) {
      this.conflicts.set(record.id, freezeConflict(record));
    }
    for (const record of snapshot.impactChecks ?? []) {
      this.impactChecks.set(record.id, freezeImpactCheck(record));
    }
    for (const record of snapshot.acceptances ?? []) {
      this.acceptances.set(record.id, freezeAcceptance(record));
    }
    for (const pointer of snapshot.pointers ?? []) {
      this.pointers.set(pointer.revisionId, Object.freeze({ ...pointer }));
    }
    for (const record of snapshot.compacts ?? []) {
      this.compacts.set(record.id, freezeCompact(record));
    }
    for (const record of snapshot.authorizations ?? []) {
      this.authorizations.set(record.id, freezeAuthorization(record));
    }
  }
}

// ---------------------------------------------------------------------------
// Tiny classifier + CompactSpecRecord + promotion (F3-SD-05 — Stage B)
// ---------------------------------------------------------------------------

/** Tiny eligibility: ALL FOUR criteria must hold for a compact record.
 * Any failure means not tiny — the fuller structure is required. */
export interface TinyEligibilityInput {
  readonly boundedTouchSet: boolean;
  readonly explicitTransformation: boolean;
  readonly reversibility: boolean;
  readonly deterministicVerification: boolean;
}

/** Per-criterion failure tags: each names the unmet criterion. */
export const TINY_FAILURE_TAGS = {
  boundedTouchSet: "SDD-TINY-NO-BOUNDED-TOUCH-SET",
  explicitTransformation: "SDD-TINY-NO-EXPLICIT-TRANSFORMATION",
  reversibility: "SDD-TINY-NO-REVERSIBILITY",
  deterministicVerification: "SDD-TINY-NO-DETERMINISTIC-VERIFICATION",
} as const;

/**
 * Pure tiny classifier (F3-SD-05): tiny iff bounded named touch set
 * (single file-or-equivalent) AND explicit transformation AND
 * reversibility AND deterministic verification. Non-boolean inputs
 * fail their criterion — never a silent pass.
 */
export function classifyTinyEligibility(input: TinyEligibilityInput): {
  tiny: boolean;
  failures: string[];
} {
  if (input === undefined || input === null) {
    return { tiny: false, failures: [...Object.values(TINY_FAILURE_TAGS)] };
  }
  const failures: string[] = [];
  if (input.boundedTouchSet !== true) failures.push(TINY_FAILURE_TAGS.boundedTouchSet);
  if (input.explicitTransformation !== true) failures.push(TINY_FAILURE_TAGS.explicitTransformation);
  if (input.reversibility !== true) failures.push(TINY_FAILURE_TAGS.reversibility);
  if (input.deterministicVerification !== true) {
    failures.push(TINY_FAILURE_TAGS.deterministicVerification);
  }
  return { tiny: failures.length === 0, failures };
}

/** A promoted compact's supersession: the fuller requirement that
 * governs after the reclassification signal, plus when it was set. */
export interface CompactPromotion {
  readonly fullerRequirement: string;
  readonly promotedAt: string;
}

/** Tiny-only compact spec+plan (F3-SD-05): intent, boundaries, and
 * acceptance plus the tiny-eligibility justification, revision-bound
 * like every delegation envelope. Compactness never waives
 * review/approval; promotion supersedes it (never edits it). */
export interface CompactSpecRecord {
  readonly id: string;
  readonly intent: string;
  readonly boundaries: string;
  readonly acceptance: string;
  readonly tinyEligibility: TinyEligibilityInput;
  readonly specRevision: string;
  readonly recordedAt: string;
  readonly promotion?: CompactPromotion;
}

/** Shape validation: all four content fields named, revision-bound,
 * and tiny by the classifier — any eligibility failure refuses the
 * compact (the fuller structure is required). */
export function validateCompactSpecRecord(record: CompactSpecRecord): string[] {
  // Untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-COMPACT-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-COMPACT-NO-ID");
  if (!nonEmpty(record.intent)) errors.push("SDD-COMPACT-NO-INTENT");
  if (!nonEmpty(record.boundaries)) errors.push("SDD-COMPACT-NO-BOUNDARIES");
  if (!nonEmpty(record.acceptance)) errors.push("SDD-COMPACT-NO-ACCEPTANCE");
  if (!nonEmpty(record.specRevision)) errors.push("SDD-COMPACT-NO-REVISION");
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-COMPACT-NO-TIMESTAMP");
  const eligibility = record.tinyEligibility;
  if (eligibility === undefined || eligibility === null || typeof eligibility !== "object") {
    errors.push("SDD-COMPACT-NOT-TINY");
  } else {
    const { tiny, failures } = classifyTinyEligibility(eligibility);
    if (!tiny) errors.push("SDD-COMPACT-NOT-TINY", ...failures);
  }
  const promotion = record.promotion;
  if (promotion !== undefined) {
    if (
      promotion === null ||
      typeof promotion !== "object" ||
      !nonEmpty(promotion.fullerRequirement) ||
      !nonEmpty(promotion.promotedAt)
    ) {
      errors.push("SDD-COMPACT-BAD-PROMOTION");
    }
  }
  return errors;
}

function freezeCompact(record: CompactSpecRecord): CompactSpecRecord {
  return Object.freeze({
    ...record,
    tinyEligibility: Object.freeze({ ...record.tinyEligibility }),
    ...(record.promotion === undefined ? {} : { promotion: Object.freeze({ ...record.promotion }) }),
  });
}

// ---------------------------------------------------------------------------
// AuthorizationRecord ordering state (F3-SD-08 — Stage B)
// ---------------------------------------------------------------------------

/** Ordering-state status: authorization is recorded BEFORE the required
 * updated review completes; execution stays gated until review-completed. */
export type AuthorizationStatus = "authorization-recorded" | "review-completed";

/** Provenance for an explicit user change request (F3-SD-08 + F2-PE-06):
 * user-direct or explicit instruction only — never quote, tool output,
 * or specialist request (the quote-never-grants rule). */
export type AuthorizationProvenance =
  | { readonly kind: "user-direct" }
  | { readonly kind: "explicit-instruction"; readonly instruction: string };

export interface AuthorizationRecord {
  readonly id: string;
  readonly requestedChange: string;
  readonly provenance: AuthorizationProvenance;
  readonly status: AuthorizationStatus;
  readonly recordedAt: string;
  readonly reviewRef?: string;
  readonly reviewCompletedAt?: string;
}

/** Runtime provenance gate: forged kinds (quote, tool-output,
 * specialist, anything else) refuse — the type allows only the two
 * valid kinds at compile time, this closes the untrusted-input path. */
export function validateAuthorizationProvenance(provenance: {
  readonly kind: string;
  readonly instruction?: string;
}): string[] {
  if (provenance === undefined || provenance === null || typeof provenance !== "object") {
    return ["SDD-AUTH-BAD-PROVENANCE"];
  }
  if (provenance.kind !== "user-direct" && provenance.kind !== "explicit-instruction") {
    return ["SDD-AUTH-BAD-PROVENANCE"];
  }
  if (provenance.kind === "explicit-instruction" && !nonEmpty(provenance.instruction)) {
    return ["SDD-AUTH-NO-INSTRUCTION"];
  }
  return [];
}

/** Shape validation for the ordering-state record. */
export function validateAuthorizationRecord(record: AuthorizationRecord): string[] {
  // Untrusted restore input may be null — never a TypeError.
  if (record === undefined || record === null) return ["SDD-AUTH-INVALID"];
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-AUTH-NO-ID");
  if (!nonEmpty(record.requestedChange)) errors.push("SDD-AUTH-NO-CHANGE");
  errors.push(...validateAuthorizationProvenance(record.provenance as { readonly kind: string }));
  if (record.status !== "authorization-recorded" && record.status !== "review-completed") {
    errors.push("SDD-AUTH-BAD-STATUS");
  }
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-AUTH-NO-TIMESTAMP");
  if (record.status === "review-completed") {
    if (!nonEmpty(record.reviewRef)) errors.push("SDD-AUTH-NO-REVIEW");
    if (!nonEmpty(record.reviewCompletedAt)) errors.push("SDD-AUTH-NO-TIMESTAMP");
  }
  return errors;
}

function freezeAuthorization(record: AuthorizationRecord): AuthorizationRecord {
  return Object.freeze({
    ...record,
    provenance:
      record.provenance.kind === "user-direct"
        ? Object.freeze({ kind: "user-direct" as const })
        : Object.freeze({
            kind: "explicit-instruction" as const,
            instruction: record.provenance.instruction,
          }),
  });
}
