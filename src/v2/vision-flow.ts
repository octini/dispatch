// F17-VL-04/05/06/07/08/10 Stage B (dispatch-9hw): the delegation-path
// vision consult flow — pure composition over the V2 kernel guards.
//
// Authority: docs/features/vision-lane.md F17-VL-04 … VL-11 +
// src/v2/vision.ts (kernel) + src/eyes/consult.ts (routing/charges).
// This module performs no I/O, launches no sessions, reads no image
// bytes, and never invents a description. Timestamps (`when`/`at`) and
// model names arrive as parameters — the kernel is clock-less by design,
// the plugin stamps time at the tool layer (the M7 pattern).
//
// Order is load-bearing: scope gate (VL-07) first, then runtime
// availability (VL-10), then eyes routing (VL-04), then consult build,
// then return validation + stamp (VL-04/06), then charge disclosure
// (VL-05), then failure/park (VL-08). The VL-11 dispute surface lives in
// vision-registry.ts + the dispatch_vision tool; the live legs stay a
// separate task.

import { chargeEyes, routeEyes, stampDirectRead, type EyesPath } from "../eyes/consult.js";
import {
  assertConsultReturn,
  buildSeekerConsult,
  carryStampThroughEnvelope,
  CONSULT_VERDICT_WEIGHT,
  decideVisionRetry,
  gateEyelessReview,
  parkVisionWork,
  resolveRuntimeAvailability,
  routeVisionWork,
  stampDescription,
  treatImageTextAsEvidence,
  NO_EYES_DISCLOSURE,
  type ConsultProvenanceClaim,
  type StampedDescription,
  type VisionFailure,
  type VisionPark,
  type VisionProvenance,
} from "./vision.js";
import {
  visionCapableForAssignment,
  type VisionModelFlag,
} from "./vision-flags.js";
import type { DelegationEnvelope, DelegationRegistry } from "./delegation.js";
import type { SddRegistry } from "./sdd.js";

// ------------------------------------------------- CONSULT MARKER (VL-04) --

// The consult marker rides the brief (lighter than an envelope schema
// change — recorded Stage B decision). The plugin's delegation-complete
// flow recognizes a consult by this marker in the stored envelope's
// taskContent; a completion whose envelope lacks it is not a consult
// return and is ignored (never validated as one).
export const VISION_CONSULT_MARKER = "[VISION-CONSULT F17-VL-04]" as const;

// The structured-return instruction the brief carries: the seeker's
// report MUST carry the JSON block below. A report without it is
// malformed — disclosed, never fabricated (VL-08). The instruction
// teaches by copy: a LITERAL fenced example of the exact JSON to emit
// (the few-shot pattern — far more reliable for shape compliance than
// instruction alone). The example asks only for what the seeker knows
// (the description + the paths it read); the seat and time are NOT
// demanded — the plugin stamps those authoritatively at completion
// (Stage C+1 compliance-burden reduction). The example costs ~100
// tokens of envelope content (never prompt-core).
export const VISION_STRUCTURED_RETURN_INSTRUCTION =
  'Return a single structured block as JSON: {"description": string, "imageRefs": string[], "provenance": {"images": string[]}} (F17-VL-04). The block is required; a report without it is malformed, never fabricated. Return EXACTLY this JSON shape (a fenced block):\n```json\n{"description": "<what you observe in the image(s)>", "imageRefs": ["<the image paths you read>"], "provenance": {"images": ["<the same image paths>"]}}\n``` The provenance MUST be an object ({"images": [...]}), never a sentence — WRONG: "provenance": "a visual read of the image" ✗.' as const;

// The return contract the consult delegation carries (the envelope's
// returnContract field): the same shape, named once so the brief and
// the envelope cannot drift apart.
export const VISION_CONSULT_RETURN_CONTRACT =
  "structured JSON {description, imageRefs, provenance} per F17-VL-04; a return without refs is refused; a string/absent provenance derives from imageRefs with disclosure; a malformed return discloses, never fabricates" as const;

/** A brief carries the consult marker (the delegation-complete gate). */
export function isVisionConsultBrief(brief: unknown): boolean {
  return typeof brief === "string" && brief.includes(VISION_CONSULT_MARKER);
}

