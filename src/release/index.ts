// Dispatch Slice 5 — V1 release gate.
// Spec authority: PRIMARY-SPEC section 8 (F13-Q4's bar) + F13-VH-05/01 +
// PS-SEAM-07/13 + PS-GATE-08. The gate CHECKS the pin record, never fills it:
// open pins stay open here; an incomplete pin record blocks
// shipment. Enforcement is unverified until probes decide.
// Stage C (dispatch-47k): the gate composes all five legs — the macOS lane
// green (via harness macLaneGreen) + the AGPL signature + the coverage
// completeness (via harness checkCoverage over the Stage-A map) + the strings
// match (the full-300 checkStringsMatch run by the procedure) + the S-suite
// green (run by the procedure). RELEASE_PROCEDURE documents the release steps
// (checks → build → push): the AGPL signature gates the PUSH per the F10
// work, the coverage/strings/S-suite gate the release VERDICT.

import { LOCK_TTL_PIN, PARK_DEADLINE_PIN } from "../beads/index.js";
import { STALENESS_MAX_AGE_PIN } from "../tracker/index.js";
import { SNIPPET_BOUND_STATUS, BACKOFF_STATUS } from "../adapter/donsetch-adapter.js";
import { TRAIL_FRESHNESS_WINDOW_PIN } from "../retrieval/stack.js";
import { PER_SKU_VISION_FLAGS } from "../eyes/classes.js";
import { checkCoverage, macLaneGreen, pilotExitBar, WATCHED_METRICS, type CoverageEntry, type WatchedMetric } from "../harness/index.js";
import type { CiLane, LaneResult } from "../harness/index.js";
import { universeGapFor } from "../harness/coverage-map.js";

/**
 * Release-gating pins (PRIMARY-SPEC section 8 + PS-GATE-08 confirm): the lock
 * TTL/deadline, the staleness max-age, the snippet bound, the freshness
 * window, the lens SKUs. Single-sourced from their owning modules — the
 * gate reads them, never values them.
 */
export const RELEASE_GATING_PINS = {
  lockTtl: LOCK_TTL_PIN,
  parkDeadline: PARK_DEADLINE_PIN,
  stalenessMaxAge: STALENESS_MAX_AGE_PIN,
  snippetBound: SNIPPET_BOUND_STATUS,
  backoff: BACKOFF_STATUS,
  freshnessWindow: TRAIL_FRESHNESS_WINDOW_PIN,
  lensSkus: PER_SKU_VISION_FLAGS,
} as const;

export type PinValue = string;

export interface PinRecordInput {
  lockTtl: PinValue;
  parkDeadline: PinValue;
  stalenessMaxAge: PinValue;
  snippetBound: PinValue;
  freshnessWindow: PinValue;
  lensSkus: PinValue;
  tokenizer: PinValue;
}

/** Current pin-record state, read live from the owning modules (build-pin five pinned user-worded 2026-09-28; lens + tokenizer stay open). */
export function currentPinRecord(): PinRecordInput {
  return {
    lockTtl: LOCK_TTL_PIN,
    parkDeadline: PARK_DEADLINE_PIN,
    stalenessMaxAge: STALENESS_MAX_AGE_PIN,
    snippetBound: SNIPPET_BOUND_STATUS,
    freshnessWindow: TRAIL_FRESHNESS_WINDOW_PIN,
    lensSkus: PER_SKU_VISION_FLAGS,
    tokenizer: "UNVERIFIED",
  };
}

/** A pin counts as open while its value is UNVERIFIED in any suffixed shape. */
export function isPinOpen(value: PinValue): boolean {
  return value === "UNVERIFIED" || value.startsWith("UNVERIFIED") || value.trim() === "";
}

/** The gate never fills pins: an UNVERIFIED value in reads as UNVERIFIED out. */
export function checkPinRecord(pins: PinRecordInput): { complete: boolean; missing: string[] } {
  const missing = (Object.entries(pins) as Array<[string, string]>)
    .filter(([, v]) => isPinOpen(v))
    .map(([k]) => k);
  return { complete: missing.length === 0, missing };
}

