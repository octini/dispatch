// dispatch-xym: the seventeen callable Dispatch tools under the `dispatch`
// namespace, backed by the existing kernels. Handlers return content;
// domain refusals never throw. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_DETECTOR_VERSION } from "../v2/claims-detector.js";
import {
  DISPATCH_TOOL_NAMES,
  delegationPromptPrefix,
  dispatchToolId,
  parseDelegationToken,
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolEditor,
  type DispatchToolExecuteContext,
} from "../v2/tools.js";
import { DelegationRegistry, type DelegationEnvelope } from "../v2/delegation.js";
import { SddRegistry } from "../v2/sdd.js";
import {
  completeVisionConsult,
  extractVisionImagePaths,
  isVisionConsultBrief,
  isVisionConsultIntent,
  isVisionMimicEnvelope,
  VISION_CONSULT_MARKER,
  VISION_CONSULT_RETURN_CONTRACT,
  type VisionConsultGate,
} from "../v2/vision-flow.js";
import { resolveVisionModelFlags } from "../v2/vision-flags.js";
import { DISPATCH_SEATS } from "../v2/seats.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry, type CouncilRunRecord } from "../v2/review.js";

const CTX: DispatchToolExecuteContext = { sessionID: "parent-1", agent: "dispatcher" };

function ctxFor(agent: string): DispatchToolExecuteContext {
  return { sessionID: "parent-1", agent };
}

function envelope(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    delegationId: "del-1",
    lineageId: "lin-1",
    taskId: "task-1",
    seat: "writer",
    issuedBy: "dispatcher",
    taskContent: "do the thing",
    requirements: ["r1"],
    prohibitions: [],
    artifacts: [],
    omissions: [],
    specRevision: "rev-1",
    returnContract: "report back",
    issuedAt: new Date().toISOString(),
    ...overrides,
  };
}

function councilRun(recordedBy: "dispatcher" | "writer" = "dispatcher"): CouncilRunRecord {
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
    recordedBy,
  };
}

function registered(): { defs: DispatchToolDefinition[]; ids: string[] } {
  const defs: DispatchToolDefinition[] = [];
  const editor: DispatchToolEditor = {
    add(def: DispatchToolDefinition): void {
      defs.push(def);
    },
  };
  const ids = registerDispatchTools(editor, {
    delegation: new DelegationRegistry(),
    grants: new MemoryGrantRegistry(),
    beads: new BeadOperationLedger(),
    council: new CouncilRegistry(),
  });
  return { defs, ids };
}

function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
  const found = defs.find((d) => d.name === name);
  assert.ok(found !== undefined, `tool ${name} registered`);
  return found;
}

describe("dispatch-xym TOOLS: registration surface", () => {
  it("registers exactly seventeen tools under the dispatch namespace", () => {
    const { defs, ids } = registered();
    assert.deepEqual([...DISPATCH_TOOL_NAMES], [
      "delegate",
      "status",
      "complete",
      "approve",
      "bead",
      "beads_show",
      "beads_list",
      "beads_ready",
      "beads_blocked",
      "beads_search",
      "beads_memories",
      "review",
      "sdd",
      "memory",
      "retrieve",
      "skill",
      "vision",
    ]);
    assert.equal(defs.length, 17);
    for (const def of defs) {
      assert.deepEqual(def.options, { namespace: "dispatch", codemode: false });
    }
    assert.deepEqual(ids, [
      "dispatch_delegate",
      "dispatch_status",
      "dispatch_complete",
      "dispatch_approve",
      "dispatch_bead",
      "dispatch_beads_show",
      "dispatch_beads_list",
      "dispatch_beads_ready",
      "dispatch_beads_blocked",
      "dispatch_beads_search",
      "dispatch_beads_memories",
      "dispatch_review",
      "dispatch_sdd",
      "dispatch_memory",
      "dispatch_retrieve",
      "dispatch_skill",
      "dispatch_vision",
    ]);
    assert.equal(dispatchToolId("delegate"), "dispatch_delegate");
    assert.equal(dispatchToolId("complete"), "dispatch_complete");
  });
});

describe("dispatch-xym TOOLS: caller authority", () => {
  it("each mutating tool refuses writer/seeker/expert/undefined callers without throwing", async () => {
    const { defs } = registered();
    const mutating = ["delegate", "complete", "approve", "bead", "review"];
    const payloads: Record<string, Record<string, unknown>> = {
      delegate: envelope(),
      complete: { delegationId: "del-1" },
      approve: { action: "edit", resources: ["hello.txt"] },
      bead: { mutation: "create", tracker: "reachable", operationId: "op-1" },
      review: { trigger: { designatedClass: true, onDemandRequested: false } },
    };
    for (const name of mutating) {
      for (const agent of ["writer", "seeker", "expert", undefined]) {
        const out = await byName(defs, name).execute(
          payloads[name] as Record<string, unknown>,
          { sessionID: "parent-1", agent: agent as string },
        );
        const refused = JSON.parse(out.content) as Record<string, unknown>;
        assert.equal(refused["reason"], `DISPATCH-CALLER-DENIED`, `${name} refuses ${String(agent)}`);
      }
    }
  });

  it("dispatcher callers pass the authority gate on every mutating tool", async () => {
    const delegation = new DelegationRegistry();
    const grants = new MemoryGrantRegistry();
    const beads = new BeadOperationLedger();
    const council = new CouncilRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation, grants, beads, council });
    const delegateOut = JSON.parse(
      (await byName(defs, "delegate").execute(envelope(), CTX)).content,
    ) as Record<string, unknown>;
    assert.equal(delegateOut["registered"], true);
    const completeOut = JSON.parse(
      (await byName(defs, "complete").execute({ delegationId: "del-1" }, CTX)).content,
    ) as Record<string, unknown>;
    assert.equal(completeOut["completed"], true);
    const approveOut = JSON.parse(
      (await byName(defs, "approve").execute(
        { action: "edit", resources: ["/workspace/hello.txt"] },
        CTX,
      )).content,
    ) as Record<string, unknown>;
    assert.equal(approveOut["approved"], true);
    const beadOut = JSON.parse(
      (await byName(defs, "bead").execute(
        { mutation: "create", tracker: "reachable", operationId: "op-1", title: "test-title" },
        CTX,
      )).content,
    ) as Record<string, unknown>;
    assert.equal(beadOut["allowed"], true);
    const reviewOut = JSON.parse(
      (await byName(defs, "review").execute(
        { trigger: { designatedClass: true, onDemandRequested: false } },
        CTX,
      )).content,
    ) as Record<string, unknown>;
    assert.equal(
      (reviewOut["trigger"] as Record<string, unknown>)["reason"],
      "COUNCIL-AUTO-DESIGNATED",
    );
  });

  it("status stays read-only for specialist callers", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    const out = await byName(defs, "status").execute({ delegationId: "del-1" }, ctxFor("writer"));
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["found"], true);
  });
});

describe("dispatch-xym TOOLS: delegate", () => {
  it("valid envelope stores a pending intent and returns the prompt prefix", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(envelope(), CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    assert.equal(payload["delegationId"], "del-1");
    assert.equal(payload["promptPrefix"], delegationPromptPrefix("del-1", "writer"));
    const prefix = payload["promptPrefix"] as string;
    assert.ok(prefix.startsWith("DISPATCH-DELEGATION del-1\n"), "token stays first");
    assert.ok(prefix.includes("Seat: writer"), "seat identity line");
    assert.ok(
      prefix.includes("Sole agent editing project artifacts"),
      "writer role text from seats.ts",
    );
    assert.equal(payload["seat"], "writer");
    const intent = delegation.getIntent("del-1");
    assert.equal(intent?.state, "pending");
    assert.equal(intent?.parentSessionID, "parent-1");
    assert.equal(intent?.seat, "writer");
  });

  it("invalid envelope refuses without throwing and stores nothing", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(envelope({ taskContent: "" }), CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-BAD-ENVELOPE");
    assert.equal(delegation.getIntent("del-1"), undefined);
  });

  it("unknown seat refuses without throwing", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(envelope({ seat: "historian" }), CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "DELEG-BAD-SEAT");
    assert.equal(delegation.getIntent("del-1"), undefined);
  });

  it("duplicate delegation id refuses without throwing", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    const out = await byName(defs, "delegate").execute(envelope(), CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-DUPLICATE");
  });

  it("unbound registry refuses without throwing", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {});
    const out = await byName(defs, "delegate").execute(envelope(), CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "DELEG-UNBOUND");
  });
});

