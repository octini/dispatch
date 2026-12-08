// dispatch-4sk STAGE C: verdict/acceptance wiring (F3-SD-09/10/11/12) + the
// Stage B re-review advisory + the coverage notes.
//
// Authority: .tgo/dispatch-f3/digest.md via .tgo/dispatch-4sk/progress.md
// Stage C scope. No lifecycle redesign, no deploy. Pi-era src/ untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import {
  CouncilRegistry,
  validateEvidenceEnumeration,
  validateSubstituteOf,
  type CouncilRunRecord,
  type EvidenceEnumeration,
  type LensReturn,
} from "../v2/review.js";
import {
  SddRegistry,
  validateImpactCheckRecord,
  validateWaiverAuthority,
  type ImpactCheckRecord,
  type MaterialityInput,
  type WaiverRequest,
} from "../v2/sdd.js";
import { DelegationRegistry } from "../v2/delegation.js";
import {
  BeadOperationLedger,
  authorizeCompletionDeclaration,
  type CompletionEvidence,
} from "../v2/beads.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolEditor,
} from "../v2/tools.js";

const T0 = "2026-12-05T00:00:00Z";
const T1 = "2026-12-05T01:00:00Z";
const T2 = "2026-12-05T02:00:00Z";

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const EMPTY_ENUM: EvidenceEnumeration = { executedChecks: [], inspectedEvidence: [] };
const FULL_ENUM: EvidenceEnumeration = {
  executedChecks: [
    { kind: "machine", ref: "suite-42" },
    { kind: "model", ref: "expert-verdict-e7" },
  ],
  inspectedEvidence: [{ kind: "user", ref: "acceptance-acc-1" }],
};

function returns(vote: "pass" | "block" = "pass"): readonly LensReturn[] {
  return [
    { lens: "risk", vote, findings: [] },
    { lens: "quality", vote, findings: [] },
    { lens: "structure", vote, findings: [] },
  ];
}

function run(overrides: Partial<CouncilRunRecord> & { caseId: string }): CouncilRunRecord {
  return {
    artifactRevision: "r1",
    trigger: "designated",
    packet: {
      caseId: overrides.caseId,
      artifactRevision: "r1",
      frozen: true,
      hasRawTranscript: false,
      truncated: false,
      claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
    },
    returns: returns(),
    verdict: { verdict: "pass", reason: "COUNCIL-MAJORITY-PASS", dissent: undefined, findings: [] },
    recordedBy: "dispatcher",
    evidenceEnumeration: { ...EMPTY_ENUM },
    ...overrides,
  };
}

describe("dispatch-4sk STAGE C F3-SD-09 kernel: the enumeration binds the verdict", () => {
  it("a verdict record without the enumeration refuses at record time", () => {
    const registry = new CouncilRegistry();
    const { evidenceEnumeration: _dropped, ...bare } = run({ caseId: "c-9" });
    assert.deepEqual(
      registry.recordRun(bare as unknown as CouncilRunRecord),
      { recorded: false, reason: "COUNCIL-EVIDENCE-MISSING" },
    );
    assert.equal(registry.authorityFor("c-9", "r1"), undefined);
    assert.deepEqual(validateEvidenceEnumeration(undefined), ["COUNCIL-EVIDENCE-MISSING"]);
  });

  it("malformed entries refuse; empty arrays record (nothing executed)", () => {
    assert.deepEqual(
      validateEvidenceEnumeration({ executedChecks: [{ kind: "oracle", ref: "x" }], inspectedEvidence: [] }),
      ["COUNCIL-EVIDENCE-BAD"],
    );
    assert.deepEqual(
      validateEvidenceEnumeration({ executedChecks: [{ kind: "machine", ref: "" }], inspectedEvidence: [] }),
      ["COUNCIL-EVIDENCE-BAD"],
    );
    assert.deepEqual(
      validateEvidenceEnumeration({ executedChecks: "suite-42", inspectedEvidence: [] }),
      ["COUNCIL-EVIDENCE-MISSING"],
    );
    const registry = new CouncilRegistry();
    assert.deepEqual(registry.recordRun(run({ caseId: "c-empty" })), {
      recorded: true,
      reason: "COUNCIL-RECORDED",
    });
    assert.deepEqual(registry.authorityFor("c-empty", "r1")?.evidenceEnumeration, EMPTY_ENUM);
  });

  it("machine/model/user are separate kinds — no kind stands in for another", () => {
    assert.deepEqual(validateEvidenceEnumeration(FULL_ENUM), []);
    const kinds = FULL_ENUM.executedChecks.map((e) => e.kind).concat(
      FULL_ENUM.inspectedEvidence.map((e) => e.kind),
    );
    assert.deepEqual([...kinds].sort(), ["machine", "model", "user"]);
    const registry = new CouncilRegistry();
    assert.equal(
      registry.recordRun(run({ caseId: "c-kinds", evidenceEnumeration: FULL_ENUM })).recorded,
      true,
    );
    assert.deepEqual(registry.authorityFor("c-kinds", "r1")?.evidenceEnumeration, FULL_ENUM);
  });
});

describe("dispatch-4sk STAGE C F3-SD-09 kernel: substitute labelling limits authority", () => {
  it("a substitute pass records as substitute ONLY — it never satisfies the original", () => {
    const registry = new CouncilRegistry();
    assert.equal(registry.recordRun(run({ caseId: "c-orig" })).recorded, true);
    assert.deepEqual(
      registry.recordRun(
        run({
          caseId: "c-orig",
          artifactRevision: "r1-sub",
          packet: {
            caseId: "c-orig",
            artifactRevision: "r1-sub",
            frozen: true,
            hasRawTranscript: false,
            truncated: false,
            claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
          },
          substituteOf: { caseId: "c-orig", revision: "r1" },
        }),
      ),
      { recorded: true, reason: "COUNCIL-RECORDED" },
    );
    // The original revision still carries the ORIGINAL verdict, unlabeled.
    assert.equal(registry.authorityFor("c-orig", "r1")?.substituteOf, undefined);
    // The substitute verdict's authority lives at the substitute revision only.
    assert.deepEqual(registry.authorityFor("c-orig", "r1-sub")?.substituteOf, {
      caseId: "c-orig",
      revision: "r1",
    });
  });

  it("malformed and self-referential substitute labels refuse", () => {
    assert.deepEqual(validateSubstituteOf(undefined), []);
    assert.deepEqual(validateSubstituteOf({ caseId: "c-1" }), ["COUNCIL-SUBSTITUTE-BAD"]);
    assert.deepEqual(validateSubstituteOf(null), ["COUNCIL-SUBSTITUTE-BAD"]);
    const registry = new CouncilRegistry();
    assert.deepEqual(
      registry.recordRun(run({ caseId: "c-self", substituteOf: { caseId: "c-self", revision: "r1" } })),
      { recorded: false, reason: "COUNCIL-SUBSTITUTE-SELF" },
    );
    assert.deepEqual(
      registry.recordRun(
        run({ caseId: "c-bad", substituteOf: { caseId: "c-bad", revision: "" } }),
      ),
      { recorded: false, reason: "COUNCIL-SUBSTITUTE-BAD" },
    );
  });

  it("snapshots preserve the enumeration and the label; legacy verdicts load empty", () => {
    const registry = new CouncilRegistry();
    assert.equal(
      registry.recordRun(
        run({
          caseId: "c-snap",
          artifactRevision: "r2",
          packet: {
            caseId: "c-snap",
            artifactRevision: "r2",
            frozen: true,
            hasRawTranscript: false,
            truncated: false,
            claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
          },
          evidenceEnumeration: FULL_ENUM,
          substituteOf: { caseId: "c-snap", revision: "r1" },
        }),
      ).recorded,
      true,
    );
    const revived = new CouncilRegistry();
    revived.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.deepEqual(revived.authorityFor("c-snap", "r2")?.evidenceEnumeration, FULL_ENUM);
    assert.deepEqual(revived.authorityFor("c-snap", "r2")?.substituteOf, {
      caseId: "c-snap",
      revision: "r1",
    });
    // Legacy (pre-Stage-C) verdicts carry no enumeration — tolerated as empty.
    const legacy = new CouncilRegistry();
    legacy.restore({
      version: 1,
      verdicts: [{ caseId: "c-old", artifactRevision: "r0", verdict: "pass", dissent: undefined }],
    } as unknown as ReturnType<CouncilRegistry["snapshot"]>);
    assert.equal(legacy.authorityFor("c-old", "r0")?.verdict, "pass");
    assert.deepEqual(legacy.authorityFor("c-old", "r0")?.evidenceEnumeration, EMPTY_ENUM);
  });
});

