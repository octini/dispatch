// dispatch-cy0 piece 2: trigger-detection wiring, notice-log persistence,
// and the two riders (repair refuse, work-preset selection).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  setupDispatchPlugin,
  type HostSessionEvent,
} from "../v2/plugin.js";
import { DelegationRegistry } from "../v2/delegation.js";
import { SddRegistry } from "../v2/sdd.js";
import {
  MemoryBackupNoticeLog,
  RETRY_FAILURE_ERROR_TYPES,
  UNAVAILABLE_ERROR_TYPES,
  mapErrorTypeToTrigger,
  type BackupNotice,
  type BackupNoticeSnapshot,
  type ModelPresetId,
} from "../v2/agents.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";
import type { DispatchToolDefinition } from "../v2/tools.js";

const UNAVAILABLE = [
  "provider.no-route",
  "provider.quota",
  "provider.go-limit",
  "provider.budget-limit",
  "provider.model-budget-limit",
  "provider.free-limit",
  "provider.chatgpt-limit",
  "provider.chatgpt-workspace-limit",
];

const RETRY_FAILURE = [
  "provider.rate-limit",
  "provider.timeout",
  "provider.transport",
  "provider.internal",
  "provider.invalid-output",
  "provider.invalid-request",
  "provider.unsupported-operation",
  "provider.unknown",
  "provider.auth",
  "provider.content-filter",
];

describe("dispatch-cy0 detection: error-type mapping", () => {
  it("maps each known error type to its trigger class", () => {
    assert.deepEqual([...UNAVAILABLE_ERROR_TYPES], UNAVAILABLE);
    assert.deepEqual([...RETRY_FAILURE_ERROR_TYPES], RETRY_FAILURE);
    for (const type of UNAVAILABLE) {
      assert.equal(mapErrorTypeToTrigger(type), "unavailability", type);
    }
    for (const type of RETRY_FAILURE) {
      assert.equal(mapErrorTypeToTrigger(type), "bounded-retry-failure", type);
    }
  });

  it("maps unknown, empty, and non-string types to unclassified", () => {
    const unknowns: unknown[] = [
      "provider.bogus",
      "quota",
      "no-route",
      "",
      "PROVIDER.QUOTA",
      42,
      null,
      undefined,
      {},
    ];
    for (const type of unknowns) {
      assert.equal(mapErrorTypeToTrigger(type), "unclassified", String(type));
    }
  });
});

describe("dispatch-cy0 detection: notice-log persistence", () => {
  function notice(id: string, model = "opencode-go/mimo-v2.6-flash"): BackupNotice {
    return {
      id,
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: model,
      trigger: "unavailability",
    };
  }

  it("snapshot round-trips the log; malformed restores throw", () => {
    const log = new MemoryBackupNoticeLog();
    log.record(notice("del-1"));
    log.record(notice("del-2", "Sol"));
    const snapshot: BackupNoticeSnapshot = log.snapshot();
    assert.equal(snapshot.version, 1);
    assert.equal(snapshot.notices.length, 2);
    const restored = new MemoryBackupNoticeLog();
    restored.restore(JSON.parse(JSON.stringify(snapshot)));
    assert.deepEqual(restored.entries(), snapshot.notices);
    assert.throws(
      () => restored.restore({ version: 2, notices: [] } as unknown as BackupNoticeSnapshot),
      /unsupported/,
    );
    assert.throws(
      () =>
        restored.restore({
          version: 1,
          notices: [{ ...notice("del-3"), id: "" }],
        }),
      /malformed/,
    );
    assert.throws(
      () =>
        restored.restore({ version: 1, notices: [notice("del-3"), notice("del-3")] }),
      /malformed/,
    );
    // A refused restore never half-loads.
    assert.equal(restored.entries().length, 2);
  });

  it("merge is first-wins: new ids gained, existing kept, invalid skipped", () => {
    const log = new MemoryBackupNoticeLog();
    log.record(notice("del-1"));
    const merged = log.merge({
      version: 1,
      notices: [
        // Same id, different model: first-wins, never regresses.
        notice("del-1", "forged/model"),
        notice("del-2"),
        { ...notice("del-3"), trigger: "performance" } as unknown as BackupNotice,
      ],
    });
    assert.deepEqual(merged, { gained: 1, skipped: 1, invalid: 1 });
    assert.equal(log.entries().length, 2);
    assert.equal(log.entries()[0]?.backupModel, "opencode-go/mimo-v2.6-flash");
  });
});

