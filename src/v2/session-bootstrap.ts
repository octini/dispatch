// V2 automatic first-session bootstrap (dispatch-fvd).
//
// Authority: user decision 2026-11-18 (a fresh project gets Beads and the
// other F9 init automatically on the first primary session, with no user
// prompt) + docs/features/bootstrap-init.md (F9-BS-01 … F9-BS-14) +
// src/v2/bootstrap.ts (the already-ported F9 kernel — its rules are not
// re-decided here) + src/pi-bootstrap.ts (the V1 reference behavior).
//
// V2 mapping (deliberate deltas from the V1 Pi bridge):
// - State lives under `.opencode/dispatch-bootstrap.json` (V2 host state),
//   not `.pi/dispatch-bootstrap.json`; the gitignore line covers the V2 path.
//   Marker strings, the AGENTS.md block texts, and the version floors are
//   reused verbatim from the V1 module — no new marker strings invented.
// - Step 2 (`.pi/settings.json`) is V1-only: V2 reports the settings signals
//   as present/parseable/present so the step skips, and `mergeSettings` is an
//   "ok" no-op that writes nothing and creates no `.pi` directory.
// - Step 4 agents merge is installer-owned (src/v2/config-install.ts runs at
//   install time, not per session): the per-session signals leave
//   agentsEntry/agentsConfig* undefined and no `mergeAgentsConfig` effect is
//   attached, preserving the single-surface plugin-block behavior.
// - `ask` defaults to false: the first pass never asks (the kernel only asks
//   on later passes), so a later absent surface records a disclosed-skip.
// - No prompts, no network, no auto-install/upgrade of bd, no global config
//   edits, no commits or pushes — by construction the effects surface has no
//   such path, and no file contents ever reach the logs (kind + message only).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ADVICE_BEGIN,
  ADVICE_END,
  ADVICE_STABLE_LINE,
  PLUGIN_BEGIN,
  PLUGIN_END,
  PLUGIN_STABLE_LINE,
  classifyBlock,
} from "../pi-bootstrap.js";
import {
  DEFAULT_KILL_SWITCHES,
  freshFailures,
  runBootstrap,
  SETUP_RETRY_CAP,
  type BootstrapEffects,
  type BootstrapReport,
  type ProjectSignals,
  type StepId,
} from "./bootstrap.js";

/** V2 bootstrap state file (V2 host state, not the V1 `.pi` path). */
const STATE_FILE = join(".opencode", "dispatch-bootstrap.json");
/** Gitignore marker: the V1 marker string verbatim (F9-BS-06). */
const GITIGNORE_MARKER = "# Added by dispatch bootstrap (F9-BS-06): local-only runtime state";
const GITIGNORE_LINES = [GITIGNORE_MARKER, ".opencode/dispatch-bootstrap.json"];
const AGENTS_FILE = "AGENTS.md";

/** Shell runner seam: tests inject fakes; the plugin uses `realRunner`. */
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
    // No commit, no push ever: the effects surface has no commit path.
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

/** Test-only runner override (the plugin wiring test injects a fake). */
let runnerOverride: BootstrapRunner | null = null;

export function setSessionBootstrapRunnerForTests(runner: BootstrapRunner | null): void {
  runnerOverride = runner;
}

export function activeBootstrapRunner(): BootstrapRunner {
  return runnerOverride ?? realRunner;
}

function readText(path: string): string | null {
  try {
    return readFileSync(path, "utf-8");
  } catch {
    return null;
  }
}

