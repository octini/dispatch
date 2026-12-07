// Dispatch STAGE C — release-gate composition + S-suite live halves + rollback/re-entry (dispatch-47k).
// Spec authority: docs/features/validation-harness.md F13-VH-02/03/08/11 +
// PRIMARY-SPEC section 8 (the v1 release gate) + docs/v2-migration/
// PILOT-RUNBOOK.md (the live-leg and rollback sections). Implementation +
// tests; no commit (Horowitz review follows).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  checkCoverage,
  checkReproducedGreen,
  recordCounters,
  reentryGate,
  rollback,
  type CoverageEntry,
} from "../harness/index.js";
import { coverageEntriesForCheck, universeGapFor } from "../harness/coverage-map.js";
import {
  releaseGate,
  RELEASE_PROCEDURE,
  type PinRecordInput,
  type ReleaseGateInput,
} from "../release/index.js";
import { persistBudgets } from "../sessions/index.js";

const RUNBOOK = readFileSync(new URL("../../docs/v2-migration/PILOT-RUNBOOK.md", import.meta.url), "utf8");
const SSUITE = readFileSync(new URL("../../src/tests/s-suite.test.ts", import.meta.url), "utf8");

function pins(): PinRecordInput {
  return {
    lockTtl: "60s",
    parkDeadline: "24h",
    stalenessMaxAge: "7d",
    snippetBound: "280",
    freshnessWindow: "15m",
    lensSkus: "pinned-skus",
    tokenizer: "pinned-tokenizer",
  };
}

function base(): ReleaseGateInput {
  return {
    pins: pins(),
    unexplainedRollbacks: 0,
    refusalStringsAsSignedOff: true,
    lanes: { "macos-latest": "green" },
    agplReviewSigned: true,
    rollbackMechanicsDone: true,
    coverage: coverageEntriesForCheck(),
    stringsMatchPass: true,
    sSuiteGreen: true,
    userSignedOff: true,
  };
}

function brokenCoverage(): CoverageEntry[] {
  return [
    { requirementId: "F1-AR-01", control: "preventive", adversarialScenario: null, targets: [{ kind: "suite-item", item: "x" }] },
  ];
}

describe("stage-c release gate: the five-leg composition (VH-01/02/03/05/11 + PS-SEAM-07)", () => {
  it("ships only when every leg holds (the composition)", () => {
    assert.equal(releaseGate(base()).verdict, "ship");
  });

  it("a red macOS lane BLOCKS and names the lane check (VH-01)", () => {
    const out = releaseGate({ ...base(), lanes: { "macos-latest": "red" } });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("F13-VH-01")), out.reasons.join(" | "));
  });

  it("an unsigned AGPL review BLOCKS and names the ship blocker (PS-SEAM-07)", () => {
    const out = releaseGate({ ...base(), agplReviewSigned: false });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("AGPL")), out.reasons.join(" | "));
  });

  it("incomplete coverage BLOCKS and names the missing mapping (VH-02)", () => {
    assert.equal(checkCoverage(brokenCoverage()).pass, false);
    const out = releaseGate({ ...base(), coverage: brokenCoverage() });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("F13-VH-02") && r.includes("F1-AR-01")), out.reasons.join(" | "));
  });

  it("a strings mismatch BLOCKS and names the strings check (VH-11)", () => {
    const out = releaseGate({ ...base(), stringsMatchPass: false });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("F13-VH-11")), out.reasons.join(" | "));
  });

  it("a red S-suite BLOCKS and names the S-suite check (VH-03)", () => {
    const out = releaseGate({ ...base(), sSuiteGreen: false });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("S-suite") && r.includes("F13-VH-03")), out.reasons.join(" | "));
  });

  it("an absent coverage map BLOCKS and names the absence (VH-02 fail-closed)", () => {
    assert.deepEqual(universeGapFor([]).length, 151);
    const out = releaseGate({ ...base(), coverage: [] });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("coverage map absent")), out.reasons.join(" | "));
  });

  it("a universe-incomplete map BLOCKS and names the missing ID (VH-02)", () => {
    const entries = coverageEntriesForCheck().filter((e) => e.requirementId !== "F1-AR-01");
    assert.equal(checkCoverage(entries).pass, true);
    assert.deepEqual(universeGapFor(entries), ["F1-AR-01"]);
    const out = releaseGate({ ...base(), coverage: entries });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("F1-AR-01")), out.reasons.join(" | "));
  });

  it("a non-array coverage map BLOCKS (never throws) and preserves the other legs' reasons", () => {
    const out = releaseGate({ ...base(), coverage: null as unknown as CoverageEntry[], agplReviewSigned: false });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("coverage map absent")), out.reasons.join(" | "));
    assert.ok(out.reasons.some((r) => r.includes("AGPL")), out.reasons.join(" | "));
  });

  it("BLOCK names every missing check (the never-silent rule)", () => {
    const out = releaseGate({ ...base(), agplReviewSigned: false, stringsMatchPass: false, sSuiteGreen: false });
    assert.equal(out.verdict, "blocked");
    assert.ok(out.reasons.some((r) => r.includes("AGPL")), out.reasons.join(" | "));
    assert.ok(out.reasons.some((r) => r.includes("F13-VH-11")), out.reasons.join(" | "));
    assert.ok(out.reasons.some((r) => r.includes("F13-VH-03")), out.reasons.join(" | "));
  });

  it("the pre-existing legs still block (pins, mechanics, sign-off)", () => {
    assert.equal(releaseGate({ ...base(), pins: pins() }).verdict, "ship");
    assert.equal(releaseGate({ ...base(), pins: { ...pins(), lensSkus: "UNVERIFIED" } }).verdict, "blocked");
    assert.equal(releaseGate({ ...base(), rollbackMechanicsDone: false }).verdict, "blocked");
    assert.equal(releaseGate({ ...base(), userSignedOff: false }).verdict, "blocked");
  });
});

