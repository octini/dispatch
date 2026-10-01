// F3 SDD-workflow runtime: work-type classification (F3-SD-05; F3Q3).
// The Dispatcher classifies EVERY task tiny/standard/heavy BEFORE
// dispatching. The tier signals are blast radius, touch-set size,
// reversibility, and ambiguity. The tiny bar is a bounded named touch set
// plus reversibility plus deterministic verification. Reclassification is
// the Dispatcher's job with a recorded justification; a tier may RISE on
// new evidence; compactness NEVER waives a required gate.
import { TINY_CRITERIA } from "../sessions/tiny.js";

export type WorkTier = "tiny" | "standard" | "heavy";

export const WORK_TIERS: readonly WorkTier[] = ["tiny", "standard", "heavy"] as const;

/** Evidence the Dispatcher weighs before dispatching (F3-SD-05 tier signals). */
export interface ClassificationEvidence {
  /** Named touch set (files/areas); a bounded named set is tiny-eligible. */
  touchSet: string[];
  /** Single file or named equivalent, explicitly bounded. */
  boundedTouchSet: boolean;
  /** The change states an explicit transformation. */
  explicitTransformation: boolean;
  /** A clean git revert restores the change. */
  reversible: boolean;
  /** A deterministic check judges the change. */
  deterministicVerification: boolean;
  /** Blast radius: protected paths touched. */
  touchesProtectedPaths: boolean;
  /** Blast radius: external services touched. */
  externalServices: boolean;
  /** Blast radius: effects no revert can undo. */
  irreversibleEffects: boolean;
  /** Multi-interpretation task — never tiny. */
  ambiguous: boolean;
}

export interface Classification {
  tier: WorkTier;
  /** Recorded justification; tiny names all four eligibility criteria. */
  justification: string;
  signals: string[];
}

/** Classify one task. Pure: the Dispatcher records the returned justification.
 * Precedence (F3-SD-05): blast radius is weighed FIRST — ambiguity escalates,
 * never downgrades. Ambiguous plus a blast-radius signal is heavy; ambiguous
 * alone is at least standard, never tiny. */
export function classifyWork(evidence: ClassificationEvidence): Classification {
  const signals: string[] = [];
  if (evidence.touchesProtectedPaths) signals.push("blast-radius:protected-paths");
  if (evidence.externalServices) signals.push("blast-radius:external-services");
  if (evidence.irreversibleEffects) signals.push("blast-radius:irreversible-effects");
  if (signals.length > 0) {
    if (evidence.ambiguous) signals.push("ambiguity-escalates");
    return {
      tier: "heavy",
      justification: `heavy: ${signals.join(", ")} — blast radius beyond a reversible change (F3-SD-05)${evidence.ambiguous ? "; ambiguous, so the ambiguity escalates, never downgrades" : ""}`,
      signals,
    };
  }
  if (evidence.ambiguous) {
    return {
      tier: "standard",
      justification:
        "standard: ambiguous task admits multiple interpretations, never tiny (F3-SD-05); scoped review before continuing",
      signals: ["ambiguity"],
    };
  }
  const tinyEligible =
    evidence.boundedTouchSet &&
    evidence.explicitTransformation &&
    evidence.reversible &&
    evidence.deterministicVerification;
  if (tinyEligible) {
    return {
      tier: "tiny",
      justification: `tiny: ${TINY_CRITERIA.join(", ")} — bounded named touch set (${evidence.touchSet.join(", ") || "named"}), reversible, deterministic verification (F3-SD-05)`,
      signals: ["bounded-touch-set", "reversible", "deterministic-verification"],
    };
  }
  const lacking: string[] = [];
  if (!evidence.boundedTouchSet) lacking.push("unbounded touch set");
  if (!evidence.explicitTransformation) lacking.push("transformation unstated");
  if (!evidence.reversible) lacking.push("not revert-clean");
  if (!evidence.deterministicVerification) lacking.push("no deterministic check");
  return {
    tier: "standard",
    justification: `standard: ${lacking.join("; ")} — misses the tiny bar, no heavy blast radius (F3-SD-05)`,
    signals: lacking,
  };
}

/** Reclassification (F3-SD-05): the Dispatcher owns it, on any deviation
 * signal, with a recorded justification. A tier may RISE on new evidence;
 * lowering is refused — shedding gates needs a fresh classification, never
 * a quiet downgrade. Compactness never waives a required gate. */
export function reclassify(current: WorkTier, next: WorkTier, justification: string): { tier: WorkTier; justification: string } {
  if (justification === "") {
    throw new Error("reclassification refused: a recorded justification is required (F3-SD-05)");
  }
  const order: Record<WorkTier, number> = { tiny: 0, standard: 1, heavy: 2 };
  if (order[next] < order[current]) {
    throw new Error(`reclassification refused: ${current} to ${next} lowers the tier — fresh classification required, never a quiet downgrade (F3-SD-05)`);
  }
  if (order[next] > order[current]) {
    return { tier: next, justification: `${justification} (promoted ${current} to ${next} on new evidence; required review completes before continuing, F3-SD-05)` };
  }
  return { tier: current, justification };
}
