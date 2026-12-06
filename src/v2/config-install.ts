// dispatch-vis follow-up: F9 step4-agents file-I/O binding.
//
// Authority: docs/v2-migration/PILOT-FINDINGS.md finding #1 (V2 plugins
// cannot add agents — `ctx.agent.transform` has no `add`; the product
// install/bootstrap must write config-level `agents` + `default_agent`) +
// docs/features/bootstrap-init.md F9-BS-10 ("the user's edit WINS; disclose
// divergence from the shipped version. Never overwrite a user edit") +
// F9-BS-04 (first pass appends only-when-absent; idempotent rerun skips —
// zero writes) + F9-BS-07 (create-or-merge without clobbering user content).
//
// This module owns the file I/O the pure merge (`./agents.js`) never
// touches: resolve the V2 `opencode.json` path, read/parse it into the
// exact `ProjectSignals` fields the step4 runner expects, and expose the
// `mergeAgentsConfig()` effect body (backup + pure merge + atomic
// tmp+rename write). No dependency changes; no model pins; no JSONC
// rewriting (no parser — a `.jsonc`-only home discloses unsupported and
// skips). Pi-era src/ is untouched.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { assessAgentsEntry, mergeAgentsIntoConfig, type ModelPresetId } from "./agents.js";
import {
  runBootstrap,
  type BootstrapEffects,
  type BootstrapReport,
  type KillSwitches,
  type ProjectSignals,
  type StepId,
  type SurfaceResult,
  type SurfaceState,
} from "./bootstrap.js";

/** Environment subset consulted for the V2 config path (injectable for tests). */
export interface ConfigEnv {
  readonly XDG_CONFIG_HOME?: string;
  readonly HOME?: string;
}

/** Resolved V2 config locations. `jsoncOnly` is true when no `opencode.json`
 * exists but an `opencode.jsonc` does — the binding must then disclose
 * unsupported and skip (never rewrite JSONC without a parser). */
export interface ResolvedConfig {
  readonly configDir: string;
  readonly configPath: string;
  readonly jsoncPath: string;
  readonly jsonExists: boolean;
  readonly jsoncExists: boolean;
  readonly jsoncOnly: boolean;
}

/**
 * The V2 config path from `XDG_CONFIG_HOME`/`HOME`: `<base>/opencode/`
 * (`opencode/opencode.json`). An empty `XDG_CONFIG_HOME` falls through to
 * `HOME/.config`; with neither set, the OS home directory applies.
 */
export function resolveConfigPath(env?: ConfigEnv): ResolvedConfig {
  const xdg = env?.XDG_CONFIG_HOME;
  const home = env?.HOME;
  const base =
    xdg !== undefined && xdg !== ""
      ? xdg
      : home !== undefined && home !== ""
        ? join(home, ".config")
        : join(homedir(), ".config");
  const configDir = join(base, "opencode");
  const configPath = join(configDir, "opencode.json");
  const jsoncPath = join(configDir, "opencode.jsonc");
  const jsonExists = existsSync(configPath);
  const jsoncExists = existsSync(jsoncPath);
  return { configDir, configPath, jsoncPath, jsonExists, jsoncExists, jsoncOnly: !jsonExists && jsoncExists };
}

/** Read outcome for a target `opencode.json`: missing file, unparseable
 * content (never clobbered — the installer refuses the write), or parsed
 * content ready for the pure merge. A non-ENOENT read error reads as
 * unparseable (disclose and stand down, never crash the pass). */
export type AgentsConfigLoad =
  | { readonly status: "absent" }
  | { readonly status: "unparseable"; readonly reason: string }
  | { readonly status: "parsed"; readonly parsed: unknown };

export function loadAgentsEntry(configPath: string): AgentsConfigLoad {
  let raw: string;
  try {
    raw = readFileSync(configPath, "utf8");
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "ENOENT") return { status: "absent" };
    return { status: "unparseable", reason: `opencode.json unreadable (${code ?? "read error"}): agents merge refused; user content never overwritten` };
  }
  try {
    return { status: "parsed", parsed: JSON.parse(raw) as unknown };
  } catch {
    return { status: "unparseable", reason: "opencode.json unparseable: agents merge refused; user content never overwritten" };
  }
}

