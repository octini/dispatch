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

// --- Per-signal base tiers (F3-PREC-04) --------------------------------------
// Composition table: the base tier EACH signal alone requires, each grounded
// in the F3 spec's own tier text (F3-SD-05). The effective tier is the MAX of
// the bases — no signal can LOWER a tier below another signal's requirement.
// Grounds: tiny = "bounded named touch set (single file or named equivalent),
// explicit transformation, reversibility, deterministic verification"; anything
// missing the tiny bar without blast radius takes "the fuller structure under
// the same gates" (standard); blast radius beyond a reversible change needs
// "the deeper planning + the council review + the stricter gates" (heavy).
/** One tier signal weighed alone. */
export type TierSignal =
  | "wide-touch-set"
  | "protected-paths"
  | "external-services"
  | "irreversible-effects"
  | "ambiguity"
  | "transformation-unstated"
  | "no-deterministic-verification"
  | "not-revert-clean";

export const SIGNAL_BASE_TIERS: Record<TierSignal, WorkTier> = {
  // Not "single file or named equivalent" — misses the tiny bar, no blast
  // radius, so the fuller structure under the same gates: standard.
  "wide-touch-set": "standard",
  // Blast radius beyond a reversible change — the deeper planning plus the
  // council plus the stricter gates: heavy. All three blast signals agree.
  "protected-paths": "heavy",
  "external-services": "heavy",
  "irreversible-effects": "heavy",
  // Multi-interpretation is never tiny, but alone (no blast radius) it needs
  // scoped review, not the council: standard.
  "ambiguity": "standard",
  // Missing a tiny criterion without blast radius: standard (same ground as
  // the wide touch set — the fuller structure under the same gates).
  "transformation-unstated": "standard",
  "no-deterministic-verification": "standard",
  "not-revert-clean": "standard",
};

/** MAX-composition over per-signal bases (F3-PREC-04): the highest base wins;
 * no signal lowers another signal's requirement. */
export function composeBaseTier(signals: TierSignal[]): WorkTier {
  const order: Record<WorkTier, number> = { tiny: 0, standard: 1, heavy: 2 };
  let tier: WorkTier = "tiny";
  for (const s of signals) {
    if (order[SIGNAL_BASE_TIERS[s]] > order[tier]) tier = SIGNAL_BASE_TIERS[s];
  }
  return tier;
}

// --- Independent tier recomputation at the execute path (F3-TIER-01) -----------
// The execute path does NOT trust the caller-supplied tier alone. It recomputes
// the observable signals and composes the effective tier as the MAX of the
// claimed tier and the recomputed floor: a claimed tier can only be RAISED,
// never lowered. Provenance per signal:
// - touch-set size: recomputed from the envelope touch set (observable).
// - protected-path overlap: recomputed by scanning the envelope text against
//   the protected needles (mirrors permission-gate.ts DEFAULT_PROTECTED).
// - reversibility: the git state (a clean tracked revert = reversible) via an
//   injected probe; unknown abstains (never lowers, never blocks on its own).
// - external-services / irreversible-effects / ambiguity: Dispatcher-attested
//   model judgment, recorded as such — still enforced by MAX (a "true" flag
//   raises, never lowers), but not independently re-derivable at execute time.
/** Protected needles mirrored from permission-gate.ts DEFAULT_PROTECTED. */
export const PROTECTED_NEEDLES = ["/.git", "/.env", "/credentials", "/node_modules"];

/** Placeholder touch set the tool path stamps when the caller states none. */
export const UNSTATED_TOUCH_SET = "(touch set unstated";

export interface RecomputedSignals {
  /** Raw envelope touch-set text (comma-separated named entries). */
  touchSetText: string;
  /** Full envelope text scanned for protected-path overlap. */
  envelopeText: string;
  /** Dispatcher-attested flags (model judgment, recorded as such). */
  externalServices: boolean;
  irreversibleEffects: boolean;
  ambiguous: boolean;
  /** Live git probe: true = clean tracked revert; false = not revert-clean;
   * null = unknown, abstains. */
  gitReversible: boolean | null;
}

export function parseTouchEntries(touchSetText: string): { stated: boolean; entries: string[] } {
  if (touchSetText.trim() === "" || touchSetText.includes(UNSTATED_TOUCH_SET)) {
    return { stated: false, entries: [] };
  }
  const entries = touchSetText.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
  return { stated: entries.length > 0, entries };
}

export function scanProtectedOverlap(envelopeText: string): boolean {
  return PROTECTED_NEEDLES.some((n) => envelopeText.includes(n));
}

/** Recompute the effective tier: MAX(claimed, floor). Returns the reasons the
 * floor rose above tiny so the execute path can disclose the raise. */
export function recomputeEffectiveTier(claimed: WorkTier, sig: RecomputedSignals): { tier: WorkTier; raised: boolean; reasons: string[] } {
  const order: Record<WorkTier, number> = { tiny: 0, standard: 1, heavy: 2 };
  const signals: TierSignal[] = [];
  const { stated, entries } = parseTouchEntries(sig.touchSetText);
  if (!stated) signals.push("wide-touch-set");
  else if (entries.length !== 1) signals.push("wide-touch-set");
  if (scanProtectedOverlap(sig.envelopeText)) signals.push("protected-paths");
  if (sig.externalServices) signals.push("external-services");
  if (sig.irreversibleEffects) signals.push("irreversible-effects");
  if (sig.ambiguous) signals.push("ambiguity");
  if (sig.gitReversible === false) signals.push("not-revert-clean");
  const floor = composeBaseTier(signals);
  const reasons = signals.map((s) => `${s} (base ${SIGNAL_BASE_TIERS[s]})`);
  if (order[floor] <= order[claimed]) return { tier: claimed, raised: false, reasons };
  return { tier: floor, raised: true, reasons };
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
