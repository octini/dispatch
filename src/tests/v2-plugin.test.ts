// dispatch-cus: DELEG-NO-IDENTITY refusal teaches the two-step recovery.
// Gate behavior is unchanged (still fail-closed throws); the message now
// carries the one-line recovery: call dispatch_delegate, start the child
// prompt with the returned promptPrefix.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  setupDispatchPlugin,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  DelegationRegistry,
  type DelegationEnvelope,
} from "../v2/delegation.js";

const ROOT = "/workspace";

function envelope(): DelegationEnvelope {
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
  };
}

async function beforeHook(): Promise<{
  before: (event: ToolExecuteEvent) => void;
  delegation: DelegationRegistry;
  kinds: () => string[];
}> {
  const lines: string[] = [];
  const befores: Array<(event: ToolExecuteEvent) => void> = [];
  const delegation = new DelegationRegistry();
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
  return {
    before: befores[0] as (event: ToolExecuteEvent) => void,
    delegation,
    kinds: () => lines.map((l) => (JSON.parse(l) as { kind: string }).kind),
  };
}

function subagent(agent: string, prompt: string): ToolExecuteEvent {
  return { tool: "subagent", input: { agent, prompt } };
}

describe("dispatch-cus PLUGIN: DELEG-NO-IDENTITY refusal teaches recovery", () => {
  it("tokenless seat call still denies AND names the recovery", async () => {
    const h = await beforeHook();
    assert.throws(() => h.before(subagent("writer", "do the thing")), (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      assert.match(msg, /DELEG-NO-IDENTITY/, "still fail-closed");
      assert.match(msg, /dispatch_delegate/, "recovery names the delegate tool");
      assert.match(msg, /promptPrefix/, "recovery names the returned prefix");
      return true;
    });
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
  });

  it("unknown token still denies AND names the recovery", async () => {
    const h = await beforeHook();
    assert.throws(
      () => h.before(subagent("writer", "DISPATCH-DELEGATION del-9")),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        assert.match(msg, /DELEG-NO-IDENTITY/, "still fail-closed");
        assert.match(msg, /dispatch_delegate/, "recovery names the delegate tool");
        assert.match(msg, /promptPrefix/, "recovery names the returned prefix");
        return true;
      },
    );
  });

  it("seat-mismatched token still denies AND names the recovery", async () => {
    const h = await beforeHook();
    h.delegation.registerIntent(envelope(), "parent-1");
    assert.throws(
      () => h.before(subagent("seeker", "DISPATCH-DELEGATION d1")),
      (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        assert.match(msg, /DELEG-NO-IDENTITY/, "still fail-closed");
        assert.match(msg, /dispatch_delegate/, "recovery names the delegate tool");
        assert.match(msg, /promptPrefix/, "recovery names the returned prefix");
        return true;
      },
    );
  });
});
