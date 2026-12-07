// dispatch-4sk STAGE B revision round 1 (Horowitz F1–F3 + M1–M8).
//
// Authority: .tgo/dispatch-4sk/progress.md Stage B. Covers the review
// findings only; the Stage B battery stays frozen. Pi-era src/ untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  SddRegistry,
  isIsoTimestamp,
  validateDeviationRecord,
  type AutoParkInput,
  type CompactSpecRecord,
  type DeviationRecord,
  type MaterialityInput,
  type ParkRecord,
  type SddSnapshot,
} from "../v2/sdd.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolEditor,
} from "../v2/tools.js";

const T0 = "2026-12-05T00:00:00Z";
const T1 = "2026-12-05T01:00:00Z";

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

function userPark(overrides: Partial<ParkRecord> = {}): ParkRecord {
  return {
    id: "park-user",
    affectedBranch: "writer/task-1",
    parkPoint: "conflicting sources need the user",
    whatStaysFree: "independent research branch seeker/task-9",
    perCaseMaterialityJustification: "policy gap: conflicting sources, needs the user",
    class: "user-needed",
    parkedAt: T0,
    ...overrides,
  };
}

function compact(overrides: Partial<CompactSpecRecord> = {}): CompactSpecRecord {
  return {
    id: "compact-1",
    intent: "rename one local for clarity",
    boundaries: "single file src/v2/sdd.ts, no callers change",
    acceptance: "tsc clean + the touched suite green",
    tinyEligibility: {
      boundedTouchSet: true,
      explicitTransformation: true,
      reversibility: true,
      deterministicVerification: true,
    },
    specRevision: "rev-7",
    recordedAt: T0,
    ...overrides,
  };
}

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
  agent: string,
): Promise<Record<string, unknown>> {
  const found = defs.find((d) => d.name === "sdd");
  assert.ok(found !== undefined, "dispatch_sdd registered");
  const out = await found.execute(input, { sessionID: "parent-1", agent });
  return JSON.parse(out.content) as Record<string, unknown>;
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

describe("dispatch-4sk REV1 M8: the reporting seat derives the auto-park key", () => {
  it("the auto-park branch derives single-sourced from seat/taskId", () => {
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
  });

  it("a miskeyed auto-park is refused; a forged seat is invalid", () => {
    const registry = new SddRegistry();
    assert.deepEqual(
      registry.recordDeviation(
        dev({ id: "dev-m", status: "material-or-uncertain", classifierOutcome: "material" }),
        MAT_CHANGED,
        { ...AUTOPARK, affectedBranch: "writer/task-9" },
      ),
      { recorded: false, reason: "SDD-DEVIATION-PARK-MISMATCH" },
    );
    assert.ok(
      validateDeviationRecord(dev({ seat: "ghost" as never })).includes("SDD-DEVIATION-NO-SEAT"),
    );
    assert.deepEqual(registry.recordDeviation(dev({ seat: "ghost" as never }), MAT_UNCHANGED), {
      recorded: false,
      reason: "SDD-DEVIATION-INVALID",
    });
  });

  it("the tool requires the seat and verifies the park key", async () => {
    const defs = sddDefs(new SddRegistry());
    const base = {
      operation: "record-deviation",
      id: "dev-t",
      delegationId: "del-1",
      taskId: "task-1",
      whatDeviated: "reordered two independent steps",
      justification: { outcome: "o", scope: "s", acceptance: "a", consequences: "c" },
      beadsLink: "bd-dev-t",
      dispatcherSignature: "dispatcher:rev-7",
      recordedAt: T0,
      status: "nonmaterial",
      classifierOutcome: "nonmaterial",
      materiality: { ...MAT_UNCHANGED },
    };
    assert.equal((await runSdd(defs, base, "dispatcher"))["reason"], "SDD-BAD-REQUEST");
    const miskeyed = {
      ...base,
      seat: "writer",
      status: "material-or-uncertain",
      classifierOutcome: "material",
      materiality: { ...MAT_CHANGED },
      park: {
        affectedBranch: "writer/task-9",
        parkPoint: "p",
        whatStaysFree: "f",
        class: "user-needed",
        perCaseMaterialityJustification: "j",
      },
    };
    assert.equal((await runSdd(defs, miskeyed, "dispatcher"))["reason"], "SDD-BAD-REQUEST");
    const good = { ...miskeyed, park: { ...miskeyed.park, affectedBranch: "writer/task-1" } };
    assert.equal((await runSdd(defs, good, "dispatcher"))["reason"], "SDD-DEVIATION-RECORDED");
  });
});

describe("dispatch-4sk REV1 M7: garbage at refuses; the tool stamps ISO", () => {
  function routed(): SddRegistry {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "r", T1).contested, true);
    return registry;
  }

  it("non-ISO at refuses at the kernel on every stamping path", () => {
    assert.equal(isIsoTimestamp("tomorrow"), false);
    assert.equal(isIsoTimestamp(T1), true);
    assert.deepEqual(
      new SddRegistry().contestDeviation("dev-ghost", "writer", "r", "tomorrow"),
      // unknown record still fires first — use a recorded one below
      { contested: false, reason: "SDD-NO-RECORD" },
    );
    const c = new SddRegistry();
    assert.equal(c.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.deepEqual(c.contestDeviation("dev-1", "writer", "r", "tomorrow"), {
      contested: false,
      reason: "SDD-CONTEST-BAD-TIME",
    });
    const a = routed();
    assert.deepEqual(a.adjudicateDeviation("dev-1", "expert", "material", "next week"), {
      adjudicated: false,
      reason: "SDD-ADJUDICATE-BAD-TIME",
    });
    assert.equal(a.adjudicateDeviation("dev-1", "expert", "material", T1).adjudicated, true);
    assert.deepEqual(a.userArbitrate("dev-1", "material", { kind: "user-direct", instruction: "go" }, "soon"), {
      arbitrated: false,
      reason: "SDD-ARBITRATE-BAD-TIME",
    });
    const m = new SddRegistry();
    assert.equal(m.parkBranch(userPark()).parked, true);
    assert.deepEqual(m.markParkEscalated("park-user", "later"), {
      escalated: false,
      reason: "SDD-PARK-BAD-TIME",
    });
  });
});

