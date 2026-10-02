// F15 review-gate hooks (F15-RD-05/06): the attribution cold read at every
// review, the promotion-ladder state, and designated-review routing to the F16
// council. Extends the Slice 3 claims module (detector.ts) at its seams:
// detector-first (the mechanical check runs before any block), and blocking
// promotion requires pilot evidence plus the user's sign-off (RD-Q3).
import {
  carrySourcesStrict,
  createReviewGateHook,
  detectClaims,
  extractSourceLinks,
  type ColdReadFinding,
} from "./detector.js";
import {
  LINT_LANGUAGE_SCOPE,
  editorialGuidance,
  extractQuotedSpans,
  lintProse,
  resolveInstructionConflict,
  type EditorialNote,
  type LintFinding,
  type LintRuleState,
} from "../style/lint.js";

export type { ColdReadFinding };

/** Promotion ladder per rule: proposed to piloted to user-signed to blocking. */
export type PromotionState = "proposed" | "piloted" | "user-signed" | "blocking";

export interface PromotionEvidence {
  pilotEvidence: boolean;
  userSignoff: boolean;
}

/** A claim rule becomes blocking ONLY after pilot evidence plus explicit user
 * sign-off — never sooner. Semantic claim judgment is NEVER check-only; it
 * judges through the review-gate cold read. */
export function advancePromotion(state: PromotionState, evidence: PromotionEvidence): PromotionState {
  if (state === "proposed" && evidence.pilotEvidence) return "piloted";
  if (state === "piloted" && evidence.userSignoff) return "user-signed";
  if (state === "user-signed" && evidence.pilotEvidence && evidence.userSignoff) return "blocking";
  return state;
}

export type ReviewKind = "routine" | "designated";

export type ReviewRoute = "expert-solo" | "council";

/** Designated reviews route the cold-read hook to the F16 council. The council
 * sink is injected — this module owns the route, never the council mechanics. */
export interface CouncilSink {
  conveneDesignated(report: { caseId: string; findings: ColdReadFinding[] }): { convened: boolean; caseId: string };
}

/** CANDIDATE style disclosure (F13-VH-11): advisory-first wording earns
 * sign-off at spec review + pre-pilot, never asserted final. */
export const STYLE_ADVISORY_DISCLOSURE =
  "style lint advisory-first (F14-WS-03): detective findings report only pre-promotion; mechanical lint English-only; carved-out spans exempt" as const;

export interface StyleGateResult {
  findings: LintFinding[];
  notes: EditorialNote[];
  /** Advisory-first: the style pass never blocks pre-promotion (F14-WS-03). */
  advisory: true;
  /** STYLE-Q9: a disclosed explicit instruction suppresses for that output; the finding still records. */
  suppressed: boolean;
  recorded: boolean;
  disclosure: string;
}

export interface ReviewGateResult {
  findings: ColdReadFinding[];
  routedTo: ReviewRoute;
  /** Detector-first: blocking only when the promoted rule fires on a finding. */
  blocking: boolean;
  council?: { convened: boolean; caseId: string };
  /** The hook's English-first limitation disclosure rides the result (F4). */
  disclosure: string;
  /** F14-WS-08 review-gate style check: the cold read judges style alongside correctness. */
  style: StyleGateResult;
}

export interface RunReviewGateInput {
  kind: ReviewKind;
  output: string;
  caseId: string;
  promotion: PromotionState;
  council?: CouncilSink;
  /** F14-WS-03 lint state for the style pass (default proposed → report-only). */
  styleRuleState?: LintRuleState;
  /** STYLE-Q9 live-instruction-wins: an explicit user instruction outranks a
   * signed blocking style rule FOR THAT OUTPUT (disclosed); the finding still records. */
  instructionOverride?: { explicitUserInstruction: boolean; disclosed: boolean } | null;
}

/** Review-gate hook: cold-read attribution at every review (F15-RD-05).
 * Expert solo takes routine reviews; the F16 council takes designated ones. */
export function runReviewGate(input: RunReviewGateInput): ReviewGateResult {
  const hook = createReviewGateHook({
    pilotEvidence: input.promotion === "blocking",
    userSignoff: input.promotion === "blocking",
  });
  const raw = detectClaims(input.output);
  const findings: ColdReadFinding[] = raw.map((f) => {
    const carried = carrySourcesStrict(f.claim, extractSourceLinks(f.claim), "disclose");
    return carried.disclosure !== undefined
      ? { claim: carried.content, attribution: f.attribution, sources: carried.sources, disclosure: carried.disclosure }
      : { claim: carried.content, attribution: f.attribution, sources: carried.sources };
  });
  // F14-WS-08 style pass: lint Dispatch's own prose output with verbatim
  // carve-outs applied; advisory-first (never blocking pre-promotion per
  // WS-03); a signed-off rule firing blocks per WS-04; the disclosed
  // explicit-instruction override suppresses for that output per STYLE-Q9
  // while the finding still records; an undisclosed break fails the gate.
  const styleState = input.styleRuleState ?? "proposed";
  const styleFindings = lintProse(input.output, extractQuotedSpans(input.output), styleState);
  const styleNotes = editorialGuidance(input.output);
  const conflict = resolveInstructionConflict(
    input.instructionOverride ?? { explicitUserInstruction: false, disclosed: false },
  );
  const styleBlocks =
    styleState === "blocking" && styleFindings.some((f) => !f.reportOnly) && !conflict.suppressed;
  const blocking =
    (input.promotion === "blocking" && findings.length > 0) || styleBlocks || conflict.reviewGateFailure;
  const style: StyleGateResult = {
    findings: styleFindings,
    notes: styleNotes,
    advisory: true,
    suppressed: conflict.suppressed,
    recorded: conflict.recorded,
    disclosure:
      `${STYLE_ADVISORY_DISCLOSURE} (${LINT_LANGUAGE_SCOPE}); ` +
      `${styleFindings.length} finding(s), ${styleNotes.length} guidance note(s)` +
      (conflict.suppressed ? "; explicit-instruction override disclosed for this output only (finding still recorded)" : ""),
  };
  // BAND-F14-Q9 reviewer-visibility: a disclosed-override finding (or an
  // undisclosed break) rides the TOP-LEVEL gate disclosure — the review-report
  // surface — never the nested style object alone.
  const q9Report =
    (conflict.suppressed
      ? `; STYLE-Q9 disclosed-override reviewer-visible: ${styleFindings.length} style finding(s) recorded but suppressed for this output only`
      : "") +
    (conflict.reviewGateFailure ? "; undisclosed instruction break fails the review-gate check (F14-WS-06)" : "");
  const disclosure = `${hook.languageScope}${q9Report}`;
  if (input.kind === "designated") {
    if (input.council === undefined) {
      throw new Error("designated review requires the F16 council route — no council sink");
    }
    const council = input.council.conveneDesignated({ caseId: input.caseId, findings });
    return { findings, routedTo: "council", blocking, council, disclosure, style };
  }
  return { findings, routedTo: "expert-solo", blocking, disclosure, style };
}
