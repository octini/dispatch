// Phase-5 runtime-reachability first evidence: the plugin's actual load +
// the real tool-call path exercised in a fixture.
//
// Authority: PLAN section 8, Phase 5 (isolated supervised pilot) + Phase-4
// stated-open gate (runtime reachability = Phase-5+) + PLAN section 4
// (stable-ID V2 server plugin). The module is dynamically imported (load
// evidence: all 15 layer modules resolve with no cycle), the host entry is
// captured through a structural define, and ONE tool call carries all nine
// service payloads through the production caller (tool.execute.before).
// No production reads, no real-model calls. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import type {
  DispatchHostContext,
  DispatchPluginDefinition,
  HostSessionEvent,
  PermissionEvaluateEvent,
  ShellCreateEvent,
  ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { DelegationRegistry } from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";
import { describeDispatchPackage } from "../v2/server-package.js";
import type { DispatchToolDefinition } from "../v2/tools.js";

const ROOT = "/workspace";

interface Fixture {
  definition: DispatchPluginDefinition;
  lines: string[];
  shell: (event: ShellCreateEvent) => void;
  permission: (event: PermissionEvaluateEvent) => void;
  tool: (event: ToolExecuteEvent) => void;
  host: (event: HostSessionEvent) => void | Promise<void>;
  kinds: () => string[];
}

async function fixture(): Promise<Fixture> {
  const plugin = await import("../v2/plugin.js");
  const lines: string[] = [];
  const shells: Array<(event: ShellCreateEvent) => void> = [];
  const permissions: Array<(event: PermissionEvaluateEvent) => void | Promise<void>> = [];
  const tools: Array<(event: ToolExecuteEvent) => void> = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  let captured: DispatchPluginDefinition | undefined;
  plugin.defineDispatchPlugin(
    (definition: DispatchPluginDefinition) => {
      captured = definition;
      return definition;
    },
    new MemoryGrantRegistry(),
    ROOT,
    {
      delegation: new DelegationRegistry(),
      beads: new BeadOperationLedger(),
      council: new CouncilRegistry(),
    },
  );
  const definition = captured as DispatchPluginDefinition;
  const ctx: DispatchHostContext = {
    appVersion: "fixture-host",
    onShellCreateBefore(listener): void {
      shells.push(listener);
    },
    onPermissionEvaluate(
      listener: (event: PermissionEvaluateEvent) => void | Promise<void>,
    ): void {
      permissions.push(listener);
    },
    onToolExecuteBefore(listener): void {
      tools.push(listener);
    },
    onHostEvent(_types, listener): void {
      hosts.push(listener);
    },
    getSession: async () => ({ sessionID: "ses_test", directory: ROOT, projectDirectory: ROOT }),
    appendDecisionLog(line: string): void {
      lines.push(line);
    },
  };
  await definition.setup(ctx);
  const parsed = (): Array<{ kind: string }> =>
    lines.map((l) => JSON.parse(l) as { kind: string });
  return {
    definition,
    lines,
    shell: shells[0] as (event: ShellCreateEvent) => void,
    permission: permissions[0] as (event: PermissionEvaluateEvent) => void | Promise<void>,
    tool: tools[0] as (event: ToolExecuteEvent) => void,
    host: hosts[0] as (event: HostSessionEvent) => void | Promise<void>,
    kinds: () => parsed().map((p) => p.kind),
  };
}

describe("Phase-5 LOAD: the plugin loads under a host-shaped entry", () => {
  it("stable id matches the package descriptor; setup registers all three hooks", async () => {
    const f = await fixture();
    assert.equal(f.definition.id, "dispatch");
    assert.equal(f.definition.id, describeDispatchPackage().pluginId);
    assert.equal(typeof f.shell, "function");
    assert.equal(typeof f.permission, "function");
    assert.equal(typeof f.tool, "function");
    assert.ok(f.kinds().includes("setup"));
    assert.ok(f.kinds().includes("shell.hook.registered"));
  });

  it("shell hook scrubs credential-class env names without throwing", async () => {
    const f = await fixture();
    const event: ShellCreateEvent = { env: { API_KEY: "dummy", HOME: "/tmp" } };
    f.shell(event);
    assert.equal(event.env?.["API_KEY"], undefined);
    assert.equal(event.env?.["HOME"], "/tmp");
    assert.ok(f.kinds().includes("shell.create.before.scrub"));
  });

  it("permission hook decides and logs instead of throwing", async () => {
    const f = await fixture();
    const event: PermissionEvaluateEvent = {
      sessionID: "s1",
      agent: "writer",
      action: "read",
      resources: [`${ROOT}/file`],
      effect: undefined,
      message: undefined,
    };
    await f.permission(event);
    assert.ok(event.effect === "allow" || event.effect === "deny");
    assert.ok(f.kinds().includes("permission.evaluate"));
  });
});

