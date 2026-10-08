// Dispatch Pi 0.99 host entry — ExtensionAPI registration bridge.
//
// Pi >=0.99 calls the default export with ExtensionAPI; the extension registers
// capabilities via pi.on()/pi.registerTool(). The pre-0.99 shape (a factory
// returning a {name, hooks} object, kept in index.ts for the Slice-1 suite)
// registers nothing under this host, so a session shows zero Dispatch presence.
// Enforcement delegates to PermissionGate; this file only translates host
// events into gate calls. It starts no processes, sockets, watchers, or timers.
//
// Seat model (tgo-88fa; BAND-1+BAND-2): the session seat is detected per
// call (pi-seat.ts). A primary (user) session runs the Dispatcher seat:
// it gets the assembled Dispatcher prompt core and the F9 bootstrap.
// Tool-call enforcement evaluates primary-session non-beads calls (incl.
// bash) as the fifth evaluation class "user-primary" — the Dispatcher's
// toolset UNION {bash} (tgo-88fa probe fix; never the Writer config),
// authorized by the user's recorded keep-decision (F2-PE-01, PIN-RECORD.md
// §§15-17); revocation rides a new user instruction (F2-PE-06). Bash guard
// layers match the writer screen in full; audit keys to user-primary, never
// writer. Typed artifact edits in a primary session deny (they route through
// Writer subagents via dispatch_task, F1-AR-01/02); the user's direct shell
// stays bash. The probe reports both seats to keep the split visible. Beads
// calls alone evaluate under the session seat (Dispatcher-owned typed
// mutations, F4-BS-03); the F18
// tracker statusline refreshes on session events plus manual probe runs.
// Per-seat tool exposure (Pi 0.99.x): session_start narrows the active
// (model-declared) tools to the session seat's seat-config set via
// setActiveTools (retrieval-first order); our tools register with explicit
// direct exposure. Narrowing is context optimization only — the
// tool_call gate stays the enforcement and denies out-of-seat calls.
import type {
  AgentEndEvent,
  BeforeAgentStartEvent,
  ExtensionAPI,
  ExtensionContext,
  SessionStartEvent,
  ToolCallEvent,
  ToolResultEvent,
} from "@earendil-works/pi-coding-agent";
import { appendFileSync } from "node:fs";
import { Type } from "typebox";
import { BEADS_MUTATION_TOOLS } from "./beads/index.js";
import type { PolicyConfig, SeatId } from "./config.js";
import { PermissionGate, USER_PRIMARY_SEAT, seatToolNames, type GateSeat } from "./permission-gate.js";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { extractSourceLinks } from "./claims/detector.js";
import { buildArchiveTools, archiveOperationFor, createArchiveStore, isArchiveTool, resolveArchiveRoot } from "./context/store.js";
import { loadFileIndexEntries, type MemoryEntry } from "./memory/recall.js";
import { buildMemoryTools, isMemoryTool, memoryOperationFor } from "./memory/tools.js";
import { buildRetrievalTools, isRetrievalTool, retrievalOperationFor } from "./retrieval/tools.js";
import { buildBeadsTools, buildDispatchBoardTool, pokeTrackerStatus } from "./pi-beads.js";
import { buildDispatchCancelTool, buildDispatchTaskTool } from "./pi-delegate.js";
import { buildGitTools } from "./pi-git.js";
import { isPrimarySession, readSpawnSeat, seatForSession } from "./pi-seat.js";
import { bridgePackageRoot, maybeBootstrap, readBootstrapParks, readBridgeVersion, realRunner } from "./pi-bootstrap.js";
import { runStartupCheck } from "./update/index.js";
import { buildPromptCore } from "./prompt.js";
import { presetForOrchestratorProvider } from "./seat-models.js";

/** Bridge policy: the gate's built-in deny floor applies; no scoped exceptions. */
const PI_BRIDGE_POLICY: PolicyConfig = {
  revision: "pi-0.99-bridge",
  protectedPaths: [],
  scopedExceptions: [],
};

/** Primary-session non-beads audit seat (BAND-1+BAND-2): the user-primary
 * evaluation class — user keep-decision source, never the Writer config. */
const PI_TOOL_SEAT = USER_PRIMARY_SEAT;

