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

/** Non-subagent user session = the Dispatcher seat. */
export function isPrimarySession(ctx: ExtensionContext | undefined): boolean {
  try {
    if (ctx === undefined) return false;
    return ctx.sessionManager.getSessionFile() !== undefined;
  } catch {
    return false;
  }
}

/** Session seat for prompt identity, the status probe, and bootstrap gating. */
export function seatForSession(ctx: ExtensionContext | undefined): SeatId {
  return isPrimarySession(ctx) ? "dispatcher" : "writer";
}