/** The exact step4 signal fields the bootstrap runner expects. */
export interface AgentsConfigSignals {
  readonly agentsEntry: SurfaceState;
  readonly agentsConfigPresent: boolean;
  readonly agentsConfigParseable: boolean;
}

export function agentsSignalsForLoad(load: AgentsConfigLoad, preset: ModelPresetId = "none"): AgentsConfigSignals {
  if (load.status === "absent") return { agentsEntry: "absent", agentsConfigPresent: false, agentsConfigParseable: true };
  if (load.status === "unparseable") {
    return { agentsEntry: "modified", agentsConfigPresent: true, agentsConfigParseable: false };
  }
  return {
    agentsEntry: assessAgentsEntry(load.parsed, preset),
    agentsConfigPresent: true,
    agentsConfigParseable: true,
  };
}

/** Full binding for one resolved config: the runner signals plus the
 * caller-facing disclosures (precise cause — e.g. `.jsonc`-only — that the
 * runner's generic disclosure does not carry). */
export interface AgentsConfigBinding extends AgentsConfigSignals {
  readonly configPath: string;
  readonly jsoncOnly: boolean;
  readonly disclosures: readonly string[];
}

export function bindAgentsConfig(resolved: ResolvedConfig, preset: ModelPresetId = "none"): AgentsConfigBinding {
  if (resolved.jsoncOnly) {
    return {
      configPath: resolved.configPath,
      jsoncOnly: true,
      agentsEntry: "modified",
      agentsConfigPresent: true,
      agentsConfigParseable: false,
      disclosures: [
        `opencode.jsonc-only config (${resolved.jsoncPath}): JSONC rewriting is unsupported without a parser; user edit wins, skipped — no opencode.json created alongside it`,
      ],
    };
  }
  const load = loadAgentsEntry(resolved.configPath);
  const signals = agentsSignalsForLoad(load, preset);
  return {
    configPath: resolved.configPath,
    jsoncOnly: false,
    ...signals,
    disclosures: load.status === "unparseable" ? [load.reason] : [],
  };
}

export interface InstallAgentsConfigInput {
  readonly configPath: string;
  /** Model preset applied to the generated agents (F7 assignment slice,
   * user decision 2026-12-05). `none` (default) writes no `model` keys —
   * current behavior, graceful for non-Go users. `personal`/`work` write
   * the preset `model` field per agent; a pre-existing user `model` key is
   * user-owned and preserved (F7-MP-09). */
  readonly preset?: ModelPresetId;
  /** Fail-closed second check: the step4 runner is the authorization gate
   * (first pass, or disclose-and-ask yes on a later pass) and always binds
   * `authorized: true`. `false` assesses nothing and writes nothing. */
  readonly authorized: boolean;
  /** Set by `bindAgentsConfig` when only `opencode.jsonc` exists: refuse
   * (user-edit-wins), never create a sibling `opencode.json`. */
  readonly jsoncOnly?: boolean;
}

export interface InstallAgentsConfigOutcome {
  readonly result: SurfaceResult;
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
  readonly disclosures: readonly string[];
  /** Fixed `.bak` beside the config, written only when an existing file was
   * about to change. `null` on create (nothing to back up) and on no-op. */
  readonly backupPath: string | null;
  readonly wrote: boolean;
}

/**
 * The `mergeAgentsConfig()` effect body: back up, pure-merge, atomic write.
 * Missing file reads as `{}` (creation is caller-authorized per F9-BS-04 —
 * the runner only invokes this effect on the authorized pass). Unparseable
 * content, a `.jsonc`-only home, and a non-object root refuse with
 * user-edit-wins; the existing file stays byte-identical. Conflicting
 * user-owned `dispatcher`/`default_agent`/`build` keys (and, under a
 * preset, a pre-existing user `model` key per F7-MP-09) are disclosed and
 * skipped inside the merge (F9-BS-10) while missing Dispatch keys still
 * merge. Model pins land only via the caller-supplied `preset` (`none`
 * default = no `model` keys); the binding never invents a pin.
 * Filesystem failures return `failed` (single failure-accounting
 * point in the runner parks at 3) and never leave a half-written config:
 * the write goes to a same-directory tmp file + rename, with best-effort
 * tmp cleanup on failure.
 */