/** A stored envelope is a vision consult return iff BOTH hold: the brief
 * carries the consult marker AND the envelope's returnContract is the
 * consult contract the draft sets. The marker alone is quotable into an
 * unrelated delegation (a dispatcher quoting the instruction elsewhere);
 * the contract corroboration closes that false positive — a quoted marker
 * without the contract is ignored, never validated as a return. */
export function isVisionConsultIntent(
  envelope: Pick<DelegationEnvelope, "taskContent" | "returnContract"> | undefined,
): boolean {
  if (envelope === undefined) return false;
  return (
    isVisionConsultBrief(envelope.taskContent) &&
    envelope.returnContract === VISION_CONSULT_RETURN_CONTRACT
  );
}

/** Build the bounded consult brief: the ask + the structured-return
 * instruction + the marker. The ask names the X in "observe these
 * images and report X". */
export function buildVisionConsultBrief(ask: string): string {
  if (typeof ask !== "string" || ask.trim() === "") {
    throw new Error("vision refused: consult names no observation brief (F17-VL-04)");
  }
  return `observe these images and report ${ask.trim()}\n${VISION_STRUCTURED_RETURN_INSTRUCTION}\n${VISION_CONSULT_MARKER}`;
}

/** Build the bounded Seeker consult (images + marked brief). */
export function buildVisionConsult(images: readonly string[], ask: string): {
  readonly kind: "seeker-consult";
  readonly images: readonly string[];
  readonly brief: string;
} {
  return buildSeekerConsult(images, buildVisionConsultBrief(ask));
}

/** The delegation draft the dispatcher issues via dispatch_delegate:
 * the envelope's artifacts field carries the image paths; the brief
 * carries the structured-return instruction + the marker. */
export function visionConsultDelegationDraft(
  images: readonly string[],
  ask: string,
): {
  readonly seat: "seeker";
  readonly artifacts: readonly string[];
  readonly taskContent: string;
  readonly returnContract: string;
} {
  const consult = buildVisionConsult(images, ask);
  return {
    seat: "seeker",
    artifacts: [...consult.images],
    taskContent: consult.brief,
    returnContract: VISION_CONSULT_RETURN_CONTRACT,
  };
}

// ------------------------------------------- RETURN VALIDATION (VL-04/06) --

/** Extract the structured JSON block from a seeker's report. The
 * report carries prose around the block; the block is the evidence.
 * Accepts a bare JSON body or a ```json fenced block. Throws with the
 * malformed-return disclosure (never a fabricated description). */
export function extractConsultBlock(report: string): unknown {
  if (typeof report !== "string" || report.trim() === "") {
    throw new Error("vision refused: consult return carries no structured block (F17-VL-04); the consult does not fabricate (F17-VL-08)");
  }
  const fenced = /```json\s*([\s\S]*?)```/i.exec(report);
  const body = (fenced?.[1] ?? report).trim();
  try {
    return JSON.parse(body);
  } catch {
    /* not a bare body: fall through to the candidate scan below */
  }
  // The first-{ to last-} slice mis-slices when prose after the block
  // contains a brace ("see the diagram}") or when two blocks are present
  // (a valid return refused, then a spurious F5 burn). Instead scan every
  // `{` start in order, longest `}` end first: the first candidate that
  // parses wins. Nothing parsing refuses — fail-closed, never fabricated.
  const starts: number[] = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "{") starts.push(i);
  }
  for (const start of starts) {
    for (let end = body.length - 1; end > start; end--) {
      if (body[end] !== "}") continue;
      try {
        return JSON.parse(body.slice(start, end + 1));
      } catch {
        /* not this end; keep scanning */
      }
    }
  }
  throw new Error("vision refused: consult return carries no structured block (F17-VL-04); the consult does not fabricate (F17-VL-08)");
}

export interface VisionConsultCompletion {
  readonly consultId: string;
  readonly when: string;
  readonly model: string;
}

/** The completion detail: the stamped description plus whether the
 * Stage C+2 fallback fired (a string/absent provenance normalized from
 * the seeker's own imageRefs) and the note length for disclosure. */
export interface VisionCompletionDetail {
  readonly stamped: StampedDescription;
  readonly derivedFromImageRefs: boolean;
  readonly noteLength: number;
}

