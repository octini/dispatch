// Phase-3 scaffold: the visual tracker (F18 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: tracker) +
// docs/features/visual-tracker.md F18-VT-01 … F18-VT-10 +
// docs/v2-migration/REQUIREMENTS-F10-F18.md F18 rows. G12 is the exit
// obligation; Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected records: this module shells to no
// `bd` binary, reads no store, opens no TUI, polls nothing, and never
// mutates tracker state. Order is load-bearing throughout: scope gate,
// then read-only gate, then selection, then board, then refresh, then
// error/retry. Live rendering belongs to the TUI feasibility prototype
// (F18-VT-08 gate); here only the selection, contents, cadence, and
// error rules exist.

import type { SeatId } from "./seats.js";

// ------------------------------------------------------------ ISSUE SHAPE --

export interface TrackerIssue {
  readonly id: string;
  readonly title: string;
  readonly status: "open" | "ready" | "blocked" | "closed";
  readonly assignee: string;
  readonly priority: number;
  /** Lower index = earlier in `bd ready` native order. */
  readonly readyRank?: number;
  /** Creation age in days; the disclosed tie-break for equal rank. */
  readonly ageDays?: number;
}

// ---------------------------------------------------------- DATA SCOPE (06) --

// F18-VT-06 — DATA SCOPE: the current project's beads store only (F9
// per-project scope). A cross-project view is refused in v1.
export function assertProjectScope(currentProject: string, requestedProject: string): void {
  if (requestedProject !== currentProject) {
    throw new Error("tracker refused: cross-project view is out of scope in v1 (F18-VT-06)");
  }
}

// -------------------------------------------------------- READ-ONLY (03/04) --

// F18-VT-03 — READ-ONLY V1: panel claim/close/defer refused; the F4-Q3 prose
// path is the way. F18-VT-04: seats never mutate via the panel (F4
// Dispatcher-typed-tools-only stands).
export type PanelAction = "claim" | "close" | "defer";

/** Any panel-driven mutation is refused in v1. */
export function attemptPanelAction(action: PanelAction): never {
  throw new Error(`tracker refused: panel ${action} is read-only in v1; use the F4-Q3 prose path (F18-VT-03)`);
}

/** No seat ever mutates through the panel. */
export function attemptSeatPanelMutation(seat: SeatId, action: PanelAction): never {
  void seat;
  throw new Error(`tracker refused: seats never mutate via the panel (${action}); Dispatcher-typed-tools-only stands (F18-VT-04)`);
}

// ----------------------------------------------- STATUSLINE PRESENCE (01) --

// F18-VT-01 — THE LAYERED SHAPE: slim always-on statusline (open count plus
// the next ready issue per bd's native ready order with a disclosed age
// tie-break) plus the last-refreshed indicator. The statusline always
// matches the board's ready list.
export interface Statusline {
  readonly openCount: number;
  readonly nextReady: TrackerIssue | null;
  readonly lastRefreshed: string;
  /** Current-session usage (F7-MP-07a): null when untracked — the
   * absence is disclosed via usageLine, never estimated. */
  readonly usage: SessionUsage | null;
  /** Rendered usage line; "usage unavailable" when untracked. */
  readonly usageLine: string;
}

/** Next-ready selection: first in `bd ready` order; equal rank breaks by age, oldest first. */
export function pickNextReady(ready: readonly TrackerIssue[]): TrackerIssue | null {
  if (ready.length === 0) return null;
  const ranked = [...ready].sort((a, b) => {
    const rank = (a.readyRank ?? Number.MAX_SAFE_INTEGER) - (b.readyRank ?? Number.MAX_SAFE_INTEGER);
    if (rank !== 0) return rank;
    return (b.ageDays ?? 0) - (a.ageDays ?? 0);
  });
  return ranked[0] ?? null;
}

/** Build the slim statusline presence from the current store snapshot.
 * The optional usage is the CURRENT session only (F7-MP-07a); absent
 * usage renders the disclosed absence, never an estimate. */