function reviewDefs(council: CouncilRegistry | undefined): DispatchToolDefinition[] {
  const defs: DispatchToolDefinition[] = [];
  const editor: DispatchToolEditor = {
    add(def: DispatchToolDefinition): void {
      defs.push(def);
    },
  };
  registerDispatchTools(editor, { council });
  return defs;
}

async function runReview(
  defs: DispatchToolDefinition[],
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const found = defs.find((d) => d.name === "review");
  assert.ok(found !== undefined, "dispatch_review registered");
  const out = await found.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
  return JSON.parse(out.content) as Record<string, unknown>;
}

function toolRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    caseId: "c-tool",
    artifactRevision: "r1",
    trigger: "designated",
    packet: {
      caseId: "c-tool",
      artifactRevision: "r1",
      frozen: true,
      hasRawTranscript: false,
      truncated: false,
      claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
    },
    returns: [
      { lens: "risk", vote: "pass", findings: [] },
      { lens: "quality", vote: "pass", findings: [] },
      { lens: "structure", vote: "pass", findings: [] },
    ],
    verdict: { verdict: "pass", reason: "COUNCIL-MAJORITY-PASS", findings: [] },
    ...overrides,
  };
}

describe("dispatch-4sk STAGE C F3-SD-09 tool: the schema carries the fields", () => {
  it("a run without the enumeration refuses at the boundary; with it records", async () => {
    const council = new CouncilRegistry();
    const defs = reviewDefs(council);
    const bare = await runReview(defs, { run: toolRun() });
    assert.equal(bare["reason"], "COUNCIL-BAD-REQUEST");
    assert.equal(council.authorityFor("c-tool", "r1"), undefined);
    const recorded = await runReview(defs, { run: toolRun({ evidenceEnumeration: FULL_ENUM }) });
    assert.equal((recorded["recorded"] as { reason: string }).reason, "COUNCIL-RECORDED");
    assert.deepEqual(council.authorityFor("c-tool", "r1")?.evidenceEnumeration, FULL_ENUM);
  });

  it("a malformed enumeration refuses; a substitute label records through", async () => {
    const council = new CouncilRegistry();
    const defs = reviewDefs(council);
    const bad = await runReview(
      defs,
      { run: toolRun({ evidenceEnumeration: { executedChecks: [{ kind: "oracle", ref: "x" }], inspectedEvidence: [] } }) },
    );
    assert.equal(bad["reason"], "COUNCIL-BAD-REQUEST");
    assert.equal(council.authorityFor("c-tool", "r1"), undefined);
    const sub = await runReview(
      defs,
      {
        run: toolRun({
          artifactRevision: "r1-sub",
          evidenceEnumeration: EMPTY_ENUM,
          substituteOf: { caseId: "c-tool", revision: "r1" },
        }),
      },
    );
    assert.equal((sub["recorded"] as { reason: string }).reason, "COUNCIL-RECORDED");
    assert.deepEqual(council.authorityFor("c-tool", "r1-sub")?.substituteOf, {
      caseId: "c-tool",
      revision: "r1",
    });
  });

  it("the schema requires the enumeration and documents substitute + waiver", () => {
    const schema = reviewDefs(new CouncilRegistry()).find((d) => d.name === "review")?.input as {
      properties?: { run?: { required?: unknown; properties?: Record<string, unknown> } };
    };
    const runSchema = schema.properties?.["run"];
    assert.ok(Array.isArray(runSchema?.required), "run schema carries required");
    assert.ok(
      (runSchema?.required as string[]).includes("evidenceEnumeration"),
      "run schema requires evidenceEnumeration",
    );
    assert.ok(runSchema?.properties?.["evidenceEnumeration"] !== undefined, "enumeration shape present");
    assert.ok(runSchema?.properties?.["substituteOf"] !== undefined, "substitute shape present");
    assert.ok(runSchema?.properties?.["waiver"] !== undefined, "waiver shape present");
  });
});

const FULL_EVIDENCE: CompletionEvidence = {
  requiredChecksPassed: true,
  coveringReviewHeld: true,
  approvalValid: true,
  manualCloseOnly: false,
};

function acceptanceSdd(): SddRegistry {
  const sdd = new SddRegistry();
  assert.equal(
    sdd.recordAcceptance({
      id: "acc-task",
      scope: "task",
      residualRisks: ["timing risk on task-1"],
      exceptions: ["blocker-a", "blocker-b"],
      acceptedBy: { kind: "user-direct" },
      recordedAt: T0,
    }).recorded,
    true,
  );
  assert.equal(
    sdd.recordAcceptance({
      id: "acc-feature",
      scope: "feature",
      residualRisks: ["feature-wide rollout risk"],
      exceptions: ["blocker-a", "blocker-b"],
      acceptedBy: { kind: "explicit-instruction", provenance: "user: take the risk" },
      recordedAt: T0,
    }).recorded,
    true,
  );
  return sdd;
}

