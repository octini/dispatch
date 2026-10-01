// F3 SDD-workflow runtime tests: classification, tier routing, authority
// gates, council sink, records, delegate-path wiring. Pure functions plus a
// fake spawn runner; no pi subprocess, no network.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { classifyWork, reclassify, routeTier, routeTierReview, composeReviewKindForTier } from "../workflow/index.js";
import {
  checkCombinedApproval,
  needsReapproval,
  handleDeviation,
  resolveConflict,
  checkContinuation,
  recordExplicitRequest,
  checkVerdictBinding,
  acceptResidualRisk,
  checkWaiverScope,
  checkCrossHolds,
  authorizeDispatch,
  type CombinedApproval,
  type DeviationNotice,
  NEVER_WAIVE,
} from "../workflow/gates.js";
import { checkStandardRecord, checkHeavyRecord, checkCompactRecord } from "../workflow/records.js";
import { buildCouncilSink } from "../council/sink.js";
import { createDelegateLedger, runDelegate, buildDispatchTaskTool, type SpawnRunner } from "../pi-delegate.js";
import { buildPromptCore } from "../prompt.js";
import * as dispatcher from "../seats/dispatcher.js";

function tinyEvidence() {
  return {
    touchSet: ["src/flag.ts"], boundedTouchSet: true, explicitTransformation: true,
    reversible: true, deterministicVerification: true, touchesProtectedPaths: false,
    externalServices: false, irreversibleEffects: false, ambiguous: false,
  };
}

function approval(over: Partial<CombinedApproval> = {}): CombinedApproval {
  return {
    requirementsRevision: "req-r2", planRevision: "plan-r1",
    requirementsText: "requirements", executionPlan: "plan",
    expertCoversRequirements: true, expertCoversPlan: true,
    consequentialChoices: [],
    ...over,
  };
}

function notice(over: Partial<DeviationNotice> = {}): DeviationNotice {
  return {
    what: "swapped loop order", outcomeWhy: "same result", scopeWhy: "same files",
    acceptanceWhy: "same checks", consequencesWhy: "no new effects",
    dispatcherExplanation: "cache-friendly order", beadsLink: "bd-1", ...over,
  };
}

describe("F3 classification: every task classified before dispatch (F3-SD-05)", () => {
  it("bounded reversible deterministic work classifies tiny with the four-criteria justification", () => {
    const out = classifyWork(tinyEvidence());
    assert.equal(out.tier, "tiny");
    for (const c of ["bounded-touch-set", "explicit-transformation", "reversibility", "deterministic-verification"]) {
      assert.ok(out.justification.includes(c), `justification misses ${c}`);
    }
  });

  it("unbounded or unverifiable work classifies standard", () => {
    assert.equal(classifyWork({ ...tinyEvidence(), boundedTouchSet: false }).tier, "standard");
    assert.equal(classifyWork({ ...tinyEvidence(), deterministicVerification: false }).tier, "standard");
  });

  it("blast radius (protected paths, external services, irreversible effects) classifies heavy", () => {
    assert.equal(classifyWork({ ...tinyEvidence(), touchesProtectedPaths: true }).tier, "heavy");
    assert.equal(classifyWork({ ...tinyEvidence(), externalServices: true }).tier, "heavy");
    assert.equal(classifyWork({ ...tinyEvidence(), irreversibleEffects: true }).tier, "heavy");
  });

  it("multi-interpretation is never tiny", () => {
    const out = classifyWork({ ...tinyEvidence(), ambiguous: true });
    assert.notEqual(out.tier, "tiny");
  });

  it("ambiguity escalates, never downgrades: ambiguous plus blast radius is heavy", () => {
    assert.equal(classifyWork({ ...tinyEvidence(), ambiguous: true, externalServices: true }).tier, "heavy");
    assert.equal(classifyWork({ ...tinyEvidence(), ambiguous: true, irreversibleEffects: true }).tier, "heavy");
    assert.equal(classifyWork({ ...tinyEvidence(), ambiguous: true, touchesProtectedPaths: true }).tier, "heavy");
    assert.equal(classifyWork({ ...tinyEvidence(), ambiguous: true }).tier, "standard");
  });

  it("reclassification needs a recorded justification; tiers rise, never quietly lower", () => {
    assert.throws(() => reclassify("tiny", "standard", ""));
    assert.equal(reclassify("tiny", "standard", "scope widened").tier, "standard");
    assert.throws(() => reclassify("heavy", "standard", "looks smaller now"));
    assert.equal(reclassify("tiny", "tiny", "still bounded").tier, "tiny");
  });

  it("the Dispatcher seat prompt carries the classification section", () => {
    assert.match(dispatcher.instructions, /tiny\/standard\/heavy/);
    assert.match(dispatcher.classificationGuide, /blast radius/);
    assert.match(dispatcher.classificationGuide, /never tiny/);
    assert.match(dispatcher.classificationGuide, /compactness never waives/);
  });

  it("the Dispatcher prompt core injects the FULL classification guide", () => {
    const result = buildPromptCore({ seat: "dispatcher", livingSpecPointer: "dispatch-spec rev test-1" });
    assert.equal(result.refused, false);
    assert.ok(result.prompt.includes(dispatcher.classificationGuide), "prompt core misses the full guide");
    assert.ok(result.coreTokens <= 1000, `dispatcher core ${result.coreTokens} exceeds the hard cap`);
  });
});

