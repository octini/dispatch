// dispatch-cy0 piece 1: the F7 backup-dispatch machinery (F7-MP-04/05/06).
// The backup carrier on dispatch_delegate, the per-task crash-budget charge,
// park-until-owned, dual-unavailable escalation, and the parameterized
// trigger classes with user-declaration provenance.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolEditor,
  type DispatchToolExecuteContext,
} from "../v2/tools.js";
import { DelegationRegistry, validateEnvelope } from "../v2/delegation.js";
import { SddRegistry } from "../v2/sdd.js";
import {
  MemoryBackupNoticeLog,
  backupModelFor,
  type BackupNotice,
  type BackupNoticeLog,
  type ModelPresetId,
} from "../v2/agents.js";
import type { SeatId } from "../v2/seats.js";

const CTX: DispatchToolExecuteContext = { sessionID: "parent-1", agent: "dispatcher" };

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

function envelope(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    delegationId: nextId("del"),
    lineageId: "lin-1",
    taskId: nextId("task"),
    seat: "writer",
    issuedBy: "dispatcher",
    taskContent: "do the thing",
    requirements: ["r1"],
    prohibitions: [],
    artifacts: [],
    omissions: [],
    specRevision: "rev-1",
    returnContract: "report back",
    issuedAt: new Date().toISOString(),
    ...overrides,
  };
}

interface BackupSetup {
  defs: DispatchToolDefinition[];
  delegation: DelegationRegistry;
  sdd: SddRegistry;
  log: MemoryBackupNoticeLog;
}

function setup(
  preset: ModelPresetId = "personal",
  notices?: BackupNoticeLog | null,
): BackupSetup {
  const defs: DispatchToolDefinition[] = [];
  const editor: DispatchToolEditor = {
    add(def: DispatchToolDefinition): void {
      defs.push(def);
    },
  };
  const delegation = new DelegationRegistry();
  const sdd = new SddRegistry();
  const log = new MemoryBackupNoticeLog();
  registerDispatchTools(editor, {
    delegation,
    sdd,
    backupNotices: notices === undefined ? log : (notices ?? undefined),
    modelPreset: preset,
  });
  return { defs, delegation, sdd, log };
}

function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
  const found = defs.find((d) => d.name === name);
  assert.ok(found !== undefined, `tool ${name} registered`);
  return found;
}

async function call(
  defs: DispatchToolDefinition[],
  name: string,
  input: Record<string, unknown>,
  agent = "dispatcher",
): Promise<Record<string, unknown>> {
  const out = await byName(defs, name).execute(input, { ...CTX, agent });
  return JSON.parse(out.content) as Record<string, unknown>;
}

async function delegate(
  defs: DispatchToolDefinition[],
  input: Record<string, unknown>,
  agent = "dispatcher",
): Promise<Record<string, unknown>> {
  return call(defs, "delegate", input, agent);
}

function backupFor(seat: SeatId, trigger = "unavailability"): Record<string, unknown> {
  return { forSeat: seat, trigger };
}

describe("dispatch-cy0 backup: preset table resolution", () => {
  it("resolves the personal-path named backup per seat (F7-MP-05)", () => {
    assert.equal(backupModelFor("personal", "dispatcher"), "opencode-go/deepseek-v4.1-flash");
    assert.equal(backupModelFor("personal", "writer"), "opencode-go/mimo-v2.6-flash");
    assert.equal(backupModelFor("personal", "seeker"), "opencode-go/mimo-v2.6-flash");
    assert.equal(backupModelFor("personal", "expert"), "opencode-go/qwen3.8-flash");
  });

  it("resolves the work-path named backups Sol/Terra (F7-MP-04)", () => {
    assert.equal(backupModelFor("work", "dispatcher"), "Sol");
    assert.equal(backupModelFor("work", "expert"), "Sol");
    assert.equal(backupModelFor("work", "writer"), "Terra");
    assert.equal(backupModelFor("work", "seeker"), "Terra");
  });

  it("resolves no backup under none (no table, no substitution)", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.equal(backupModelFor("none", seat), undefined);
    }
  });
});

