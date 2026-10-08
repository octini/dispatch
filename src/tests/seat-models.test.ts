// Seat-model spawns + seat self-knowledge (tgo-88fa second probe fix).
// Authority: F7-MP-01/02 (fixed assignments), F7-MP-03 (variant rule),
// PIN-RECORD 10.2 (caps/floors). Fake runner only; no pi subprocess.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PERSONAL_PROVIDER,
  presetForOrchestratorProvider,
  providerForPreset,
  seatFallbackDisclosure,
  seatIdentityLine,
  seatSpawnTarget,
} from "../seat-models.js";
import {
  buildSubagentSystemPrompt,
  createDelegateLedger,
  runDelegate,
  type DispatchEnvelope,
  type SpawnRunner,
} from "../pi-delegate.js";
import { buildPromptCore } from "../prompt.js";

function envelope(over: Partial<DispatchEnvelope> = {}): DispatchEnvelope {
  return {
    taskId: "t1",
    seat: "writer",
    objective: "implement the named change",
    touchSet: "named.txt",
    requirements: "bounded edit",
    evidence: "file bytes",
    omissions: "none",
    constraints: "approved scope only",
    returnContract: "",
    repairCycle: 0,
    specRevision: "dispatch-spec rev pending",
    ...over,
  };
}

function tinyWorkflow(): { tier: "tiny"; approval: null; compact: { revision: string; intent: string; boundaries: string; acceptance: string; tinyJustification: string; beadsLink: string; tasksMdEntry: false }; impact: null; waiverKinds: string[] } {
  return {
    tier: "tiny", approval: null,
    compact: {
      revision: "spec-r1", intent: "read the named file and report", boundaries: "touches named.txt only",
      acceptance: "report carries STATUS/CHANGES/VERIFIED/GAPS", beadsLink: "bd-1",
      tinyJustification: "bounded-touch-set named file; explicit-transformation read; reversibility revert-clean; deterministic-verification report sections",
      tasksMdEntry: false,
    },
    impact: null, waiverKinds: [],
  };
}

function fakeRunner(): SpawnRunner & { calls: Array<{ cmd: string; args: string[] }> } {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const runner: SpawnRunner = {
    start(cmd, args) {
      calls.push({ cmd, args });
      return {
        pid: 99999, killed: false,
        wait() {
          return Promise.resolve({ code: 0, out: "STATUS: done\nCHANGES: none\nVERIFIED: file bytes\nGAPS: none", err: "" });
        },
        kill() { /* test double never kills */ },
      };
    },
  };
  return { ...runner, calls };
}

describe("preset/provider bindings (live-evidenced, never invented)", () => {
  it("personal qualifies on opencode-go; work stays unqualified", () => {
    assert.equal(providerForPreset("personal"), PERSONAL_PROVIDER);
    assert.equal(providerForPreset("work"), null);
  });

  it("orchestrator provider maps to the same preset (closed union; absent reads live-default)", () => {
    assert.equal(presetForOrchestratorProvider("opencode-go"), "personal");
    assert.equal(presetForOrchestratorProvider("anything-else"), "work");
    assert.equal(presetForOrchestratorProvider(undefined), "personal");
  });
});

describe("seat spawn targets from the seat configs", () => {
  it("personal: writer/seeker ride spark xhigh (the Spark cap; max unsupported)", () => {
    for (const seat of ["writer", "seeker"] as const) {
      assert.deepEqual(seatSpawnTarget(seat, "personal"), {
        provider: PERSONAL_PROVIDER, skuId: "muse-spark-1.3-contributor", thinking: "xhigh",
      });
    }
  });

  it("personal: dispatcher rides glm max", () => {
    assert.deepEqual(seatSpawnTarget("dispatcher", "personal"), {
      provider: PERSONAL_PROVIDER, skuId: "glm-5.3-flash", thinking: "max",
    });
  });

  it("personal: expert rides mimo with NO graded suffix (enabled-state)", () => {
    assert.deepEqual(seatSpawnTarget("expert", "personal"), {
      provider: PERSONAL_PROVIDER, skuId: "mimo-v2.6-pro",
    });
  });

  it("work: every seat is unqualified (no evidenced provider — never guessed)", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.equal(seatSpawnTarget(seat, "work"), null);
    }
  });

  it("fallback disclosure names the seat, preset, and configured SKU", () => {
    const text = seatFallbackDisclosure("writer", "work");
    assert.ok(text.includes("writer") && text.includes("work") && text.includes("gpt-6-luna"), text);
    assert.ok(text.includes("never silent"));
  });
});

