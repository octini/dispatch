// Phase-4 build-binding slice: every bound service has a production caller
// (the plugin's tool.execute.before hook) and durable effects (snapshots
// recorded to the decision log, restorable across restart).
//
// Authority: PLAN section 8, Phase-3 exit clause + dispatch-4mw.19
// build-binding step (delegation + beads + review first slice).
// Pi-era src/ is untouched; the port is additive.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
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
  type ResumeCheck,
  type ResumeContext,
  type SessionIdentity,
} from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry, type CouncilRunRecord } from "../v2/review.js";
import { SddRegistry } from "../v2/sdd.js";

const ROOT = "/workspace";

const IDENTITY: SessionIdentity = {
  model: "m",
  variant: "v",
  preset: "p",
  seatConfig: "s",
  tools: "t",
  hostVersion: "h",
};

const RESUME_CONTEXT: ResumeContext = {
  promptFingerprint: "fp",
  workspace: ROOT,
  permissionEpoch: "e1",
};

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

function resumeCheck(): ResumeCheck {
  return {
    identity: IDENTITY,
    specRevision: "r1",
    promptFingerprint: "fp",
    workspace: ROOT,
    permissionEpoch: "e1",
    authorityValid: true,
    underBudget: true,
  };
}

function councilRun(): CouncilRunRecord {
  return {
    caseId: "c1",
    artifactRevision: "r1",
    trigger: "designated",
    packet: {
      caseId: "c1",
      artifactRevision: "r1",
      frozen: true,
      hasRawTranscript: false,
      truncated: false,
      claimFindings: { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION },
    },
    returns: [
      { lens: "risk", vote: "pass", findings: [] },
      { lens: "quality", vote: "pass", findings: [] },
      { lens: "structure", vote: "block", dissent: "needs work", findings: [] },
    ],
    verdict: {
      verdict: "pass",
      reason: "COUNCIL-MAJORITY-PASS",
      dissent: "needs work",
      findings: [],
    },
    evidenceEnumeration: { executedChecks: [], inspectedEvidence: [] },
    recordedBy: "dispatcher",
  };
}

interface Harness {
  tool: (event: ToolExecuteEvent) => void;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
  sdd: SddRegistry;
}

async function harness(): Promise<Harness> {
  const lines: string[] = [];
  const tools: Array<(event: ToolExecuteEvent) => void> = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const sessions = new Map<string, HostSessionInfo>([
    ["ses-1", { sessionID: "ses-1", directory: ROOT, projectDirectory: ROOT }],
  ]);
  const sdd = new SddRegistry();
  const services = {
    delegation: new DelegationRegistry(),
    beads: new BeadOperationLedger(),
    council: new CouncilRegistry(),
    sdd,
  };
  await setupDispatchPlugin(
    {
      appVersion: "test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(listener): void {
        tools.push(listener);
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
    services,
  );
  await hosts[0]?.({ type: "session.created", data: { sessionID: "ses-1" } });
  const tool = tools[0] as (event: ToolExecuteEvent) => void;
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    tool,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
    sdd,
  };
}

function call(tool: (e: ToolExecuteEvent) => void, input: Record<string, unknown>): void {
  tool({ tool: "test-tool", input, sessionID: "ses-1" });
}