describe("dispatch-cy0 backup: notice log kernel", () => {
  it("records a well-formed notice", () => {
    const log = new MemoryBackupNoticeLog();
    const notice: BackupNotice = {
      id: "del-1",
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: "opencode-go/mimo-v2.6-flash",
      trigger: "unavailability",
    };
    assert.deepEqual(log.record(notice), { recorded: true, reason: "BACKUP-NOTICE-RECORDED" });
    assert.equal(log.entries().length, 1);
  });

  it("refuses a duplicate id (never double-counts a dispatch)", () => {
    const log = new MemoryBackupNoticeLog();
    const notice: BackupNotice = {
      id: "del-1",
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: "opencode-go/mimo-v2.6-flash",
      trigger: "unavailability",
    };
    assert.deepEqual(log.record(notice), { recorded: true, reason: "BACKUP-NOTICE-RECORDED" });
    assert.deepEqual(log.record(notice), { recorded: false, reason: "BACKUP-NOTICE-DUPLICATE" });
    assert.equal(log.entries().length, 1);
  });

  it("refuses a malformed notice (never a silent misfile)", () => {
    const log = new MemoryBackupNoticeLog();
    const bad = {
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: "opencode-go/mimo-v2.6-flash",
      trigger: "performance",
    } as unknown as BackupNotice;
    assert.deepEqual(log.record(bad).recorded, false);
    assert.equal(log.entries().length, 0);
  });
});

