// F17-VL-11 Stage C (dispatch-9hw): the vision record registry — the
// downstream reference for stamped descriptions, disputes, and re-reads.
//
// Authority: docs/features/vision-lane.md F17-VL-11 (the description is
// a revisable best reading, NEVER ground truth; anyone may flag
// DISPUTED → a budgeted re-read; the original preserved) + the kernel
// (src/v2/vision.ts: DESCRIPTION_STANDING, flagDisputed,
// resolveDispute — the budget required, never silent accept).
//
// Pure in-memory registry over injected values: this module performs no
// I/O, launches no sessions, and never invents a description. The
// plugin stamps time at the tool layer (the M7 pattern) — `at` fields
// arrive as parameters. Order is load-bearing: validation before
// storage, existence before transition, dispute before re-read before
// supersede. Records are append-only evidence: a recorded description
// never changes; only the status line advances (current → disputed →
// superseded) plus the dispute/reread provenance it carries.

import {
  DESCRIPTION_STANDING,
  assertConsultReturn,
  flagDisputed,
  resolveDispute,
  type DisputedReading,
  type ReReadPath,
  type StampedDescription,
} from "./vision.js";
import { DISPATCH_SEATS, type SeatId } from "./seats.js";

/** Lifecycle state of one stamped description (VL-11): current, then
 * disputed by anyone, then superseded when a budgeted re-read lands as
 * a new record. The original is preserved at every step. */
export type VisionRecordStatus = "current" | "disputed" | "superseded";

/** Who flagged the reading disputed, why, and when (VL-11: anyone —
 * the user, a seat, the review — may flag; the tool records the
 * VERIFIED caller seat). */
export interface VisionDispute {
  readonly by: SeatId;
  readonly reason: string;
  readonly disputedAt: string;
}

/** One budgeted re-read authorization (VL-11): the path plus the
 * dispatcher's budget attestation (never defaulted — absent refuses).
 * The re-read itself rides the delegation path (a fresh consult); the
 * original stays disputed until the fresh record links back. */
export interface VisionReRead {
  readonly path: ReReadPath;
  readonly requestedBy: "dispatcher";
  readonly requestedAt: string;
  readonly budgetAttested: true;
}

/** One stamped description plus its challenge-path state. The stamp
 * (which images, which seat, when) rides the record; the standing is
 * the kernel's DESCRIPTION_STANDING, never ground truth. */
export interface VisionDescriptionRecord {
  readonly recordId: string;
  readonly consultId: string;
  readonly taskId: string;
  readonly model: string;
  readonly stamped: StampedDescription;
  readonly standing: typeof DESCRIPTION_STANDING;
  readonly status: VisionRecordStatus;
  readonly recordedAt: string;
  /** Refs the seeker asserted outside the draft's artifacts (the
   * binding-check disclosure): provenance-noted, authority unchanged. */
  readonly unboundRefs: readonly string[];
  readonly dispute?: VisionDispute | undefined;
  readonly rereads: readonly VisionReRead[];
  readonly supersededBy?: string | undefined;
  readonly supersededAt?: string | undefined;
}

export interface VisionRecordInput {
  readonly recordId: string;
  readonly consultId: string;
  readonly taskId: string;
  readonly model: string;
  readonly stamped: StampedDescription;
  readonly at: string;
  readonly unboundRefs?: readonly string[] | undefined;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isSeat(value: unknown): value is SeatId {
  return typeof value === "string" && DISPATCH_SEATS.some((s) => s.id === value);
}

function isReReadPath(value: unknown): value is ReReadPath {
  return value === "fresh-consult" || value === "user-eyes";
}

/** Shape validation for a record input: machine-readable tags, empty
 * = valid. The stamp reuses the kernel's consult-return shape (the
 * description + refs + provenance it stamps). */
function validateRecordInput(input: VisionRecordInput): string[] {
  if (input === undefined || input === null) return ["VISION-BAD-RECORD"];
  const errors: string[] = [];
  if (!nonEmpty(input.recordId)) errors.push("VISION-NO-RECORD-ID");
  if (!nonEmpty(input.consultId)) errors.push("VISION-NO-CONSULT-ID");
  if (!nonEmpty(input.taskId)) errors.push("VISION-NO-TASK");
  if (!nonEmpty(input.model)) errors.push("VISION-NO-MODEL");
  if (!nonEmpty(input.at)) errors.push("VISION-NO-TIMESTAMP");
  try {
    assertConsultReturn({
      description: input.stamped?.description,
      imageRefs: input.stamped?.imageRefs,
      provenance: input.stamped?.provenance,
    });
  } catch {
    errors.push("VISION-NO-DESCRIPTION");
  }
  if (input.unboundRefs !== undefined) {
    if (!Array.isArray(input.unboundRefs) || input.unboundRefs.some((r: unknown) => typeof r !== "string")) {
      errors.push("VISION-BAD-REFS");
    }
  }
  return errors;
}

function freezeRecord(record: VisionDescriptionRecord): VisionDescriptionRecord {
  return Object.freeze({
    ...record,
    stamped: Object.freeze({
      ...record.stamped,
      imageRefs: Object.freeze([...record.stamped.imageRefs]),
      provenance: Object.freeze({
        ...record.stamped.provenance,
        images: Object.freeze([...record.stamped.provenance.images]),
      }),
    }),
    unboundRefs: Object.freeze([...record.unboundRefs]),
    rereads: Object.freeze(record.rereads.map((r) => Object.freeze({ ...r }))),
    ...(record.dispute === undefined ? {} : { dispute: Object.freeze({ ...record.dispute }) }),
  });
}

export interface VisionRegistrySnapshot {
  readonly version: 1;
  readonly records: readonly VisionDescriptionRecord[];
}

/** Dispatch-owned vision registry: stamped descriptions plus their
 * VL-11 challenge-path state. Disputes, re-reads, and supersessions
 * are preserved as evidence but never rewrite a recorded description
 * (F17-VL-11: the original preserved, never erased). */
export class VisionRegistry {
  private readonly records = new Map<string, VisionDescriptionRecord>();

