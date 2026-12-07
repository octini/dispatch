// Phase-3 scaffold: the vision lane (F17 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: vision) +
// docs/features/vision-lane.md F17-VL-01 … F17-VL-11 +
// docs/v2-migration/REQUIREMENTS-F10-F18.md F17 rows. G6/G11 are the exit
// obligation; Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected records: this module performs no I/O,
// reads no image bytes, calls no model, and never invents a description.
// Order is load-bearing throughout: pin gate, then seat routing, then
// independence guard, then flow, then stamp, then trust boundary, then
// failure/availability, then standing. Live multimodal transport belongs to
// the Phase-2 pilot (real-credential lane); here only the routing, guards,
// and evidence rules exist.

import type { SeatId } from "./seats.js";

// ------------------------------------------------------- EYES SEAT (VL-01) --

// F17-VL-01 — THE EYES SEAT: the multimodal Dispatcher reads directly (the
// frontier path, no routing); otherwise the designated eyes is the SEEKER.
export type EyesSeat = "dispatcher" | "seeker";

/** Route vision work: multimodal Dispatcher reads itself, else Seeker eyes. */
export function resolveEyesSeat(dispatcherMultimodal: boolean): EyesSeat {
  return dispatcherMultimodal ? "dispatcher" : "seeker";
}

// F17-VL-01 independence guard + F17-VL-02 (no fifth Observer seat): the
// Writer never describes its own rendered work for verification; the eyes
// function rides the existing seats, never a new one.
export const EYES_ROSTER_NOTE = "four seats plus council mode; no Observer seat" as const;

/** Refuse a Writer self-description of its own rendered work for verification. */
export function assertNotWriterSelfVerification(seat: SeatId, verifiesOwnRenderedWork: boolean): void {
  if (seat === "writer" && verifiesOwnRenderedWork) {
    throw new Error("vision refused: Writer never describes its own rendered work for verification (F17-VL-01)");
  }
}

// ------------------------------------------------- CAPABILITY PINS (VL-03) --

// F17-VL-03 — VISION-CAPABLE PINS: at least ONE of Dispatcher/Seeker is
// vision-capable in every preset (both preferred). Per-SKU flags are F7
// build-pin facts, never asserted here.
export function assertVisionPin(dispatcherCapable: boolean, seekerCapable: boolean): void {
  if (!dispatcherCapable && !seekerCapable) {
    throw new Error("vision refused: pin violation, neither Dispatcher nor Seeker vision-capable (F17-VL-03)");
  }
}

/** Both-capable is preferred (F17-VL-03, dispatch-9hw Stage A):
 * exactly-one-capable holds the pin but discloses the gap;
 * both-capable and the violation path carry no note here (the
 * violation path owns its refusal disclosure). */
export function visionPinDisclosure(dispatcherCapable: boolean, seekerCapable: boolean): string | null {
  if (dispatcherCapable && seekerCapable) return null;
  if (!dispatcherCapable && !seekerCapable) return null;
  return dispatcherCapable
    ? "vision pin holds via Dispatcher only; both Dispatcher and Seeker vision-capable is preferred (F17-VL-03)"
    : "vision pin holds via Seeker only; both Dispatcher and Seeker vision-capable is preferred (F17-VL-03)";
}

// -------------------------------------------------------- EYES FLOW (VL-04) --

// F17-VL-04 — THE EYES FLOW: direct read when multimodal (no routing);
// otherwise a BOUNDED consult to the Seeker returning a structured
// description plus image references plus provenance. Field shapes are a
// downstream pin; here only presence is enforced.
export interface SeekerConsult {
  readonly kind: "seeker-consult";
  readonly images: readonly string[];
  readonly brief: string;
}

/** Build the bounded Seeker consult ("observe these images and report X"). */
export function buildSeekerConsult(images: readonly string[], brief: string): SeekerConsult {
  if (images.length === 0) {
    throw new Error("vision refused: consult names no images (F17-VL-04)");
  }
  if (brief.trim() === "") {
    throw new Error("vision refused: consult names no observation brief (F17-VL-04)");
  }
  return Object.freeze({ kind: "seeker-consult", images: Object.freeze([...images]), brief });
}

export interface VisionProvenance {
  readonly images: readonly string[];
  /** Plugin-stamped (forced at completion): the seeker's block need not
   * carry the seat — the stamp's authority is the plugin's (the forced
   * seat), the seeker's claim is the images list (Stage C+1
   * compliance-burden reduction: demanding the seat from the model was
   * asking for duplication it fumbles). */
  readonly seat?: EyesSeat | undefined;
  /** Plugin-stamped (forced at completion): the seeker's block need not
   * carry the time — same authority split as the seat. */
  readonly when?: string | undefined;
  /** The seeker's verbatim prose when it declines the object shape (the
   * Stage C+2 fallback disclosure): evidence that the images claim was
   * normalized, never invented — the note travels on the stamped
   * record. Absent when the block carried the object shape. */
  readonly note?: string | undefined;
}

