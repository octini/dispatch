// Stage C battery: the dispatch_skill runtime tool (F8-PS-01/03/05/06/09),
// the skills.budget setup record, and the over-budget per-seat disclosure.
//
// Authority: docs/features/prose-skills.md F8-PS-06 (prose invocation),
// F8-PS-05 (seat filter + permissions), F8-PS-01 (roster + human-only),
// F8-PS-03 (trim/escalate/park at load), F8-PS-09 (exposure accounting +
// setup record). Decisions recorded in .tgo/dispatch-vml/progress.md.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DISPATCH_TOOL_NAMES,
  dispatchToolId,
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolExecuteContext,
  type SkillToolOptions,
} from "../v2/tools.js";
import { trimToCap } from "../v2/skills.js";
import {
  setupDispatchPlugin,
  type SessionContextEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry, issueApproval } from "../v2/task-registry.js";
import { DelegationRegistry } from "../v2/delegation.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";
import type { SeatId } from "../v2/seats.js";

function ctxFor(agent: string): DispatchToolExecuteContext {
  return { sessionID: "parent-1", agent };
}

function tools(services?: Parameters<typeof registerDispatchTools>[1]): DispatchToolDefinition[] {
  const defs: DispatchToolDefinition[] = [];
  registerDispatchTools({ add: (d) => void defs.push(d) }, services);
  return defs;
}

function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
  const found = defs.find((d) => d.name === name);
  assert.ok(found !== undefined, `tool ${name} registered`);
  return found;
}

async function skill(
  defs: DispatchToolDefinition[],
  input: Record<string, unknown>,
  agent: string,
): Promise<Record<string, unknown>> {
  const out = await byName(defs, "skill").execute(input, ctxFor(agent));
  return JSON.parse(out.content) as Record<string, unknown>;
}

describe("STAGE C dispatch_skill: registration (seventeenth tool)", () => {
  it("skill joins the tool names with the dispatch_skill effective id", () => {
    assert.ok((DISPATCH_TOOL_NAMES as readonly string[]).includes("skill"));
    assert.equal(dispatchToolId("skill"), "dispatch_skill");
    const defs = tools({});
    assert.equal(defs.length, 17);
    assert.ok(defs.some((d) => d.name === "skill"));
    assert.deepEqual(byName(defs, "skill").options, { namespace: "dispatch", codemode: false });
  });
});