  /** Record a stamped consult description (the consult-complete flow
   * writes here; the decision log keeps its line too). */
  recordConsult(input: VisionRecordInput): { recorded: boolean; reason: string } {
    if (validateRecordInput(input).length > 0) {
      return { recorded: false, reason: "VISION-BAD-RECORD" };
    }
    if (this.records.has(input.recordId)) {
      return { recorded: false, reason: "VISION-DUPLICATE" };
    }
    this.records.set(
      input.recordId,
      freezeRecord({
        recordId: input.recordId,
        consultId: input.consultId,
        taskId: input.taskId,
        model: input.model,
        stamped: {
          description: input.stamped.description,
          imageRefs: [...input.stamped.imageRefs],
          provenance: {
            images: [...input.stamped.provenance.images],
            seat: input.stamped.provenance.seat,
            when: input.stamped.provenance.when,
            // The fallback note travels on the stamped provenance
            // (Stage C+2 disclosure): absent on the direct object path.
            ...(input.stamped.provenance.note === undefined
              ? {}
              : { note: input.stamped.provenance.note }),
          },
        },
        standing: DESCRIPTION_STANDING,
        status: "current",
        recordedAt: input.at,
        unboundRefs: [...(input.unboundRefs ?? [])],
        rereads: [],
      }),
    );
    return { recorded: true, reason: "VISION-RECORDED" };
  }

  getRecord(recordId: string): VisionDescriptionRecord | undefined {
    return this.records.get(recordId);
  }

  /** Flag a reading DISPUTED (VL-11: anyone may flag — the tool binds
   * the VERIFIED caller seat). The kernel validates the stamp; the
   * stamped original is preserved, never erased. */
  disputeRecord(
    recordId: string,
    input: { by: SeatId; reason: string; at: string },
  ): { disputed: boolean; reason: string } {
    const record = this.records.get(recordId);
    if (record === undefined) return { disputed: false, reason: "VISION-NO-RECORD" };
    if (!isSeat(input.by)) return { disputed: false, reason: "VISION-BAD-REQUEST" };
    // Free-text reasons trim-check (the kernel park-disclosure precedent):
    // whitespace-only is no disclosure.
    if (typeof input.reason !== "string" || input.reason.trim().length === 0) {
      return { disputed: false, reason: "VISION-BAD-REQUEST" };
    }
    if (!nonEmpty(input.at)) return { disputed: false, reason: "VISION-BAD-REQUEST" };
    if (record.status === "disputed") return { disputed: false, reason: "VISION-ALREADY-DISPUTED" };
    if (record.status === "superseded") return { disputed: false, reason: "VISION-SUPERSEDED" };
    try {
      flagDisputed(record.stamped);
    } catch {
      return { disputed: false, reason: "VISION-BAD-RECORD" };
    }
    this.records.set(
      recordId,
      freezeRecord({
        ...record,
        status: "disputed",
        dispute: { by: input.by, reason: input.reason, disputedAt: input.at },
      }),
    );
    return { disputed: true, reason: "VISION-DISPUTED" };
  }

