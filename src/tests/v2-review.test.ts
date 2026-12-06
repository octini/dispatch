// Phase-3 battery: real review-council path (lenses + composite verdict).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real review)
// + F16-RC-01 … F16-RC-12. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import {
  CouncilRegistry,
  admitCouncilRun,
  authorizeClassExpansion,
  chargeRerun,
  checkDissentVerbatim,
  decideTrigger,
  gateApply,
  prioritizeQueue,
  adjudicateLensFailure,
  routeReconciliation,
  synthesizeCouncil,
  validateFindingIds,
  type LensPacket,
  type LensReturn,
} from "../v2/review.js";

const PACKET: LensPacket = {
  caseId: "case-1",
  artifactRevision: "r3",
  frozen: true,
  hasRawTranscript: false,
  truncated: false,
  claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
};

function passReturn(lens: "risk" | "quality" | "structure"): LensReturn {
  return { lens, vote: "pass", findings: [{ id: `${lens}-1`, severity: "info", text: "ok" }] };
}

function blockReturn(lens: "risk" | "quality" | "structure", dissent?: string): LensReturn {
  return {
    lens,
    vote: "block",
    ...(dissent === undefined ? {} : { dissent }),
    findings: [{ id: `${lens}-1`, severity: "concern", text: "hole" }],
  };
}

describe("Phase-3 TRIGGER: designated auto, on-demand, routine skip", () => {
  it("designated work convenes automatically", () => {
    assert.deepEqual(decideTrigger({ designatedClass: true, onDemandRequested: false }), {
      convene: true,
      reason: "COUNCIL-AUTO-DESIGNATED",
    });
  });

  it("on-demand prose convenes with provenance", () => {
    assert.deepEqual(decideTrigger({ designatedClass: false, onDemandRequested: true }), {
      convene: true,
      reason: "COUNCIL-ON-DEMAND",
    });
  });

  it("routine work without a request never convenes", () => {
    assert.deepEqual(decideTrigger({ designatedClass: false, onDemandRequested: false }), {
      convene: false,
      reason: "COUNCIL-ROUTINE-SKIP",
    });
  });
});

describe("Phase-3 PACKET: frozen revision-bound, no raw transcripts", () => {
  it("unfrozen packets refuse before any tally", () => {
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], {
      ...PACKET,
      frozen: false,
    });
    assert.equal(verdict.reason, "COUNCIL-PACKET-REFUSED");
  });

  it("transcript-carrying packets refuse", () => {
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], {
      ...PACKET,
      hasRawTranscript: true,
    });
    assert.equal(verdict.reason, "COUNCIL-PACKET-REFUSED");
  });
});

describe("Phase-3 VERDICT: 2/3 majority binds, dissent recorded verbatim", () => {
  it("2/3 pass binds with the minority dissent copied verbatim", () => {
    const verdict = synthesizeCouncil(
      [passReturn("risk"), passReturn("quality"), blockReturn("structure", "risk unproven at scale")],
      PACKET,
    );
    assert.equal(verdict.verdict, "pass");
    assert.equal(verdict.reason, "COUNCIL-MAJORITY-PASS");
    assert.equal(verdict.dissent, "risk unproven at scale");
  });

  it("2/3 block binds as the single review verdict", () => {
    const verdict = synthesizeCouncil(
      [blockReturn("risk"), blockReturn("quality"), passReturn("structure")],
      PACKET,
    );
    assert.equal(verdict.verdict, "block");
    assert.equal(verdict.reason, "COUNCIL-MAJORITY-BLOCK");
  });

  it("safety-severity findings ride the report in full beside the dissent", () => {
    const verdict = synthesizeCouncil(
      [
        passReturn("risk"),
        passReturn("quality"),
        {
          lens: "structure",
          vote: "block",
          dissent: "one line",
          findings: [{ id: "s-9", severity: "safety", text: "full safety objection text" }],
        },
      ],
      PACKET,
    );
    assert.equal(verdict.findings.find((f) => f.id === "s-9")?.text, "full safety objection text");
    assert.equal(verdict.dissent, "one line");
  });

  it("verbatim dissent records; reworded dissent fails the record check", () => {
    assert.deepEqual(checkDissentVerbatim("risk unproven at scale", "risk unproven at scale"), {
      ok: true,
      reason: "COUNCIL-DISSENT-OK",
    });
    assert.deepEqual(checkDissentVerbatim("risk seems unproven", "risk unproven at scale"), {
      ok: false,
      reason: "COUNCIL-DISSENT-REWORDED",
    });
  });

  it("duplicate finding IDs fail report assembly", () => {
    assert.deepEqual(
      validateFindingIds([
        { id: "r-1", severity: "info", text: "a" },
        { id: "r-1", severity: "concern", text: "b" },
      ]),
      { ok: false, reason: "COUNCIL-ID-DUPLICATE" },
    );
    assert.deepEqual(validateFindingIds([{ id: "r-1", severity: "info", text: "a" }]), {
      ok: true,
      reason: "COUNCIL-IDS-OK",
    });
  });
});