/** Living-spec pointer: revision pending, never invented (mirrors index.ts). */
const LIVING_SPEC_POINTER = "dispatch-spec rev pending";

/** Spawn-seat identity, read at session_start from DISPATCH_SEAT so the gate
 * applies that seat's policy to every tool call in a spawned session. Null
 * in primary sessions (the env var never re-seats a user session). */
let spawnSeat: string | null = null;

const DEBUG_LOG = "/tmp/dispatch-bridge.log";

/** Lazily attached on session_start; every handler fails closed without it. */
let gate: PermissionGate | undefined;

/** Host tool API captured at extension load (session-scoped: Pi instantiates
 * extensions per session). Drives the per-seat exposure narrowing below. */
let host: ExtensionAPI | null = null;

/** Exposure applied once per session (session_start, else first turn). */
let exposureApplied = false;

/** F6-PD-04 load-path update check: the last check disclosure, surfaced
 * through dispatch_status. Set once at extension load (best-effort,
 * warn-only — a failure never blocks the load). Read via lastLoadUpdateCheck. */
let loadUpdateNote: string | null = null;

export function lastLoadUpdateCheck(): string | null {
  return loadUpdateNote;
}

/** Load-time warn channel (BAND-F6-DISCLOSURE): every load-path warning is
 * emitted HERE at load-time — the same string that rides the dispatch_status
 * row — so a fresh install sees the record-absent skip immediately instead
 * of running silent until polled. Read via lastLoadWarnings. */
let loadWarnings: string[] = [];

export function lastLoadWarnings(): string[] {
  return [...loadWarnings];
}

function emitLoadWarn(warning: string): void {
  loadWarnings.push(warning);
  debugLog(`load update check warn: ${warning}`);
}

export interface LoadUpdateCheckOptions {
  /** Kill-switch value (selfUpdate.enabled-style, F6-PD-05): evaluated BEFORE
   * any check runs — off means NO startup check runs. Arrives injected
   * (section-7 downstream); defaults on, the fresh-install default per
   * recordInstall (selfUpdateEnabled: true). */
  selfUpdateEnabled?: boolean;
  /** Injectable check seam (tests assert the kill-switch ordering). */
  check?: typeof runStartupCheck;
}

/**
 * Fire the F6 startup check at extension load. No install record is on file
 * (the F6-PD-03 record schema is section-7 downstream), so the check
 * discloses the skip and keeps the current state — fast and never blocking:
 * any failure degrades to a warn-only note (F6 §7.7). The record-absent
 * skip MIRRORS to the load-time warn channel (BAND-F6-DISCLOSURE). No
 * processes, no sockets, no network.
 */
export function fireLoadUpdateCheck(options: LoadUpdateCheckOptions = {}): void {
  // BAND-F6-ORDERING: the kill switch evaluates BEFORE runStartupCheck —
  // otherwise the switch is dead on the check path.
  if (options.selfUpdateEnabled === false) {
    loadUpdateNote = "no check or download runs: kill-switch selfUpdate.enabled off (F6-PD-05)";
    debugLog(`load update check: ${loadUpdateNote}`);
    return;
  }
  try {
    const check = options.check ?? runStartupCheck;
    const checked = check({
      record: null,
      liveTag: readBridgeVersion(),
      liveSha: null,
      staged: null,
      channelReachable: true,
      midSession: true,
      trigger: "load-check",
      at: new Date().toISOString(),
    });
    loadUpdateNote = checked.outcome.disclosure === "" ? "update check clean (F6-PD-04 load path)" : checked.outcome.disclosure;
    debugLog(`load update check: ${loadUpdateNote}`);
    if (checked.outcome.disclosure !== "") emitLoadWarn(checked.outcome.disclosure);
  } catch (err) {
    loadUpdateNote = `update check warn-only: ${err instanceof Error ? err.message : "unknown"} (F6 §7.7; load never blocks)`;
    emitLoadWarn(loadUpdateNote);
  }
}

/** Diagnostics surfaced through the dispatch_status probe. */
let beforeAgentStartFired = false;
let beforeAgentStartKeys: string[] = [];
let injection: { seat: string; injected: boolean; refused: boolean; coreTokens: number } | null = null;
let bootstrapSummary: string | null = null;
let bootstrapFired = false;