describe("dispatch-4sk STAGE C F3-SD-10: accepted-with-exceptions wiring", () => {
  it("blockers + a covering task-scoped acceptance allow; clean evidence still allows", () => {
    const sdd = acceptanceSdd();
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "task", openBlockers: ["blocker-a", "blocker-b"], acceptanceId: "acc-task" },
        sdd,
      ),
      { allowed: true, reason: "BEADS-COMPLETION-ACCEPTED" },
    );
    assert.deepEqual(authorizeCompletionDeclaration(FULL_EVIDENCE), {
      allowed: true,
      reason: "BEADS-COMPLETION-OK",
    });
  });

  it("a feature-scoped acceptance on a task completion refuses (task waiver never feature waiver)", () => {
    const sdd = acceptanceSdd();
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "task", openBlockers: ["blocker-a"], acceptanceId: "acc-feature" },
        sdd,
      ),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "feature", openBlockers: ["blocker-a"], acceptanceId: "acc-task" },
        sdd,
      ),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
    // Feature scope covers feature declarations.
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "feature", openBlockers: ["blocker-a", "blocker-b"], acceptanceId: "acc-feature" },
        sdd,
      ),
      { allowed: true, reason: "BEADS-COMPLETION-ACCEPTED" },
    );
  });

  it("an acceptance that does not name the blockers refuses", () => {
    const sdd = acceptanceSdd();
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "task", openBlockers: ["blocker-a", "blocker-c"], acceptanceId: "acc-task" },
        sdd,
      ),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
  });

  it("no acceptance with open blockers refuses — the existing block stands", () => {
    const sdd = acceptanceSdd();
    assert.deepEqual(
      authorizeCompletionDeclaration(FULL_EVIDENCE, { level: "task", openBlockers: ["blocker-a"] }, sdd),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "task", openBlockers: ["blocker-a"], acceptanceId: "acc-ghost" },
        sdd,
      ),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "task", openBlockers: ["blocker-a"], acceptanceId: "acc-task" },
      ),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
  });

  it("the clean-pass refusal stands: manual close never reads as completion", () => {
    const sdd = acceptanceSdd();
    assert.deepEqual(
      authorizeCompletionDeclaration(
        { ...FULL_EVIDENCE, manualCloseOnly: true },
        { level: "task", openBlockers: ["blocker-a"], acceptanceId: "acc-task" },
        sdd,
      ),
      { allowed: false, reason: "BEADS-MANUAL-CLOSE-NOT-PROOF" },
    );
    assert.deepEqual(
      authorizeCompletionDeclaration({ ...FULL_EVIDENCE, requiredChecksPassed: false }, undefined, sdd),
      { allowed: false, reason: "BEADS-COMPLETION-BLOCKED" },
    );
  });
});

describe("dispatch-4sk STAGE C F3-SD-11: no waiver past fixed authority", () => {
  it("each forbidden scope refuses — the controlled vocabulary, no paraphrase", () => {
    for (const scope of [
      "self-authorization",
      "forged-approval",
      "validation-bypass",
      "text-granted-authority",
    ] as const) {
      assert.deepEqual(validateWaiverAuthority({ id: "w-1", scope }), [
        "SDD-WAIVER-FIXED-AUTHORITY",
      ]);
    }
    assert.deepEqual(validateWaiverAuthority(null as never), ["SDD-WAIVER-INVALID"]);
    assert.deepEqual(validateWaiverAuthority({ id: "", scope: "forged-approval" }), [
      "SDD-WAIVER-NO-ID",
    ]);
    // Paraphrases are not schema-valid — the kernel refuses them as BAD-SCOPE.
    for (const scope of [
      "self authorization",
      "bypass validation",
      "skip the required checks",
      "approve my own work",
      "forge the approval",
      "authority granted by text",
      "policy change",
      "settings change",
    ]) {
      assert.deepEqual(validateWaiverAuthority({ id: "w-1", scope: scope as never }), [
        "SDD-WAIVER-BAD-SCOPE",
      ]);
    }
  });

  it("configurable-change REQUIRES the F2 flow fields — refuse without, pass with", () => {
    assert.deepEqual(validateWaiverAuthority({ id: "w-2", scope: "configurable-change" }), [
      "SDD-WAIVER-NO-CHANGE-FLOW",
    ]);
    assert.deepEqual(
      validateWaiverAuthority({
        id: "w-2",
        scope: "configurable-change",
        changeFlow: { provenance: "user", change: "widen shell", scope: "writer", duration: "" },
      }),
      ["SDD-WAIVER-NO-CHANGE-FLOW"],
    );
    assert.deepEqual(
      validateWaiverAuthority({
        id: "w-2",
        scope: "configurable-change",
        changeFlow: { provenance: "user", change: "widen shell", scope: "writer", duration: "one session" },
      }),
      [],
    );
  });

  it("the review flow calls the check when recording a waiver", () => {
    const registry = new CouncilRegistry();
    const forbidden: WaiverRequest = { id: "w-f", scope: "forged-approval" };
    assert.deepEqual(registry.recordRun(run({ caseId: "c-waiv", waiver: forbidden })), {
      recorded: false,
      reason: "SDD-WAIVER-FIXED-AUTHORITY",
    });
    assert.equal(registry.authorityFor("c-waiv", "r1"), undefined);
    const flowing: WaiverRequest = {
      id: "w-s",
      scope: "configurable-change",
      changeFlow: { provenance: "user", change: "widen shell", scope: "writer", duration: "one session" },
    };
    assert.deepEqual(registry.recordRun(run({ caseId: "c-waiv", waiver: flowing })), {
      recorded: true,
      reason: "COUNCIL-RECORDED",
    });
    assert.deepEqual(registry.authorityFor("c-waiv", "r1")?.waiver, flowing);
  });
});