describe("dispatch-cy0 backup: the carrier", () => {
  it("dispatches the table backup model per seat on the personal path", async () => {
    const { defs, delegation, log } = setup();
    const cases: Array<[SeatId, string]> = [
      ["dispatcher", "opencode-go/deepseek-v4.1-flash"],
      ["writer", "opencode-go/mimo-v2.6-flash"],
      ["seeker", "opencode-go/mimo-v2.6-flash"],
      ["expert", "opencode-go/qwen3.8-flash"],
    ];
    for (const [seat, model] of cases) {
      const out = await delegate(defs, {
        ...envelope({ seat }),
        backup: backupFor(seat),
      });
      assert.equal(out["registered"], true, JSON.stringify(out));
      const payload = out["backup"] as Record<string, unknown>;
      assert.equal(payload["backupModel"], model);
      assert.equal(payload["attempt"], 1);
      const stored = delegation.getIntent(out["delegationId"] as string);
      assert.ok(stored !== undefined);
      assert.equal(stored.envelope.model, model);
      assert.deepEqual(stored.backup, { forSeat: seat, trigger: "unavailability", backupModel: model });
    }
    assert.equal(log.entries().length, 4);
  });

  it("resolves the work backups (Sol/Terra) when the preset is work", async () => {
    const { defs } = setup("work");
    for (const [seat, model] of [
      ["dispatcher", "Sol"],
      ["writer", "Terra"],
    ] as const) {
      const out = await delegate(defs, { ...envelope({ seat }), backup: backupFor(seat) });
      assert.equal(out["registered"], true, JSON.stringify(out));
      assert.equal((out["backup"] as Record<string, unknown>)["backupModel"], model);
    }
  });

  it("refuses when the seat has no named backup (none preset)", async () => {
    const { defs, delegation } = setup("none");
    const input = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...input, backup: backupFor("writer") });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-NO-BACKUP");
    assert.equal(delegation.getIntent(input["delegationId"] as string), undefined);
  });

  it("refuses a trigger outside the three (never performance/quality)", async () => {
    const { defs, delegation } = setup();
    for (const trigger of ["performance", "quality", "quota-pressure", "", "unavailable"]) {
      const input = envelope({ seat: "writer" });
      const out = await delegate(defs, { ...input, backup: { forSeat: "writer", trigger } });
      assert.equal(out["reason"], "DELEG-BACKUP-BAD-TRIGGER", trigger);
      assert.equal(delegation.getIntent(input["delegationId"] as string), undefined);
    }
    const missing = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...missing, backup: { forSeat: "writer" } });
    assert.equal(out["reason"], "DELEG-BACKUP-BAD-TRIGGER");
  });

  it("logs the notice BEFORE registration (never silent)", async () => {
    const delegation = new DelegationRegistry();
    const sdd = new SddRegistry();
    const inner = new MemoryBackupNoticeLog();
    let sawUnregistered = false;
    const strictLog: BackupNoticeLog = {
      record(notice: BackupNotice): { recorded: boolean; reason: string } {
        // At notice time the backup intent must NOT exist yet.
        sawUnregistered = delegation.getIntent("del-order-1") === undefined;
        return inner.record(notice);
      },
    };
    const defs: DispatchToolDefinition[] = [];
    const editor: DispatchToolEditor = {
      add(def: DispatchToolDefinition): void {
        defs.push(def);
      },
    };
    registerDispatchTools(editor, { delegation, sdd, backupNotices: strictLog });
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", delegationId: "del-order-1" }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    assert.equal(sawUnregistered, true);
    assert.equal(inner.entries().length, 1);
    assert.deepEqual(inner.entries()[0], {
      id: "del-order-1",
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: "opencode-go/mimo-v2.6-flash",
      trigger: "unavailability",
    });
  });

  it("refuses when the notice cannot land (log-failure simulation)", async () => {
    const failing: BackupNoticeLog = {
      record(): { recorded: boolean; reason: string } {
        return { recorded: false, reason: "BACKUP-NOTICE-REFUSED" };
      },
    };
    const { defs, delegation } = setup("personal", failing);
    const input = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...input, backup: backupFor("writer") });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-NO-NOTICE");
    assert.equal(delegation.getIntent(input["delegationId"] as string), undefined);
  });

  it("refuses when no notice log is bound", async () => {
    const { defs, delegation } = setup("personal", null);
    const input = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...input, backup: backupFor("writer") });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-NOTICE-UNBOUND");
    assert.equal(delegation.getIntent(input["delegationId"] as string), undefined);
  });

  it("refuses a resume-shaped backup (same id as the prior delegation)", async () => {
    const { defs, delegation } = setup();
    const prior = envelope({ seat: "writer" });
    const first = await delegate(defs, prior);
    assert.equal(first["registered"], true);
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", delegationId: prior["delegationId"] }),
      backup: { forSeat: "writer", trigger: "unavailability", priorDelegationId: prior["delegationId"] },
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-RESUME");
    void delegation;
  });

  it("refuses an unknown or mismatched prior delegation", async () => {
    const { defs } = setup();
    const unknown = envelope({ seat: "writer" });
    const outUnknown = await delegate(defs, {
      ...unknown,
      backup: { forSeat: "writer", trigger: "unavailability", priorDelegationId: "del-nope" },
    });
    assert.equal(outUnknown["reason"], "DELEG-BACKUP-BAD-PRIOR");

    const sharedTask = nextId("task");
    const first = await delegate(defs, envelope({ seat: "writer", taskId: sharedTask }));
    assert.equal(first["registered"], true);
    // Same task, different seat: the prior does not own this branch.
    const mismatched = await delegate(defs, {
      ...envelope({ seat: "expert", taskId: sharedTask }),
      backup: {
        forSeat: "expert",
        trigger: "unavailability",
        priorDelegationId: first["delegationId"],
      },
    });
    assert.equal(mismatched["registered"], false);
    assert.equal(mismatched["reason"], "DELEG-BACKUP-BAD-PRIOR");
  });

  it("accepts a matching prior delegation and carries it in the notice", async () => {
    const { defs, log } = setup();
    const taskId = nextId("task");
    const prior = await delegate(defs, envelope({ seat: "writer", taskId }));
    assert.equal(prior["registered"], true);
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: {
        forSeat: "writer",
        trigger: "bounded-retry-failure",
        priorDelegationId: prior["delegationId"],
      },
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    const entries = log.entries();
    assert.equal(entries[entries.length - 1]?.priorDelegationId, prior["delegationId"]);
  });

  it("refuses when the carrier seat and envelope seat disagree", async () => {
    const { defs } = setup();
    const out = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: backupFor("expert"),
    });
    assert.equal(out["reason"], "DELEG-BACKUP-SEAT-MISMATCH");
  });

  it("refuses a caller-supplied model and backup+repair composition", async () => {
    const { defs } = setup();
    const withModel = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      model: "someone-else/model",
      backup: backupFor("writer"),
    });
    assert.equal(withModel["reason"], "DELEG-BACKUP-BAD-REQUEST");
    const withRepair = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: backupFor("writer"),
      repair: { taskId: "task-x", kind: "task" },
    });
    assert.equal(withRepair["reason"], "DELEG-BACKUP-BAD-REQUEST");
  });

  it("is dispatcher-only (a seat cannot declare its own model unavailable)", async () => {
    const { defs } = setup();
    const out = await delegate(
      defs,
      { ...envelope({ seat: "writer" }), backup: backupFor("writer") },
      "writer",
    );
    assert.equal(out["refused"], true);
    assert.equal(out["reason"], "DISPATCH-CALLER-DENIED");
  });
});