describe("dispatch-4sk REV1 M2: clearParkUser — the user release path", () => {
  it("user-needed parks clear via user release with verbatim provenance", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(
      registry.clearParkUser("park-user", {
        userInstruction: "user: proceed with plan B",
        provenanceKind: "explicit-instruction",
        clearedAt: T1,
      }),
      { cleared: true, reason: "SDD-PARK-USER-CLEARED" },
    );
    const stored = registry.getPark("park-user");
    assert.equal(stored?.clearedBy, "dispatcher");
    assert.equal(stored?.clearEvidence, "user: proceed with plan B");
    assert.deepEqual(stored?.userClearance, {
      kind: "explicit-instruction",
      instruction: "user: proceed with plan B",
      at: T1,
    });
    assert.equal(registry.isBranchParked("writer/task-1"), false);
  });

  it("mechanical, forged, and repeated user clears refuse", () => {
    const registry = new SddRegistry();
    assert.equal(
      registry.parkBranch({ ...userPark(), id: "park-mech", class: "mechanical" }).parked,
      true,
    );
    assert.deepEqual(
      registry.clearParkUser("park-mech", {
        userInstruction: "user: go",
        provenanceKind: "user-direct",
        clearedAt: T1,
      }),
      { cleared: false, reason: "SDD-PARK-MECHANICAL-PATH" },
    );
    assert.deepEqual(
      registry.clearParkUser("park-ghost", {
        userInstruction: "user: go",
        provenanceKind: "user-direct",
        clearedAt: T1,
      }),
      { cleared: false, reason: "SDD-NO-RECORD" },
    );
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(
      registry.clearParkUser("park-user", {
        userInstruction: "user: go",
        provenanceKind: "quote",
        clearedAt: T1,
      }),
      { cleared: false, reason: "SDD-PARK-BAD-PROVENANCE" },
    );
    assert.deepEqual(
      registry.clearParkUser("park-user", {
        userInstruction: "",
        provenanceKind: "user-direct",
        clearedAt: T1,
      }),
      { cleared: false, reason: "SDD-PARK-NO-INSTRUCTION" },
    );
    assert.equal(
      registry.clearParkUser("park-user", {
        userInstruction: "user: go",
        provenanceKind: "user-direct",
        clearedAt: T1,
      }).cleared,
      true,
    );
    assert.deepEqual(
      registry.clearParkUser("park-user", {
        userInstruction: "user: go",
        provenanceKind: "user-direct",
        clearedAt: T1,
      }),
      { cleared: false, reason: "SDD-PARK-STATE" },
    );
  });

  it("the 13th operation clears user-needed parks via the tool", async () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    const defs = sddDefs(registry);
    const out = await runSdd(
      defs,
      {
        operation: "clear-park-user",
        recordId: "park-user",
        userInstruction: "user: proceed with plan B",
        provenanceKind: "explicit-instruction",
      },
      "dispatcher",
    );
    assert.equal(out["reason"], "SDD-PARK-USER-CLEARED");
    assert.equal(registry.isBranchParked("writer/task-1"), false);
    assert.match(String((registry.getPark("park-user")?.userClearance as { at: string }).at ?? ""), ISO_RE);
    assert.equal(
      (await runSdd(defs, { operation: "clear-park-user", recordId: "park-user" }, "dispatcher"))[
        "reason"
      ],
      "SDD-BAD-REQUEST",
    );
    assert.equal(
      (await runSdd(
        defs,
        { operation: "clear-park-user", recordId: "park-user", userInstruction: "x", provenanceKind: "user-direct" },
        "writer",
      ))["reason"],
      "DISPATCH-CALLER-DENIED",
    );
  });
});

