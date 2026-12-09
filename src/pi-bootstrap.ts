// Pi bridge F9 bootstrap wiring (tgo-88fa work item 3): real filesystem
// signals + effects for src/bootstrap's pure runBootstrap.
//
// Section-7 choices (downstream-owned per docs/features/bootstrap-init.md):
// marker strings, the settings entry shape, gitignore lines, and block text
// are pinned here, not in the spec module. Two deliberate deferrals:
//   - installBd/upgradeBd never execute an installer: provisionBd refuses
//     without a checksum-verified path, so a missing/below-floor bd fails
//     the step visibly (park path) instead of improvising a command.
//   - bdSetupAdvice appends the advice block only; invoking `bd setup`
//     (interactive tool wiring) is deferred — recorded in GAPS.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_KILL_SWITCHES,
  SETUP_RETRY_CAP,
  evaluateTrigger,
  freshFailures,
  runBootstrap,
  type BootstrapEffects,
  type BootstrapReport,
  type ProjectSignals,
  type StepId,
} from "./bootstrap/index.js";
import { THIN_ALWAYS_ON_LAYER } from "./prompt.js";

/** Step-4 plugin block markers: own namespace, never read by step 3. */
export const PLUGIN_BEGIN = "<!-- DISPATCH-PLUGIN-BEGIN -->";
export const PLUGIN_END = "<!-- DISPATCH-PLUGIN-END -->";
/** Step-3 advice block markers: separate namespace, never read by step 4. */
export const ADVICE_BEGIN = "<!-- DISPATCH-BEADS-BEGIN -->";
export const ADVICE_END = "<!-- DISPATCH-BEADS-END -->";
/** Stable content line each block check keys on (provenance/date excluded). */
export const PLUGIN_STABLE_LINE = THIN_ALWAYS_ON_LAYER;
export const ADVICE_STABLE_LINE = "Track project work in beads (`bd`): file issues before coding, claim before editing.";

/** Dispatcher thinking-level pin (F7 PIN-07, tgo-88fa probe fix): Pi resolves
 * per-model levels from settings `modelThinkingLevels["provider/model"]`
 * before the global default (model-resolver order). The key below matches the
 * live-observed user default (provider opencode-go, model glm-5.3-flash) and
 * the PIN-RECORD 10.2 floor (low/high/max, default max). Merge-only, never
 * clobber: a user-set entry for this model always wins. */
export const DISPATCHER_THINKING_MODEL_KEY = "opencode-go/glm-5.3-flash";
export const DISPATCHER_THINKING_LEVEL = "max";
/** Personal-path per-model thinking pins (tgo-88fa second probe fix): one
 * entry per seat model on the live preset, each merge-only never-clobber.
 * Keys are live-evidenced provider/model pairs (the dispatcher key is
 * session-observed; spark/mimo resolve under opencode-go in the live catalog
 * cache, ids only, 2026-10-08). Levels per PIN-RECORD 10.2: glm max (the
 * 10.2 floor low/high/max, default max; catalog max supported); spark xhigh
 * (xhigh-cap CONFIRMED, max REFUTED — never max); mimo high = the
 * enabled-state (no graded effort: low/medium/high enabled-indistinguishable
 * per the SCHED-08 map, xhigh/max unsupported — "highest-available" is NOT
 * pinned, an invalid level would clamp to off downstream). Work-path models
 * stay unpinned: no provider string is evidenced in-repo (F7-MP-10). */
export interface ThinkingPin {
  key: string;
  level: string;
}
export const PERSONAL_THINKING_PINS: ThinkingPin[] = [
  { key: DISPATCHER_THINKING_MODEL_KEY, level: DISPATCHER_THINKING_LEVEL },
  { key: "opencode-go/muse-spark-1.3-contributor", level: "xhigh" },
  { key: "opencode-go/mimo-v2.6-pro", level: "high" },
];
const GITIGNORE_MARKER = "# Added by dispatch bootstrap (F9-BS-06): local-only runtime state";
const GITIGNORE_LINES = [GITIGNORE_MARKER, ".pi/dispatch-bootstrap.json"];
const STATE_FILE = join(".pi", "dispatch-bootstrap.json");
const SETTINGS_FILE = join(".pi", "settings.json");
const AGENTS_FILE = "AGENTS.md";