interface Piece2Harness {
  emit: (event: HostSessionEvent) => Promise<void>;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
  defs: DispatchToolDefinition[];
  delegation: DelegationRegistry;
  sdd: SddRegistry;
  log: MemoryBackupNoticeLog;
}

function flushEvents(): Promise<void> {
  return new Promise((resolve) => setImmediate(() => setImmediate(() => resolve())));
}

async function harness(modelPreset?: ModelPresetId): Promise<Piece2Harness> {
  const lines: string[] = [];
  const defs: DispatchToolDefinition[] = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const delegation = new DelegationRegistry();
  const sdd = new SddRegistry();
  const log = new MemoryBackupNoticeLog();
  await setupDispatchPlugin(
    {
      appVersion: "test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(): void {},
      registerTools(register): void {
        register({ add: (def) => void defs.push(def) });
      },
      onHostEvent(_types, listener): void {
        hosts.push(listener);
      },
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    },
    new MemoryGrantRegistry(),
    "/workspace",
    {
      delegation,
      beads: new BeadOperationLedger(),
      council: new CouncilRegistry(),
      grants: new MemoryGrantRegistry(),
      sdd,
      backupNotices: log,
      ...(modelPreset === undefined ? {} : { modelPreset }),
    },
  );
  const emitHost = hosts[0] as (event: HostSessionEvent) => void | Promise<void>;
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    emit: async (event: HostSessionEvent): Promise<void> => {
      await emitHost(event);
      await flushEvents();
    },
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
    defs,
    delegation,
    sdd,
    log,
  };
}

let seq = 0;
function backupIntent(
  h: Piece2Harness,
  seat: "writer" | "dispatcher" = "writer",
): { delegationId: string; taskId: string; backupModel: string } {
  seq += 1;
  const delegationId = `bdel-${seq}`;
  const taskId = `btask-${seq}`;
  const backupModel =
    seat === "writer" ? "opencode-go/mimo-v2.6-flash" : "opencode-go/deepseek-v4.1-flash";
  const registered = h.delegation.registerIntent(
    {
      delegationId,
      lineageId: "lin-1",
      taskId,
      seat,
      issuedBy: "dispatcher",
      taskContent: "do the thing",
      requirements: ["r1"],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "rev-1",
      returnContract: "report back",
      issuedAt: new Date().toISOString(),
      model: backupModel,
    },
    "parent-1",
    undefined,
    { forSeat: seat, trigger: "unavailability", backupModel },
  );
  assert.equal(registered.registered, true);
  assert.equal(h.delegation.linkChild(delegationId, `child-${seq}`).linked, true);
  return { delegationId, taskId, backupModel };
}

function failed(childSessionID: string, type: unknown): HostSessionEvent {
  return {
    type: "session.execution.failed",
    data: {
      sessionID: childSessionID,
      ...(type === undefined
        ? {}
        : { error: { type, message: "provider said no", status: 429 } }),
    },
  };
}

describe("dispatch-cy0 detection: primary-crash wiring", () => {
  it("surfaces the trigger without auto-dispatching", async () => {
    const h = await harness();
    assert.equal(
      h.delegation.registerIntent(
        {
          delegationId: "d1",
          lineageId: "l1",
          taskId: "t1",
          seat: "writer",
          issuedBy: "dispatcher",
          taskContent: "do it",
          requirements: [],
          prohibitions: [],
          artifacts: [],
          omissions: [],
          specRevision: "r1",
          returnContract: "return",
          issuedAt: new Date().toISOString(),
        },
        "parent-1",
      ).registered,
      true,
    );
    assert.equal(h.delegation.linkChild("d1", "child-1").linked, true);
    await h.emit(failed("child-1", "provider.quota"));
    const unavailable = h.data("model.unavailable");
    assert.equal(unavailable.length, 1);
    assert.deepEqual(unavailable[0], {
      delegationId: "d1",
      seat: "writer",
      model: "opencode-go/muse-spark-1.3-contributor#xhigh",
      signal: "provider.quota",
      triggerClass: "unavailability",
    });
    assert.equal(h.delegation.getIntent("d1")?.state, "crashed");
    // No automatic backup dispatch: still exactly the one intent.
    assert.deepEqual(
      (h.delegation.snapshot().intents ?? []).map((intent) => intent.delegationId),
      ["d1"],
    );
    assert.ok(h.kinds().includes("delegation.child.crashed"));
  });

  it("classifies a legacy error-less failure as unclassified", async () => {
    const h = await harness();
    h.delegation.registerIntent(
      {
        delegationId: "d1",
        lineageId: "l1",
        taskId: "t1",
        seat: "dispatcher",
        issuedBy: "dispatcher",
        taskContent: "do it",
        requirements: [],
        prohibitions: [],
        artifacts: [],
        omissions: [],
        specRevision: "r1",
        returnContract: "return",
        issuedAt: new Date().toISOString(),
      },
      "parent-1",
    );
    h.delegation.linkChild("d1", "child-1");
    await h.emit(failed("child-1", undefined));
    assert.deepEqual(h.data("model.unavailable")[0], {
      delegationId: "d1",
      seat: "dispatcher",
      model: "opencode-go/glm-5.3-flash#max",
      signal: "unknown",
      triggerClass: "unclassified",
    });
    assert.equal(h.delegation.getIntent("d1")?.state, "crashed");
  });
});