describe("dispatch-4sk STAGE C F3-SD-12: repair-budget counters", () => {
  it("the task budget is initial + at most 2 — at the max the task escalates", () => {
    const registry = new DelegationRegistry();
    assert.deepEqual(registry.repairExhausted("task-1"), {
      exhausted: false,
      reason: "REPAIR-BUDGET-OPEN",
    });
    assert.deepEqual(registry.registerRepair("task-1", 1), {
      allowed: true,
      repairsUsed: 1,
      reason: "REPAIR-BUDGET-OK",
    });
    assert.deepEqual(registry.registerRepair("task-1", 2), {
      allowed: true,
      repairsUsed: 2,
      reason: "REPAIR-BUDGET-OK",
    });
    assert.deepEqual(registry.repairExhausted("task-1"), {
      exhausted: true,
      reason: "REPAIR-EXHAUSTED",
    });
    assert.deepEqual(registry.registerRepair("task-1", 2), {
      allowed: false,
      repairsUsed: 2,
      reason: "REPAIR-BUDGET-EXHAUSTED",
    });
    assert.deepEqual(registry.registerRepair("task-1", 0), {
      allowed: false,
      repairsUsed: 2,
      reason: "REPAIR-BAD-CYCLE",
    });
  });

  it("no resets: skips, replays, and out-of-range cycles refuse", () => {
    const registry = new DelegationRegistry();
    assert.deepEqual(registry.registerRepair("task-1", 2).reason, "REPAIR-NO-RESET");
    assert.deepEqual(registry.registerRepair("task-1", 3).reason, "REPAIR-BAD-CYCLE");
    assert.equal(registry.registerRepair("task-1", 1).allowed, true);
    // Replaying the spent cycle refuses — counters only advance.
    assert.deepEqual(registry.registerRepair("task-1", 1), {
      allowed: false,
      repairsUsed: 1,
      reason: "REPAIR-NO-RESET",
    });
    assert.deepEqual(registry.registerRepair("task-1", 2), {
      allowed: true,
      repairsUsed: 2,
      reason: "REPAIR-BUDGET-OK",
    });
    // At the max, even a reset-shaped replay refuses as exhausted.
    assert.deepEqual(registry.registerRepair("task-1", 1).reason, "REPAIR-BUDGET-EXHAUSTED");
  });

  it("the integration budget is SEPARATE — its own initial + max 2", () => {
    const registry = new DelegationRegistry();
    assert.deepEqual(registry.registerIntegrationRepair("task-1", "finding-a"), {
      allowed: true,
      repairsUsed: 1,
      reason: "REPAIR-INTEGRATION-OK",
    });
    assert.deepEqual(registry.registerIntegrationRepair("task-1", "finding-b"), {
      allowed: true,
      repairsUsed: 2,
      reason: "REPAIR-INTEGRATION-OK",
    });
    assert.deepEqual(registry.registerIntegrationRepair("task-1", "finding-c"), {
      allowed: false,
      repairsUsed: 2,
      reason: "REPAIR-INTEGRATION-EXHAUSTED",
    });
    // The task's own budget is untouched by integration spend.
    assert.deepEqual(registry.registerRepair("task-1", 1), {
      allowed: true,
      repairsUsed: 1,
      reason: "REPAIR-BUDGET-OK",
    });
    assert.deepEqual(registry.registerIntegrationRepair("", "finding-a").reason, "REPAIR-BAD-FINDING");
    assert.deepEqual(registry.registerIntegrationRepair("task-1", "").reason, "REPAIR-BAD-FINDING");
  });

  it("the integration NEVER rescues an exhausted task", () => {
    const registry = new DelegationRegistry();
    assert.equal(registry.registerRepair("task-1", 1).allowed, true);
    assert.equal(registry.registerRepair("task-1", 2).allowed, true);
    assert.deepEqual(registry.registerIntegrationRepair("task-1", "finding-a"), {
      allowed: false,
      repairsUsed: 0,
      reason: "REPAIR-NO-RESCUE",
    });
    assert.deepEqual(registry.repairExhausted("task-1"), {
      exhausted: true,
      reason: "REPAIR-EXHAUSTED",
    });
  });

  it("counters persist/restore with the snapshot; legacy snapshots load empty", () => {
    const registry = new DelegationRegistry();
    assert.equal(registry.registerRepair("task-1", 1).allowed, true);
    assert.equal(registry.registerRepair("task-1", 2).allowed, true);
    assert.equal(registry.registerIntegrationRepair("task-2", "finding-a").allowed, true);
    const revived = new DelegationRegistry();
    revived.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.deepEqual(revived.repairExhausted("task-1"), {
      exhausted: true,
      reason: "REPAIR-EXHAUSTED",
    });
    assert.deepEqual(revived.registerIntegrationRepair("task-2", "finding-b"), {
      allowed: true,
      repairsUsed: 2,
      reason: "REPAIR-INTEGRATION-OK",
    });
    assert.deepEqual(revived.registerRepair("task-1", 2).reason, "REPAIR-BUDGET-EXHAUSTED");
    const legacy = new DelegationRegistry();
    legacy.restore({ version: 1, sessions: [], crashAttempts: {} });
    assert.deepEqual(legacy.repairExhausted("task-1"), {
      exhausted: false,
      reason: "REPAIR-BUDGET-OPEN",
    });
    assert.deepEqual(legacy.registerIntegrationRepair("task-1", "finding-a"), {
      allowed: true,
      repairsUsed: 1,
      reason: "REPAIR-INTEGRATION-OK",
    });
    assert.throws(
      () =>
        legacy.restore({
          version: 1,
          sessions: [],
          crashAttempts: {},
          repairCycles: { "task-1": -1 },
        }),
      /malformed delegation snapshot/,
    );
  });

  it("the adapter rank-merges the counters: higher count wins, exhausted wins", async (t) => {
    const ADAPTER_PATH: string = path.join(
      process.env.DISPATCH_LIVE_ROOT ?? path.join(os.homedir(), "opencode", "dispatch-live-244"),
      "deps/dispatch-adapter/index.js",
    );
    if (!existsSync(ADAPTER_PATH)) {
      t.skip(`deployed adapter absent at ${ADAPTER_PATH} — fresh clone without a live root; live probe rides as skip`);
      return;
    }
    const ADAPTER_URL: string = pathToFileURL(ADAPTER_PATH).href;
    const adapter = (await import(ADAPTER_URL)) as unknown as {
      mergeDelegationSnapshots: (
        mem: Record<string, unknown>,
        file: Record<string, unknown>,
      ) => { snapshot: Record<string, unknown>; gained: number };
    };
    const merge = adapter.mergeDelegationSnapshots;
    assert.equal(typeof merge, "function");
    const mem = {
      version: 1,
      sessions: [],
      crashAttempts: {},
      intents: [],
      repairCycles: { "task-1": 2 },
      integrationRepairs: { "task-1": { repairs: 2, findings: ["finding-a", "finding-b"] } },
    };
    const file = {
      version: 1,
      sessions: [],
      crashAttempts: {},
      intents: [],
      repairCycles: { "task-1": 1, "task-2": 1 },
      integrationRepairs: {
        "task-1": { repairs: 1, findings: ["finding-b", "finding-c"] },
        "task-2": { repairs: 1, findings: ["finding-x"] },
      },
    };
    const { snapshot, gained } = merge(mem, file);
    // Counter upgrades never count as gained ids.
    assert.equal(gained, 0);
    assert.deepEqual(snapshot["repairCycles"], { "task-1": 2, "task-2": 1 });
    assert.deepEqual(snapshot["integrationRepairs"], {
      "task-1": { repairs: 2, findings: ["finding-a", "finding-b", "finding-c"] },
      "task-2": { repairs: 1, findings: ["finding-x"] },
    });
    // The merged snapshot is valid evidence: it restores clean with counters intact.
    const revived = new DelegationRegistry();
    revived.restore(JSON.parse(JSON.stringify(snapshot)) as never);
    assert.deepEqual(revived.repairExhausted("task-1"), {
      exhausted: true,
      reason: "REPAIR-EXHAUSTED",
    });
    assert.deepEqual(revived.registerRepair("task-2", 1).reason, "REPAIR-NO-RESET");
    // The reverse direction upgrades memory from the file; junk never throws.
    const up = merge(
      { version: 1, sessions: [], crashAttempts: {}, intents: [] },
      { version: 1, sessions: [], repairCycles: { "task-9": 2 }, integrationRepairs: null },
    );
    assert.deepEqual(up.snapshot["repairCycles"], { "task-9": 2 });
    const junk = merge(null as never, { version: 1, repairCycles: { "task-9": "many" } });
    assert.deepEqual(junk.snapshot["repairCycles"], {});
  });
});

