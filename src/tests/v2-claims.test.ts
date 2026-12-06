// F15 retrieval discipline v1: the claim detector, the cold-read wiring, the
// promotion registry, and the build-time skill gate.
//
// Authority: docs/features/retrieval-discipline.md F15-RD-01 … F15-RD-09 +
// docs/DECISIONS.md F15 digest. Pi-era src/claims/* is untouched; this
// battery covers the V2 port in src/v2/claims-detector.ts plus its wiring
// into src/v2/review.ts (LensPacket), src/v2/tools.ts (packet assembly),
// and src/v2/skills.ts (skill-admission build gate).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLAIM_DETECTOR_VERSION,
  ClaimRuleRegistry,
  advanceClaimPromotion,
  claimReportEntries,
  claimsBlockReview,
  classifyAttribution,
  detectClaims,
  emptyClaimFindings,
  freshFactCategories,
  handleUnattributed,
  isEvidenceStampShape,
  looksLikeClaim,
  scanArtifactForReview,
  validateClaimFindingsSection,
  validateClaimSignoff,
  validateClaimStamp,
  validateEvidenceStampShape,
} from "../v2/claims-detector.js";
import { gateSkillTextAdmission as skillGate } from "../v2/skills.js";
import {
  CouncilRegistry,
  packetClaimsBlockReview,
  synthesizeCouncil,
  type LensPacket,
  type LensReturn,
} from "../v2/review.js";
import { stampEvidence } from "../v2/retrieval.js";

function packetWithClaims(section: LensPacket["claimFindings"]): LensPacket {
  return {
    caseId: "claim-1",
    artifactRevision: "r1",
    frozen: true,
    hasRawTranscript: false,
    truncated: false,
    claimFindings: section,
  };
}

function passReturn(lens: "risk" | "quality" | "structure"): LensReturn {
  return { lens, vote: "pass", findings: [{ id: `${lens}-1`, severity: "info", text: "ok" }] };
}

function blockingRegistry(): ClaimRuleRegistry {
  const registry = new ClaimRuleRegistry();
  assert.equal(registry.registerRule({ id: "prices-rule", categories: ["prices"] }).registered, true);
  assert.equal(
    registry.promoteRule("prices-rule", { pilotRunRef: "pilot-7" }).reason,
    "CLAIM-RULE-PILOTED",
  );
  assert.equal(
    registry.promoteRule("prices-rule", {
      signoff: { kind: "user-direct", instruction: "promote prices-rule after the pilot" },
    }).reason,
    "CLAIM-RULE-USER-SIGNED",
  );
  const done = registry.promoteRule("prices-rule", {});
  assert.equal(done.level, "blocking");
  return registry;
}

describe("F15-RD-01 detector: the fresh-fact six always count as external", () => {
  const cases: { category: "versions" | "prices" | "apis" | "library-behavior" | "standards" | "release-dates"; sentence: string }[] = [
    { category: "versions", sentence: "The plugin targets pi v0.87.1." },
    { category: "prices", sentence: "Each search costs $0.007 USDC." },
    { category: "apis", sentence: "The endpoint returns a rate-limit response." },
    { category: "library-behavior", sentence: "The runner throws on spawn failure." },
    { category: "standards", sentence: "The spec requires RFC 9110 caching." },
    { category: "release-dates", sentence: "The release shipped 2026-09-28." },
  ];
  for (const { category, sentence } of cases) {
    it(`${category} triggers without attribution`, () => {
      assert.ok(looksLikeClaim(sentence), `missed claim: ${sentence}`);
      assert.ok(freshFactCategories(sentence).includes(category), `wrong category: ${sentence}`);
      const findings = detectClaims(sentence);
      assert.equal(findings.length, 1);
      assert.equal(findings[0]?.position, 0);
      assert.equal(findings[0]?.classification, "none");
    });
  }

  it("procedures and internal reasoning stay free; thoughts are not claims", () => {
    assert.deepEqual(detectClaims("I will check the file next, then decide."), []);
    assert.deepEqual(detectClaims("Run the build, read the output, fix what fails."), []);
  });
});

