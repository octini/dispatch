// dispatch-4sk STAGE A: SDD data layer — record schemas, the four-dimension
// materiality classifier, contest routing, the hash-pointer store, and the
// registry persist/restore round-trip.
//
// Authority: .tgo/dispatch-f3/digest.md (F3-SD-02/03/03a/04/04a/06/07/10/12).
// Lifecycle gates are Stage B; verdict/acceptance wiring is Stage C — this
// battery pins the data layer only. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SddRegistry,
  classifyMateriality,
  validateAcceptanceRecord,
  validateConflictRecord,
  validateDeviationRecord,
  validateImpactCheckRecord,
  validateParkRecord,
  validateSpecPointer,
} from "../v2/sdd.js";
import type {
  AcceptanceRecord,
  ConflictRecord,
  ContestSeat,
  DeviationRecord,
  DeviationStatus,
  ImpactCheckRecord,
  MaterialityInput,
  ParkRecord,
  SddSnapshot,
  SpecPointer,
} from "../v2/sdd.js";

const HASH_EMPTY =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const HASH_TEST =
  "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a";

function deviation(overrides: Partial<DeviationRecord> = {}): DeviationRecord {
  return {
    id: "dev-1",
    delegationId: "del-1",
    taskId: "task-1",
    seat: "writer",
    whatDeviated: "renamed a local variable for clarity",
    justification: {
      outcome: "same behavior, same tests",
      scope: "same file, same touch set",
      acceptance: "same acceptance checks pass",
      consequences: "no downstream effect",
    },
    beadsLink: "bd-dev-1",
    dispatcherSignature: "dispatcher:rev-7",
    recordedAt: "2026-12-05T00:00:00Z",
    status: "nonmaterial",
    classifierOutcome: "nonmaterial",
    ...overrides,
  };
}

// Stage B (G1): recordDeviation runs the classifier first — the stored
// outcome must equal the classifier output, and material/uncertain
// deviations carry their auto-park.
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
const AUTOPARK = {
  affectedBranch: "writer/task-1",
  parkPoint: "pause at the revised plan step 3",
  whatStaysFree: "independent research branch seeker/task-2",
  perCaseMaterialityJustification: "outcome changes for this task: step 3 feeds acceptance check A2",
  class: "user-needed" as const,
};

function park(overrides: Partial<ParkRecord> = {}): ParkRecord {
  return {
    id: "park-1",
    affectedBranch: "writer/task-1",
    parkPoint: "before applying the revised plan step 3",
    whatStaysFree: "independent research branch seeker/task-2",
    perCaseMaterialityJustification: "outcome changes for this task: step 3 output feeds acceptance check A2",
    class: "user-needed",
    parkedAt: "2026-12-05T00:00:00Z",
    ...overrides,
  };
}

function conflict(overrides: Partial<ConflictRecord> = {}): ConflictRecord {
  return {
    id: "conf-1",
    originals: ["docs/features/sdd-workflow.md@rev-7", "DECISIONS.md@2026-09-21"],
    excerpts: [
      { text: "one combined approval by default", origin: "sdd-workflow.md", revision: "rev-7" },
      { text: "two separate approvals required", origin: "DECISIONS.md", revision: "2026-09-21" },
    ],
    supersession: {
      whatWins: "sdd-workflow.md combined approval",
      overRange: "approval sequencing for F3",
      fromWhen: "rev-7",
    },
    askHuman: false,
    recordedAt: "2026-12-05T00:00:00Z",
    ...overrides,
  };
}

function conflictWithoutSupersession(overrides: Partial<ConflictRecord> = {}): ConflictRecord {
  const { supersession: _dropped, ...rest } = conflict(overrides);
  void _dropped;
  return rest;
}