const MAT_CHANGED: MaterialityInput = {
  outcome: "changed",
  scope: "unchanged",
  acceptance: "unchanged",
  consequences: "unchanged",
};

function impact(overrides: Partial<ImpactCheckRecord> = {}): ImpactCheckRecord {
  return {
    id: "imp-1",
    changedRevision: "rev-7",
    affectedBranches: ["writer/task-1"],
    perItemNeed: [{ branch: "writer/task-1", need: "material" }],
    outcome: "renewed approval recorded",
    recordedAt: T1,
    ...overrides,
  };
}

describe("dispatch-4sk STAGE C advisory: recordedAt is ISO at the method level", () => {
  it("garbage recordedAt refuses at recordImpactCheck, not in the validator", () => {
    const registry = new SddRegistry();
    assert.deepEqual(registry.recordImpactCheck(impact({ recordedAt: "tomorrow" })), {
      recorded: false,
      reason: "SDD-IMPACT-BAD-TIME",
    });
    // The validator stays nonEmpty-only — legacy restore semantics stable.
    assert.ok(!validateImpactCheckRecord(impact({ recordedAt: "tomorrow" })).includes(
      "SDD-IMPACT-BAD-TIME",
    ));
    assert.ok(validateImpactCheckRecord(impact({ recordedAt: "" })).includes("SDD-IMPACT-NO-TIMESTAMP"));
    assert.equal(registry.getImpactCheck("imp-1"), undefined);
    assert.equal(registry.recordImpactCheck(impact()).recorded, true);
  });

  it("the promotion comparison is safe: only an ISO check at/after promotion lifts", () => {
    const registry = new SddRegistry();
    assert.equal(
      registry.recordCompact({
        id: "compact-1",
        intent: "rename one local",
        boundaries: "single file",
        acceptance: "tsc clean",
        tinyEligibility: {
          boundedTouchSet: true,
          explicitTransformation: true,
          reversibility: true,
          deterministicVerification: true,
        },
        specRevision: "rev-7",
        recordedAt: T0,
      }).recorded,
      true,
    );
    assert.equal(registry.promoteCompact("compact-1", MAT_CHANGED, "fuller plan", T1).promoted, true);
    // An earlier ISO check does not lift the block.
    assert.equal(
      registry.recordImpactCheck({ ...impact(), id: "imp-early", recordedAt: T0 }).recorded,
      true,
    );
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: true,
      reason: "SDD-PROMOTE-BLOCKED",
    });
    // An ISO check at/after the promotion lifts it.
    assert.equal(
      registry.recordImpactCheck({ ...impact(), id: "imp-late", recordedAt: T1 }).recorded,
      true,
    );
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: false,
      reason: "SDD-PROMOTE-REVIEWED",
    });
  });

  it("legacy free-text recordedAt loaded via restore never lifts the block", () => {
    const registry = new SddRegistry();
    registry.restore({
      version: 1,
      deviations: [],
      parks: [],
      conflicts: [],
      impactChecks: [{ ...impact(), id: "imp-legacy", recordedAt: "tomorrow" }],
      acceptances: [],
      pointers: [],
      compacts: [
        {
          id: "compact-1",
          intent: "rename one local",
          boundaries: "single file",
          acceptance: "tsc clean",
          tinyEligibility: {
            boundedTouchSet: true,
            explicitTransformation: true,
            reversibility: true,
            deterministicVerification: true,
          },
          specRevision: "rev-7",
          recordedAt: T0,
          promotion: { fullerRequirement: "fuller plan", promotedAt: T1 },
        },
      ],
    });
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: true,
      reason: "SDD-PROMOTE-BLOCKED",
    });
  });
});

function sddDefs(sdd: SddRegistry | undefined): DispatchToolDefinition[] {
  const defs: DispatchToolDefinition[] = [];
  const editor: DispatchToolEditor = {
    add(def: DispatchToolDefinition): void {
      defs.push(def);
    },
  };
  registerDispatchTools(editor, { sdd });
  return defs;
}

async function runSdd(
  defs: DispatchToolDefinition[],
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const found = defs.find((d) => d.name === "sdd");
  assert.ok(found !== undefined, "dispatch_sdd registered");
  const out = await found.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
  return JSON.parse(out.content) as Record<string, unknown>;
}

function mechParkReg(): SddRegistry {
  const registry = new SddRegistry();
  assert.equal(
    registry.parkBranch({
      id: "park-mech",
      affectedBranch: "writer/task-1",
      parkPoint: "rerun the flaky test once",
      whatStaysFree: "independent research branch seeker/task-9",
      perCaseMaterialityJustification: "mechanical: rerun clears it",
      class: "mechanical",
      parkedAt: T0,
    }).parked,
    true,
  );
  return registry;
}

function compactReg(): SddRegistry {
  const registry = new SddRegistry();
  assert.equal(
    registry.recordCompact({
      id: "compact-1",
      intent: "rename one local",
      boundaries: "single file",
      acceptance: "tsc clean",
      tinyEligibility: {
        boundedTouchSet: true,
        explicitTransformation: true,
        reversibility: true,
        deterministicVerification: true,
      },
      specRevision: "rev-7",
      recordedAt: T0,
    }).recorded,
    true,
  );
  return registry;
}

describe("dispatch-4sk STAGE C coverage (a): successful-run stamps via the tool", () => {
  it("promote-compact via the tool stamps promotedAt (the battery only probed BAD-REQUEST)", async () => {
    const registry = compactReg();
    const defs = sddDefs(registry);
    const out = await runSdd(defs, {
      operation: "promote-compact",
      recordId: "compact-1",
      materiality: { ...MAT_CHANGED },
      fullerRequirement: "fuller plan: wider scope",
    });
    assert.equal(out["reason"], "SDD-PROMOTED");
    const record = out["record"] as { promotion?: { fullerRequirement: string; promotedAt: string } };
    assert.equal(record.promotion?.fullerRequirement, "fuller plan: wider scope");
    assert.match(String(record.promotion?.promotedAt ?? ""), ISO_RE);
    assert.equal(registry.getCompact("compact-1")?.promotion?.promotedAt, record.promotion?.promotedAt);
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: true,
      reason: "SDD-PROMOTE-BLOCKED",
    });
  });

  it("mark-park-escalated via the tool stamps escalatedAt", async () => {
    const registry = mechParkReg();
    const defs = sddDefs(registry);
    const out = await runSdd(defs, { operation: "mark-park-escalated", recordId: "park-mech" });
    assert.equal(out["reason"], "SDD-PARK-ESCALATED");
    const record = out["record"] as { escalated?: boolean; escalatedAt?: string };
    assert.equal(record.escalated, true);
    assert.match(String(record.escalatedAt ?? ""), ISO_RE);
    assert.equal(registry.getPark("park-mech")?.escalatedAt, record.escalatedAt);
  });
});