/** The seeker's provenance claim: the object shape (direct), a prose
 * string, or absent (both fallback forms — Stage C+2 deliberate spec
 * change). The string/absent forms are NOT fabrication: the images
 * claim (imageRefs, the seeker's own list) is the evidence, the string
 * rides as a note, and the plugin forces seat/when authoritatively. */
export type ConsultProvenanceClaim = VisionProvenance | string | undefined;

export interface ConsultReturn {
  readonly description: string;
  readonly imageRefs: readonly string[];
  readonly provenance: ConsultProvenanceClaim;
}

/** A consult return validates on the description plus the images claim
 * (imageRefs, non-empty). The provenance rides three ways: the object
 * shape (validated for its images list), a prose string, or absent —
 * the string/absent forms are the documented fallback (Stage C+2
 * decision): the images claim IS the evidence and normalizes to the
 * stamped provenance with the string as a note (disclosed, never
 * silent). No images claim (empty/missing imageRefs) refuses — the
 * fallback cannot invent one (the never-fabricate boundary). */
export function assertConsultReturn(candidate: unknown): asserts candidate is ConsultReturn {
  const record = candidate as Record<string, unknown>;
  if (typeof candidate !== "object" || candidate === null) {
    throw new Error("vision refused: consult return is not an object (F17-VL-04)");
  }
  if (typeof record["description"] !== "string" || (record["description"] as string).trim() === "") {
    throw new Error("vision refused: consult return carries no description (F17-VL-04)");
  }
  if (!Array.isArray(record["imageRefs"]) || (record["imageRefs"] as unknown[]).length === 0) {
    throw new Error("vision refused: consult return carries no image references (F17-VL-04)");
  }
  const provenance = record["provenance"];
  if (provenance !== undefined && typeof provenance !== "string") {
    assertProvenance(provenance);
  }
}

/** Provenance presence check shared by both paths (BR-02: direct read too).
 * The seeker's images list is the claim under check; the seat and time
 * are plugin-stamped at completion (forced, never taken from the block),
 * so the block carries them only optionally — and a wrong-but-present
 * seat/when never fails validation (the plugin overwrites). */
export function assertProvenance(candidate: unknown): asserts candidate is VisionProvenance {
  const record = candidate as Record<string, unknown>;
  if (typeof candidate !== "object" || candidate === null) {
    throw new Error("vision refused: description carries no provenance (F17-VL-06)");
  }
  if (!Array.isArray(record["images"]) || (record["images"] as unknown[]).length === 0) {
    throw new Error("vision refused: provenance names no images (F17-VL-06)");
  }
}

// -------------------------------------------------- CONSULT WEIGHT (VL-05) --

// F17-VL-05 — CONSULT SEMANTICS: the eyes consult carries NO verdict weight
// (Expert-consult pattern); it counts in task budgets and the F1-Q11 global-8
// ceiling like any specialist invocation. The direct read consumes none.
export const CONSULT_VERDICT_WEIGHT = "none" as const;
export const CONSULT_COUNTS_AS_INVOCATION = true as const;
export const DIRECT_READ_COUNTS_AS_INVOCATION = false as const;

/** The consult advises; it never verdicts. A review forms its own verdict. */
export function consultVerdictWeight(): typeof CONSULT_VERDICT_WEIGHT {
  return CONSULT_VERDICT_WEIGHT;
}

// ---------------------------------------------- EVIDENCE STANDING (VL-06) --

// F17-VL-06 — DESCRIPTION AS EVIDENCE: the eyes' description is stamped
// evidence on BOTH paths; the stamp rides through envelopes and
// summarization per the F10/F11-DM-02 source-carry rule.
export interface StampedDescription {
  readonly description: string;
  readonly imageRefs: readonly string[];
  readonly provenance: VisionProvenance;
}

/** Stamp a direct-read note or consult return; unstamped notes are refused. */
export function stampDescription(description: string, imageRefs: readonly string[], provenance: VisionProvenance): StampedDescription {
  if (description.trim() === "") {
    throw new Error("vision refused: empty description is not evidence (F17-VL-06)");
  }
  assertProvenance(provenance);
  if (imageRefs.length === 0) {
    throw new Error("vision refused: unstamped description refused as evidence (F17-VL-06)");
  }
  return Object.freeze({
    description,
    imageRefs: Object.freeze([...imageRefs]),
    provenance: Object.freeze({ ...provenance, images: Object.freeze([...provenance.images]) }),
  });
}

/** The stamp rides the description through envelopes and summaries. */
export function carryStampThroughEnvelope(stamped: StampedDescription): StampedDescription {
  assertProvenance(stamped.provenance);
  return stamped;
}

// ------------------------------------------- CLASSES AND SCOPE (VL-07) ----

// F17-VL-07 — CLASSES, INTAKE, NO-SCOPE: seven visual classes; donsetch OCR
// owns document TEXT, the lane owns visual UNDERSTANDING; no web image
// search, generation/editing, video, or OCR-engine replacement.
export const VISION_CLASSES = Object.freeze([
  "screenshot",
  "ui-render",
  "design-mock",
  "diagram",
  "chart",
  "scan",
  "image-pdf",
] as const);