describe("dispatch-cy0 detection: backup-crash wiring", () => {
  it("unavailability fires the dual detector (park + parked-escalated)", async () => {
    const h = await harness();
    const { delegationId, taskId } = backupIntent(h);
    await h.emit(failed(`child-${seq}`, "provider.no-route"));
    const crashed = h.data("delegation.backup.crashed");
    assert.equal(crashed.length, 1);
    assert.equal(crashed[0]?.["crashed"], true);
    assert.equal(crashed[0]?.["escalated"], true);
    assert.equal(crashed[0]?.["triggerClass"], "unavailability");
    const park = h.sdd.getPark(`backup-dual-${delegationId}`);
    assert.ok(park !== undefined);
    assert.equal(park.affectedBranch, `writer/${taskId}`);
    assert.equal(park.escalated, true);
    assert.equal(h.sdd.isBranchParked(`writer/${taskId}`), true);
  });

  it("bounded-retry-failure records without parking", async () => {
    const h = await harness();
    const { delegationId, taskId } = backupIntent(h);
    await h.emit(failed(`child-${seq}`, "provider.rate-limit"));
    const crashed = h.data("delegation.backup.crashed");
    assert.equal(crashed.length, 1);
    assert.equal(crashed[0]?.["crashed"], true);
    assert.equal(crashed[0]?.["escalated"], false);
    assert.equal(h.sdd.getPark(`backup-dual-${delegationId}`), undefined);
    assert.equal(h.sdd.isBranchParked(`writer/${taskId}`), false);
    assert.equal(h.delegation.getIntent(delegationId)?.state, "crashed");
  });

  it("unclassified never auto-escalates (no detector call, crash still recorded)", async () => {
    const h = await harness();
    const { delegationId, taskId } = backupIntent(h);
    await h.emit(failed(`child-${seq}`, "provider.something-new"));
    assert.equal(h.data("delegation.backup.crashed").length, 0);
    assert.deepEqual(h.data("model.unavailable")[0]?.["triggerClass"], "unclassified");
    assert.equal(h.delegation.getIntent(delegationId)?.state, "crashed");
    assert.equal(h.sdd.getPark(`backup-dual-${delegationId}`), undefined);
    assert.equal(h.sdd.isBranchParked(`writer/${taskId}`), false);
  });
});

describe("dispatch-cy0 piece 2: riders", () => {
  function delegateDef(h: Piece2Harness): DispatchToolDefinition {
    const found = h.defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined);
    return found;
  }

  it("a non-object repair on the normal path refuses (never a silent fresh dispatch)", async () => {
    const h = await harness();
    const out = await delegateDef(h).execute(
      {
        delegationId: "del-r1",
        lineageId: "lin-1",
        taskId: "task-r1",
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
        repair: "task",
      },
      { sessionID: "parent-1", agent: "dispatcher" },
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-BAD-REQUEST");
    assert.equal(h.delegation.getIntent("del-r1"), undefined);
  });

  it("the work preset resolves the work backup table through the tool path", async () => {
    const h = await harness("work");
    const out = await delegateDef(h).execute(
      {
        delegationId: "del-w1",
        lineageId: "lin-1",
        taskId: "task-w1",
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
        backup: { forSeat: "writer", trigger: "unavailability" },
      },
      { sessionID: "parent-1", agent: "dispatcher" },
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true, JSON.stringify(payload));
    assert.equal((payload["backup"] as Record<string, unknown>)["backupModel"], "Terra");
    assert.equal(h.log.entries().length, 1);
    assert.equal(h.log.entries()[0]?.id, "del-w1");
  });
});
