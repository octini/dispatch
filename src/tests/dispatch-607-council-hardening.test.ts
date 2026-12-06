// dispatch-607: council hook hardening — identity gate (A), schema pins +
// record-side re-checks (B), recordedBy semantics (C), trigger attempt-wrap
// (D), and the two prescribed hook-path cases (E).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import {
  setupDispatchPlugin,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { CouncilRegistry, type CouncilRunRecord, type LensReturn } from "../v2/review.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
} from "../v2/tools.js";

const ROOT = "/workspace";

function liveRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    caseId: "c-607",
    artifactRevision: "r1",
    trigger: "designated",
    packet: {
      caseId: "c-607",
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
    ...overrides,
  };
}

async function harness(council: CouncilRegistry): Promise<{
  before: (event: ToolExecuteEvent) => void;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
}> {
  const lines: string[] = [];
  const befores: Array<(event: ToolExecuteEvent) => void> = [];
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
    { council },
  );
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    before: befores[0] as (event: ToolExecuteEvent) => void,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
  };
}

function reviewDef(council: CouncilRegistry): DispatchToolDefinition {
  const defs: DispatchToolDefinition[] = [];
  registerDispatchTools({ add: (d) => void defs.push(d) }, { council });
  const found = defs.find((d) => d.name === "review");
  assert.ok(found !== undefined, "review tool registered");
  return found;
}

describe("dispatch-607A HOOK: live council keys are caller-gated", () => {
  it("non-dispatcher live run does not record (CALLER-DENIED)", async () => {
    // NOTE: dispatch_review itself throws DISPATCH-CALLER-DENIED at the
    // outer caller gate for a specialist caller, so the impersonation
    // vector is a specialist smuggling a run-shaped payload through any
    // OTHER tool call (routeServiceToolCall reads every tool input).
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({ tool: "dispatch_status", input: { run: liveRun() }, agent: "writer" });
    assert.equal(h.data("council.recorded").length, 0);
    assert.equal(h.data("council.snapshot").length, 0);
    const refused = h.data("council.recorded.refused");
    assert.equal(refused.length, 1);
    assert.equal(refused[0]?.["reason"], "COUNCIL-CALLER-DENIED");
    assert.equal(refused[0]?.["tool"], "dispatch_status");
    assert.equal(refused[0]?.["agent"], "writer");
    assert.equal(council.authorityFor("c-607", "r1"), undefined);
  });

  it("live run key on a non-review tool does not record", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({ tool: "test-tool", input: { run: liveRun() }, agent: "dispatcher" });
    assert.equal(h.data("council.recorded").length, 0);
    const refused = h.data("council.recorded.refused");
    assert.equal(refused[0]?.["reason"], "COUNCIL-CALLER-DENIED");
    assert.equal(refused[0]?.["tool"], "test-tool");
    assert.equal(refused[0]?.["agent"], "dispatcher");
    assert.equal(council.authorityFor("c-607", "r1"), undefined);
  });

  it("non-dispatcher live trigger is refused, never decided", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_status",
      input: { trigger: { designatedClass: true, onDemandRequested: false } },
      agent: "expert",
    });
    assert.equal(h.data("council.trigger").length, 0);
    const trefused = h.data("council.trigger.refused");
    assert.equal(trefused[0]?.["reason"], "COUNCIL-CALLER-DENIED");
    assert.equal(trefused[0]?.["tool"], "dispatch_status");
    assert.equal(trefused[0]?.["agent"], "expert");
  });
});

describe("dispatch-607B REGISTRY: freeze + count re-checked at record", () => {
  it("valid 3-lens frozen run still records (no over-block)", () => {
    const council = new CouncilRegistry();
    const out = council.recordRun({ ...(liveRun() as unknown as CouncilRunRecord), recordedBy: "dispatcher" });
    assert.equal(out.reason, "COUNCIL-RECORDED");
  });

  it("2-lens run refuses LENS-MISSING", () => {
    const council = new CouncilRegistry();
    const base = liveRun() as unknown as CouncilRunRecord;
    const out = council.recordRun({
      ...base,
      recordedBy: "dispatcher",
      returns: base.returns.slice(0, 2),
    });
    assert.deepEqual(out, { recorded: false, reason: "COUNCIL-LENS-MISSING" });
  });

  it("duplicate lenses refuse LENS-MISSING (distinctness completes the tally)", () => {
    const council = new CouncilRegistry();
    const base = liveRun() as unknown as CouncilRunRecord;
    const three = base.returns as [LensReturn, LensReturn, LensReturn];
    const out = council.recordRun({
      ...base,
      recordedBy: "dispatcher",
      returns: [three[0], three[0], three[2]],
    });
    assert.deepEqual(out, { recorded: false, reason: "COUNCIL-LENS-MISSING" });
  });

  it("unfrozen packet refuses PACKET-REFUSED", () => {
    const council = new CouncilRegistry();
    const base = liveRun() as unknown as CouncilRunRecord;
    const out = council.recordRun({
      ...base,
      recordedBy: "dispatcher",
      packet: { ...base.packet, frozen: false },
    });
    assert.deepEqual(out, { recorded: false, reason: "COUNCIL-PACKET-REFUSED" });
  });

  it("transcript-bearing packet refuses PACKET-REFUSED", () => {
    const council = new CouncilRegistry();
    const base = liveRun() as unknown as CouncilRunRecord;
    const out = council.recordRun({
      ...base,
      recordedBy: "dispatcher",
      packet: { ...base.packet, hasRawTranscript: true },
    });
    assert.deepEqual(out, { recorded: false, reason: "COUNCIL-PACKET-REFUSED" });
  });
});