describe("stage-c release procedure documented (checks → build → push)", () => {
  it("seven steps in checks → verdict → build → push order", () => {
    assert.equal(RELEASE_PROCEDURE.length, 7);
    for (const step of RELEASE_PROCEDURE.slice(0, 4)) assert.ok(step.startsWith("checks —"), step);
    assert.ok(RELEASE_PROCEDURE[4]?.startsWith("verdict —"), RELEASE_PROCEDURE[4]);
    assert.ok(RELEASE_PROCEDURE[5]?.startsWith("build —"), RELEASE_PROCEDURE[5]);
    assert.ok(RELEASE_PROCEDURE[6]?.startsWith("push —"), RELEASE_PROCEDURE[6]);
  });

  it("the push step is gated by the signed AGPL review (unsigned = does not ship)", () => {
    const push = RELEASE_PROCEDURE[6] ?? "";
    assert.ok(push.includes("AGPL"), push);
    assert.ok(push.includes("does not ship"), push);
  });

  it("the coverage/strings/S-suite steps gate the verdict", () => {
    const checks = RELEASE_PROCEDURE.slice(0, 4).join("\n");
    assert.ok(checks.includes("F13-VH-02") && checks.includes("BLOCKS"), checks);
    assert.ok(checks.includes("F13-VH-11") && checks.includes("BLOCKS"), checks);
    assert.ok(checks.includes("F13-VH-03"), checks);
    assert.ok((RELEASE_PROCEDURE[4] ?? "").includes("BLOCK names every missing check"), RELEASE_PROCEDURE[4]);
  });
});

describe("stage-c S-suite live halves defined (VH-03)", () => {
  it("the runbook defines both PENDING-LIVE halves with setup/action/assertion", () => {
    assert.ok(RUNBOOK.includes("PS-GATE-06"), "runbook names PS-GATE-06");
    assert.ok(RUNBOOK.includes("PS-GATE-05"), "runbook names PS-GATE-05");
    assert.ok(RUNBOOK.includes("PENDING-LIVE"), "runbook records the PENDING-LIVE status");
    for (const label of ["Setup:", "Action:", "Assertion:"]) {
      assert.ok(RUNBOOK.includes(label), "runbook carries per-half " + label);
    }
  });

  it("the live halves gate the LIVE pilot entry (not the executable run)", () => {
    assert.ok(RUNBOOK.includes("LIVE pilot entry"), "runbook records the LIVE-entry gating");
  });

  it("the suite still marks the halves PENDING-LIVE with exact blockers", () => {
    assert.ok(SSUITE.includes("PENDING-LIVE"), "suite marks the live halves PENDING-LIVE");
    assert.ok(SSUITE.includes("not a tty"), "suite records the headless blocker");
    assert.ok(SSUITE.includes("No API key"), "suite records the keyed-session blocker");
  });
});