export interface ReleaseGateInput {
  pins: PinRecordInput;
  /** F13-VH-05 objective floor: zero unexplained rollbacks. */
  unexplainedRollbacks: number;
  /** Refusal-string samples behaving as signed-off. */
  refusalStringsAsSignedOff: boolean;
  /** macOS-matrix green (F13-VH-01 macOS-only; V2 pivot 2026-12-07). */
  lanes: Record<CiLane, LaneResult>;
  /** PS-SEAM-07 ship blocker: the user-signed AGPL boundary review. */
  agplReviewSigned: boolean;
  /** F13-VH-08 mechanics present: flip + revocation + preservation + reproduced-green re-entry. */
  rollbackMechanicsDone: boolean;
  /** F13-VH-02 (Stage C): the Stage-A map entries the gate checks via checkCoverage — a missing mapping BLOCKS. */
  coverage: CoverageEntry[];
  /** F13-VH-11 (Stage C): the full-300 checkStringsMatch pass flag from the release procedure's strings run. */
  stringsMatchPass: boolean;
  /** F13-VH-03 (Stage C; renames the Stage-B sSuiteRegreen per the spec wording): the S-suite green flag from the release procedure's S-suite run. */
  sSuiteGreen: boolean;
  /** User sign-off on the watched metrics. */
  userSignedOff: boolean;
}

/**
 * Objective-floor bar, IMPORTED explicitly from the harness (F13-VH-05/01):
 * zero unexplained rollbacks + refusal-string samples (via pilotExitBar) +
 * macOS-matrix green (via macLaneGreen). Named here and checked by the gate.
 */
export interface ObjectiveFloorCheck {
  pass: boolean;
  reasons: string[];
}

export function checkObjectiveFloor(input: {
  unexplainedRollbacks: number;
  refusalStringsAsSignedOff: boolean;
  lanes: Record<CiLane, LaneResult>;
}): ObjectiveFloorCheck {
  const reasons: string[] = [];
  const lanesCheck = macLaneGreen(input.lanes);
  if (!lanesCheck.pass) {
    reasons.push(`objective floor unmet (F13-VH-01 macOS-only, via harness macLaneGreen): ${lanesCheck.reason}`);
  }
  const exitCheck = pilotExitBar({
    metricsRecorded: Object.fromEntries(WATCHED_METRICS.map((m) => [m, true])) as Record<WatchedMetric, boolean>,
    unexplainedRollbacks: input.unexplainedRollbacks,
    stringsAsSignedOff: input.refusalStringsAsSignedOff,
    userSignedOff: true,
  });
  if (!exitCheck.exit) {
    reasons.push(`objective floor unmet (F13-VH-05, via harness pilotExitBar): ${exitCheck.reason}`);
  }
  return { pass: reasons.length === 0, reasons };
}

export type ReleaseVerdict = "ship" | "blocked";

export interface ReleaseOutcome {
  verdict: ReleaseVerdict;
  reasons: string[];
}

/**
 * The pilot exits — and v1 ships — ONLY on the full bar (PRIMARY-SPEC
 * section 8). Any missing leg blocks; reasons name every missing leg.
 */