/** Shell runner seam: tests inject fakes; the bridge uses spawnSync. */
export interface BootstrapRunner {
  gitRepoPresent(cwd: string): boolean;
  nestedInsideRepo(cwd: string): boolean;
  gitInit(cwd: string): boolean;
  bdVersion(): string | null;
  doltVersion(): string | null;
  bdInit(cwd: string): boolean;
}

function sh(cmd: string, args: string[], cwd: string): { ok: boolean; out: string } {
  try {
    const r = spawnSync(cmd, args, { cwd, encoding: "utf-8", timeout: 15000 });
    return { ok: r.status === 0, out: String(r.stdout ?? "") };
  } catch {
    return { ok: false, out: "" };
  }
}

function firstSemver(out: string): string | null {
  const m = out.match(/\d+\.\d+\.\d+/);
  return m === null ? null : m[0];
}

export const realRunner: BootstrapRunner = {
  gitRepoPresent(cwd) {
    return sh("git", ["rev-parse", "--git-dir"], cwd).ok;
  },
  nestedInsideRepo(cwd) {
    const r = sh("git", ["rev-parse", "--show-superproject-working-tree"], cwd);
    return r.ok && r.out.trim().length > 0;
  },
  gitInit(cwd) {
    // No commit, no push ever: init only; the effects surface has no commit path.
    return sh("git", ["init"], cwd).ok;
  },
  bdVersion() {
    return firstSemver(sh("bd", ["--version"], process.cwd()).out);
  },
  doltVersion() {
    // `dolt --version` is rejected (unknown option); `dolt version` prints it.
    return firstSemver(sh("dolt", ["version"], process.cwd()).out);
  },
  bdInit(cwd) {
    return sh("bd", ["init"], cwd).ok;
  },
};

function readText(path: string): string | null {
  try {
    return readFileSync(path, "utf-8");
  } catch {
    return null;
  }
}

type BlockState = "absent" | "present" | "modified" | "deleted";

/** Classify one delimited block: corrupt (half markers) is shared-file health. */
export function classifyBlock(text: string | null, begin: string, end: string, stableLine: string): {
  state: BlockState;
  corrupt: boolean;
} {
  if (text === null) return { state: "absent", corrupt: false };
  const hasBegin = text.includes(begin);
  const hasEnd = text.includes(end);
  if (hasBegin !== hasEnd) return { state: "absent", corrupt: true };
  if (!hasBegin) return { state: "absent", corrupt: false };
  return { state: text.includes(stableLine) ? "present" : "modified", corrupt: false };
}

/** Absolute package root of the running bridge: the settings entry value. */
export function bridgePackageRoot(): string {
  try {
    // dist/pi-bootstrap.js -> dist -> package root.
    return dirname(dirname(fileURLToPath(import.meta.url)));
  } catch {
    return "dispatch";
  }
}

export function settingsEntryPresent(settingsText: string | null, packageRef: string): boolean {
  if (settingsText === null) return false;
  try {
    const parsed: unknown = JSON.parse(settingsText);
    if (typeof parsed !== "object" || parsed === null) return false;
    const pkgs = (parsed as { packages?: unknown }).packages;
    if (!Array.isArray(pkgs)) return false;
    return pkgs.some((p) => p === packageRef || (typeof p === "string" && p.endsWith("/dispatch")));
  } catch {
    return false;
  }
}

export interface CollectedSignals {
  signals: ProjectSignals;
  packageRef: string;
}

