// dispatch-4mw.24 finding #1: config-file agents generated from seats.ts.
//
// Authority: PLAN section 4 + section 6 (verified config, never
// `editor.add`) + section 10.1 (Dispatcher default; Build gated) +
// F1-AR-02/F2-PE-07 (per-seat authority) + F7-MP-10 (no model pins).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  agentForSeat,
  dispatchAgents,
  dispatchAgentsConfig,
  seatSystemPrompt,
  PERSONAL_MODEL_PRESET,
  WORK_MODEL_PRESET,
} from "../v2/agents.js";
import { DISPATCH_SEATS } from "../v2/seats.js";
import { SEAT_OVERLAYS, STYLE_CORE } from "../v2/style.js";

describe("dispatch-4mw.24 AGENTS: generated from seats.ts", () => {
  it("exactly dispatcher/writer/seeker/expert are generated", () => {
    assert.deepEqual(Object.keys(dispatchAgents()).sort(), ["dispatcher", "expert", "seeker", "writer"]);
  });

  it("descriptions match the seat roles (not hand-hacked)", () => {
    const agents = dispatchAgents();
    for (const seat of DISPATCH_SEATS) {
      assert.equal(agents[seat.id].description, seat.role);
    }
  });

  it("dispatcher is primary, specialists are subagent", () => {
    const agents = dispatchAgents();
    assert.equal(agents.dispatcher.mode, "primary");
    assert.equal(agents.writer.mode, "subagent");
    assert.equal(agents.seeker.mode, "subagent");
    assert.equal(agents.expert.mode, "subagent");
  });

  it("default agent is dispatcher", () => {
    assert.equal(dispatchAgentsConfig().default_agent, "dispatcher");
  });

  it("native build is gated via disabled:true, plan untouched", () => {
    const config = dispatchAgentsConfig();
    assert.deepEqual(config.agents["build"], { disabled: true });
    assert.equal("plan" in config.agents, false);
  });

  it("no model pins (F7-MP-10: re-pin at build)", () => {
    for (const agent of Object.values(dispatchAgents())) {
      assert.equal("model" in agent, false);
    }
  });

  it("dispatcher denies edit+shell and routes subagents to specialists only", () => {
    const perms = dispatchAgents().dispatcher.permissions;
    assert.ok(perms.some((p) => p.action === "edit" && p.resource === "*" && p.effect === "deny"));
    assert.ok(perms.some((p) => p.action === "shell" && p.resource === "*" && p.effect === "deny"));
    const allows = perms.filter((p) => p.action === "subagent" && p.effect === "allow").map((p) => p.resource);
    assert.deepEqual(allows.sort(), ["expert", "seeker", "writer"]);
  });

  it("writer allows edits (no edit deny) but never delegates", () => {
    const perms = dispatchAgents().writer.permissions;
    assert.equal(perms.some((p) => p.action === "edit" && p.effect === "deny"), false);
    assert.ok(perms.some((p) => p.action === "subagent" && p.resource === "*" && p.effect === "deny"));
  });

  it("seeker/expert deny edit and nested delegation", () => {
    for (const seat of ["seeker", "expert"] as const) {
      const perms = dispatchAgents()[seat].permissions;
      assert.ok(perms.some((p) => p.action === "edit" && p.effect === "deny"));
      assert.ok(perms.some((p) => p.action === "subagent" && p.effect === "deny"));
    }
  });

  it("agent prompts carry the style core, the seat overlay, and the brief", () => {
    for (const seat of DISPATCH_SEATS) {
      const prompt = seatSystemPrompt(seat.id);
      assert.ok(prompt.startsWith(STYLE_CORE));
      assert.ok(prompt.includes(SEAT_OVERLAYS[seat.id]));
      assert.ok(prompt.length > STYLE_CORE.length + SEAT_OVERLAYS[seat.id].length);
      assert.equal(agentForSeat(seat.id).prompt, prompt);
    }
  });

  it("agent definitions use the host AgentConfig prompt field, never system", () => {
    for (const seat of DISPATCH_SEATS) {
      const agent = agentForSeat(seat.id) as unknown as Record<string, unknown>;
      assert.ok("prompt" in agent, `${seat.id} misses prompt`);
      assert.equal("system" in agent, false, `${seat.id} carries host-ignored system`);
    }
    const agents = dispatchAgentsConfig().agents as Record<string, Record<string, unknown>>;
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.ok("prompt" in agents[seat], `${seat} config misses prompt`);
      assert.equal("system" in agents[seat], false, `${seat} config carries host-ignored system`);
    }
  });

  it("unknown seat throws, never returns a default", () => {
    assert.throws(() => agentForSeat("historian" as never));
  });
});