/** Read the step-1/3/4 signals off the real project root (V1 parity). */
export function collectSessionSignals(cwd: string, runner: BootstrapRunner): ProjectSignals {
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
  const agentsText = readText(join(cwd, AGENTS_FILE));
  const plugin = classifyBlock(agentsText, PLUGIN_BEGIN, PLUGIN_END, PLUGIN_STABLE_LINE);
  const advice = classifyBlock(agentsText, ADVICE_BEGIN, ADVICE_END, ADVICE_STABLE_LINE);
  const gitignoreText = readText(join(cwd, ".gitignore"));
  return {
    gitRepoPresent: runner.gitRepoPresent(cwd),
    nestedInsideRepo: runner.nestedInsideRepo(cwd),
    // V1-only surface (`.pi/settings.json`): V2 reports set-up so step 2
    // skips — see the module header. No `.pi` file is ever read or written.
    piSettingsPresent: true,
    piSettingsParseable: true,
    beadsPresent,
    beadsEmpty,
    bdInstalled: bdVersion !== null,
    bdVersion,
    doltVersion,
    bdUpgradeRefused: false,
    pluginBlock: plugin.state,
    adviceBlock: advice.state,
    settingsEntry: "present",
    gitignoreEntry: gitignoreText !== null && gitignoreText.includes(GITIGNORE_MARKER) ? "present" : "absent",
    markersCorrupt: plugin.corrupt || advice.corrupt,
    // Agents merge is installer-owned (config-install.ts): the per-session
    // signals stay unmanaged, so step 4 keeps single-surface plugin-block
    // behavior and no `mergeAgentsConfig` effect is attached below.
  };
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

/** Absolute package root of the running plugin: the settings entry value. */
export function bridgePackageRoot(): string {
  try {
    // dist/v2/session-bootstrap.js -> dist/v2 -> dist -> package root.
    return dirname(dirname(dirname(fileURLToPath(import.meta.url))));
  } catch {
    return "dispatch";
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

export interface SessionFsEffectsOptions {
  cwd: string;
  runner: BootstrapRunner;
  today: string;
  version: string;
  disclose: (message: string) => void;
  ask: (message: string) => boolean;
}

/** Real BootstrapEffects over the project root (V2 mapping of the V1 port). */
export function createSessionFsEffects(o: SessionFsEffectsOptions): BootstrapEffects {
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
      // V1-only surface: the V2 signals report settings present, so the
      // kernel never calls this on a fresh pass. Defense-in-depth no-op: it
      // writes nothing and creates no `.pi` directory.
      return "ok";
    },
    installBd() {
      // Deferred by construction: no checksum-verified installer executes
      // here, so a missing bd fails visibly into the park path — never a
      // prompt, never a network fetch.
      o.disclose("bd not installed: automatic provisioning needs the checksum-verified installer path; manual `bd` install required");
      return "failed";
    },
    bdInit() {
      return o.runner.bdInit(o.cwd) ? "ok" : "failed";
    },
    bdSetupAdvice() {
      // `bd setup` CLI wiring deferred (V1 parity); the advice block is the surface.
      return appendBlock(o.cwd, adviceBlockText()) ? "ok" : "failed";
    },
    appendPluginBlock() {
      return appendBlock(o.cwd, pluginBlockText(o.version, o.today)) ? "ok" : "failed";
    },
    upgradeBd() {
      o.disclose("below-floor bd/dolt: verified upgrade not attempted by the session bootstrap; manual upgrade required");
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

/** Parked steps persisted in the V2 bootstrap state file (F9-BS-14
 * visibility): steps whose failure count reached the retry cap. Missing,
 * corrupt, or below-cap state reads as none — never throws. */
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

export interface SessionBootstrapOptions {
  cwd: string;
  runner?: BootstrapRunner;
  today?: string;
  version?: string;
  disclose: (message: string) => void;
  /** Later-pass ask gate; defaults to always-false (never prompt: a later
   * absent surface records a disclosed-skip). */
  ask?: (message: string) => boolean;
}

/**
 * One idempotent bootstrap pass for a primary session. First pass is the
 * absent state file; failures persist across passes in the state file.
 * `ask` defaults to false so nothing ever prompts.
 */
export function maybeBootstrapForSession(o: SessionBootstrapOptions): BootstrapReport {
  const runner = o.runner ?? activeBootstrapRunner();
  const ask = o.ask ?? ((): boolean => false);
  const statePath = join(o.cwd, STATE_FILE);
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
  const signals = collectSessionSignals(o.cwd, runner);
  const report = runBootstrap({
    signals,
    kill: DEFAULT_KILL_SWITCHES,
    firstPass,
    failures,
    reattemptParked: false,
    effects: createSessionFsEffects({
      cwd: o.cwd,
      runner,
      today: o.today ?? new Date().toISOString().slice(0, 10),
      version: o.version ?? readBridgeVersion(),
      disclose: o.disclose,
      ask,
    }),
  });
  const nextState = `${JSON.stringify({ version: 1, failures }, null, 2)}\n`;
  try {
    mkdirSync(join(o.cwd, ".opencode"), { recursive: true });
    if (readText(statePath) !== nextState) {
      writeFileSync(statePath, nextState, "utf-8");
    }
  } catch {
    // Harmless: retry accounting best-effort; the run already reported.
  }
  return report;
}

/** Dispatch subagent seats excluded from the automatic bootstrap (seat defense). */
export const SUBAGENT_BOOTSTRAP_SEATS: readonly string[] = ["writer", "seeker", "expert"];

/**
 * `session.created` trigger predicate: a session is bootstrap-eligible when
 * `data.parentID` is absent/empty (a root session) AND `data.agent`, when
 * present, is not a Dispatch subagent seat. The host exposes no `agent` on
 * `session.created`/`session.get`, so no agent is required (no dispatcher
 * allowlist): root internal sessions (title/summary) may initialize the
 * project. That is acceptable because the bootstrap is project-scoped and
 * idempotent, and subagent children are excluded by parentID. Directory
 * eligibility is checked downstream by `resolveBootstrapCwd`. Returns the
 * session id when the bootstrap should run, null on every skip path.
 */
export function bootstrapSessionIDForEvent(data: Record<string, unknown>): string | null {
  const parent = data["parentID"] ?? data["parentId"] ?? null;
  if (typeof parent === "string" ? parent.length > 0 : parent !== null && parent !== undefined) return null;
  const agent = data["agent"];
  if (typeof agent === "string" && agent.length > 0 && SUBAGENT_BOOTSTRAP_SEATS.includes(agent)) return null;
  const sessionID = data["sessionID"] ?? data["sessionId"] ?? null;
  if (typeof sessionID === "string" && sessionID.length > 0) return sessionID;
  return null;
}

/** Run-once guard: one bootstrap pass per session id (capped, oldest evicted). */
const bootstrappedSessions = new Set<string>();

/** Run-once capacity: bounds memory; the oldest id is evicted past the cap. */
const BOOTSTRAP_SEEN_CAP = 1000;

/** Returns true on the first call per session id (caller runs the pass). */
export function noteBootstrapSeen(sessionID: string): boolean {
  if (bootstrappedSessions.has(sessionID)) return false;
  if (bootstrappedSessions.size >= BOOTSTRAP_SEEN_CAP) {
    const oldest = bootstrappedSessions.values().next().value;
    if (oldest !== undefined) bootstrappedSessions.delete(oldest);
  }
  bootstrappedSessions.add(sessionID);
  return true;
}

export function resetBootstrapSeenForTests(): void {
  bootstrappedSessions.clear();
}

/** Structural session source for cwd resolution (kept free of the plugin type). */
export interface SessionDirectorySource {
  getSession?: (query: { readonly sessionID: string }) => unknown;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parentIDOf(data: Record<string, unknown>): string | undefined {
  return nonEmptyString(data["parentID"]) ?? nonEmptyString(data["parentId"]);
}

/** Base directory from a location value: an absolute string, or an object with directory/path/location. */
function locationBase(location: unknown): string | undefined {
  if (typeof location === "string") return nonEmptyString(location);
  if (typeof location === "object" && location !== null && !Array.isArray(location)) {
    const rec = location as Record<string, unknown>;
    return nonEmptyString(rec["directory"]) ?? nonEmptyString(rec["path"]) ?? nonEmptyString(rec["location"]);
  }
  return undefined;
}

/**
 * Resolve location+subpath to an absolute directory. The base must already be
 * absolute (never resolves against process.cwd); subpath is relative and
 * joined with path.resolve. Returns undefined unless the result is absolute.
 */
function resolveLocationSubpath(location: unknown, subpath: unknown): string | undefined {
  const base = locationBase(location);
  if (base === undefined || !isAbsolute(base)) return undefined;
  const sub = nonEmptyString(subpath);
  try {
    if (sub !== undefined && isAbsolute(sub)) return sub;
    const combined = sub === undefined ? base : resolve(base, sub);
    return isAbsolute(combined) ? combined : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Normalize a `session.created` payload against the real host shape
 * (EARLY-4MW3-RUN3-G2:124-125, pilot T1:169 — keys sessionID/projectID/
 * location/subpath/slug/model/version, no agent/parentID/directory). Reads
 * data.agent/parentID/directory; when any is missing and a getSession
 * capability exists, awaits getSession({sessionID}) and fills
 * agent/parentID/directory from the returned info. Never overwrites present
 * fields; never throws (falls back to the raw payload).
 */
export async function normalizeBootstrapEvent(
  data: Record<string, unknown>,
  ctx: SessionDirectorySource,
): Promise<Record<string, unknown>> {
  const sessionID = nonEmptyString(data["sessionID"]) ?? nonEmptyString(data["sessionId"]);
  if (sessionID === undefined) return data;
  // A present non-empty parentID already proves a subagent session: the
  // predicate skips it and no enrichment can change that.
  if (parentIDOf(data) !== undefined) return data;
  const direct = nonEmptyString(data["directory"]);
  let nested: string | undefined;
  const eventInfo = data["info"];
  if (typeof eventInfo === "object" && eventInfo !== null) {
    nested = nonEmptyString((eventInfo as Record<string, unknown>)["directory"]);
  }
  const needsAgent = nonEmptyString(data["agent"]) === undefined;
  const needsDirectory = direct === undefined && nested === undefined;
  if ((!needsAgent && !needsDirectory) || typeof ctx.getSession !== "function") return data;
  try {
    const info = (await ctx.getSession({ sessionID })) as
      | { agent?: unknown; parentID?: unknown; parentId?: unknown; directory?: unknown }
      | undefined
      | null;
    if (info === undefined || info === null || typeof info !== "object") return data;
    const out: Record<string, unknown> = { ...data };
    if (needsAgent) {
      const agent = nonEmptyString(info.agent);
      if (agent !== undefined) out["agent"] = agent;
    }
    // Parent key is absent/empty (unknown on the real host): a non-empty
    // parent in the info proves a subagent session.
    const parent = nonEmptyString(info.parentID) ?? nonEmptyString(info.parentId);
    if (parent !== undefined) out["parentID"] = parent;
    if (needsDirectory) {
      const directory = nonEmptyString(info.directory);
      if (directory !== undefined) out["directory"] = directory;
    }
    return out;
  } catch {
    return data;
  }
}

/**
 * Resolve the project root for a primary session: `data.directory`, then
 * `data.info.directory`, then the host `getSession().directory`, then event
 * location+subpath. Only a real absolute directory resolves (no process.cwd
 * fallback). location may be an absolute string or an object with
 * directory/path; subpath is relative and joined with path.resolve; the
 * result must be absolute. Returns undefined when no directory resolves —
 * the caller logs a skip.
 */
export async function resolveBootstrapCwd(
  data: Record<string, unknown>,
  ctx: SessionDirectorySource,
): Promise<string | undefined> {
  const direct = nonEmptyString(data["directory"]);
  if (direct !== undefined && isAbsolute(direct)) return direct;
  const info = data["info"];
  if (typeof info === "object" && info !== null) {
    const nested = nonEmptyString((info as Record<string, unknown>)["directory"]);
    if (nested !== undefined && isAbsolute(nested)) return nested;
  }
  if (typeof ctx.getSession === "function") {
    const sessionID = nonEmptyString(data["sessionID"]) ?? nonEmptyString(data["sessionId"]);
    if (sessionID !== undefined) {
      try {
        const session = (await ctx.getSession({ sessionID })) as
          | { directory?: unknown; location?: unknown; subpath?: unknown; info?: unknown }
          | undefined
          | null;
        if (session !== undefined && session !== null && typeof session === "object") {
          const rec = session as Record<string, unknown>;
          const dir = nonEmptyString(rec["directory"]);
          if (dir !== undefined && isAbsolute(dir)) return dir;
          // Host info may carry location/subpath instead of directory.
          const fromSession = resolveLocationSubpath(rec["location"], rec["subpath"]);
          if (fromSession !== undefined) return fromSession;
          const sessionInfo = rec["info"];
          if (typeof sessionInfo === "object" && sessionInfo !== null) {
            const infoRec = sessionInfo as Record<string, unknown>;
            const fromSessionInfo = resolveLocationSubpath(
              infoRec["location"],
              infoRec["subpath"] ?? rec["subpath"],
            );
            if (fromSessionInfo !== undefined) return fromSessionInfo;
          }
        }
      } catch {
        // Fall through to the event location+subpath fallback below.
      }
    }
  }
  // Real host seven-key shape (no directory anywhere): event location+subpath.
  // Never process.cwd: the base must already be absolute.
  const fromEvent = resolveLocationSubpath(data["location"], data["subpath"]);
  if (fromEvent !== undefined) return fromEvent;
  if (typeof info === "object" && info !== null) {
    const rec = info as Record<string, unknown>;
    const fromInfo = resolveLocationSubpath(rec["location"], rec["subpath"] ?? data["subpath"]);
    if (fromInfo !== undefined) return fromInfo;
  }
  return undefined;
}