describe("dispatch-4sk STAGE C coverage (b): NO-TIMESTAMP empty branches on every stamped path", () => {
  it("empty timestamps refuse at the kernel on every stamping path", () => {
    const clear = mechParkReg();
    assert.deepEqual(
      clear.clearPark("park-mech", { clearEvidence: "green", clearedAt: "" }),
      { cleared: false, reason: "SDD-PARK-NO-TIMESTAMP" },
    );
    const promote = compactReg();
    assert.deepEqual(promote.promoteCompact("compact-1", MAT_CHANGED, "fuller plan", ""), {
      promoted: false,
      reason: "SDD-PROMOTE-NO-TIMESTAMP",
    });
    const auth = new SddRegistry();
    assert.equal(
      auth.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    assert.deepEqual(auth.completeAuthorization("auth-1", "review-9", ""), {
      completed: false,
      reason: "SDD-AUTH-NO-TIMESTAMP",
    });
    const user = new SddRegistry();
    assert.equal(
      user.parkBranch({
        id: "park-user",
        affectedBranch: "writer/task-1",
        parkPoint: "policy gap",
        whatStaysFree: "seeker/task-9",
        perCaseMaterialityJustification: "needs the user",
        class: "user-needed",
        parkedAt: T0,
      }).parked,
      true,
    );
    assert.deepEqual(
      user.clearParkUser("park-user", {
        userInstruction: "user: go",
        provenanceKind: "user-direct",
        clearedAt: "",
      }),
      { cleared: false, reason: "SDD-PARK-NO-TIMESTAMP" },
    );
    assert.deepEqual(user.markParkEscalated("park-user", ""), {
      escalated: false,
      reason: "SDD-PARK-NO-TIMESTAMP",
    });
  });

  it("contest/adjudicate/arbitrate without `at` succeed and store no `at` (optional-at)", () => {
    const sdd = new SddRegistry();
    assert.equal(
      sdd.recordDeviation(
        {
          id: "dev-1",
          delegationId: "del-1",
          taskId: "task-1",
          seat: "writer",
          whatDeviated: "reordered two independent steps",
          justification: { outcome: "same", scope: "same", acceptance: "same", consequences: "none" },
          beadsLink: "bd-dev-1",
          dispatcherSignature: "dispatcher:rev-7",
          recordedAt: T0,
          status: "nonmaterial",
          classifierOutcome: "nonmaterial",
        },
        { outcome: "unchanged", scope: "unchanged", acceptance: "unchanged", consequences: "unchanged" },
      ).recorded,
      true,
    );
    assert.equal(sdd.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.ok(!("at" in (sdd.getDeviation("dev-1")?.contest ?? {})));
    assert.equal(sdd.adjudicateDeviation("dev-1", "expert", "material").adjudicated, true);
    assert.ok(!("at" in (sdd.getDeviation("dev-1")?.adjudication ?? {})));
    assert.equal(
      sdd.userArbitrate("dev-1", "nonmaterial", { kind: "user-direct", instruction: "ship it" }).arbitrated,
      true,
    );
    assert.ok(!("at" in (sdd.getDeviation("dev-1")?.arbitration ?? {})));
    assert.equal(sdd.getDeviation("dev-1")?.status, "user-arbitrated-nonmaterial");
  });
});

describe("dispatch-4sk REV1 F1: the bead close runs the completion gate", () => {
  function beadDefs(beads: BeadOperationLedger | undefined, sdd: SddRegistry | undefined): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { beads, sdd },
    );
    return defs;
  }

  async function close(
    defs: DispatchToolDefinition[],
    input: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const found = defs.find((d) => d.name === "bead");
    assert.ok(found !== undefined, "dispatch_bead registered");
    const out = await found.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
    return JSON.parse(out.content) as Record<string, unknown>;
  }

  const CLOSE_BASE: Record<string, unknown> = {
    mutation: "close",
    tracker: "reachable",
    operationId: "op-close-1",
    issueId: "bd-test",
  };

  it("a close with open gates + no acceptance refuses with the gate tag", async () => {
    const out = await close(beadDefs(new BeadOperationLedger(), acceptanceSdd()), {
      ...CLOSE_BASE,
      openBlockers: ["blocker-a"],
    });
    assert.equal(out["allowed"], false);
    assert.equal(out["reason"], "BEADS-COMPLETION-BLOCKED");
  });

  it("a close with a covering task-scoped acceptance proceeds as ACCEPTED", async () => {
    const beads = new BeadOperationLedger();
    const out = await close(beadDefs(beads, acceptanceSdd()), {
      ...CLOSE_BASE,
      openBlockers: ["blocker-a", "blocker-b"],
      acceptanceId: "acc-task",
    });
    assert.equal(out["allowed"], true);
    assert.equal((out["completion"] as { reason: string }).reason, "BEADS-COMPLETION-ACCEPTED");
    assert.equal((out["operation"] as { reason: string }).reason, "BEADS-OP-RECORDED");
    assert.deepEqual(beads.snapshot().operations, { "op-close-1": "uncertain" });
  });

  it("a close with no gates proceeds as today; an unbound sdd cannot cover blockers", async () => {
    const clean = await close(beadDefs(new BeadOperationLedger(), acceptanceSdd()), {
      ...CLOSE_BASE,
      operationId: "op-close-clean",
    });
    assert.equal(clean["allowed"], true);
    assert.equal((clean["completion"] as { reason: string }).reason, "BEADS-COMPLETION-OK");
    const unbound = await close(beadDefs(new BeadOperationLedger(), undefined), {
      ...CLOSE_BASE,
      operationId: "op-close-unbound",
      openBlockers: ["blocker-a"],
      acceptanceId: "acc-task",
    });
    assert.equal(unbound["allowed"], false);
    assert.equal(unbound["reason"], "BEADS-COMPLETION-BLOCKED");
  });

  it("the sdd reaches the bead tool through the service bindings", async () => {
    const beads = new BeadOperationLedger();
    const sdd = acceptanceSdd();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { beads, sdd },
    );
    const out = await close(defs, {
      ...CLOSE_BASE,
      openBlockers: ["blocker-a"],
      acceptanceId: "acc-task",
    });
    assert.equal((out["completion"] as { reason: string }).reason, "BEADS-COMPLETION-ACCEPTED");
    assert.equal(sdd.getAcceptance("acc-task")?.scope, "task");
  });
});