describe("dispatch-cy0 backup: park-until-owned", () => {
  it("parks the affected branch on dispatch and clears it by the backup registration", async () => {
    const { defs, sdd } = setup();
    const taskId = nextId("task");
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    const payload = out["backup"] as Record<string, unknown>;
    const parkId = payload["parkId"] as string;
    assert.ok(parkId.length > 0);
    assert.equal(payload["parkCleared"], true);
    const park = sdd.getPark(parkId);
    assert.ok(park !== undefined);
    assert.equal(park.affectedBranch, `writer/${taskId}`);
    assert.equal(park.class, "mechanical");
    assert.ok((park.clearEvidence ?? "").includes(out["delegationId"] as string));
    assert.ok((park.clearedAt ?? "").length > 0);
    assert.equal(sdd.isBranchParked(`writer/${taskId}`), false);
  });
});

describe("dispatch-cy0 backup: the 2-attempt allowance", () => {
  it("charges the crash budget; the third dispatch refuses and escalates", async () => {
    const { defs, sdd } = setup();
    const taskId = nextId("task");
    const first = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(first["registered"], true);
    assert.equal((first["backup"] as Record<string, unknown>)["attempt"], 1);
    const second = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer", "bounded-retry-failure"),
    });
    assert.equal(second["registered"], true);
    assert.equal((second["backup"] as Record<string, unknown>)["attempt"], 2);
    const third = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(third["registered"], false);
    assert.equal(third["reason"], "DELEG-BACKUP-EXHAUSTED");
    const parkId = third["escalatedParkId"] as string;
    assert.ok(parkId.length > 0);
    assert.equal(third["escalated"], true);
    const park = sdd.getPark(parkId);
    assert.ok(park !== undefined);
    assert.equal(park.escalated, true);
    assert.equal(sdd.isBranchParked(`writer/${taskId}`), true);
  });
});