describe("dispatch-9hw TOOLS: delegate consult block (the live vision leg)", () => {
  // VL-10 gate fixtures: the real flags table + real assignment strings
  // (the personal preset's seeker is vision-capable; the expert's
  // deepseek model is unlisted → fail-closed incapable).
  function capableGate(): VisionConsultGate {
    return {
      flags: resolveVisionModelFlags(),
      dispatcherCapable: true,
      seekerModel: "opencode-go/muse-spark-1.3-contributor#xhigh",
    };
  }
  function blindGate(): VisionConsultGate {
    return {
      flags: resolveVisionModelFlags(),
      dispatcherCapable: false,
      seekerModel: "opencode-go/deepseek-v4.1-flash#max",
    };
  }
  function defsWith(
    delegation: DelegationRegistry,
    sdd?: SddRegistry,
    gate: VisionConsultGate | undefined = capableGate(),
  ): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation, sdd, visionConsultGate: gate });
    return defs;
  }
  async function consult(
    overrides: Record<string, unknown> = {},
    gate: VisionConsultGate | undefined = capableGate(),
  ): Promise<{ payload: Record<string, unknown>; delegation: DelegationRegistry }> {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation, undefined, gate);
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", consult: { imagePaths: ["shot.png"], ask: "the color" }, ...overrides }),
      CTX,
    );
    return { payload: JSON.parse(out.content) as Record<string, unknown>, delegation };
  }

  it("the consult block builds the marked delegation (brief, contract, artifacts, seeker seat)", async () => {
    const { payload, delegation } = await consult();
    assert.equal(payload["registered"], true);
    assert.equal(payload["seat"], "seeker");
    const intent = delegation.getIntent("del-1");
    assert.ok(intent !== undefined);
    assert.ok(isVisionConsultBrief(intent.envelope.taskContent), "the brief carries the marker");
    assert.ok(intent.envelope.taskContent.includes(VISION_CONSULT_MARKER));
    assert.equal(intent.envelope.returnContract, VISION_CONSULT_RETURN_CONTRACT);
    assert.deepEqual([...intent.envelope.artifacts], ["shot.png"]);
    assert.match(intent.envelope.taskContent, /structured block as JSON/);
  });

  it("the consult block with a non-seeker seat refuses (the consult routes to the seeker only)", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "writer", consult: { imagePaths: ["shot.png"], ask: "the color" } }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-CONSULT-SEAT-MISMATCH");
    assert.equal(delegation.getIntent("del-1"), undefined);
  });

  it("an empty imagePaths or ask refuses; a malformed block refuses", async () => {
    const { payload: emptyPaths } = await consult({ consult: { imagePaths: [], ask: "the color" } });
    assert.equal(emptyPaths["registered"], false);
    assert.equal(emptyPaths["reason"], "DELEG-CONSULT-NO-IMAGES");
    const { payload: blankPaths } = await consult({ consult: { imagePaths: ["", " "] } });
    assert.equal(blankPaths["reason"], "DELEG-CONSULT-NO-IMAGES");
    const { payload: emptyAsk } = await consult({ consult: { imagePaths: ["shot.png"], ask: "  " } });
    assert.equal(emptyAsk["registered"], false);
    assert.equal(emptyAsk["reason"], "DELEG-CONSULT-NO-ASK");
    const { payload: malformed } = await consult({ consult: "yes" });
    assert.equal(malformed["registered"], false);
    assert.equal(malformed["reason"], "DELEG-BAD-REQUEST");
  });

  it("the consult block never composes with backup/repair carriers", async () => {
    const { payload: withBackup } = await consult({
      consult: { imagePaths: ["shot.png"], ask: "the color" },
      backup: { forSeat: "seeker", trigger: "unavailability" },
    });
    assert.equal(withBackup["reason"], "DELEG-CONSULT-BAD-REQUEST");
    const { payload: withRepair } = await consult({
      consult: { imagePaths: ["shot.png"], ask: "the color" },
      repair: { taskId: "task-1", kind: "task" },
    });
    assert.equal(withRepair["reason"], "DELEG-CONSULT-BAD-REQUEST");
  });

  it("the mimic upgrade: a marker hand-roll with image paths upgrades to a proper consult", async () => {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation);
    const brief =
      "Vision consult: what color is /tmp/red-16x16.png? " + VISION_CONSULT_MARKER;
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", taskContent: brief, returnContract: "report back", artifacts: [] }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    const intent = delegation.getIntent("del-1");
    assert.ok(intent !== undefined);
    // The envelope is a proper consult now: the marked brief
    // regenerated, the contract set, the artifacts = detected paths.
    assert.ok(isVisionConsultBrief(intent.envelope.taskContent));
    assert.equal(intent.envelope.returnContract, VISION_CONSULT_RETURN_CONTRACT);
    assert.deepEqual([...intent.envelope.artifacts], ["/tmp/red-16x16.png"]);
    assert.ok(intent.envelope.taskContent.includes(brief), "the ask preserved verbatim");
    assert.match(intent.envelope.taskContent, /structured block as JSON/);
    const consult = payload["consult"] as Record<string, unknown>;
    assert.equal(consult["upgraded"], true);
    assert.deepEqual(consult["detectedPaths"], ["/tmp/red-16x16.png"]);
    assert.equal(consult["askLength"], brief.length);
  });

  it("the marker without detectable paths proceeds plain with the incomplete disclosure", async () => {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation);
    const brief = "Vision consult: what color is it? " + VISION_CONSULT_MARKER;
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", taskContent: brief, returnContract: "report back" }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true, "the delegation proceeds as plain");
    const intent = delegation.getIntent("del-1");
    assert.equal(intent?.envelope.taskContent, brief, "the brief untouched — never fabricated");
    assert.equal(intent?.envelope.returnContract, "report back");
    const consult = payload["consult"] as Record<string, unknown>;
    assert.equal(consult["upgraded"], false);
    assert.equal(consult["reason"], "VISION-CONSULT-NO-PATHS");
  });

  it("no double upgrade: the consult-block delegation is already proper", async () => {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation);
    const out = await byName(defs, "delegate").execute(
      envelope({
        seat: "seeker",
        consult: { imagePaths: ["shot.png"], ask: "the color " + VISION_CONSULT_MARKER },
      }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    const intent = delegation.getIntent("del-1");
    // The block-built brief stands as built (the ask verbatim, exactly
    // one appended marker) — the upgrade never re-fires on the contract.
    assert.equal(intent?.envelope.returnContract, VISION_CONSULT_RETURN_CONTRACT);
    assert.equal(payload["consult"], undefined, "no upgrade disclosure on a block-built consult");
  });

  it("the R1a interaction: the upgraded delegation's return passes the gate and validates", async () => {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation);
    const brief = "Vision consult: describe /tmp/shot.png " + VISION_CONSULT_MARKER;
    await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", taskContent: brief, returnContract: "report back" }),
      CTX,
    );
    const intent = delegation.getIntent("del-1");
    assert.ok(intent !== undefined);
    // The upgrade put the contract on the envelope, so the return-path
    // gate (marker AND contract) passes — the return is NOT ignored.
    assert.equal(isVisionConsultIntent(intent.envelope), true);
    const stamped = completeVisionConsult(
      JSON.stringify({
        description: "a red square",
        imageRefs: ["/tmp/shot.png"],
        provenance: { images: ["/tmp/shot.png"], seat: "seeker", when: "t" },
      }),
      { consultId: "del-1", when: "2026-10-14T00:00:00Z", model: "m" },
    );
    assert.equal(stamped.description, "a red square");
    assert.equal(stamped.provenance.seat, "seeker");
  });

  it("the mimic predicate scopes to seeker envelopes with the marker and a foreign contract", () => {
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "see a.png " + VISION_CONSULT_MARKER, returnContract: "x" }),
      true,
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "writer", taskContent: "see a.png " + VISION_CONSULT_MARKER, returnContract: "x" }),
      false,
      "a non-seeker seat is never upgraded",
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "do research", returnContract: "x" }),
      false,
      "no marker and no image path, no mimic",
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "see a.png " + VISION_CONSULT_MARKER, returnContract: VISION_CONSULT_RETURN_CONTRACT }),
      false,
      "the contract means block-built (no double upgrade)",
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "what color is /tmp/red.png?", returnContract: "report back" }),
      true,
      "the content arm: image path + visual verb, no marker needed",
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "verify /tmp/x.png exists and is readable", returnContract: "report back" }),
      false,
      "the residual file-property class stays plain (no visual verb)",
    );
    assert.equal(
      isVisionMimicEnvelope({ seat: "seeker", taskContent: "ask the seeker to check red.png", returnContract: "report back" }),
      false,
      "a bare seeker mention is not a visual verb",
    );
  });

  it("the hybrid upgrade fires on the content arm (no marker in the brief)", async () => {
    const delegation = new DelegationRegistry();
    const defs = defsWith(delegation);
    const out = await byName(defs, "delegate").execute(
      envelope({
        seat: "seeker",
        taskContent: "what color is /tmp/red.png?",
        returnContract: "report back",
      }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    const intent = delegation.getIntent("del-1");
    assert.ok(intent !== undefined);
    assert.equal(intent.envelope.returnContract, VISION_CONSULT_RETURN_CONTRACT);
    assert.deepEqual([...intent.envelope.artifacts], ["/tmp/red.png"]);
    assert.ok(isVisionConsultBrief(intent.envelope.taskContent), "the proper marked brief");
    const consult = payload["consult"] as Record<string, unknown>;
    assert.equal(consult["upgraded"], true);
  });

  it("extractVisionImagePaths finds vision paths and ignores the rest", () => {
    assert.deepEqual(extractVisionImagePaths("see /tmp/red-16x16.png please"), ["/tmp/red-16x16.png"]);
    assert.deepEqual(extractVisionImagePaths('the ("shot.JPG") and img/photo.jpeg!'), ["shot.JPG", "img/photo.jpeg"]);
    assert.deepEqual(extractVisionImagePaths("a.png and a.png again"), ["a.png"]);
    assert.deepEqual(extractVisionImagePaths("no images here [VISION-CONSULT F17-VL-04]"), []);
    assert.deepEqual(extractVisionImagePaths("notes.txt and data.csv"), []);
    assert.deepEqual(extractVisionImagePaths(""), []);
  });

  it("VL-10: the no-eyes consult block refuses with the disclosure and parks the branch", async () => {
    const delegation = new DelegationRegistry();
    const sdd = new SddRegistry();
    const defs = defsWith(delegation, sdd, blindGate());
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", consult: { imagePaths: ["shot.png"], ask: "the color" } }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-NO-EYES");
    assert.equal(payload["disclosure"], "no vision-capable seat available");
    assert.equal(delegation.getIntent("del-1"), undefined, "nothing registers");
    assert.equal(sdd.isBranchParked("seeker/task-1"), true, "the vision branch parks; text-only work continues");
  });

  it("VL-10: the no-eyes mimic upgrade refuses with the disclosure and parks the branch", async () => {
    const delegation = new DelegationRegistry();
    const sdd = new SddRegistry();
    const defs = defsWith(delegation, sdd, blindGate());
    const out = await byName(defs, "delegate").execute(
      envelope({
        seat: "seeker",
        taskContent: "Vision consult: what color is /tmp/red.png? [VISION-CONSULT F17-VL-04]",
        returnContract: "report back",
      }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-NO-EYES");
    assert.equal(sdd.isBranchParked("seeker/task-1"), true);
    assert.equal(delegation.getIntent("del-1"), undefined);
  });

  it("VL-10: an unconfigured gate fails closed (refuse + park, never a blind consult)", async () => {
    const delegation = new DelegationRegistry();
    const sdd = new SddRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation, sdd });
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", consult: { imagePaths: ["shot.png"], ask: "the color" } }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], false);
    assert.equal(payload["reason"], "DELEG-NO-EYES");
  });

  it("a plain delegation without the consult block is unchanged", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(
      envelope({ seat: "seeker", taskContent: "do research", returnContract: "report back" }),
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    const intent = delegation.getIntent("del-1");
    assert.equal(intent?.envelope.taskContent, "do research");
    assert.equal(isVisionConsultBrief(intent?.envelope.taskContent ?? ""), false);
  });
});