describe("dispatch-4sk REV1 F2: repair budgets spend through the delegate path", () => {
  function delegateDefs(delegation: DelegationRegistry | undefined): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { delegation },
    );
    return defs;
  }

  async function delegate(
    defs: DispatchToolDefinition[],
    taskId: string,
    delegationId: string,
    repair?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const found = defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined, "dispatch_delegate registered");
    const out = await found.execute(
      {
        delegationId,
        lineageId: "lin-1",
        taskId,
        seat: "writer",
        issuedBy: "dispatcher",
        taskContent: "repair the finding",
        requirements: [],
        prohibitions: [],
        artifacts: [],
        specRevision: "rev-1",
        returnContract: "report back",
        issuedAt: T0,
        ...(repair === undefined ? {} : { repair }),
      },
      { sessionID: "parent-1", agent: "dispatcher" },
    );
    return JSON.parse(out.content) as Record<string, unknown>;
  }

  it("the third task repair refuses through the tool path", async () => {
    const delegation = new DelegationRegistry();
    const defs = delegateDefs(delegation);
    const first = await delegate(defs, "task-1", "del-r1", { taskId: "task-1", kind: "task" });
    assert.equal(first["registered"], true);
    assert.deepEqual(first["repair"], { kind: "task", repairsUsed: 1 });
    const second = await delegate(defs, "task-1", "del-r2", { taskId: "task-1", kind: "task" });
    assert.equal(second["registered"], true);
    assert.deepEqual(second["repair"], { kind: "task", repairsUsed: 2 });
    const third = await delegate(defs, "task-1", "del-r3", { taskId: "task-1", kind: "task" });
    assert.equal(third["registered"], false);
    assert.equal(third["reason"], "DELEG-REPAIR-EXHAUSTED");
    assert.equal(delegation.repairExhausted("task-1").exhausted, true);
  });

  it("an integration repair on an exhausted task refuses; budgets stay separate", async () => {
    const delegation = new DelegationRegistry();
    const defs = delegateDefs(delegation);
    assert.equal((await delegate(defs, "task-1", "del-r1", { taskId: "task-1", kind: "task" }))["registered"], true);
    // The task's own repair does not touch the integration counter.
    const integ = await delegate(defs, "task-1", "del-i1", {
      taskId: "task-1",
      kind: "integration",
      findingId: "finding-a",
    });
    assert.equal(integ["registered"], true);
    assert.deepEqual(integ["repair"], { kind: "integration", repairsUsed: 1 });
    assert.equal(delegation.repairUsed("task-1"), 1);
    assert.equal((await delegate(defs, "task-1", "del-r2", { taskId: "task-1", kind: "task" }))["registered"], true);
    // Now the task is exhausted — the integration budget cannot rescue it.
    const rescue = await delegate(defs, "task-1", "del-i2", {
      taskId: "task-1",
      kind: "integration",
      findingId: "finding-b",
    });
    assert.equal(rescue["registered"], false);
    assert.equal(rescue["reason"], "DELEG-REPAIR-EXHAUSTED");
  });

  it("malformed repair carriers refuse without spending", async () => {
    const delegation = new DelegationRegistry();
    const defs = delegateDefs(delegation);
    const bad = await delegate(defs, "task-1", "del-bad", { taskId: "", kind: "task" });
    assert.equal(bad["reason"], "DELEG-BAD-REQUEST");
    const badKind = await delegate(defs, "task-1", "del-bad-kind", { taskId: "task-1", kind: "retry" });
    assert.equal(badKind["reason"], "DELEG-BAD-REQUEST");
    assert.equal(delegation.repairUsed("task-1"), 0);
    // A fresh dispatch with no carrier touches no budget.
    const fresh = await delegate(defs, "task-1", "del-fresh");
    assert.equal(fresh["registered"], true);
    assert.equal("repair" in fresh, false);
    assert.equal(delegation.repairUsed("task-1"), 0);
  });
});

describe("dispatch-4sk REV1 F3: a level-less declaration with blockers refuses", () => {
  it("undefined or non-literal levels fail closed", () => {
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: undefined, openBlockers: ["blocker-a"], acceptanceId: "acc-task" } as never,
        acceptanceSdd(),
      ),
      { allowed: false, reason: "BEADS-COMPLETION-LEVEL-INVALID" },
    );
    assert.deepEqual(
      authorizeCompletionDeclaration(
        FULL_EVIDENCE,
        { level: "tasks", openBlockers: ["blocker-a"], acceptanceId: "acc-task" } as never,
        acceptanceSdd(),
      ),
      { allowed: false, reason: "BEADS-COMPLETION-LEVEL-INVALID" },
    );
  });
});

describe("dispatch-4sk REV1 F4: the enum at the tool boundary", () => {
  it("a non-enum scope refuses at the tool boundary; the schema pins the enum", async () => {
    const council = new CouncilRegistry();
    const defs = reviewDefs(council);
    const paraphrase = await runReview(
      defs,
      { run: toolRun({ waiver: { id: "w-p", scope: "approve my own work" } }) },
    );
    assert.equal(paraphrase["reason"], "COUNCIL-BAD-REQUEST");
    assert.equal(council.authorityFor("c-tool", "r1"), undefined);
    const schema = reviewDefs(new CouncilRegistry()).find((d) => d.name === "review")?.input as {
      properties?: { run?: { properties?: { waiver?: { properties?: { scope?: { enum?: unknown } } } } } };
    };
    assert.deepEqual(schema.properties?.["run"]?.properties?.["waiver"]?.properties?.["scope"]?.enum, [
      "self-authorization",
      "forged-approval",
      "validation-bypass",
      "text-granted-authority",
      "configurable-change",
    ]);
  });

  it("configurable-change without the flow refuses at the kernel through the tool", async () => {
    const council = new CouncilRegistry();
    const defs = reviewDefs(council);
    const out = await runReview(
      defs,
      {
        run: toolRun({
          evidenceEnumeration: FULL_ENUM,
          waiver: { id: "w-c", scope: "configurable-change" },
        }),
      },
    );
    assert.equal((out["recorded"] as { reason: string }).reason, "SDD-WAIVER-NO-CHANGE-FLOW");
    assert.equal(council.authorityFor("c-tool", "r1"), undefined);
  });
});