/** Validate a seeker's report, normalize the provenance, and stamp the
 * description (the delegation-complete flow). The provenance stamps
 * seat = seeker (the eyes), when = completion time. The images come
 * from the block's object provenance when it names them, else from the
 * block's own imageRefs (the fallback: the seeker's string/absent
 * provenance carries no images of its own, so the images claim stands
 * in — normalization, never fabrication — with the string as a note).
 * The consult id + model travel on the decision-log record (see
 * visionDescriptionRecordId). Throws on malformed returns — the caller
 * discloses, never fabricates. */
export function completeVisionConsultDetailed(
  report: string,
  completion: VisionConsultCompletion,
): VisionCompletionDetail {
  if (completion.consultId.trim() === "") {
    throw new Error("vision refused: consult completion names no consult id (F17-VL-06)");
  }
  if (completion.when.trim() === "") {
    throw new Error("vision refused: consult completion carries no time (F17-VL-06)");
  }
  const block = extractConsultBlock(report);
  assertConsultReturn(block);
  const proven: ConsultProvenanceClaim = block.provenance;
  const derived = typeof proven !== "object" || proven === null;
  // The object path's images are guaranteed non-empty by the assert;
  // the fallback path reuses the block's own (asserted non-empty) refs.
  // stampDescription re-checks images below (defense in depth).
  const provenanceImages = derived ? [...block.imageRefs] : [...(proven as VisionProvenance).images];
  const note = typeof proven === "string" && proven.length > 0 ? proven : undefined;
  void completion.model;
  const stamped = stampDescription(block.description, block.imageRefs, {
    images: provenanceImages,
    seat: "seeker",
    when: completion.when,
    ...(note === undefined ? {} : { note }),
  });
  return { stamped, derivedFromImageRefs: derived, noteLength: note?.length ?? 0 };
}

/** Validate a seeker's report and stamp the description (the
 * delegation-complete flow). Thin wrapper over the detailed
 * completion — existing callers keep the stamped description. */
export function completeVisionConsult(
  report: string,
  completion: VisionConsultCompletion,
): StampedDescription {
  return completeVisionConsultDetailed(report, completion).stamped;
}

/** The decision-log record id for a stamped consult description. The
 * stamp travels via the record: envelopes reference the record id and
 * the record carries the stamp (carryStampThroughEnvelope). */
export function visionDescriptionRecordId(consultId: string): string {
  if (consultId.trim() === "") {
    throw new Error("vision refused: description record names no consult id (F17-VL-06)");
  }
  return `vision-desc-${consultId.trim()}`;
}

/** Carry the stamp through an envelope reference: the stamped record
 * travels by id; the stamp rides the record (F10/F11-DM-02). */
export function carryVisionStampForEnvelope(stamped: StampedDescription): StampedDescription {
  return carryStampThroughEnvelope(stamped);
}

// ---------------------------------------------- CHARGE WIRING (VL-05) ----

/** The eyes spend as the `charged` decision-log label:
 * consult "1/1/0" (1 invocation / 1 F1-Q11 global-ceiling slot / 0
 * verdict weight); direct "0/0/0" (the Dispatcher's own turn consumes
 * none). */
export function visionChargeLabel(path: EyesPath): "1/1/0" | "0/0/0" {
  const charge = chargeEyes(path);
  const verdict = charge.verdictWeight ? 1 : 0;
  return `${charge.taskInvocations}/${charge.globalCeilingSlots}/${verdict}` as "1/1/0" | "0/0/0";
}

/** The consult NEVER decides a review: the description record carries
 * verdictWeight 0 and evidence-only standing (VL-05 Preventive). One
 * rule, one source: the 0 is guarded on the kernel's no-verdict-weight
 * rule. The guard is a tripwire, not a computation — if the kernel ever
 * grants weight, `CONSULT_VERDICT_WEIGHT === "none"` stops overlapping
 * (TS2367) and the charge-label test (the consult's pinned 0 slot)
 * fails. Both `? 0 : 0` arms read 0 on purpose: the line can only ever
 * be 0; only its guard can break. */
export const VISION_DESCRIPTION_VERDICT_WEIGHT: 0 =
  CONSULT_VERDICT_WEIGHT === "none" && !chargeEyes("seeker-consult").verdictWeight ? 0 : 0;