describe("dispatch-4sk REV1 M3: restore refuses inconsistent classifications", () => {
  it("nonmaterial status over a material outcome is malformed, never loaded", () => {
    const registry = new SddRegistry();
    assert.throws(
      () =>
        registry.restore({
          version: 1,
          deviations: [dev({ status: "nonmaterial", classifierOutcome: "material" })],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
    assert.equal(registry.getDeviation("dev-1"), undefined);
    assert.throws(
      () =>
        registry.restore({
          version: 1,
          deviations: [dev({ status: "contested", classifierOutcome: "material" })],
          parks: [],
          conflicts: [],
          impactChecks: [],
          acceptances: [],
          pointers: [],
        } as unknown as SddSnapshot),
      /malformed sdd snapshot/,
    );
  });
});

describe("dispatch-4sk REV1 M6: escalated parks never re-disclose", () => {
  it("the terminal suppresses disclosure even past the limit", () => {
    const registry = new SddRegistry();
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.deepEqual(registry.parkDisclosure("park-user", T1, 1), {
      fires: true,
      reason: "SDD-PARK-DISCLOSE",
      ageMs: 3600000,
    });
    assert.equal(registry.markParkEscalated("park-user", T1).escalated, true);
    assert.deepEqual(registry.parkDisclosure("park-user", T1, 1), {
      fires: false,
      reason: "SDD-PARK-ESCALATED",
    });
  });
});

describe("dispatch-4sk REV1 F3: the stale-isolate scenario upgrades, never regresses", () => {
  const ADAPTER_PATH: string = path.join(
    process.env.DISPATCH_LIVE_ROOT ?? path.join(os.homedir(), "opencode", "dispatch-live-244"),
    "deps/dispatch-adapter/index.js",
  );
  const ADAPTER_URL: string = pathToFileURL(ADAPTER_PATH).href;
  type MergeFn = (mem: SddSnapshot, file: SddSnapshot) => { snapshot: SddSnapshot; gained: number };

  function memoryReg(): SddRegistry {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "stale view", T0).contested, true);
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.equal(registry.recordCompact(compact()).recorded, true);
    assert.equal(
      registry.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    return registry;
  }

  function fileReg(): SddRegistry {
    const registry = new SddRegistry();
    assert.equal(registry.recordDeviation(dev(), MAT_UNCHANGED).recorded, true);
    assert.equal(registry.contestDeviation("dev-1", "writer", "stale view", T0).contested, true);
    assert.equal(registry.adjudicateDeviation("dev-1", "expert", "material", T1).adjudicated, true);
    assert.equal(registry.parkBranch(userPark()).parked, true);
    assert.equal(
      registry.clearParkUser("park-user", {
        userInstruction: "user: proceed with plan B",
        provenanceKind: "explicit-instruction",
        clearedAt: T1,
      }).cleared,
      true,
    );
    assert.equal(registry.recordCompact(compact()).recorded, true);
    assert.equal(
      registry.promoteCompact("compact-1", MAT_CHANGED, "fuller plan: wider scope", T1).promoted,
      true,
    );
    assert.equal(
      registry.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    assert.equal(registry.completeAuthorization("auth-1", "review-9", T1).completed, true);
    assert.equal(
      registry.recordAuthorization({
        id: "auth-2",
        requestedChange: "file-only change",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    return registry;
  }

  it("B's memory upgrades from the file; B's persist never regresses the file", async (t) => {
    if (!existsSync(ADAPTER_PATH)) {
      t.skip(`deployed adapter absent at ${ADAPTER_PATH} — fresh clone without a live root; live probe rides as skip`);
      return;
    }
    const adapter = (await import(ADAPTER_URL)) as unknown as {
      mergeSddSnapshots: MergeFn;
    };
    const merge = adapter.mergeSddSnapshots;
    assert.equal(typeof merge, "function");
    const { snapshot, gained } = merge(memoryReg().snapshot(), fileReg().snapshot());
    assert.equal(gained, 1);
    assert.equal(snapshot.deviations.find((d) => d.id === "dev-1")?.status, "adjudicated-material");
    assert.equal(snapshot.parks.find((p) => p.id === "park-user")?.clearedAt, T1);
    assert.equal(
      (snapshot.compacts ?? []).find((c) => c.id === "compact-1")?.promotion?.fullerRequirement,
      "fuller plan: wider scope",
    );
    assert.equal(
      (snapshot.authorizations ?? []).find((a) => a.id === "auth-1")?.status,
      "review-completed",
    );
    // The merged snapshot is valid evidence: it restores clean.
    const revived = new SddRegistry();
    revived.restore(JSON.parse(JSON.stringify(snapshot)));
    assert.equal(revived.getAuthorization("auth-1")?.status, "review-completed");
    // B persists the merge, then re-syncs against the SAME stale file:
    // nothing rolls back — ties keep memory, ranks keep the terminal.
    const again = merge(snapshot, memoryReg().snapshot());
    assert.equal(
      (again.snapshot.authorizations ?? []).find((a) => a.id === "auth-1")?.status,
      "review-completed",
    );
    assert.equal(
      (again.snapshot.compacts ?? []).find((c) => c.id === "compact-1")?.promotion?.fullerRequirement,
      "fuller plan: wider scope",
    );
    assert.equal(again.snapshot.deviations.find((d) => d.id === "dev-1")?.status, "adjudicated-material");
    assert.equal(again.snapshot.parks.find((p) => p.id === "park-user")?.clearedAt, T1);
    assert.equal(again.gained, 0);
  });
});

describe("dispatch-4sk REV1 round 2: no caller free-text timestamps on the clear paths", () => {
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

  it("kernel refuses garbage clearedAt/promotedAt/completedAt", () => {
    assert.deepEqual(
      mechParkReg().clearPark("park-mech", { clearEvidence: "green", clearedAt: "tomorrow" }),
      { cleared: false, reason: "SDD-PARK-BAD-TIME" },
    );
    const c = new SddRegistry();
    assert.equal(
      c.recordCompact({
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
    assert.deepEqual(c.promoteCompact("compact-1", MAT_CHANGED, "fuller plan", "eventually"), {
      promoted: false,
      reason: "SDD-PROMOTE-BAD-TIME",
    });
    const a = new SddRegistry();
    assert.equal(
      a.recordAuthorization({
        id: "auth-1",
        requestedChange: "widen scope",
        provenance: { kind: "user-direct" },
        recordedAt: T0,
      }).recorded,
      true,
    );
    assert.deepEqual(a.completeAuthorization("auth-1", "review-9", "later"), {
      completed: false,
      reason: "SDD-AUTH-BAD-TIME",
    });
  });

  it("the tool stamps the three timestamps even when the input forges them", async () => {
    const registry = mechParkReg();
    const defs = sddDefs(registry);
    const cleared = await runSdd(
      defs,
      {
        operation: "clear-park",
        recordId: "park-mech",
        clearEvidence: "green",
        clearedAt: "tomorrow",
      },
      "dispatcher",
    );
    assert.equal(cleared["reason"], "SDD-PARK-CLEARED");
    assert.match(
      String(registry.getPark("park-mech")?.clearedAt ?? ""),
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
    );
    assert.notEqual(registry.getPark("park-mech")?.clearedAt, "tomorrow");
  });
});