/** Read the five needsSetup signals off the real project root. */
export function collectProjectSignals(cwd: string, runner: BootstrapRunner, packageRef: string): CollectedSignals {
  const settingsText = readText(join(cwd, SETTINGS_FILE));
  let settingsParseable = false;
  if (settingsText !== null) {
    try {
      JSON.parse(settingsText);
      settingsParseable = true;
    } catch {
      settingsParseable = false;
    }
  }
  const beadsPath = join(cwd, ".beads");
  const beadsPresent = existsSync(beadsPath);
  let beadsEmpty = true;
  if (beadsPresent) {
    try {
      beadsEmpty = readdirSync(beadsPath).length === 0;
    } catch {
      beadsEmpty = true;
    }
  }
  const bdVersion = runner.bdVersion();
  const doltVersion = runner.doltVersion();
  const bdInstalled = bdVersion !== null;
  const agentsText = readText(join(cwd, AGENTS_FILE));
  const plugin = classifyBlock(agentsText, PLUGIN_BEGIN, PLUGIN_END, PLUGIN_STABLE_LINE);
  const advice = classifyBlock(agentsText, ADVICE_BEGIN, ADVICE_END, ADVICE_STABLE_LINE);
  const gitignoreText = readText(join(cwd, ".gitignore"));
  const gitignoreEntry = gitignoreText !== null && gitignoreText.includes(GITIGNORE_MARKER) ? "present" as const : "absent" as const;
  const signals: ProjectSignals = {
    gitRepoPresent: runner.gitRepoPresent(cwd),
    nestedInsideRepo: runner.nestedInsideRepo(cwd),
    piSettingsPresent: settingsText !== null,
    piSettingsParseable: settingsParseable,
    beadsPresent,
    beadsEmpty,
    bdInstalled,
    bdVersion,
    doltVersion,
    bdUpgradeRefused: false,
    pluginBlock: plugin.state,
    adviceBlock: advice.state,
    settingsEntry: settingsEntryPresent(settingsText, packageRef) ? "present" : "absent",
    gitignoreEntry,
    markersCorrupt: plugin.corrupt || advice.corrupt,
  };
  return { signals, packageRef };
}

function pluginBlockText(version: string, today: string): string {
  return (
    `${PLUGIN_BEGIN}\n` +
    `# Dispatch plugin layer (managed by the dispatch bootstrap; content outside this block is never touched)\n` +
    `\n` +
    `> ${PLUGIN_STABLE_LINE}\n` +
    `\n` +
    `Provenance: dispatch ${version} ${today}. Seat prompt core, permission gate, and budgeted prompt assembly ship with the plugin.\n` +
    `\n` +
    `Pointers: plugin docs live under docs/features/ in the dispatch package (agent-roles, permissions, bootstrap-init, writing-style, retrieval-discipline).\n` +
    `Dispatcher runbook: the dispatcher has no shell. Beads reads go through the typed read tools (beads_show/list/ready/blocked/search/memories, seat-granted). Beads mutations go through dispatch_bead: authorize, completion declaration (open blockers need a covering acceptance), execute through the verify-then-mutate chain, confirm the operation ledger; with the runtime unbound it authorizes and begins only, and the writer executes bd under the recorded operation. bd close --reason strings are screened by the shell policy as part of the command argv: keep reasons in prose, never quote commands or tool names that collide with the deny lists. Files outside the session's working directory are out of scope for every seat: approvals cannot extend the scope; only dispatcher-or-user authority may relocate a session (specialist seats cannot rebind their own boundary). Dispatch seats do not use Code Mode execute; the dispatcher and expert seats fetch only through dispatch_retrieve (list-only); the seeker keeps its full fetch lane and the writer its approved lane.\n` +
    `${PLUGIN_END}\n`
  );
}

function adviceBlockText(): string {
  return (
    `${ADVICE_BEGIN}\n` +
    `# Beads workflow advice (managed by the dispatch bootstrap step 3; separate markers from the plugin block)\n` +
    `\n` +
    `> ${ADVICE_STABLE_LINE}\n` +
    `\n` +
    `Useful reads: \`bd ready\` for unblocked work, \`bd show <id>\` for detail. Never invent issue state; read it with \`bd\`. Beads mutations are dispatcher-only through dispatch_bead; no seat runs \`bd close\` itself.\n` +
    `${ADVICE_END}\n`
  );
}

