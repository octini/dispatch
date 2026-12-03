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
});