export function installAgentsConfig(input: InstallAgentsConfigInput): InstallAgentsConfigOutcome {
  const none = (result: SurfaceResult, disclosures: readonly string[]): InstallAgentsConfigOutcome => ({
    result,
    applied: [],
    skipped: [],
    disclosures,
    backupPath: null,
    wrote: false,
  });
  if (!input.authorized) {
    return none("user-edit-wins", ["agents config install not authorized on this pass: no write; disclose-and-ask owns the later pass"]);
  }
  if (input.jsoncOnly === true) {
    return none("user-edit-wins", [
      "opencode.jsonc-only config: JSONC rewriting is unsupported without a parser; user edit wins, skipped",
    ]);
  }
  const load = loadAgentsEntry(input.configPath);
  if (load.status === "unparseable") {
    return none("user-edit-wins", [load.reason]);
  }
  const existed = load.status === "parsed";
  const existing: unknown = load.status === "parsed" ? load.parsed : undefined;
  const out = mergeAgentsIntoConfig(existing, input.preset ?? "none");
  if (!out.changed) {
    if (out.skipped.length > 0) {
      return {
        result: "user-edit-wins",
        applied: [],
        skipped: out.skipped,
        disclosures: out.disclosures,
        backupPath: null,
        wrote: false,
      };
    }
    return {
      result: "ok",
      applied: [],
      skipped: [],
      disclosures: ["agents config already merged: no write"],
      backupPath: null,
      wrote: false,
    };
  }
  let backupPath: string | null = null;
  if (existed) {
    backupPath = `${input.configPath}.bak`;
    try {
      copyFileSync(input.configPath, backupPath);
    } catch (err) {
      return none("failed", [`agents config backup failed (${String(err)}): no write attempted`]);
    }
  }
  const serialized = `${JSON.stringify(out.merged, null, 2)}\n`;
  const tmpPath = `${input.configPath}.tmp-${process.pid}`;
  try {
    mkdirSync(dirname(input.configPath), { recursive: true });
    writeFileSync(tmpPath, serialized, "utf8");
    renameSync(tmpPath, input.configPath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Best-effort tmp cleanup; the rename never ran, so the config is intact.
    }
    return {
      result: "failed",
      applied: [],
      skipped: [],
      disclosures: [`agents config write failed (${String(err)}): previous content intact`],
      backupPath,
      wrote: false,
    };
  }
  return {
    result: "ok",
    applied: out.applied,
    skipped: out.skipped,
    // Single create disclosure: `mergeAgentsIntoConfig(undefined)` already
    // returns "opencode.json missing: Dispatch agents created
    // (setup-authorized create)" for the missing-file case — never prepend
    // a second copy here (one precise disclosure per cause).
    disclosures: [...out.disclosures],
    backupPath,
    wrote: true,
  };
}

/** Build the exact `mergeAgentsConfig()` effect the step4 runner expects:
 * authorized (the runner is the gate), JSONC-aware, disclosures forwarded
 * to the runner's disclose surface. Unexpected throws map to `failed` so
 * the runner's single failure-accounting point still applies. */
export function makeMergeAgentsConfigEffect(binding: {
  readonly configPath: string;
  readonly jsoncOnly: boolean;
  readonly disclose: (message: string) => void;
  readonly preset?: ModelPresetId;
}): () => SurfaceResult {
  return () => {
    let outcome: InstallAgentsConfigOutcome;
    try {
      outcome = installAgentsConfig({ configPath: binding.configPath, authorized: true, jsoncOnly: binding.jsoncOnly, preset: binding.preset ?? "none" });
    } catch (err) {
      binding.disclose(`agents config install threw (${String(err)}): previous content intact`);
      return "failed";
    }
    for (const d of outcome.disclosures) binding.disclose(d);
    return outcome.result;
  };
}

/** Caller-owned setup surfaces (everything except the agents file I/O this
 * module binds). The macOS setup/installer caller supplies these; this
 * entry fills only the agents signals + effect. */
export type BaseProjectSignals = Omit<ProjectSignals, "agentsEntry" | "agentsConfigPresent" | "agentsConfigParseable">;
export type BaseBootstrapEffects = Omit<BootstrapEffects, "mergeAgentsConfig">;