export function visionEvidenceView(stamped: StampedDescription): {
  readonly standing: "evidence-only";
  readonly grantsAuthority: false;
  readonly verdictWeight: 0;
  readonly description: string;
  readonly imageRefs: readonly string[];
  readonly provenance: StampedDescription["provenance"];
} {
  // R3a honest composition: the standing/grantsAuthority derive from the
  // kernel's treatImageAsEvidence (the VL-07 injection-guard rule), not
  // from local literals — the surfaced result is read, never voided.
  const surfaced = treatImageTextAsEvidence(stamped.description);
  return {
    standing: surfaced.standing,
    grantsAuthority: surfaced.grantsAuthority,
    verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
    description: stamped.description,
    imageRefs: [...stamped.imageRefs],
    provenance: stamped.provenance,
  };
}

// ------------------------------------------- ROUTING + RUNTIME (VL-04/10) --

export interface PlanVisionWorkInput {
  readonly images: readonly string[];
  readonly ask: string;
  /** Optional class gate (VL-07): seven visual classes route to the
   * lane; no-scope classes refuse before anything else runs. */
  readonly workClass?: string | undefined;
  /** Eyes routing (VL-04): the multimodal Dispatcher reads directly. */
  readonly dispatcherMultimodal: boolean;
  readonly independentEyesWanted?: boolean | undefined;
  /** Runtime availability (VL-10): pre-derived booleans at consult
   * time (the serving models' flags — preset assignment or
   * backup-substituted model through the flags table). */
  readonly dispatcherCapable: boolean;
  readonly seekerCapable: boolean;
}

export type PlannedVisionWork =
  | {
      readonly outcome: "direct-read";
      readonly path: EyesPath;
      readonly charged: "0/0/0";
    }
  | {
      readonly outcome: "seeker-consult";
      readonly path: EyesPath;
      readonly charged: "1/1/0";
      readonly brief: string;
      readonly artifacts: readonly string[];
      readonly returnContract: string;
    }
  | { readonly outcome: "park-no-eyes"; readonly park: VisionPark };

/** Plan one unit of vision work: scope first (VL-07 no-scope
 * refuses), then runtime availability (VL-10 parks with
 * NO_EYES_DISCLOSURE while text-only work continues), then eyes
 * routing (VL-04 direct vs bounded consult). Throws on no-scope /
 * unknown classes and on empty consult inputs (fail-closed). */
export function planVisionWork(input: PlanVisionWorkInput): PlannedVisionWork {
  if (input.images.length === 0) {
    throw new Error("vision refused: consult names no images (F17-VL-04)");
  }
  if (typeof input.ask !== "string" || input.ask.trim() === "") {
    throw new Error("vision refused: consult names no observation brief (F17-VL-04)");
  }
  if (input.workClass !== undefined) {
    routeVisionWork(input.workClass);
  }
  const availability = resolveRuntimeAvailability(input.dispatcherCapable, input.seekerCapable);
  if (availability !== "proceed") return { outcome: "park-no-eyes", park: availability };
  const path = routeEyes({
    dispatcherMultimodal: input.dispatcherMultimodal,
    independentEyesWanted: input.independentEyesWanted ?? false,
  });
  if (path === "direct-read") {
    return { outcome: "direct-read", path, charged: "0/0/0" };
  }
  const draft = visionConsultDelegationDraft(input.images, input.ask);
  return {
    outcome: "seeker-consult",
    path,
    charged: "1/1/0",
    brief: draft.taskContent,
    artifacts: draft.artifacts,
    returnContract: draft.returnContract,
  };
}

/** The live consult gate (VL-10, accumulated review): the serving
 * capability the delegate tool consults before registering a consult
 * (block-built or upgraded). The merged flags table, the preset's
 * dispatcher capability, and the SERVING seeker model. The seeker
 * model is the STATIC preset assignment — no backup-substitution
 * awareness here: backup substitution is VL-10's runtime concern per
 * the recorded Stage-A scope note (setup pins per-preset, VL-10 owns
 * runtime), and the runtime serving-model check at consult time is the
 * live-truth surface. Computed once per setup from the same sources
 * as the vision.pin derivation. Absent (an unconfigured tool surface)
 * reads as no known eyes: the tool refuses + parks (fail-closed). */