function impactCheck(overrides: Partial<ImpactCheckRecord> = {}): ImpactCheckRecord {
  return {
    id: "imp-1",
    changedRevision: "rev-8",
    affectedBranches: ["writer/task-1", "writer/task-2"],
    perItemNeed: [
      { branch: "writer/task-1", need: "material" },
      {
        branch: "writer/task-2",
        need: "proceed-editorial",
        applicabilityAssessment: "imp-1-assess: typo fix, acceptance A2 rerun clean",
      },
    ],
    outcome: "task-1 needs renewed approval; task-2 proceeds editorial",
    recordedAt: "2026-12-05T00:00:00Z",
    ...overrides,
  };
}

function acceptance(overrides: Partial<AcceptanceRecord> = {}): AcceptanceRecord {
  return {
    id: "acc-1",
    scope: "task",
    residualRisks: ["flaky timing edge on slow disks"],
    exceptions: ["timing check waived for task-1 only"],
    acceptedBy: { kind: "user-direct" },
    recordedAt: "2026-12-05T00:00:00Z",
    ...overrides,
  };
}

function pointer(overrides: Partial<SpecPointer> = {}): SpecPointer {
  return {
    specPath: "docs/features/sdd-workflow.md",
    sha256: HASH_EMPTY,
    revisionId: "rev-7",
    ...overrides,
  };
}

describe("dispatch-4sk CLASSIFIER: four dimensions, deterministic", () => {
  it("each single changed dimension is material", () => {
    const dims = ["outcome", "scope", "acceptance", "consequences"] as const;
    for (const dim of dims) {
      const input: MaterialityInput = {
        outcome: "unchanged",
        scope: "unchanged",
        acceptance: "unchanged",
        consequences: "unchanged",
        [dim]: "changed",
      };
      assert.equal(classifyMateriality(input), "material", `dim ${dim}`);
    }
  });

  it("uncertain in any dimension is uncertain (pauses-as-material)", () => {
    assert.equal(
      classifyMateriality({
        outcome: "unchanged",
        scope: "uncertain",
        acceptance: "unchanged",
        consequences: "unchanged",
      }),
      "uncertain",
    );
  });

  it("changed dominates uncertain: any change is material", () => {
    assert.equal(
      classifyMateriality({
        outcome: "changed",
        scope: "uncertain",
        acceptance: "unchanged",
        consequences: "unchanged",
      }),
      "material",
    );
  });

  it("all four unchanged is nonmaterial", () => {
    assert.equal(
      classifyMateriality({
        outcome: "unchanged",
        scope: "unchanged",
        acceptance: "unchanged",
        consequences: "unchanged",
      }),
      "nonmaterial",
    );
  });

  it("no blanket filename/typo safe class: classification follows dimensions only", () => {
    const input = {
      outcome: "unchanged",
      scope: "unchanged",
      acceptance: "changed",
      consequences: "unchanged",
      filename: "typo-fix.ts",
    } as unknown as MaterialityInput;
    assert.equal(classifyMateriality(input), "material");
  });
});