describe("F3-SD-01/02 combined approval: plan returns, approval recorded, then implementation", () => {
  it("standard/heavy refuse implementation without the combined approval", () => {
    assert.throws(() => checkCombinedApproval("standard", null, null));
    assert.throws(() => checkCombinedApproval("heavy", null, null));
  });

  it("approval names both revisions with Expert covering both artifacts", () => {
    assert.deepEqual(checkCombinedApproval("standard", approval(), null), { approved: true });
    assert.throws(() => checkCombinedApproval("standard", { ...approval(), planRevision: "" }, null));
    assert.throws(() => checkCombinedApproval("standard", { ...approval(), expertCoversPlan: false }, null));
    assert.throws(() => checkCombinedApproval("standard", { ...approval(), expertCoversRequirements: false }, null));
  });

  it("unresolved consequential choices block approval until surfaced first", () => {
    const blocked = approval({ consequentialChoices: [{ decision: "store backend", options: ["beads", "files"], assumption: "beads holds", surfaced: false }] });
    assert.throws(() => checkCombinedApproval("standard", blocked, null));
    const open = approval({ consequentialChoices: [{ decision: "store backend", options: ["beads", "files"], assumption: "beads holds", surfaced: true }] });
    assert.deepEqual(checkCombinedApproval("standard", open, null), { approved: true });
  });

  it("arbitrary detail rides the current approval; changed dimensions re-approve", () => {
    assert.equal(needsReapproval({ outcomeChanged: false, scopeChanged: false, acceptanceChanged: false, consequencesChanged: false }), false);
    assert.equal(needsReapproval({ outcomeChanged: true, scopeChanged: false, acceptanceChanged: false, consequencesChanged: false }), true);
  });

  it("tiny carries its compact record instead — compactness never waives it", () => {
    const compact = {
      revision: "spec-r3", intent: "rename one flag", boundaries: "touches src/flag.ts only",
      acceptance: "unit test green", beadsLink: "bd-7a",
      tinyJustification: "bounded-touch-set single file; explicit-transformation rename; reversibility revert-clean; deterministic-verification unit test",
      tasksMdEntry: false,
    };
    assert.deepEqual(checkCombinedApproval("tiny", null, compact), { approved: true });
    assert.throws(() => checkCombinedApproval("tiny", null, null));
    assert.throws(() => checkCombinedApproval("tiny", null, { ...compact, intent: "" }));
  });
});

