// dispatch-fe2: getIntentByChild prefers a non-terminal holder (Horowitz jp2 review).
//
// The gap (advisory, unreachable in reachable states): if two delegations
// ever return the same childSessionID (unreachable under unique
// per-launch child ids; same-token redelivery is idempotent
// DELEG-CHILD-KNOWN), the permanent duplicate mis-attributes —
// getIntentByChild returned the first-inserted match, so recordRound
// refused on the terminal intent (rounds silently lost) and
// noteOutcomeByChild overwrote the terminal intent's lastOutcome, the one
// piece of terminal evidence the invariant promises to protect.
//
// The fix: getIntentByChild scans the holders and returns a non-terminal
// (pending/active) holder when one exists; when all holders are terminal
// it returns the first-inserted match (current behavior preserved). The
// linkChildExact displacement loop additionally discloses a terminal
// claimant it preserves (preservedTerminalDelegationId, logged by the
// plugin as delegation.after.duplicate).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  setupDispatchPlugin,
  type HostSessionEvent,
  type HostSessionInfo,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import type { DispatchToolDefinition, ToolExecuteAfterEvent } from "../v2/tools.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { DelegationRegistry, type DelegationEnvelope } from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";

const ROOT = "/workspace";

function envelope(overrides: Partial<DelegationEnvelope> = {}): DelegationEnvelope {
  return {
    delegationId: "del-a",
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

/** Build the synthetic duplicate: del-first terminal holding child-DUP,
 * del-second active holding the same child. linkChildExact preserves the
 * terminal holder and discloses it instead of displacing it. */
function duplicatePair(): { registry: DelegationRegistry; child: string } {
  const registry = new DelegationRegistry();
  registry.registerIntent(envelope({ delegationId: "del-first" }), "parent-1");
  registry.registerIntent(envelope({ delegationId: "del-second" }), "parent-1");
  const child = "child-DUP";
  registry.linkChildExact("del-first", child);
  registry.noteOutcomeByChild(child, "succeeded");
  registry.completeIntent("del-first");
  const linked = registry.linkChildExact("del-second", child);
  assert.equal(linked.linked, true);
  assert.equal(linked.preservedTerminalDelegationId, "del-first");
  return { registry, child };
}

describe("dispatch-fe2 PREFERENCE: duplicate child resolves to the active holder", () => {
  it("getIntentByChild returns the active intent, not the first-inserted terminal", () => {
    const { registry, child } = duplicatePair();
    assert.equal(registry.getIntent("del-first")?.state, "completed");
    assert.equal(registry.getIntent("del-second")?.state, "active");
    assert.equal(registry.getIntentByChild(child)?.delegationId, "del-second");
  });

  it("recordRoundByChild lands on the active intent (no silent loss)", () => {
    const { registry, child } = duplicatePair();
    const out = registry.recordRoundByChild(child);
    assert.deepEqual(out, { recorded: true, reason: "DELEG-ROUND" });
    assert.equal(registry.getIntent("del-second")?.rounds, 1);
    assert.equal(registry.getIntent("del-first")?.rounds, 0);
  });

  it("noteOutcomeByChild does not overwrite the terminal intent's lastOutcome", () => {
    const { registry, child } = duplicatePair();
    assert.equal(registry.getIntent("del-first")?.lastOutcome, "succeeded");
    const out = registry.noteOutcomeByChild(child, "failed");
    assert.deepEqual(out, { noted: true, reason: "DELEG-OUTCOME-NOTED" });
    assert.equal(registry.getIntent("del-second")?.lastOutcome, "failed");
    assert.equal(
      registry.getIntent("del-first")?.lastOutcome,
      "succeeded",
    );
  });

  it("terminal completion/crash/cancel paths still resolve via the active holder", () => {
    const { registry, child } = duplicatePair();
    const completed = registry.completeByChild(child);
    assert.deepEqual(completed, { completed: true, reason: "DELEG-COMPLETED" });
    assert.equal(registry.getIntent("del-second")?.state, "completed");
    assert.equal(registry.getIntent("del-first")?.state, "completed");
  });
});

describe("dispatch-fe2 PRESERVED: all-terminal holders return the first match", () => {
  it("two terminal holders of one child resolve to the first-inserted intent", () => {
    const { registry, child } = duplicatePair();
    // Close the second holder too: now every holder is terminal.
    registry.completeIntent("del-second");
    assert.equal(registry.getIntent("del-first")?.state, "completed");
    assert.equal(registry.getIntent("del-second")?.state, "completed");
    assert.equal(registry.getIntentByChild(child)?.delegationId, "del-first");
    // Reads on an all-terminal duplicate keep refusing (no behavior change).
    assert.deepEqual(registry.recordRoundByChild(child), {
      recorded: false,
      reason: "DELEG-TERMINAL",
    });
  });

  it("a unique child still resolves to its sole holder", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope({ delegationId: "del-only" }), "parent-1");
    registry.linkChildExact("del-only", "child-ONLY");
    assert.equal(registry.getIntentByChild("child-ONLY")?.delegationId, "del-only");
    assert.equal(registry.getIntentByChild("child-MISSING"), undefined);
  });
});

describe("dispatch-fe2 DISCLOSURE: exact link against a terminal holder logs delegation.after.duplicate", () => {
  it("plugin logs the preserved terminal claimant without disturbing its evidence", async () => {
    const lines: string[] = [];
    const afters: Array<(event: ToolExecuteAfterEvent) => void> = [];
    const delegation = new DelegationRegistry();
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(_listener: (event: ToolExecuteEvent) => void): void {},
        registerTools(register): void {
          const defs: DispatchToolDefinition[] = [];
          register({ add: (def) => void defs.push(def) });
        },
        onToolExecuteAfter(listener): void {
          afters.push(listener);
        },
        onHostEvent(_types, _listener: (event: HostSessionEvent) => void | Promise<void>): void {},
        getSession(_query: { readonly sessionID: string }): HostSessionInfo | undefined {
          return undefined;
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      ROOT,
      {
        delegation,
        beads: new BeadOperationLedger(),
        council: new CouncilRegistry(),
        grants: new MemoryGrantRegistry(),
      },
    );
    delegation.registerIntent(envelope({ delegationId: "del-a" }), "parent-1");
    delegation.registerIntent(envelope({ delegationId: "del-b" }), "parent-1");
    delegation.linkChildExact("del-a", "child-X");
    delegation.noteOutcomeByChild("child-X", "succeeded");
    delegation.completeIntent("del-a");
    const after = afters[0] as (event: ToolExecuteAfterEvent) => void;
    after({
      tool: "subagent",
      input: { agent: "writer", prompt: "DISPATCH-DELEGATION del-b" },
      result: { sessionID: "child-X" },
    });
    // Duplicate disclosed; terminal evidence preserved; reads prefer del-b.
    assert.equal(delegation.getIntent("del-b")?.childSessionID, "child-X");
    assert.equal(delegation.getIntent("del-a")?.lastOutcome, "succeeded");
    assert.equal(delegation.getIntentByChild("child-X")?.delegationId, "del-b");
    const parsed = lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
    const dups = parsed.filter((p) => p.kind === "delegation.after.duplicate");
    assert.equal(dups.length, 1);
    assert.equal(dups[0]?.data["delegationId"], "del-b");
    assert.equal(dups[0]?.data["childSessionID"], "child-X");
    assert.equal(dups[0]?.data["preservedTerminalDelegationId"], "del-a");
  });
});