export interface VisionConsultGate {
  readonly flags: Readonly<Record<string, VisionModelFlag>>;
  readonly dispatcherCapable: boolean;
  readonly seekerModel: string;
}

/** Derive the runtime seeker capability from the SERVING seeker model
 * (the preset assignment or the backup-substituted model at call
 * time) through the flags table, then resolve availability (VL-10 —
 * the Stage A scope note: setup pins per-preset; this owns runtime). */
export function resolveVisionRuntime(params: {
  readonly dispatcherCapable: boolean;
  readonly seekerModel: string;
  readonly flags: Readonly<Record<string, VisionModelFlag>>;
}): { readonly seekerCapable: boolean; readonly availability: "proceed" | VisionPark } {
  const seekerCapable = visionCapableForAssignment(params.seekerModel, params.flags);
  return { seekerCapable, availability: resolveRuntimeAvailability(params.dispatcherCapable, seekerCapable) };
}

/** Stamp the Dispatcher's direct-read notes (VL-06 both-paths rule):
 * seat = dispatcher, same provenance shape as the consult path. */
export function completeDirectRead(
  images: readonly string[],
  notes: string,
  when: string,
): StampedDescription {
  const provenance = stampDirectRead([...images], when);
  return stampDescription(notes, [...images], {
    images: [...provenance.images],
    seat: provenance.seat,
    when: provenance.when,
  });
}

// ------------------------------------------------ RETRY / PARK (VL-08) ----

export type VisionConsultFailureKind = VisionFailure | "malformed-return" | "crash";

export interface VisionRetryPlan {
  readonly decision: "retry-once" | "park";
  readonly spent: number;
  readonly attempt?: number | undefined;
  readonly park?: VisionPark | undefined;
}

/** Read the F5 per-task attempt accounting from the delegation
 * registry (the F5-Q2 crash budget ≤2/task): spent = recorded crash
 * attempts for the task (0 when unbound/unknown). Pure read — the
 * retry path consumes via noteCrash below. */
export function visionAttemptsSpent(
  delegation: DelegationRegistry | undefined,
  taskId: string,
): number {
  if (delegation === undefined || taskId.trim() === "") return 0;
  try {
    const snapshot = delegation.snapshot();
    const spent = (snapshot.crashAttempts as Record<string, number>)[taskId];
    return typeof spent === "number" && Number.isFinite(spent) && spent >= 0 ? Math.floor(spent) : 0;
  } catch {
    return 0;
  }
}

/** The lane-once ledger (F1 correction): the spec grants the lane ONE
 * bounded retry per consult/task ("ONE bounded infrastructure retry",
 * then the branch parks). The shared F5 counter alone cannot express
 * that — two lane failures would each consume an F5 attempt (two lane
 * retries). The ledger records that the lane has spent its one retry
 * for a task; the plugin binds one ledger per setup (same pattern as
 * the usage store). Without a ledger the lane-once gate cannot apply
 * and only the F5 counter guards — the plugin always binds one. */
export interface LaneRetryLedger {
  hasRetried(taskId: string): boolean;
  markRetried(taskId: string): void;
}

/** In-memory lane-once ledger (plugin-owned; fresh per setup). */
export class MemoryLaneRetryLedger implements LaneRetryLedger {
  private readonly retried = new Set<string>();

  hasRetried(taskId: string): boolean {
    return this.retried.has(taskId);
  }

  markRetried(taskId: string): void {
    this.retried.add(taskId);
  }
}

/** Decide retry vs park for a consult failure and CONSUME the
 * accounting. TWO gates, in order: (1) the F5 counter guard — a spent
 * allowance (both attempts gone, e.g. on non-vision crashes, VL-15)
 * parks immediately with no lane accounting consumed; (2) the lane-once
 * gate — the FIRST lane failure retries (consuming one F5 attempt via
 * noteCrash); the failed retry parks DIRECTLY (no second lane retry,
 * no second F5 consumption). A task with one prior non-vision crash
 * still gets its per-spec lane retry (the allowance remains). The park
 * discloses with fabricated:false — NEVER fabricated content. */