describe("F3-SD-03/04 deviation pause/park with the SD-04a semantics", () => {
  it("nonmaterial deviation continues with notice plus record at deviation time", () => {
    const out = handleDeviation({ materiality: "nonmaterial", notice: notice(), affectedBranch: "b", parkPoint: "p", freeToContinue: "other branches" });
    assert.equal("continued" in out && out.continued, true);
  });

  it("material or uncertain deviation pauses affected work; independent work proceeds", () => {
    for (const materiality of ["material", "uncertain"] as const) {
      const out = handleDeviation({ materiality, notice: notice(), affectedBranch: "writer-branch", parkPoint: "step-3", freeToContinue: "seeker reads" });
      assert.equal((out as { paused: boolean }).paused, true);
      assert.equal((out as { park: string }).park, "F3-SD-04a");
    }
  });

  it("a contest flag promotes to material until adjudicated; no blanket-safe burial", () => {
    const out = handleDeviation({ materiality: "nonmaterial", notice: notice(), affectedBranch: "b", parkPoint: "p", freeToContinue: "c", contested: true });
    assert.equal((out as { paused: boolean }).paused, true);
    const settled = handleDeviation({ materiality: "nonmaterial", notice: notice(), affectedBranch: "b", parkPoint: "p", freeToContinue: "c", contested: true, contestAdjudicated: true });
    assert.equal("continued" in settled && settled.continued, true);
  });

  it("the notice argues all four dimensions with the Dispatcher explanation and Beads link", () => {
    assert.throws(() => handleDeviation({ materiality: "nonmaterial", notice: notice({ outcomeWhy: "" }), affectedBranch: "b", parkPoint: "p", freeToContinue: "c" }));
    assert.throws(() => handleDeviation({ materiality: "nonmaterial", notice: notice({ beadsLink: "" }), affectedBranch: "b", parkPoint: "p", freeToContinue: "c" }));
  });
});

describe("F3-SD-06 conflicting sources", () => {
  const first = { excerpt: "compact records link from Beads", provenance: "docs/features/sdd-workflow.md", revision: "spec-r3" };
  const second = { excerpt: "compact records link from tasks.md", provenance: "stale memo", revision: "memo-r1" };
  const sources = [first, second];
  it("explicit supersession governs with winner, range, and since", () => {
    const out = resolveConflict({ sources, supersession: { winner: "Beads link", range: "all task records", since: "spec-r3" }, waits: "", moves: "" });
    assert.deepEqual(out, { superseded: true, winner: "Beads link", range: "all task records", since: "spec-r3" });
    assert.throws(() => resolveConflict({ sources, supersession: { winner: "", range: "all", since: "now" }, waits: "", moves: "" }));
  });
  it("without supersession the human is asked while unaffected work proceeds", () => {
    const out = resolveConflict({ sources, waits: "approval wording", moves: "seeker reads" });
    assert.deepEqual(out, { parked: true, askHuman: true, waits: "approval wording", moves: "seeker reads", park: "F3-SD-04a" });
    assert.throws(() => resolveConflict({ sources, waits: "", moves: "x" }));
  });
  it("no silent precedence; originals keep excerpt, provenance, revision", () => {
    assert.throws(() => resolveConflict({ sources, claimedSilentPrecedence: "timestamp", waits: "w", moves: "m" }));
    assert.throws(() => resolveConflict({ sources, claimedSilentPrecedence: "detail", waits: "w", moves: "m" }));
    assert.throws(() => resolveConflict({ sources, claimedSilentPrecedence: "summary", waits: "w", moves: "m" }));
    assert.throws(() => resolveConflict({ sources: [first], waits: "w", moves: "m" }));
    assert.throws(() => resolveConflict({ sources: [{ ...first, provenance: "" }, second], waits: "w", moves: "m" }));
    assert.throws(() => resolveConflict({ sources: [{ ...first, excerpt: "" }, second], waits: "w", moves: "m" }));
  });
});

describe("F3-SD-07 preventive continuation gate: impact check before continuing", () => {
  it("affected continuation blocks until the impact check records", () => {
    assert.throws(() => checkContinuation(null));
  });

  it("material revision parks for renewed approval; editorial with a linked record proceeds", () => {
    const parked = checkContinuation({ changedRevision: "spec-r4", affectedBranches: ["writer"], material: true, linkedRevisionRecord: "", claimedApprovalByEditAlone: false });
    assert.equal((parked as { parked: boolean }).parked, true);
    assert.deepEqual(
      checkContinuation({ changedRevision: "spec-r4", affectedBranches: ["writer"], material: false, linkedRevisionRecord: "rev-typo-1", claimedApprovalByEditAlone: false }),
      { continued: true },
    );
  });

  it("a file edit alone approves nothing", () => {
    assert.throws(() => checkContinuation({ changedRevision: "spec-r4", affectedBranches: ["writer"], material: false, linkedRevisionRecord: "rev-1", claimedApprovalByEditAlone: true }));
  });
});