describe("STAGE C dispatch_skill: seat check (F8-PS-01/05)", () => {
  it("each seat loads its own roster skill", async () => {
    const defs = tools({});
    for (const [seat, name] of [
      ["writer", "tdd"],
      ["dispatcher", "grilling"],
      ["seeker", "deep-recon"],
      ["expert", "code-review"],
    ] as const) {
      const payload = await skill(defs, { name }, seat);
      assert.equal(payload["loaded"], true, `${seat} loads ${name}`);
      assert.equal(payload["name"], name);
      assert.equal(payload["budget"], "exposure");
      assert.ok(typeof payload["body"] === "string" && (payload["body"] as string).length > 100);
    }
  });

  it("the any-seat skill loads for every seat", async () => {
    const defs = tools({});
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      const payload = await skill(defs, { name: "verify-before-claim" }, seat);
      assert.equal(payload["loaded"], true, `${seat} loads verify-before-claim`);
    }
  });

  it("out-of-roster skills refuse with SKILL-NOT-FOR-SEAT and the allowed list", async () => {
    const defs = tools({});
    const payload = await skill(defs, { name: "grilling" }, "writer");
    assert.equal(payload["loaded"], false);
    assert.equal(payload["reason"], "SKILL-NOT-FOR-SEAT");
    assert.equal(payload["seat"], "writer");
    assert.ok(((payload["allowed"] as string[]) ?? []).includes("tdd"));
    assert.ok(!((payload["allowed"] as string[]) ?? []).includes("grilling"));
  });

  it("the human-only skill loads for NO seat, with guidance", async () => {
    const defs = tools({});
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      const payload = await skill(defs, { name: "wizard" }, seat);
      assert.equal(payload["loaded"], false, `wizard never loads for ${seat}`);
      assert.equal(payload["reason"], "SKILL-HUMAN-ONLY");
      assert.match(String(payload["guidance"] ?? ""), /human-only/);
    }
  });

  it("non-seat callers and bad inputs refuse without throwing", async () => {
    const defs = tools({});
    const foreign = await skill(defs, { name: "tdd" }, "build");
    assert.equal(foreign["loaded"], false);
    assert.equal(foreign["reason"], "SKILL-NOT-FOR-SEAT");
    for (const input of [{}, { name: "" }, { name: "   " }, { name: 42 }]) {
      const payload = await skill(defs, input as Record<string, unknown>, "writer");
      assert.equal(payload["reason"], "SKILL-BAD-REQUEST", `bad input refuses: ${JSON.stringify(input)}`);
    }
  });

  it("family labels canonicalize (bmad-deep-recon resolves to deep-recon)", async () => {
    const defs = tools({});
    const payload = await skill(defs, { name: "bmad-deep-recon" }, "seeker");
    assert.equal(payload["loaded"], true);
    assert.equal(payload["name"], "deep-recon");
  });

  it("loader failures surface as SKILL-LOAD-REFUSED content, never a throw", async () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-stage-c-"));
    try {
      mkdirSync(join(root, "skills", "tdd"), { recursive: true });
      writeFileSync(join(root, "skills", "tdd", "SKILL.md"), "---\nname: tdd\nseat: writer\n---\n\nDo the loop.\n", "utf-8");
      writeFileSync(join(root, "skills", "README.md"), "# skills\n", "utf-8");
      const defs = tools({ skills: { artifactRoot: root } satisfies SkillToolOptions });
      const payload = await skill(defs, { name: "source-grounding" }, "seeker");
      assert.equal(payload["loaded"], false);
      assert.equal(payload["reason"], "SKILL-LOAD-REFUSED");
      assert.match(String(payload["detail"] ?? ""), /missing at the artifact path/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("STAGE C dispatch_skill: exposure accounting (F8-PS-03/09)", () => {
  it("the loaded body counts against the exposure bound with warn accounting", async () => {
    const defs = tools({});
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], true);
    const tokens = payload["tokens"] as number;
    assert.ok(tokens > 0);
    assert.deepEqual(payload["exposure"], {
      used: 0,
      total: tokens,
      bound: 2000,
      warnTokens: 1500,
      warned: tokens > 1500,
    });
  });

  it("an over-bound load trims-and-discloses, then escalates when attended", async () => {
    const defs = tools({ skills: { exposureBound: 5 } satisfies SkillToolOptions });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], false);
    assert.equal(payload["reason"], "SKILL-TRIMMED");
    assert.match(String(payload["disclosure"] ?? ""), /trim-and-disclose/);
    assert.equal(payload["action"], "escalate");
    assert.equal((payload["exposure"] as Record<string, unknown>)?.["bound"], 5);
  });

  it("a still-over load parks under F3-SD-04a when no user is present", async () => {
    const defs = tools({ skills: { exposureBound: 5, attended: false } satisfies SkillToolOptions });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], false);
    assert.equal(payload["reason"], "SKILL-TRIMMED");
    assert.equal(payload["action"], "park-f3-sd-04a");
    assert.match(String(payload["escalation"] ?? ""), /F3-SD-04a/);
  });

  it("committed exposure counts: used + body past the bound trims", async () => {
    const defs = tools({ skills: { usedExposureTokens: 1990 } satisfies SkillToolOptions });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], false);
    assert.equal(payload["reason"], "SKILL-TRIMMED");
  });

  it("exposure past 75% warns but still loads inside the bound", async () => {
    const first = await skill(tools({}), { name: "tdd" }, "writer");
    const bodyTokens = first["tokens"] as number;
    const defs = tools({ skills: { usedExposureTokens: 2000 - bodyTokens - 10 } satisfies SkillToolOptions });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], true);
    assert.equal((payload["exposure"] as Record<string, unknown>)?.["warned"], true);
  });

  it("trimToCap takes the exposure bound: required exempt, non-required first", () => {
    const trimmed = trimToCap(
      1900,
      [
        { id: "req", kind: "required-body", tokens: 100 },
        { id: "opt", kind: "non-required-body", tokens: 500 },
      ],
      2000,
    );
    assert.ok(trimmed.kept.some((i) => i.id === "req"), "required body survives the trim");
    assert.ok(trimmed.trimmed.some((i) => i.id === "opt"), "non-required body trims first");
  });
});

