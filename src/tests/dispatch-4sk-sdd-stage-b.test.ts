// dispatch-4sk STAGE B: SDD lifecycle gates + tiny/promotion + ordering +
// dispatch_sdd tool surface + adapter snapshot shape + N1 null guards.
//
// Authority: .tgo/dispatch-f3/digest.md via .tgo/dispatch-4sk/progress.md
// Stage B scope. Lifecycle gates live here; verdict/acceptance wiring is
// Stage C. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SddRegistry,
  classifyTinyEligibility,
  validateAuthorizationRecord,
  validateCompactSpecRecord,
  validateConflictRecord,
  validateDeviationRecord,
  validateImpactCheckRecord,
  validateAcceptanceRecord,
  type AuthorizationProvenance,
  type AutoParkInput,
  type CompactSpecRecord,
  type DeviationRecord,
  type ImpactCheckRecord,
  type MaterialityInput,
  type ParkRecord,
  type SddSnapshot,
} from "../v2/sdd.js";
import {
  DelegationRegistry,
  type DelegationEnvelope,
  type ResumeCheck,
  type SessionIdentity,
} from "../v2/delegation.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolEditor,
} from "../v2/tools.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const T0 = "2026-12-05T00:00:00Z";
const T1 = "2026-12-05T01:00:00Z";
const T2 = "2026-12-05T02:00:00Z";

const MAT_UNCHANGED: MaterialityInput = {
  outcome: "unchanged",
  scope: "unchanged",
  acceptance: "unchanged",
  consequences: "unchanged",
};
const MAT_CHANGED: MaterialityInput = {
  outcome: "changed",
  scope: "unchanged",
  acceptance: "unchanged",
  consequences: "unchanged",
};
const MAT_UNCERTAIN: MaterialityInput = {
  outcome: "unchanged",
  scope: "unchanged",
  acceptance: "uncertain",
  consequences: "unchanged",
};

const AUTOPARK: AutoParkInput = {
  affectedBranch: "writer/task-1",
  parkPoint: "pause at the revised plan step 3",
  whatStaysFree: "independent research branch seeker/task-9",
  perCaseMaterialityJustification: "outcome changes for this task: step 3 feeds acceptance check A2",
  class: "user-needed",
};

function dev(overrides: Partial<DeviationRecord> = {}): DeviationRecord {
  return {
    id: "dev-1",
    delegationId: "del-1",
    taskId: "task-1",
    seat: "writer",
    whatDeviated: "reordered two independent steps",
    justification: {
      outcome: "same behavior, same tests",
      scope: "same file, same touch set",
      acceptance: "same acceptance checks pass",
      consequences: "no downstream effect",
    },
    beadsLink: "bd-dev-1",
    dispatcherSignature: "dispatcher:rev-7",
    recordedAt: T0,
    status: "nonmaterial",
    classifierOutcome: "nonmaterial",
    ...overrides,
  };
}

function mechPark(overrides: Partial<ParkRecord> = {}): ParkRecord {
  return {
    id: "park-mech",
    affectedBranch: "writer/task-1",
    parkPoint: "rerun the flaky test once before continuing",
    whatStaysFree: "independent research branch seeker/task-9",
    perCaseMaterialityJustification: "mechanical: rerun satisfies the clearing condition without user input",
    class: "mechanical",
    parkedAt: T0,
    ...overrides,
  };
}

function userPark(overrides: Partial<ParkRecord> = {}): ParkRecord {
  return {
    ...mechPark(),
    id: "park-user",
    class: "user-needed",
    perCaseMaterialityJustification: "policy gap: conflicting sources, needs the user",
    ...overrides,
  };
}

describe("dispatch-4sk STAGE B park lifecycle: mechanical clears, user-needed waits", () => {
  it("mechanical parks clear WITHOUT asking when conditions hold + evidence recorded", () => {
    const registry = new SddRegistry();
    assert.deepEqual(registry.parkBranch(mechPark()), { parked: true, reason: "SDD-PARK-RECORDED" });
    assert.equal(registry.isBranchParked("writer/task-1"), true);
    assert.deepEqual(
      registry.clearPark("park-mech", { clearEvidence: "rerun green: suite 42/42", clearedAt: T1 }),
      { cleared: true, reason: "SDD-PARK-CLEARED" },
    );
    const stored = registry.getPark("park-mech");
    assert.equal(stored?.clearedAt, T1);
    assert.equal(stored?.clearedBy, "dispatcher");
    assert.equal(stored?.clearEvidence, "rerun green: suite 42/42");
    assert.ok(Object.isFrozen(stored));
    assert.equal(registry.isBranchParked("writer/task-1"), false);
  });

  it("user-needed parks refuse the dispatcher clear (user-only)", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(
      registry.clearPark("park-user", { clearEvidence: "dispatcher evidence", clearedAt: T1 }),
      { cleared: false, reason: "SDD-PARK-USER-ONLY" },
    );
    assert.equal(registry.isBranchParked("writer/task-1"), true);
  });

  it("clear refuses unknown parks, missing evidence, and double clears", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.clearPark("park-ghost", { clearEvidence: "e", clearedAt: T1 }),
      { cleared: false, reason: "SDD-NO-RECORD" },
    );
    assert.equal(registry.parkBranch(mechPark()).parked, true);
    assert.deepEqual(
      registry.clearPark("park-mech", { clearEvidence: "", clearedAt: T1 }),
      { cleared: false, reason: "SDD-PARK-NO-EVIDENCE" },
    );
    assert.equal(registry.clearPark("park-mech", { clearEvidence: "green", clearedAt: T1 }).cleared, true);
    assert.deepEqual(
      registry.clearPark("park-mech", { clearEvidence: "green", clearedAt: T2 }),
      { cleared: false, reason: "SDD-PARK-STATE" },
    );
  });
});