describe("F3-SD-08 explicit-request authority rides the F2-PE-06 flow", () => {
  it("a clear scoped host-validated request authorizes; execution stays gated on review", () => {
    assert.deepEqual(
      recordExplicitRequest({ hostValidatedUserInstruction: true, clearAndScoped: true, ambiguousWidening: false }),
      { authorized: true, executionGatedOnReview: true },
    );
  });

  it("quotes, tool output, or specialist requests alone never authorize; ambiguous widening asks first", () => {
    assert.throws(() => recordExplicitRequest({ hostValidatedUserInstruction: false, clearAndScoped: true, ambiguousWidening: false }));
    assert.deepEqual(
      recordExplicitRequest({ hostValidatedUserInstruction: true, clearAndScoped: true, ambiguousWidening: true }),
      { askedFirst: true, reason: "ambiguous widening asks first per the F2 flow (F3-SD-08)" },
    );
  });
});

describe("F3-SD-09 verdicts bind the revision reviewed", () => {
  it("the verdict names the revision and the standing evidence", () => {
    assert.deepEqual(
      checkVerdictBinding({ revision: "r2", executedChecks: ["unit green"], inspectedEvidence: [], substitutePass: false, claimedOriginalCoverage: true }),
      { bound: true, reportedAs: "original" },
    );
    assert.throws(() => checkVerdictBinding({ revision: "", executedChecks: ["x"], inspectedEvidence: [], substitutePass: false, claimedOriginalCoverage: true }));
    assert.throws(() => checkVerdictBinding({ revision: "r2", executedChecks: [], inspectedEvidence: [], substitutePass: false, claimedOriginalCoverage: true }));
  });

  it("an easier replacement pass reports as substitute, never original coverage", () => {
    assert.deepEqual(
      checkVerdictBinding({ revision: "r2", executedChecks: ["easy pass"], inspectedEvidence: [], substitutePass: true, claimedOriginalCoverage: false }),
      { bound: true, reportedAs: "substitute" },
    );
    assert.throws(() => checkVerdictBinding({ revision: "r2", executedChecks: ["easy pass"], inspectedEvidence: [], substitutePass: true, claimedOriginalCoverage: true }));
  });
});

describe("F3-SD-10 exceptions-noted completion; F3-SD-11 never-waive list", () => {
  it("scoped acceptance closes as accepted-with-exceptions, never a clean pass", () => {
    const out = acceptResidualRisk({ scope: "writer task", residualRisks: ["flaky net"], exceptions: ["retry uncovered"], featureClosureClaimed: false, blockersOpen: true, acceptanceRecorded: true });
    assert.equal((out as { closed: string }).closed, "accepted-with-exceptions");
  });

  it("without acceptance blockers stay blockers; a task waiver never closes the feature", () => {
    assert.deepEqual(
      acceptResidualRisk({ scope: "t", residualRisks: [], exceptions: [], featureClosureClaimed: false, blockersOpen: true, acceptanceRecorded: false }),
      { blocked: true, reason: "blockers remain blockers without recorded acceptance (F3-SD-10)" },
    );
    const feature = acceptResidualRisk({ scope: "t", residualRisks: ["r"], exceptions: ["e"], featureClosureClaimed: true, blockersOpen: true, acceptanceRecorded: true });
    assert.equal((feature as { blocked: boolean }).blocked, true);
  });

  it("no waiver authorizes the fixed-authority bypass list", () => {
    for (const kind of NEVER_WAIVE) {
      assert.throws(() => checkWaiverScope({ waivedKinds: [kind] }));
    }
    assert.deepEqual(checkWaiverScope({ waivedKinds: ["deadline-slip"] }), { valid: true });
    assert.throws(() => checkWaiverScope({ waivedKinds: [], permissionChange: { provenance: "", change: "grant", scope: "s", duration: "d" } }));
    assert.deepEqual(
      checkWaiverScope({ waivedKinds: [], permissionChange: { provenance: "user word", change: "grant", scope: "s", duration: "d" } }),
      { valid: true },
    );
  });
});

