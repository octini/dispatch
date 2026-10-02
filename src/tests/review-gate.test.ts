// F15 review-gate hook tests (F15-RD-05/06): cold read at every review with
// designated reviews routed to the F16 council; detector-first promotion ladder.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  STYLE_ADVISORY_DISCLOSURE,
  advancePromotion,
  runReviewGate,
  type PromotionState,
} from "../claims/review-gate.js";

const UNSOURCED = "The plugin targets pi v0.87.1 with no source.";

describe("F15-RD-05 review-gate cold read at every review", () => {
  it("routine reviews cold-read via Expert solo, non-blocking pre-promotion", () => {
    const result = runReviewGate({ kind: "routine", output: UNSOURCED, caseId: "c1", promotion: "proposed" });
    assert.equal(result.routedTo, "expert-solo");
    assert.equal(result.findings.length, 1);
    assert.equal(result.blocking, false);
  });

  it("designated reviews route the hook to the F16 council", () => {
    const result = runReviewGate({
      kind: "designated",
      output: UNSOURCED,
      caseId: "c2",
      promotion: "proposed",
      council: { conveneDesignated: (r) => ({ convened: true, caseId: r.caseId }) },
    });
    assert.equal(result.routedTo, "council");
    assert.deepEqual(result.council, { convened: true, caseId: "c2" });
  });

  it("designated review without a council route refuses", () => {
    assert.throws(() => runReviewGate({ kind: "designated", output: UNSOURCED, caseId: "c3", promotion: "proposed" }));
  });
});

describe("F15-RD-06 promotion ladder: detector-first, pilot plus sign-off", () => {
  it("each rule climbs proposed to piloted to user-signed to blocking", () => {
    let state: PromotionState = "proposed";
    state = advancePromotion(state, { pilotEvidence: true, userSignoff: false });
    assert.equal(state, "piloted");
    state = advancePromotion(state, { pilotEvidence: false, userSignoff: true });
    assert.equal(state, "user-signed");
    state = advancePromotion(state, { pilotEvidence: true, userSignoff: true });
    assert.equal(state, "blocking");
  });

  it("blocking needs the promoted rule to fire; clean output never blocks", () => {
    const fired = runReviewGate({ kind: "routine", output: UNSOURCED, caseId: "c4", promotion: "blocking" });
    assert.equal(fired.blocking, true);
    const clean = runReviewGate({ kind: "routine", output: "I will check the file next.", caseId: "c5", promotion: "blocking" });
    assert.equal(clean.blocking, false);
  });

  it("without both legs a firing rule still reports only", () => {
    for (const promotion of ["proposed", "piloted", "user-signed"] as PromotionState[]) {
      const result = runReviewGate({ kind: "routine", output: UNSOURCED, caseId: promotion, promotion });
      assert.equal(result.findings.length, 1);
      assert.equal(result.blocking, false);
    }
  });
});

describe("F14-WS-03/08 review-gate style check: advisory-first, every review (tgo-1y7u)", () => {
  it("clean prose carries an empty advisory style pass with the English-only disclosure", () => {
    const result = runReviewGate({ kind: "routine", output: "I will check the file next.", caseId: "s1", promotion: "proposed" });
    assert.equal(result.style.findings.length, 0);
    assert.equal(result.style.advisory, true);
    assert.equal(result.blocking, false);
    assert.match(result.style.disclosure, /advisory-first/);
    assert.match(result.style.disclosure, /English-only/);
    assert.equal(STYLE_ADVISORY_DISCLOSURE.includes("F14-WS-03"), true);
  });

  it("mechanical violations report only pre-promotion, never block (WS-03)", () => {
    const result = runReviewGate({ kind: "routine", output: "This plan leverages seamless synergy.", caseId: "s2", promotion: "proposed" });
    assert.ok(result.style.findings.length > 0);
    assert.ok(result.style.findings.every((f) => f.reportOnly));
    assert.equal(result.blocking, false);
  });

  it("a signed-off rule firing blocks (WS-04), clean output never blocks", () => {
    const fired = runReviewGate({
      kind: "routine",
      output: "This plan leverages seamless synergy.",
      caseId: "s3",
      promotion: "proposed",
      styleRuleState: "blocking",
    });
    assert.equal(fired.blocking, true);
    const clean = runReviewGate({
      kind: "routine",
      output: "I will check the file next.",
      caseId: "s4",
      promotion: "proposed",
      styleRuleState: "blocking",
    });
    assert.equal(clean.blocking, false);
  });

  it("verbatim spans never trigger findings (F14-WS-04 carve-out)", () => {
    const carved = runReviewGate({ kind: "routine", output: 'The word "leverage" appears here.', caseId: "s5", promotion: "proposed" });
    assert.deepEqual(carved.style.findings, []);
    const bare = runReviewGate({ kind: "routine", output: "This plan will leverage synergy.", caseId: "s6", promotion: "proposed" });
    assert.ok(bare.style.findings.length > 0);
  });

  it("a disclosed explicit instruction suppresses for that output with the finding recorded (STYLE-Q9)", () => {
    const result = runReviewGate({
      kind: "routine",
      output: "This plan leverages seamless synergy.",
      caseId: "s7",
      promotion: "proposed",
      styleRuleState: "blocking",
      instructionOverride: { explicitUserInstruction: true, disclosed: true },
    });
    assert.equal(result.style.suppressed, true);
    assert.equal(result.style.recorded, true);
    assert.ok(result.style.findings.length > 0);
    assert.equal(result.blocking, false);
  });

  it("an undisclosed break fails the review-gate check (F14-WS-06)", () => {
    const result = runReviewGate({
      kind: "routine",
      output: "I will check the file next.",
      caseId: "s8",
      promotion: "proposed",
      instructionOverride: { explicitUserInstruction: true, disclosed: false },
    });
    assert.equal(result.style.suppressed, false);
    assert.equal(result.blocking, true);
  });

  it("a Q9 disclosed-override finding is reviewer-visible in the gate report (BAND-F14-Q9)", () => {
    const result = runReviewGate({
      kind: "routine",
      output: "This plan leverages seamless synergy.",
      caseId: "s9",
      promotion: "proposed",
      styleRuleState: "blocking",
      instructionOverride: { explicitUserInstruction: true, disclosed: true },
    });
    assert.ok(result.style.findings.length > 0, "finding present in the gate output");
    assert.match(result.disclosure, /STYLE-Q9 disclosed-override reviewer-visible/);
  });

  it("an undisclosed break is reviewer-visible in the gate report", () => {
    const result = runReviewGate({
      kind: "routine",
      output: "I will check the file next.",
      caseId: "s10",
      promotion: "proposed",
      instructionOverride: { explicitUserInstruction: true, disclosed: false },
    });
    assert.match(result.disclosure, /fails the review-gate check/);
  });

  it("a clean pass carries no Q9 note in the gate report", () => {
    const result = runReviewGate({ kind: "routine", output: "I will check the file next.", caseId: "s11", promotion: "proposed" });
    assert.ok(!result.disclosure.includes("STYLE-Q9"));
  });

  it("semantic judgment rides advisory guidance, never a block", () => {
    const result = runReviewGate({ kind: "routine", output: "The plan was written by the team.", caseId: "s9", promotion: "proposed" });
    assert.ok(result.style.notes.length > 0);
    assert.ok(result.style.notes.every((n) => n.blocking === false));
    assert.equal(result.blocking, false);
  });
});