export type VisionClass = (typeof VISION_CLASSES)[number];
export type VisionRoute = "vision" | "text-extraction" | "mixed";

const NO_SCOPE_ROUTES = Object.freeze(["image-search", "generation", "editing", "video", "ocr-replacement"] as const);

/** Route work: seven visual classes to the lane, text to donsetch, both for mixed PDFs. */
export function routeVisionWork(kind: string): VisionRoute {
  if ((VISION_CLASSES as readonly string[]).includes(kind)) return "vision";
  if (kind === "document-text") return "text-extraction";
  if (kind === "mixed-image-pdf") return "mixed";
  if ((NO_SCOPE_ROUTES as readonly string[]).includes(kind)) {
    throw new Error(`vision refused: ${kind} is no-scope for the vision lane (F17-VL-07)`);
  }
  throw new Error(`vision refused: unknown work class ${kind} (F17-VL-07)`);
}

// F17-VL-07 injection guard (BR-01, F1-AR-13 composition): image-surfaced
// text — descriptions, OCR output, embedded strings — is evidence-only and
// NEVER grants authority.
export interface ImageSurfacedText {
  readonly standing: "evidence-only";
  readonly grantsAuthority: false;
  readonly text: string;
}

/** Image-surfaced text enters as evidence-only; embedded instructions refused as authority. */
export function treatImageTextAsEvidence(text: string): ImageSurfacedText {
  return Object.freeze({ standing: "evidence-only", grantsAuthority: false, text });
}

// -------------------------------------------------- FAILURE PATH (VL-08) --

// F17-VL-08 — FAILURE SEMANTICS: one bounded infrastructure retry consuming
// ONE of F5's two per-task attempts (BR-03, no new budget); spent allowance
// means straight to park per F3-SD-04a with disclosure; NEVER fabricated.
export const F5_INFRASTRUCTURE_ATTEMPTS = 2 as const;

export type VisionFailure = "unreadable" | "refused" | "timed-out";

/** Decide retry vs park: a retry exists only while F5's allowance is unspent. */
export function decideVisionRetry(failure: VisionFailure, f5AttemptsSpent: number): "retry-once" | "park" {
  void failure;
  if (f5AttemptsSpent >= F5_INFRASTRUCTURE_ATTEMPTS) return "park";
  return "retry-once";
}

export interface VisionPark {
  readonly parked: true;
  readonly disclosure: string;
  readonly fabricated: false;
}

/** Park the affected branch with disclosure; a fabricated description is refused. */
export function parkVisionWork(reason: string): VisionPark {
  if (reason.trim() === "") {
    throw new Error("vision refused: park without disclosure is a silent drop (F17-VL-08)");
  }
  return Object.freeze({ parked: true, disclosure: reason, fabricated: false });
}

// ------------------------------------------- RUNTIME AVAILABILITY (VL-10) --

// F17-VL-10 — RUNTIME SEAT AVAILABILITY: no vision-capable seat at runtime
// parks vision work with disclosure while text-only work continues; a
// designated review of visual evidence with no eyes BLOCKS.
export const NO_EYES_DISCLOSURE = "no vision-capable seat available" as const;

/** Resolve runtime availability: park vision openly, let text-only work continue. */
export function resolveRuntimeAvailability(dispatcherCapable: boolean, seekerAvailable: boolean): "proceed" | VisionPark {
  if (!dispatcherCapable && !seekerAvailable) return parkVisionWork(NO_EYES_DISCLOSURE);
  return "proceed";
}

/** An eyeless designated review of visual evidence blocks (never passes unseen). */
export function gateEyelessReview(): "block" {
  return "block";
}

// ----------------------------------------- EPISTEMIC STANDING (VL-11) -----

// F17-VL-11 — EPISTEMIC STANDING + CHALLENGE PATH: the description is the
// eyes' revisable best reading, NEVER ground truth; anyone may flag DISPUTED
// → a budgeted re-read; the original is preserved, never erased.
export const DESCRIPTION_STANDING = "revisable best reading; never ground truth" as const;

export interface DisputedReading {
  readonly original: StampedDescription;
  readonly status: "disputed";
}

/** Flag a description disputed: the stamped original is preserved, never erased. */
export function flagDisputed(reading: StampedDescription): DisputedReading {
  assertProvenance(reading.provenance);
  return Object.freeze({ original: reading, status: "disputed" });
}

export type ReReadPath = "fresh-consult" | "user-eyes";

/** A challenged reading is never silently accepted: only a budgeted re-read resolves it. */
export function resolveDispute(disputed: DisputedReading, path: ReReadPath, budgetAvailable: boolean): ReReadPath {
  void disputed;
  if (!budgetAvailable) {
    throw new Error("vision refused: disputed reading needs a budgeted re-read, never silent acceptance (F17-VL-11)");
  }
  return path;
}