describe("F3-SD-12 cross-holds: roles, store, budgets, context requests, pause limits", () => {
  const holds = {
    dispatcherAuthorsWriterPersistsExpertReviews: true, beadsMutationDispatcherOnly: true,
    revisionRefsPresent: true, budgetResetClaimed: false,
    integrationRescueOfExhaustedTask: false, contextExpansionRecorded: true,
    staleVerdictsOrphaned: true, contextBudgetResetClaimed: false,
    contextPermissionWidenClaimed: false, pausePromisesRollback: false,
  };
  it("settled holds restate clean", () => {
    assert.deepEqual(checkCrossHolds(holds), { hold: true });
  });

  it("budget resets, integration rescues, rollback promises, and seat overreach violate", () => {
    assert.throws(() => checkCrossHolds({ ...holds, budgetResetClaimed: true }));
    assert.throws(() => checkCrossHolds({ ...holds, integrationRescueOfExhaustedTask: true }));
    assert.throws(() => checkCrossHolds({ ...holds, pausePromisesRollback: true }));
    assert.throws(() => checkCrossHolds({ ...holds, beadsMutationDispatcherOnly: false }));
  });

  it("the F1-AR-14 context-request hold: expansion recorded, stale verdicts orphaned, no reset, no widen", () => {
    assert.throws(() => checkCrossHolds({ ...holds, contextExpansionRecorded: false }));
    assert.throws(() => checkCrossHolds({ ...holds, staleVerdictsOrphaned: false }));
    assert.throws(() => checkCrossHolds({ ...holds, contextBudgetResetClaimed: true }));
    assert.throws(() => checkCrossHolds({ ...holds, contextPermissionWidenClaimed: true }));
  });
});

describe("F3 records: compact, standard, heavy — Beads sole tracker", () => {
  const standard = {
    revision: "spec-r3", requirements: "req", plan: "plan", approvalRef: "appr-1",
    consequentialChoices: [] as string[], beadsLink: "bd-9", tasksMdEntry: false,
  };
  it("standard and heavy records check shape with Beads links, no parallel tracker", () => {
    assert.deepEqual(checkStandardRecord(standard), { present: true });
    assert.throws(() => checkStandardRecord({ ...standard, approvalRef: "" }));
    assert.throws(() => checkStandardRecord({ ...standard, tasksMdEntry: true }));
    assert.deepEqual(checkHeavyRecord({ ...standard, consultRefs: ["expert-1"], councilVerdictRef: "council-1" }), { present: true });
    assert.throws(() => checkHeavyRecord({ ...standard, consultRefs: [], councilVerdictRef: "council-1" }));
    assert.throws(() => checkHeavyRecord({ ...standard, consultRefs: ["expert-1"], councilVerdictRef: "" }));
  });

  it("the compact shape stays available through the workflow surface", () => {
    assert.throws(() => checkCompactRecord({ revision: "", intent: "", boundaries: "", acceptance: "", tinyJustification: "", beadsLink: "", tasksMdEntry: false }));
  });
});

