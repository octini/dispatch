// dispatch-aim: the envelope gate is the single authority for subagent
// launches. The DISPATCH-DELEGATION marker is a fast-fail pre-check with no
// independent authority — `authorizeSubagentLaunch` re-validates the stored
// envelope on every launch, then seat, terminal state, and parent binding.
// Fail-closed throughout: missing marker, corrupt envelope, seat mismatch,
// terminal intent, and foreign parent all refuse; only pending/active
// intents for this seat (and parent) pass.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DelegationRegistry,
  type DelegationEnvelope,
} from "../v2/delegation.js";
import {
  setupDispatchPlugin,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";

function envelope(overrides: Partial<DelegationEnvelope> = {}): DelegationEnvelope {
  return {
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
    ...overrides,
  };
}

/** A registry holding an intent whose stored envelope fails re-validation:
 * registerIntent would never store this, so it arrives via restore (shape
 * valid, envelope invalid) — exactly the drift the single gate closes. */
function registryWithCorruptIntent(): DelegationRegistry {
  const registry = new DelegationRegistry();
  registry.restore({
    version: 1,
    sessions: [],
    crashAttempts: {},
    intents: [
      {
        delegationId: "d-bad",
        parentSessionID: "parent-1",
        seat: "writer",
        envelope: { ...envelope(), delegationId: "d-bad", taskContent: "" },
        childSessionID: undefined,
        state: "pending",
        rounds: 0,
        lastOutcome: undefined,
      },
    ],
  });
  return registry;
}

describe("dispatch-aim GATE: marker missing refuses", () => {
  it("absent token refuses DELEG-NO-IDENTITY without touching the registry", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    const verdict = registry.authorizeSubagentLaunch({ token: undefined, agent: "writer" });
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.reason, "DELEG-NO-IDENTITY");
  });
});

describe("dispatch-aim GATE: marker valid plus envelope invalid refuses", () => {
  it("a stored envelope that fails re-validation refuses DELEG-BAD-ENVELOPE", () => {
    const registry = registryWithCorruptIntent();
    const verdict = registry.authorizeSubagentLaunch({
      token: "d-bad",
      agent: "writer",
      parentSessionID: "parent-1",
    });
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.reason, "DELEG-BAD-ENVELOPE");
    assert.ok((verdict.errors ?? []).includes("ENV-NO-TASK"));
  });
});

describe("dispatch-aim GATE: both valid passes and binds the parent", () => {
  it("pending intent for this seat launches and links a fresh parent", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), undefined);
    const verdict = registry.authorizeSubagentLaunch({
      token: "d1",
      agent: "writer",
      parentSessionID: "parent-1",
    });
    assert.equal(verdict.allowed, true);
    assert.equal(verdict.reason, "DELEG-LAUNCH-OK");
    assert.equal(registry.getIntent("d1")?.parentSessionID, "parent-1");
  });

  it("seat-mismatched token refuses DELEG-NO-IDENTITY with the stored seat disclosed", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    const verdict = registry.authorizeSubagentLaunch({ token: "d1", agent: "seeker" });
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.reason, "DELEG-NO-IDENTITY");
    assert.equal(verdict.seat, "writer");
  });

  it("terminal intent refuses DELEG-TERMINAL", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    registry.completeIntent("d1");
    const verdict = registry.authorizeSubagentLaunch({
      token: "d1",
      agent: "writer",
      parentSessionID: "parent-1",
    });
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.reason, "DELEG-TERMINAL");
  });

  it("parent-bound token from another parent refuses DELEG-PARENT-MISMATCH", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    const verdict = registry.authorizeSubagentLaunch({
      token: "d1",
      agent: "writer",
      parentSessionID: "parent-2",
    });
    assert.equal(verdict.allowed, false);
    assert.equal(verdict.reason, "DELEG-PARENT-MISMATCH");
    assert.equal(registry.getIntent("d1")?.parentSessionID, "parent-1");
  });
});

describe("dispatch-aim GATE: the hook enforces the single gate end to end", () => {
  it("corrupt stored envelope throws DELEG-BAD-ENVELOPE through the before-hook", async () => {
    const lines: string[] = [];
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    const delegation = registryWithCorruptIntent();
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      ROOT,
      { delegation },
    );
    const before = befores[0] as (event: ToolExecuteEvent) => void;
    assert.throws(
      () =>
        before({
          tool: "subagent",
          input: { agent: "writer", prompt: "DISPATCH-DELEGATION d-bad" },
          sessionID: "parent-1",
        }),
      /DELEG-BAD-ENVELOPE/,
    );
    assert.ok(lines.some((l) => l.includes("tool.execute.before.deny")));
  });
});