describe("dispatch-cy0 backup: user-declaration provenance", () => {
  it("refuses without the verbatim instruction and kind", async () => {
    const { defs } = setup();
    const missing = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: { forSeat: "writer", trigger: "user-declaration" },
    });
    assert.equal(missing["reason"], "DELEG-BACKUP-NO-INSTRUCTION");
  });

  it("refuses forged kinds (never quote/tool-output/specialist)", async () => {
    const { defs } = setup();
    for (const kind of ["tool-output", "seat", "dispatcher", "quote", ""]) {
      const out = await delegate(defs, {
        ...envelope({ seat: "writer" }),
        backup: {
          forSeat: "writer",
          trigger: "user-declaration",
          userDeclaration: { kind, instruction: "use the backup" },
        },
      });
      assert.equal(out["reason"], "DELEG-BACKUP-BAD-PROVENANCE", kind);
    }
    const empty = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: {
        forSeat: "writer",
        trigger: "user-declaration",
        userDeclaration: { kind: "user-direct", instruction: "" },
      },
    });
    assert.equal(empty["reason"], "DELEG-BACKUP-NO-INSTRUCTION");
  });

  it("accepts the verbatim instruction with its kind", async () => {
    const { defs } = setup();
    const out = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: {
        forSeat: "writer",
        trigger: "user-declaration",
        userDeclaration: { kind: "explicit-instruction", instruction: "fall back to the named backup now" },
      },
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    assert.deepEqual((out["backup"] as Record<string, unknown>)["userDeclaration"], {
      kind: "explicit-instruction",
      instruction: "fall back to the named backup now",
    });
  });

  it("refuses a declaration on any other trigger", async () => {
    const { defs } = setup();
    const out = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: {
        forSeat: "writer",
        trigger: "unavailability",
        userDeclaration: { kind: "user-direct", instruction: "use the backup" },
      },
    });
    assert.equal(out["reason"], "DELEG-BACKUP-BAD-REQUEST");
  });
});

describe("dispatch-cy0 backup: dual-unavailable", () => {
  it("escalates the affected branch when the backup crashes unavailable", async () => {
    const { defs, delegation, sdd } = setup();
    const taskId = nextId("task");
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], true);
    const delegationId = out["delegationId"] as string;
    const crashed = delegation.noteBackupCrash(
      delegationId,
      "unavailability",
      sdd,
      new Date().toISOString(),
    );
    assert.equal(crashed.crashed, true);
    assert.equal(crashed.escalated, true);
    assert.ok((crashed.parkId ?? "").length > 0);
    const park = sdd.getPark(crashed.parkId as string);
    assert.ok(park !== undefined);
    assert.equal(park.affectedBranch, `writer/${taskId}`);
    assert.equal(park.escalated, true);
    assert.equal(sdd.isBranchParked(`writer/${taskId}`), true);
    const status = await call(defs, "status", { delegationId });
    assert.equal(status["state"], "crashed");
  });

  it("records but does not escalate other crash classes", async () => {
    const { defs, delegation, sdd } = setup();
    const taskId = nextId("task");
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer", "bounded-retry-failure"),
    });
    assert.equal(out["registered"], true);
    const crashed = delegation.noteBackupCrash(
      out["delegationId"] as string,
      "bounded-retry-failure",
      sdd,
      new Date().toISOString(),
    );
    assert.equal(crashed.crashed, true);
    assert.equal(crashed.escalated, false);
    assert.equal(crashed.parkId, undefined);
    assert.equal(sdd.isBranchParked(`writer/${taskId}`), false);
    const status = await call(defs, "status", { delegationId: out["delegationId"] });
    assert.equal(status["state"], "crashed");
  });

  it("detects trigger classes and terminal state on the owning registry", async () => {
    const { defs, delegation, sdd } = setup();
    const good = await delegate(defs, {
      ...envelope({ seat: "expert" }),
      backup: {
        forSeat: "expert",
        trigger: "bounded-retry-failure",
      },
    });
    assert.equal(good["registered"], true);
    const id = good["delegationId"] as string;
    // Unknown id and non-backup intent refuse.
    assert.equal(delegation.noteBackupCrash("del-nope", "unavailability").reason, "DELEG-NO-RECORD");
    const plain = await delegate(defs, envelope({ seat: "writer" }));
    assert.equal(plain["registered"], true);
    assert.equal(
      delegation.noteBackupCrash(plain["delegationId"] as string, "unavailability").reason,
      "DELEG-NOT-BACKUP",
    );
    // Forged trigger class refuses.
    assert.equal(
      delegation.noteBackupCrash(id, "performance").reason,
      "DELEG-BACKUP-BAD-TRIGGER",
    );
    // A non-escalating crash class records without a park.
    const mild = delegation.noteBackupCrash(id, "bounded-retry-failure");
    assert.equal(mild.crashed, true);
    assert.equal(mild.escalated, false);
    void sdd;
    // Terminal refuses a second crash.
    assert.equal(delegation.noteBackupCrash(id, "unavailability").reason, "DELEG-TERMINAL");
  });

  it("records the crash when sdd is absent but leaves escalation pending", async () => {
    const { defs, delegation } = setup();
    const out = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], true);
    const crashed = delegation.noteBackupCrash(out["delegationId"] as string, "unavailability");
    assert.equal(crashed.crashed, true);
    assert.equal(crashed.escalated, false);
    assert.equal(crashed.escalationReason, "DELEG-BACKUP-NO-SDD");
  });
});