function debugLog(line: string): void {
  try {
    appendFileSync(DEBUG_LOG, `${new Date().toISOString()} ${line}\n`);
  } catch {
    // Harmless: file logging best-effort only.
  }
}

function attachedGate(): PermissionGate {
  if (gate === undefined) {
    throw new Error("dispatch refused (fail-closed): gate not attached — session_start did not run");
  }
  return gate;
}

/** Per-seat tool exposure (Pi 0.99.x): the seat's toolset, derived from the
 * seat configs (single-source via seatToolNames — the same list the gate
 * enforces), intersected with the registered tools in seat-config order
 * (retrieval-first per F10-WR-14). Unknown names (no registered counterpart
 * on this host, e.g. web_search or the bounded-shell forms) stay out.
 * Optimization only: the tool_call gate REMAINS the enforcement and denies
 * anything outside the seat toolset whether exposed or not. */
export function seatExposure(seat: GateSeat, registered: readonly string[]): { active: string[]; ignored: string[] } {
  const known = new Set(registered);
  const active: string[] = [];
  const ignored: string[] = [];
  for (const name of seatToolNames(seat)) {
    if (known.has(name)) active.push(name);
    else ignored.push(name);
  }
  return { active, ignored };
}

/** Narrow the session's active (model-declared) tools to the seat set.
 * Fail-closed posture on error: log and leave the host set untouched — the
 * gate still denies every out-of-seat call. */
function applySeatExposure(seat: GateSeat): void {
  if (host === null) {
    debugLog("exposure skipped: no host API captured");
    return;
  }
  try {
    const registered = host.getAllTools().map((t) => t.name);
    const { active, ignored } = seatExposure(seat, registered);
    host.setActiveTools(active);
    debugLog(`exposure seat=${seat} active=[${host.getActiveTools().join(",")}] ignored=[${ignored.join(",")}]`);
  } catch (err) {
    debugLog(`exposure failed (gate still enforces): ${err instanceof Error ? err.message : "unknown"}`);
  }
}

function onSessionStart(_event: SessionStartEvent, ctx: ExtensionContext): void {
  gate = new PermissionGate(PI_BRIDGE_POLICY);
  // F1 delegation: capture the spawn-seat identity at session_start.
  spawnSeat = readSpawnSeat();
  if (spawnSeat !== null) debugLog(`spawn seat=${spawnSeat}`);
  // F18 statusline presence: session_start always refreshes (F18-VT-05).
  pokeTrackerStatus(ctx, ctx.cwd, false);
  // Per-seat exposure narrowing (Pi 0.99.x setActiveTools): the session seat
  // keeps only its seat-config tools declared to the model. A primary
  // session exposes the user-primary set (dispatcher union bash, tgo-88fa
  // probe fix) — never the bare dispatcher set, which would hide bash.
  applySeatExposure(isPrimarySession(ctx) ? PI_TOOL_SEAT : seatForSession(ctx));
  // Parked bootstrap failures surface at load (F9-BS-14 visibility): a
  // silent park strands the project half-set-up (the probe's AGENTS-present
  // plus .beads-absent split with no notice).
  for (const park of readBootstrapParks(ctx.cwd)) {
    emitLoadWarn(`parked bootstrap failure on ${park.step} (${park.failures} failures, F3-SD-04a): ${park.reason}; re-check or explicit user action may re-attempt`);
  }
}