function appendBlock(cwd: string, block: string): boolean {
  try {
    const path = join(cwd, AGENTS_FILE);
    const cur = readText(path);
    const sep = cur === null || cur.length === 0 || cur.endsWith("\n") ? "" : "\n";
    writeFileSync(path, `${cur ?? ""}${sep}\n${block}`, "utf-8");
    return true;
  } catch {
    return false;
  }
}

export function readBridgeVersion(): string {
  try {
    const pkg = readText(join(bridgePackageRoot(), "package.json"));
    if (pkg === null) return "0.0.0";
    const parsed: unknown = JSON.parse(pkg);
    const v = (parsed as { version?: unknown }).version;
    return typeof v === "string" ? v : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

export interface FsEffectsOptions {
  cwd: string;
  runner: BootstrapRunner;
  packageRef: string;
  today: string;
  version: string;
  disclose: (message: string) => void;
  ask: (message: string) => boolean;
}

/** Real BootstrapEffects over the project root. */
export function createFsEffects(o: FsEffectsOptions): BootstrapEffects {
  return {
    gitInit() {
      return o.runner.gitInit(o.cwd) ? "ok" : "failed";
    },
    appendGitignore() {
      try {
        const path = join(o.cwd, ".gitignore");
        const cur = readText(path) ?? "";
        if (cur.includes(GITIGNORE_MARKER)) return "ok";
        const sep = cur.length === 0 || cur.endsWith("\n") ? "" : "\n";
        writeFileSync(path, `${cur}${sep}\n${GITIGNORE_LINES.join("\n")}\n`, "utf-8");
        return "ok";
      } catch {
        return "failed";
      }
    },
    mergeSettings() {
      // Create-or-merge: user keys never clobbered; the packages entry
      // appends, and each personal-path thinking pin lands only when the
      // user holds no entry for that model (tgo-88fa probe fix: the
      // statusline showed "high" against the F7 max pin; second fix pins
      // every personal seat model, not the dispatcher alone).
      try {
        const path = join(o.cwd, SETTINGS_FILE);
        mkdirSync(join(o.cwd, ".pi"), { recursive: true });
        const cur = readText(path);
        let parsed: Record<string, unknown> = {};
        if (cur !== null) {
          const p: unknown = JSON.parse(cur);
          if (typeof p !== "object" || p === null || Array.isArray(p)) return "failed";
          parsed = p as Record<string, unknown>;
        }
        const pkgs = Array.isArray(parsed["packages"]) ? (parsed["packages"] as unknown[]) : [];
        if (!pkgs.some((p) => p === o.packageRef)) pkgs.push(o.packageRef);
        parsed["packages"] = pkgs;
        const levels = parsed["modelThinkingLevels"];
        if (levels === undefined) {
          parsed["modelThinkingLevels"] = Object.fromEntries(PERSONAL_THINKING_PINS.map((pin) => [pin.key, pin.level]));
        } else if (typeof levels === "object" && levels !== null && !Array.isArray(levels)) {
          const table = levels as Record<string, unknown>;
          for (const pin of PERSONAL_THINKING_PINS) {
            if (table[pin.key] === undefined) {
              table[pin.key] = pin.level;
            }
          }
        }
        writeFileSync(path, `${JSON.stringify(parsed, null, 2)}\n`, "utf-8");
        return "ok";
      } catch {
        return "failed";
      }
    },
    installBd() {
      // Deferred by construction: no checksum-verified installer executes
      // here, so a missing bd fails visibly into the park path (F3-SD-04a).
      o.disclose("bd not installed: automatic provisioning needs the checksum-verified installer path; manual `bd` install required");
      return "failed";
    },
    bdInit() {
      return o.runner.bdInit(o.cwd) ? "ok" : "failed";
    },
    bdSetupAdvice() {
      // `bd setup` CLI wiring deferred; the advice block is the v1 surface.
      return appendBlock(o.cwd, adviceBlockText()) ? "ok" : "failed";
    },
    appendPluginBlock() {
      return appendBlock(o.cwd, pluginBlockText(o.version, o.today)) ? "ok" : "failed";
    },
    upgradeBd() {
      o.disclose("below-floor bd/dolt: verified upgrade not attempted by the bridge; manual upgrade required");
      return "failed";
    },
    disclose(m) {
      o.disclose(m);
    },
    ask(m) {
      return o.ask(m);
    },
  };
}

/** Parked steps persisted in the bootstrap state file (F9-BS-14
 * visibility): steps whose failure count reached the retry cap. The
 * session_start load surfaces these as load-time warnings (the probe's
 * silent-park defect: the AGENTS-present plus .beads-absent split with no
 * notice). Missing, corrupt, or below-cap state reads as none — never
 * throws. */
export function readBootstrapParks(cwd: string): Array<{ step: StepId; failures: number; reason: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(cwd, STATE_FILE), "utf-8"));
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null) return [];
  const saved = (parsed as { failures?: unknown }).failures;
  if (typeof saved !== "object" || saved === null) return [];
  const out: Array<{ step: StepId; failures: number; reason: string }> = [];
  for (const step of ["step1-git", "step2-settings", "step3-beads", "step4-agents"] as StepId[]) {
    const n = (saved as Record<string, unknown>)[step];
    if (typeof n === "number" && n >= SETUP_RETRY_CAP) {
      out.push({ step, failures: n, reason: "parked failure persists; no re-attempt requested" });
    }
  }
  return out;
}