describe("dispatch-igj TOOLS: delegation prefix carries seat identity", () => {
  it("prefix carries the seat name and role text for all four seats", () => {
    for (const seat of DISPATCH_SEATS) {
      const prefix = delegationPromptPrefix("del-x", seat.id);
      assert.ok(prefix.startsWith("DISPATCH-DELEGATION del-x\n"), `${seat.id} token first`);
      assert.ok(prefix.includes(`Seat: ${seat.id}`), `${seat.id} seat line`);
      assert.ok(prefix.includes(seat.role), `${seat.id} role text`);
      assert.equal(parseDelegationToken(prefix), "del-x", `${seat.id} token still parses`);
    }
  });

  it("delegate result carries the seat prefix per envelope seat", async () => {
    for (const seat of DISPATCH_SEATS) {
      const delegation = new DelegationRegistry();
      const defs: DispatchToolDefinition[] = [];
      registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
      const out = await byName(defs, "delegate").execute(
        envelope({ delegationId: `del-${seat.id}`, seat: seat.id }),
        CTX,
      );
      const payload = JSON.parse(out.content) as Record<string, unknown>;
      assert.equal(payload["registered"], true);
      const prefix = payload["promptPrefix"] as string;
      assert.ok(prefix.includes(`Seat: ${seat.id}`), `${seat.id} result seat line`);
      assert.ok(prefix.includes(seat.role), `${seat.id} result role text`);
    }
  });
});

describe("dispatch-xym TOOLS: status", () => {
  it("reports state, child, and rounds for a stored intent", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    delegation.linkChild("del-1", "child-1");
    delegation.recordRound("del-1");
    const out = await byName(defs, "status").execute({ delegationId: "del-1" }, CTX);
    assert.deepEqual(JSON.parse(out.content), {
      found: true,
      delegationId: "del-1",
      state: "active",
      seat: "writer",
      parentSessionID: "parent-1",
      childSessionID: "child-1",
      rounds: 1,
      outcome: null,
    });
  });

  it("reports the advisory host outcome without completing on a stale succeeded", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    delegation.linkChild("del-1", "child-1");
    delegation.noteOutcomeByChild("child-1", "succeeded");
    const out = await byName(defs, "status").execute({ delegationId: "del-1" }, CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["outcome"], "succeeded");
    assert.equal(payload["state"], "active");
  });

  it("unknown delegation reports DELEG-NO-RECORD without throwing", async () => {
    const { defs } = registered();
    const out = await byName(defs, "status").execute({ delegationId: "missing" }, CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["found"], false);
    assert.equal(payload["reason"], "DELEG-NO-RECORD");
  });
});

describe("dispatch-xym TOOLS: complete", () => {
  it("dispatcher completes a pending intent explicitly", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    const out = await byName(defs, "complete").execute({ delegationId: "del-1" }, CTX);
    assert.deepEqual(JSON.parse(out.content), {
      completed: true,
      reason: "DELEG-COMPLETED",
      delegationId: "del-1",
    });
    assert.equal(delegation.getIntent("del-1")?.state, "completed");
  });

  it("complete carries an optional report (the vision consult return carriage)", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    const out = await byName(defs, "complete").execute(
      { delegationId: "del-1", report: "the seeker saw red" },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["completed"], true);
    assert.equal(payload["reason"], "DELEG-COMPLETED");
    assert.equal(delegation.getIntent("del-1")?.state, "completed");
  });

  it("dispatcher completes an active intent after repeated idle rounds", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    delegation.linkChild("del-1", "child-1");
    delegation.recordRound("del-1");
    delegation.recordRound("del-1");
    assert.equal(delegation.getIntent("del-1")?.state, "active");
    const out = await byName(defs, "complete").execute({ delegationId: "del-1" }, CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["completed"], true);
    assert.equal(delegation.getIntent("del-1")?.state, "completed");
  });

  it("unknown, terminal, and bad ids refuse without throwing", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope(), CTX);
    await byName(defs, "complete").execute({ delegationId: "del-1" }, CTX);
    const terminal = await byName(defs, "complete").execute({ delegationId: "del-1" }, CTX);
    assert.equal((JSON.parse(terminal.content) as Record<string, unknown>)["reason"], "DELEG-TERMINAL");
    const missing = await byName(defs, "complete").execute({ delegationId: "nope" }, CTX);
    assert.equal((JSON.parse(missing.content) as Record<string, unknown>)["reason"], "DELEG-NO-RECORD");
    const bad = await byName(defs, "complete").execute({}, CTX);
    assert.equal((JSON.parse(bad.content) as Record<string, unknown>)["reason"], "DELEG-BAD-REQUEST");
    const unbound: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void unbound.push(d) }, {});
    const denied = await byName(unbound, "complete").execute({ delegationId: "del-1" }, CTX);
    assert.equal((JSON.parse(denied.content) as Record<string, unknown>)["reason"], "DELEG-UNBOUND");
  });
});

describe("dispatch-xym TOOLS: approve", () => {
  it("issues an approval as dispatcher, ignoring input issuedBy", async () => {
    const grants = new MemoryGrantRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { grants });
    const out = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/hello.txt"], issuedBy: "user" },
      CTX,
    );
    const payload = JSON.parse(out.content) as {
      approved: boolean;
      record: { approvalId: string; issuedBy: string; issuedSessionID?: string };
    };
    assert.equal(payload.approved, true);
    assert.ok(payload.record.approvalId.length > 0);
    assert.equal(payload.record.issuedBy, "dispatcher");
    assert.notEqual(grants.findLiveApproval("edit", ["/workspace/hello.txt"]), undefined);
  });

  it("approve refuses relative resources with instruction (revision round 3)", async () => {
    const grants = new MemoryGrantRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { grants });
    const refused = JSON.parse(
      (
        await byName(defs, "approve").execute(
          { action: "edit", resources: ["hello.txt"] },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(refused["approved"], false);
    assert.equal(refused["reason"], "APPROVAL-RELATIVE-RESOURCE");
    assert.equal(typeof refused["hint"], "string");
    // Nothing stored: no phantom approval left behind.
    assert.equal(grants.findLiveApproval("edit", ["hello.txt"]), undefined);
    // Mixed absolute+relative refuses as well.
    const mixed = JSON.parse(
      (
        await byName(defs, "approve").execute(
          { action: "edit", resources: ["/workspace/ok.txt", "rel.txt"] },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(mixed["approved"], false);
    assert.equal(mixed["reason"], "APPROVAL-RELATIVE-RESOURCE");
    // file://-prefixed absolute input normalizes and stores absolute.
    const fileUri = JSON.parse(
      (
        await byName(defs, "approve").execute(
          { action: "edit", resources: ["file:///workspace/ok.txt"] },
          CTX,
        )
      ).content,
    ) as { approved: boolean; record: { resources: string[] } };
    assert.equal(fileUri.approved, true);
    assert.deepEqual(fileUri.record.resources, ["/workspace/ok.txt"]);
  });

  it("approve binds the issuing session (dispatch-90x revision hygiene)", async () => {
    const grants = new MemoryGrantRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { grants });
    const out = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/work/projA/src/file.ts"] },
      CTX,
    );
    const payload = JSON.parse(out.content) as {
      approved: boolean;
      record: { approvalId: string; issuedSessionID?: string; resources: string[] };
    };
    assert.equal(payload.approved, true);
    assert.equal(payload.record.issuedSessionID, "parent-1");
    assert.deepEqual(payload.record.resources, ["/work/projA/src/file.ts"]);
  });

  it("bad requests and unbound kernels refuse without throwing", async () => {
    const { defs } = registered();
    const bad = await byName(defs, "approve").execute({ resources: ["hello.txt"] }, CTX);
    assert.equal((JSON.parse(bad.content) as Record<string, unknown>)["reason"], "APPROVAL-BAD-REQUEST");
    const unbound: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void unbound.push(d) }, {});
    const out = await byName(unbound, "approve").execute(
      { action: "edit", resources: ["hello.txt"] },
      CTX,
    );
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "APPROVAL-UNBOUND");
  });
});