describe("dispatch-4sk DEVIATION schema: validation + immutability", () => {
  it("a complete nonmaterial record validates and records frozen", () => {
    const registry = new SddRegistry();
    assert.deepEqual(validateDeviationRecord(deviation()), []);
    assert.deepEqual(registry.recordDeviation(deviation(), MAT_UNCHANGED), {
      recorded: true,
      reason: "SDD-DEVIATION-RECORDED",
    });
    const stored = registry.getDeviation("dev-1");
    assert.ok(stored !== undefined);
    assert.ok(Object.isFrozen(stored));
    assert.ok(Object.isFrozen(stored.justification));
  });

  it("each unnamed justification dimension fails validation", () => {
    const dims = ["outcome", "scope", "acceptance", "consequences"] as const;
    for (const dim of dims) {
      const bad = deviation({
        justification: {
          outcome: "o",
          scope: "s",
          acceptance: "a",
          consequences: "c",
          [dim]: "",
        },
      });
      assert.ok(
        validateDeviationRecord(bad).includes("SDD-DEVIATION-NO-JUSTIFICATION"),
        `dim ${dim}`,
      );
      assert.deepEqual(new SddRegistry().recordDeviation(bad, MAT_UNCHANGED), {
        recorded: false,
        reason: "SDD-DEVIATION-INVALID",
      });
    }
  });

  it("missing beads link, signature, or description fails validation", () => {
    assert.ok(validateDeviationRecord(deviation({ beadsLink: "" })).length > 0);
    assert.ok(validateDeviationRecord(deviation({ dispatcherSignature: "" })).length > 0);
    assert.ok(validateDeviationRecord(deviation({ whatDeviated: "" })).length > 0);
  });

  it("routing-only statuses cannot be recorded directly", () => {
    const routed: readonly DeviationStatus[] = [
      "contested",
      "adjudicated-material",
      "adjudicated-nonmaterial",
      "user-arbitrated-material",
      "user-arbitrated-nonmaterial",
    ];
    for (const status of routed) {
      assert.deepEqual(new SddRegistry().recordDeviation(deviation({ status }), MAT_UNCHANGED), {
        recorded: false,
        reason: "SDD-DEVIATION-BAD-STATUS",
      });
    }
  });

  it("material-or-uncertain records directly (pause path)", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordDeviation(
        deviation({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
        AUTOPARK,
      ),
      { recorded: true, reason: "SDD-DEVIATION-RECORDED" },
    );
    assert.equal(registry.getDeviation("dev-m")?.status, "material-or-uncertain");
  });

  it("duplicate ids refuse; later input mutation cannot move the stored record", () => {
    const registry = new SddRegistry();
    const input = deviation();
    assert.equal(registry.recordDeviation(input, MAT_UNCHANGED).recorded, true);
    assert.deepEqual(registry.recordDeviation(deviation(), MAT_UNCHANGED), {
      recorded: false,
      reason: "SDD-DEVIATION-DUPLICATE",
    });
    (input.justification as { outcome: string }).outcome = "rewritten after record";
    assert.equal(registry.getDeviation("dev-1")?.justification.outcome, "same behavior, same tests");
  });
});

describe("dispatch-4sk PARK schema (Stage B owns the lifecycle)", () => {
  it("mechanical and user-needed parks record frozen", () => {
    const registry = new SddRegistry();
    assert.deepEqual(validateParkRecord(park()), []);
    assert.deepEqual(registry.recordPark(park()), {
      recorded: true,
      reason: "SDD-PARK-RECORDED",
    });
    assert.deepEqual(
      registry.recordPark(park({ id: "park-2", class: "mechanical" })),
      { recorded: true, reason: "SDD-PARK-RECORDED" },
    );
    assert.ok(Object.isFrozen(registry.getPark("park-1")));
  });

  it("blanket justification (empty per-case text) refuses", () => {
    assert.ok(
      validateParkRecord(park({ perCaseMaterialityJustification: "" })).includes(
        "SDD-PARK-NO-JUSTIFICATION",
      ),
    );
    assert.deepEqual(new SddRegistry().recordPark(park({ perCaseMaterialityJustification: "" })), {
      recorded: false,
      reason: "SDD-PARK-INVALID",
    });
  });

  it("partial clearance (trio not all-or-nothing) refuses", () => {
    assert.ok(
      validateParkRecord(park({ clearedAt: "2026-12-05T01:00:00Z" })).includes(
        "SDD-PARK-BAD-CLEARANCE",
      ),
    );
  });

  it("duplicate park ids refuse", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordPark(park()).recorded, true);
    assert.deepEqual(registry.recordPark(park()), {
      recorded: false,
      reason: "SDD-PARK-DUPLICATE",
    });
  });
});

