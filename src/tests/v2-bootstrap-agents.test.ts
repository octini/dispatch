// dispatch-vis: F9 step4-agents provisioning + cli descriptor fix.
//
// Authority: docs/v2-migration/PILOT-FINDINGS.md finding #1 (plugins cannot
// add agents; install/bootstrap writes config-level agents) +
// docs/features/bootstrap-init.md F9-BS-10 ("the user's edit WINS; disclose
// divergence ... Never overwrite a user edit") + F9-BS-04 (first pass
// appends only-when-absent; idempotent rerun skips) + F9-BS-14 (3 failures
// park visible, never already-set-up).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_KILL_SWITCHES,
  computeNeed,
  freshFailures,
  runBootstrap,
  type BootstrapEffects,
  type ProjectSignals,
  type SurfaceResult,
} from "../v2/bootstrap.js";
import {
  assessAgentsEntry,
  dispatchAgents,
  dispatchAgentsConfig,
  mergeAgentsIntoConfig,
} from "../v2/agents.js";
import { describeDispatchPackage, validatePackageDescriptor } from "../v2/server-package.js";

function agentSignals(over: Partial<ProjectSignals> = {}): ProjectSignals {
  return {
    gitRepoPresent: true,
    nestedInsideRepo: false,
    piSettingsPresent: true,
    piSettingsParseable: true,
    beadsPresent: true,
    beadsEmpty: false,
    bdInstalled: true,
    bdVersion: "0.59.0",
    doltVersion: "2.1.0",
    bdUpgradeRefused: false,
    pluginBlock: "present",
    adviceBlock: "present",
    settingsEntry: "present",
    gitignoreEntry: "present",
    markersCorrupt: false,
    agentsConfigPresent: true,
    agentsConfigParseable: true,
    agentsEntry: "present",
    ...over,
  };
}

interface AgentStub extends BootstrapEffects {
  calls: string[];
  asks: string[];
  disclosures: string[];
  getDoc: () => unknown;
}

/** Stub whose agents effect runs the REAL pure merge over a held doc —
 * the same helper the installer effect must use. */
function agentStub(opts: { doc?: unknown; mergeFailsAs?: SurfaceResult } = {}): AgentStub {
  const calls: string[] = [];
  const asks: string[] = [];
  const disclosures: string[] = [];
  let doc: unknown = opts.doc ?? {};
  const stub: AgentStub = {
    calls,
    asks,
    disclosures,
    getDoc: () => doc,
    gitInit() { calls.push("gitInit"); return "ok"; },
    appendGitignore() { calls.push("appendGitignore"); return "ok"; },
    mergeSettings() { calls.push("mergeSettings"); return "ok"; },
    installBd() { calls.push("installBd"); return "ok"; },
    bdInit() { calls.push("bdInit"); return "ok"; },
    bdSetupAdvice() { calls.push("bdSetupAdvice"); return "ok"; },
    appendPluginBlock() { calls.push("appendPluginBlock"); return "ok"; },
    upgradeBd() { calls.push("upgradeBd"); return "ok"; },
    mergeAgentsConfig() {
      calls.push("mergeAgentsConfig");
      if (opts.mergeFailsAs !== undefined) return opts.mergeFailsAs;
      const out = mergeAgentsIntoConfig(doc);
      doc = out.merged;
      for (const d of out.disclosures) disclosures.push(d);
      return "ok";
    },
    disclose(m: string) { disclosures.push(m); },
    ask(m: string) { asks.push(m); return true; },
  };
  return stub;
}

describe("dispatch-vis PURE MERGE: empty config gains the full agents config", () => {
  it("writes default_agent + four seats + build gate, host-consumable shape", () => {
    const out = mergeAgentsIntoConfig({});
    assert.equal(out.changed, true);
    const merged = out.merged;
    assert.equal(merged["default_agent"], "dispatcher");
    const agents = merged["agents"] as Record<string, unknown>;
    assert.deepEqual(Object.keys(agents).sort(), ["build", "dispatcher", "expert", "seeker", "writer"]);
    assert.deepEqual(agents["build"], { disabled: true });
    assert.equal("plan" in agents, false);
    const generated = dispatchAgents();
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.deepEqual(agents[seat], generated[seat]);
    }
    // Host-consumable: dispatcher primary default, specialists subagent.
    assert.equal((agents["dispatcher"] as { mode: string }).mode, "primary");
    for (const seat of ["writer", "seeker", "expert"]) {
      assert.equal((agents[seat] as { mode: string }).mode, "subagent");
    }
  });

  it("no model pins anywhere in the merged output", () => {
    const out = mergeAgentsIntoConfig({});
    const agents = out.merged["agents"] as Record<string, Record<string, unknown>>;
    for (const agent of Object.values(agents)) {
      if (typeof agent === "object" && agent !== null) {
        assert.equal("model" in agent, false);
      }
    }
  });
});