function onBeforeAgentStart(event: BeforeAgentStartEvent, ctx: ExtensionContext): undefined {
  beforeAgentStartFired = true;
  beforeAgentStartKeys = Object.keys(event as unknown as Record<string, unknown>);
  const primary = isPrimarySession(ctx);
  const seat = seatForSession(ctx);

  // Work item 2: Dispatcher prompt core injection, primary sessions only.
  // CHOICE: mutate systemPromptOptions.sections (proven writable in live
  // sessions) instead of returning {systemPrompt}, which would discard the
  // host prompt and other extensions' sections. One additive section;
  // later handlers observe it.
  if (primary) {
    // Same-preset identity as the spawn path: the live provider decides.
    const core = buildPromptCore({ seat: "dispatcher", livingSpecPointer: LIVING_SPEC_POINTER, preset: presetForOrchestratorProvider(ctx.model?.provider) });
    if (core.refused) {
      // Build-refusal path: over-cap assembly refuses, never silent-trims.
      injection = { seat, injected: false, refused: true, coreTokens: core.coreTokens };
      debugLog(`injection refused: core ${core.coreTokens} over cap (${core.warnings.join("; ")})`);
    } else {
      try {
        event.systemPromptOptions.sections["dispatch-dispatcher"] = core.prompt;
        injection = { seat, injected: true, refused: false, coreTokens: core.coreTokens };
      } catch (err) {
        injection = { seat, injected: false, refused: false, coreTokens: core.coreTokens };
        debugLog(`injection failed: ${err instanceof Error ? err.message : "unknown"}`);
      }
    }
  } else {
    injection = { seat, injected: false, refused: false, coreTokens: 0 };
  }

  // Work item 3: F9 bootstrap on the first real prose, primary only, never
  // on slash input (evaluateTrigger inside maybeBootstrap). Retried each
  // turn until it fires once; slash verdicts just skip that turn.
  if (primary && !bootstrapFired) {
    try {
      const disclosures: string[] = [];
      const report = maybeBootstrap({
        cwd: ctx.cwd,
        prompt: event.prompt,
        isPrimarySession: primary,
        runner: realRunner,
        packageRef: bridgePackageRoot(),
        today: new Date().toISOString().slice(0, 10),
        version: readBridgeVersion(),
        disclose: (m) => {
          disclosures.push(m);
          if (ctx.hasUI) {
            try {
              ctx.ui.notify(m, "info");
            } catch {
              debugLog(`disclose: ${m}`);
            }
          } else {
            debugLog(`disclose: ${m}`);
          }
        },
        // Sync bootstrap run cannot await UI dialogs: later-absent surfaces
        // record disclosed-skips (a "no") instead of prompting mid-turn.
        ask: (m) => {
          debugLog(`ask (recorded disclosed-skip): ${m}`);
          return false;
        },
      });
      if (report !== null) {
        bootstrapFired = true;
        const ran = report.steps.filter((s) => s.step !== undefined && s.status === "ran").map((s) => s.step);
        const parked = report.parks.map((p) => p.step);
        bootstrapSummary = `enabled=${String(report.enabled)} ran=[${ran.join(",")}] parks=[${parked.join(",")}] disclosures=${report.disclosures.length}`;
        debugLog(`bootstrap fired: ${bootstrapSummary}`);
        for (const d of report.disclosures) debugLog(`bootstrap disclose: ${d}`);
      }
    } catch (err) {
      debugLog(`bootstrap failed closed: ${err instanceof Error ? err.message : "unknown"}`);
    }
  }
  // Late-registration catch-up: tools registered after session_start (Pi
  // 0.99.x activates direct tools on registration without /reload) narrow
  // here once, on the first turn. Later runtime registrations stay
  // active-but-gated (the gate denies every out-of-seat call).
  if (!exposureApplied) {
    applySeatExposure(primary ? PI_TOOL_SEAT : seat);
    exposureApplied = true;
  }
  // F18 statusline presence: every turn re-reads (the honest baseline — no tracker-change push exists).
  pokeTrackerStatus(ctx, ctx.cwd, false);
  debugLog(`before_agent_start fired=true keys=${beforeAgentStartKeys.join(",")} seat=${seat} primary=${String(primary)}`);
  return undefined;
}