  /** Authorize the budgeted re-read (VL-11): only a disputed reading
   * resolves, only through the kernel, only with the budget attested
   * (never defaulted, never silent acceptance). The original stays
   * disputed until the fresh record links back via linkSuperseded. */
  rereadRecord(
    recordId: string,
    input: { path: ReReadPath; requestedBy: SeatId; budgetAvailable: boolean; at: string },
  ): { authorized: boolean; reason: string; path?: ReReadPath | undefined } {
    const record = this.records.get(recordId);
    if (record === undefined) return { authorized: false, reason: "VISION-NO-RECORD" };
    if (input.requestedBy !== "dispatcher") {
      return { authorized: false, reason: "VISION-NOT-DISPATCHER" };
    }
    if (!isReReadPath(input.path)) return { authorized: false, reason: "VISION-BAD-REQUEST" };
    if (!nonEmpty(input.at)) return { authorized: false, reason: "VISION-BAD-REQUEST" };
    if (typeof input.budgetAvailable !== "boolean") {
      return { authorized: false, reason: "VISION-BAD-REQUEST" };
    }
    if (record.status !== "disputed") {
      return { authorized: false, reason: "VISION-NOT-DISPUTED" };
    }
    let disputedReading: DisputedReading;
    try {
      disputedReading = flagDisputed(record.stamped);
    } catch {
      return { authorized: false, reason: "VISION-BAD-RECORD" };
    }
    try {
      resolveDispute(disputedReading, input.path, input.budgetAvailable);
    } catch {
      return { authorized: false, reason: "VISION-NO-BUDGET" };
    }
    this.records.set(
      recordId,
      freezeRecord({
        ...record,
        rereads: [
          ...record.rereads,
          { path: input.path, requestedBy: "dispatcher", requestedAt: input.at, budgetAttested: true },
        ],
      }),
    );
    return { authorized: true, reason: "VISION-REREAD-RECORDED", path: input.path };
  }

  /** Link a landed fresh consult back to the disputed original (the
   * re-read completes): the original is preserved with status
   * superseded — never erased, never rewritten. */
  linkSuperseded(
    oldRecordId: string,
    newRecordId: string,
    at: string,
  ): { linked: boolean; reason: string } {
    if (oldRecordId === newRecordId) return { linked: false, reason: "VISION-BAD-REQUEST" };
    const old = this.records.get(oldRecordId);
    if (old === undefined) return { linked: false, reason: "VISION-NO-RECORD" };
    const next = this.records.get(newRecordId);
    if (next === undefined) {
      return { linked: false, reason: "VISION-NO-RECORD" };
    }
    if (!nonEmpty(at)) return { linked: false, reason: "VISION-BAD-REQUEST" };
    if (old.status === "superseded") {
      return { linked: false, reason: "VISION-ALREADY-SUPERSEDED" };
    }
    if (old.status !== "disputed") {
      return { linked: false, reason: "VISION-NOT-DISPUTED" };
    }
    if (next.status !== "current") return { linked: false, reason: "VISION-BAD-REQUEST" };
    this.records.set(
      oldRecordId,
      freezeRecord({ ...old, status: "superseded", supersededBy: newRecordId, supersededAt: at }),
    );
    return { linked: true, reason: "VISION-SUPERSEDED" };
  }

  snapshot(): VisionRegistrySnapshot {
    return { version: 1, records: [...this.records.values()] };
  }

  restore(snapshot: VisionRegistrySnapshot): void {
    if (snapshot === undefined || snapshot === null || snapshot.version !== 1) {
      throw new Error("malformed vision snapshot");
    }
    // Unknown-mediated: Array.isArray on the typed field would narrow to
    // any[] and untype the loop below, so the shape check runs on unknown.
    const candidates: unknown = snapshot.records;
    if (!Array.isArray(candidates)) throw new Error("malformed vision snapshot");
    const next = new Map<string, VisionDescriptionRecord>();
    for (const candidate of candidates) {
      if (candidate === null || typeof candidate !== "object") {
        throw new Error("malformed vision snapshot");
      }
      const record = candidate as VisionDescriptionRecord;
      if (
        validateRecordInput({
          recordId: record.recordId,
          consultId: record.consultId,
          taskId: record.taskId,
          model: record.model,
          stamped: record.stamped,
          at: record.recordedAt,
          unboundRefs: record.unboundRefs,
        }).length > 0 ||
        record.standing !== DESCRIPTION_STANDING ||
        (record.status !== "current" && record.status !== "disputed" && record.status !== "superseded") ||
        !Array.isArray(record.rereads) ||
        record.rereads.some(
          (r) =>
            r === undefined ||
            r === null ||
            typeof r !== "object" ||
            !isReReadPath(r.path) ||
            r.requestedBy !== "dispatcher" ||
            !nonEmpty(r.requestedAt) ||
            r.budgetAttested !== true,
        ) ||
        (record.status === "disputed" && record.dispute === undefined) ||
        (record.status === "superseded" &&
          (!nonEmpty(record.supersededBy) || !nonEmpty(record.supersededAt))) ||
        (record.status === "current" && Array.isArray(record.rereads) && record.rereads.length > 0) ||
        (record.dispute !== undefined &&
          (!isSeat(record.dispute.by) || !nonEmpty(record.dispute.reason) || !nonEmpty(record.dispute.disputedAt))) ||
        ((record.supersededBy !== undefined || record.supersededAt !== undefined) &&
          (!nonEmpty(record.supersededBy) || !nonEmpty(record.supersededAt)))
      ) {
        throw new Error("malformed vision snapshot");
      }
      if (next.has(record.recordId)) throw new Error("malformed vision snapshot");
      next.set(record.recordId, freezeRecord({ ...record }));
    }
    this.records.clear();
    for (const [id, record] of next) this.records.set(id, record);
  }
}