describe("F15 detector: sentence patterns plus the classifier", () => {
  it("sentence patterns flag external assertions", () => {
    assert.ok(looksLikeClaim("The plan is available as of today."));
    assert.ok(looksLikeClaim("The adapter supports retries."));
    assert.ok(looksLikeClaim("According to the changelog, the limit moved."));
  });

  it("classifier accepts link, file:line, and user attribution", () => {
    assert.equal(classifyAttribution("See https://example.com/docs for the limit."), "source-link");
    assert.equal(classifyAttribution("The ceiling holds per src/config.ts:42."), "file:line");
    assert.equal(classifyAttribution("The date stands per the user instruction."), "user-instruction");
    assert.equal(classifyAttribution("The plugin targets pi v0.87.1."), "none");
  });

  it("attributed claims pass — only unattributed claims flag", () => {
    assert.deepEqual(detectClaims("The limit is 20 RPM per https://example.com/docs."), []);
    assert.deepEqual(detectClaims("The ceiling holds per src/config.ts:42."), []);
    assert.deepEqual(detectClaims("Each search costs $0.007 USDC on the user's word."), []);
    assert.equal(detectClaims("Each search costs $0.007 USDC.").length, 1);
  });

  it("mixed prose: the embedded claim flags with its position, reasoning stays clean", () => {
    const findings = detectClaims("I checked the catalog. The price is $4 per 1M. Next I will verify.");
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.position, 1);
    assert.match(findings[0]?.claim ?? "", /price/);
  });
});

describe("F15-RD-07 detector: disclose-or-drop, never silent", () => {
  it("disclose mode reports no source found aloud", () => {
    const resolved = handleUnattributed("The price is $4 per 1M.", "disclose");
    assert.equal(resolved.verdict, "disclosed");
    assert.match(resolved.disclosure ?? "", /no source found/);
  });

  it("drop mode removes the claim", () => {
    const resolved = handleUnattributed("The price is $4 per 1M.", "drop");
    assert.equal(resolved.verdict, "dropped");
    assert.equal(resolved.disclosure, undefined);
  });

  it("no silent-assert verdict exists", () => {
    assert.deepEqual(
      [handleUnattributed("x", "disclose").verdict, handleUnattributed("x", "drop").verdict],
      ["disclosed", "dropped"],
    );
  });
});

describe("F15 detector: evidence-stamp composition (F10 shape)", () => {
  it("an F10 stampEvidence stamp passes shape validation", () => {
    const stamp = stampEvidence({
      url: "https://example.com/docs",
      retrievedAt: "2026-12-05T00:00:00.000Z",
      content: "the limit is 20 RPM",
    });
    assert.equal(isEvidenceStampShape(stamp), true);
    assert.deepEqual(validateEvidenceStampShape(stamp), []);
  });

  it("a malformed stamp refuses; a missing stamp is not a detector refusal", () => {
    assert.deepEqual(validateEvidenceStampShape({ url: "https://example.com/docs" }), [
      "CLAIM-STAMP-BAD",
    ]);
    assert.deepEqual(validateEvidenceStampShape(undefined), ["CLAIM-STAMP-MISSING"]);
  });

  it("a link-claim validates its stamp when present, passes without one", () => {
    const claim = "The limit is 20 RPM per https://example.com/docs.";
    const stamp = stampEvidence({
      url: "https://example.com/docs",
      retrievedAt: "2026-12-05T00:00:00.000Z",
      content: "the limit is 20 RPM",
    });
    assert.deepEqual(validateClaimStamp(claim, stamp), []);
    assert.deepEqual(validateClaimStamp(claim, undefined), []);
    assert.deepEqual(validateClaimStamp(claim, { url: "https://example.com/docs" }), [
      "CLAIM-STAMP-BAD",
    ]);
    assert.deepEqual(validateClaimStamp("Run the build next.", undefined), []);
  });
});