describe("Phase-4 BINDING delegation: envelope + registry + resume bar", () => {
  it("valid envelope registers and records a restorable snapshot", async () => {
    const h = await harness();
    call(h.tool, {
      delegationEnvelope: envelope(),
      hostSessionId: "ses-1",
      sessionIdentity: IDENTITY,
      resumeContext: RESUME_CONTEXT,
    });
    const registered = h.data("delegation.registered");
    assert.equal(registered.length, 1);
    assert.equal(registered[0]?.["reason"], "DELEG-REGISTERED");
    const snaps = h.data("delegation.snapshot");
    assert.equal(snaps.length, 1);
    const fresh = new DelegationRegistry();
    fresh.restore(snaps[0]?.["snapshot"] as never);
    assert.deepEqual(fresh.snapshot().sessions.map((s) => s.hostSessionId), ["ses-1"]);
  });

  it("invalid envelope is rejected by tag and registers nothing", async () => {
    const h = await harness();
    const bad = { ...envelope(), delegationId: "" };
    call(h.tool, { delegationEnvelope: bad, hostSessionId: "ses-1" });
    assert.equal(h.data("delegation.envelope.rejected").length, 1);
    assert.equal(h.data("delegation.registered").length, 0);
    assert.equal(h.data("delegation.snapshot").length, 0);
  });

  it("no-identity envelope is REJECTED with a logged reason, never a silent no-op", async () => {
    const h = await harness();
    call(h.tool, { delegationEnvelope: envelope() });
    call(h.tool, { delegationEnvelope: envelope(), hostSessionId: "ses-1" });
    const rejected = h.data("delegation.envelope.rejected");
    assert.equal(rejected.length, 2);
    assert.match(String(rejected[0]?.["reason"] ?? ""), /DELEG-NO-IDENTITY/);
    assert.match(String(rejected[1]?.["reason"] ?? ""), /DELEG-NO-IDENTITY/);
    assert.equal(h.data("delegation.registered").length, 0);
    assert.equal(h.data("delegation.snapshot").length, 0);
  });

  it("resume bar: parks without recorded progress", async () => {
    const h = await harness();
    call(h.tool, {
      delegationEnvelope: envelope(),
      hostSessionId: "ses-1",
      sessionIdentity: IDENTITY,
      resumeContext: RESUME_CONTEXT,
    });
    call(h.tool, { hostSessionId: "ses-1", resumeCheck: resumeCheck() });
    const first = h.data("delegation.resume");
    assert.equal(first[first.length - 1]?.["reason"], "DELEG-NO-PROGRESS");
  });

  it("REV1 F2: the runtime resume path refuses a parked branch", async () => {
    const h = await harness();
    call(h.tool, {
      delegationEnvelope: envelope(),
      hostSessionId: "ses-1",
      sessionIdentity: IDENTITY,
      resumeContext: RESUME_CONTEXT,
    });
    assert.equal(
      h.sdd.parkBranch({
        id: "park-1",
        affectedBranch: "writer/t1",
        parkPoint: "pause before continuation",
        whatStaysFree: "nothing else runs here",
        perCaseMaterialityJustification: "material change on this branch",
        class: "user-needed",
        parkedAt: new Date().toISOString(),
      }).parked,
      true,
    );
    call(h.tool, { hostSessionId: "ses-1", resumeCheck: resumeCheck() });
    const verdicts = h.data("delegation.resume");
    assert.equal(verdicts[verdicts.length - 1]?.["reason"], "DELEG-BRANCH-PARKED");
  });

  it("REV1 F2: a covering impact check satisfies the spec gate at runtime", async () => {
    const h = await harness();
    call(h.tool, {
      delegationEnvelope: envelope(),
      hostSessionId: "ses-1",
      sessionIdentity: IDENTITY,
      resumeContext: RESUME_CONTEXT,
    });
    assert.equal(
      h.sdd.recordImpactCheck({
        id: "imp-r2",
        changedRevision: "r2",
        affectedBranches: ["writer/t1"],
        perItemNeed: [{ branch: "writer/t1", need: "material" }],
        outcome: "renewed approval recorded for r2",
        recordedAt: new Date().toISOString(),
      }).recorded,
      true,
    );
    call(h.tool, { hostSessionId: "ses-1", resumeCheck: { ...resumeCheck(), specRevision: "r2" } });
    // The spec gate is satisfied per items — only recorded progress is
    // still missing (the runtime path never records it).
    const verdicts = h.data("delegation.resume");
    assert.equal(verdicts[verdicts.length - 1]?.["reason"], "DELEG-NO-PROGRESS");
  });
});