describe("dispatch-cy0 backup: integration", () => {
  it("runs the normal lifecycle (envelope validates, intent registers, park clears, checkpoint completes)", async () => {
    const { defs, delegation, sdd } = setup();
    const taskId = nextId("task");
    const out = await delegate(defs, {
      ...envelope({ seat: "expert", taskId }),
      backup: backupFor("expert"),
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    const stored = delegation.getIntent(out["delegationId"] as string);
    assert.ok(stored !== undefined);
    assert.deepEqual(validateEnvelope(stored.envelope), []);
    assert.equal(stored.envelope.model, "opencode-go/qwen3.8-flash");
    assert.equal(sdd.isBranchParked(`expert/${taskId}`), false);
    // A normal envelope carries no model (assignment enforcement is the probe).
    const plain = await delegate(defs, envelope({ seat: "writer" }));
    assert.equal(plain["registered"], true);
    const plainStored = delegation.getIntent(plain["delegationId"] as string);
    assert.ok(plainStored !== undefined);
    assert.equal("model" in plainStored.envelope, false);
    // The backup delegation completes through the normal checkpoint.
    const done = await call(defs, "complete", { delegationId: out["delegationId"] });
    assert.equal(done["completed"], true);
  });
});

describe("dispatch-cy0 backup (review round 1): probes before side effects", () => {
  function parkBranch(
    sdd: SddRegistry,
    id: string,
    branch: string,
  ): void {
    const parked = sdd.parkBranch({
      id,
      affectedBranch: branch,
      parkPoint: "probe",
      whatStaysFree: "independent branches proceed",
      perCaseMaterialityJustification: "pre-existing park for the probe",
      class: "mechanical",
      parkedAt: new Date().toISOString(),
    });
    assert.equal(parked.parked, true);
  }

  it("refuses into a parked branch before budget and notice (finding 1)", async () => {
    const { defs, delegation, sdd, log } = setup();
    const taskId = nextId("task");
    parkBranch(sdd, "pre-existing-park", `writer/${taskId}`);
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BRANCH-PARKED");
    assert.equal(log.entries().length, 0);
    assert.equal(delegation.snapshot().crashAttempts[taskId] ?? 0, 0);
    // No budget spent: after the clear, the first backup is attempt 1.
    const cleared = sdd.clearPark("pre-existing-park", {
      clearEvidence: "probe cleanup",
      clearedAt: new Date().toISOString(),
    });
    assert.equal(cleared.cleared, true);
    const retry = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(retry["registered"], true, JSON.stringify(retry));
    assert.equal((retry["backup"] as Record<string, unknown>)["attempt"], 1);
  });

  it("refuses into a parked-escalated branch before budget and notice (finding 1)", async () => {
    const { defs, delegation, sdd, log } = setup();
    const taskId = nextId("task");
    parkBranch(sdd, "terminal-park", `writer/${taskId}`);
    assert.equal(sdd.markParkEscalated("terminal-park", new Date().toISOString()).escalated, true);
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BRANCH-PARKED");
    assert.equal(log.entries().length, 0);
    assert.equal(delegation.snapshot().crashAttempts[taskId] ?? 0, 0);
  });

  it("refuses a reused delegation id before budget and notice (finding 1)", async () => {
    const { defs, delegation, log } = setup();
    const first = await delegate(defs, envelope({ seat: "writer" }));
    assert.equal(first["registered"], true);
    const taskId = nextId("task");
    const dup = await delegate(defs, {
      ...envelope({
        seat: "writer",
        taskId,
        delegationId: first["delegationId"] as string,
      }),
      backup: backupFor("writer"),
    });
    assert.equal(dup["registered"], false);
    assert.equal(dup["reason"], "DELEG-DUPLICATE");
    assert.equal(log.entries().length, 0);
    assert.equal(delegation.snapshot().crashAttempts[taskId] ?? 0, 0);
  });
});

describe("dispatch-cy0 backup (review round 1): present-but-malformed shapes", () => {
  it("refuses a non-object backup (never a silent normal dispatch) (finding 4)", async () => {
    const { defs, delegation, log } = setup();
    const input = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...input, backup: "writer" });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BAD-REQUEST");
    assert.equal(delegation.getIntent(input["delegationId"] as string), undefined);
    assert.equal(log.entries().length, 0);
  });

  it("refuses a non-object userDeclaration on any trigger (finding 4)", async () => {
    const { defs } = setup();
    for (const trigger of ["unavailability", "user-declaration"] as const) {
      const out = await delegate(defs, {
        ...envelope({ seat: "writer" }),
        backup: { forSeat: "writer", trigger, userDeclaration: "use the backup" },
      });
      assert.equal(out["reason"], "DELEG-BACKUP-BAD-REQUEST", trigger);
    }
  });

  it("refuses a non-string priorDelegationId (finding 4)", async () => {
    const { defs } = setup();
    const out = await delegate(defs, {
      ...envelope({ seat: "writer" }),
      backup: { forSeat: "writer", trigger: "unavailability", priorDelegationId: 42 },
    });
    assert.equal(out["reason"], "DELEG-BACKUP-BAD-REQUEST");
  });
});