export interface AgentsSetupInput {
  readonly baseSignals: BaseProjectSignals;
  readonly baseEffects: BaseBootstrapEffects;
  readonly env?: ConfigEnv;
  /** F7 model preset threaded to BOTH bootstrap sites from this one source
   * (dispatch-8iv): the signals read (`bindAgentsConfig` →
   * `agentsSignalsForLoad` → `assessAgentsEntry`) and the merge effect
   * (`makeMergeAgentsConfigEffect` → `installAgentsConfig`). `none`
   * (default) writes no `model` keys — current behavior, unchanged. */
  readonly preset?: ModelPresetId;
  readonly firstPass: boolean;
  /** Caller-persisted across re-checks; mutated in place (runner contract). */
  readonly failures: Record<StepId, number>;
  readonly reattemptParked: boolean;
  readonly kill: KillSwitches;
}

export interface AgentsSetupResult {
  readonly report: BootstrapReport;
  readonly configPath: string;
  readonly jsoncOnly: boolean;
  /** Binding disclosures (precise cause, e.g. `.jsonc`-only) the runner's
   * generic disclosure does not carry — the caller surfaces these. They
   * are intentionally NOT duplicated into `report.disclosures` (single
   * disclosure per cause; the runner records its own step disclosure).
   * The file-backed merge effect's own precise disclosures ARE forwarded
   * into `report.disclosures` by the effect; the step4 runner adds no
   * generic user-edit-wins line on top (one precise disclosure per cause). */
  readonly bindingDisclosures: readonly string[];
}

/**
 * Thin setup entry — the executable product path for the agents install.
 * Resolves the V2 config, collects the step4 agents signals, attaches the
 * file-backed `mergeAgentsConfig()` effect, and runs the bootstrap runner.
 *
 * Documented caller contract: the macOS setup/installer caller owns every
 * other surface (git, settings, beads, AGENTS.md plugin block) and supplies
 * them as `baseSignals`/`baseEffects` (including `disclose`/`ask`); this
 * entry owns ONLY the `opencode.json` agents file I/O. Proven executable
 * by `src/tests/v2-config-install.test.ts` (real fs in temp dirs, pointed
 * at via `env` — never the developer's real home).
 */
export function runBootstrapWithAgentsConfig(input: AgentsSetupInput): AgentsSetupResult {
  const preset = input.preset ?? "none";
  const resolved = resolveConfigPath(input.env);
  const binding = bindAgentsConfig(resolved, preset);
  const signals: ProjectSignals = {
    ...input.baseSignals,
    agentsEntry: binding.agentsEntry,
    agentsConfigPresent: binding.agentsConfigPresent,
    agentsConfigParseable: binding.agentsConfigParseable,
  };
  const effects: BootstrapEffects = {
    ...input.baseEffects,
    mergeAgentsConfig: makeMergeAgentsConfigEffect({
      configPath: binding.configPath,
      jsoncOnly: binding.jsoncOnly,
      disclose: input.baseEffects.disclose,
      preset,
    }),
  };
  const report = runBootstrap({
    signals,
    kill: input.kill,
    firstPass: input.firstPass,
    failures: input.failures,
    reattemptParked: input.reattemptParked,
    effects,
  });
  return { report, configPath: binding.configPath, jsoncOnly: binding.jsoncOnly, bindingDisclosures: binding.disclosures };
}

// --------------------------------- DONSETCH MCP SERVER MERGE (Stage B, dispatch-43u) --

// Installer-merge placement decision (recorded): this module (config-install.ts),
// NOT the agents-config merge path — the agents merge owns agents/default_agent
// only; the MCP server merge follows the SAME established pattern here
// (backup + pure merge + atomic tmp+rename write, existing entry user-owned
// skip-with-disclosure per F9-BS-10). F10-WR-01/02 (Option B).

/** The donsetch MCP server entry: stdio MCP (`donsetch mcp`), probe-verified
 * live (initialize -> serverInfo 4.3.3; tools web_fetch/web_search/web_crawl/
 * web_screenshot catalog-listed in 4.3.3 — absent on the installed 2.3.4,
 * which advertises exactly 3 tools). The keyless operation verified; the key rides env ONLY
 * when the caller provides it (the kernel holds booleans only per the Stage A
 * BYOK_STORAGE_DECISION — never key values). */
