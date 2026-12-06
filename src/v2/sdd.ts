// Stage A data layer: SDD/drift record schemas, the four-dimension
// materiality classifier, contest routing, and the hash-pointer store
// (dispatch-4sk).
//
// Authority: docs/features/sdd-workflow.md via .tgo/dispatch-f3/digest.md
// (F3-SD-01 … F3-SD-12). Scope is the digest missing-list DATA LAYER only:
// record schemas, the four-dimension classifier (F3-SD-02/03), contest
// routing (F3-SD-03a), and the hash-pointer store (F3-SD-12/Q48).
// Lifecycle gates are Stage B; verdict/acceptance wiring is Stage C.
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

import type { SeatId } from "./seats.js";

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

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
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
  readonly whatDeviated: string;
  readonly justification: FourDimensionJustification;
  readonly beadsLink: string;
  readonly dispatcherSignature: string;
  readonly recordedAt: string;
  readonly status: DeviationStatus;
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
  const errors: string[] = [];
  if (!nonEmpty(record.id)) errors.push("SDD-DEVIATION-NO-ID");
  if (!nonEmpty(record.delegationId)) errors.push("SDD-DEVIATION-NO-DELEGATION");
  if (!nonEmpty(record.taskId)) errors.push("SDD-DEVIATION-NO-TASK");
  if (!nonEmpty(record.whatDeviated)) errors.push("SDD-DEVIATION-NO-DESCRIPTION");
  const justification = record.justification;
  if (
    justification === undefined ||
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
  return Object.freeze({ ...record, justification: Object.freeze({ ...record.justification }) });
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
}

/** Shape validation for a park record. The cleared trio is lifecycle
 * output (Stage B): absent while parked, all-or-nothing when present. */
export function validateParkRecord(record: ParkRecord): string[] {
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
  return errors;
}

function freezePark(record: ParkRecord): ParkRecord {
  return Object.freeze({ ...record });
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
      if (item === undefined || !nonEmpty(item.branch)) errors.push("SDD-IMPACT-NO-ITEM-BRANCH");
      else if (branchesOk && !branches.includes(item.branch)) {
        errors.push("SDD-IMPACT-UNKNOWN-BRANCH");
      }
      if (item !== undefined && item.need !== "material" && item.need !== "proceed-editorial") {
        errors.push("SDD-IMPACT-BAD-NEED");
      }
      if (
        item !== undefined &&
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
        !items.some((item) => item !== undefined && item.branch === branch)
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
    (acceptedBy.kind !== "user-direct" && acceptedBy.kind !== "explicit-instruction")
  ) {
    errors.push("SDD-ACCEPTANCE-NO-ACCEPTOR");
  } else if (acceptedBy.kind === "explicit-instruction" && !nonEmpty(acceptedBy.provenance)) {
    errors.push("SDD-ACCEPTANCE-NO-PROVENANCE");
  }
  if (!nonEmpty(record.recordedAt)) errors.push("SDD-ACCEPTANCE-NO-TIMESTAMP");
  return errors;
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
  if (pointer === undefined) return ["SDD-POINTER-BAD"];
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
}

/**
 * SDD evidence registry: holds all Stage A records plus spec pointers.
 * Append-only: record methods refuse duplicates and invalid shapes;
 * deviation status advances exclusively through contestDeviation /
 * adjudicateDeviation / userArbitrate. persist() yields a plain object
 * and restore() takes one back (the adapter snapshot wiring is Stage B,
 * but the registry is snapshot-ready now).
 */
export class SddRegistry {
  private readonly deviations = new Map<string, DeviationRecord>();
  private readonly parks = new Map<string, ParkRecord>();
  private readonly conflicts = new Map<string, ConflictRecord>();
  private readonly impactChecks = new Map<string, ImpactCheckRecord>();
  private readonly acceptances = new Map<string, AcceptanceRecord>();
  private readonly pointers = new Map<string, SpecPointer>();