describe("F3 tier-review defaults with the council sink from src/council/", () => {
  it("tiny takes the Dispatcher's own verification, no council", () => {
    assert.deepEqual(routeTier("tiny"), { tier: "tiny", pipeline: "compact", review: "dispatcher-self" });
    assert.deepEqual(routeTierReview("tiny", { output: "x", caseId: "c", promotion: "proposed", kind: "routine" }), { verification: "dispatcher-self", tier: "tiny" });
  });

  it("the review kind stays F16-keyed: heavy composes designated, standard and tiny keep routine", () => {
    assert.equal(composeReviewKindForTier("heavy"), "designated");
    assert.equal(composeReviewKindForTier("standard"), "routine");
    assert.equal(composeReviewKindForTier("tiny"), "routine");
  });

  it("standard takes the review gate without the council", () => {
    assert.deepEqual(routeTier("standard"), { tier: "standard", pipeline: "envelope-review", review: "review-gate" });
    const out = routeTierReview("standard", { output: "I will check the file next.", caseId: "s", promotion: "proposed", kind: composeReviewKindForTier("standard") });
    assert.equal(out.verification, "review-gate");
  });

  it("heavy convenes the council MANDATORY with the sink injected", () => {
    assert.deepEqual(routeTier("heavy"), { tier: "heavy", pipeline: "deep-council", review: "council-mandatory" });
    const sink = buildCouncilSink(({ caseId }) => ({ convened: true, caseId }));
    const out = routeTierReview("heavy", { output: "I will check the file next.", caseId: "h", promotion: "proposed", kind: composeReviewKindForTier("heavy") }, sink);
    assert.equal(out.verification, "council");
    assert.equal((out as { gate: { routedTo: string } }).gate.routedTo, "council");
  });

  it("heavy without a live lens run records the CANDIDATE fallback with disclosure", () => {
    const sink = buildCouncilSink();
    const out = routeTierReview("heavy", { output: "I will check the file next.", caseId: "h2", promotion: "proposed", kind: composeReviewKindForTier("heavy") }, sink);
    assert.equal((out as { gate: { council: { convened: boolean } } }).gate.council.convened, false);
    assert.match((out as { disclosure: string }).disclosure, /CANDIDATE/);
    assert.match((out as { disclosure: string }).disclosure, /never hard-pinned/);
  });
});

