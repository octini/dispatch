// dispatch-6si: council log-evidence path — the live reviewTool keys
// ({trigger,run}) must produce council.* decision-log lines (the
// decision-log append happens on the live path), and the dispatch_review
// description must carry the exact run shape (the 6-guesses evidence:
// the run schema was undiscoverable live).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import {
  setupDispatchPlugin,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { CouncilRegistry } from "../v2/review.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
} from "../v2/tools.js";

const ROOT = "/workspace";

function liveRun(): Record<string, unknown> {
  return {
    caseId: "c-live",
    artifactRevision: "r1",
    trigger: "designated",
    packet: {
      caseId: "c-live",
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

describe("dispatch-6si ROUTER: live reviewTool keys produce council.* log lines", () => {
  it("live {trigger} logs council.trigger", async () => {
    const h = await harness(new CouncilRegistry());
    h.before({
      tool: "dispatch_review",
      input: { trigger: { designatedClass: true, onDemandRequested: false } },
      agent: "dispatcher",
    });
    const triggers = h.data("council.trigger");
    assert.equal(triggers.length, 1);
    assert.equal(triggers[0]?.["reason"], "COUNCIL-AUTO-DESIGNATED");
  });

  it("live {run} (no recordedBy) records and logs council.recorded + snapshot", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({ tool: "dispatch_review", input: { run: liveRun() }, agent: "dispatcher" });
    const recorded = h.data("council.recorded");
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0]?.["reason"], "COUNCIL-RECORDED");
    assert.equal(recorded[0]?.["caseId"], "c-live");
    assert.equal(h.data("council.snapshot").length, 1);
    assert.equal(council.authorityFor("c-live", "r1")?.verdict, "pass");
  });

  it("prefixed keys are unread — a forged councilRun records nothing", async () => {
    // dispatch-607 follow-up (option b): the prefixed spellings are no
    // longer production reads, so a specialist smuggling a valid-looking
    // run through any other tool call leaves no record, no snapshot.
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_status",
      input: { councilTrigger: { designatedClass: true, onDemandRequested: false } },
      agent: "writer",
    });
    assert.equal(h.data("council.trigger").length, 0);
    assert.equal(h.data("council.trigger.refused").length, 0);
    h.before({
      tool: "dispatch_status",
      input: { councilRun: { ...liveRun(), recordedBy: "dispatcher" } },
      agent: "writer",
    });
    assert.equal(h.data("council.recorded").length, 0);
    assert.equal(h.data("council.snapshot").length, 0);
    assert.equal(council.authorityFor("c-live", "r1"), undefined);
  });

  it("live-key forge by a non-dispatcher is denied with tool/agent evidence", async () => {
    const council = new CouncilRegistry();
    const h = await harness(council);
    h.before({
      tool: "dispatch_status",
      input: { run: { ...liveRun(), recordedBy: "dispatcher" } },
      agent: "writer",
    });
    const refused = h.data("council.recorded.refused");
    assert.equal(refused.length, 1);
    assert.equal(refused[0]?.["reason"], "COUNCIL-CALLER-DENIED");
    assert.equal(refused[0]?.["tool"], "dispatch_status");
    assert.equal(refused[0]?.["agent"], "writer");
    assert.equal(h.data("council.recorded").length, 0);
    assert.equal(h.data("council.snapshot").length, 0);
    assert.equal(council.authorityFor("c-live", "r1"), undefined);
  });
});

describe("dispatch-6si TOOLS: dispatch_review description documents the run shape", () => {
  function reviewDef(): DispatchToolDefinition {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { council: new CouncilRegistry() });
    const found = defs.find((d) => d.name === "review");
    assert.ok(found !== undefined, "review tool registered");
    return found;
  }

  it("description names the run fields the model must pass", () => {
    const desc = reviewDef().description;
    for (const field of ["caseId", "artifactRevision", "packet", "returns", "verdict"]) {
      assert.match(desc, new RegExp(field), `description mentions ${field}`);
    }
    assert.match(desc, /frozen/, "description mentions the frozen packet flag");
    assert.match(desc, /recordedBy/, "description states the recordedBy identity rule");
  });

  it("input schema requires the run shape (no bare object)", () => {
    const schema = reviewDef().input as {
      properties?: { run?: { required?: unknown; properties?: Record<string, unknown> } };
    };
    const run = schema.properties?.["run"];
    assert.ok(run !== undefined, "run schema present");
    const required = run.required as string[];
    assert.ok(Array.isArray(required), "run schema carries required");
    for (const field of ["caseId", "artifactRevision", "trigger", "packet", "returns", "verdict"]) {
      assert.ok(required.includes(field), `run schema requires ${field}`);
    }
    assert.ok(run.properties?.["packet"] !== undefined, "packet shape present");
    assert.ok(run.properties?.["returns"] !== undefined, "returns shape present");
    assert.ok(run.properties?.["verdict"] !== undefined, "verdict shape present");
  });
});