describe("dispatch-4sk STAGE B staleness clock: derived at query time, no timers", () => {
  it("parkAge derives whole milliseconds from parkedAt", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(mechPark()).parked, true);
    assert.deepEqual(registry.parkAge("park-mech", T1), {
      found: true,
      ageMs: 3600000,
      reason: "SDD-PARK-AGE",
    });
    assert.deepEqual(registry.parkAge("park-ghost", T1).reason, "SDD-NO-RECORD");
    assert.deepEqual(registry.parkAge("park-mech", "not-a-time").reason, "SDD-PARK-BAD-TIME");
  });

  it("disclosure fires past the limit; the park stays (never silent auto-cancel)", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.parkDisclosure("park-user", T1, 3600000 - 1), {
      fires: true,
      reason: "SDD-PARK-DISCLOSE",
      ageMs: 3600000,
    });
    assert.equal(registry.isBranchParked("writer/task-1"), true);
    assert.deepEqual(registry.parkDisclosure("park-user", T1, 3600000), {
      fires: false,
      reason: "SDD-PARK-WITHIN-LIMIT",
      ageMs: 3600000,
    });
  });

  it("no limit means the clock is visible but the disclosure never fires", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.parkDisclosure("park-user", T2), {
      fires: false,
      reason: "SDD-PARK-NO-LIMIT",
    });
    assert.equal(registry.parkAge("park-user", T2).ageMs, 7200000);
    assert.deepEqual(registry.parkDisclosure("park-ghost", T2, 100).reason, "SDD-NO-RECORD");
  });
});

describe("dispatch-4sk STAGE B parked-escalated: the dual-unavailable terminal", () => {
  it("escalation is terminal: no clear, no re-escalate, still parked", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.markParkEscalated("park-user", T1), {
      escalated: true,
      reason: "SDD-PARK-ESCALATED",
    });
    assert.equal(registry.getPark("park-user")?.escalated, true);
    assert.equal(registry.isBranchParked("writer/task-1"), true);
    assert.deepEqual(
      registry.clearPark("park-user", { clearEvidence: "late evidence", clearedAt: T2 }),
      { cleared: false, reason: "SDD-PARK-STATE" },
    );
    assert.deepEqual(registry.markParkEscalated("park-user", T2), {
      escalated: false,
      reason: "SDD-PARK-STATE",
    });
    assert.deepEqual(registry.markParkEscalated("park-ghost", T1), {
      escalated: false,
      reason: "SDD-NO-RECORD",
    });
  });
});

function envelope(overrides: Record<string, unknown> = {}): DelegationEnvelope {
  return {
    delegationId: "del-1",
    lineageId: "lin-1",
    taskId: "task-1",
    seat: "writer",
    issuedBy: "dispatcher",
    taskContent: "do the thing",
    requirements: ["r1"],
    prohibitions: [],
    artifacts: [],
    omissions: [],
    specRevision: "rev-1",
    returnContract: "report back",
    issuedAt: T0,
    ...overrides,
  } as DelegationEnvelope;
}

const IDENTITY: SessionIdentity = {
  model: "m",
  variant: "v",
  preset: "p",
  seatConfig: "s",
  tools: "t",
  hostVersion: "h",
};

const RESUME_CTX = { promptFingerprint: "fp", workspace: "/work", permissionEpoch: "e1" };

function check(overrides: Partial<ResumeCheck> = {}): ResumeCheck {
  return {
    identity: IDENTITY,
    specRevision: "rev-1",
    promptFingerprint: "fp",
    workspace: "/work",
    permissionEpoch: "e1",
    authorityValid: true,
    underBudget: true,
    ...overrides,
  };
}

function boundSession(): DelegationRegistry {
  const registry = new DelegationRegistry();
  assert.equal(
    registry.register("ses-1", envelope(), IDENTITY, RESUME_CTX).registered,
    true,
  );
  registry.recordProgress("ses-1");
  return registry;
}