export function planVisionRetry(params: {
  readonly failure: VisionConsultFailureKind;
  readonly taskId: string;
  readonly delegation?: DelegationRegistry | undefined;
  readonly laneRetries?: LaneRetryLedger | undefined;
  readonly reason?: string | undefined;
}): VisionRetryPlan {
  const kernelFailure: VisionFailure =
    params.failure === "unreadable" || params.failure === "refused" || params.failure === "timed-out"
      ? params.failure
      : "refused";
  const spent = visionAttemptsSpent(params.delegation, params.taskId);
  if (decideVisionRetry(kernelFailure, spent) === "park") {
    return { decision: "park", spent, park: lanePark(params.reason) };
  }
  if (params.laneRetries?.hasRetried(params.taskId) === true) {
    // The lane already spent its ONE retry for this task — the failed
    // retry parks directly (VL-08), consuming no further F5 attempt.
    return { decision: "park", spent, park: lanePark(params.reason) };
  }
  params.laneRetries?.markRetried(params.taskId);
  if (params.delegation !== undefined && params.taskId.trim() !== "") {
    const verdict = params.delegation.noteCrash(params.taskId);
    return { decision: "retry-once", spent, attempt: verdict.attempt };
  }
  return { decision: "retry-once", spent, attempt: spent + 1 };
}

/** The lane park disclosure: the caller's reason when given, else the
 * standing VL-08 disclosure. */
function lanePark(reason: string | undefined): VisionPark {
  return parkVisionWork(
    reason !== undefined && reason.trim() !== ""
      ? reason
      : "vision consult failed; F5 allowance spent — parked per F3-SD-04a with disclosure; never fabricated (F17-VL-08)",
  );
}

export interface VisionParkRecordInput {
  readonly id: string;
  readonly branch: string;
  readonly reason: string;
  readonly at: string;
  readonly parkPoint?: string | undefined;
}

/** Park vision work in the SDD lifecycle (F3-SD-04a): the mechanical
 * park names the branch, the park point, what stays free
 * (independent text-only work proceeds), and the per-case
 * justification (the disclosure). Returns the kernel VisionPark
 * (fabricated:false) plus the SDD verdict. */
export function parkVisionBranch(
  sdd: SddRegistry | undefined,
  input: VisionParkRecordInput,
): { readonly park: VisionPark; readonly parked: boolean; readonly reason: string; readonly parkId: string } {
  const park = parkVisionWork(input.reason);
  const parkId = input.id;
  if (sdd === undefined) return { park, parked: false, reason: "SDD-UNBOUND", parkId };
  const verdict = sdd.parkBranch({
    id: input.id,
    affectedBranch: input.branch,
    parkPoint: input.parkPoint ?? "vision-consult",
    whatStaysFree: "independent text-only work proceeds",
    perCaseMaterialityJustification: input.reason,
    class: "mechanical",
    parkedAt: input.at,
  });
  return { park, parked: verdict.parked, reason: verdict.reason, parkId };
}

/** The no-eyes park reason (VL-10): text-only work continues while
 * vision work parks with this disclosure. */
export function noEyesParkReason(): string {
  return NO_EYES_DISCLOSURE;
}

// --------------------------------------------- EYELESS REVIEW (VL-10) -----

export type VisionReviewGate = "proceed-evidence-only" | "block";

/** The designated review of visual evidence with no eyes BLOCKS (it
 * cannot judge evidence it cannot see); with eyes the description
 * serves as evidence-only with no verdict weight (VL-05/VL-07). */
export function gateVisionReview(params: {
  readonly needsVisualEvidence: boolean;
  readonly eyesAvailable: boolean;
}): VisionReviewGate {
  if (params.needsVisualEvidence && !params.eyesAvailable) {
    gateEyelessReview();
    return "block";
  }
  return "proceed-evidence-only";
}

// ------------------------------- DRAFT-ARTIFACT BINDING (VL-04, Stage C) --

/** Bind a consult return's refs to the draft's artifacts (the
 * envelope's image paths): a returned ref NOT in the draft is
 * disclosed, never refused (Stage C decision). The seeker's read path
 * may surface adjacent images beyond the draft's list; the disclosure
 * keeps the provenance honest while the description's authority stays
 * unchanged (evidence-only). Both the return's imageRefs and its
 * provenance images bind — the union discloses. */