  recordDeviation(record: DeviationRecord): { recorded: boolean; reason: string } {
    if (validateDeviationRecord(record).length > 0) {
      return { recorded: false, reason: "SDD-DEVIATION-INVALID" };
    }
    if (!RECORDABLE_DEVIATION_STATUSES.includes(record.status)) {
      return { recorded: false, reason: "SDD-DEVIATION-BAD-STATUS" };
    }
    if (this.deviations.has(record.id)) return { recorded: false, reason: "SDD-DEVIATION-DUPLICATE" };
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
   * Flag a recorded nonmaterial classification (F3-SD-03a). ANY seat or
   * user may flag — the flagger is an opaque non-empty label, never an
   * authority check. A flag promotes nonmaterial to contested; every
   * other status refuses (already paused, routed, or terminal).
   */
  contestDeviation(
    recordId: string,
    flaggedBy: string,
    reason: string,
  ): { contested: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { contested: false, reason: "SDD-NO-RECORD" };
    if (!nonEmpty(flaggedBy)) return { contested: false, reason: "SDD-CONTEST-NO-FLAGGER" };
    if (!nonEmpty(reason)) return { contested: false, reason: "SDD-CONTEST-NO-REASON" };
    if (record.status !== "nonmaterial") return { contested: false, reason: "SDD-CONTEST-STATE" };
    this.deviations.set(recordId, freezeDeviation({ ...record, status: "contested" }));
    return { contested: true, reason: "SDD-CONTESTED" };
  }

  /**
   * Expert-consult adjudication of a contested deviation (F3-SD-03a).
   * Only the Expert adjudicates: the Dispatcher (or any other seat)
   * attempting to rule on the classification is refused — the Dispatcher
   * never has the last word on its own deviation.
   */
  adjudicateDeviation(
    recordId: string,
    adjudicator: Adjudicator,
    verdict: ClassVerdict,
  ): { adjudicated: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { adjudicated: false, reason: "SDD-NO-RECORD" };
    if (adjudicator !== "expert") return { adjudicated: false, reason: "SDD-ADJUDICATE-DENIED" };
    if (verdict !== "material" && verdict !== "nonmaterial") {
      return { adjudicated: false, reason: "SDD-ADJUDICATE-BAD-VERDICT" };
    }
    if (record.status !== "contested") {
      return { adjudicated: false, reason: "SDD-ADJUDICATE-STATE" };
    }
    const status: DeviationStatus =
      verdict === "material" ? "adjudicated-material" : "adjudicated-nonmaterial";
    this.deviations.set(recordId, freezeDeviation({ ...record, status }));
    return { adjudicated: true, reason: "SDD-ADJUDICATED" };
  }

  /**
   * User arbitration of a disputed adjudication (F3-SD-03a). Runs only
   * after a contested adjudication; the outcome is TERMINAL — no further
   * contest, adjudication, or arbitration on the record.
   */
  userArbitrate(
    recordId: string,
    verdict: ClassVerdict,
  ): { arbitrated: boolean; reason: string } {
    const record = this.deviations.get(recordId);
    if (record === undefined) return { arbitrated: false, reason: "SDD-NO-RECORD" };
    if (verdict !== "material" && verdict !== "nonmaterial") {
      return { arbitrated: false, reason: "SDD-ARBITRATE-BAD-VERDICT" };
    }
    if (record.status !== "adjudicated-material" && record.status !== "adjudicated-nonmaterial") {
      return { arbitrated: false, reason: "SDD-ARBITRATE-STATE" };
    }
    const status: DeviationStatus =
      verdict === "material" ? "user-arbitrated-material" : "user-arbitrated-nonmaterial";
    this.deviations.set(recordId, freezeDeviation({ ...record, status }));
    return { arbitrated: true, reason: "SDD-ARBITRATED" };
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

  lookupByRevision(revisionId: string): SpecPointer | undefined {
    return this.pointers.get(revisionId);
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
    };
  }

  restore(snapshot: SddSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported sdd snapshot");
    for (const record of snapshot.deviations ?? []) {
      if (validateDeviationRecord(record).length > 0) throw new Error("malformed sdd snapshot");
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
    this.deviations.clear();
    this.parks.clear();
    this.conflicts.clear();
    this.impactChecks.clear();
    this.acceptances.clear();
    this.pointers.clear();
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
  }
}