describe("dispatch-cus AGENTS: dispatcher two-step protocol sentence", () => {
  it("dispatcher brief teaches dispatch_delegate first plus verbatim prefix", () => {
    const prompt = seatSystemPrompt("dispatcher");
    assert.match(prompt, /dispatch_delegate/, "names the delegate tool");
    assert.match(prompt, /promptPrefix/, "names the returned prefix");
    assert.match(prompt, /verbatim/, "prefix must be verbatim");
  });

  it("dispatcher brief carries the consult-block note with no marker mention (F17-VL-04 live leg)", () => {
    const prompt = seatSystemPrompt("dispatcher");
    assert.match(prompt, /consult block/, "names the delegate consult block");
    assert.match(prompt, /imagePaths \+ ask/, "names the consult fields");
    assert.doesNotMatch(prompt, /marker/, "no marker mention — the marker is the plugin's business");
    assert.match(prompt, /structured block/, "names the seeker return shape");
    assert.match(prompt, /evidence-only/, "the description never decides");
  });
});

describe("dispatch-hmq AGENTS: F7 assignment-slice presets (user decision 2026-12-05)", () => {
  it("personal preset carries the exact four Go strings", () => {
    assert.deepEqual(PERSONAL_MODEL_PRESET.assignment, {
      dispatcher: "opencode-go/glm-5.3-flash#max",
      writer: "opencode-go/muse-spark-1.3-contributor#xhigh",
      seeker: "opencode-go/muse-spark-1.3-contributor#xhigh",
      expert: "opencode-go/deepseek-v4.1-flash#max",
    });
  });

  it("work preset carries the verbatim Copilot Business names (data only, unpinned)", () => {
    assert.deepEqual(WORK_MODEL_PRESET.assignment, {
      dispatcher: "Astra (xhigh)",
      writer: "Luna (max)",
      seeker: "Luna (max)",
      expert: "Astra (xhigh)",
    });
  });

  it("preset none (default) produces zero model keys", () => {
    for (const agent of Object.values(dispatchAgents())) {
      assert.equal("model" in agent, false);
    }
    const config = dispatchAgentsConfig().agents as Record<string, Record<string, unknown>>;
    for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
      assert.equal("model" in config[seat], false);
    }
  });

  it("preset personal writes the exact four strings per agent", () => {
    const agents = dispatchAgents("personal");
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.equal(agents[seat].model, PERSONAL_MODEL_PRESET.assignment[seat]);
    }
    const config = dispatchAgentsConfig("personal").agents as Record<string, Record<string, unknown>>;
    assert.equal(config["dispatcher"]["model"], "opencode-go/glm-5.3-flash#max");
    assert.equal(config["writer"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
    assert.equal(config["seeker"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
    assert.equal(config["expert"]["model"], "opencode-go/deepseek-v4.1-flash#max");
  });

  it("preset work writes the Copilot strings per agent", () => {
    const agents = dispatchAgents("work");
    assert.equal(agents.dispatcher.model, "Astra (xhigh)");
    assert.equal(agents.expert.model, "Astra (xhigh)");
    assert.equal(agents.writer.model, "Luna (max)");
    assert.equal(agents.seeker.model, "Luna (max)");
  });

  it("backup data is present as data, never applied to agents", () => {
    assert.deepEqual(PERSONAL_MODEL_PRESET.backups, {
      dispatcher: "opencode-go/deepseek-v4.1-flash",
      writer: "opencode-go/mimo-v2.6-flash",
      seeker: "opencode-go/mimo-v2.6-flash",
      expert: "opencode-go/qwen3.8-flash",
    });
    assert.deepEqual(WORK_MODEL_PRESET.backups, {
      dispatcher: "Sol",
      writer: "Terra",
      seeker: "Terra",
      expert: "Sol",
    });
    for (const preset of ["none", "personal", "work"] as const) {
      const agents = dispatchAgents(preset);
      for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
        const table = preset === "work" ? WORK_MODEL_PRESET : PERSONAL_MODEL_PRESET;
        if (preset === "none") {
          assert.equal("model" in agents[seat], false);
        } else {
          assert.equal(agents[seat].model, table.assignment[seat]);
          assert.notEqual(agents[seat].model, table.backups[seat]);
        }
      }
      assert.equal("backups" in (dispatchAgentsConfig(preset) as unknown as Record<string, unknown>), false);
    }
  });
});