describe("Phase-5 LOAD: one tool call reaches all nine services", () => {
  it("every service family logs through the production caller", async () => {
    const f = await fixture();
    const at = new Date().toISOString();
    f.tool({
      tool: "dispatch_review",
      agent: "dispatcher",
      input: {
        delegationEnvelope: {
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
          issuedAt: at,
        },
        hostSessionId: "ses-1",
        sessionIdentity: {
          model: "m",
          variant: "v",
          preset: "p",
          seatConfig: "s",
          tools: "t",
          hostVersion: "h",
        },
        resumeContext: { promptFingerprint: "fp", workspace: ROOT, permissionEpoch: "e1" },
        resumeCheck: {
          identity: {
            model: "m",
            variant: "v",
            preset: "p",
            seatConfig: "s",
            tools: "t",
            hostVersion: "h",
          },
          specRevision: "r1",
          promptFingerprint: "fp",
          workspace: ROOT,
          permissionEpoch: "e1",
          authorityValid: true,
          underBudget: true,
        },
        beadMutation: {
          mutation: "create",
          seat: "dispatcher",
          issueKind: "planning",
          tracker: "reachable",
        },
        beadOperationId: "op-1",
        trigger: { designatedClass: true, onDemandRequested: false },
        run: {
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
        },
        vaultStage: { content: "x", sourceLink: "s", scopeStamp: "t", status: "UNVERIFIED" },
        vaultRecall: {
          entries: [{ id: "m1", content: "alpha recall note", sources: ["s1"] }],
          query: "alpha",
        },
        contextPosture: { magicAvailable: false },
        archivePromotion: { path: "f11-admission" },
        headlessSidecars: [],
        retrievalAccess: { seat: "seeker", op: "fetch" },
        evidenceStamp: { url: "https://x.test", retrievedAt: "t", content: "abc" },
        retrievalFailure: { tier: "exa-mcp", status: "429" },
        exhaustion: "critical",
        paidRoute: { explicitAuthorization: false },
        skillRoster: "writer",
        promptBudget: { tokens: 400 },
        styleSandwich: "body",
        styleLint: { spans: [{ text: "Short line.", carvedOut: false }] },
        visionConsult: { images: ["img1"], brief: "observe X", dispatcherMultimodal: false },
        visionStamp: {
          description: "a chart",
          imageRefs: ["img1"],
          provenance: { images: ["img1"], seat: "seeker", when: "t" },
        },
        trackerBoard: {
          issues: [
            { id: "b1", title: "t", status: "ready", assignee: "d", priority: 1, readyRank: 0 },
          ],
          currentId: null,
          progressFile: null,
          lastRefreshed: "t",
        },
      },
    });
    const kinds = f.kinds();
    for (const expected of [
      "delegation.registered",
      "delegation.snapshot",
      "delegation.resume",
      "beads.mutation",
      "beads.operation",
      "beads.snapshot",
      "council.trigger",
      "council.recorded",
      "council.snapshot",
      "memory.admission",
      "memory.recall",
      "context.posture",
      "context.promotion",
      "context.sidecars",
      "retrieval.access",
      "retrieval.stamp",
      "retrieval.fallback",
      "retrieval.exhaustion",
      "retrieval.paid",
      "skills.roster",
      "skills.budget",
      "style.sandwich",
      "style.lint",
      "vision.consult",
      "vision.stamp",
      "tracker.board",
      "tool.execute.before.seen",
    ]) {
      assert.ok(kinds.includes(expected), `missing decision-log kind: ${expected}`);
    }
  });

  it("registers the seventeen dispatch tools when the host supports registration", async () => {
    const plugin = await import("../v2/plugin.js");
    const lines: string[] = [];
    const defs: DispatchToolDefinition[] = [];
    const hostTypes: string[][] = [];
    let captured: DispatchPluginDefinition | undefined;
    plugin.defineDispatchPlugin(
      (definition: DispatchPluginDefinition) => {
        captured = definition;
        return definition;
      },
      new MemoryGrantRegistry(),
      ROOT,
      {
        delegation: new DelegationRegistry(),
        beads: new BeadOperationLedger(),
        council: new CouncilRegistry(),
        grants: new MemoryGrantRegistry(),
      },
    );
    await (captured as DispatchPluginDefinition).setup({
      appVersion: "fixture-host",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(): void {},
      registerTools(register): void {
        register({ add: (def) => void defs.push(def) });
      },
      onToolExecuteAfter(): void {},
      onHostEvent(types, _listener): void {
        hostTypes.push([...types]);
      },
      getSession(): undefined {
        return undefined;
      },
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    });
    assert.equal(defs.length, 17);
    assert.deepEqual(
      defs.map((d) => d.name),
      ["delegate", "status", "complete", "approve", "bead", "beads_show", "beads_list", "beads_ready", "beads_blocked", "beads_search", "beads_memories", "review", "sdd", "memory", "retrieve", "skill", "vision"],
    );
    assert.deepEqual(hostTypes[0], [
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
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(kinds.includes("tools.registered"));
    assert.ok(kinds.includes("host.events.registered"));
  });

  it("out-of-scope input still throws fail-closed through the entry path", async () => {
    const f = await fixture();
    await f.host({ type: "session.created", data: { sessionID: "ses_test" } });
    assert.throws(
      () => f.tool({ tool: "fixture-tool", input: { path: "/etc/passwd" }, sessionID: "ses_test" }),
      /G3-SCOPE-BLOCK/,
    );
  });
});
describe("dispatch-4yr LOAD: Code Mode execute deny (user-approved 2026-12-09)", () => {
  it("execute denies for every Dispatch seat and identity-less callers; a named non-seat caller passes", async () => {
    const f = await fixture();
    for (const agent of ["dispatcher", "writer", "seeker", "expert"]) {
      assert.throws(() => f.tool({ tool: "execute", input: {}, agent }), /EXECUTE-DENIED/);
    }
    assert.throws(() => f.tool({ tool: "execute", input: {} }), /EXECUTE-DENIED/);
    assert.throws(() => f.tool({ tool: "execute", input: {}, agent: "" }), /EXECUTE-DENIED/);
    assert.doesNotThrow(() => f.tool({ tool: "execute", input: {}, agent: "user-primary" }));
  });
});