describe("Phase-4 BINDING beads: typed mutations through the tool path", () => {
  it("dispatcher create authorizes, records the operation, snapshots", async () => {
    const h = await harness();
    call(h.tool, {
      beadMutation: {
        mutation: "create",
        seat: "dispatcher",
        issueKind: "planning",
        tracker: "reachable",
      },
      beadOperationId: "op-1",
    });
    assert.equal(h.data("beads.mutation")[0]?.["reason"], "BEADS-MUTATION-OK");
    assert.equal(h.data("beads.operation")[0]?.["reason"], "BEADS-OP-RECORDED");
    const snaps = h.data("beads.snapshot");
    assert.equal(snaps.length, 1);
    const fresh = new BeadOperationLedger();
    fresh.restore(snaps[0]?.["snapshot"] as never);
    assert.deepEqual(fresh.snapshot().operations, { "op-1": "uncertain" });
  });

  it("specialist mutation is denied and records no operation", async () => {
    const h = await harness();
    call(h.tool, {
      beadMutation: { mutation: "close", seat: "writer", tracker: "reachable" },
      beadOperationId: "op-1",
    });
    assert.equal(h.data("beads.mutation")[0]?.["reason"], "BEADS-MUTATION-DENIED");
    assert.equal(h.data("beads.operation").length, 0);
    assert.equal(h.data("beads.snapshot").length, 0);
  });

  it("outage parks the mutation", async () => {
    const h = await harness();
    call(h.tool, {
      beadMutation: { mutation: "claim", seat: "dispatcher", tracker: "outage" },
      beadOperationId: "op-1",
    });
    assert.equal(h.data("beads.mutation")[0]?.["reason"], "BEADS-OUTAGE-PARK");
    assert.equal(h.data("beads.snapshot").length, 0);
  });
});

describe("Phase-4 BINDING review: triggers and verdict registry", () => {
  it("designated work convenes, routine work skips", async () => {
    const h = await harness();
    h.tool({
      tool: "dispatch_review",
      input: { trigger: { designatedClass: true, onDemandRequested: false } },
      agent: "dispatcher",
    });
    h.tool({
      tool: "dispatch_review",
      input: { trigger: { designatedClass: false, onDemandRequested: false } },
      agent: "dispatcher",
    });
    const triggers = h.data("council.trigger");
    assert.equal(triggers[0]?.["reason"], "COUNCIL-AUTO-DESIGNATED");
    assert.equal(triggers[1]?.["reason"], "COUNCIL-ROUTINE-SKIP");
  });

  it("dispatcher run records with a restorable snapshot; specialist refused", async () => {
    const h = await harness();
    h.tool({ tool: "dispatch_review", input: { run: councilRun() }, agent: "dispatcher" });
    assert.equal(h.data("council.recorded")[0]?.["reason"], "COUNCIL-RECORDED");
    const snaps = h.data("council.snapshot");
    assert.equal(snaps.length, 1);
    const fresh = new CouncilRegistry();
    fresh.restore(snaps[0]?.["snapshot"] as never);
    assert.equal(fresh.authorityFor("c1", "r1")?.verdict, "pass");
    h.tool({
      tool: "dispatch_review",
      input: { run: { ...councilRun(), recordedBy: "writer" } },
      agent: "dispatcher",
    });
    const recorded = h.data("council.recorded");
    assert.equal(recorded[recorded.length - 1]?.["reason"], "COUNCIL-RECORD-DENIED");
  });
});