describe("dispatch-vis PURE MERGE: user content preserved", () => {
  it("keeps every top-level key and every non-Dispatch agent, plan untouched", () => {
    const planDef = { description: "native plan", mode: "primary" };
    const custom = { description: "mine", mode: "subagent" };
    const existing = {
      theme: "dark",
      plugins: ["dispatch"],
      mcp: { exa: { url: "https://x" } },
      default_agent: "dispatcher",
      agents: { plan: planDef, general: custom, explore: custom },
    };
    const out = mergeAgentsIntoConfig(existing);
    assert.equal(out.changed, true);
    assert.equal(out.merged["theme"], "dark");
    assert.deepEqual(out.merged["plugins"], ["dispatch"]);
    assert.deepEqual(out.merged["mcp"], { exa: { url: "https://x" } });
    const agents = out.merged["agents"] as Record<string, unknown>;
    assert.deepEqual(agents["plan"], planDef);
    assert.deepEqual(agents["general"], custom);
    assert.deepEqual(agents["explore"], custom);
    // Dispatch keys added alongside, plan never given a Dispatch definition.
    assert.ok("dispatcher" in agents && "writer" in agents);
    assert.equal(out.skipped.length, 0);
  });
});

describe("dispatch-vis PURE MERGE: conflicts disclose and skip, never clobber", () => {
  it("a user-owned dispatcher is kept while missing seats still merge", () => {
    const mine = { description: "my dispatcher", mode: "primary" };
    const out = mergeAgentsIntoConfig({ agents: { dispatcher: mine } });
    const agents = out.merged["agents"] as Record<string, unknown>;
    assert.deepEqual(agents["dispatcher"], mine);
    assert.ok("writer" in agents && "seeker" in agents && "expert" in agents);
    assert.deepEqual(agents["build"], { disabled: true });
    assert.ok(out.skipped.includes("agents.dispatcher"));
    assert.ok(out.disclosures.some((d) => d.includes("agents.dispatcher")));
    assert.equal(out.changed, true);
  });

  it("a conflicting default_agent wins; a user-enabled build is never force-disabled", () => {
    const buildDef = { description: "user build", mode: "primary" };
    const out = mergeAgentsIntoConfig({ default_agent: "plan", agents: { build: buildDef } });
    assert.equal(out.merged["default_agent"], "plan");
    assert.deepEqual((out.merged["agents"] as Record<string, unknown>)["build"], buildDef);
    assert.ok(out.skipped.includes("default_agent"));
    assert.ok(out.skipped.includes("agents.build"));
    assert.ok(out.disclosures.length >= 2);
  });

  it("a non-object agents map is refused per-key while default_agent still merges", () => {
    const out = mergeAgentsIntoConfig({ agents: "custom-string" });
    assert.equal(out.merged["agents"], "custom-string");
    assert.ok(out.skipped.includes("agents"));
    assert.equal(out.merged["default_agent"], "dispatcher");
    assert.ok(out.applied.includes("default_agent"));
    assert.equal(out.changed, true);
  });

  it("a non-object root is refused unchanged", () => {
    const out = mergeAgentsIntoConfig("user-string");
    assert.equal(out.merged, "user-string");
    assert.equal(out.changed, false);
    assert.ok(out.disclosures.length > 0);
  });
});

describe("dispatch-vis PURE MERGE: idempotent second run", () => {
  it("re-merge of merged output produces no diff", () => {
    const first = mergeAgentsIntoConfig({ theme: "dark", agents: { plan: { mode: "primary" } } });
    assert.equal(first.changed, true);
    const second = mergeAgentsIntoConfig(first.merged);
    assert.equal(second.changed, false);
    assert.deepEqual(second.merged, first.merged);
    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, []);
  });

  it("assessAgentsEntry: missing -> absent, merged -> present, conflict -> modified", () => {
    assert.equal(assessAgentsEntry(null), "absent");
    assert.equal(assessAgentsEntry(undefined), "absent");
    assert.equal(assessAgentsEntry({}), "absent");
    const full = mergeAgentsIntoConfig({}).merged;
    assert.equal(assessAgentsEntry(full), "present");
    assert.equal(assessAgentsEntry({ agents: { dispatcher: { description: "mine" } } }), "modified");
    assert.equal(assessAgentsEntry("user-string"), "modified");
  });
});