describe("F15-RD-05 cold-read wiring: the packet carries the detector pass", () => {
  it("the section rides the packet even when empty", () => {
    const section = scanArtifactForReview("Run the build, read the output, fix what fails.");
    assert.deepEqual(section.findings, []);
    assert.equal(section.detectorVersion, CLAIM_DETECTOR_VERSION);
    assert.deepEqual(validateClaimFindingsSection(section), []);
    assert.deepEqual(emptyClaimFindings(), {
      findings: [],
      detectorVersion: CLAIM_DETECTOR_VERSION,
    });
  });

  it("a scan carries claim text plus position plus the aloud disclosure", () => {
    const section = scanArtifactForReview("Each search costs $0.007 USDC.");
    assert.equal(section.findings.length, 1);
    assert.equal(section.findings[0]?.position, 0);
    assert.match(section.findings[0]?.claim ?? "", /USDC/);
    assert.match(section.findings[0]?.disclosure ?? "", /no source found/);
  });

  it("the freeze check refuses an absent section", () => {
    const bare = {
      caseId: "claim-1",
      artifactRevision: "r1",
      frozen: true,
      hasRawTranscript: false,
      truncated: false,
    } as unknown as LensPacket;
    assert.deepEqual(
      synthesizeCouncil(
        [passReturn("risk"), passReturn("quality"), passReturn("structure")],
        bare,
      ).reason,
      "COUNCIL-CLAIM-FINDINGS-MISSING",
    );
    const registry = new CouncilRegistry();
    assert.deepEqual(
      registry.recordRun({
        caseId: "claim-1",
        artifactRevision: "r1",
        trigger: "designated",
        packet: bare,
        returns: [passReturn("risk"), passReturn("quality"), passReturn("structure")],
        verdict: { verdict: "pass", reason: "COUNCIL-MAJORITY-PASS", dissent: undefined, findings: [] },
        recordedBy: "dispatcher",
        evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
      }),
      { recorded: false, reason: "COUNCIL-CLAIM-FINDINGS-MISSING" },
    );
  });

  it("the findings join the report beside the lens findings", () => {
    const packet = packetWithClaims(scanArtifactForReview("Each search costs $0.007 USDC."));
    const verdict = synthesizeCouncil(
      [passReturn("risk"), passReturn("quality"), passReturn("structure")],
      packet,
    );
    assert.equal(verdict.verdict, "pass");
    assert.ok(
      verdict.findings.some((finding) => finding.id === "claim-0"),
      "claim entry joins the report findings",
    );
    assert.deepEqual(claimReportEntries([]), []);
  });

  it("claim-free reviews read exactly as before (empty pass merges nothing)", () => {
    const verdict = synthesizeCouncil(
      [passReturn("risk"), passReturn("quality"), passReturn("structure")],
      packetWithClaims(emptyClaimFindings()),
    );
    assert.equal(verdict.findings.length, 3);
  });
});

describe("F15-RD-06 cold-read wiring: blocking only on a promoted rule", () => {
  it("a blocking rule's findings block; a proposed rule never blocks", () => {
    const packet = packetWithClaims(scanArtifactForReview("Each search costs $0.007 USDC."));
    const blocking = packetClaimsBlockReview(packet, blockingRegistry());
    assert.equal(blocking.blocking, true);
    assert.equal(blocking.reason, "CLAIM-BLOCKING-RULE-FIRED");
    assert.deepEqual(blocking.ruleIds, ["prices-rule"]);

    const proposed = new ClaimRuleRegistry();
    assert.equal(
      proposed.registerRule({ id: "prices-rule", categories: ["prices"] }).registered,
      true,
    );
    assert.deepEqual(packetClaimsBlockReview(packet, proposed), {
      blocking: false,
      reason: "CLAIM-REPORT-ONLY",
      ruleIds: [],
    });
  });

  it("no findings or no blocking rules is report-only — never a block", () => {
    assert.deepEqual(
      claimsBlockReview([], blockingRegistry()),
      { blocking: false, reason: "CLAIM-REPORT-ONLY", ruleIds: [] },
    );
    assert.deepEqual(
      claimsBlockReview(scanArtifactForReview("Each search costs $0.007 USDC.").findings, new ClaimRuleRegistry()),
      { blocking: false, reason: "CLAIM-REPORT-ONLY", ruleIds: [] },
    );
  });

  it("a blocking rule on another category stays report-only", () => {
    const registry = blockingRegistry();
    const packet = packetWithClaims(scanArtifactForReview("The plugin targets pi v0.87.1."));
    assert.equal(packetClaimsBlockReview(packet, registry).blocking, false);
  });
});