describe("dispatch-xym WIRING: tools register when the host supports them", () => {
  it("registerTools receives the seventeen dispatch tools with effective ids", async () => {
    const h = await fullHarness();
    assert.equal(h.defs.length, 17);
    assert.deepEqual(
      h.defs.map((d) => d.name),
      ["delegate", "status", "complete", "approve", "bead", "beads_show", "beads_list", "beads_ready", "beads_blocked", "beads_search", "beads_memories", "review", "sdd", "memory", "retrieve", "skill", "vision"],
    );
    for (const def of h.defs) {
      assert.deepEqual(def.options, { namespace: "dispatch", codemode: false });
    }
    assert.ok(h.kinds().includes("tools.registered"));
    assert.ok(h.kinds().includes("tool.execute.after.registered"));
    assert.ok(h.kinds().includes("host.events.registered"));
    assert.deepEqual(h.eventTypes(), [
      "session.created",
      "session.moved",
      "session.status",
      "session.idle",
      "session.execution.succeeded",
      "session.execution.failed",
      "session.execution.interrupted",
      "session.usage.updated",
      "session.usage.recorded",
    ]);
  });

  it("REV1 F1: dispatch_sdd executes against the bound registry, not SDD-UNBOUND", async () => {
    const h = await fullHarness();
    const def = h.defs.find((d) => d.name === "sdd");
    assert.ok(def !== undefined, "dispatch_sdd registered");
    const out = JSON.parse(
      (
        await def.execute(
          {
            operation: "park",
            id: "park-bound",
            affectedBranch: "writer/t1",
            parkPoint: "pause before continuation",
            whatStaysFree: "independent work",
            perCaseMaterialityJustification: "material change on this branch",
            class: "user-needed",
            parkedAt: new Date().toISOString(),
          },
          { sessionID: "parent-1", agent: "dispatcher" },
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(out["reason"], "SDD-PARK-RECORDED");
    assert.equal(h.sdd.getPark("park-bound")?.affectedBranch, "writer/t1");
    assert.equal(h.sdd.isBranchParked("writer/t1"), true);
  });

  it("REV1 F1: the delegate park gate fires through the tool path", async () => {
    const h = await fullHarness();
    assert.equal(
      h.sdd.parkBranch({
        id: "park-1",
        affectedBranch: "writer/t1",
        parkPoint: "pause before continuation",
        whatStaysFree: "independent work",
        perCaseMaterialityJustification: "material change on this branch",
        class: "user-needed",
        parkedAt: new Date().toISOString(),
      }).parked,
      true,
    );
    const delegate = h.defs.find((d) => d.name === "delegate");
    assert.ok(delegate !== undefined, "dispatch_delegate registered");
    const run = async (taskId: string, delegationId: string): Promise<Record<string, unknown>> =>
      JSON.parse(
        (
          await delegate.execute(
            { ...envelope(), taskId, delegationId },
            { sessionID: "parent-1", agent: "dispatcher" },
          )
        ).content,
      ) as Record<string, unknown>;
    assert.equal((await run("t1", "d-parked"))["reason"], "DELEG-BRANCH-PARKED");
    assert.equal((await run("t9", "d-free"))["reason"], "DELEG-INTENT-REGISTERED");
  });

  it("hosts without the 2.3.0 surface keep prior behavior with missing logs", async () => {
    const lines: string[] = [];
    const tools: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          tools.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      ROOT,
      { delegation: new DelegationRegistry() },
    );
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(kinds.filter((k) => k === "host.capability.missing").length >= 3);
    const tool = tools[0] as (event: ToolExecuteEvent) => void;
    tool({ tool: "test-tool", input: {} });
    assert.ok(lines.some((l) => l.includes("tool.execute.before.seen")));
  });
});

describe("dispatch-xym WIRING: subagent seat identity fails closed", () => {
  function subagent(agent: string, prompt: string, sessionID?: string): ToolExecuteEvent {
    return sessionID === undefined
      ? { tool: "subagent", input: { agent, prompt } }
      : { tool: "subagent", input: { agent, prompt }, sessionID };
  }

  it("seat agent without a token throws DELEG-NO-IDENTITY", async () => {
    const h = await fullHarness();
    assert.throws(() => h.before(subagent("writer", "do the thing")), /DELEG-NO-IDENTITY/);
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
  });

  it("unknown delegation token throws DELEG-NO-IDENTITY", async () => {
    const h = await fullHarness();
    assert.throws(
      () => h.before(subagent("writer", "DISPATCH-DELEGATION del-9")),
      /DELEG-NO-IDENTITY/,
    );
  });

  it("seat-mismatched token throws DELEG-NO-IDENTITY", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    assert.throws(
      () => h.before(subagent("seeker", "DISPATCH-DELEGATION d1")),
      /DELEG-NO-IDENTITY/,
    );
  });

  it("token bound to another parent throws DELEG-PARENT-MISMATCH", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    assert.throws(
      () => h.before(subagent("writer", "prefix DISPATCH-DELEGATION d1 suffix", "parent-2")),
      /DELEG-PARENT-MISMATCH/,
    );
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
    assert.equal(h.delegation.getIntent("d1")?.parentSessionID, "parent-1");
  });

  it("terminal token throws DELEG-TERMINAL", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    h.delegation.completeIntent("d1");
    assert.throws(
      () => h.before(subagent("writer", "prefix DISPATCH-DELEGATION d1 suffix", "parent-1")),
      /DELEG-TERMINAL/,
    );
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
  });

  it("valid token allows and links the parent session", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), undefined);
    h.before(subagent("writer", "prefix DISPATCH-DELEGATION d1 suffix", "parent-1"));
    assert.equal(h.delegation.getIntent("d1")?.parentSessionID, "parent-1");
    assert.ok(h.kinds().includes("delegation.before.linked"));
  });

  it("non-seat agents log and allow without a token", async () => {
    const h = await fullHarness();
    assert.doesNotThrow(() => h.before(subagent("custom-agent", "do the thing")));
    assert.ok(h.kinds().includes("subagent.unseated"));
    assert.ok(h.kinds().includes("tool.execute.before.seen"));
  });
});