export function buildStatusline(
  issues: readonly TrackerIssue[],
  lastRefreshed: string,
  usage?: SessionUsage | undefined,
): Statusline {
  const open = issues.filter((issue) => issue.status !== "closed");
  const ready = issues.filter((issue) => issue.status === "ready");
  return Object.freeze({
    openCount: open.length,
    nextReady: pickNextReady(ready),
    lastRefreshed,
    usage: usage ?? null,
    usageLine: formatUsageLine(usage),
  });
}

// ------------------------------------------------------ BOARD CONTENTS (02) --

// F18-VT-02 — LEAN V1 CONTENTS: open/ready/blocked lists (five fields come
// with the issue shape); the current task highlighted plus its
// progress-file path; bounded expandable dep chains (depth cap + cycle
// guard + disclosed truncation); the last-refreshed indicator; disclosed
// edge states. Charts/history refused.
export interface BoardCurrent {
  readonly issue: TrackerIssue;
  readonly progressFile: string | null;
}

export interface Board {
  readonly open: readonly TrackerIssue[];
  readonly ready: readonly TrackerIssue[];
  readonly blocked: readonly TrackerIssue[];
  readonly current: BoardCurrent | null;
  readonly lastRefreshed: string;
  /** Current-session usage (F7-MP-07a); null when untracked. */
  readonly usage: SessionUsage | null;
  /** Rendered usage line; "usage unavailable" when untracked. */
  readonly usageLine: string;
  /** Provider-signaled quota pressure at/over the configured threshold
   * (F7-MP-07b); null when no provider signal, no threshold, or no
   * crossing — never fabricated. */
  readonly quotaWarning: QuotaWarning | null;
  /** Cost-ceiling breach (F7-MP-08/BQ3); null when no ceiling, no cost
   * signal, or under the ceiling. */
  readonly ceilingBreach: CostCeilingBreach | null;
}

export const EMPTY_STORE_TEXT = "no issues" as const;

/** Build the lean v1 board. Zero current tasks means no highlight, not an error.
 * The optional disclosure carries the CURRENT session usage plus the
 * provider-signaled quota warning and the cost-ceiling breach (F7-MP-07/08);
 * an absent disclosure renders the disclosed absence on every field. */
export function buildBoard(
  issues: readonly TrackerIssue[],
  currentId: string | null,
  progressFile: string | null,
  lastRefreshed: string,
  disclosure?: SessionUsageDisclosure | undefined,
): Board {
  const current =
    currentId === null
      ? null
      : (() => {
          const issue = issues.find((entry) => entry.id === currentId) ?? null;
          if (issue === null) return null;
          // A missing progress file renders as absent (disclosed), never an error.
          return Object.freeze({ issue, progressFile }) satisfies BoardCurrent;
        })();
  return Object.freeze({
    open: Object.freeze(issues.filter((issue) => issue.status === "open")),
    ready: Object.freeze(issues.filter((issue) => issue.status === "ready")),
    blocked: Object.freeze(issues.filter((issue) => issue.status === "blocked")),
    current,
    lastRefreshed,
    usage: disclosure?.usage ?? null,
    usageLine: formatUsageLine(disclosure?.usage),
    quotaWarning: disclosure?.quotaWarning ?? null,
    ceilingBreach: disclosure?.ceilingBreach ?? null,
  });
}

// --------------------------------------- F7 DISCLOSURE SURFACE (07/08) --

// F7-MP-07/08 — QUOTA/USAGE DISCLOSURE SURFACE (dispatch-cy0 piece 3).
// The running usage line covers the CURRENT session only; cross-session
// totals accumulate in the task record, never here. Every rule below
// never fabricates a provider signal: no usage data means the absence is
// disclosed ("usage unavailable"), no cost signal means tokens-only or
// "cost unavailable", no limits signal means no threshold warning, and no
// configured ceiling means no ceiling check. Threshold values are caller
// configuration (never invented here); quota pressure alone never
// dispatches anything (F7-MP-08 no-auto-switch — the named backup with
// notice is the only substitution path).

