// dispatch-vis follow-up: F9 step4-agents file-I/O binding proof.
//
// Authority: docs/v2-migration/PILOT-FINDINGS.md finding #1 (install writes
// config-level agents) + docs/features/bootstrap-init.md F9-BS-10 (never
// overwrite a user edit) + F9-BS-04 (first pass creates; idempotent rerun is
// zero writes) + F9-BS-07 (create-or-merge without clobbering).
//
// All file cases run against real fs in temp dirs (env override — never the
// developer's real home).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DEFAULT_KILL_SWITCHES,
  freshFailures,
  type KillSwitches,
  type StepId,
} from "../v2/bootstrap.js";
import {
  agentsSignalsForLoad,
  bindAgentsConfig,
  installAgentsConfig,
  loadAgentsEntry,
  makeMergeAgentsConfigEffect,
  resolveConfigPath,
  runBootstrapWithAgentsConfig,
  type BaseBootstrapEffects,
  type BaseProjectSignals,
} from "../v2/config-install.js";
import { mergeAgentsIntoConfig } from "../v2/agents.js";

function scratchHome(): { dir: string; env: { XDG_CONFIG_HOME: string } } {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-config-install-"));
  return { dir, env: { XDG_CONFIG_HOME: dir } };
}

function configPathFor(dir: string): string {
  return join(dir, "opencode", "opencode.json");
}

function baseSignals(): BaseProjectSignals {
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
  };
}

interface EntryStub extends BaseBootstrapEffects {
  calls: string[];
  asks: string[];
  disclosures: string[];
}

function entryStub(askYes: boolean): EntryStub {
  const calls: string[] = [];
  const asks: string[] = [];
  const disclosures: string[] = [];
  return {
    calls,
    asks,
    disclosures,
    gitInit() { calls.push("gitInit"); return "ok"; },
    appendGitignore() { calls.push("appendGitignore"); return "ok"; },
    mergeSettings() { calls.push("mergeSettings"); return "ok"; },
    installBd() { calls.push("installBd"); return "ok"; },
    bdInit() { calls.push("bdInit"); return "ok"; },
    bdSetupAdvice() { calls.push("bdSetupAdvice"); return "ok"; },
    appendPluginBlock() { calls.push("appendPluginBlock"); return "ok"; },
    upgradeBd() { calls.push("upgradeBd"); return "ok"; },
    disclose(m: string) { disclosures.push(m); },
    ask(m: string) { asks.push(m); return askYes; },
  };
}

function entryInput(env: { XDG_CONFIG_HOME: string }, effects: EntryStub, firstPass: boolean): {
  baseSignals: BaseProjectSignals;
  baseEffects: BaseBootstrapEffects;
  env: { XDG_CONFIG_HOME: string };
  firstPass: boolean;
  failures: Record<StepId, number>;
  reattemptParked: boolean;
  kill: KillSwitches;
} {
  return {
    baseSignals: baseSignals(),
    baseEffects: effects,
    env,
    firstPass,
    failures: freshFailures(),
    reattemptParked: false,
    kill: DEFAULT_KILL_SWITCHES,
  };
}