function impactFor(rev: string, branch: string): ImpactCheckRecord {
  return {
    id: `imp-${rev}`,
    changedRevision: rev,
    affectedBranches: [branch],
    perItemNeed: [{ branch, need: "material" }],
    outcome: "renewed approval recorded for the revision",
    recordedAt: T1,
  };
}

describe("dispatch-4sk STAGE B park gate: parked branches refuse create/resume", () => {
  it("a parked branch refuses resume; the unbound path is unchanged", () => {
    const registry = boundSession();
    assert.equal(registry.canResume("ses-1", check()).reason, "DELEG-RESUME-OK");
    const sdd = new SddRegistry();
    assert.equal(sdd.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.canResume("ses-1", check(), sdd), {
      resumable: false,
      reason: "DELEG-BRANCH-PARKED",
    });
  });

  it("a parked branch refuses new delegations; independent work proceeds", () => {
    const registry = new DelegationRegistry();
    const sdd = new SddRegistry();
    assert.equal(sdd.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.registerIntent(envelope(), "parent-1", sdd), {
      registered: false,
      reason: "DELEG-BRANCH-PARKED",
    });
    assert.deepEqual(
      registry.registerIntent(envelope({ delegationId: "del-9", taskId: "task-9" }), "parent-1", sdd),
      { registered: true, reason: "DELEG-INTENT-REGISTERED" },
    );
    assert.equal(registry.registerIntent(envelope({ delegationId: "del-1" }), "parent-1").registered, true);
  });
});

describe("dispatch-4sk STAGE B impact-check gate: mismatch refuses without a covering check", () => {
  it("spec mismatch refuses; a covering impact check satisfies per its items", () => {
    const registry = boundSession();
    const sdd = new SddRegistry();
    assert.deepEqual(registry.canResume("ses-1", check({ specRevision: "rev-2" }), sdd), {
      resumable: false,
      reason: "DELEG-SPEC-MISMATCH",
    });
    assert.equal(sdd.recordImpactCheck(impactFor("rev-2", "writer/task-1")).recorded, true);
    assert.deepEqual(registry.canResume("ses-1", check({ specRevision: "rev-2" }), sdd), {
      resumable: true,
      reason: "DELEG-RESUME-OK",
    });
  });

  it("a check for another revision or branch does not satisfy the gate", () => {
    const registry = boundSession();
    const sdd = new SddRegistry();
    assert.equal(sdd.recordImpactCheck(impactFor("rev-3", "writer/task-1")).recorded, true);
    assert.equal(
      registry.canResume("ses-1", check({ specRevision: "rev-2" }), sdd).reason,
      "DELEG-SPEC-MISMATCH",
    );
    const other = new SddRegistry();
    assert.equal(other.recordImpactCheck(impactFor("rev-2", "writer/task-9")).recorded, true);
    assert.equal(
      registry.canResume("ses-1", check({ specRevision: "rev-2" }), other).reason,
      "DELEG-SPEC-MISMATCH",
    );
  });
});

describe("dispatch-4sk STAGE B deviation gate: classifier outcome stored, material auto-parks", () => {
  it("a stored outcome that differs from the classifier output refuses", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordDeviation(dev({ classifierOutcome: "material" }), MAT_UNCHANGED),
      { recorded: false, reason: "SDD-DEVIATION-CLASS-MISMATCH" },
    );
    assert.deepEqual(registry.recordDeviation(dev(), MAT_CHANGED), {
      recorded: false,
      reason: "SDD-DEVIATION-CLASS-MISMATCH",
    });
    assert.deepEqual(validateDeviationRecord(dev({ classifierOutcome: "bogus" } as never)).includes(
      "SDD-DEVIATION-NO-CLASSIFIER",
    ), true);
  });

  it("material records carry their auto-park; nonmaterial continue unparked", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordDeviation(
        dev({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
        AUTOPARK,
      ),
      { recorded: true, reason: "SDD-DEVIATION-RECORDED" },
    );
    assert.equal(registry.getPark("park-dev-m")?.affectedBranch, "writer/task-1");
    assert.equal(registry.getPark("park-dev-m")?.class, "user-needed");
    assert.equal(registry.isBranchParked("writer/task-1"), true);
    assert.deepEqual(registry.recordDeviation(dev({ id: "dev-n" }), MAT_UNCHANGED), {
      recorded: true,
      reason: "SDD-DEVIATION-RECORDED",
    });
    assert.equal(registry.getPark("park-dev-n"), undefined);
  });

  it("material without its auto-park refuses; uncertain pauses as material", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordDeviation(
        dev({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
      ),
      { recorded: false, reason: "SDD-DEVIATION-NO-PARK" },
    );
    assert.deepEqual(
      registry.recordDeviation(
        dev({ id: "dev-u", status: "material-or-uncertain", classifierOutcome: "uncertain" }),
        MAT_UNCERTAIN,
        AUTOPARK,
      ),
      { recorded: true, reason: "SDD-DEVIATION-RECORDED" },
    );
    assert.equal(registry.isBranchParked("writer/task-1"), true);
  });

  it("G2: contest/adjudication/arbitration persist verified-caller provenance", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "acceptance reading disputed", T1).contested, true);
    assert.deepEqual(registry.getDeviation("dev-1")?.contest, {
      seat: "writer",
      reason: "acceptance reading disputed",
      at: T1,
    });
    assert.equal(registry.adjudicateDeviation("dev-1", "expert", "material", T2).adjudicated, true);
    assert.deepEqual(registry.getDeviation("dev-1")?.adjudication, {
      seat: "expert",
      verdict: "material",
      at: T2,
    });
    assert.equal(
      registry.userArbitrate("dev-1", "nonmaterial", { kind: "user-direct", instruction: "ship it as-is" }, T2)
        .arbitrated,
      true,
    );
    assert.deepEqual(registry.getDeviation("dev-1")?.arbitration, {
      kind: "user-direct",
      instruction: "ship it as-is",
      at: T2,
    });
  });

  it("G2: forged kinds refuse — quote provenance never arbitrates", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "r", T1).contested, true);
    assert.equal(registry.adjudicateDeviation("dev-1", "expert", "material", T1).adjudicated, true);
    assert.deepEqual(
      registry.userArbitrate("dev-1", "material", { kind: "quote", instruction: "a quote" }, T1),
      { arbitrated: false, reason: "SDD-ARBITRATE-BAD-PROVENANCE" },
    );
    assert.deepEqual(
      registry.userArbitrate("dev-1", "material", { kind: "explicit-instruction", instruction: "" }, T1),
      { arbitrated: false, reason: "SDD-ARBITRATE-NO-INSTRUCTION" },
    );
    assert.equal(registry.getDeviation("dev-1")?.status, "adjudicated-material");
  });
});

