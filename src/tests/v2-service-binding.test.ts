// Phase-4 build-binding slice: every bound service has a production caller
// (the plugin's tool.execute.before hook) and durable effects (snapshots
// recorded to the decision log, restorable across restart).
//
// Authority: PLAN section 8, Phase-3 exit clause + dispatch-4mw.19
// build-binding step (delegation + beads + review first slice).
// Pi-era src/ is untouched; the port is additive.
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
  type ResumeCheck,
  type ResumeContext,
  type SessionIdentity,
} from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry, type CouncilRunRecord } from "../v2/review.js";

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
    recordedBy: "dispatcher",
  };
}

interface Harness {
  tool: (event: ToolExecuteEvent) => void;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
}

async function harness(): Promise<Harness> {
  const lines: string[] = [];
  const tools: Array<(event: ToolExecuteEvent) => void> = [];
  const services = {
    delegation: new DelegationRegistry(),
    beads: new BeadOperationLedger(),
    council: new CouncilRegistry(),
  };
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
    services,
  );
  const tool = tools[0] as (event: ToolExecuteEvent) => void;
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    tool,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
  };
}

function call(tool: (e: ToolExecuteEvent) => void, input: Record<string, unknown>): void {
  tool({ tool: "test-tool", input });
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
    call(h.tool, { councilTrigger: { designatedClass: true, onDemandRequested: false } });
    call(h.tool, { councilTrigger: { designatedClass: false, onDemandRequested: false } });
    const triggers = h.data("council.trigger");
    assert.equal(triggers[0]?.["reason"], "COUNCIL-AUTO-DESIGNATED");
    assert.equal(triggers[1]?.["reason"], "COUNCIL-ROUTINE-SKIP");
  });

  it("dispatcher run records with a restorable snapshot; specialist refused", async () => {
    const h = await harness();
    call(h.tool, { councilRun: councilRun() });
    assert.equal(h.data("council.recorded")[0]?.["reason"], "COUNCIL-RECORDED");
    const snaps = h.data("council.snapshot");
    assert.equal(snaps.length, 1);
    const fresh = new CouncilRegistry();
    fresh.restore(snaps[0]?.["snapshot"] as never);
    assert.equal(fresh.authorityFor("c1", "r1")?.verdict, "pass");
    call(h.tool, { councilRun: { ...councilRun(), recordedBy: "writer" } });
    const recorded = h.data("council.recorded");
    assert.equal(recorded[recorded.length - 1]?.["reason"], "COUNCIL-RECORD-DENIED");
  });
});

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