describe("dispatch-4yr TOOLS: approve revoke mode", () => {
  function approveDefs(grants: MemoryGrantRegistry): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { grants });
    return defs;
  }
  async function issueId(defs: DispatchToolDefinition[], resources: string[]): Promise<string> {
    const out = await byName(defs, "approve").execute({ action: "edit", resources }, CTX);
    const payload = JSON.parse(out.content) as {
      approved: boolean;
      record: { approvalId: string };
    };
    assert.equal(payload.approved, true);
    return payload.record.approvalId;
  }
  type RevokePayload = {
    mode: string;
    revoked: string[];
    alreadyConsumed: string[];
    alreadyRevoked: string[];
    expired: string[];
    unknown: string[];
  };
  async function revokeViaTool(
    defs: DispatchToolDefinition[],
    ids: unknown,
    ctx: DispatchToolExecuteContext = CTX,
  ): Promise<RevokePayload> {
    const out = await byName(defs, "approve").execute({ revokeIds: ids }, ctx);
    return JSON.parse(out.content) as RevokePayload;
  }
  it("(a) revoking a live unconsumed id revokes it and hides it from findLiveApproval", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const id = await issueId(defs, ["/workspace/revoke-live.txt"]);
    assert.notEqual(grants.findLiveApproval("edit", ["/workspace/revoke-live.txt"]), undefined);
    const payload = await revokeViaTool(defs, [id]);
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, [id]);
    assert.deepEqual(payload.alreadyConsumed, []);
    assert.deepEqual(payload.alreadyRevoked, []);
    assert.deepEqual(payload.expired, []);
    assert.deepEqual(payload.unknown, []);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/revoke-live.txt"]), undefined);
  });
  it("(b) revoking an already-consumed id reports already-consumed with no state change", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const id = await issueId(defs, ["/workspace/revoke-spent.txt"]);
    grants.consumeApproval(id);
    const before = grants.snapshot().records.find((r) => r.approvalId === id);
    assert.notEqual(before?.consumedAt, undefined);
    assert.equal(before?.revokedAt, undefined);
    const payload = await revokeViaTool(defs, [id]);
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, []);
    assert.deepEqual(payload.alreadyConsumed, [id]);
    assert.deepEqual(payload.alreadyRevoked, []);
    assert.deepEqual(payload.expired, []);
    assert.deepEqual(payload.unknown, []);
    const after = grants.snapshot().records.find((r) => r.approvalId === id);
    assert.notEqual(after?.consumedAt, undefined);
    assert.equal(after?.revokedAt, undefined, "a consumed record is never marked revoked");
  });
  it("(c) revoking an unknown id reports unknown", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const payload = await revokeViaTool(defs, ["A999999"]);
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, []);
    assert.deepEqual(payload.alreadyConsumed, []);
    assert.deepEqual(payload.alreadyRevoked, []);
    assert.deepEqual(payload.expired, []);
    assert.deepEqual(payload.unknown, ["A999999"]);
  });
  it("(d) a mixed batch partitions every outcome", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const live = await issueId(defs, ["/workspace/revoke-mix-live.txt"]);
    const spent = await issueId(defs, ["/workspace/revoke-mix-spent.txt"]);
    grants.consumeApproval(spent);
    const torn = await issueId(defs, ["/workspace/revoke-mix-torn.txt"]);
    grants.revoke(torn);
    const payload = await revokeViaTool(defs, [live, spent, torn, "A999999"]);
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, [live]);
    assert.deepEqual(payload.alreadyConsumed, [spent]);
    assert.deepEqual(payload.alreadyRevoked, [torn]);
    assert.deepEqual(payload.expired, []);
    assert.deepEqual(payload.unknown, ["A999999"]);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/revoke-mix-live.txt"]), undefined);
  });
  it("(e) the revoke path refuses for a non-dispatcher caller", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const id = await issueId(defs, ["/workspace/revoke-denied.txt"]);
    const out = await byName(defs, "approve").execute({ revokeIds: [id] }, ctxFor("writer"));
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "DISPATCH-CALLER-DENIED");
    assert.notEqual(
      grants.findLiveApproval("edit", ["/workspace/revoke-denied.txt"]),
      undefined,
      "a denied revoke changes nothing",
    );
  });
  it("(f) an empty revokeIds array runs the issue path unchanged", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const out = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/revoke-empty.txt"], revokeIds: [] },
      CTX,
    );
    const payload = JSON.parse(out.content) as { approved: boolean; record: { approvalId: string } };
    assert.equal(payload.approved, true);
    assert.ok(payload.record.approvalId.length > 0);
    assert.notEqual(grants.findLiveApproval("edit", ["/workspace/revoke-empty.txt"]), undefined);
  });
  it("(g) revokes leave the approval-counter sequence untouched", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const first = await issueId(defs, ["/workspace/revoke-seq-1.txt"]);
    const second = await issueId(defs, ["/workspace/revoke-seq-2.txt"]);
    assert.equal(first, "A1");
    assert.equal(second, "A2");
    const revoked = await revokeViaTool(defs, [first]);
    assert.equal(revoked.mode, "revoke");
    assert.deepEqual(revoked.revoked, [first]);
    assert.deepEqual(revoked.expired, []);
    const third = await issueId(defs, ["/workspace/revoke-seq-3.txt"]);
    assert.equal(third, "A3", "the counter keeps incrementing across revokes");
  });
  it("(h) non-array revokeIds refuses APPROVAL-BAD-REQUEST", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    for (const bad of ["A1", 42, { ids: ["A1"] }]) {
      const out = await byName(defs, "approve").execute({ revokeIds: bad }, CTX);
      assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "APPROVAL-BAD-REQUEST");
    }
  });
  it("(i) non-string/empty entries refuse APPROVAL-BAD-REQUEST", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    for (const bad of [[123], [""], ["A1", 123], [["A1"]]]) {
      const out = await byName(defs, "approve").execute({ revokeIds: bad }, CTX);
      assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "APPROVAL-BAD-REQUEST");
    }
  });
  it("(j) unbound grants + revokeIds refuses APPROVAL-UNBOUND", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {});
    const out = await byName(defs, "approve").execute({ revokeIds: ["A1"] }, CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "APPROVAL-UNBOUND");
  });
  it("(k) duplicate ids collapse to one bucket per id", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const live = await issueId(defs, ["/workspace/revoke-dup-live.txt"]);
    const dupLive = JSON.parse(
      (await byName(defs, "approve").execute({ revokeIds: [live, live] }, CTX)).content,
    ) as Record<string, unknown>;
    assert.equal(dupLive["mode"], "revoke");
    assert.deepEqual(dupLive["revoked"], [live]);
    assert.deepEqual(dupLive["alreadyConsumed"], []);
    assert.deepEqual(dupLive["alreadyRevoked"], []);
    assert.deepEqual(dupLive["expired"], []);
    assert.deepEqual(dupLive["unknown"], []);
    const dupUnknown = JSON.parse(
      (await byName(defs, "approve").execute({ revokeIds: ["A999999", "A999999"] }, CTX)).content,
    ) as Record<string, unknown>;
    assert.equal(dupUnknown["mode"], "revoke");
    assert.deepEqual(dupUnknown["unknown"], ["A999999"]);
    assert.deepEqual(dupUnknown["revoked"], []);
    assert.deepEqual(dupUnknown["alreadyConsumed"], []);
    assert.deepEqual(dupUnknown["alreadyRevoked"], []);
    assert.deepEqual(dupUnknown["expired"], []);
  });
  it("(l) expired-unconsumed id lands in the expired bucket with no state change", async () => {
    const grants = new MemoryGrantRegistry();
    const expiredRecord = grants.issue(
      "edit",
      ["/workspace/revoke-expired.txt"],
      "dispatcher",
      new Date(Date.now() - 1000).toISOString(),
    );
    const defs = approveDefs(grants);
    const out = await byName(defs, "approve").execute({ revokeIds: [expiredRecord.approvalId] }, CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["mode"], "revoke");
    assert.deepEqual(payload["expired"], [expiredRecord.approvalId]);
    assert.deepEqual(payload["revoked"], []);
    assert.deepEqual(payload["alreadyConsumed"], []);
    assert.deepEqual(payload["alreadyRevoked"], []);
    assert.deepEqual(payload["unknown"], []);
    const after = grants.snapshot().records.find((r) => r.approvalId === expiredRecord.approvalId);
    assert.equal(after?.revokedAt, undefined, "expired is a no-op: never marked revoked");
    assert.equal(after?.consumedAt, undefined);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/revoke-expired.txt"]), undefined);
  });
  it("(m) revoke-only shape with NO action/resources is accepted", async () => {
    // the anyOf schema admits the revoke-only shape at the host layer
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const id = await issueId(defs, ["/workspace/revoke-only.txt"]);
    const out = await byName(defs, "approve").execute({ revokeIds: [id] }, CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["mode"], "revoke");
    assert.deepEqual(payload["revoked"], [id]);
    assert.deepEqual(payload["expired"], []);
  });
  it("(n) dual-mode precedence: action+resources with non-empty revokeIds runs the revoke path", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const live = await issueId(defs, ["/workspace/revoke-dual-live.txt"]);
    const beforeCount = grants.snapshot().records.length;
    const out = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/revoke-dual-new.txt"], revokeIds: [live] },
      CTX,
    );
    const payload = JSON.parse(out.content) as RevokePayload;
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, [live]);
    assert.deepEqual(payload.alreadyConsumed, []);
    assert.deepEqual(payload.alreadyRevoked, []);
    assert.deepEqual(payload.expired, []);
    assert.deepEqual(payload.unknown, []);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/revoke-dual-live.txt"]), undefined);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/revoke-dual-new.txt"]), undefined, "nothing issued");
    assert.equal(grants.snapshot().records.length, beforeCount, "counter unchanged: no new record issued");
  });
  it("(o) revoke stamps revokedBySessionID with the executing session", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const id = await issueId(defs, ["/workspace/revoke-attr.txt"]);
    const payload = await revokeViaTool(defs, [id]);
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, [id]);
    const after = grants.snapshot().records.find((r) => r.approvalId === id);
    assert.equal(after?.revokedBySessionID, CTX.sessionID);
  });
});