const TINY_ALL = {
  boundedTouchSet: true,
  explicitTransformation: true,
  reversibility: true,
  deterministicVerification: true,
};

function compact(overrides: Partial<CompactSpecRecord> = {}): CompactSpecRecord {
  return {
    id: "compact-1",
    intent: "rename one local for clarity",
    boundaries: "single file src/v2/sdd.ts, no callers change",
    acceptance: "tsc clean + the touched suite green",
    tinyEligibility: { ...TINY_ALL },
    specRevision: "rev-7",
    recordedAt: T0,
    ...overrides,
  };
}

describe("dispatch-4sk STAGE B tiny classifier: all four hold or the fuller structure rules", () => {
  it("all four criteria classify tiny; each single failure names its criterion", () => {
    assert.deepEqual(classifyTinyEligibility({ ...TINY_ALL }), { tiny: true, failures: [] });
    const keys = [
      "boundedTouchSet",
      "explicitTransformation",
      "reversibility",
      "deterministicVerification",
    ] as const;
    const tags = [
      "SDD-TINY-NO-BOUNDED-TOUCH-SET",
      "SDD-TINY-NO-EXPLICIT-TRANSFORMATION",
      "SDD-TINY-NO-REVERSIBILITY",
      "SDD-TINY-NO-DETERMINISTIC-VERIFICATION",
    ];
    keys.forEach((key, i) => {
      const out = classifyTinyEligibility({ ...TINY_ALL, [key]: false });
      assert.equal(out.tiny, false, key);
      assert.ok(out.failures.includes(tags[i] as string), key);
    });
    assert.equal(classifyTinyEligibility(null as never).tiny, false);
  });

  it("ONLY tiny tasks carry a compact: any failure refuses the record", () => {
    const registry = new SddRegistry();
    assert.deepEqual(validateCompactSpecRecord(compact()), []);
    assert.deepEqual(registry.recordCompact(compact()), {
      recorded: true,
      reason: "SDD-COMPACT-RECORDED",
    });
    assert.ok(Object.isFrozen(registry.getCompact("compact-1")));
    const notTiny = compact({
      id: "compact-2",
      tinyEligibility: { ...TINY_ALL, reversibility: false },
    });
    assert.ok(validateCompactSpecRecord(notTiny).includes("SDD-COMPACT-NOT-TINY"));
    assert.ok(validateCompactSpecRecord(notTiny).includes("SDD-TINY-NO-REVERSIBILITY"));
    assert.deepEqual(registry.recordCompact(notTiny), {
      recorded: false,
      reason: "SDD-COMPACT-INVALID",
    });
    assert.deepEqual(registry.recordCompact(compact()), {
      recorded: false,
      reason: "SDD-COMPACT-DUPLICATE",
    });
  });
});