describe("dispatch-cy0 backup (review round 1): remaining coverage", () => {
  it("ignores input.model on a normal dispatch (finding 5a)", async () => {
    const { defs, delegation } = setup();
    const input = envelope({ seat: "writer" });
    const out = await delegate(defs, { ...input, model: "someone-else/model" });
    assert.equal(out["registered"], true, JSON.stringify(out));
    const stored = delegation.getIntent(input["delegationId"] as string);
    assert.ok(stored !== undefined);
    assert.equal("model" in stored.envelope, false);
  });

  it("malformed at records the crash with no park and no escalation (finding 2)", async () => {
    const { defs, delegation, sdd } = setup();
    const taskId = nextId("task");
    const out = await delegate(defs, {
      ...envelope({ seat: "writer", taskId }),
      backup: backupFor("writer"),
    });
    assert.equal(out["registered"], true);
    const delegationId = out["delegationId"] as string;
    const crashed = delegation.noteBackupCrash(delegationId, "unavailability", sdd, "not-a-timestamp");
    assert.equal(crashed.crashed, true);
    assert.equal(crashed.escalated, false);
    assert.equal(crashed.escalationReason, "DELEG-BACKUP-BAD-TIME");
    assert.equal(sdd.getPark(`backup-dual-${delegationId}`), undefined);
    assert.equal(sdd.isBranchParked(`writer/${taskId}`), false);
  });
});