export interface BootstrapRequest {
  cwd: string;
  /** First real prose: before_agent_start's event.prompt. */
  prompt: string;
  isPrimarySession: boolean;
  runner: BootstrapRunner;
  packageRef: string;
  today: string;
  version: string;
  disclose: (message: string) => void;
  ask: (message: string) => boolean;
}

/**
 * F9 trigger + run for one session turn. Returns null on every bail path
 * (non-primary, slash input, disabled, recheck): the caller retries on the
 * next turn until the first real prose fires once.
 */
export function maybeBootstrap(req: BootstrapRequest): BootstrapReport | null {
  const verdict = evaluateTrigger({
    input: req.prompt,
    isPrimarySession: req.isPrimarySession,
    isRecheckPath: false,
    setupEnabled: DEFAULT_KILL_SWITCHES.setupEnabled,
  });
  if (verdict !== "fire") return null;
  const statePath = join(req.cwd, STATE_FILE);
  const firstPass = !existsSync(statePath);
  let failures = freshFailures();
  if (!firstPass) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(statePath, "utf-8"));
      const saved = (parsed as { failures?: Record<StepId, number> }).failures;
      if (saved !== undefined) {
        for (const k of Object.keys(failures) as StepId[]) {
          if (typeof saved[k] === "number") failures[k] = saved[k];
        }
      }
    } catch {
      failures = freshFailures();
    }
  }
  const { signals } = collectProjectSignals(req.cwd, req.runner, req.packageRef);
  const report = runBootstrap({
    signals,
    kill: DEFAULT_KILL_SWITCHES,
    firstPass,
    failures,
    reattemptParked: false,
    effects: createFsEffects({
      cwd: req.cwd,
      runner: req.runner,
      packageRef: req.packageRef,
      today: req.today,
      version: req.version,
      disclose: req.disclose,
      ask: req.ask,
    }),
  });
  try {
    mkdirSync(join(req.cwd, ".pi"), { recursive: true });
    writeFileSync(statePath, `${JSON.stringify({ version: 1, failures }, null, 2)}\n`, "utf-8");
  } catch {
    // Harmless: retry accounting best-effort; the run already reported.
  }
  return report;
}
