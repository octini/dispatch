// F3 SDD-workflow runtime: tier routing into the review machinery
// (F3-SD-05; F3-SD-01; F16-RC-04). Tiny takes the Dispatcher's own
// verification, never the council. Standard takes the review gate.
// Heavy convenes the council MANDATORY — the sink arrives injected from
// src/council/, never built here.
import { runReviewGate, type ReviewGateResult } from "../claims/review-gate.js";
import { buildCouncilSink, type CouncilSinkWithDisclosure } from "../council/sink.js";
import type { WorkTier } from "./classification.js";

export type TierPipeline = "compact" | "envelope-review" | "deep-council";

export interface TierRoute {
  tier: WorkTier;
  pipeline: TierPipeline;
  review: "dispatcher-self" | "review-gate" | "council-mandatory";
}

/** Pipeline depth per tier: tiny skips the full pipeline; standard rides
 * the F1 envelope plus the review gate; heavy adds consults plus the
 * council plus the stricter gates. */
export function routeTier(tier: WorkTier): TierRoute {
  if (tier === "tiny") return { tier, pipeline: "compact", review: "dispatcher-self" };
  if (tier === "standard") return { tier, pipeline: "envelope-review", review: "review-gate" };
  return { tier, pipeline: "deep-council", review: "council-mandatory" };
}

export type TierReviewResult =
  | { verification: "dispatcher-self"; tier: WorkTier }
  | { verification: "review-gate" | "council"; gate: ReviewGateResult; disclosure: string };

/** Route one task's output into its tier's review. The heavy path injects
 * the council sink from src/council/ — a missing sink refuses, never
 * degrades to solo review. */
export function routeTierReview(
  tier: WorkTier,
  input: { output: string; caseId: string; promotion: "proposed" | "piloted" | "user-signed" | "blocking" },
  sink?: CouncilSinkWithDisclosure,
): TierReviewResult {
  const route = routeTier(tier);
  if (route.review === "dispatcher-self") return { verification: "dispatcher-self", tier };
  if (route.review === "review-gate") {
    const gate = runReviewGate({ kind: "routine", output: input.output, caseId: input.caseId, promotion: input.promotion });
    return { verification: "review-gate", gate, disclosure: gate.disclosure };
  }
  const council = sink ?? buildCouncilSink();
  const gate = runReviewGate({ kind: "designated", output: input.output, caseId: input.caseId, promotion: input.promotion, council });
  const disclosure = council.lastDisclosure();
  return { verification: "council", gate, disclosure: disclosure ?? gate.disclosure };
}