describe("dispatch-vis FILE ROUND-TRIP: temp opencode.json merge is idempotent", () => {
  it("write -> merge -> write -> re-merge shows no change", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-vis-"));
    try {
      const path = join(dir, "opencode.json");
      writeFileSync(path, JSON.stringify({ theme: "dark", agents: { plan: { mode: "primary" } } }));
      const first = mergeAgentsIntoConfig(JSON.parse(readFileSync(path, "utf8")));
      assert.equal(first.changed, true);
      writeFileSync(path, JSON.stringify(first.merged, null, 2));
      const second = mergeAgentsIntoConfig(JSON.parse(readFileSync(path, "utf8")));
      assert.equal(second.changed, false);
      assert.deepEqual(second.merged, first.merged);
      assert.equal((second.merged as { default_agent: string }).default_agent, "dispatcher");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("dispatch-vis DESCRIPTOR: no dead cli entry, server entry matches disk", () => {
  it("descriptor declares no cli field and validates clean", () => {
    const d = describeDispatchPackage();
    assert.equal("cli" in d, false);
    assert.deepEqual(validatePackageDescriptor(d), []);
  });

  it("the declared server entry ships on disk; no cli.js ships anywhere", () => {
    const d = describeDispatchPackage();
    assert.equal(d.server.entry, "dist/v2/plugin.js");
    const testsDir = fileURLToPath(new URL(".", import.meta.url));
    assert.equal(existsSync(join(testsDir, "..", "v2", "plugin.js")), true);
    assert.equal(existsSync(join(testsDir, "..", "v2", "cli.js")), false);
  });
});

describe("dispatch-vis STEP4: agents merge runs alongside the plugin block", () => {
  it("missing config on the first pass merges and reports ran", () => {
    const effects = agentStub({ doc: {} });
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "absent", agentsEntry: "absent", agentsConfigPresent: false }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, ["appendPluginBlock", "mergeAgentsConfig"]);
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
    const doc = effects.getDoc() as Record<string, unknown>;
    assert.equal(doc["default_agent"], "dispatcher");
    assert.deepEqual(assessAgentsEntry(doc), "present");
  });

  it("a merged second pass is idempotent: skipped-setup, zero writes", () => {
    const effects = agentStub({ doc: mergeAgentsIntoConfig({}).merged });
    const signals = agentSignals({
      pluginBlock: "present",
      agentsEntry: assessAgentsEntry(effects.getDoc()),
      agentsConfigPresent: true,
      agentsConfigParseable: true,
    });
    assert.equal(computeNeed(signals).step4Agents, false);
    const report = runBootstrap({
      signals,
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, []);
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-setup");
  });

  it("later-absent config discloses and asks, never silently re-adds", () => {
    const effects = agentStub({ doc: {} });
    const refusing: AgentStub = {
      ...effects,
      ask: (m: string) => { effects.asks.push(m); return false; },
    };
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "present", agentsEntry: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: false,
      failures: freshFailures(),
      reattemptParked: false,
      effects: refusing,
    });
    assert.ok(!effects.calls.includes("mergeAgentsConfig"));
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "awaiting-user");
  });

  it("modified config still merges missing keys without asking; user keys win", () => {
    const effects = agentStub({ doc: { agents: { dispatcher: { description: "mine", mode: "primary" } } } });
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "present", agentsEntry: "modified" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.asks, []);
    assert.ok(effects.calls.includes("mergeAgentsConfig"));
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
    const agents = (effects.getDoc() as Record<string, unknown>)["agents"] as Record<string, unknown>;
    assert.deepEqual(agents["dispatcher"], { description: "mine", mode: "primary" });
    assert.ok("writer" in agents);
    assert.ok(effects.disclosures.some((d) => d.includes("agents.dispatcher")));
  });

  it("unparseable config discloses user-edit-wins, never calls the merge", () => {
    const effects = agentStub({ doc: "unreadable" });
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "present", agentsEntry: "modified", agentsConfigParseable: false }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.ok(!effects.calls.includes("mergeAgentsConfig"));
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
    assert.ok(effects.disclosures.some((d) => /unparseable/i.test(d)));
  });

  it("legacy callers without the effect keep single-surface behavior", () => {
    const full = agentStub();
    const { mergeAgentsConfig: _drop, ...legacy } = full;
    void _drop;
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "present", agentsEntry: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: legacy,
    });
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
    assert.ok(full.disclosures.some((d) => /unavailable/i.test(d)));
  });

  it("a failing merge parks visibly after 3 failures, never already-set-up", () => {
    const failures = freshFailures();
    const signals = agentSignals({ pluginBlock: "present", agentsEntry: "absent" });
    let report = runBootstrap({
      signals, kill: DEFAULT_KILL_SWITCHES, firstPass: true,
      failures, reattemptParked: false, effects: agentStub({ mergeFailsAs: "failed" }),
    });
    report = runBootstrap({
      signals, kill: DEFAULT_KILL_SWITCHES, firstPass: true,
      failures, reattemptParked: false, effects: agentStub({ mergeFailsAs: "failed" }),
    });
    report = runBootstrap({
      signals, kill: DEFAULT_KILL_SWITCHES, firstPass: true,
      failures, reattemptParked: false, effects: agentStub({ mergeFailsAs: "failed" }),
    });
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "parked");
    assert.equal(report.parks.length, 1);
    assert.equal(report.parks[0]?.visible, true);
    assert.equal(report.parks[0]?.readsAsSetup, false);
  });

  it("setup disabled suppresses the merge: missing config never created", () => {
    const effects = agentStub({ doc: {} });
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "absent", agentsEntry: "absent", agentsConfigPresent: false }),
      kill: { ...DEFAULT_KILL_SWITCHES, setupEnabled: false },
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, []);
    assert.deepEqual(effects.getDoc(), {});
    assert.ok((report.suppressed?.missingSteps ?? []).includes("step4-agents"));
  });

  it("plugin-block legacy semantics hold with agents present: modified wins, later-absent asks", () => {
    const modified = agentStub();
    const modifiedReport = runBootstrap({
      signals: agentSignals({ pluginBlock: "modified" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: modified,
    });
    assert.deepEqual(modified.calls, []);
    assert.equal(modifiedReport.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");

    const effects = agentStub();
    const refusing: AgentStub = {
      ...effects,
      ask: (m: string) => { effects.asks.push(m); return false; },
    };
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: false,
      failures: freshFailures(),
      reattemptParked: false,
      effects: refusing,
    });
    assert.deepEqual(effects.calls, []);
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "awaiting-user");
  });

  it("plugin modified + agents absent still merges the agents leg", () => {
    const effects = agentStub({ doc: {} });
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "modified", agentsEntry: "absent" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    assert.deepEqual(effects.calls, ["mergeAgentsConfig"]);
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
  });
});