describe("config-install RESOLVE: XDG/HOME path + jsonc-only detection", () => {
  it("XDG set wins; empty XDG falls back to HOME/.config", () => {
    const r = resolveConfigPath({ XDG_CONFIG_HOME: "/tmp/xdg", HOME: "/tmp/home" });
    assert.equal(r.configPath, join("/tmp/xdg", "opencode", "opencode.json"));
    const f = resolveConfigPath({ XDG_CONFIG_HOME: "", HOME: "/tmp/home" });
    assert.equal(f.configPath, join("/tmp/home", ".config", "opencode", "opencode.json"));
  });

  it("jsoncOnly only when opencode.json is absent and opencode.jsonc exists", () => {
    const { dir, env } = scratchHome();
    try {
      assert.equal(resolveConfigPath(env).jsoncOnly, false);
      mkdirSync(join(dir, "opencode"), { recursive: true });
      writeFileSync(join(dir, "opencode", "opencode.jsonc"), "{}\n");
      const r0 = resolveConfigPath(env);
      assert.equal(r0.jsoncOnly, true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const { dir: d2, env: e2 } = scratchHome();
    try {
      mkdirSync(join(d2, "opencode"), { recursive: true });
      writeFileSync(join(d2, "opencode", "opencode.jsonc"), "{}\n");
      const r = resolveConfigPath(e2);
      assert.equal(r.jsoncOnly, true);
      assert.equal(r.jsonExists, false);
      assert.equal(r.jsoncExists, true);
      writeFileSync(join(d2, "opencode", "opencode.json"), "{}\n");
      assert.equal(resolveConfigPath(e2).jsoncOnly, false);
    } finally {
      rmSync(d2, { recursive: true, force: true });
    }
  });
});

describe("config-install LOAD: absent / parsed / unparseable", () => {
  it("missing file is absent; bad JSON is unparseable; good JSON parses", () => {
    const { dir, env } = scratchHome();
    try {
      const path = configPathFor(dir);
      assert.deepEqual(loadAgentsEntry(path), { status: "absent" });
      mkdirSync(join(dir, "opencode"), { recursive: true });
      writeFileSync(path, "{bad json\n");
      const bad = loadAgentsEntry(path);
      assert.equal(bad.status, "unparseable");
      writeFileSync(path, JSON.stringify({ theme: "dark" }));
      const good = loadAgentsEntry(path);
      assert.equal(good.status, "parsed");
      assert.deepEqual((good as { parsed: unknown }).parsed, { theme: "dark" });
      void env;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install INSTALL: empty dir creates the full agents fragment", () => {
  it("creates opencode.json (mkdir -p) with default_agent + seats + build gate, no pins", () => {
    const { dir, env } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.result, "ok");
      assert.equal(out.wrote, true);
      assert.equal(out.backupPath, null);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      assert.equal(parsed["default_agent"], "dispatcher");
      const agents = parsed["agents"] as Record<string, unknown>;
      assert.deepEqual(Object.keys(agents).sort(), ["build", "dispatcher", "expert", "seeker", "writer"]);
      assert.deepEqual(agents["build"], { disabled: true });
      for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
        assert.equal("model" in (agents[seat] as Record<string, unknown>), false);
      }
      assert.ok(out.applied.includes("default_agent"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install INSTALL: user content preserved, conflicts skipped, backup written", () => {
  it("keeps user keys/agents, adds missing seats, backs up, discloses the kept dispatcher", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const mine = { description: "my dispatcher", mode: "primary" };
      const original = JSON.stringify({ theme: "dark", agents: { plan: { mode: "primary" }, dispatcher: mine } });
      writeFileSync(path, original);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.result, "ok");
      assert.equal(out.wrote, true);
      assert.equal(out.backupPath, `${path}.bak`);
      assert.equal(readFileSync(`${path}.bak`, "utf8"), original);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      assert.equal(parsed["theme"], "dark");
      const agents = parsed["agents"] as Record<string, unknown>;
      assert.deepEqual(agents["dispatcher"], mine);
      assert.deepEqual(agents["plan"], { mode: "primary" });
      assert.ok("writer" in agents && "seeker" in agents && "expert" in agents);
      assert.ok(out.skipped.includes("agents.dispatcher"));
      assert.ok(out.disclosures.some((d) => d.includes("agents.dispatcher")));
      // Atomic write leaves no tmp file behind.
      assert.ok(!readdirSync(join(dir, "opencode")).some((f) => f.includes(".tmp-")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("idempotent second run: no write, no new backup, zero diff", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const first = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(first.wrote, true);
      const bytes = readFileSync(path, "utf8");
      const second = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(second.result, "ok");
      assert.equal(second.wrote, false);
      assert.equal(second.backupPath, null);
      assert.equal(readFileSync(path, "utf8"), bytes);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install INSTALL: refusals never clobber", () => {
  it("all-conflict config returns user-edit-wins with the file untouched", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const original = JSON.stringify({
        default_agent: "plan",
        agents: {
          dispatcher: { description: "mine" },
          writer: { description: "mine" },
          seeker: { description: "mine" },
          expert: { description: "mine" },
          build: { description: "mine" },
        },
      });
      writeFileSync(path, original);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.result, "user-edit-wins");
      assert.equal(out.wrote, false);
      assert.equal(out.backupPath, null);
      assert.equal(readFileSync(path, "utf8"), original);
      assert.equal(existsSync(`${path}.bak`), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("unparseable config is disclosed-skipped, file byte-identical", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const original = "{broken json\n";
      writeFileSync(path, original);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.result, "user-edit-wins");
      assert.equal(out.wrote, false);
      assert.equal(readFileSync(path, "utf8"), original);
      assert.ok(out.disclosures.some((d) => /unparseable/i.test(d)));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("unauthorized pass writes nothing, even when the file is missing", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: false });
      assert.equal(out.result, "user-edit-wins");
      assert.equal(out.wrote, false);
      assert.equal(existsSync(path), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it(".jsonc-only refuses: jsonc untouched, no sibling opencode.json created", () => {
    const { dir } = scratchHome();
    try {
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const jsoncPath = join(dir, "opencode", "opencode.jsonc");
      const jsonPath = join(dir, "opencode", "opencode.json");
      const original = '// user config\n{"theme": "dark"}\n';
      writeFileSync(jsoncPath, original);
      const resolved = resolveConfigPath({ XDG_CONFIG_HOME: dir });
      assert.equal(resolved.jsoncOnly, true);
      const binding = bindAgentsConfig(resolved);
      assert.equal(binding.agentsConfigPresent, true);
      assert.equal(binding.agentsConfigParseable, false);
      assert.ok(binding.disclosures.some((d) => d.includes("jsonc")));
      const out = installAgentsConfig({ configPath: jsonPath, authorized: true, jsoncOnly: true });
      assert.equal(out.result, "user-edit-wins");
      assert.equal(out.wrote, false);
      assert.equal(readFileSync(jsoncPath, "utf8"), original);
      assert.equal(existsSync(jsonPath), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install ENTRY: binding feeds the step4 runner for real", () => {
  it("first pass creates the config and reports ran; second pass skips with zero writes", () => {
    const { dir, env } = scratchHome();
    try {
      const effects = entryStub(true);
      const first = runBootstrapWithAgentsConfig(entryInput(env, effects, true));
      assert.equal(first.jsoncOnly, false);
      assert.deepEqual(first.bindingDisclosures, []);
      assert.equal(first.report.steps.find((s) => s.step === "step4-agents")?.status, "ran");
      const path = configPathFor(dir);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      assert.equal(parsed["default_agent"], "dispatcher");

      const effects2 = entryStub(true);
      const second = runBootstrapWithAgentsConfig(entryInput(env, effects2, true));
      assert.equal(second.report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-setup");
      assert.deepEqual(effects2.calls, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("later pass with a missing file asks and skips: no write on no", () => {
    const { dir, env } = scratchHome();
    try {
      const effects = entryStub(false);
      const res = runBootstrapWithAgentsConfig(entryInput(env, effects, false));
      assert.equal(res.report.steps.find((s) => s.step === "step4-agents")?.status, "awaiting-user");
      assert.equal(existsSync(configPathFor(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("unparseable config via the entry discloses user-edit-wins; file untouched", () => {
    const { dir, env } = scratchHome();
    try {
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const path = configPathFor(dir);
      const original = "{broken\n";
      writeFileSync(path, original);
      const effects = entryStub(true);
      const res = runBootstrapWithAgentsConfig(entryInput(env, effects, true));
      assert.equal(res.report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
      assert.equal(readFileSync(path, "utf8"), original);
      assert.ok(effects.disclosures.some((d) => /unparseable/i.test(d)));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it(".jsonc-only via the entry skips with the unsupported disclosure; nothing created", () => {
    const { dir, env } = scratchHome();
    try {
      mkdirSync(join(dir, "opencode"), { recursive: true });
      const jsoncPath = join(dir, "opencode", "opencode.jsonc");
      writeFileSync(jsoncPath, "{}\n");
      const effects = entryStub(true);
      const res = runBootstrapWithAgentsConfig(entryInput(env, effects, true));
      assert.equal(res.jsoncOnly, true);
      assert.ok(res.bindingDisclosures.some((d) => d.includes("jsonc")));
      assert.equal(res.report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
      assert.equal(existsSync(configPathFor(dir)), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install DEDUPE (Horowitz finding 2): create disclosure appears exactly once", () => {
  it("missing-file create reports the create string once, not twice", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      const target = "opencode.json missing: Dispatch agents created (setup-authorized create)";
      assert.equal(out.result, "ok");
      assert.equal(out.wrote, true);
      assert.equal(out.disclosures.filter((d) => d === target).length, 1);
      assert.equal(out.disclosures.filter((d) => d.includes("Dispatch agents created")).length, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("pure merge is the single owner: mergeAgentsIntoConfig(undefined) also reports it once", () => {
    const target = "opencode.json missing: Dispatch agents created (setup-authorized create)";
    const out = mergeAgentsIntoConfig(undefined);
    assert.equal(out.disclosures.filter((d) => d === target).length, 1);
  });
});

describe("config-install PRESET (dispatch-hmq): installer-applied model pins", () => {
  it("preset personal creates the config with the exact four model fields", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(out.result, "ok");
      assert.equal(out.wrote, true);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      assert.equal(agents["dispatcher"]["model"], "opencode-go/glm-5.3-flash#max");
      assert.equal(agents["writer"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
      assert.equal(agents["seeker"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
      assert.equal(agents["expert"]["model"], "opencode-go/deepseek-v4.1-flash#max");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset none (default) writes zero model keys — current behavior unchanged", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.result, "ok");
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
        assert.equal("model" in agents[seat], false);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset work writes the Copilot strings per agent", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "work" });
      assert.equal(out.result, "ok");
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      assert.equal(agents["dispatcher"]["model"], "Astra (xhigh)");
      assert.equal(agents["expert"]["model"], "Astra (xhigh)");
      assert.equal(agents["writer"]["model"], "Luna (max)");
      assert.equal(agents["seeker"]["model"], "Luna (max)");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("a pre-existing user model key survives the preset merge untouched", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(seed.wrote, true);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      agents["dispatcher"]["model"] = "user/pinned-model";
      writeFileSync(path, JSON.stringify(parsed));
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(out.wrote, true);
      const after = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const afterAgents = after["agents"] as Record<string, Record<string, unknown>>;
      assert.equal(afterAgents["dispatcher"]["model"], "user/pinned-model");
      assert.equal(afterAgents["writer"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
      assert.equal(afterAgents["seeker"]["model"], "opencode-go/muse-spark-1.3-contributor#xhigh");
      assert.equal(afterAgents["expert"]["model"], "opencode-go/deepseek-v4.1-flash#max");
      assert.ok(out.skipped.includes("agents.dispatcher.model"));
      assert.ok(out.disclosures.some((d) => d.includes("agents.dispatcher.model")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset merge adds models to a live-shaped config without touching other keys", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(seed.wrote, true);
      const before = readFileSync(path, "utf8");
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(out.wrote, true);
      const parsedBefore = JSON.parse(before) as Record<string, unknown>;
      const parsedAfter = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const beforeAgents = parsedBefore["agents"] as Record<string, Record<string, unknown>>;
      const afterAgents = parsedAfter["agents"] as Record<string, Record<string, unknown>>;
      for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
        const { model: _b, ...restBefore } = beforeAgents[seat];
        const { model: _a, ...restAfter } = afterAgents[seat];
        assert.deepEqual(restAfter, restBefore);
        void _a;
        void _b;
      }
      assert.deepEqual(afterAgents["build"], beforeAgents["build"]);
      assert.equal(parsedAfter["default_agent"], parsedBefore["default_agent"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset personal rerun is idempotent: no write, no new backup", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const first = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(first.wrote, true);
      const bytes = readFileSync(path, "utf8");
      const second = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(second.result, "ok");
      assert.equal(second.wrote, false);
      assert.equal(second.backupPath, null);
      assert.equal(readFileSync(path, "utf8"), bytes);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset personal skips the whole key when non-model content diverges (user prompt edit wins, model NOT injected)", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(seed.wrote, true);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      agents["writer"]["prompt"] = "user-edited prompt";
      writeFileSync(path, JSON.stringify(parsed));
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(out.result, "ok");
      const after = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const afterAgents = after["agents"] as Record<string, Record<string, unknown>>;
      assert.equal(afterAgents["writer"]["prompt"], "user-edited prompt");
      assert.equal("model" in afterAgents["writer"], false);
      assert.equal(afterAgents["dispatcher"]["model"], "opencode-go/glm-5.3-flash#max");
      assert.ok(out.skipped.includes("agents.writer"));
      assert.ok(out.disclosures.some((d) => d.includes("agents.writer")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("preset personal keeps a user model already equal to the preset value: present, no skip, no duplicate write", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(seed.wrote, true);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      agents["dispatcher"]["model"] = "opencode-go/glm-5.3-flash#max";
      writeFileSync(path, JSON.stringify(parsed));
      const out = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(out.result, "ok");
      const after = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const afterAgents = after["agents"] as Record<string, Record<string, unknown>>;
      assert.equal(afterAgents["dispatcher"]["model"], "opencode-go/glm-5.3-flash#max");
      assert.ok(!out.skipped.includes("agents.dispatcher"));
      assert.ok(!out.skipped.includes("agents.dispatcher.model"));
      assert.ok(!out.disclosures.some((d) => d.includes("agents.dispatcher.model")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("config-install PRESET THREADING (dispatch-8iv): one source, both consumers", () => {
  it("same preset on both sites agrees: a personal-pinned config assesses present and the effect is a no-op", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(seed.wrote, true);
      // Signals site sees the same preset: fully merged reads as present.
      const signals = agentsSignalsForLoad(loadAgentsEntry(path), "personal");
      assert.equal(signals.agentsEntry, "present");
      assert.equal(signals.agentsConfigPresent, true);
      assert.equal(signals.agentsConfigParseable, true);
      // Effect site sees the same preset: idempotent, no write, no skip.
      const second = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(second.result, "ok");
      assert.equal(second.wrote, false);
      assert.deepEqual(second.skipped, []);
      // The effect constructor threads the same preset: no-op ok, no disclosures of divergence.
      const disclosures: string[] = [];
      const effect = makeMergeAgentsConfigEffect({
        configPath: path,
        jsoncOnly: false,
        disclose: (m: string) => { disclosures.push(m); },
        preset: "personal",
      });
      assert.equal(effect(), "ok");
      assert.ok(!disclosures.some((d) => d.includes("agents.dispatcher")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("mismatched preset diverges: the same pinned config assesses modified under the default preset", () => {
    const { dir } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(seed.wrote, true);
      // Default (none) read of a pinned config: model pins look like divergence.
      const signals = agentsSignalsForLoad(loadAgentsEntry(path));
      assert.equal(signals.agentsEntry, "modified");
      // Explicit none matches the omitted default.
      const explicit = agentsSignalsForLoad(loadAgentsEntry(path), "none");
      assert.deepEqual(explicit, signals);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("runBootstrapWithAgentsConfig threads one preset to both sites: pinned rerun skips, default rerun prompts", () => {
    const { dir, env } = scratchHome();
    try {
      const path = configPathFor(dir);
      const seed = installAgentsConfig({ configPath: path, authorized: true, preset: "personal" });
      assert.equal(seed.wrote, true);
      // Same preset on the entry: signals agree with the effect, nothing to do.
      const effects = entryStub(true);
      const res = runBootstrapWithAgentsConfig({ ...entryInput(env, effects, true), preset: "personal" });
      assert.equal(res.report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-setup");
      assert.deepEqual(effects.calls, []);
      // No preset on the entry: the pinned config reads as modified, so the
      // runner takes the merge leg and discloses user-edit-wins instead of
      // skipping — the avoidable prompt this threading removes.
      const effects2 = entryStub(true);
      const res2 = runBootstrapWithAgentsConfig(entryInput(env, effects2, true));
      assert.equal(res2.report.steps.find((s) => s.step === "step4-agents")?.status, "skipped-user-edit");
      assert.ok(effects2.disclosures.some((d) => d.includes("agents.dispatcher")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("default path unchanged: omitted preset binds and merges exactly like explicit none", () => {
    const { dir, env } = scratchHome();
    try {
      const resolved = resolveConfigPath(env);
      assert.deepEqual(bindAgentsConfig(resolved), bindAgentsConfig(resolved, "none"));
      const path = configPathFor(dir);
      const out = installAgentsConfig({ configPath: path, authorized: true });
      assert.equal(out.wrote, true);
      const parsed = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
      const agents = parsed["agents"] as Record<string, Record<string, unknown>>;
      for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
        assert.equal("model" in agents[seat], false);
      }
      // Default effect writes no pins either.
      const { dir: d2 } = scratchHome();
      try {
        const path2 = configPathFor(d2);
        const disclosures: string[] = [];
        const effect = makeMergeAgentsConfigEffect({
          configPath: path2,
          jsoncOnly: false,
          disclose: (m: string) => { disclosures.push(m); },
        });
        assert.equal(effect(), "ok");
        const parsed2 = JSON.parse(readFileSync(path2, "utf8")) as Record<string, unknown>;
        const agents2 = parsed2["agents"] as Record<string, Record<string, unknown>>;
        for (const seat of ["dispatcher", "writer", "seeker", "expert"]) {
          assert.equal("model" in agents2[seat], false);
        }
      } finally {
        rmSync(d2, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