describe("spawn command carries the seat model", () => {
  it("writer (personal) spawns with --provider/--model/--thinking xhigh", async () => {
    const runner = fakeRunner();
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope({ seat: "writer" }), cwd: "/repo", workflow: tinyWorkflow(), preset: "personal",
    });
    assert.match(text, /^ok: dispatch_task t1 \(writer\) returned report:/);
    assert.equal(runner.calls[0]?.cmd, "pi");
    const args = runner.calls[0]?.args ?? [];
    const at = (flag: string): string | undefined => args[args.indexOf(flag) + 1];
    assert.ok(args.includes("--no-session"));
    assert.equal(at("--provider"), PERSONAL_PROVIDER);
    assert.equal(at("--model"), "muse-spark-1.3-contributor");
    assert.equal(at("--thinking"), "xhigh");
  });

  it("expert (personal) spawns qualified with NO --thinking flag", async () => {
    const runner = fakeRunner();
    await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope({ seat: "expert" }), cwd: "/repo", workflow: tinyWorkflow(), preset: "personal",
    });
    const args = runner.calls[0]?.args ?? [];
    assert.ok(args.includes("--model") && args.includes("mimo-v2.6-pro"));
    assert.ok(!args.includes("--thinking"), `mimo takes no graded suffix: ${args.join(" ")}`);
  });

  it("work preset falls back to the orchestrator model WITH DISCLOSURE", async () => {
    const runner = fakeRunner();
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope({ seat: "writer" }), cwd: "/repo", workflow: tinyWorkflow(), preset: "work",
    });
    assert.match(text, /^ok: dispatch_task t1 \(writer\) returned report:/);
    const args = runner.calls[0]?.args ?? [];
    assert.ok(!args.includes("--model"), `unqualified spawn passes no model flag: ${args.join(" ")}`);
    assert.ok(text.includes("seat model unqualified for work") && text.includes("gpt-6-luna"), text);
  });
});

describe("seat self-knowledge from the prompt (no env access needed)", () => {
  it("assembled prompt core carries model + provider per seat", () => {
    const writer = buildPromptCore({ seat: "writer", livingSpecPointer: "dispatch-spec rev pending", preset: "personal" });
    assert.ok(writer.prompt.includes("model: muse-spark-1.3-contributor, provider: opencode-go"), writer.prompt.slice(0, 400));
    const expert = buildPromptCore({ seat: "expert", livingSpecPointer: "dispatch-spec rev pending", preset: "personal" });
    assert.ok(expert.prompt.includes("model: mimo-v2.6-pro, provider: opencode-go"));
    const dispatcher = buildPromptCore({ seat: "dispatcher", livingSpecPointer: "dispatch-spec rev pending", preset: "personal" });
    assert.ok(dispatcher.prompt.includes("model: glm-5.3-flash, provider: opencode-go"));
  });

  it("subagent system prompts carry the identity line (the envelope is untouched)", () => {
    for (const seat of ["writer", "seeker", "expert"] as const) {
      const { prompt } = buildSubagentSystemPrompt(seat, "dispatch-spec rev pending", "personal");
      assert.ok(prompt.includes("model: ") && prompt.includes("provider: "), `${seat} prompt misses identity`);
    }
  });

  it("unqualified preset states the fallback honestly, never invents a provider", () => {
    assert.ok(seatIdentityLine("writer", "work").includes("provider: undisclosed"));
    assert.ok(seatIdentityLine("writer", "work").includes("gpt-6-luna"));
  });
});