describe("dispatch-xym TOOLS: bead", () => {
  it("dispatcher create authorizes and begins the operation", async () => {
    const beads = new BeadOperationLedger();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { beads });
    const out = await byName(defs, "bead").execute(
      {
        mutation: "create",
        seat: "dispatcher",
        issueKind: "planning",
        tracker: "reachable",
        operationId: "op-1",
        title: "test-title",
      },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["allowed"], true);
    assert.equal(payload["reason"], "BEADS-MUTATION-OK");
    assert.equal(
      (payload["operation"] as Record<string, unknown>)["reason"],
      "BEADS-OP-RECORDED",
    );
    assert.deepEqual(beads.snapshot().operations, { "op-1": "uncertain" });
  });

  it("input seat is ignored: dispatcher caller authorizes even with a specialist seat", async () => {
    const beads = new BeadOperationLedger();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { beads });
    const out = await byName(defs, "bead").execute(
      { mutation: "close", seat: "writer", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "BEADS-MUTATION-OK");
  });

  it("outage parks, without throwing", async () => {
    const { defs } = registered();
    const parked = await byName(defs, "bead").execute(
      { mutation: "claim", seat: "dispatcher", tracker: "outage", operationId: "op-2" },
      CTX,
    );
    assert.equal((JSON.parse(parked.content) as Record<string, unknown>)["reason"], "BEADS-OUTAGE-PARK");
  });

  it("bad requests refuse without throwing", async () => {
    const { defs } = registered();
    const out = await byName(defs, "bead").execute({ mutation: "nuke", tracker: "reachable" }, CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["reason"], "BEADS-BAD-REQUEST");
  });
});

describe("dispatch-xym TOOLS: review", () => {
  it("decides triggers and records dispatcher runs", async () => {
    const council = new CouncilRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { council });
    const trigger = await byName(defs, "review").execute(
      { trigger: { designatedClass: true, onDemandRequested: false } },
      CTX,
    );
    assert.equal(
      (JSON.parse(trigger.content) as Record<string, Record<string, unknown>>)["trigger"]?.["reason"],
      "COUNCIL-AUTO-DESIGNATED",
    );
    const recorded = await byName(defs, "review").execute({ run: councilRun() }, CTX);
    assert.equal(
      (JSON.parse(recorded.content) as Record<string, Record<string, unknown>>)["recorded"]?.["reason"],
      "COUNCIL-RECORDED",
    );
    assert.equal(council.authorityFor("c1", "r1")?.verdict, "pass");
  });

  it("input recordedBy is ignored: dispatcher caller records whatever the input claims", async () => {
    const council = new CouncilRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { council });
    const recorded = await byName(defs, "review").execute({ run: councilRun("writer") }, CTX);
    assert.equal(
      (JSON.parse(recorded.content) as Record<string, Record<string, unknown>>)["recorded"]?.["reason"],
      "COUNCIL-RECORDED",
    );
    assert.equal(council.authorityFor("c1", "r1")?.verdict, "pass");
  });

  it("malformed runs and empty calls refuse without throwing", async () => {
    const { defs } = registered();
    for (const run of [{ bogus: true }, null, "not-a-run", 42, { caseId: "c1" }]) {
      const refused = await byName(defs, "review").execute({ run }, CTX);
      assert.equal(
        (JSON.parse(refused.content) as Record<string, unknown>)["reason"],
        "COUNCIL-BAD-REQUEST",
        `malformed run refuses: ${JSON.stringify(run)}`,
      );
    }
    const empty = await byName(defs, "review").execute({}, CTX);
    assert.equal((JSON.parse(empty.content) as Record<string, unknown>)["reason"], "COUNCIL-BAD-REQUEST");
  });
});

describe("dispatch-xym TOOLS: delegation token", () => {
  it("missing prompt yields no token", () => {
    assert.equal(parseDelegationToken(undefined), undefined);
    assert.equal(parseDelegationToken({}), undefined);
    assert.equal(parseDelegationToken("plain prompt without identity"), undefined);
  });

  it("valid prompt parses and the delegate prefix round-trips", () => {
    assert.equal(parseDelegationToken("work on this\nDISPATCH-DELEGATION del-9\nmore"), "del-9");
    assert.equal(parseDelegationToken(delegationPromptPrefix("del-9")), "del-9");
  });

  it("seat-mismatched tokens are detectable at the intent", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    await byName(defs, "delegate").execute(envelope({ seat: "writer" }), CTX);
    assert.equal(delegation.getIntent("del-1")?.seat, "writer");
    assert.notEqual(delegation.getIntent("del-1")?.seat, "seeker");
  });
});

describe("dispatch-cus TOOLS: delegate two-step protocol language", () => {
  it("delegate description spells out the two-step protocol", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {});
    const desc = byName(defs, "delegate").description;
    assert.match(desc, /two-step/i, "names the two-step protocol");
    assert.match(desc, /call dispatch_delegate FIRST/, "delegate comes first");
    assert.match(desc, /promptPrefix/, "names the returned prefix");
    assert.match(desc, /verbatim/, "prefix must be verbatim");
    assert.match(desc, /without the delegation token is refused/, "bare subagent refused");
    assert.match(desc, /DELEG-NO-IDENTITY/, "names the refusal tag");
  });
});

describe("dispatch-90x TOOLS: delegate omissions optional", () => {
  // fix3 stalled 33 min: the first dispatch_delegate call omitted `omissions`
  // and the host schema rejected it. The schema no longer requires it and
  // absence coerces to [] in delegationEnvelopeFromInput.
  it("delegate input schema does not require omissions", () => {
    const { defs } = registered();
    const schema = byName(defs, "delegate").input as { required?: unknown };
    assert.ok(Array.isArray(schema.required), "schema carries required");
    assert.ok(!(schema.required as string[]).includes("omissions"), "omissions not required");
  });

  it("delegate executes without omissions and stores []", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const input = envelope();
    delete input["omissions"];
    const out = await byName(defs, "delegate").execute(input, CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    assert.deepEqual(delegation.getIntent("del-1")?.envelope.omissions, []);
  });
});