describe("F3 delegate path: the authority gates fire before spawn", () => {
  const REPORT = "STATUS: done\nCHANGES: none\nVERIFIED: file bytes\nGAPS: none";
  function fakeRunner(): SpawnRunner {
    return {
      start() {
        return { pid: 1, killed: false, wait: () => Promise.resolve({ code: 0, out: REPORT, err: "" }), kill() {} };
      },
    };
  }
  function req(over: Record<string, unknown> = {}) {
    return {
      envelope: {
        taskId: "t1", seat: "writer" as const, objective: "implement", touchSet: "src/a.ts",
        requirements: "r", evidence: "e", omissions: "o", constraints: "c",
        returnContract: "", repairCycle: 0, specRevision: "dispatch-spec rev pending",
      },
      cwd: "/tmp",
      ...over,
    };
  }

  it("a standard task without approval parks before spawn (SD-01 plan-gate fires)", async () => {
    const text = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: { tier: "standard", approval: null, compact: null, impact: null, waiverKinds: [] },
    }));
    assert.match(text, /not launched/);
    assert.match(text, /F3-SD-01/);
  });

  it("an approved standard task spawns; a tiny task with its compact record spawns", async () => {
    const ok = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: { tier: "standard", approval: approval(), compact: null, impact: null, waiverKinds: [] },
    }));
    assert.match(ok, /returned report/);
    const tiny = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: {
        tier: "tiny", approval: null,
        compact: {
          revision: "spec-r3", intent: "rename one flag", boundaries: "touches src/a.ts only",
          acceptance: "unit test green", beadsLink: "bd-7a",
          tinyJustification: "bounded-touch-set single file; explicit-transformation rename; reversibility revert-clean; deterministic-verification unit test",
          tasksMdEntry: false,
        },
        impact: null, waiverKinds: [],
      },
    }));
    assert.match(tiny, /returned report/);
  });

  it("a fixed-authority waiver parks the dispatch (SD-11)", async () => {
    const text = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: { tier: "standard", approval: approval(), compact: null, impact: null, waiverKinds: ["validation-bypass"] },
    }));
    assert.match(text, /not launched/);
    assert.match(text, /F3-SD-11/);
  });

  it("the legacy path without workflow context refuses fail-closed (no bypass)", async () => {
    const text = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req());
    assert.match(text, /not launched/);
    assert.match(text, /no workflow context/);
  });

  it("an approved heavy task spawns and routes designated through the live council sink", async () => {
    const text = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: { tier: "heavy", approval: approval(), compact: null, impact: null, waiverKinds: [] },
    }));
    assert.match(text, /returned report/);
    assert.match(text, /review: council/);
    assert.match(text, /CANDIDATE/);
  });

  it("the live seam reviews standard through the gate and tiny through dispatcher-self", async () => {
    const standard = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: { tier: "standard", approval: approval(), compact: null, impact: null, waiverKinds: [] },
    }));
    assert.match(standard, /review: review-gate/);
    const tiny = await runDelegate(fakeRunner(), createDelegateLedger(), new Map(), req({
      workflow: {
        tier: "tiny", approval: null,
        compact: {
          revision: "spec-r3", intent: "rename one flag", boundaries: "touches src/a.ts only",
          acceptance: "unit test green", beadsLink: "bd-7a",
          tinyJustification: "bounded-touch-set single file; explicit-transformation rename; reversibility revert-clean; deterministic-verification unit test",
          tasksMdEntry: false,
        },
        impact: null, waiverKinds: [],
      },
    }));
    assert.match(tiny, /review: dispatcher-self/);
  });

  it("dispatch_task requires the tier and plausible signals, then passes the workflow live", async () => {
    function ctx(): ExtensionContext {
      return { mode: "tui", cwd: "/tmp", hasUI: false, sessionManager: { getSessionFile: () => "/home/u/.pi/agent/sessions/x.jsonl" } } as unknown as ExtensionContext;
    }
    async function runToolParams(params: unknown): Promise<{ text: string; calls: number }> {
      const started: unknown[] = [];
      const runner: SpawnRunner = {
        start() {
          started.push(1);
          return { pid: 1, killed: false, wait: () => Promise.resolve({ code: 0, out: REPORT, err: "" }), kill() {} };
        },
      };
      const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map() });
      const exec = tool.execute as (...a: unknown[]) => Promise<{ content: Array<{ text: string }> }>;
      const res = await exec("t", params, undefined, undefined, ctx());
      return { text: res.content[0]?.text ?? "", calls: started.length };
    }
    const base = { seat: "writer", taskId: "t1", objective: "implement" };
    const noTier = await runToolParams(base);
    assert.match(noTier.text, /tier tiny\|standard\|heavy required/);
    assert.equal(noTier.calls, 0);
    const downgrade = await runToolParams({ ...base, tier: "tiny", ambiguous: true });
    assert.match(downgrade.text, /never tiny/);
    assert.equal(downgrade.calls, 0);
    const noApproval = await runToolParams({ ...base, tier: "standard" });
    assert.match(noApproval.text, /not launched/);
    assert.match(noApproval.text, /F3-SD-01/);
    assert.equal(noApproval.calls, 0);
    const tinyNoCompact = await runToolParams({ ...base, tier: "tiny" });
    assert.match(tinyNoCompact.text, /compact revision-bound record/);
    assert.equal(tinyNoCompact.calls, 0);
    const toolApproval = {
      requirementsRevision: "req-r2", planRevision: "plan-r1", requirementsText: "r",
      executionPlan: "p", expertCoversRequirements: true, expertCoversPlan: true,
      consequentialChoicesSurfaced: true,
    };
    const badRecord = await runToolParams({ ...base, tier: "standard", approval: toolApproval, recordApprovalRef: "appr-1" });
    assert.match(badRecord.text, /not launched/);
    assert.match(badRecord.text, /beads-link/);
    assert.equal(badRecord.calls, 0);
    const good = await runToolParams({
      ...base, tier: "standard", approval: toolApproval,
      recordApprovalRef: "appr-1", recordBeadsLink: "bd-9",
    });
    assert.match(good.text, /returned report/);
    assert.match(good.text, /review: review-gate/);
    assert.equal(good.calls, 1);
  });

  it("authorizeDispatch joins approval, continuation, and waiver bar", () => {
    assert.deepEqual(authorizeDispatch({ tier: "standard", approval: approval(), compact: null, impact: null, waiverKinds: [] }), { proceed: true });
    assert.throws(() => authorizeDispatch({ tier: "standard", approval: null, compact: null, impact: null, waiverKinds: [] }));
  });
});