/** Token counts for one session (the NAS-probe verified usage surface:
 * SessionV2Info cost/tokens + session.usage.recorded/updated events). */
export interface SessionUsageTokens {
  readonly input: number;
  readonly output: number;
  readonly reasoning: number;
  readonly cache: {
    readonly read: number;
    readonly write: number;
  };
}

/** Current-session usage: token counts plus the provider cost signal when
 * the provider emits one. `costAvailable` is false when the provider emits
 * no cost signal (Go subscription models may report 0 cost locally) — the
 * line then shows tokens-only or "cost unavailable", never a fabrication. */
export interface SessionUsage {
  readonly tokens: SessionUsageTokens;
  readonly cost?: number;
  readonly costAvailable: boolean;
}

/** Provider-signaled quota pressure at/over the configured threshold. */
export interface QuotaWarning {
  readonly percent: number;
  readonly threshold: number;
}

/** Cost-ceiling breach (disclose-and-escalate per BQ3, never a silent drop). */
export interface CostCeilingBreach {
  readonly cost: number;
  readonly ceiling: number;
}

/** The disclosure bundle carried by the board (F7-MP-07/08). */
export interface SessionUsageDisclosure {
  readonly usage?: SessionUsage | undefined;
  readonly quotaWarning?: QuotaWarning | null | undefined;
  readonly ceilingBreach?: CostCeilingBreach | null | undefined;
}

/** Render the running usage line. Absent usage discloses its absence;
 * absent cost discloses tokens-only — never an estimate, never a
 * fabricated zero. */
export function formatUsageLine(usage: SessionUsage | undefined | null): string {
  if (usage === undefined || usage === null) return "usage unavailable";
  const tokens = usage.tokens;
  const line =
    `tokens in:${tokens.input} out:${tokens.output} ` +
    `reasoning:${tokens.reasoning} cache:${tokens.cache.read}/${tokens.cache.write}`;
  if (usage.costAvailable && typeof usage.cost === "number") {
    return `${line} cost:$${usage.cost}`;
  }
  return `${line} (cost unavailable)`;
}

/** Threshold warning (F7-MP-07b/c): fires ONLY when a provider-reported
 * percent meets the configured threshold. No limits data or no configured
 * threshold means no warning — the absence stays absent, never estimated. */
export function evaluateQuotaWarning(
  percent: number | undefined,
  threshold: number | undefined,
): QuotaWarning | null {
  if (typeof percent !== "number" || typeof threshold !== "number") return null;
  if (!Number.isFinite(percent) || !Number.isFinite(threshold)) return null;
  if (percent < threshold) return null;
  return Object.freeze({ percent, threshold });
}

/** Cost-ceiling breach check (F7-MP-08/BQ3): fires ONLY when a tracked
 * cost signal exceeds a configured ceiling. No ceiling means no check; no
 * cost signal means no breach — never a silent drop, no auto-switching. */
export function checkCostCeiling(
  cost: number | undefined,
  costAvailable: boolean,
  ceiling: number | undefined,
): CostCeilingBreach | null {
  if (typeof ceiling !== "number" || !Number.isFinite(ceiling)) return null;
  if (!costAvailable || typeof cost !== "number" || !Number.isFinite(cost)) return null;
  if (cost <= ceiling) return null;
  return Object.freeze({ cost, ceiling });
}

/** The empty store renders its disclosed state, never an error. */
export function emptyStoreText(): typeof EMPTY_STORE_TEXT {
  return EMPTY_STORE_TEXT;
}

/** A v1-surface widening request (charts/history) is refused: the lean contract holds. */
export function attemptWidening(kind: "charts" | "history"): never {
  throw new Error(`tracker refused: ${kind} is outside the lean v1 contract (F18-VT-02)`);
}

export interface DepExpansion {
  readonly chain: readonly string[];
  /** True when the walk stopped at the bound or a cycle; shown, never silent. */
  readonly truncated: boolean;
}

