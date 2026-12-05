// dispatch-jp2: multi-delegation correlation race — exact after-link
// correlation with the session.created FIFO path kept as fallback.
//
// The dispatch-ttp live gap: near-simultaneous subagent launches bound
// the quality/structure intents to the wrong children via FIFO
// parent+seat matching; after.linked then refused DELEG-CHILD-MISMATCH
// and the quality intent completed with no round line. The fix: the
// subagent after-hook carries the delegationId (parsed from the launch
// token) plus the child sessionID (returned by the tool call) and links
// THAT pair exactly; session.created binds only children with no prior
// exact link (fallback for launches whose after-hook missed). Either
// arrival order converges; a FIFO bind that conflicts with an exact link
// is corrected and the correction is logged.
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
import {
  DelegationRegistry,
  type DelegationEnvelope,
} from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";

const ROOT = "/workspace";

function envelope(overrides: Partial<DelegationEnvelope> = {}): DelegationEnvelope {
  return {
    delegationId: "del-q",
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

interface Harness {
  before: (event: ToolExecuteEvent) => void;
  after: (event: ToolExecuteAfterEvent) => void;
  emit: (event: HostSessionEvent) => Promise<void>;
  delegation: DelegationRegistry;
  sessions: Map<string, HostSessionInfo>;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
}

function flushEvents(): Promise<void> {
  return new Promise((resolve) => setImmediate(() => setImmediate(() => resolve())));
}

async function harness(): Promise<Harness> {
  const lines: string[] = [];
  const befores: Array<(event: ToolExecuteEvent) => void> = [];
  const afters: Array<(event: ToolExecuteAfterEvent) => void> = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const defs: DispatchToolDefinition[] = [];
  const sessions = new Map<string, HostSessionInfo>();
  const delegation = new DelegationRegistry();
  await setupDispatchPlugin(
    {
      appVersion: "test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(listener): void {
        befores.push(listener);
      },
      registerTools(register): void {
        register({ add: (def) => void defs.push(def) });
      },
      onToolExecuteAfter(listener): void {
        afters.push(listener);
      },
      onHostEvent(_types, listener): void {
        hosts.push(listener);
      },
      getSession(query: { readonly sessionID: string }): HostSessionInfo | undefined {
        return sessions.get(query.sessionID);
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
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  const emitHost = hosts[0] as (event: HostSessionEvent) => void | Promise<void>;
  return {
    before: befores[0] as (event: ToolExecuteEvent) => void,
    after: afters[0] as (event: ToolExecuteAfterEvent) => void,
    emit: async (event: HostSessionEvent): Promise<void> => {
      await emitHost(event);
      await flushEvents();
      await flushEvents();
    },
    delegation,
    sessions,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
  };
}

function afterFor(delegationId: string, childSessionID: string): ToolExecuteAfterEvent {
  return {
    tool: "subagent",
    input: { agent: "writer", prompt: `DISPATCH-DELEGATION ${delegationId}` },
    result: { sessionID: childSessionID },
  };
}

function created(childSessionID: string): HostSessionEvent {
  return {
    type: "session.created",
    data: { sessionID: childSessionID, parentID: "parent-1", agent: "writer" },
  };
}

describe("dispatch-jp2 RACE: exact after-links correlate before created events (after-first)", () => {
  it("two same-parent same-seat intents each bind their own child; no FIFO mis-bind; rounds attribute to both", async () => {
    const h = await harness();
    h.delegation.registerIntent(envelope({ delegationId: "del-q" }), "parent-1");
    h.delegation.registerIntent(envelope({ delegationId: "del-s" }), "parent-1");
    // Near-simultaneous launches return: exact pairs carried by the after-hook.
    h.after(afterFor("del-q", "child-Q"));
    h.after(afterFor("del-s", "child-S"));
    assert.equal(h.delegation.getIntent("del-q")?.childSessionID, "child-Q");
    assert.equal(h.delegation.getIntent("del-s")?.childSessionID, "child-S");
    // The session.created events arrive late: already exact-linked, so the
    // FIFO fallback must not re-bind — known-idempotent, no created.linked.
    await h.emit(created("child-Q"));
    await h.emit(created("child-S"));
    assert.equal(h.delegation.getIntent("del-q")?.childSessionID, "child-Q");
    assert.equal(h.delegation.getIntent("del-s")?.childSessionID, "child-S");
    assert.ok(h.kinds().includes("delegation.created.known"));
    assert.ok(!h.kinds().includes("delegation.created.linked"));
    assert.ok(!h.kinds().includes("delegation.after.corrected"));
    // Round attribution is correct for both children.
    h.sessions.set("child-Q", { sessionID: "child-Q", parentID: "parent-1", agent: "writer" });
    h.sessions.set("child-S", { sessionID: "child-S", parentID: "parent-1", agent: "writer" });
    await h.emit({ type: "session.idle", data: { sessionID: "child-Q" } });
    await h.emit({ type: "session.idle", data: { sessionID: "child-S" } });
    assert.equal(h.delegation.getIntent("del-q")?.rounds, 1);
    assert.equal(h.delegation.getIntent("del-s")?.rounds, 1);
    const rounds = h.data("delegation.child.round");
    assert.equal(rounds.length, 2);
    assert.deepEqual(
      rounds.map((r) => r["delegationId"]).sort(),
      ["del-q", "del-s"],
    );
  });
});

describe("dispatch-jp2 RACE: exact after-links correct a swapped FIFO bind (created-first)", () => {
  it("wrong FIFO binds converge to the exact pairs with the correction logged", async () => {
    const h = await harness();
    h.delegation.registerIntent(envelope({ delegationId: "del-q" }), "parent-1");
    h.delegation.registerIntent(envelope({ delegationId: "del-s" }), "parent-1");
    // Host creates the structure child first: FIFO mis-binds both intents
    // (the dispatch-ttp live shape — oldest-pending guesses wrong).
    await h.emit(created("child-S"));
    await h.emit(created("child-Q"));
    assert.equal(h.delegation.getIntent("del-q")?.childSessionID, "child-S");
    assert.equal(h.delegation.getIntent("del-s")?.childSessionID, "child-Q");
    // The exact after-links arrive late and correct both binds.
    h.after(afterFor("del-q", "child-Q"));
    assert.equal(h.delegation.getIntent("del-q")?.childSessionID, "child-Q");
    h.after(afterFor("del-s", "child-S"));
    assert.equal(h.delegation.getIntent("del-q")?.childSessionID, "child-Q");
    assert.equal(h.delegation.getIntent("del-s")?.childSessionID, "child-S");
    const corrected = h.data("delegation.after.corrected");
    assert.ok(corrected.length >= 1);
    assert.ok(
      corrected.some((c) => c["delegationId"] === "del-q" && c["childSessionID"] === "child-Q"),
    );
    // Both intents active with correct attribution: idle rounds land on
    // the exact children, never on the FIFO-guessed ones.
    h.sessions.set("child-Q", { sessionID: "child-Q", parentID: "parent-1", agent: "writer" });
    h.sessions.set("child-S", { sessionID: "child-S", parentID: "parent-1", agent: "writer" });
    await h.emit({ type: "session.idle", data: { sessionID: "child-Q" } });
    await h.emit({ type: "session.idle", data: { sessionID: "child-S" } });
    assert.equal(h.delegation.getIntent("del-q")?.rounds, 1);
    assert.equal(h.delegation.getIntent("del-s")?.rounds, 1);
    assert.equal(h.delegation.getIntent("del-q")?.state, "active");
    assert.equal(h.delegation.getIntent("del-s")?.state, "active");
  });
});

describe("dispatch-jp2 FALLBACK: a child with no after-link still FIFO-binds (legacy preserved)", () => {
  it("session.created links the oldest pending intent when the after-hook missed", async () => {
    const h = await harness();
    h.delegation.registerIntent(envelope({ delegationId: "del-1" }), "parent-1");
    h.delegation.registerIntent(envelope({ delegationId: "del-2" }), "parent-1");
    // No after-hook fires for this launch (result carried no sessionID).
    await h.emit(created("child-1"));
    assert.equal(h.delegation.getIntent("del-1")?.childSessionID, "child-1");
    assert.equal(h.delegation.getIntent("del-1")?.state, "active");
    assert.equal(h.delegation.getIntent("del-2")?.state, "pending");
    assert.ok(h.kinds().includes("delegation.created.linked"));
  });
});

describe("dispatch-jp2 CONFLICT: a FIFO bind followed by an exact link corrects", () => {
  it("exact claims a different child: target corrected, previous recorded, correction logged", async () => {
    const h = await harness();
    h.delegation.registerIntent(envelope({ delegationId: "del-1" }), "parent-1");
    await h.emit(created("child-X"));
    assert.equal(h.delegation.getIntent("del-1")?.childSessionID, "child-X");
    h.after(afterFor("del-1", "child-Y"));
    assert.equal(h.delegation.getIntent("del-1")?.childSessionID, "child-Y");
    assert.equal(h.delegation.getIntent("del-1")?.state, "active");
    const corrected = h.data("delegation.after.corrected");
    assert.equal(corrected.length, 1);
    assert.equal(corrected[0]?.["delegationId"], "del-1");
    assert.equal(corrected[0]?.["childSessionID"], "child-Y");
    assert.equal(corrected[0]?.["previousChildSessionID"], "child-X");
    // Re-delivery of the same exact pair is idempotent, not a correction.
    h.after(afterFor("del-1", "child-Y"));
    assert.equal(h.data("delegation.after.corrected").length, 1);
    assert.ok(h.kinds().includes("delegation.after.linked"));
  });

  it("exact steals a FIFO-claimed child from the wrong intent: displaces it to pending", async () => {
    const h = await harness();
    h.delegation.registerIntent(envelope({ delegationId: "del-a" }), "parent-1");
    h.delegation.registerIntent(envelope({ delegationId: "del-b" }), "parent-1");
    await h.emit(created("child-X"));
    assert.equal(h.delegation.getIntent("del-a")?.childSessionID, "child-X");
    // The exact owner of child-X is del-b: it takes the child, del-a's
    // wrong FIFO claim is released back to pending.
    h.after(afterFor("del-b", "child-X"));
    assert.equal(h.delegation.getIntent("del-b")?.childSessionID, "child-X");
    assert.equal(h.delegation.getIntent("del-b")?.state, "active");
    assert.equal(h.delegation.getIntent("del-a")?.childSessionID, undefined);
    assert.equal(h.delegation.getIntent("del-a")?.state, "pending");
    const corrected = h.data("delegation.after.corrected");
    assert.equal(corrected.length, 1);
    assert.equal(corrected[0]?.["displacedDelegationId"], "del-a");
  });
});

describe("dispatch-jp2 REGISTRY: linkChildExact units pin the precedence contract", () => {
  function twoPending(): DelegationRegistry {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope({ delegationId: "del-a" }), "parent-1");
    registry.registerIntent(envelope({ delegationId: "del-b" }), "parent-1");
    return registry;
  }

  it("fresh exact link activates with DELEG-CHILD-LINKED, uncorrected", () => {
    const registry = twoPending();
    assert.deepEqual(registry.linkChildExact("del-a", "child-A"), {
      linked: true,
      reason: "DELEG-CHILD-LINKED",
      corrected: false,
    });
    assert.equal(registry.getIntent("del-a")?.state, "active");
  });

  it("same pair re-links idempotent DELEG-CHILD-KNOWN", () => {
    const registry = twoPending();
    registry.linkChildExact("del-a", "child-A");
    assert.deepEqual(registry.linkChildExact("del-a", "child-A"), {
      linked: true,
      reason: "DELEG-CHILD-KNOWN",
      corrected: false,
    });
  });

  it("unknown ids and terminal intents refuse", () => {
    const registry = twoPending();
    assert.deepEqual(registry.linkChildExact("missing", "child-A"), {
      linked: false,
      reason: "DELEG-NO-RECORD",
      corrected: false,
    });
    registry.completeIntent("del-a");
    assert.deepEqual(registry.linkChildExact("del-a", "child-A"), {
      linked: false,
      reason: "DELEG-TERMINAL",
      corrected: false,
    });
  });

  it("overwriting a FIFO child corrects with the previous id recorded", () => {
    const registry = twoPending();
    registry.linkChild("del-a", "child-X");
    const out = registry.linkChildExact("del-a", "child-Y");
    assert.equal(out.linked, true);
    assert.equal(out.reason, "DELEG-CHILD-CORRECTED");
    assert.equal(out.corrected, true);
    assert.equal(out.previousChildSessionID, "child-X");
    assert.equal(registry.getIntent("del-a")?.childSessionID, "child-Y");
  });

  it("legacy linkChild semantics unchanged (mismatch still refuses)", () => {
    const registry = twoPending();
    registry.linkChild("del-a", "child-X");
    assert.deepEqual(registry.linkChild("del-a", "child-Y"), {
      linked: false,
      reason: "DELEG-CHILD-MISMATCH",
    });
  });
});