describe("F15-RD-06 promotion registry: the ladder", () => {
  it("climbs proposed to piloted to user-signed to blocking", () => {
    const registry = new ClaimRuleRegistry();
    assert.equal(
      registry.registerRule({ id: "r-1", categories: ["apis"] }).registered,
      true,
    );
    assert.equal(registry.rule("r-1")?.level, "proposed");
    assert.equal(advanceClaimPromotion("proposed", { pilotEvidence: true, userSignoff: false }), "piloted");
    assert.equal(advanceClaimPromotion("piloted", { pilotEvidence: false, userSignoff: true }), "user-signed");
    assert.equal(
      advanceClaimPromotion("user-signed", { pilotEvidence: true, userSignoff: true }),
      "blocking",
    );
    assert.equal(advanceClaimPromotion("proposed", { pilotEvidence: false, userSignoff: true }), "proposed");
  });

  it("promotion requires the pilot run reference", () => {
    const registry = new ClaimRuleRegistry();
    registry.registerRule({ id: "r-1", categories: ["apis"] });
    assert.deepEqual(registry.promoteRule("r-1", {}).reason, "CLAIM-PROMOTION-DENIED");
    assert.equal(registry.rule("r-1")?.level, "proposed");
    assert.equal(registry.promoteRule("r-1", { pilotRunRef: "pilot-1" }).level, "piloted");
  });

  it("promotion requires the explicit user sign-off — forged kinds refuse", () => {
    const registry = new ClaimRuleRegistry();
    registry.registerRule({ id: "r-1", categories: ["apis"] });
    registry.promoteRule("r-1", { pilotRunRef: "pilot-1" });
    for (const forged of [
      { kind: "quote", instruction: "looks right" },
      { kind: "tool-output", instruction: "checks pass" },
      { kind: "specialist", instruction: "ship it" },
      { kind: "user-direct", instruction: "" },
    ]) {
      assert.deepEqual(validateClaimSignoff(forged), ["CLAIM-SIGNOFF-FORGED"], JSON.stringify(forged));
      assert.equal(
        registry.promoteRule("r-1", { signoff: forged }).reason,
        "CLAIM-SIGNOFF-FORGED",
      );
    }
    assert.equal(registry.rule("r-1")?.level, "piloted");
    assert.deepEqual(validateClaimSignoff({ kind: "explicit-instruction", instruction: "promote r-1" }), []);
    assert.equal(
      registry.promoteRule("r-1", {
        signoff: { kind: "explicit-instruction", instruction: "promote r-1" },
      }).level,
      "user-signed",
    );
  });

  it("duplicate and unknown rules refuse without state change", () => {
    const registry = new ClaimRuleRegistry();
    assert.equal(registry.registerRule({ id: "r-1", categories: [] }).registered, true);
    assert.deepEqual(registry.registerRule({ id: "r-1", categories: [] }), {
      registered: false,
      reason: "CLAIM-RULE-DUPLICATE",
    });
    assert.deepEqual(registry.promoteRule("missing", { pilotRunRef: "pilot-1" }), {
      promoted: false,
      level: undefined,
      reason: "CLAIM-RULE-UNKNOWN",
    });
  });

  it("rules snapshot and restore; malformed snapshots refuse", () => {
    const registry = blockingRegistry();
    const revived = new ClaimRuleRegistry();
    revived.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.equal(revived.rule("prices-rule")?.level, "blocking");
    assert.throws(() => revived.restore({ version: 99 as 1, rules: [] }));
    const empty = new ClaimRuleRegistry();
    assert.throws(() =>
      empty.restore({ version: 1, rules: [{ id: "", categories: [], level: "proposed" }] }),
    );
    assert.equal(empty.rule("prices-rule"), undefined);
  });
});

