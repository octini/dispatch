// Dispatch Pi 0.99 host entry — ExtensionAPI registration bridge.
//
// Pi >=0.99 calls the default export with ExtensionAPI; the extension registers
// capabilities via pi.on()/pi.registerTool(). The pre-0.99 shape (a factory
// returning a {name, hooks} object, kept in index.ts for the Slice-1 suite)
// registers nothing under this host, so a session shows zero Dispatch presence.
// Enforcement delegates to PermissionGate; this file only translates host
// events into gate calls. It starts no processes, sockets, watchers, or timers.
//
// Seat model (tgo-88fa): the session seat is detected per call (pi-seat.ts).
// A primary (user) session runs the Dispatcher seat: it gets the assembled
// Dispatcher prompt core and the F9 bootstrap. Tool-call enforcement keeps
// auditing as the writer seat (PI_TOOL_SEAT): Pi runs one model that both
// edits artifacts and manages beads, so flipping the gate seat to dispatcher
// would deny every edit/write call in a primary session. The probe reports
// both seats to keep the split visible. Beads calls alone evaluate under
// the session seat (Dispatcher-owned typed mutations, F4-BS-03); the F18
// tracker statusline refreshes on session events plus manual probe runs.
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
import type { PolicyConfig } from "./config.js";
import { PermissionGate } from "./permission-gate.js";
import { buildBeadsTools, pokeTrackerStatus } from "./pi-beads.js";
import { buildDispatchTaskTool } from "./pi-delegate.js";
import { isPrimarySession, readSpawnSeat, seatForSession } from "./pi-seat.js";
import { bridgePackageRoot, maybeBootstrap, readBridgeVersion, realRunner } from "./pi-bootstrap.js";
import { buildPromptCore } from "./prompt.js";

/** Bridge policy: the gate's built-in deny floor applies; no scoped exceptions. */
const PI_BRIDGE_POLICY: PolicyConfig = {
  revision: "pi-0.99-bridge",
  protectedPaths: [],
  scopedExceptions: [],
};

/** Acting tool seat for gate audit/enforcement (see module note). */
const PI_TOOL_SEAT = "writer" as const;

/** Living-spec pointer: revision pending, never invented (mirrors index.ts). */
const LIVING_SPEC_POINTER = "dispatch-spec rev pending";

/** Spawn-seat identity, read at session_start from DISPATCH_SEAT so the gate
 * applies that seat's policy to every tool call in a spawned session. Null
 * in primary sessions (the env var never re-seats a user session). */
let spawnSeat: string | null = null;

const DEBUG_LOG = "/tmp/dispatch-bridge.log";

/** Lazily attached on session_start; every handler fails closed without it. */
let gate: PermissionGate | undefined;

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

function onSessionStart(_event: SessionStartEvent, ctx: ExtensionContext): void {
  gate = new PermissionGate(PI_BRIDGE_POLICY);
  // F1 delegation: capture the spawn-seat identity at session_start.
  spawnSeat = readSpawnSeat();
  if (spawnSeat !== null) debugLog(`spawn seat=${spawnSeat}`);
  // F18 statusline presence: session_start always refreshes (F18-VT-05).
  pokeTrackerStatus(ctx, ctx.cwd, false);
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
    const core = buildPromptCore({ seat: "dispatcher", livingSpecPointer: LIVING_SPEC_POINTER });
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
  // F18 statusline presence: every turn re-reads (the honest baseline — no tracker-change push exists).
  pokeTrackerStatus(ctx, ctx.cwd, false);
  debugLog(`before_agent_start fired=true keys=${beforeAgentStartKeys.join(",")} seat=${seat} primary=${String(primary)}`);
  return undefined;
}

function onToolCall(event: ToolCallEvent, ctx: ExtensionContext): { block: boolean; reason: string } | undefined {
  // Primary: beads calls evaluate under the SESSION seat (Dispatcher owns
  // the typed mutations, F4-BS-03) with the current-project tracker scope
  // (F18-VT-06); every other tool keeps the writer audit seat. Spawned
  // (--no-session + DISPATCH_SEAT): EVERY call evaluates under the spawn
  // seat, so the seat policy holds in the spawned session.
  const primary = isPrimarySession(ctx);
  const sessionSeat = seatForSession(ctx);
  const isBeadsTool = event.toolName.startsWith("beads_");
  const decision = attachedGate().decide({
    seat: primary ? (isBeadsTool ? sessionSeat : PI_TOOL_SEAT) : sessionSeat,
    tool: event.toolName,
    operation: "call",
    args: { ...(event.input as unknown as Record<string, unknown>) },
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

function onToolResult(event: ToolResultEvent, ctx: ExtensionContext): void {
  // F18 statusline presence: a beads mutation just landed — re-read.
  if ((BEADS_MUTATION_TOOLS as readonly string[]).includes(event.toolName)) {
    pokeTrackerStatus(ctx, ctx.cwd, false);
  }
  attachedGate().logResult(
    event.toolCallId,
    PI_TOOL_SEAT,
    event.toolName,
    event.isError ? "deny-and-log" : "allow",
    `pi tool_result isError=${String(event.isError)}`,
  );
}

/** Pi 0.99 extension factory. Registers hooks + a status probe; starts nothing. */
export default function registerDispatchExtension(pi: ExtensionAPI): void {
  pi.on("session_start", onSessionStart);
  pi.on("before_agent_start", onBeforeAgentStart);
  pi.on("tool_call", onToolCall);
  pi.on("tool_result", onToolResult);
  pi.on("agent_end", onAgentEnd);
  // F4 beads typed tools: default direct exposure keeps them active on
  // registration; the tool_call gate above still intercepts every call
  // (hiding is not blocking — the gate remains the enforcement).
  for (const tool of buildBeadsTools()) pi.registerTool(tool);
  // F1 delegation: Dispatcher-owned ONLY — the gate (dispatcher seat
  // toolset) hides it from every other seat; execute re-checks the seat.
  pi.registerTool(buildDispatchTaskTool());
  pi.registerTool({
    name: "dispatch_status",
    label: "Dispatch status",
    description: "Report whether the Dispatch permission gate is attached to this session.",
    parameters: Type.Object({}),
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
      const tracker = pokeTrackerStatus(toolCtx, toolCtx.cwd, true);
      return Promise.resolve({
        content: [
          {
            type: "text",
            text: `${base}; session seat=${seat} (tool audit seat=${PI_TOOL_SEAT}); mode=${mode}; before_agent_start fired=${String(beforeAgentStartFired)} keys=${beforeAgentStartKeys.join(",")}; ${inj}; ${boot}; tracker ${tracker.text}`,
          },
        ],
        details: undefined,
      });
    },
  });
}