describe("dispatch-4sk REV1 F5: restore validates substitute and waiver labels", () => {
  function stored(overrides: Record<string, unknown>): ReturnType<CouncilRegistry["snapshot"]> {
    return {
      version: 1,
      verdicts: [
        {
          caseId: "c-r",
          artifactRevision: "r1",
          verdict: "pass",
          dissent: undefined,
          evidenceEnumeration: { ...EMPTY_ENUM },
          ...overrides,
        },
      ],
    } as unknown as ReturnType<CouncilRegistry["snapshot"]>;
  }

  it("a self-substitute label in a snapshot is malformed, never loaded", () => {
    const registry = new CouncilRegistry();
    assert.throws(
      () => registry.restore(stored({ substituteOf: { caseId: "c-r", revision: "r1" } })),
      /malformed council snapshot/,
    );
    assert.equal(registry.authorityFor("c-r", "r1"), undefined);
    assert.throws(
      () => registry.restore(stored({ substituteOf: { caseId: "c-r" } })),
      /malformed council snapshot/,
    );
  });

  it("a fixed-authority-violating waiver in a snapshot is malformed, never loaded", () => {
    const registry = new CouncilRegistry();
    assert.throws(
      () => registry.restore(stored({ waiver: { id: "w-f", scope: "forged-approval" } })),
      /malformed council snapshot/,
    );
    assert.equal(registry.authorityFor("c-r", "r1"), undefined);
  });

  it("valid labels restore clean", () => {
    const registry = new CouncilRegistry();
    const flowing = {
      id: "w-s",
      scope: "configurable-change",
      changeFlow: { provenance: "user", change: "widen shell", scope: "writer", duration: "one session" },
    };
    registry.restore(
      stored({ substituteOf: { caseId: "c-r", revision: "r0" }, waiver: flowing }),
    );
    assert.deepEqual(registry.authorityFor("c-r", "r1")?.substituteOf, {
      caseId: "c-r",
      revision: "r0",
    });
    assert.deepEqual(registry.authorityFor("c-r", "r1")?.waiver, flowing);
  });
});

describe("dispatch-4sk REV2 GAP 1: the repair carrier binds the delegated work", () => {
  async function delegateRaw(
    input: Record<string, unknown>,
  ): Promise<{ registry: DelegationRegistry; out: Record<string, unknown> }> {
    const registry = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { delegation: registry },
    );
    const found = defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined, "dispatch_delegate registered");
    // Pre-spend task-1 to exhaustion through the kernel (initial + max 2).
    assert.equal(registry.registerRepair("task-1", 1).allowed, true);
    assert.equal(registry.registerRepair("task-1", 2).allowed, true);
    const raw = await found.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
    return { registry, out: JSON.parse(raw.content) as Record<string, unknown> };
  }

  function envelopeFor(taskId: string, delegationId: string): Record<string, unknown> {
    return {
      delegationId,
      lineageId: "lin-1",
      taskId,
      seat: "writer",
      issuedBy: "dispatcher",
      taskContent: "repair the finding",
      requirements: [],
      prohibitions: [],
      artifacts: [],
      specRevision: "rev-1",
      returnContract: "report back",
      issuedAt: T0,
    };
  }

  it("an exhausted task cannot be rescued by relabeling the carrier", async () => {
    for (const kind of ["task", "integration"]) {
      const { registry, out } = await delegateRaw({
        ...envelopeFor("task-1", `del-relabel-${kind}`),
        repair: { taskId: "task-2", kind },
      });
      assert.equal(out["registered"], false);
      assert.equal(out["reason"], "DELEG-REPAIR-TASK-MISMATCH");
      // Nothing spent anywhere: the refusal precedes every counter.
      assert.equal(registry.repairUsed("task-1"), 2);
      assert.equal(registry.repairUsed("task-2"), 0);
    }
  });

  it("a matching carrier takes the normal budget path", async () => {
    const registry = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { delegation: registry },
    );
    const found = defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined, "dispatch_delegate registered");
    const raw = await found.execute(
      { ...envelopeFor("task-9", "del-match"), repair: { taskId: "task-9", kind: "task" } },
      { sessionID: "parent-1", agent: "dispatcher" },
    );
    const out = JSON.parse(raw.content) as Record<string, unknown>;
    assert.equal(out["registered"], true);
    assert.deepEqual(out["repair"], { kind: "task", repairsUsed: 1 });
  });
});

describe("dispatch-4sk REV2 GAP 2: malformed close shapes refuse", () => {
  async function close(input: Record<string, unknown>): Promise<Record<string, unknown>> {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { beads: new BeadOperationLedger(), sdd: acceptanceSdd() },
    );
    const found = defs.find((d) => d.name === "bead");
    assert.ok(found !== undefined, "dispatch_bead registered");
    const out = await found.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
    return JSON.parse(out.content) as Record<string, unknown>;
  }

  const BASE: Record<string, unknown> = {
    mutation: "close",
    tracker: "reachable",
    operationId: "op-gap2",
    issueId: "bd-test",
  };

  it("each malformed declaration shape refuses BEADS-BAD-REQUEST", async () => {
    for (const input of [
      { ...BASE, openBlockers: "blocker-a" },
      { ...BASE, openBlockers: ["blocker-a", 42] },
      { ...BASE, openBlockers: [null] },
      { ...BASE, requiredChecksPassed: "yes" },
      { ...BASE, coveringReviewHeld: 1 },
      { ...BASE, approvalValid: "true" },
      { ...BASE, manualCloseOnly: 0 },
      { ...BASE, acceptanceId: 42 },
    ]) {
      const out = await close(input);
      assert.equal(out["allowed"], false, `refuses ${JSON.stringify(input)}`);
      assert.equal(out["reason"], "BEADS-BAD-REQUEST");
    }
    // Well-formed shapes still take the gate path.
    const clean = await close({ ...BASE, operationId: "op-gap2-clean" });
    assert.equal(clean["allowed"], true);
  });
});

describe("dispatch-4sk REV2 GAP 3: the exhausted refusal carries the kernel reason", () => {
  it("task exhaustion surfaces REPAIR-BUDGET-EXHAUSTED; no-rescue surfaces REPAIR-NO-RESCUE", async () => {
    const registry = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (def: DispatchToolDefinition): void => void defs.push(def) },
      { delegation: registry },
    );
    const found = defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined, "dispatch_delegate registered");
    const run = async (taskId: string, delegationId: string, repair: Record<string, unknown>) =>
      JSON.parse(
        (
          await found.execute(
            {
              delegationId,
              lineageId: "lin-1",
              taskId,
              seat: "writer",
              issuedBy: "dispatcher",
              taskContent: "repair the finding",
              requirements: [],
              prohibitions: [],
              artifacts: [],
              specRevision: "rev-1",
              returnContract: "report back",
              issuedAt: T0,
              repair,
            },
            { sessionID: "parent-1", agent: "dispatcher" },
          )
        ).content,
      ) as Record<string, unknown>;
    assert.equal(
      (await run("task-1", "del-g3-1", { taskId: "task-1", kind: "task" }))["registered"],
      true,
    );
    assert.equal(
      (await run("task-1", "del-g3-2", { taskId: "task-1", kind: "task" }))["registered"],
      true,
    );
    const exhausted = await run("task-1", "del-g3-3", { taskId: "task-1", kind: "task" });
    assert.equal(exhausted["registered"], false);
    assert.equal(exhausted["reason"], "DELEG-REPAIR-EXHAUSTED");
    assert.equal(exhausted["detail"], "REPAIR-BUDGET-EXHAUSTED");
    const rescue = await run("task-1", "del-g3-4", { taskId: "task-1", kind: "integration" });
    assert.equal(rescue["registered"], false);
    assert.equal(rescue["reason"], "DELEG-REPAIR-EXHAUSTED");
    assert.equal(rescue["detail"], "REPAIR-NO-RESCUE");
  });
});