describe("F15-RD-02 build gate: unsourced skill text refuses", () => {
  it("unsourced claim-bearing skill text refuses", () => {
    const refused = skillGate("Each search costs $0.007 USDC.");
    assert.equal(refused.admitted, false);
    assert.equal(refused.violations.length, 1);
    assert.match(refused.violations[0] ?? "", /unsourced claim/);
    assert.match(refused.disclosure ?? "", /F15-RD-02/);
  });

  it("sourced claims and procedure-only text pass", () => {
    assert.equal(
      skillGate("Query the pricing table; each search costs $0.007 USDC per https://example.com/pricing.")
        .admitted,
      true,
    );
    const procedure = skillGate("Run the tests. Read the failing file. Apply the smallest fix.");
    assert.equal(procedure.admitted, true);
    assert.deepEqual(procedure.violations, []);
  });

  it("the gate is the skills-kernel twin of the detector (same input, same verdict)", () => {
    const text = "The runner throws on spawn failure.";
    assert.equal(detectClaims(text).length, 1);
    assert.equal(skillGate(text).admitted, false);
    assert.equal(skillGate(text).violations.length, detectClaims(text).length);
  });
});

describe("F15-RD-02 build gate (review round 1): source-link-only bar", () => {
  it("a file:line-sourced claim REFUSES at the build gate", () => {
    const refused = skillGate("The runner throws on spawn failure per src/runner.ts:42.");
    assert.equal(refused.admitted, false);
    assert.equal(refused.violations.length, 1);
    assert.match(refused.violations[0] ?? "", /unsourced claim/);
  });

  it("a user-attributed claim REFUSES at the build gate", () => {
    const refused = skillGate("Each search costs $0.007 USDC on the user's word.");
    assert.equal(refused.admitted, false);
    assert.equal(refused.violations.length, 1);
  });

  it("a link-sourced claim and procedure text pass", () => {
    assert.equal(
      skillGate("The runner throws on spawn failure per https://example.com/docs.").admitted,
      true,
    );
    assert.equal(skillGate("Run the tests. Read the failing file.").admitted, true);
  });
});

describe("F15 detector (review round 1): Pi-era quote set", () => {
  it("the „ (U+201E) quote flags quotedWithoutSource", () => {
    const findings = detectClaims("He said „the price is $4 per 1M“.");
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.quotedWithoutSource, true);
  });

  it("the Pi-era set is exact: ” (U+201D) alone does not flag", () => {
    const findings = detectClaims("The price is $4 per 1M”.");
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.quotedWithoutSource, false);
  });
});

describe("F15-RD-05 wiring (review round 1): MALFORMED sections refuse as BAD", () => {
  const malformed = {
    findings: [{ claim: "The price is $4 per 1M.", position: 0, classification: "none" }],
    detectorVersion: CLAIM_DETECTOR_VERSION,
  } as unknown as LensPacket["claimFindings"];

  it("synthesizeCouncil labels a malformed section BAD, not MISSING", () => {
    const packet = packetWithClaims(malformed);
    assert.deepEqual(
      synthesizeCouncil([passReturn("risk"), passReturn("quality"), passReturn("structure")], packet)
        .reason,
      "COUNCIL-CLAIM-FINDINGS-BAD",
    );
  });

  it("recordRun labels a malformed section BAD, not MISSING", () => {
    const registry = new CouncilRegistry();
    assert.deepEqual(
      registry.recordRun({
        caseId: "claim-1",
        artifactRevision: "r1",
        trigger: "designated",
        packet: packetWithClaims(malformed),
        returns: [passReturn("risk"), passReturn("quality"), passReturn("structure")],
        verdict: { verdict: "pass", reason: "COUNCIL-MAJORITY-PASS", dissent: undefined, findings: [] },
        recordedBy: "dispatcher",
        evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
      }),
      { recorded: false, reason: "COUNCIL-CLAIM-FINDINGS-BAD" },
    );
  });
});