describe("STAGE C dispatch_skill: permissions invariant (F8-PS-05)", () => {
  it("the load changes nothing: the grant snapshot is identical after", async () => {
    const grants = new MemoryGrantRegistry();
    issueApproval(grants, "edit", ["/workspace/hello.txt"], "dispatcher", undefined, "parent-1");
    const before = JSON.stringify(grants.snapshot());
    const defs = tools({ grants });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], true);
    assert.equal(JSON.stringify(grants.snapshot()), before);
    assert.ok(grants.findLiveApproval("edit", ["/workspace/hello.txt"]) !== undefined);
  });

  it("a grant mutation across the load refuses with SKILL-PERMISSION-REFUSED", async () => {
    let calls = 0;
    const fakeGrants = {
      snapshot: () => ({ tag: calls++ === 0 ? "before" : "after" }),
    } as unknown as MemoryGrantRegistry;
    const defs = tools({ grants: fakeGrants });
    const payload = await skill(defs, { name: "tdd" }, "writer");
    assert.equal(payload["loaded"], false);
    assert.equal(payload["reason"], "SKILL-PERMISSION-REFUSED");
    assert.equal(payload["name"], "tdd");
  });
});

describe("STAGE C dispatch_skill: prose-invocation guidance (F8-PS-06)", () => {
  it("the description teaches prose recognition and never-silent ambiguity", () => {
    const defs = tools({});
    const desc = byName(defs, "skill").description;
    assert.match(desc, /prose mention/);
    assert.match(desc, /no slash command needed/);
    assert.match(desc, /select explicitly or ask the user - never a silent pick/);
    assert.match(desc, /SKILL-NOT-FOR-SEAT/);
    assert.match(desc, /exposure budget/);
    assert.match(desc, /Loading changes no permissions/);
  });
});

describe("STAGE C record: skills.budget setup line (F8-PS-09)", () => {
  async function setupWithPointer(pointer: string | undefined): Promise<{
    kinds: string[];
    data: (kind: string) => Array<Record<string, unknown>>;
    contexts: Array<(event: SessionContextEvent) => void>;
  }> {
    const lines: string[] = [];
    const contexts: Array<(event: SessionContextEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        onSessionContext(listener): void {
          contexts.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      {
        delegation: new DelegationRegistry(),
        beads: new BeadOperationLedger(),
        council: new CouncilRegistry(),
        ...(pointer === undefined ? {} : { reinjection: { livingSpecPointer: pointer } }),
      },
    );
    const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
      lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
    return {
      kinds: parsed().map((p) => p.kind),
      data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
      contexts,
    };
  }

  it("ONE setup line carries seat cores, the exposure bound, the warn threshold, and the required set", async () => {
    const h = await setupWithPointer("dispatch-spec rev stage-c");
    const records = h.data("skills.budget");
    assert.equal(records.length, 1, "exactly one setup record, never per-request");
    assert.deepEqual(records[0]?.["seatCores"], { dispatcher: 349, writer: 285, seeker: 378, expert: 276 });
    assert.equal(records[0]?.["exposureBound"], 2000);
    assert.equal(records[0]?.["warnThreshold"], 0.75);
    assert.equal(records[0]?.["warnTokens"], 1500);
    assert.deepEqual(records[0]?.["requiredSet"], []);
    assert.match(String(records[0]?.["disclosure"] ?? ""), /F8-PS-09/);
  });

  it("an over-hard-cap seat core discloses at registration and still injects (F8-PS-02)", async () => {
    const h = await setupWithPointer(`spec ${"word ".repeat(900)}`);
    const reg = h.data("context.reinjection.registered");
    assert.equal(reg.length, 1);
    assert.equal((reg[0]?.["overBudgetSeats"] as string[]).length, 4);
    assert.match(String(reg[0]?.["budgetDisclosure"] ?? ""), /trim\/park/);
    const system: Array<{ type: string; text: string }> = [];
    h.contexts[0]?.({ sessionID: "ses_over", agent: "writer" satisfies SeatId, system });
    assert.equal(system.length, 3, "the required set still injects after disclosure");
  });
});