describe("dispatch-b3h-fic TOOLS: bead execution contract", () => {
  type FakeRunner = {
    run(args: readonly string[], cwd: string): { ok: boolean; out: string };
  };
  type FakeLocks = {
    tryAcquire(id: string, nowMs?: number, ttlMs?: number): boolean;
    release(id: string): void;
  };
  function fakeRunner(
    handlers: Record<string, (args: string[]) => { ok: boolean; out: string }>,
  ): { calls: string[][]; runner: FakeRunner } {
    const calls: string[][] = [];
    return {
      calls,
      runner: {
        run(args: readonly string[], _cwd: string): { ok: boolean; out: string } {
          void _cwd;
          const list = [...args];
          calls.push(list);
          const handler = handlers[list[0] ?? ""];
          if (handler !== undefined) return handler(list);
          return { ok: false, out: "" };
        },
      },
    };
  }
  function fakeLocks(held = false): {
    released: string[];
    seenTtls: (number | undefined)[];
    locks: FakeLocks;
  } {
    const released: string[] = [];
    const seenTtls: (number | undefined)[] = [];
    return {
      released,
      seenTtls,
      locks: {
        tryAcquire: (_id: string, _nowMs?: number, ttlMs?: number) => {
          seenTtls.push(ttlMs);
          return !held;
        },
        release: (id: string) => void released.push(id),
      },
    };
  }
  const SHOW_OPEN = JSON.stringify([
    { id: "test-issue", title: "t", status: "open", priority: 1, assignee: null, created_at: 0, dependencies: [] },
  ]);
  const SHOW_CLOSED = JSON.stringify([
    { id: "test-issue", title: "t", status: "closed", priority: 1, assignee: null, created_at: 0, dependencies: [] },
  ]);
  function defsWithRuntime(
    beads: BeadOperationLedger,
    runner: FakeRunner,
    locks: FakeLocks,
  ): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { beads, beadsRuntime: { runner, cwd: "/work", locks } });
    return defs;
  }
  function executionOf(payload: Record<string, unknown>): Record<string, unknown> {
    return payload["execution"] as Record<string, unknown>;
  }
  it("close happy path confirms confirmed-success with bounded output", async () => {
    const beads = new BeadOperationLedger();
    const fake = fakeRunner({
      show: () => ({ ok: true, out: SHOW_OPEN }),
      close: () => ({ ok: true, out: "closed test-issue" }),
    });
    const locks = fakeLocks();
    const defs = defsWithRuntime(beads, fake.runner, locks.locks);
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["allowed"], true);
    const execution = executionOf(payload);
    assert.equal(execution["ran"], true);
    assert.equal(execution["issueId"], "test-issue");
    assert.equal(execution["confirm"], "BEADS-RECONCILED-NO-REPLAY");
    assert.deepEqual(beads.snapshot().operations, { "op-1": "confirmed-success" });
    assert.deepEqual(locks.released, ["test-issue"]);
    assert.ok(locks.seenTtls.includes(30000), "the close execution path passes ttlMs === 30000");
    assert.deepEqual(
      fake.calls.find((c) => c[0] === "close"),
      ["close", "test-issue", "--json"],
    );
  });
  it("already-closed store refuses and confirms confirmed-nonexecution", async () => {
    const beads = new BeadOperationLedger();
    const fake = fakeRunner({
      show: () => ({ ok: true, out: SHOW_CLOSED }),
      close: () => ({ ok: true, out: "closed" }),
    });
    const defs = defsWithRuntime(beads, fake.runner, fakeLocks().locks);
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    const execution = executionOf(JSON.parse(out.content) as Record<string, unknown>);
    assert.match(String(execution["output"]), /refuse/);
    assert.match(String(execution["output"]), /already closed/);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
    assert.deepEqual(beads.snapshot().operations, { "op-1": "confirmed-nonexecution" });
    assert.equal(
      fake.calls.some((c) => c[0] === "close"),
      false,
      "no bd mutation runs after a refuse verdict",
    );
  });
  it("held lock parks and confirms nonexecution (bd definitively did not run)", async () => {
    const beads = new BeadOperationLedger();
    const fake = fakeRunner({ show: () => ({ ok: true, out: SHOW_OPEN }) });
    const defs = defsWithRuntime(beads, fake.runner, fakeLocks(true).locks);
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    const execution = executionOf(JSON.parse(out.content) as Record<string, unknown>);
    assert.equal(execution["ran"], false);
    assert.match(String(execution["detail"]), /per-issue lock on test-issue held/);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
    assert.deepEqual(beads.snapshot().operations, { "op-1": "confirmed-nonexecution" });
  });
  it("runtime unbound keeps authorize-and-begin with execution.ran false", async () => {
    const beads = new BeadOperationLedger();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { beads });
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["allowed"], true);
    assert.deepEqual(payload["execution"], {
      ran: false,
      reason: "BEADS-RUNTIME-UNBOUND",
      issueId: "test-issue",
    });
    assert.deepEqual(beads.snapshot().operations, { "op-1": "uncertain" });
  });
  it("bd close failure confirms ambiguous with the parked boundary", async () => {
    const beads = new BeadOperationLedger();
    const fake = fakeRunner({
      show: () => ({ ok: true, out: SHOW_OPEN }),
      close: () => ({ ok: false, out: "boom" }),
    });
    const defs = defsWithRuntime(beads, fake.runner, fakeLocks().locks);
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-1", issueId: "test-issue" },
      CTX,
    );
    const execution = executionOf(JSON.parse(out.content) as Record<string, unknown>);
    assert.match(String(execution["output"]), /error: beads_close on test-issue failed/);
    assert.equal(execution["ran"], true);
    assert.equal(execution["outcome"], "failed");
    assert.equal(execution["confirm"], "BEADS-PARK-AMBIGUOUS");
    assert.deepEqual(beads.snapshot().operations, { "op-1": "ambiguous" });
  });
});

