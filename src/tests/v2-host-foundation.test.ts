// Phase-2 battery remainder: agents, scheduler, grant persistence, gate-error wiring.
//
// Authority: PLAN section 8, Phase 2 (host foundation: agents, task
// registry, scheduler) + DECISIONS.md amendment A (seat names), amendment D
// (Dispatcher-only Beads mutation; Writer sole artifact editor), F1Q9/F1Q11
// ceilings (3/3/2, global 8), C5/Q40 (no Allow-forever; consumed/revoked
// state survives restart, never revives), F2Q2 (fail-closed on error).
// Pi-era src/ is untouched; the port is additive.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DISPATCH_SEATS, seatConfig, type SeatId } from "../v2/seats.js";
import { DispatchScheduler } from "../v2/scheduler.js";
import {
  MemoryGrantRegistry,
  deserializeGrants,
  serializeGrants,
  type ApprovalRecord,
  type GrantRegistry,
} from "../v2/task-registry.js";
import {
  setupDispatchPlugin,
  type PermissionEvaluateEvent,
} from "../v2/plugin.js";

const ROOT = "/workspace";

describe("Phase-2 AGENTS: the four seat configs", () => {
  it("exactly dispatcher/writer/seeker/expert are defined", () => {
    assert.deepEqual(
      DISPATCH_SEATS.map((s) => s.id).sort(),
      ["dispatcher", "expert", "seeker", "writer"],
    );
  });

  // Amendment D: the Writer is the sole agent editing project artifacts.
  it("Writer alone edits project artifacts", () => {
    for (const seat of DISPATCH_SEATS) {
      assert.equal(seat.editsProjectArtifacts, seat.id === "writer");
    }
  });

  // Amendment D: the Dispatcher holds exclusive Beads lifecycle mutation.
  it("Dispatcher alone holds Beads lifecycle mutation", () => {
    for (const seat of DISPATCH_SEATS) {
      assert.equal(seat.beadsLifecycleMutation, seat.id === "dispatcher");
    }
  });

  it("every seat holds scoped Beads reads", () => {
    for (const seat of DISPATCH_SEATS) {
      assert.equal(seat.beadsRead, true);
    }
  });

  it("unknown seat lookup throws, never returns a default", () => {
    assert.throws(() => seatConfig("historian" as SeatId));
  });
});

describe("Phase-2 SCHEDULER: atomic admission under ceilings", () => {
  function admitN(sched: DispatchScheduler, seat: SeatId, n: number, prefix: string): void {
    for (let i = 0; i < n; i += 1) {
      const r = sched.admit(`${prefix}-${i}`, seat);
      assert.equal(r.admitted, true);
      assert.equal(r.reason, "SCHED-ADMITTED");
    }
  }

  // F1Q9: per-project ceilings 3 Writers, 3 Seekers, 2 Experts.
  it("third writer admits, fourth parks on SCHED-SEAT-CEILING", () => {
    const sched = new DispatchScheduler();
    admitN(sched, "writer", 3, "w");
    const r = sched.admit("w-3", "writer");
    assert.equal(r.admitted, false);
    assert.equal(r.reason, "SCHED-SEAT-CEILING");
  });

  it("third expert parks on SCHED-SEAT-CEILING", () => {
    const sched = new DispatchScheduler();
    admitN(sched, "expert", 2, "e");
    const r = sched.admit("e-2", "expert");
    assert.equal(r.admitted, false);
    assert.equal(r.reason, "SCHED-SEAT-CEILING");
  });

  // F1Q11: machine-wide cap of 8 active specialist invocations.
  it("ninth specialist parks on SCHED-GLOBAL-CAP even with seat room disputed", () => {
    const sched = new DispatchScheduler();
    admitN(sched, "writer", 3, "w");
    admitN(sched, "seeker", 3, "s");
    admitN(sched, "expert", 2, "e");
    assert.equal(sched.activeSpecialists(), 8);
    const r = sched.admit("w-9", "writer");
    assert.equal(r.admitted, false);
    assert.equal(r.reason, "SCHED-GLOBAL-CAP");
  });

  it("duplicate invocation id parks on SCHED-DUPLICATE", () => {
    const sched = new DispatchScheduler();
    assert.equal(sched.admit("w-0", "writer").admitted, true);
    const r = sched.admit("w-0", "writer");
    assert.equal(r.admitted, false);
    assert.equal(r.reason, "SCHED-DUPLICATE");
  });

  // F5-DS-01: release frees the slot only, never rolls back work.
  it("release frees the slot for a fresh admission", () => {
    const sched = new DispatchScheduler();
    admitN(sched, "writer", 3, "w");
    sched.release("w-0");
    assert.equal(sched.activeFor("writer"), 2);
    const r = sched.admit("w-3", "writer");
    assert.equal(r.admitted, true);
    assert.equal(r.reason, "SCHED-ADMITTED");
  });

  it("dispatcher dispatch is uncapped and outside the specialist count", () => {
    const sched = new DispatchScheduler();
    admitN(sched, "dispatcher", 4, "d");
    assert.equal(sched.activeSpecialists(), 0);
  });
});