describe("dispatch-4sk CONFLICT schema: preserve + supersede-or-ask", () => {
  it("supersession-governed and ask-human records both validate", () => {
    assert.deepEqual(validateConflictRecord(conflict()), []);
    const asked = conflictWithoutSupersession({
      id: "conf-2",
      askHuman: true,
      linkedParkId: "park-1",
    });
    assert.deepEqual(validateConflictRecord(asked), []);
    const registry = new SddRegistry();
    assert.equal(registry.recordConflict(conflict()).recorded, true);
    assert.equal(registry.recordConflict(asked).recorded, true);
    const stored = registry.getConflict("conf-1");
    assert.ok(stored !== undefined && Object.isFrozen(stored));
    assert.ok(Object.isFrozen(stored.excerpts));
  });

  it("both supersession and askHuman (or neither) refuses", () => {
    assert.ok(
      validateConflictRecord(conflict({ askHuman: true })).includes("SDD-CONFLICT-NO-RESOLUTION"),
    );
    assert.ok(
      validateConflictRecord(conflictWithoutSupersession({ askHuman: false })).includes(
        "SDD-CONFLICT-NO-RESOLUTION",
      ),
    );
  });

  it("fewer than two excerpts refuses; excerpt without provenance refuses", () => {
    assert.ok(
      validateConflictRecord(conflict({ excerpts: [conflict().excerpts[0]!] })).includes(
        "SDD-CONFLICT-NEEDS-EXCERPTS",
      ),
    );
    assert.ok(
      validateConflictRecord(
        conflict({
          excerpts: [
            { text: "a", origin: "o", revision: "r" },
            { text: "b", origin: "o", revision: "" },
          ],
        }),
      ).includes("SDD-CONFLICT-NO-PROVENANCE"),
    );
  });

  it("empty originals refuse; duplicate ids refuse", () => {
    assert.ok(validateConflictRecord(conflict({ originals: [] })).length > 0);
    const registry = new SddRegistry();
    assert.equal(registry.recordConflict(conflict()).recorded, true);
    assert.deepEqual(registry.recordConflict(conflict()), {
      recorded: false,
      reason: "SDD-CONFLICT-DUPLICATE",
    });
  });
});

describe("dispatch-4sk IMPACT schema (Stage B owns the continuation gate)", () => {
  it("material + editorial-with-assessment items record frozen", () => {
    assert.deepEqual(validateImpactCheckRecord(impactCheck()), []);
    const registry = new SddRegistry();
    assert.deepEqual(registry.recordImpactCheck(impactCheck()), {
      recorded: true,
      reason: "SDD-IMPACT-RECORDED",
    });
    assert.ok(Object.isFrozen(registry.getImpactCheck("imp-1")));
  });

  it("editorial without its linked applicability assessment refuses", () => {
    const bad = impactCheck({
      perItemNeed: [{ branch: "writer/task-1", need: "proceed-editorial" }],
      affectedBranches: ["writer/task-1"],
    });
    assert.ok(validateImpactCheckRecord(bad).includes("SDD-IMPACT-NO-ASSESSMENT"));
    assert.deepEqual(new SddRegistry().recordImpactCheck(bad), {
      recorded: false,
      reason: "SDD-IMPACT-INVALID",
    });
  });

  it("per-item branch outside the affected branches refuses", () => {
    const bad = impactCheck({
      perItemNeed: [{ branch: "writer/ghost", need: "material" }],
    });
    assert.ok(validateImpactCheckRecord(bad).includes("SDD-IMPACT-UNKNOWN-BRANCH"));
  });

  it("duplicate ids refuse", () => {
    const registry = new SddRegistry();
    assert.equal(registry.recordImpactCheck(impactCheck()).recorded, true);
    assert.deepEqual(registry.recordImpactCheck(impactCheck()), {
      recorded: false,
      reason: "SDD-IMPACT-DUPLICATE",
    });
  });
});