describe("dispatch-b3h-fic FIX: duplicate reconcile + status-closed update gate", () => {
  type FakeRunner = {
    run(args: readonly string[], cwd: string): { ok: boolean; out: string };
  };
  type FakeLocks = {
    tryAcquire(id: string, nowMs?: number, ttlMs?: number): boolean;
    release(id: string): void;
  };
  const SHOW_OPEN = JSON.stringify([
    { id: "test-issue", title: "t", status: "open", priority: 1, assignee: null, created_at: 0, dependencies: [] },
  ]);
  function defsWith(
    beads: BeadOperationLedger,
    runner: FakeRunner,
    locks: FakeLocks,
  ): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { beads, beadsRuntime: { runner, cwd: "/work", locks } });
    return defs;
  }
  function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
    const found = defs.find((d) => d.name === name);
    assert.ok(found !== undefined);
    return found;
  }
  it("duplicate operationId reconciles prior success without re-executing", async () => {
    const beads = new BeadOperationLedger();
    let closeCalls = 0;
    const runner: FakeRunner = {
      run(args) {
        const list = [...args];
        if (list[0] === "show") return { ok: true, out: SHOW_OPEN };
        if (list[0] === "close") {
          closeCalls += 1;
          return { ok: true, out: "closed test-issue" };
        }
        return { ok: false, out: "" };
      },
    };
    const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
    const defs = defsWith(beads, runner, locks);
    const first = JSON.parse(
      (
        await byName(defs, "bead").execute(
          { mutation: "close", tracker: "reachable", operationId: "op-dup", issueId: "test-issue" },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal((first["execution"] as Record<string, unknown>)["confirm"], "BEADS-RECONCILED-NO-REPLAY");
    const second = JSON.parse(
      (
        await byName(defs, "bead").execute(
          { mutation: "close", tracker: "reachable", operationId: "op-dup", issueId: "test-issue" },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    const execution = second["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], false);
    assert.equal(execution["reason"], "BEADS-OP-DUPLICATE");
    assert.equal(execution["reconcile"], "BEADS-RECONCILED-NO-REPLAY");
    assert.equal(closeCalls, 1);
  });
  it("duplicate prior confirmed-nonexecution retries allowed under a NEW operationId", async () => {
    const beads = new BeadOperationLedger();
    beads.begin("op-dup-retry");
    beads.confirm("op-dup-retry", "confirmed-nonexecution");
    let closeCalls = 0;
    const runner: FakeRunner = {
      run(args) {
        const list = [...args];
        if (list[0] === "show") return { ok: true, out: SHOW_OPEN };
        if (list[0] === "close") {
          closeCalls += 1;
          return { ok: true, out: "closed test-issue" };
        }
        return { ok: false, out: "" };
      },
    };
    const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
    const defs = defsWith(beads, runner, locks);
    const out = JSON.parse(
      (
        await byName(defs, "bead").execute(
          { mutation: "close", tracker: "reachable", operationId: "op-dup-retry", issueId: "test-issue" },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    const execution = out["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], false);
    assert.equal(execution["reason"], "BEADS-OP-DUPLICATE");
    assert.equal(execution["retry"], "allowed");
    assert.equal(execution["reconcile"], "BEADS-MAY-RETRY");
    assert.match(String(execution["guidance"]), /NEW operationId/);
    assert.match(String(execution["guidance"]), /reconciling live state/);
    assert.equal(closeCalls, 0, "no re-execution on duplicate reconcile");
  });
  it("duplicate prior confirmed-success create parks the id with no title-as-identity recovery", async () => {
    const beads = new BeadOperationLedger();
    beads.begin("op-dup-create");
    beads.confirm("op-dup-create", "confirmed-success");
    let createCalls = 0;
    const runner: FakeRunner = {
      run(args) {
        const list = [...args];
        if (list[0] === "create") {
          createCalls += 1;
          return { ok: true, out: "created bd-9" };
        }
        return { ok: false, out: "" };
      },
    };
    const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
    const defs = defsWith(beads, runner, locks);
    const out = JSON.parse(
      (
        await byName(defs, "bead").execute(
          { mutation: "create", tracker: "reachable", operationId: "op-dup-create", title: "my-title" },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    const execution = out["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], false);
    assert.equal(execution["reason"], "BEADS-OP-DUPLICATE");
    assert.equal(execution["issueId"], "pending:my-title");
    assert.equal(execution["issueIdRetained"], false);
    assert.equal(execution["recorded"], "confirmed-success");
    assert.equal(execution["retry"], "never");
    assert.equal(createCalls, 0, "no re-execution on duplicate create");
    assert.doesNotMatch(String(execution["guidance"]), /list or search by title/);
    assert.doesNotMatch(String(execution["guidance"]), /search .*title/i);
    assert.match(String(execution["guidance"]), /ask the user/);
  });
  it("duplicate prior ambiguous and uncertain park without re-executing", async () => {
    for (const prior of ["ambiguous", "uncertain"] as const) {
      const beads = new BeadOperationLedger();
      beads.begin("op-dup-park");
      if (prior !== "uncertain") beads.confirm("op-dup-park", prior);
      let closeCalls = 0;
      const runner: FakeRunner = {
        run(args) {
          const list = [...args];
          if (list[0] === "show") return { ok: true, out: SHOW_OPEN };
          if (list[0] === "close") {
            closeCalls += 1;
            return { ok: true, out: "closed test-issue" };
          }
          return { ok: false, out: "" };
        },
      };
      const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
      const defs = defsWith(beads, runner, locks);
      const out = JSON.parse(
        (
          await byName(defs, "bead").execute(
            { mutation: "close", tracker: "reachable", operationId: "op-dup-park", issueId: "test-issue" },
            CTX,
          )
        ).content,
      ) as Record<string, unknown>;
      const execution = out["execution"] as Record<string, unknown>;
      assert.equal(execution["ran"], false, `no run for prior ${prior}`);
      assert.equal(execution["retry"], "parked", `prior ${prior} parks`);
      assert.equal(execution["reconcile"], "BEADS-PARK-AMBIGUOUS", `prior ${prior} wording`);
      assert.equal(closeCalls, 0, `no re-execution for prior ${prior}`);
    }
  });
  it("status-closed update runs the same completion gate as close", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run(args) {
        const list = [...args];
        if (list[0] === "show") return { ok: true, out: SHOW_OPEN };
        return { ok: true, out: "updated" };
      },
    };
    const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
    const defs = defsWith(beads, runner, locks);
    const blocked = JSON.parse(
      (
        await byName(defs, "bead").execute(
          {
            mutation: "update",
            tracker: "reachable",
            operationId: "op-up-1",
            issueId: "test-issue",
            status: "closed",
            openBlockers: ["gate-1"],
          },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(blocked["allowed"], false);
    assert.equal(blocked["reason"], "BEADS-COMPLETION-BLOCKED");
    const clean = JSON.parse(
      (
        await byName(defs, "bead").execute(
          {
            mutation: "update",
            tracker: "reachable",
            operationId: "op-up-2",
            issueId: "test-issue",
            status: "closed",
          },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    assert.equal(clean["allowed"], true);
  });
  it("status-closed gate is case/whitespace-insensitive", async () => {
    const variants = ["CLOSED", " Closed "];
    for (let i = 0; i < variants.length; i += 1) {
      const status = variants[i] as string;
      const beads = new BeadOperationLedger();
      const runner: FakeRunner = {
        run(args) {
          const list = [...args];
          if (list[0] === "show") return { ok: true, out: SHOW_OPEN };
          return { ok: true, out: "updated" };
        },
      };
      const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
      const defs = defsWith(beads, runner, locks);
      const blocked = JSON.parse(
        (
          await byName(defs, "bead").execute(
            {
              mutation: "update",
              tracker: "reachable",
              operationId: `op-up-var-${i}`,
              issueId: "test-issue",
              status,
              openBlockers: ["gate-1"],
            },
            CTX,
          )
        ).content,
      ) as Record<string, unknown>;
      assert.equal(blocked["allowed"], false, `variant ${JSON.stringify(status)} refuses`);
      assert.equal(blocked["reason"], "BEADS-COMPLETION-BLOCKED", `variant ${JSON.stringify(status)} same gate`);
    }
  });
  it("create with unparseable output falls back to pending:<title>", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run() {
        return { ok: true, out: "not-json-output" };
      },
    };
    const locks: FakeLocks = { tryAcquire: () => true, release: () => undefined };
    const defs = defsWith(beads, runner, locks);
    const out = JSON.parse(
      (
        await byName(defs, "bead").execute(
          { mutation: "create", tracker: "reachable", operationId: "op-create-fallback", title: "my-title" },
          CTX,
        )
      ).content,
    ) as Record<string, unknown>;
    const execution = out["execution"] as Record<string, unknown>;
    assert.equal(execution["issueId"], "pending:my-title");
  });
});

describe("dispatch-b3h-fic NOTE14: V1 parity coverage (a)-(g),(i),(j)", () => {
  type FakeRunner = {
    run(args: readonly string[], cwd: string): { ok: boolean; out: string };
  };
  type FakeLocks = {
    tryAcquire(id: string, nowMs?: number, ttlMs?: number): boolean;
    release(id: string): void;
  };
  const OPEN = JSON.stringify([
    { id: "bd-1", title: "t", status: "open", priority: 1, assignee: null, created_at: 0, dependencies: [] },
  ]);
  const OPEN_WITH_OWNER = JSON.stringify([
    { id: "bd-1", title: "t", status: "open", priority: 1, assignee: null, owner: "human-other", created_at: 0, dependencies: [] },
  ]);
  const CLOSED = JSON.stringify([
    { id: "bd-1", title: "t", status: "closed", priority: 1, assignee: null, created_at: 0, dependencies: [] },
  ]);
  function defsWith(
    beads: BeadOperationLedger,
    runner: FakeRunner,
    locks: FakeLocks,
    sdd?: SddRegistry,
  ): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {
      beads,
      ...(sdd === undefined ? {} : { sdd }),
      beadsRuntime: { runner, cwd: "/work", locks },
    });
    return defs;
  }
  function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
    const found = defs.find((d) => d.name === name);
    assert.ok(found !== undefined);
    return found;
  }
  // (a) claim with a human owner on the live issue proceeds as unowned (runOwner null).
  it("(a) claim ignores the human owner field and proceeds", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: (args) => ([...args][0] === "show" ? { ok: true, out: OPEN_WITH_OWNER } : { ok: true, out: "claimed" }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "claim", tracker: "reachable", operationId: "op-claim-owner", issueId: "bd-1" },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["allowed"], true);
    const execution = payload["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], true);
    assert.equal(execution["outcome"], "applied");
    assert.match(String(execution["output"]), /ok: beads_claim on bd-1 proceeded \(unowned assignment claimed against live state/);
  });
  // (c) dep happy path with both ids; cycles-tail unavailable wording when the check fails.
  it("(c) dep happy path validates both ids and discloses cycle-check failure", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: (args) => {
        const list = [...args];
        if (list[0] === "show") return { ok: true, out: OPEN };
        if (list[0] === "dep" && list[1] === "cycles") return { ok: false, out: "nope" };
        if (list[0] === "dep") return { ok: true, out: "edge added" };
        return { ok: false, out: "" };
      },
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const missing = JSON.parse(
      (await byName(defs, "bead").execute({ mutation: "dep", tracker: "reachable", operationId: "op-dep-miss", blockedId: "bd-1" }, CTX)).content,
    ) as Record<string, unknown>;
    assert.equal(missing["allowed"], false);
    assert.equal(missing["reason"], "BEADS-BAD-REQUEST");
    const out = await byName(defs, "bead").execute(
      { mutation: "dep", tracker: "reachable", operationId: "op-dep-ok", issueId: "bd-1", blockedId: "bd-1", blockerId: "bd-0" },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    const execution = payload["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], true);
    assert.match(String(execution["output"]), /cycle check unavailable/);
  });
  // (d) reopen refusal without a valid approval uses the V1 wording.
  it("(d) reopen refuses closed-only/approval wording with ran:false", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: (args) => ([...args][0] === "show" ? { ok: true, out: CLOSED } : { ok: true, out: "" }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "reopen", tracker: "reachable", operationId: "op-reopen", issueId: "bd-1" },
      CTX,
    );
    const execution = (JSON.parse(out.content) as Record<string, unknown>)["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], false);
    assert.match(String(execution["output"]), /missing or revoked approval blocks reopen resume/);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
  });
  // (e) update happy path execution with the V1 tool name and verdict reason.
  it("(e) update happy path carries beads_update and the living-spec verdict", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: (args) => ([...args][0] === "show" ? { ok: true, out: OPEN } : { ok: true, out: "updated bd-1" }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "update", tracker: "reachable", operationId: "op-upd", issueId: "bd-1", title: "new" },
      CTX,
    );
    const execution = (JSON.parse(out.content) as Record<string, unknown>)["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], true);
    assert.equal(execution["outcome"], "applied");
    assert.match(String(execution["output"]), /ok: beads_update on bd-1 proceeded \(typed living-spec edit against live state/);
    assert.equal(execution["verdictReason"], "typed living-spec edit against live state (F4-BI-09)");
  });
  // (f) status-closed update WITH a covering acceptance proceeds.
  it("(f) status-closed update with covering acceptance proceeds", async () => {
    const beads = new BeadOperationLedger();
    const sdd = new SddRegistry();
    sdd.recordAcceptance({
      id: "acc-task",
      scope: "task",
      residualRisks: ["r"],
      exceptions: ["gate-1"],
      acceptedBy: { kind: "user-direct" },
      recordedAt: new Date().toISOString(),
    });
    const runner: FakeRunner = {
      run: (args) => ([...args][0] === "show" ? { ok: true, out: OPEN } : { ok: true, out: "updated" }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined }, sdd);
    const out = await byName(defs, "bead").execute(
      {
        mutation: "update",
        tracker: "reachable",
        operationId: "op-up-closed-acc",
        issueId: "bd-1",
        status: "closed",
        openBlockers: ["gate-1"],
        acceptanceId: "acc-task",
      },
      CTX,
    );
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["allowed"], true);
    const execution = payload["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], true);
    assert.equal(execution["outcome"], "applied");
  });
  // (g) create happy path: the real bd id flows through with the V1 body.
  it("(g) create happy path reports the real id with the V1 body", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: () => ({ ok: true, out: JSON.stringify({ id: "bd-99", title: "my-title" }) }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "create", tracker: "reachable", operationId: "op-create-ok", title: "my-title" },
      CTX,
    );
    const execution = (JSON.parse(out.content) as Record<string, unknown>)["execution"] as Record<string, unknown>;
    assert.equal(execution["issueId"], "bd-99");
    assert.equal(execution["outcome"], "applied");
    assert.match(String(execution["output"]), /ok: beads_create proceeded \(pre-approval creation/);
    assert.match(String(execution["output"]), /bd-99/);
  });
  // (i) ran semantics: verify-refuse parks without running bd.
  it("(i) verify-refuse parks with ran:false and keeps the ledger nonexecuted", async () => {
    const beads = new BeadOperationLedger();
    let closeCalls = 0;
    const runner: FakeRunner = {
      run: (args) => {
        const list = [...args];
        if (list[0] === "show") return { ok: true, out: CLOSED };
        if (list[0] === "close") closeCalls += 1;
        return { ok: true, out: "" };
      },
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-ran-refuse", issueId: "bd-1" },
      CTX,
    );
    const execution = (JSON.parse(out.content) as Record<string, unknown>)["execution"] as Record<string, unknown>;
    assert.equal(execution["ran"], false);
    assert.equal(closeCalls, 0);
    assert.equal(execution["confirm"], "BEADS-MAY-RETRY");
  });
  // (j) success format with the beads_close tool name and the close verdict reason.
  it("(j) close success uses beads_close and the F4-BI-08 verdict reason", async () => {
    const beads = new BeadOperationLedger();
    const runner: FakeRunner = {
      run: (args) => ([...args][0] === "show" ? { ok: true, out: OPEN } : { ok: true, out: "closed bd-1" }),
    };
    const defs = defsWith(beads, runner, { tryAcquire: () => true, release: () => undefined });
    const out = await byName(defs, "bead").execute(
      { mutation: "close", tracker: "reachable", operationId: "op-close-fmt", issueId: "bd-1" },
      CTX,
    );
    const execution = (JSON.parse(out.content) as Record<string, unknown>)["execution"] as Record<string, unknown>;
    assert.match(
      String(execution["output"]),
      /ok: beads_close on bd-1 proceeded \(close recorded; close declares no verified completion \(F4-BI-08\)\): /,
    );
    assert.equal(execution["verdictReason"], "close recorded; close declares no verified completion (F4-BI-08)");
  });
});
describe("dispatch-4yr TOOLS: approve list mode", () => {
  function approveDefs(grants: MemoryGrantRegistry): DispatchToolDefinition[] {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { grants });
    return defs;
  }
  type ListPayload = {
    mode: string;
    live: Array<{
      id: string;
      action: string;
      resources: string[];
      issuedAt: string;
      expiresAt: string | undefined;
      issuedSessionID: string | undefined;
    }>;
  };
  async function listViaTool(
    defs: DispatchToolDefinition[],
    input: Record<string, unknown>,
    ctx: DispatchToolExecuteContext = CTX,
  ): Promise<Record<string, unknown>> {
    const out = await byName(defs, "approve").execute(input, ctx);
    return JSON.parse(out.content) as Record<string, unknown>;
  }
  it("list mode returns the live-only set with the per-record fields", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const liveOut = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/list-live.txt"] },
      CTX,
    );
    const liveId = (JSON.parse(liveOut.content) as { record: { approvalId: string } }).record.approvalId;
    const spentOut = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/list-spent.txt"] },
      CTX,
    );
    const spentId = (JSON.parse(spentOut.content) as { record: { approvalId: string } }).record.approvalId;
    grants.consumeApproval(spentId);
    const tornOut = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/list-torn.txt"] },
      CTX,
    );
    const tornId = (JSON.parse(tornOut.content) as { record: { approvalId: string } }).record.approvalId;
    grants.revoke(tornId);
    grants.issue("edit", ["/workspace/list-expired.txt"], "dispatcher", new Date(Date.now() - 1000).toISOString());
    const payload = (await listViaTool(defs, { listLive: true })) as unknown as ListPayload;
    assert.equal(payload.mode, "list");
    assert.equal(payload.live.length, 1);
    assert.equal(payload.live[0]?.id, liveId);
    assert.equal(payload.live[0]?.action, "edit");
    assert.deepEqual(payload.live[0]?.resources, ["/workspace/list-live.txt"]);
    assert.ok((payload.live[0]?.issuedAt ?? "").length > 0);
    assert.equal(payload.live[0]?.issuedSessionID, "parent-1");
  });
  it("list mode is dispatcher-only", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const payload = await listViaTool(defs, { listLive: true }, ctxFor("writer"));
    assert.equal(payload["reason"], "DISPATCH-CALLER-DENIED");
  });
  it("list mode with revokeIds refuses APPROVAL-BAD-REQUEST", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const payload = await listViaTool(defs, { listLive: true, revokeIds: ["A999999"] });
    assert.equal(payload["reason"], "APPROVAL-BAD-REQUEST");
  });
  it("list mode with action/resources refuses APPROVAL-BAD-REQUEST", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    for (const mixed of [
      { listLive: true, action: "edit", resources: ["/workspace/list-mix.txt"] },
      { listLive: true, action: "edit" },
      { listLive: true, resources: ["/workspace/list-mix.txt"] },
    ]) {
      const payload = await listViaTool(defs, mixed);
      assert.equal(payload["reason"], "APPROVAL-BAD-REQUEST");
    }
  });
  it("list mode with unbound grants refuses APPROVAL-UNBOUND", async () => {
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, {});
    const payload = await listViaTool(defs, { listLive: true });
    assert.equal(payload["reason"], "APPROVAL-UNBOUND");
  });
  it("dual-mode precedence without listLive still runs the revoke path", async () => {
    const grants = new MemoryGrantRegistry();
    const defs = approveDefs(grants);
    const liveOut = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/list-dual-live.txt"] },
      CTX,
    );
    const liveId = (JSON.parse(liveOut.content) as { record: { approvalId: string } }).record.approvalId;
    const beforeCount = grants.snapshot().records.length;
    const out = await byName(defs, "approve").execute(
      { action: "edit", resources: ["/workspace/list-dual-new.txt"], revokeIds: [liveId] },
      CTX,
    );
    const payload = JSON.parse(out.content) as { mode: string; revoked: string[] };
    assert.equal(payload.mode, "revoke");
    assert.deepEqual(payload.revoked, [liveId]);
    assert.equal(grants.findLiveApproval("edit", ["/workspace/list-dual-new.txt"]), undefined, "nothing issued");
    assert.equal(grants.snapshot().records.length, beforeCount, "counter unchanged: no new record issued");
  });
});

describe("dispatch-4yr TOOLS: delegate issuedAt host-stamp", () => {
  it("a delegate call without issuedAt succeeds with a host-stamped ISO timestamp", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const { issuedAt: _dropped, ...noStamp } = envelope();
    assert.equal("issuedAt" in noStamp, false);
    const before = Date.now();
    const out = await byName(defs, "delegate").execute(noStamp, CTX);
    const after = Date.now();
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    const stamped = delegation.getIntent("del-1")?.envelope.issuedAt ?? "";
    assert.ok(stamped.length > 0, "host stamps an issuedAt");
    const parsed = Date.parse(stamped);
    assert.ok(!Number.isNaN(parsed), "the stamp is an ISO timestamp");
    assert.ok(parsed >= before - 1000 && parsed <= after + 1000, "the stamp is host-now");
  });
  it("a caller-supplied issuedAt stays accepted as an explicit stamp", async () => {
    const delegation = new DelegationRegistry();
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void defs.push(d) }, { delegation });
    const out = await byName(defs, "delegate").execute(envelope({ issuedAt: "2020-01-01T00:00:00.000Z" }), CTX);
    const payload = JSON.parse(out.content) as Record<string, unknown>;
    assert.equal(payload["registered"], true);
    assert.equal(delegation.getIntent("del-1")?.envelope.issuedAt, "2020-01-01T00:00:00.000Z");
  });
});