describe("Phase-2 GRANT PERSISTENCE: restart never revives spent state", () => {
  // C5/Q40 design: consumed/revoked state round-trips through the snapshot.
  it("live approval survives a serialize/restore round-trip", () => {
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", ["hello.txt"], "dispatcher");
    const restored = new MemoryGrantRegistry();
    restored.restore(deserializeGrants(serializeGrants(registry.snapshot())));
    assert.notEqual(restored.findLiveApproval("edit", ["hello.txt"]), undefined);
  });

  // RUN6A T6: approvals are single-use; a restart must not replay them.
  it("consumed approval stays consumed across restore", () => {
    const registry = new MemoryGrantRegistry();
    const record = registry.issue("edit", ["hello.txt"], "dispatcher");
    registry.consumeApproval(record.approvalId);
    const restored = new MemoryGrantRegistry();
    restored.restore(deserializeGrants(serializeGrants(registry.snapshot())));
    assert.equal(restored.findLiveApproval("edit", ["hello.txt"]), undefined);
  });

  it("revoked approval stays revoked across restore", () => {
    const registry = new MemoryGrantRegistry();
    const record = registry.issue("edit", ["hello.txt"], "dispatcher");
    registry.revoke(record.approvalId);
    const restored = new MemoryGrantRegistry();
    restored.restore(deserializeGrants(serializeGrants(registry.snapshot())));
    assert.equal(restored.findLiveApproval("edit", ["hello.txt"]), undefined);
  });

  it("expired approval is not live", () => {
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", ["hello.txt"], "dispatcher", "2000-01-01T00:00:00.000Z");
    assert.equal(registry.findLiveApproval("edit", ["hello.txt"]), undefined);
  });

  it("malformed snapshot payload throws, never loads", () => {
    assert.throws(() => deserializeGrants("not-json{"));
    assert.throws(() => deserializeGrants(JSON.stringify({ version: 1 })));
    assert.throws(() => deserializeGrants(JSON.stringify({ version: 2, records: [] })));
  });

  it("unsupported snapshot version refuses restore", () => {
    const registry = new MemoryGrantRegistry();
    assert.throws(() => registry.restore({ version: 99 as 1, records: [] }));
  });
});

describe("Phase-2 GATE-ERROR WIRING: fail-closed, never throwing", () => {
  // F2Q2: store failure denies the affected action with a reason tag.
  it("registry failure denies with G3-GATE-ERROR and never throws", async () => {
    const throwing: GrantRegistry = {
      findLiveApproval(): ApprovalRecord | undefined {
        throw new Error("store-down");
      },
      consumeApproval(): void {},
    };
    const listeners: Array<(event: PermissionEvaluateEvent) => void | Promise<void>> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(
          listener: (event: PermissionEvaluateEvent) => void | Promise<void>,
        ): void {
          listeners.push(listener);
        },
        onToolExecuteBefore(): void {},
        getSession: async () => ({ sessionID: "ses_test", directory: ROOT, projectDirectory: ROOT }),
        appendDecisionLog(): void {},
      },
      throwing,
      ROOT,
    );
    const listener = listeners[0] as (event: PermissionEvaluateEvent) => void | Promise<void>;
    const event: PermissionEvaluateEvent = {
      sessionID: "ses_test",
      agent: "writer",
      action: "edit",
      resources: ["/workspace/hello.txt"],
      effect: undefined,
      message: undefined,
    };
    await listener(event);
    assert.equal(event.effect, "deny");
    assert.equal(event.message, "G3-GATE-ERROR");
  });
});