describe("dispatch-4sk ACCEPTANCE schema (Stage C owns the completion wiring)", () => {
  it("task and feature accepted-with-exceptions record frozen", () => {
    const registry = new SddRegistry();
    assert.deepEqual(validateAcceptanceRecord(acceptance()), []);
    assert.deepEqual(registry.recordAcceptance(acceptance()), {
      recorded: true,
      reason: "SDD-ACCEPTANCE-RECORDED",
    });
    assert.deepEqual(
      registry.recordAcceptance(acceptance({ id: "acc-2", scope: "feature" })),
      { recorded: true, reason: "SDD-ACCEPTANCE-RECORDED" },
    );
    assert.equal(registry.getAcceptance("acc-1")?.scope, "task");
    assert.equal(registry.getAcceptance("acc-2")?.scope, "feature");
    assert.ok(Object.isFrozen(registry.getAcceptance("acc-1")));
  });

  it("empty risks or empty exceptions refuse: never clean-pass", () => {
    assert.ok(validateAcceptanceRecord(acceptance({ residualRisks: [] })).length > 0);
    assert.ok(validateAcceptanceRecord(acceptance({ exceptions: [] })).length > 0);
    assert.deepEqual(new SddRegistry().recordAcceptance(acceptance({ exceptions: [] })), {
      recorded: false,
      reason: "SDD-ACCEPTANCE-INVALID",
    });
  });

  it("the type has no clean-pass variant", () => {
    const rec = acceptance();
    assert.ok(!("verdict" in rec));
    assert.ok(!("cleanPass" in rec));
  });

  it("explicit instruction without provenance refuses; user-direct needs none", () => {
    const bad = acceptance({
      acceptedBy: { kind: "explicit-instruction", provenance: "" },
    });
    assert.ok(validateAcceptanceRecord(bad).includes("SDD-ACCEPTANCE-NO-PROVENANCE"));
    const good = acceptance({
      id: "acc-3",
      acceptedBy: { kind: "explicit-instruction", provenance: "user instruction 2026-12-05" },
    });
    assert.deepEqual(validateAcceptanceRecord(good), []);
  });
});