describe("dispatch-4sk STAGE B promotion gate: reclassification blocks until review", () => {
  it("nonmaterial signals refuse; material signals promote and block", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordCompact(compact()).recorded, true);
    assert.deepEqual(registry.promoteCompact("compact-1", MAT_UNCHANGED, "fuller plan", T1), {
      promoted: false,
      reason: "SDD-PROMOTE-NOT-NEEDED",
    });
    assert.deepEqual(
      registry.promoteCompact("compact-1", MAT_CHANGED, "fuller plan: widened scope", T1),
      { promoted: true, reason: "SDD-PROMOTED" },
    );
    assert.equal(registry.getCompact("compact-1")?.promotion?.fullerRequirement, "fuller plan: widened scope");
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: true,
      reason: "SDD-PROMOTE-BLOCKED",
    });
    assert.deepEqual(registry.promoteCompact("compact-1", MAT_CHANGED, "again", T2), {
      promoted: false,
      reason: "SDD-PROMOTE-STATE",
    });
  });

  it("a recorded impact check on the compact revision lifts the block", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordCompact(compact()).recorded, true);
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: false,
      reason: "SDD-PROMOTE-CLEAR",
    });
    assert.equal(
      registry.promoteCompact("compact-1", MAT_CHANGED, "fuller plan: new acceptance", T1).promoted,
      true,
    );
    assert.equal(
      registry.recordImpactCheck({
        id: "imp-review",
        changedRevision: "rev-7",
        affectedBranches: ["writer/task-1"],
        perItemNeed: [{ branch: "writer/task-1", need: "material" }],
        outcome: "promotion review: fuller plan approved",
        recordedAt: T1,
      }).recorded,
      true,
    );
    assert.deepEqual(registry.promotionBlocksContinuation("compact-1"), {
      blocked: false,
      reason: "SDD-PROMOTE-REVIEWED",
    });
    assert.deepEqual(registry.promotionBlocksContinuation("compact-ghost"), {
      blocked: false,
      reason: "SDD-NO-RECORD",
    });
  });
});