function onToolCall(event: ToolCallEvent, ctx: ExtensionContext): { block: boolean; reason: string } | undefined {
  // Primary: beads calls evaluate under the SESSION seat (Dispatcher owns
  // the typed mutations, F4-BS-03) with the current-project tracker scope
  // (F18-VT-06); every other tool evaluates as user-primary (BAND-1+BAND-2:
  // user keep-decision source, audit keys to user-primary). Spawned
  // (--no-session + DISPATCH_SEAT): EVERY call evaluates under the spawn
  // seat, so the seat policy holds in the spawned session.
  const primary = isPrimarySession(ctx);
  const sessionSeat = seatForSession(ctx);
  const isBeadsTool = event.toolName.startsWith("beads_");
  // Writer bash policy (tgo-88fa): Pi's bash tool maps as a verified
  // capability (capability=shell-execute, operation=arbitrary-mutation,
  // arguments=the command string, resolved-targets=best-effort static
  // extraction in the gate). Retrieval/memory/archive tools map their
  // F2-PE-13 operations (search/fetch/crawl/docs; recall/read; read/append)
  // from their tool modules — names alone never authorize. Every other
  // tool keeps operation "call".
  const args = { ...(event.input as unknown as Record<string, unknown>) };
  const operation = event.toolName === "bash"
    ? "arbitrary-mutation"
    : isRetrievalTool(event.toolName)
      ? retrievalOperationFor(event.toolName, args)
      : isMemoryTool(event.toolName)
        ? memoryOperationFor(event.toolName)
        : isArchiveTool(event.toolName)
          ? archiveOperationFor(event.toolName)
          : "call";
  const decision = attachedGate().decide({
    seat: primary ? (isBeadsTool ? sessionSeat : PI_TOOL_SEAT) : sessionSeat,
    tool: event.toolName,
    operation,
    args,
    cwd: ctx.cwd,
    taskId: event.toolCallId,
    scopePaths: isBeadsTool ? [ctx.cwd] : [],
  });
  if (decision.outcome === "allow") return undefined;
  return { block: true, reason: `${decision.outcome}: ${decision.reason}` };
}

function onAgentEnd(_event: AgentEndEvent, ctx: ExtensionContext): void {
  // F18 statusline presence: the settled turn re-reads.
  pokeTrackerStatus(ctx, ctx.cwd, false);
}

/** File-index recall provider (F11-DM-02 floor): vault raw/*.md under the
 * session cwd as entries (id = filename, sources = extracted links). A
 * missing or unreadable vault reads as empty — never throws. The machine
 * vault path is a section-7 item (no path invented): only the
 * session-cwd-anchored project vault reads here. */
export function vaultEntriesFor(cwd: string): MemoryEntry[] {
  if (!existsSync(join(cwd, "raw"))) return [];
  try {
    return loadFileIndexEntries(cwd, {
      readdirSync,
      readFileSync: (file, encoding) => readFileSync(file, encoding as BufferEncoding),
      extractLinks: extractSourceLinks,
    });
  } catch {
    return [];
  }
}

function onToolResult(event: ToolResultEvent, ctx: ExtensionContext): void {
  // F18 statusline presence: a beads mutation just landed — re-read.
  if ((BEADS_MUTATION_TOOLS as readonly string[]).includes(event.toolName)) {
    pokeTrackerStatus(ctx, ctx.cwd, false);
  }
  // BAND-2 attribution: primary non-beads results key to user-primary,
  // primary beads to the session seat, spawned calls to the spawn seat —
  // never recorded as writer-seat actions.
  const primary = isPrimarySession(ctx);
  const sessionSeat = seatForSession(ctx);
  const isBeadsTool = event.toolName.startsWith("beads_");
  attachedGate().logResult(
    event.toolCallId,
    primary ? (isBeadsTool ? sessionSeat : PI_TOOL_SEAT) : sessionSeat,
    event.toolName,
    event.isError ? "deny-and-log" : "allow",
    `pi tool_result isError=${String(event.isError)}`,
  );
}

