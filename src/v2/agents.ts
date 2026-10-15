// Phase-2/5 fix (dispatch-4mw.24 finding #1): Dispatch V2 host agent definitions.
//
// Authority: docs/v2-migration/PLAN.md section 4 ("Agent creation uses
// supported configuration/agent files unless a verified API supplies
// creation: documented `ctx.agent.transform` edits existing agents and has
// no `add` method") + section 6 ("Install/define agents through verified
// config rather than inventing `editor.add`") + section 10.1 settled
// primary-agent policy (Dispatcher default; native Plan separate read-only;
// native Build gated) + docs/features/agent-roles.md F1-AR-01/02/03
// + docs/features/permissions.md F2-PE-07 + docs/features/models-presets.md
// F7-MP-10 (exact SKUs pinned at build via live picker; Pi-era pins do not
// transfer) + src/v2/seats.ts (seat data) + src/v2/server-package.ts
// (agentProvisioning: "config-files").
//
// Mechanism: config-level `agents` + `default_agent` (V2 `/v2/docs/agents/`),
// generated from DISPATCH_SEATS — never hand-hacked, never a plugin
// `editor.add` (no such method on the verified API). The installer writes
// this output on setup (F9 step4-agents follow-up); the pilot applies it to
// its isolated config. Pi-era src/ is untouched; the port is additive.

import { DISPATCH_SEATS, type SeatId } from "./seats.js";
import { SEAT_OVERLAYS, STYLE_CORE } from "./style.js";

/** V2 agent mode (docs `/v2/docs/agents/`): primary, subagent, or all. */
export type DispatchAgentMode = "primary" | "subagent" | "all";

/** One V2 permission rule (ordered; last matching rule wins). */
export interface DispatchAgentPermission {
  readonly action: string;
  readonly resource: string;
  readonly effect: "allow" | "ask" | "deny";
}

/** Subset of the host `Config.AgentEncoded` shape this generator owns. */
export interface DispatchAgentDefinition {
  readonly description: string;
  readonly mode: DispatchAgentMode;
  /** System prompt (V2 `system`; replaces the provider base prompt). */
  readonly system: string;
  readonly permissions: readonly DispatchAgentPermission[];
  /** Model pins are intentionally absent: F7-MP-10 (re-pin at build). */
}

/** Seat brief per agent system prompt (F1 role + authority, paraphrased). */
const SEAT_BRIEF: Readonly<Record<SeatId, string>> = {
  dispatcher:
    "Single conversation entry; plans and orchestrates; holds exclusive Beads " +
    "lifecycle authority via typed validated host tools; never edits project " +
    "artifacts; never uses shell; launches writer/seeker/expert as subagents " +
    "with validated delegation envelopes; routes consequential uncertainty " +
    "and blocked work to expert; never overrules unresolved blocking findings.",
  writer:
    "Sole agent editing project artifacts; applies Dispatcher-authored specs " +
    "without changing intent; works only in approved scope; never delegates; " +
    "stops, discloses, and waits for re-approval on required deviation.",
  seeker:
    "Research and documentation drafts; read-only on project artifacts; " +
    "scoped reads only; never edits, never mutates Beads, never delegates; " +
    "every claim carries its source.",
  expert:
    "Independent review and complex-problem consultation; read-only; one " +
    "verdict per case plus artifact revision; advice binds nothing; never " +
    "delegates; never edits.",
};

/** Agent mode per seat: Dispatcher primary, specialists subagent (F1 delegation). */
const SEAT_MODE: Readonly<Record<SeatId, string>> = {
  dispatcher: "primary",
  writer: "subagent",
  seeker: "subagent",
  expert: "subagent",
};

/**
 * Permissions per seat (F1-AR-02 + F2-PE-07). Last matching rule wins, so
 * broad denies precede narrow allows. Seeker/Expert shell gaps are NOT
 * duplicated here: the read-only allowlist is enforced by the plugin
 * `permission.evaluate` gate (authority-gate.ts), and duplicating it in
 * config would drift; agent config denies edit + nested delegation only.
 */
const SEAT_PERMISSIONS: Readonly<Record<SeatId, readonly DispatchAgentPermission[]>> = {
  dispatcher: [
    { action: "edit", resource: "*", effect: "deny" },
    { action: "shell", resource: "*", effect: "deny" },
    { action: "subagent", resource: "*", effect: "deny" },
    { action: "subagent", resource: "writer", effect: "allow" },
    { action: "subagent", resource: "seeker", effect: "allow" },
    { action: "subagent", resource: "expert", effect: "allow" },
  ],
  writer: [{ action: "subagent", resource: "*", effect: "deny" }],
  seeker: [
    { action: "edit", resource: "*", effect: "deny" },
    { action: "subagent", resource: "*", effect: "deny" },
  ],
  expert: [
    { action: "edit", resource: "*", effect: "deny" },
    { action: "subagent", resource: "*", effect: "deny" },
  ],
};

/** System prompt for a seat: shared style core + per-seat overlay + brief. */
export function seatSystemPrompt(seat: SeatId): string {
  return `${STYLE_CORE} ${SEAT_OVERLAYS[seat]} ${SEAT_BRIEF[seat]}`;
}

/** Agent definition for one seat, generated from seats.ts + style. */
export function agentForSeat(seat: SeatId): DispatchAgentDefinition {
  const found = DISPATCH_SEATS.find((s) => s.id === seat);
  if (found === undefined) throw new Error(`unknown seat: ${seat}`);
  return {
    description: found.role,
    mode: SEAT_MODE[seat] as DispatchAgentMode,
    system: seatSystemPrompt(seat),
    permissions: SEAT_PERMISSIONS[seat],
  };
}

/** All four Dispatch agent definitions, keyed by seat id. */
export function dispatchAgents(): Record<SeatId, DispatchAgentDefinition> {
  return {
    dispatcher: agentForSeat("dispatcher"),
    writer: agentForSeat("writer"),
    seeker: agentForSeat("seeker"),
    expert: agentForSeat("expert"),
  };
}

/**
 * Full config fragment to merge into `opencode.json`: `default_agent`
 * dispatcher (settled §10.1) + the four `agents` + the Build gate
 * (`build.disabled:true` — outside normal selection unless explicitly
 * enabled in a separately bounded mode). Native Plan is untouched
 * (separate read-only mode, no override).
 */
export interface DispatchAgentsConfig {
  readonly default_agent: string;
  readonly agents: Readonly<Record<string, DispatchAgentDefinition | { readonly disabled: true }>>;
}

export function dispatchAgentsConfig(): DispatchAgentsConfig {
  const agents = dispatchAgents();
  return {
    default_agent: "dispatcher",
    agents: {
      dispatcher: agents.dispatcher,
      writer: agents.writer,
      seeker: agents.seeker,
      expert: agents.expert,
      build: { disabled: true },
    },
  };
}