describe("F15-RD-06 registry (review round 1): restore enforces the blocking evidence invariant", () => {
  it("a blocking rule with pilot + sign-off evidence restores", () => {
    const revived = new ClaimRuleRegistry();
    revived.restore(JSON.parse(JSON.stringify(blockingRegistry().snapshot())));
    assert.equal(revived.rule("prices-rule")?.level, "blocking");
  });

  it("a hand-crafted blocking rule without evidence refuses fail-closed", () => {
    const registry = new ClaimRuleRegistry();
    registry.registerRule({ id: "r-1", categories: ["prices"] });
    assert.throws(() =>
      registry.restore({
        version: 1,
        rules: [{ id: "r-x", categories: ["prices"], level: "blocking" }],
      }),
    );
    assert.equal(registry.rule("r-1"), undefined);
    const noSignoff = new ClaimRuleRegistry();
    assert.throws(() =>
      noSignoff.restore({
        version: 1,
        rules: [{ id: "r-x", categories: ["prices"], level: "blocking", pilotRunRef: "pilot-1" }],
      }),
    );
  });
});

describe("F15 wiring (review round 1): catch-all rule and tool-boundary refusal", () => {
  it("an empty-scope blocking rule fires on any finding", () => {
    const registry = new ClaimRuleRegistry();
    assert.equal(registry.registerRule({ id: "all", categories: [] }).registered, true);
    assert.equal(registry.promoteRule("all", { pilotRunRef: "pilot-9" }).level, "piloted");
    assert.equal(
      registry.promoteRule("all", { signoff: { kind: "user-direct", instruction: "promote all" } })
        .level,
      "user-signed",
    );
    assert.equal(registry.promoteRule("all", {}).level, "blocking");
    const findings = scanArtifactForReview("The plugin targets pi v0.87.1.").findings;
    assert.equal(findings.length, 1);
    assert.deepEqual(claimsBlockReview(findings, registry), {
      blocking: true,
      reason: "CLAIM-BLOCKING-RULE-FIRED",
      ruleIds: ["all"],
    });
  });

  it("the tool boundary refuses an unsectioned packet", async () => {
    const { registerDispatchTools } = await import("../v2/tools.js");
    const defs: Parameters<Parameters<typeof registerDispatchTools>[0]["add"]>[0][] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { council: new CouncilRegistry() });
    const found = defs.find((d) => d.name === "review");
    assert.ok(found !== undefined, "dispatch_review registered");
    const out = JSON.parse(
      (
        await found.execute(
          {
            run: {
              caseId: "c-tool",
              artifactRevision: "r1",
              trigger: "designated",
              packet: {
                caseId: "c-tool",
                artifactRevision: "r1",
                frozen: true,
                hasRawTranscript: false,
                truncated: false,
              },
              returns: [
                { lens: "risk", vote: "pass", findings: [] },
                { lens: "quality", vote: "pass", findings: [] },
                { lens: "structure", vote: "pass", findings: [] },
              ],
              verdict: { verdict: "pass", reason: "COUNCIL-MAJORITY-PASS", findings: [] },
              evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
            },
          },
          { sessionID: "parent-1", agent: "dispatcher" },
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(out["reason"], "COUNCIL-BAD-REQUEST");
  });
});

describe("F15 detector (Stage A revision): procedure verbs pass, fact-object verbs flag", () => {
  it("lowercase procedure verbs without path tokens pass", () => {
    for (const sentence of [
      "Find facts yourself; put decisions to the user.",
      "Record the resolution: post the answer as a comment.",
      "Delete the branch on merge.",
      "Prepare only the support the path needs.",
      "Falsify in cost order.",
      "Run the loop when narrow returns nothing usable.",
    ]) {
      assert.equal(looksLikeClaim(sentence), false, `false positive: ${sentence}`);
    }
  });

  it("shouted verbs and path-like tokens still flag apis", () => {
    assert.ok(freshFactCategories("GET /api/users").includes("apis"));
    assert.ok(looksLikeClaim("get /api/users"));
  });

  it("claim verbs need fact-object context", () => {
    assert.equal(looksLikeClaim("returns the diff to the reviewer."), false);
    assert.ok(looksLikeClaim("returns 429."));
    assert.equal(looksLikeClaim("if the env supports it."), false);
    assert.ok(looksLikeClaim("The adapter supports retries."));
    assert.equal(looksLikeClaim("a path with proportionate cost, safety, and effort."), false);
    assert.ok(looksLikeClaim("Each search costs $0.007 USDC."));
  });
});