describe("dispatch-xym WIRING: caller authority on mutating dispatch tools", () => {
  it("specialist and absent callers throw DISPATCH-CALLER-DENIED", async () => {
    const h = await fullHarness();
    for (const tool of [
      "dispatch_delegate",
      "dispatch_complete",
      "dispatch_approve",
      "dispatch_bead",
      "dispatch_review",
    ]) {
      for (const agent of ["writer", "seeker", "expert", undefined]) {
        assert.throws(
          () => h.before({ tool, input: {}, agent: agent as string }),
          /DISPATCH-CALLER-DENIED/,
          `${tool} blocks ${String(agent)}`,
        );
      }
    }
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
  });

  it("dispatcher callers pass and status stays callable for every seat", async () => {
    const h = await fullHarness();
    assert.doesNotThrow(() =>
      h.before({ tool: "dispatch_approve", input: { action: "read" }, agent: "dispatcher" }),
    );
    for (const agent of ["dispatcher", "writer", "seeker", "expert"]) {
      assert.doesNotThrow(() =>
        h.before({ tool: "dispatch_status", input: { delegationId: "d1" }, agent }),
      );
    }
  });
});

describe("dispatch-xym WIRING: after-hook links the child best-effort", () => {
  it("result sessionID links the child and activates the intent", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    h.after({
      tool: "subagent",
      input: { agent: "writer", prompt: "DISPATCH-DELEGATION d1" },
      result: { sessionID: "child-1" },
    });
    assert.equal(h.delegation.getIntent("d1")?.childSessionID, "child-1");
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.ok(h.kinds().includes("delegation.after.linked"));
  });

  it("nested metadata.sessionID links the child (2.0.27 recorded evidence)", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    h.after({
      tool: "subagent",
      input: { agent: "writer", prompt: "DISPATCH-DELEGATION d1" },
      result: { metadata: { sessionID: "child-9" } },
    });
    assert.equal(h.delegation.getIntent("d1")?.childSessionID, "child-9");
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.ok(h.kinds().includes("delegation.after.linked"));
  });

  it("result without a sessionID logs unresolved and stays pending", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    h.after({
      tool: "subagent",
      input: { agent: "writer", prompt: "DISPATCH-DELEGATION d1" },
      result: { content: "no id here" },
    });
    assert.equal(h.delegation.getIntent("d1")?.state, "pending");
    assert.ok(h.kinds().includes("delegation.after.unresolved"));
  });

  it("unknown tokens and tokenless calls never throw", async () => {
    const h = await fullHarness();
    assert.doesNotThrow(() =>
      h.after({
        tool: "subagent",
        input: { agent: "writer", prompt: "DISPATCH-DELEGATION del-9" },
        result: { sessionID: "child-1" },
      }),
    );
    assert.ok(h.kinds().includes("delegation.after.unknown"));
    assert.doesNotThrow(() =>
      h.after({ tool: "subagent", input: { agent: "writer", prompt: "plain" }, result: {} }),
    );
  });
});

describe("dispatch-xym WIRING: session.created correlates parent plus seat", () => {
  it("links the oldest pending intent for that parent and seat", async () => {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    h.delegation.registerIntent({ ...envelope(), delegationId: "d2" }, "parent-1");
    await h.emit({
      type: "session.created",
      data: { sessionID: "child-1", parentID: "parent-1", agent: "writer" },
    });
    assert.equal(h.delegation.getIntent("d1")?.childSessionID, "child-1");
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.equal(h.delegation.getIntent("d2")?.state, "pending");
    assert.ok(h.kinds().includes("delegation.created.linked"));
  });

  it("unmatched parents and non-seat agents log without linking", async () => {
    const h = await fullHarness();
    await h.emit({
      type: "session.created",
      data: { sessionID: "child-1", parentID: "parent-9", agent: "writer" },
    });
    assert.ok(h.kinds().includes("delegation.created.unmatched"));
    await h.emit({
      type: "session.created",
      data: { sessionID: "child-2", parentID: "parent-1", agent: "custom-agent" },
    });
    assert.ok(h.kinds().includes("delegation.created.ignored"));
  });
});

