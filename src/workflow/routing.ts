// F3 SDD-workflow runtime: tier routing into the review machinery
// (F3-SD-05; F3-SD-01; F16-RC-04). Tiny takes the Dispatcher's own
// verification, never the council. Review authority stays F16-keyed: the
// caller supplies the F16 trigger kind (routine vs designated per F16-RC-04),
// never derived here from the tier. The heavy-tier designated composition is
// a RECORDED user-directive decision (docs/PIN-RECORD.md + docs/DECISIONS.md
// 2026-09-30), not a mapping invented here — see composeReviewKindForTier.
import { runReviewGate, type ReviewGateResult, type ReviewKind } from "../claims/review-gate.js";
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

/** Recorded composition (user directive 2026-09-30; docs/PIN-RECORD.md +
 * docs/DECISIONS.md): heavy-tier task reviews are designated-class, so the
 * council convenes per F16-RC-04. Standard/tiny reviews keep their existing
 * shapes (routine — the review gate without the council). The kind remains
 * F16-keyed; this function only records the approved tier composition. */
export function composeReviewKindForTier(tier: WorkTier): ReviewKind {
  return tier === "heavy" ? "designated" : "routine";
}

/** Route one task's output into its tier's review. The review KIND is
 * F16-keyed (routine vs designated per F16-RC-04) and arrives from the
 * caller — heavy callers compose designated via composeReviewKindForTier.
 * A designated review convenes the council MANDATORY: the sink arrives
 * injected from src/council/, never built here; a missing sink refuses,
 * never degrades to solo review. */
export function routeTierReview(
  tier: WorkTier,
  input: { output: string; caseId: string; promotion: "proposed" | "piloted" | "user-signed" | "blocking"; kind: ReviewKind },
  sink?: CouncilSinkWithDisclosure,
): TierReviewResult {
  const route = routeTier(tier);
  if (route.review === "dispatcher-self") return { verification: "dispatcher-self", tier };
  if (input.kind === "routine") {
    const gate = runReviewGate({ kind: "routine", output: input.output, caseId: input.caseId, promotion: input.promotion });
    return { verification: "review-gate", gate, disclosure: gate.disclosure };
  }
  const council = sink ?? buildCouncilSink();
  const gate = runReviewGate({ kind: "designated", output: input.output, caseId: input.caseId, promotion: input.promotion, council });
  const disclosure = council.lastDisclosure();
  return { verification: "council", gate, disclosure: disclosure ?? gate.disclosure };
}