describe("stage-c rollback + re-entry (VH-08)", () => {
  it("the runbook records the flip mechanism (config disable-prefix, not the F6 kill-switch)", () => {
    assert.ok(RUNBOOK.includes("-dispatch"), "runbook records the -dispatch disable-prefix flip");
    assert.ok(RUNBOOK.includes("update-disabled"), "runbook distinguishes the F6 kill-switch");
    assert.ok(RUNBOOK.includes("never the plugin"), "runbook records the kill-switch does not flip the plugin");
  });

  it("the runbook records the revoke + preserve steps", () => {
    assert.ok(RUNBOOK.includes("revokeKeyedGrant"), "runbook records the grant-store revoke procedure");
    assert.ok(RUNBOOK.includes("saved permissions"), "runbook records the native revocation");
    assert.ok(RUNBOOK.includes("dispatch-pilot.jsonl"), "runbook records the decision-log preservation");
  });

  it("reproduced-green = S-suite + coverage + strings re-runs all green", () => {
    assert.equal(checkReproducedGreen({ sSuiteGreen: true, coveragePass: true, stringsMatchPass: true }).reproduced, true);
    const noSuite = checkReproducedGreen({ sSuiteGreen: false, coveragePass: true, stringsMatchPass: true });
    assert.equal(noSuite.reproduced, false);
    assert.ok(noSuite.reason.includes("S-suite"), noSuite.reason);
    const noCoverage = checkReproducedGreen({ sSuiteGreen: true, coveragePass: false, stringsMatchPass: true });
    assert.equal(noCoverage.reproduced, false);
    assert.ok(noCoverage.reason.includes("coverage"), noCoverage.reason);
    const noStrings = checkReproducedGreen({ sSuiteGreen: true, coveragePass: true, stringsMatchPass: false });
    assert.equal(noStrings.reproduced, false);
    assert.ok(noStrings.reason.includes("strings"), noStrings.reason);
  });

  it("the re-entry procedure wires the gate to the composition", () => {
    assert.ok(RUNBOOK.includes("reentryGate"), "runbook references the re-entry gate");
    assert.ok(RUNBOOK.includes("checkReproducedGreen"), "runbook references the reproduced-green composition");
    const green = checkReproducedGreen({
      sSuiteGreen: true,
      coveragePass: checkCoverage(coverageEntriesForCheck()).pass,
      stringsMatchPass: true,
    });
    assert.equal(reentryGate(green.reproduced).enter, true);
    const red = checkReproducedGreen({ sSuiteGreen: true, coveragePass: true, stringsMatchPass: false });
    assert.equal(reentryGate(red.reproduced).enter, false);
  });

  it("rollback/re-entry consume and reset no budget (F2 + F1 invariant)", () => {
    const budgets = persistBudgets({ repair: 1, integration: 2 });
    rollback({ mode: "supervised", grantsRevoked: false, ledgersPreserved: false });
    reentryGate(true);
    reentryGate(false);
    checkReproducedGreen({ sSuiteGreen: true, coveragePass: true, stringsMatchPass: true });
    recordCounters({
      tierVsPassRate: {
        "plan-shaped": { tasks: 40, firstPassRate: "low" },
        "judgment-heavy": { tasks: 12, firstPassRate: "low" },
      },
      resumeHitRate: { hits: 0, decisions: 30 },
    });
    assert.deepEqual(budgets, { repair: 1, integration: 2 });
    assert.deepEqual(Object.keys(rollback({ mode: "supervised", grantsRevoked: false, ledgersPreserved: false })).sort(), ["grantsRevoked", "ledgersPreserved", "mode"]);
  });
});