describe("dispatch-xym WIRING: lifecycle transitions from host events", () => {
  async function linked(): Promise<FullHarness> {
    const h = await fullHarness();
    h.delegation.registerIntent(envelope(), "parent-1");
    await h.emit({
      type: "session.created",
      data: { sessionID: "child-1", parentID: "parent-1", agent: "writer" },
    });
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    return h;
  }

  it("repeated idle records rounds only, never completes", async () => {
    const h = await linked();
    h.sessions.set("child-1", { sessionID: "child-1", parentID: "parent-1", agent: "writer" });
    await h.emit({ type: "session.idle", data: { sessionID: "child-1" } });
    await h.emit({ type: "session.idle", data: { sessionID: "child-1" } });
    assert.equal(h.delegation.getIntent("d1")?.rounds, 2);
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.equal(h.data("delegation.child.round").length, 2);
  });

  it("succeeded outcome records a round with advisory evidence, never completion", async () => {
    const h = await linked();
    h.sessions.set("child-1", {
      sessionID: "child-1",
      parentID: "parent-1",
      agent: "writer",
      outcome: "succeeded",
    });
    await h.emit({ type: "session.execution.succeeded", data: { sessionID: "child-1" } });
    await h.emit({ type: "session.idle", data: { sessionID: "child-1" } });
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.equal(h.delegation.getIntent("d1")?.rounds, 2);
    assert.equal(h.delegation.getIntent("d1")?.lastOutcome, "succeeded");
    assert.equal(h.data("delegation.child.round").length, 2);
    assert.equal(h.kinds().includes("delegation.child.completed"), false);
  });

  it("explicit completion ends the intent after the final report", async () => {
    const h = await linked();
    h.sessions.set("child-1", {
      sessionID: "child-1",
      parentID: "parent-1",
      agent: "writer",
      outcome: "succeeded",
    });
    await h.emit({ type: "session.execution.succeeded", data: { sessionID: "child-1" } });
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
    assert.deepEqual(h.delegation.completeIntent("d1"), {
      completed: true,
      reason: "DELEG-COMPLETED",
    });
    assert.equal(h.delegation.getIntent("d1")?.state, "completed");
  });

  it("failure and interrupt crash the intent", async () => {
    const failed = await linked();
    failed.sessions.set("child-1", {
      sessionID: "child-1",
      parentID: "parent-1",
      agent: "writer",
      outcome: "failed",
    });
    await failed.emit({ type: "session.execution.failed", data: { sessionID: "child-1" } });
    assert.equal(failed.delegation.getIntent("d1")?.state, "crashed");
    const interrupted = await linked();
    interrupted.sessions.set("child-1", {
      sessionID: "child-1",
      parentID: "parent-1",
      agent: "writer",
      outcome: "interrupted",
    });
    await interrupted.emit({ type: "session.execution.interrupted", data: { sessionID: "child-1" } });
    assert.equal(interrupted.delegation.getIntent("d1")?.state, "crashed");
    assert.ok(interrupted.kinds().includes("delegation.child.crashed"));
  });

  it("unknown children log only and never throw", async () => {
    const h = await linked();
    await h.emit({ type: "session.idle", data: { sessionID: "child-9" } });
    await h.emit({ type: "session.status", data: { sessionID: "child-9" } });
    assert.equal(h.data("delegation.child.unknown").length, 2);
    assert.equal(h.delegation.getIntent("d1")?.state, "active");
  });

  it("missing getSession keeps the child map with a capability log", async () => {
    const lines: string[] = [];
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
    const delegation = new DelegationRegistry();
    delegation.registerIntent(envelope(), "parent-1");
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener);
        },
        onHostEvent(_types, listener): void {
          hosts.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      ROOT,
      { delegation },
    );
    const emit = hosts[0] as (event: HostSessionEvent) => void | Promise<void>;
    await emit({
      type: "session.created",
      data: { sessionID: "child-1", parentID: "parent-1", agent: "writer" },
    });
    await flushEvents();
    await emit({ type: "session.idle", data: { sessionID: "child-1" } });
    await flushEvents();
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(kinds.includes("host.capability.missing"));
    assert.equal(delegation.getIntent("d1")?.state, "active");
    assert.equal(delegation.getIntentByChild("child-1")?.delegationId, "d1");
  });
});