describe("dispatch-607B TOOL: boundary + schema pins", () => {
  it("2-returns run refuses BAD-REQUEST at the tool boundary", () => {
    const council = new CouncilRegistry();
    const def = reviewDef(council);
    const base = liveRun() as unknown as Record<string, unknown>;
    const out = JSON.parse(
      (
        def.execute(
          { run: { ...base, returns: (base["returns"] as unknown[]).slice(0, 2) } },
          { sessionID: "s", agent: "dispatcher" },
        ) as { content: string }
      ).content,
    ) as Record<string, unknown>;
    assert.equal(out["reason"], "COUNCIL-BAD-REQUEST");
    assert.equal(council.authorityFor("c-607", "r1"), undefined);
  });

  it("schema pins frozen:true / hasRawTranscript:false", () => {
    const schema = reviewDef(new CouncilRegistry()).input as {
      properties?: { run?: { properties?: { packet?: { properties?: Record<string, unknown> } } } };
    };
    const props = schema.properties?.["run"]?.properties?.["packet"]?.properties as
      | Record<string, { enum?: unknown }>
      | undefined;
    assert.deepEqual(props?.["frozen"]?.enum, [true]);
    assert.deepEqual(props?.["hasRawTranscript"]?.enum, [false]);
  });

  it("schema pins LensFinding items on both findings arrays", () => {
    const schema = reviewDef(new CouncilRegistry()).input as {
      properties?: {
        run?: {
          properties?: {
            returns?: { items?: { properties?: Record<string, unknown> } };
            verdict?: { properties?: Record<string, unknown> };
          };
        };
      };
    };
    const runProps = schema.properties?.["run"]?.properties;
    for (const findings of [
      runProps?.["returns"]?.items?.properties?.["findings"],
      runProps?.["verdict"]?.properties?.["findings"],
    ]) {
      const f = findings as { items?: { required?: unknown; properties?: Record<string, unknown> } };
      const items = f?.items;
      assert.ok(items !== undefined, "findings items pinned");
      assert.deepEqual(items.required, ["id", "severity", "text"]);
      assert.deepEqual(
        (items.properties?.["severity"] as { enum?: unknown })?.enum,
        ["info", "concern", "safety"],
      );
    }
  });
});

describe("dispatch-607C/E HOOK: recordedBy semantics on the hook path", () => {
  it("explicit recordedBy:writer denies on the hook path", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_review",
      input: { run: liveRun({ recordedBy: "writer" }) },
      agent: "dispatcher",
    });
    const recorded = h.data("council.recorded");
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0]?.["reason"], "COUNCIL-RECORD-DENIED");
    assert.equal(h.data("council.snapshot").length, 0);
    assert.equal(council.authorityFor("c-607", "r1"), undefined);
  });

  it("single live call carrying trigger + run fires both blocks", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_review",
      input: {
        trigger: { designatedClass: true, onDemandRequested: false },
        run: liveRun(),
      },
      agent: "dispatcher",
    });
    assert.equal(h.data("council.trigger")[0]?.["reason"], "COUNCIL-AUTO-DESIGNATED");
    const recorded = h.data("council.recorded");
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0]?.["reason"], "COUNCIL-RECORDED");
    assert.equal(council.authorityFor("c-607", "r1")?.verdict, "pass");
  });
});

describe("dispatch-607D HOOK: trigger block attempt-wrapped", () => {
  it("trigger:null refuses locally and later blocks still run", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_review",
      input: {
        trigger: null,
        retrievalAccess: { seat: "writer", op: "read" },
      } as unknown as Record<string, unknown>,
      agent: "dispatcher",
    });
    assert.equal(h.data("council.trigger.refused").length, 1);
    assert.equal(h.kinds().includes("route.refused"), false);
    assert.equal(h.data("retrieval.access").length, 1);
  });
});