export function releaseGate(input: ReleaseGateInput): ReleaseOutcome {
  const reasons: string[] = [];
  const pinCheck = checkPinRecord(input.pins);
  if (!pinCheck.complete) {
    reasons.push(`pin record incomplete (PS-GATE-08 confirm): ${pinCheck.missing.join(", ")} UNVERIFIED — the gate checks pins, never fills them`);
  }
  const floor = checkObjectiveFloor({
    unexplainedRollbacks: input.unexplainedRollbacks,
    refusalStringsAsSignedOff: input.refusalStringsAsSignedOff,
    lanes: input.lanes,
  });
  reasons.push(...floor.reasons);
  if (!input.agplReviewSigned) {
    reasons.push("ship blocker: the SIGNED AGPL boundary review is missing — v1 cannot ship without the user-signed review (PS-SEAM-07)");
  }
  if (!input.rollbackMechanicsDone) {
    reasons.push("F13-VH-08 mechanics incomplete: rollback flip + grant revocation + ledger preservation + reproduced-green re-entry all required");
  }
  // VH-02 fail-closed (Stage C fix): checkCoverage enforces per-entry shape
  // only — [] passes it silently. The leg composes the universe gap so an
  // absent or universe-incomplete map BLOCKS with the absence named.
  if (!Array.isArray(input.coverage) || input.coverage.length === 0) {
    reasons.push("coverage map absent (F13-VH-02): the release procedure's coverage run produced no entries — a missing mapping BLOCKS");
  } else {
    const gap = universeGapFor(input.coverage);
    if (gap.length > 0) {
      reasons.push(`coverage incomplete (F13-VH-02, universe): missing ID(s): ${gap.join(", ")}`);
    }
    // Inside the array-positive branch only (round-2 fix): the non-array map
    // BLOCKS above — checkCoverage never runs on it, so the gate returns the
    // structured verdict with every other leg's reasons, never a throw.
    const coverageCheck = checkCoverage(input.coverage);
    if (!coverageCheck.pass) {
      reasons.push(`coverage incomplete (F13-VH-02, via harness checkCoverage): ${coverageCheck.violations.join("; ")}`);
    }
  }
  if (!input.stringsMatchPass) {
    reasons.push("strings mismatch (F13-VH-11 full-300 checkStringsMatch): runtime text deviates from the signed-off register — the release procedure's strings run must pass");
  }
  if (!input.sSuiteGreen) {
    reasons.push("S-suite not green (F13-VH-03): the release procedure runs the S-suite before the release — red BLOCKS the verdict");
  }
  if (!input.userSignedOff) {
    reasons.push("pilot exit BLOCKED without user sign-off on evidence, even when the floor holds (F13-VH-05)");
  }
  if (reasons.length > 0) return { verdict: "blocked", reasons };
  return { verdict: "ship", reasons: ["v1 release bar met: pins complete, floor holds, AGPL review signed, macOS lane green, mechanics done, coverage complete, strings match, S-suite green, user signed off"] };
}

/**
 * The documented release steps, in order (Stage C). The procedure runs every
 * check the gate composes; the AGPL signature gates the PUSH per the F10
 * work (PS-SEAM-07: unsigned = does not ship), while the
 * coverage/strings/S-suite legs gate the release VERDICT.
 */
export const RELEASE_PROCEDURE: readonly string[] = [
  "checks — S-suite: run `node --test dist/tests/s-suite.test.js`; sSuiteGreen gates the verdict (F13-VH-03; the PENDING-LIVE halves ride as skips and gate the LIVE pilot entry, not this run)",
  "checks — coverage: run harness checkCoverage over the Stage-A map (coverageEntriesForCheck) plus the universe gap (universeGapFor); an absent map, a universe-incomplete map, or a missing mapping BLOCKS (F13-VH-02)",
  "checks — strings: run the full-300 checkStringsMatch; a mismatch BLOCKS (F13-VH-11)",
  "checks — lane + pins + mechanics + sign-off: macOS-matrix green (F13-VH-01), pin record complete (PS-GATE-08), AGPL review signed (PS-SEAM-07), rollback mechanics done (F13-VH-08), user signed off (F13-VH-05)",
  "verdict — evaluate releaseGate: ship only when every leg passes; BLOCK names every missing check (the never-silent rule)",
  "build — `npm run build` (+ postbuild closure check)",
  "push — gated by the SIGNED AGPL boundary review per the F10 work (PS-SEAM-07): unsigned = does not ship; internal pinned-artifact testing proceeds while unsigned",
];