export interface DonsetchMcpEntry {
  readonly type: "local";
  readonly command: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

export function donsetchMcpEntry(apiKey?: string): DonsetchMcpEntry {
  if (apiKey === undefined || apiKey.length === 0) {
    return { type: "local", command: ["donsetch", "mcp"] };
  }
  // The env var name pins at probe time; written only when a key is provided.
  return { type: "local", command: ["donsetch", "mcp"], env: { DONSETCH_API_KEY: apiKey } };
}

export interface DonsetchMcpMergeOutcome {
  readonly merged: Record<string, unknown>;
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
  readonly disclosures: readonly string[];
  readonly changed: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Pure merge: add mcp.servers.donsetch when absent; an existing entry is
 * user-owned — skip with disclosure, never overwrite (F9-BS-10). Non-object
 * roots refuse with user-edit-wins. */
export function mergeDonsetchMcpIntoConfig(existing: unknown, apiKey?: string): DonsetchMcpMergeOutcome {
  const none = (disclosures: readonly string[]): DonsetchMcpMergeOutcome => ({
    merged: existing as Record<string, unknown>,
    applied: [],
    skipped: [],
    disclosures,
    changed: false,
  });
  if (!isPlainRecord(existing)) {
    return none(["opencode.json root is not an object: donsetch MCP merge refused; user content never overwritten"]);
  }
  const merged: Record<string, unknown> = { ...existing };
  const rawMcp = merged["mcp"];
  if (rawMcp === undefined) {
    merged["mcp"] = { servers: { donsetch: donsetchMcpEntry(apiKey) } };
    return {
      merged,
      applied: ["mcp.servers.donsetch"],
      skipped: [],
      disclosures: ["mcp.servers.donsetch added (donsetch MCP stdio; keyless default)"],
      changed: true,
    };
  }
  if (!isPlainRecord(rawMcp)) {
    return {
      ...none(["mcp block is not an object: donsetch MCP merge refused for the block; user content never overwritten"]),
      skipped: ["mcp"],
    };
  }
  const mcp: Record<string, unknown> = { ...rawMcp };
  const rawServers = mcp["servers"];
  if (rawServers === undefined) {
    mcp["servers"] = { donsetch: donsetchMcpEntry(apiKey) };
    merged["mcp"] = mcp;
    return {
      merged,
      applied: ["mcp.servers.donsetch"],
      skipped: [],
      disclosures: ["mcp.servers.donsetch added (donsetch MCP stdio; keyless default)"],
      changed: true,
    };
  }
  if (!isPlainRecord(rawServers)) {
    return {
      ...none(["mcp.servers is not an object: donsetch MCP merge refused; user content never overwritten"]),
      merged,
      skipped: ["mcp.servers"],
    };
  }
  const servers: Record<string, unknown> = { ...rawServers };
  if (Object.prototype.hasOwnProperty.call(servers, "donsetch")) {
    return {
      merged,
      applied: [],
      skipped: ["mcp.servers.donsetch"],
      disclosures: ["mcp.servers.donsetch differs from the generated Dispatch definition or already exists; user edit wins, kept"],
      changed: false,
    };
  }
  servers["donsetch"] = donsetchMcpEntry(apiKey);
  mcp["servers"] = servers;
  merged["mcp"] = mcp;
  return {
    merged,
    applied: ["mcp.servers.donsetch"],
    skipped: [],
    disclosures: ["mcp.servers.donsetch added (donsetch MCP stdio; keyless default)"],
    changed: true,
  };
}

export interface InstallDonsetchMcpConfigInput {
  readonly configPath: string;
  readonly authorized: boolean;
  readonly apiKey?: string;
}

/** The donsetch MCP merge effect body: backup + pure merge + atomic write.
 * Mirrors installAgentsConfig (backup .bak on existing file, tmp+rename,
 * best-effort tmp cleanup). Unparseable content refuses
 * user-edit-wins. MANUAL-ONLY (G8 — recorded): the documented install step
 * invokes this; the bootstrap never merges global MCP config on its own. */
export function installDonsetchMcpConfig(input: InstallDonsetchMcpConfigInput): InstallAgentsConfigOutcome {
  const none = (result: SurfaceResult, disclosures: readonly string[]): InstallAgentsConfigOutcome => ({
    result,
    applied: [],
    skipped: [],
    disclosures,
    backupPath: null,
    wrote: false,
  });
  if (!input.authorized) {
    return none("user-edit-wins", ["donsetch MCP install not authorized on this pass: no write"]);
  }
  const load = loadAgentsEntry(input.configPath);
  if (load.status === "unparseable") {
    return none("user-edit-wins", [load.reason]);
  }
  const existed = load.status === "parsed";
  const existing: unknown = load.status === "parsed" ? load.parsed : undefined;
  const out = mergeDonsetchMcpIntoConfig(existing ?? {}, input.apiKey);
  if (!out.changed) {
    return {
      result: out.skipped.length > 0 ? "user-edit-wins" : "ok",
      applied: [...out.applied],
      skipped: [...out.skipped],
      disclosures: [...out.disclosures, ...(!out.changed && out.skipped.length === 0 ? ["donsetch MCP already merged: no write"] : [])],
      backupPath: null,
      wrote: false,
    };
  }
  let backupPath: string | null = null;
  if (existed) {
    backupPath = `${input.configPath}.bak`;
    try {
      copyFileSync(input.configPath, backupPath);
    } catch (err) {
      return none("failed", [`donsetch MCP backup failed (${String(err)}): no write attempted`]);
    }
  }
  const serialized = `${JSON.stringify(out.merged, null, 2)}\n`;
  const tmpPath = `${input.configPath}.tmp-${process.pid}`;
  try {
    mkdirSync(dirname(input.configPath), { recursive: true });
    writeFileSync(tmpPath, serialized, "utf8");
    renameSync(tmpPath, input.configPath);
  } catch (err) {
    try {
      unlinkSync(tmpPath);
    } catch {
      // Best-effort tmp cleanup; the rename never ran, so the config is intact.
    }
    return {
      result: "failed",
      applied: [],
      skipped: [],
      disclosures: [`donsetch MCP write failed (${String(err)}): previous content intact`],
      backupPath,
      wrote: false,
    };
  }
  return {
    result: "ok",
    applied: [...out.applied],
    skipped: [...out.skipped],
    disclosures: [...out.disclosures],
    backupPath,
    wrote: true,
  };
}

// --------------------------------- DONSETCH VERSION CHECK (F10-WR-02) --

// The adapter owns version (WR-02): a SETUP-TIME check (decision recorded —
// the check lives beside the merge in this module; the kernel stays pure).
// Advisory: the MCP server still registers on mismatch/absence; tools may
// fail at call time with the verbatim records. Never silent: mismatch and
// absence disclose.

/** Pinned donsetch version (PIN-RECORD.md:291-294). */
export const PINNED_DONSETCH_VERSION = "4.3.3" as const;

export interface DonsetchVersionResult {
  readonly ok: boolean;
  readonly found: string | null;
  readonly expected: string;
  readonly disclosure: string;
}

export type DonsetchRunner = (command: string, args: readonly string[]) => { readonly status: number | null; readonly stdout: string };

function defaultDonsetchRunner(command: string, args: readonly string[]): { readonly status: number | null; readonly stdout: string } {
  const out = spawnSync(command, [...args], { encoding: "utf8" });
  return { status: out.status, stdout: typeof out.stdout === "string" ? out.stdout : "" };
}

const DONSETCH_VERSION_RE = /(\d+\.\d+\.\d+)/;

/** Setup-time donsetch version check: match proceeds; mismatch and absence
 * disclose (retrieval.donsetch.version-mismatch). Injectable runner for tests. */
export function checkDonsetchVersion(run: DonsetchRunner = defaultDonsetchRunner): DonsetchVersionResult {
  let found: string | null = null;
  try {
    const out = run("donsetch", ["--version"]);
    if (out.status === 0) {
      const match = DONSETCH_VERSION_RE.exec(out.stdout);
      if (match !== null) found = match[1] as string;
    }
  } catch {
    found = null;
  }
  if (found === null) {
    return {
      ok: false,
      found,
      expected: PINNED_DONSETCH_VERSION,
      disclosure: "retrieval.donsetch.version-mismatch {found: absent}: the donsetch binary is missing or unreadable; the MCP server still registers; tools may fail at call time with verbatim records (F10-WR-02)",
    };
  }
  if (found !== PINNED_DONSETCH_VERSION) {
    return {
      ok: false,
      found,
      expected: PINNED_DONSETCH_VERSION,
      disclosure: `retrieval.donsetch.version-mismatch {found: ${found}, expected: ${PINNED_DONSETCH_VERSION}}: version drift disclosed, never silent (F10-WR-02)`,
    };
  }
  return {
    ok: true,
    found,
    expected: PINNED_DONSETCH_VERSION,
    disclosure: `donsetch version ${found} matches the pin (F10-WR-02)`,
  };
}