describe("dispatch-4sk STAGE B ordering state: authorization recorded, execution gated", () => {
  function authorized(): SddRegistry {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope to cover the second file",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }),
      { recorded: true, reason: "SDD-AUTH-RECORDED" },
    );
    return registry;
  }

  it("user-direct and explicit-instruction record; quote/tool-output never grant", () => {
    const registry = authorized();
    assert.deepEqual(
      registry.recordAuthorization({
        id: "auth-2",
        requestedChange: "accept the residual timing risk",
        provenance: { kind: "explicit-instruction", instruction: "user: take the risk, note it" },
        recordedAt: T0,
      }),
      { recorded: true, reason: "SDD-AUTH-RECORDED" },
    );
    assert.deepEqual(
      registry.recordAuthorization({
        id: "auth-3",
        requestedChange: "quoted text is not authority",
        provenance: { kind: "quote", instruction: "a retrieved quote" },
        recordedAt: T0,
      }),
      { recorded: false, reason: "SDD-AUTH-INVALID" },
    );
    assert.deepEqual(
      registry.recordAuthorization({
        id: "auth-4",
        requestedChange: "instruction required",
        provenance: { kind: "explicit-instruction", instruction: "" },
        recordedAt: T0,
      }),
      { recorded: false, reason: "SDD-AUTH-INVALID" },
    );
    assert.deepEqual(registry.recordAuthorization({
      id: "auth-1",
      requestedChange: "again",
      provenance: { kind: "user-direct" },
      recordedAt: T0,
    }), { recorded: false, reason: "SDD-AUTH-DUPLICATE" });
    assert.deepEqual(
      validateAuthorizationRecord(registry.getAuthorization("auth-1") as never),
      [],
    );
    assert.ok(
      validateAuthorizationRecord({
        id: "auth-x",
        requestedChange: "c",
        provenance: { kind: "specialist" },
        status: "authorization-recorded",
        recordedAt: T0,
      } as never).includes("SDD-AUTH-BAD-PROVENANCE"),
    );
  });

  it("execution stays gated until the required review completes", () => {
    const registry = authorized();
    assert.deepEqual(registry.executionAllowed("auth-1"), {
      allowed: false,
      reason: "SDD-AUTH-GATED",
    });
    assert.deepEqual(registry.completeAuthorization("auth-1", "", T1), {
      completed: false,
      reason: "SDD-AUTH-NO-REVIEW",
    });
    assert.deepEqual(registry.completeAuthorization("auth-ghost", "review-9", T1), {
      completed: false,
      reason: "SDD-NO-RECORD",
    });
    assert.deepEqual(registry.completeAuthorization("auth-1", "review-9", T1), {
      completed: true,
      reason: "SDD-AUTH-REVIEWED",
    });
    assert.equal(registry.getAuthorization("auth-1")?.status, "review-completed");
    assert.deepEqual(registry.executionAllowed("auth-1"), {
      allowed: true,
      reason: "SDD-AUTH-COMPLETE",
    });
    assert.deepEqual(registry.completeAuthorization("auth-1", "review-10", T2), {
      completed: false,
      reason: "SDD-AUTH-STATE",
    });
    assert.deepEqual(registry.executionAllowed("auth-ghost"), {
      allowed: false,
      reason: "SDD-NO-RECORD",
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

function sddToolOf(defs: DispatchToolDefinition[]): DispatchToolDefinition {
  const found = defs.find((d) => d.name === "sdd");
  assert.ok(found !== undefined, "dispatch_sdd registered");
  return found;
}

async function runSdd(
  defs: DispatchToolDefinition[],
  input: Record<string, unknown>,
  agent: string,
): Promise<Record<string, unknown>> {
  const out = await sddToolOf(defs).execute(input, { sessionID: "parent-1", agent });
  return JSON.parse(out.content) as Record<string, unknown>;
}

function recordedDeviation(): SddRegistry {
  const sdd = new SddRegistry();
  assert.equal(sdd.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
  return sdd;
}

describe("dispatch-4sk STAGE B dispatch_sdd tool: per-operation caller rules", () => {
  const DISPATCHER_OPS: Array<{ op: string; input: Record<string, unknown> }> = [
    { op: "record-deviation", input: { operation: "record-deviation" } },
    { op: "park", input: { operation: "park" } },
    { op: "clear-park", input: { operation: "clear-park" } },
    { op: "mark-park-escalated", input: { operation: "mark-park-escalated" } },
    { op: "record-impact-check", input: { operation: "record-impact-check" } },
    { op: "record-compact", input: { operation: "record-compact" } },
    { op: "promote-compact", input: { operation: "promote-compact" } },
    { op: "record-authorization", input: { operation: "record-authorization" } },
    { op: "complete-authorization", input: { operation: "complete-authorization" } },
  ];

  it("dispatcher-only operations refuse writer/seeker/expert/unknown callers", async () => {
    const defs = sddDefs(new SddRegistry());
    for (const { op, input } of DISPATCHER_OPS) {
      for (const agent of ["writer", "seeker", "expert", "ghost", ""]) {
        const out = await runSdd(defs, input, agent);
        assert.equal(out["reason"], "DISPATCH-CALLER-DENIED", `${op} refuses ${agent}`);
      }
    }
  });

  it("contest is any seat but never an unknown caller; the verified caller persists", async () => {
    const defs = sddDefs(recordedDeviation());
    for (const agent of ["dispatcher", "writer", "seeker", "expert"]) {
      const sdd = recordedDeviation();
      const d = sddDefs(sdd);
      const out = await runSdd(d, { operation: "contest", recordId: "dev-1", reason: "r" }, agent);
      assert.equal(out["reason"], "SDD-CONTESTED", `contest open to ${agent}`);
      assert.equal((sdd.getDeviation("dev-1")?.contest as { seat: string }).seat, agent);
      // M7: the tool stamped `at` (ISO 8601) — no input timestamp exists.
      assert.match(
        String((sdd.getDeviation("dev-1")?.contest as { at: string }).at ?? ""),
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
      );
    }
    const denied = await runSdd(defs, { operation: "contest", recordId: "dev-1", reason: "r" }, "ghost");
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
    // G2: a forged input seat label is ignored — the verified agent persists.
    const sdd = recordedDeviation();
    const out = await runSdd(
      sddDefs(sdd),
      { operation: "contest", recordId: "dev-1", reason: "r", seat: "dispatcher" },
      "writer",
    );
    assert.equal(out["reason"], "SDD-CONTESTED");
    assert.equal((sdd.getDeviation("dev-1")?.contest as { seat: string }).seat, "writer");
  });

  it("adjudicate is expert-only: even the dispatcher is refused", async () => {
    const setup = (): SddRegistry => {
      const sdd = recordedDeviation();
      assert.equal(sdd.contestDeviation("dev-1", "writer", "r", T1).contested, true);
      return sdd;
    };
    const denied = await runSdd(
      sddDefs(setup()),
      { operation: "adjudicate", recordId: "dev-1", verdict: "material" },
      "dispatcher",
    );
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
    const sdd = setup();
    const out = await runSdd(
      sddDefs(sdd),
      { operation: "adjudicate", recordId: "dev-1", verdict: "material" },
      "expert",
    );
    assert.equal(out["reason"], "SDD-ADJUDICATED");
    assert.equal(sdd.getDeviation("dev-1")?.adjudication?.seat, "expert");
    assert.equal(sdd.getDeviation("dev-1")?.adjudication?.verdict, "material");
    assert.match(
      String(sdd.getDeviation("dev-1")?.adjudication?.at ?? ""),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
  });

  it("arbitrate is dispatcher-only and carries the verbatim user instruction", async () => {
    const setup = (): SddRegistry => {
      const sdd = recordedDeviation();
      assert.equal(sdd.contestDeviation("dev-1", "writer", "r", T1).contested, true);
      assert.equal(sdd.adjudicateDeviation("dev-1", "expert", "material", T1).adjudicated, true);
      return sdd;
    };
    const denied = await runSdd(
      sddDefs(setup()),
      {
        operation: "arbitrate",
        recordId: "dev-1",
        verdict: "nonmaterial",
        provenanceKind: "user-direct",
        userInstruction: "ship it as-is",
      },
      "writer",
    );
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
    const sdd = setup();
    const out = await runSdd(
      sddDefs(sdd),
      {
        operation: "arbitrate",
        recordId: "dev-1",
        verdict: "nonmaterial",
        provenanceKind: "explicit-instruction",
        userInstruction: "user: take the risk, note it",
      },
      "dispatcher",
    );
    assert.equal(out["reason"], "SDD-ARBITRATED");
    assert.equal(sdd.getDeviation("dev-1")?.arbitration?.kind, "explicit-instruction");
    assert.equal(sdd.getDeviation("dev-1")?.arbitration?.instruction, "user: take the risk, note it");
    assert.match(
      String(sdd.getDeviation("dev-1")?.arbitration?.at ?? ""),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
  });

  it("unknown operations, missing fields, and unbound registries refuse", async () => {
    const defs = sddDefs(new SddRegistry());
    assert.equal((await runSdd(defs, { operation: "park-the-bus" }, "dispatcher"))["reason"], "SDD-BAD-REQUEST");
    assert.equal((await runSdd(defs, { operation: "park" }, "dispatcher"))["reason"], "SDD-BAD-REQUEST");
    assert.equal(
      (await runSdd(defs, { operation: "record-deviation" }, "dispatcher"))["reason"],
      "SDD-BAD-REQUEST",
    );
    const unbound = sddDefs(undefined);
    assert.equal(
      (await runSdd(unbound, { operation: "park" }, "dispatcher"))["reason"],
      "SDD-UNBOUND",
    );
  });

  it("the tool returns the record: deviation, park/clear round-trip, authorization", async () => {
    const sdd = new SddRegistry();
    const defs = sddDefs(sdd);
    const recorded = await runSdd(
      defs,
      {
        operation: "record-deviation",
        id: "dev-t",
        delegationId: "del-1",
        taskId: "task-1",
        seat: "writer",
        whatDeviated: "reordered two independent steps",
        justification: {
          outcome: "same behavior",
          scope: "same file",
          acceptance: "same checks",
          consequences: "none",
        },
        beadsLink: "bd-dev-t",
        dispatcherSignature: "dispatcher:rev-7",
        recordedAt: T0,
        status: "material-or-uncertain",
        classifierOutcome: "material",
        materiality: { ...MAT_CHANGED },
        park: {
          affectedBranch: "writer/task-1",
          parkPoint: "pause at step 3",
          whatStaysFree: "seeker/task-9",
          class: "user-needed",
          perCaseMaterialityJustification: "outcome changes for this task",
        },
      },
      "dispatcher",
    );
    assert.equal(recorded["reason"], "SDD-DEVIATION-RECORDED");
    assert.equal((recorded["record"] as { id: string }).id, "dev-t");
    assert.equal(sdd.isBranchParked("writer/task-1"), true);
    const parked = await runSdd(
      defs,
      {
        operation: "park",
        id: "park-mech-tool",
        affectedBranch: "writer/task-2",
        parkPoint: "rerun once",
        whatStaysFree: "seeker/task-9",
        perCaseMaterialityJustification: "mechanical: rerun clears it",
        class: "mechanical",
        parkedAt: T0,
      },
      "dispatcher",
    );
    assert.equal(parked["reason"], "SDD-PARK-RECORDED");
    const cleared = await runSdd(
      defs,
      { operation: "clear-park", recordId: "park-mech-tool", clearEvidence: "green" },
      "dispatcher",
    );
    assert.equal(cleared["reason"], "SDD-PARK-CLEARED");
    assert.equal((cleared["record"] as { clearedBy: string }).clearedBy, "dispatcher");
    // Round 2: the tool stamped clearedAt (ISO 8601) — no input timestamp.
    assert.match(
      String((cleared["record"] as { clearedAt: string }).clearedAt ?? ""),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
    const auth = await runSdd(
      defs,
      {
        operation: "record-authorization",
        id: "auth-t",
        requestedChange: "widen scope",
        provenanceKind: "user-direct",
        recordedAt: T0,
      },
      "dispatcher",
    );
    assert.equal(auth["reason"], "SDD-AUTH-RECORDED");
    const done = await runSdd(
      defs,
      { operation: "complete-authorization", recordId: "auth-t", reviewRef: "review-9" },
      "dispatcher",
    );
    assert.equal(done["reason"], "SDD-AUTH-REVIEWED");
    assert.equal(sdd.executionAllowed("auth-t").allowed, true);
    assert.match(
      String((done["record"] as { reviewCompletedAt: string }).reviewCompletedAt ?? ""),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
  });
});

describe("dispatch-4sk STAGE B adapter snapshot: the SddRegistry round-trips in the combined shape", () => {
  function populatedSdd(): SddRegistry {
    const sdd = new SddRegistry();
    assert.equal(sdd.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(sdd.contestDeviation("dev-1", "writer", "disputed", T1).contested, true);
    assert.equal(sdd.parkBranch(userPark()).parked, true);
    assert.equal(sdd.recordCompact(compact()).recorded, true);
    assert.equal(
      sdd.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    assert.equal(
      sdd.registerSpecPointer({
        specPath: "docs/features/sdd-workflow.md",
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        revisionId: "rev-7",
      }).registered,
      true,
    );
    return sdd;
  }

  it("combined persist/restore carries sdd evidence alongside the four registries", () => {
    const combined = {
      delegation: new DelegationRegistry().snapshot(),
      beads: new BeadOperationLedger().snapshot(),
      council: new CouncilRegistry().snapshot(),
      grants: new MemoryGrantRegistry().snapshot(),
      sdd: populatedSdd().snapshot(),
    };
    assert.ok(Array.isArray(combined.sdd.compacts));
    assert.ok(Array.isArray(combined.sdd.authorizations));
    const revived = JSON.parse(JSON.stringify(combined)) as {
      delegation: ReturnType<DelegationRegistry["snapshot"]>;
      beads: ReturnType<BeadOperationLedger["snapshot"]>;
      council: ReturnType<CouncilRegistry["snapshot"]>;
      grants: ReturnType<MemoryGrantRegistry["snapshot"]>;
      sdd: SddSnapshot;
    };
    const sdd = new SddRegistry();
    sdd.restore(revived.sdd);
    assert.equal(sdd.getDeviation("dev-1")?.status, "contested");
    assert.deepEqual(sdd.getDeviation("dev-1")?.contest, {
      seat: "writer",
      reason: "disputed",
      at: T1,
    });
    assert.equal(sdd.getPark("park-user")?.class, "user-needed");
    assert.equal(sdd.isBranchParked("writer/task-1"), true);
    assert.equal(sdd.getCompact("compact-1")?.specRevision, "rev-7");
    assert.equal(sdd.getAuthorization("auth-1")?.status, "authorization-recorded");
    assert.equal(sdd.lookupByRevision("rev-7")?.specPath, "docs/features/sdd-workflow.md");
    assert.ok(Object.isFrozen(sdd.getCompact("compact-1")));
  });
});

describe("dispatch-4sk STAGE B N1: the four malformed-restore null shapes", () => {
  it("justification null reads as the documented tag, never TypeError", () => {
    assert.ok(
      validateDeviationRecord({ ...dev(), justification: null } as never).includes(
        "SDD-DEVIATION-NO-JUSTIFICATION",
      ),
    );
    assert.throws(
      () =>
        new SddRegistry().restore({
          version: 1,
          deviations: [{ ...dev(), justification: null }],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });

  it("acceptedBy null reads as the documented tag, never TypeError", () => {
    assert.ok(
      validateAcceptanceRecord({
        id: "acc-1",
        scope: "task",
        residualRisks: ["r"],
        exceptions: ["e"],
        acceptedBy: null,
        recordedAt: T0,
      } as never).includes("SDD-ACCEPTANCE-NO-ACCEPTOR"),
    );
    assert.throws(
      () =>
        new SddRegistry().restore({
          version: 1,
          deviations: [],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [
            {
              id: "acc-1",
              scope: "task",
              residualRisks: ["r"],
              exceptions: ["e"],
              acceptedBy: null,
              recordedAt: T0,
            },
          ],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });

  it("null excerpts element reads as the documented tag, never TypeError", () => {
    assert.ok(
      validateConflictRecord({
        id: "conf-1",
        originals: ["a", "b"],
        excerpts: [
          { text: "a", origin: "o", revision: "r" },
          null,
        ],
        askHuman: true,
        recordedAt: T0,
      } as never).includes("SDD-CONFLICT-NO-PROVENANCE"),
    );
    assert.throws(
      () =>
        new SddRegistry().restore({
          version: 1,
          deviations: [],
          parks: [],
          conflicts: [
            {
              id: "conf-1",
              originals: ["a", "b"],
              excerpts: [{ text: "a", origin: "o", revision: "r" }, null],
              askHuman: true,
              recordedAt: T0,
            },
          ],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });

  it("null per-item element reads as the documented tag, never TypeError", () => {
    assert.ok(
      validateImpactCheckRecord({
        id: "imp-1",
        changedRevision: "rev-8",
        affectedBranches: ["writer/task-1"],
        perItemNeed: [null],
        outcome: "o",
        recordedAt: T0,
      } as never).includes("SDD-IMPACT-NO-ITEM-BRANCH"),
    );
    assert.throws(
      () =>
        new SddRegistry().restore({
          version: 1,
          deviations: [],
          parks: [],
          conflicts: [],
          impactChecks: [
            {
              id: "imp-1",
              changedRevision: "rev-8",
              affectedBranches: ["writer/task-1"],
              perItemNeed: [null],
              outcome: "o",
              recordedAt: T0,
            },
          ],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });
});