describe("dispatch-vis HOROWITZ 3+4: single precise disclosure + accurate skip detail", () => {
  it("fully-merged skip detail names the agents config, not just the plugin block", () => {
    const effects = agentStub({ doc: mergeAgentsIntoConfig({}).merged });
    const report = runBootstrap({
      signals: agentSignals({
        pluginBlock: "present",
        agentsEntry: assessAgentsEntry(effects.getDoc()),
        agentsConfigPresent: true,
        agentsConfigParseable: true,
      }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects,
    });
    const step = report.steps.find((s) => s.step === "step4-agents");
    assert.equal(step?.status, "skipped-setup");
    assert.equal(step?.detail, "plugin block/agents config present");
  });

  it("modified-leg user-edit-wins carries the precise cause once, with no generic line on top", () => {
    const precise = "agents.dispatcher differs from the generated Dispatch definition; user edit wins, kept";
    const effects = agentStub({ doc: {} });
    const winsStub: AgentStub = {
      ...effects,
      mergeAgentsConfig() {
        effects.calls.push("mergeAgentsConfig");
        effects.disclosures.push(precise);
        return "user-edit-wins";
      },
    };
    const report = runBootstrap({
      signals: agentSignals({ pluginBlock: "present", agentsEntry: "modified" }),
      kill: DEFAULT_KILL_SWITCHES,
      firstPass: true,
      failures: freshFailures(),
      reattemptParked: false,
      effects: winsStub,
    });
    assert.equal(report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
    // Precise cause reaches the caller exactly once via the effect channel;
    // the runner adds no generic line on top (single precise disclosure).
    assert.equal(effects.disclosures.filter((d) => d === precise).length, 1);
    assert.ok(!report.disclosures.some((d) => d === "agents config differs from generated Dispatch agents; user edit wins, divergence disclosed"));
    assert.ok(!effects.disclosures.some((d) => d === "agents config differs from generated Dispatch agents; user edit wins, divergence disclosed"));
  });
});