describe("Phase-3 COMPLETENESS: all three lenses return or no verdict", () => {
  it("a missing lens fails the run, never a degraded majority", () => {
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality")], PACKET);
    assert.equal(verdict.reason, "COUNCIL-LENS-MISSING");
  });

  it("insufficient evidence parks the run per the Q31 rule", () => {
    const verdict = synthesizeCouncil(
      [passReturn("risk"), passReturn("quality"), { lens: "structure", vote: "insufficient-evidence", findings: [] }],
      PACKET,
    );
    assert.equal(verdict.reason, "COUNCIL-INSUFFICIENT-EVIDENCE");
  });

  it("one bounded infra retry, then the run fails and escalates", () => {
    assert.deepEqual(adjudicateLensFailure(0), { retry: true, reason: "COUNCIL-LENS-RETRY" });
    assert.deepEqual(adjudicateLensFailure(1), { retry: false, reason: "COUNCIL-RUN-FAILED-ESCALATE" });
  });
});

describe("Phase-3 RECONCILIATION: fresh run or user, never self-judged", () => {
  it("a seat never adjudicates its own contradicted verdict", () => {
    assert.deepEqual(routeReconciliation("verdict-author"), {
      allowed: false,
      reason: "COUNCIL-SELF-RECONCILE-BLOCKED",
    });
  });

  it("dispatcher reconciles only via a fresh run costing one repair cycle", () => {
    assert.deepEqual(routeReconciliation("dispatcher"), {
      allowed: true,
      reason: "COUNCIL-FRESH-RUN-ONE-CYCLE",
    });
  });

  it("the user arbitrates as reconciler of last resort", () => {
    assert.deepEqual(routeReconciliation("user"), { allowed: true, reason: "COUNCIL-USER-ARBITRATES" });
  });

  it("re-runs charge one repair cycle; exhausted budgets escalate", () => {
    assert.deepEqual(chargeRerun(2), { charged: true, reason: "COUNCIL-RERUN-CHARGED" });
    assert.deepEqual(chargeRerun(0), { charged: false, reason: "COUNCIL-BUDGET-EXHAUSTED" });
  });
});

describe("Phase-3 CEILING: queue-not-drop with designated priority", () => {
  it("a run admits when 3+1 fits under the global 8", () => {
    assert.deepEqual(admitCouncilRun("designated", 4), { admitted: true, reason: "COUNCIL-ADMITTED" });
  });

  it("a bound ceiling queues the run; no lens dropped silently", () => {
    assert.deepEqual(admitCouncilRun("on-demand", 8), { admitted: false, reason: "COUNCIL-QUEUED" });
  });

  it("designated runs queue ahead of on-demand", () => {
    assert.deepEqual(prioritizeQueue(["on-demand", "designated", "on-demand"]), [
      "designated",
      "on-demand",
      "on-demand",
    ]);
  });

  it("new designated classes need explicit user approval", () => {
    assert.deepEqual(authorizeClassExpansion(false), {
      allowed: false,
      reason: "COUNCIL-CLASS-NEEDS-USER",
    });
    assert.deepEqual(authorizeClassExpansion(true), { allowed: true, reason: "COUNCIL-CLASS-OK" });
  });
});

describe("Phase-3 GATES: green never bypasses approval, authority is revision-bound", () => {
  it("green without covering approval blocks apply", () => {
    assert.deepEqual(gateApply(true, false), { allowed: false, reason: "COUNCIL-NEEDS-APPROVAL" });
  });

  it("a blocking verdict blocks regardless of approval", () => {
    assert.deepEqual(gateApply(false, true), { allowed: false, reason: "COUNCIL-VERDICT-BLOCKS" });
  });

  it("only the dispatcher records runs; specialists refuse", () => {
    const registry = new CouncilRegistry();
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], PACKET);
    const run = {
      caseId: "case-1",
      artifactRevision: "r3",
      trigger: "designated" as const,
      packet: PACKET,
      returns: [passReturn("risk"), passReturn("quality"), passReturn("structure")] as readonly LensReturn[],
      verdict,
      recordedBy: "writer" as const,
      evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
    };
    assert.deepEqual(registry.recordRun(run), { recorded: false, reason: "COUNCIL-RECORD-DENIED" });
    assert.deepEqual(registry.recordRun({ ...run, recordedBy: "dispatcher" as const }), {
      recorded: true,
      reason: "COUNCIL-RECORDED",
    });
  });

  it("authority is per case plus revision; newer revisions orphan older ones", () => {
    const registry = new CouncilRegistry();
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], PACKET);
    const returns = [passReturn("risk"), passReturn("quality"), passReturn("structure")] as readonly LensReturn[];
    registry.recordRun({
      caseId: "case-1",
      artifactRevision: "r3",
      trigger: "designated",
      packet: PACKET,
      returns,
      verdict,
      recordedBy: "dispatcher",
      evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
    });
    assert.equal(registry.authorityFor("case-1", "r3")?.verdict, "pass");
    assert.equal(registry.authorityFor("case-1", "r4"), undefined);
  });

  it("verdicts round-trip through snapshot and restore; bad versions refuse", () => {
    const registry = new CouncilRegistry();
    const verdict = synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], PACKET);
    const returns = [passReturn("risk"), passReturn("quality"), passReturn("structure")] as readonly LensReturn[];
    registry.recordRun({
      caseId: "case-1",
      artifactRevision: "r3",
      trigger: "designated",
      packet: PACKET,
      returns,
      verdict,
      recordedBy: "dispatcher",
      evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
    });
    const restored = new CouncilRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.equal(restored.authorityFor("case-1", "r3")?.verdict, "pass");
    assert.throws(() => restored.restore({ version: 99 as 1, verdicts: [] }));
  });
});