/**
 * Expand issue → deps with a depth cap, a cycle guard, and disclosed
 * truncation. Cap values are section-7 shapes pinned at build; the caller
 * passes the bound in. An issue with no deps expands to an empty chain.
 */
export function expandDeps(
  root: string,
  depMap: Readonly<Record<string, readonly string[]>>,
  depthCap: number,
): DepExpansion {
  const chain: string[] = [];
  const seen = new Set<string>([root]);
  let frontier: readonly string[] = depMap[root] ?? [];
  let truncated = false;
  for (let depth = 0; depth < depthCap; depth += 1) {
    if (frontier.length === 0) break;
    const next: string[] = [];
    for (const dep of frontier) {
      if (seen.has(dep)) {
        truncated = true;
        continue;
      }
      seen.add(dep);
      chain.push(dep);
      next.push(...(depMap[dep] ?? []));
    }
    frontier = next;
  }
  if (frontier.length > 0) truncated = true;
  return { chain: Object.freeze(chain), truncated };
}

// --------------------------------------------- UPDATE CADENCE (F18-VT-05) --

// F18-VT-05 — UPDATE CADENCE: refresh-on-session-events (the Pi hooks that
// exist) plus a manual refresh always available. An outside-event change
// waits for manual or the next event; staleness shows on the indicator. A
// true push is a named v2 item; no polling loops in v1.
export const SESSION_REFRESH_HOOKS = Object.freeze(["session_start", "tool_call", "tool_result"] as const);

export type SessionHook = (typeof SESSION_REFRESH_HOOKS)[number];

/** Session events refresh off cheap `bd` queries; anything else waits. */
export function refreshesOnEvent(hook: string): boolean {
  return (SESSION_REFRESH_HOOKS as readonly string[]).includes(hook);
}

/** A tracker change outside a session event does NOT auto-refresh. */
export function outsideEventRefresh(): "wait-manual-or-next-event" {
  return "wait-manual-or-next-event";
}

/** The manual refresh always works, INDEPENDENT of the retry cap. */
export function manualRefreshAvailable(retryExhausted: boolean): true {
  void retryExhausted;
  return true;
}

// --------------------------------------- PROTOTYPE GATE + ERROR (08/09) ---

// F18-VT-08 — PROTOTYPE GATE: the feasibility prototype decides panel/tab
// vs rendered view; a panel that mounts but renders invisible FAILS the
// gate; failure falls back disclosed, never silent.
export type PrototypeVerdict = "panel" | "rendered-fallback";

export function decidePlacement(prototypePassed: boolean, mountedVisible: boolean): PrototypeVerdict {
  if (prototypePassed && mountedVisible) return "panel";
  return "rendered-fallback";
}

/** The fallback is always disclosed, never a silent downgrade. */
export function fallbackDisclosure(): string {
  return "tracker fallback disclosed: statusline plus rendered board; the TUI prototype did not prove a visible panel (F18-VT-08)";
}

// F18-VT-09 — ERROR STATE + BOUNDED BACKOFF RETRY: an explicit error state,
// never blank (the BeadsPanel render-nothing lesson); retry is the backoff
// retry of the FAILED READ with a build-pinned cap (value pins at build;
// the caller passes it in). The refresh loop is separate and never charged
// against the retry cap.
export interface TrackerErrorState {
  readonly error: true;
  readonly message: string;
  readonly retriesUsed: number;
  readonly retryCap: number;
}

/** Render the explicit error state for an unreadable store. */
export function renderTrackerError(message: string, retriesUsed: number, retryCap: number): TrackerErrorState {
  if (message.trim() === "") {
    throw new Error("tracker refused: blank error state repeats the render-nothing bug (F18-VT-09)");
  }
  return Object.freeze({ error: true, message, retriesUsed, retryCap });
}

/** Backoff retry of the failed read: stop at the build-pinned cap. */
export function decideTrackerRetry(retriesUsed: number, retryCap: number): "retry" | "exhausted" {
  if (retriesUsed >= retryCap) return "exhausted";
  return "retry";
}