export function checkVisionBinding(
  imageRefs: readonly string[],
  provenanceImages: readonly string[],
  artifacts: readonly string[],
): { readonly bound: boolean; readonly unboundRefs: readonly string[] } {
  const unbound = [...imageRefs, ...provenanceImages].filter((ref) => !artifacts.includes(ref));
  const deduped = [...new Set(unbound)];
  return { bound: deduped.length === 0, unboundRefs: deduped };
}

/** The disclosure for unbound refs (the provenance note): which refs
 * fell outside the draft, with the authority unchanged. */
export function visionBindingDisclosure(unboundRefs: readonly string[]): string {
  return `seeker asserted ${unboundRefs.length} ref(s) outside the draft artifacts (${unboundRefs.join(", ")}); provenance notes them; authority unchanged (evidence-only) (F17-VL-04)`;
}

// -------------------------------- REVIEW POSTURE (VL-05/07, Stage C) ------

/** The evidence-only posture for review consumers (VL-05/VL-07): the
 * same kernel-derived values as visionEvidenceView, for call sites
 * with no description at hand (the review gate). Composes — never
 * literals — so the values cannot drift from the kernel. */
export function visionReviewPosture(): {
  readonly verdictWeight: 0;
  readonly standing: "evidence-only";
  readonly grantsAuthority: false;
} {
  const surfaced = treatImageTextAsEvidence("");
  return {
    verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
    standing: surfaced.standing,
    grantsAuthority: surfaced.grantsAuthority,
  };
}

// ------------------------- MIMIC DETECTION + UPGRADE (VL-04, live legs) ---

/** Visual-observation verbs (a DETECTION HEURISTIC, not a spec
 * constant): the ask targets the image's CONTENT — what it shows —
 * rather than the file's properties — that it exists. Whole-word
 * stems with common inflections; bare `see` never matches inside
 * `seeker`. File-property asks ("verify the file exists") lack these
 * verbs and stay plain. */
const VISION_OBSERVATION_PATTERN =
  /\bwhat\b|\bsees?\b|\bseen\b|\bsaw\b|\blooks?\b|\bobserve\w*\b|\bdescrib\w*\b|\bcolou?rs?\b|\bshown?\b|\bshows?\b|\bshowing\b/i;

/** A consult-mimicking hand-rolled delegation (the live emission stall),
 * HYBRID detector (recorded decision): the upgrade fires when a SEEKER
 * envelope without the consult contract carries (a) the EXACT marker
 * string (the R1a precision arm for marker mimics) OR (b) an
 * image-extension path AND a visual-observation verb (the content arm:
 * per VL-07's own routing, an ask targeting an image's content IS
 * vision work — upgrading it is the lane's routing, not a false
 * positive). Block-built consults always carry the contract, so neither
 * arm re-fires on them (no double upgrade). The residual file-property
 * class ("verify the file exists") lacks the visual verbs and stays
 * plain. */
export function isVisionMimicEnvelope(params: {
  readonly seat: unknown;
  readonly taskContent: unknown;
  readonly returnContract: unknown;
}): boolean {
  if (params.seat !== "seeker") return false;
  if (typeof params.taskContent !== "string") return false;
  if (params.returnContract === VISION_CONSULT_RETURN_CONTRACT) return false;
  if (isVisionConsultBrief(params.taskContent)) return true;
  return (
    extractVisionImagePaths(params.taskContent).length > 0 &&
    VISION_OBSERVATION_PATTERN.test(params.taskContent)
  );
}

/** Extract image paths from free text (the mimic's brief): runs of path
 * characters ending in a vision image extension (.png/.jpg/.jpeg/.gif/
 * .webp, case-insensitive), dequoted and deduped in first-seen order.
 * Best-effort: adjacent prose may ride along only as disclosed paths —
 * the seeker reads what resolves, and the detection is logged. */
export function extractVisionImagePaths(text: string): string[] {
  if (typeof text !== "string" || text.length === 0) return [];
  const raw = text.match(/[\w\-./~+\\]+?\.(?:png|jpg|jpeg|gif|webp)/gi) ?? [];
  const cleaned = raw
    .map((m) => m.replace(/^['"“‘`(<\[]+/, "").replace(/['"”’`)>\].,;:!?]+$/, ""))
    .filter((p) => p.length > 0);
  return [...new Set(cleaned)];
}
