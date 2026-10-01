// Pi bridge seat detection (tgo-88fa work item 1).
//
// Rule: a session WITH a persisted session file is a user session and runs
// as the Dispatcher seat. Pi spawns subagents as `pi --mode json -p
// --no-session`: ephemeral processes with no session file, so
// getSessionFile() returning undefined is the subagent signal. Forks,
// resumes, and clones keep a session file (parentSession set on the header)
// and stay user sessions, so the header lineage is NOT consulted here.
//
// Uncertainty fails closed to non-primary: no dispatcher prompt, no
// bootstrap writes. The previous bridge hardcoded PI_SEAT="writer" with no
// detection at all, which is why the dispatch_status probe reported
// "writer" for the user's primary session.
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { SeatId } from "./config.js";

/** Subagent seats a spawned process may map to (DISPATCH_SEAT env). */
const SPAWN_SEATS = ["writer", "seeker", "expert"] as const;

export type SpawnSeat = (typeof SPAWN_SEATS)[number];

/**
 * Seat identity for a spawned subprocess. The dispatch_task spawn passes the
 * seat id via DISPATCH_SEAT; pi-entry.ts reads this at session_start so the
 * gate applies that seat's policy. Unknown or absent values read as null
 * (the caller fails closed to the writer audit seat, never guesses).
 */
export function readSpawnSeat(env: Record<string, string | undefined> = process.env): SpawnSeat | null {
  const v = (env["DISPATCH_SEAT"] ?? "").trim().toLowerCase();
  return (SPAWN_SEATS as readonly string[]).includes(v) ? (v as SpawnSeat) : null;
}

/** Spawned-session task identity (F12-WC-05 own-task binding): the dispatch
envelope task reaches the spawned process via DISPATCH_TASK, mirroring
DISPATCH_SEAT (set by pi-delegate at spawn from the envelope task id —
host-side, never caller-supplied). Null when absent: primary sessions hold
no single task. Compared only, never used as a path. */
export function readSpawnTaskId(env: Record<string, string | undefined> = process.env): string | null {
  const v = (env["DISPATCH_TASK"] ?? "").trim();
  return v === "" ? null : v;
}

/** Non-subagent user session = the Dispatcher seat. */
export function isPrimarySession(ctx: ExtensionContext | undefined): boolean {
  try {
    if (ctx === undefined) return false;
    return ctx.sessionManager.getSessionFile() !== undefined;
  } catch {
    return false;
  }
}

/** Session seat for prompt identity, the status probe, and bootstrap gating.
 * Primary (session file present) is always Dispatcher — the env var never
 * re-seats a user session. Ephemeral processes map via DISPATCH_SEAT, else
 * fail closed to the writer audit seat. */
export function seatForSession(ctx: ExtensionContext | undefined): SeatId {
  if (isPrimarySession(ctx)) return "dispatcher";
  return readSpawnSeat() ?? "writer";
}