describe("dispatch-4sk CONTEST routing: flag promotes, Expert adjudicates, user arbitrates", () => {
  function contestedRegistry(): SddRegistry {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(deviation(), MAT_UNCHANGED).recorded, true);
    return registry;
  }

  it("any seat or user may flag: nonmaterial promotes to contested", () => {
    const registry = contestedRegistry();
    assert.deepEqual(registry.contestDeviation("dev-1", "writer", "acceptance reading disputed"), {
      contested: true,
      reason: "SDD-CONTESTED",
    });
    assert.equal(registry.getDeviation("dev-1")?.status, "contested");
    const second = contestedRegistry();
    assert.equal(
      second.contestDeviation("dev-1", "user", "same dispute from the user").contested,
      true,
    );
  });

  it("flag refuses unknown records, empty flaggers, and empty reasons", () => {
    const registry = contestedRegistry();
    assert.deepEqual(registry.contestDeviation("dev-ghost", "writer", "r"), {
      contested: false,
      reason: "SDD-NO-RECORD",
    });
    assert.deepEqual(registry.contestDeviation("dev-1", "" as ContestSeat, "r"), {
      contested: false,
      reason: "SDD-CONTEST-NO-FLAGGER",
    });
    assert.deepEqual(registry.contestDeviation("dev-1", "writer", ""), {
      contested: false,
      reason: "SDD-CONTEST-NO-REASON",
    });
  });

  it("flag refuses records that are already paused, routed, or terminal", () => {
    const registry = new SddRegistry();
    assert.equal(
      registry.recordDeviation(
        deviation({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
        AUTOPARK,
      ).recorded,
      true,
    );
    assert.deepEqual(registry.contestDeviation("dev-m", "writer", "r"), {
      contested: false,
      reason: "SDD-CONTEST-STATE",
    });
    assert.equal(contestedRegistry().contestDeviation("dev-1", "writer", "first").contested, true);
    const routed = contestedRegistry();
    assert.equal(routed.contestDeviation("dev-1", "writer", "first").contested, true);
    assert.deepEqual(routed.contestDeviation("dev-1", "seeker", "second"), {
      contested: false,
      reason: "SDD-CONTEST-STATE",
    });
  });

  it("Expert adjudicates contested deviations to adjudicated-*", () => {
    const registry = contestedRegistry();
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.deepEqual(registry.adjudicateDeviation("dev-1", "expert", "material"), {
      adjudicated: true,
      reason: "SDD-ADJUDICATED",
    });
    assert.equal(registry.getDeviation("dev-1")?.status, "adjudicated-material");
    const registry2 = new SddRegistry();
    assert.equal(
      registry2.recordDeviation(deviation({ id: "dev-2" }), MAT_UNCHANGED).recorded,
      true,
    );
    assert.equal(registry2.contestDeviation("dev-2", "seeker", "disputed").contested, true);
    assert.deepEqual(registry2.adjudicateDeviation("dev-2", "expert", "nonmaterial"), {
      adjudicated: true,
      reason: "SDD-ADJUDICATED",
    });
    assert.equal(registry2.getDeviation("dev-2")?.status, "adjudicated-nonmaterial");
  });

  it("the Dispatcher NEVER adjudicates its own deviation: refused, status held", () => {
    const registry = contestedRegistry();
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.deepEqual(registry.adjudicateDeviation("dev-1", "dispatcher", "nonmaterial"), {
      adjudicated: false,
      reason: "SDD-ADJUDICATE-DENIED",
    });
    assert.equal(registry.getDeviation("dev-1")?.status, "contested");
  });

  it("non-Expert seats cannot adjudicate; adjudication needs contested state", () => {
    const registry = contestedRegistry();
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.deepEqual(registry.adjudicateDeviation("dev-1", "writer", "material"), {
      adjudicated: false,
      reason: "SDD-ADJUDICATE-DENIED",
    });
    const fresh = contestedRegistry();
    assert.deepEqual(fresh.adjudicateDeviation("dev-1", "expert", "material"), {
      adjudicated: false,
      reason: "SDD-ADJUDICATE-STATE",
    });
    assert.deepEqual(fresh.adjudicateDeviation("dev-ghost", "expert", "material"), {
      adjudicated: false,
      reason: "SDD-NO-RECORD",
    });
  });

  it("user arbitration after a disputed adjudication is terminal", () => {
    const registry = contestedRegistry();
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.equal(registry.adjudicateDeviation("dev-1", "expert", "material").adjudicated, true);
    assert.deepEqual(registry.userArbitrate("dev-1", "nonmaterial"), {
      arbitrated: true,
      reason: "SDD-ARBITRATED",
    });
    assert.equal(registry.getDeviation("dev-1")?.status, "user-arbitrated-nonmaterial");
    assert.deepEqual(registry.contestDeviation("dev-1", "writer", "again"), {
      contested: false,
      reason: "SDD-CONTEST-STATE",
    });
    assert.deepEqual(registry.adjudicateDeviation("dev-1", "expert", "material"), {
      adjudicated: false,
      reason: "SDD-ADJUDICATE-STATE",
    });
    assert.deepEqual(registry.userArbitrate("dev-1", "material"), {
      arbitrated: false,
      reason: "SDD-ARBITRATE-STATE",
    });
  });

  it("arbitration before adjudication refuses", () => {
    const registry = contestedRegistry();
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    const fresh = contestedRegistry();
    assert.deepEqual(fresh.userArbitrate("dev-1", "material"), {
      arbitrated: false,
      reason: "SDD-ARBITRATE-STATE",
    });
    assert.deepEqual(fresh.userArbitrate("dev-ghost", "material"), {
      arbitrated: false,
      reason: "SDD-NO-RECORD",
    });
  });
});

describe("dispatch-4sk HASH store: pointers only, spec file stays source of truth", () => {
  it("register then lookupByRevision round-trips the pointer", () => {
    const registry = new SddRegistry();
    assert.deepEqual(registry.registerSpecPointer(pointer()), {
      registered: true,
      reason: "SDD-POINTER-REGISTERED",
    });
    assert.deepEqual(registry.lookupByRevision("rev-7"), pointer());
  });

  it("unknown revisions miss; duplicate revisions refuse", () => {
    const registry = new SddRegistry();
    assert.equal(registry.lookupByRevision("rev-missing"), undefined);
    assert.equal(registry.registerSpecPointer(pointer()).registered, true);
    assert.deepEqual(registry.registerSpecPointer(pointer()), {
      registered: false,
      reason: "SDD-POINTER-DUPLICATE",
    });
  });

  it("malformed pointers refuse: bad hash, empty path, empty revision", () => {
    assert.ok(validateSpecPointer(pointer({ sha256: "not-a-hash" })).length > 0);
    assert.ok(validateSpecPointer(pointer({ sha256: HASH_EMPTY.slice(0, 63) })).length > 0);
    assert.ok(validateSpecPointer(pointer({ specPath: "" })).length > 0);
    assert.ok(validateSpecPointer(pointer({ revisionId: "" })).length > 0);
    const registry = new SddRegistry();
    assert.deepEqual(registry.registerSpecPointer(pointer({ sha256: "xyz" })), {
      registered: false,
      reason: "SDD-POINTER-BAD",
    });
  });
});

describe("dispatch-4sk REGISTRY: persist/restore round-trip", () => {
  function populated(): SddRegistry {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(deviation(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "disputed").contested, true);
    assert.equal(registry.adjudicateDeviation("dev-1", "expert", "nonmaterial").adjudicated, true);
    assert.equal(
      registry.recordDeviation(
        deviation({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
        AUTOPARK,
      ).recorded,
      true,
    );
    assert.equal(registry.recordPark(park()).recorded, true);
    assert.equal(registry.recordConflict(conflict()).recorded, true);
    assert.equal(registry.recordImpactCheck(impactCheck()).recorded, true);
    assert.equal(registry.recordAcceptance(acceptance()).recorded, true);
    assert.equal(registry.registerSpecPointer(pointer()).registered, true);
    return registry;
  }

  it("snapshot restores every record, pointer, and routed status", () => {
    const restored = new SddRegistry();
    restored.restore(populated().snapshot());
    assert.equal(restored.getDeviation("dev-1")?.status, "adjudicated-nonmaterial");
    assert.equal(restored.getDeviation("dev-m")?.status, "material-or-uncertain");
    assert.equal(restored.getPark("park-1")?.affectedBranch, "writer/task-1");
    assert.equal(restored.getConflict("conf-1")?.excerpts.length, 2);
    assert.equal(restored.getImpactCheck("imp-1")?.changedRevision, "rev-8");
    assert.equal(restored.getAcceptance("acc-1")?.scope, "task");
    assert.deepEqual(restored.lookupByRevision("rev-7"), pointer());
    assert.ok(Object.isFrozen(restored.getDeviation("dev-1")));
  });

  it("snapshots are plain objects: JSON round-trip restores", () => {
    const restored = new SddRegistry();
    restored.restore(JSON.parse(JSON.stringify(populated().snapshot())));
    assert.equal(restored.getDeviation("dev-1")?.status, "adjudicated-nonmaterial");
    assert.deepEqual(restored.lookupByRevision("rev-7"), pointer());
  });

  it("restore refuses bad versions and malformed snapshots", () => {
    const registry = new SddRegistry();
    assert.throws(
      () => registry.restore({ version: 2 } as never),
      /unsupported sdd snapshot/,
    );
    assert.throws(
      () =>
        registry.restore({
          version: 1,
          deviations: [deviation({ beadsLink: "" })],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        }),
      /malformed sdd snapshot/,
    );
    assert.throws(
      () =>
        registry.restore({
          version: 1,
          deviations: [],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [],
          pointers: [pointer({ sha256: "short" })],
        }),
      /malformed sdd snapshot/,
    );
  });
});

describe("dispatch-4sk REVIEW ROUND 1: F1 coverage, F2 frozen pointers, F3 askHuman type, F4 missing arrays", () => {
  it("F1: every affected branch needs a per-item entry", () => {
    const uncovered = impactCheck({
      affectedBranches: ["a", "b"],
      perItemNeed: [{ branch: "a", need: "material" }],
    });
    assert.ok(validateImpactCheckRecord(uncovered).includes("SDD-IMPACT-BRANCH-UNCOVERED"));
    assert.deepEqual(new SddRegistry().recordImpactCheck(uncovered), {
      recorded: false,
      reason: "SDD-IMPACT-INVALID",
    });
  });

  it("F1: fully covered branches stay valid", () => {
    assert.deepEqual(validateImpactCheckRecord(impactCheck()), []);
  });

  it("F2: stored pointers are frozen at rest and via lookup", () => {
    const registry = new SddRegistry();
    assert.equal(registry.registerSpecPointer(pointer()).registered, true);
    const stored = registry.lookupByRevision("rev-7");
    assert.ok(stored !== undefined && Object.isFrozen(stored));
    assert.equal(Reflect.set(stored, "specPath", "evil.md"), false);
    assert.equal(registry.lookupByRevision("rev-7")?.specPath, "docs/features/sdd-workflow.md");
  });

  it("F2: restored pointers are frozen", () => {
    const registry = new SddRegistry();
    assert.equal(registry.registerSpecPointer(pointer()).registered, true);
    const restored = new SddRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    const found = restored.lookupByRevision("rev-7");
    assert.ok(found !== undefined && Object.isFrozen(found));
    assert.equal(Reflect.set(found, "revisionId", "rev-evil"), false);
    assert.equal(restored.lookupByRevision("rev-7")?.revisionId, "rev-7");
  });

  it("F3: non-boolean askHuman refuses in both defeasance directions", () => {
    const missing = conflictWithoutSupersession({}) as unknown as Record<string, unknown>;
    missing["askHuman"] = undefined;
    const missingRecord = missing as unknown as ConflictRecord;
    assert.ok(validateConflictRecord(missingRecord).includes("SDD-CONFLICT-ASKHUMAN-TYPE"));
    const truthy = { ...conflict(), askHuman: "yes" } as unknown as ConflictRecord;
    assert.ok(validateConflictRecord(truthy).includes("SDD-CONFLICT-ASKHUMAN-TYPE"));
    const registry = new SddRegistry();
    assert.deepEqual(registry.recordConflict(missingRecord), {
      recorded: false,
      reason: "SDD-CONFLICT-INVALID",
    });
    assert.deepEqual(registry.recordConflict(truthy), {
      recorded: false,
      reason: "SDD-CONFLICT-INVALID",
    });
  });

  it("F4: missing arrays return documented malformed tags, never TypeError", () => {
    const noOriginals = { ...conflict(), originals: undefined } as unknown as ConflictRecord;
    assert.ok(validateConflictRecord(noOriginals).includes("SDD-CONFLICT-NO-ORIGINALS"));
    const noExcerpts = { ...conflict(), excerpts: undefined } as unknown as ConflictRecord;
    assert.ok(validateConflictRecord(noExcerpts).includes("SDD-CONFLICT-NEEDS-EXCERPTS"));
    const noBranches = {
      ...impactCheck(),
      affectedBranches: undefined,
    } as unknown as ImpactCheckRecord;
    assert.ok(validateImpactCheckRecord(noBranches).includes("SDD-IMPACT-NO-BRANCHES"));
    const noItems = {
      ...impactCheck(),
      perItemNeed: undefined,
    } as unknown as ImpactCheckRecord;
    assert.ok(validateImpactCheckRecord(noItems).includes("SDD-IMPACT-NO-ITEMS"));
    const noRisks = {
      ...acceptance(),
      residualRisks: undefined,
    } as unknown as AcceptanceRecord;
    assert.ok(validateAcceptanceRecord(noRisks).includes("SDD-ACCEPTANCE-NO-RISKS"));
    const noExceptions = {
      ...acceptance(),
      exceptions: undefined,
    } as unknown as AcceptanceRecord;
    assert.ok(validateAcceptanceRecord(noExceptions).includes("SDD-ACCEPTANCE-NO-EXCEPTIONS"));
  });

  it("F4: truncated snapshot records throw malformed, never TypeError", () => {
    const registry = new SddRegistry();
    assert.throws(
      () =>
        registry.restore({
          version: 1,
          deviations: [],
          parks: [],
          conflicts: [{ ...conflict(), excerpts: undefined }],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });
});