/** Pi 0.99 extension factory. Registers hooks + a status probe; starts nothing. */
export default function registerDispatchExtension(pi: ExtensionAPI): void {
  host = pi;
  exposureApplied = false;
  loadWarnings = [];
  // F6-PD-04: the startup update check fires at load (fast, best-effort, warn-only).
  fireLoadUpdateCheck();
  pi.on("session_start", onSessionStart);
  pi.on("before_agent_start", onBeforeAgentStart);
  pi.on("tool_call", onToolCall);
  pi.on("tool_result", onToolResult);
  pi.on("agent_end", onAgentEnd);
  // F4 beads typed tools: explicit direct exposure keeps them active on
  // registration in sessions whose seat set includes them; the tool_call
  // gate above still intercepts every call (narrowing is optimization —
  // the gate remains the enforcement).
  for (const tool of buildBeadsTools()) pi.registerTool({ ...tool, exposure: "direct" });
  // F1 delegation: Dispatcher-owned ONLY — the gate (dispatcher seat
  // toolset) hides it from every other seat; execute re-checks the seat.
  pi.registerTool(buildDispatchTaskTool());
  // F5 cancel surface (tgo-kyve): the named cancel executes on the live
  // path with artifact preservation, the no-rollback promise, and the
  // terminal handover; the cancelled id never reuses (F5-DS-03/04).
  pi.registerTool(buildDispatchCancelTool());
  // Typed git wrappers (tgo-88fa): read-only, all seats, explicit direct
  // exposure; the tool_call gate above still intercepts every call.
  for (const tool of buildGitTools()) pi.registerTool({ ...tool, exposure: "direct" });
  // F18-VT-02 on-demand board: read-only, explicit direct exposure; the
  // tool_call gate above still intercepts every call (F18-VT-03/04: no
  // mutation params exist, so panel mutations are refused by construction).
  pi.registerTool({ ...buildDispatchBoardTool(), exposure: "direct" });
  // F10 live retrieval tools (tgo-dakp): web_search/web_fetch/web_crawl
  // behind the F2 gate (F2-PE-13 mappings in retrieval/tools.ts; the seat
  // matrix in the adapter). Explicit direct exposure; the tool_call gate
  // above still intercepts every call.
  for (const tool of buildRetrievalTools(attachedGate)) pi.registerTool({ ...tool, exposure: "direct" });
  // F11 recall tools (tgo-dakp): memory_recall/memory_read over the
  // file-index floor (vault raw/*.md under the session cwd; missing vault
  // reads as empty, never throws). Explicit direct exposure; gated above.
  for (const tool of buildMemoryTools(vaultEntriesFor)) pi.registerTool({ ...tool, exposure: "direct" });
  // F12 archive tools (tgo-dakp): ctx_archive_read/ctx_archive_write over
  // the task-keyed file store (cwd-anchored, recall-only, path-(a) pin).
  // Explicit direct exposure; gated above.
  for (const tool of buildArchiveTools((cwd) => createArchiveStore(resolveArchiveRoot(cwd)))) pi.registerTool({ ...tool, exposure: "direct" });
  pi.registerTool({
    name: "dispatch_status",
    label: "Dispatch status",
    description: "Report whether the Dispatch permission gate is attached to this session.",
    parameters: Type.Object({}),
    exposure: "direct",
    annotations: { readOnlyHint: true },
    execute: (_toolCallId, _params, _signal, _onUpdate, ctx) => {
      const attached = gate !== undefined;
      const base = attached ? "dispatch gate attached" : "dispatch gate NOT attached";
      const seat = seatForSession(ctx as unknown as ExtensionContext | undefined);
      const mode = (ctx as unknown as ExtensionContext | undefined)?.mode ?? "unknown";
      const inj = injection === null ? "injection pending" : `injection seat=${injection.seat} injected=${String(injection.injected)} refused=${String(injection.refused)} coreTokens=${injection.coreTokens}`;
      const boot = bootstrapSummary === null ? "bootstrap pending" : `bootstrap ${bootstrapSummary}`;
      // Manual tracker refresh (F18-VT-05): invoking the probe re-reads independent of the retry cap.
      const toolCtx = ctx as unknown as ExtensionContext;
      const warns = lastLoadWarnings();
      const tracker = pokeTrackerStatus(toolCtx, toolCtx.cwd, true);
      // Live exposure state: the session's active (model-declared) tool set.
      let exposure = "exposure unknown";
      try {
        exposure = `active tools=[${(host?.getActiveTools() ?? []).join(",")}]`;
      } catch {
        exposure = "exposure unreadable (gate still enforces)";
      }
      return Promise.resolve({
        content: [
          {
            type: "text",
            text: `${base}; session seat=${seat} (primary non-beads audit seat=${PI_TOOL_SEAT}); mode=${mode}; ${exposure}; before_agent_start fired=${String(beforeAgentStartFired)} keys=${beforeAgentStartKeys.join(",")}; ${inj}; ${boot}; tracker ${tracker.text}; warnings=[${warns.join(" | ")}]; update ${loadUpdateNote ?? "update check pending"}`,
          },
        ],
        details: undefined,
      });
    },
  });
}