interface FullHarness {
  before: (event: ToolExecuteEvent) => void;
  after: (event: ToolExecuteAfterEvent) => void;
  emit: (event: HostSessionEvent) => Promise<void>;
  eventTypes: () => readonly string[];
  defs: DispatchToolDefinition[];
  delegation: DelegationRegistry;
  sdd: SddRegistry;
  sessions: Map<string, HostSessionInfo>;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
}

function flushEvents(): Promise<void> {
  return new Promise((resolve) => setImmediate(() => setImmediate(() => resolve())));
}

async function fullHarness(): Promise<FullHarness> {
  const lines: string[] = [];
  const befores: Array<(event: ToolExecuteEvent) => void> = [];
  const afters: Array<(event: ToolExecuteAfterEvent) => void> = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const hostTypes: string[][] = [];
  const defs: DispatchToolDefinition[] = [];
  const sessions = new Map<string, HostSessionInfo>();
  const delegation = new DelegationRegistry();
  const sdd = new SddRegistry();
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
      onHostEvent(types, listener): void {
        hostTypes.push([...types]);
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
      sdd,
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
    eventTypes: () => hostTypes[0] ?? [],
    defs,
    delegation,
    sdd,
    sessions,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
  };
}

describe("Phase-4 BINDING safety: scope throw still preempts routing", () => {
  it("out-of-scope input throws before any service log", async () => {
    const h = await harness();
    assert.throws(
      () =>
        call(h.tool, {
          path: "/etc/passwd",
          delegationEnvelope: envelope(),
          hostSessionId: "ses-1",
        }),
      /G3-SCOPE-BLOCK/,
    );
    assert.equal(h.data("delegation.registered").length, 0);
    assert.ok(h.kinds().includes("tool.execute.before.deny"));
  });

  it("unbound setup keeps prior hook behavior", async () => {
    const lines: string[] = [];
    const tools: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          tools.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      ROOT,
    );
    const tool = tools[0] as (event: ToolExecuteEvent) => void;
    call(tool, { delegationEnvelope: envelope(), hostSessionId: "ses-1" });
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(!kinds.some((k) => k.startsWith("delegation.")));
    assert.ok(kinds.includes("tool.execute.before.seen"));
  });
});
describe("dispatch-4yr BINDING: Code Mode execute deny + native list-only fetch", () => {
  it("execute denies for a Dispatch seat and identity-less callers; the named primary passes", async () => {
    const h = await harness();
    assert.throws(
      () => h.tool({ tool: "execute", input: {}, sessionID: "ses-1", agent: "writer" }),
      /EXECUTE-DENIED/,
    );
    assert.throws(() => h.tool({ tool: "execute", input: {}, sessionID: "ses-1" }), /EXECUTE-DENIED/);
    assert.doesNotThrow(() =>
      h.tool({ tool: "execute", input: {}, sessionID: "ses-1", agent: "user-primary" }),
    );
  });
  it("dispatcher/expert native webfetch is list-only at the hook; native search passes", async () => {
    const h = await harness();
    assert.throws(
      () =>
        h.tool({
          tool: "webfetch",
          input: { url: "https://example.com/native.txt" },
          sessionID: "ses-1",
          agent: "dispatcher",
        }),
      /RETRIEVAL-LIST-ONLY/,
    );
    assert.throws(
      () =>
        h.tool({
          tool: "webfetch",
          input: { url: "https://example.com/native.txt" },
          sessionID: "ses-1",
          agent: "expert",
        }),
      /RETRIEVAL-LIST-ONLY/,
    );
    assert.doesNotThrow(() =>
      h.tool({ tool: "websearch", input: { query: "native search" }, sessionID: "ses-1", agent: "dispatcher" }),
    );
  });
});
