// Pi bridge F4 beads typed tools + F18 tracker statusline (tgo-88fa steps 2-3).
//
// F4 (spec: docs/features/beads-integration.md): the READ set runs for every
// seat granted it by its seat config; the MUTATION set is Dispatcher-owned
// ONLY (F4-BS-03 / F4-BI-07) via toolAuthority, verify-first via
// verifyMutation against live `bd show` state (F4-BI-09), under the per-issue
// lock with the pinned LOCK_TTL_MS. The gate's tool_call hook still
// intercepts every call (F2-PE-13); registration here uses default direct
// exposure and never bypasses it (hiding is not blocking).
//
// F18 (spec: docs/features/visual-tracker.md): read-only v1 statusline
// presence — open count + next ready (bd ready order + disclosed age
// tie-break) + lastRefreshed indicator + the pinned 120s staleness
// disclosure (STALENESS_MAX_AGE_MS). Refresh on session events + manual
// (dispatch_status); no tracker-change push exists (honest baseline,
// F18-VT-05). Empty store renders "no issues" ONLY when the store exists and
// reads clean; a missing/unreadable store renders the explicit error row.
// Zero current tasks means no
// highlight (the statusline carries no current-task segment in v1).
// Failures render an explicit error row, never blank (tgo-hv6 lesson,
// F18-VT-09); the retry is attempt-count bounded and the MANUAL refresh
// always works independent of the cap. No timers, no watchers, no polling.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { SeatId } from "./config.js";
import {
  BEADS_MUTATION_TOOLS,
  LOCK_TTL_MS,
  createIssueLocks,
  toolAuthority,
  verifyMutation,
  type IssueLocks,
  type LiveIssueState,
  type LiveStore,
  type MutationRequest,
} from "./beads/index.js";
import { SETUP_RETRY_CAP } from "./bootstrap/index.js";
import { seatForSession } from "./pi-seat.js";
import {
  STALENESS_MAX_AGE_MS,
  createReadRetry,
  renderBoard,
  renderStatusline,
  type BoardRow,
  type BoardView,
  type ReadRetry,
  type Statusline,
  type TrackerSnapshot,
} from "./tracker/index.js";

// --- bd runner seam (tests inject fakes; the bridge uses spawnSync) ---

/** Bounded tool-result surface: bd JSON stays usable without flooding context. */
export const BD_OUTPUT_BOUND = 8000 as const;

export interface BdRunner {
  run(args: string[], cwd: string): { ok: boolean; out: string };
}

function bound(text: string): string {
  return text.length > BD_OUTPUT_BOUND ? `${text.slice(0, BD_OUTPUT_BOUND)}…[truncated]` : text;
}

export const realBdRunner: BdRunner = {
  run(args, cwd) {
    try {
      const r = spawnSync("bd", args, { cwd, encoding: "utf-8", timeout: 15000 });
      const out = `${String(r.stdout ?? "")}${r.stderr !== null && r.stderr !== undefined && String(r.stderr).length > 0 ? `\n${String(r.stderr)}` : ""}`;
      return { ok: r.status === 0, out: bound(out.trim()) };
    } catch {
      return { ok: false, out: "" };
    }
  },
};

// --- bd issue shapes (live-probed 2026-09-30: list/ready/show return arrays
// of {id,title,status,priority,owner,created_at,...}; show returns a 1-array;
// blocked/search share the shape; memories returns {schema_version} or a list) ---

export interface BdIssue {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  assignee: string | null;
  createdAt: number;
  deps: string[];
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function num(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Date.parse(String(v ?? ""));
  return Number.isNaN(n) ? 0 : n;
}

/** Defensively parse one bd issue object; null when it carries no id. */
export function parseBdIssue(item: unknown): BdIssue | null {
  if (typeof item !== "object" || item === null) return null;
  const r = item as Record<string, unknown>;
  const id = str(r["id"]);
  if (id === null) return null;
  const prio = r["priority"];
  const deps: string[] = [];
  const rawDeps = r["dependencies"];
  if (Array.isArray(rawDeps)) {
    for (const d of rawDeps) {
      if (typeof d === "object" && d !== null) {
        const on = str((d as Record<string, unknown>)["depends_on_id"]) ?? str((d as Record<string, unknown>)["depends_on"]);
        if (on !== null) deps.push(on);
      } else if (typeof d === "string") {
        deps.push(d);
      }
    }
  }
  return {
    id,
    title: str(r["title"]) ?? id,
    status: str(r["status"]) ?? "open",
    priority: typeof prio === "number" ? String(prio) : (str(prio) ?? null),
    assignee: str(r["assignee"]),
    createdAt: num(r["created_at"]),
    deps,
  };
}

/** Parse bd list/ready/show/blocked/search output: a JSON array, a single object, or garbage (→ []). */
export function parseBdIssues(text: string): BdIssue[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return [];
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const out: BdIssue[] = [];
  for (const item of items) {
    const b = parseBdIssue(item);
    if (b !== null) out.push(b);
  }
  return out;
}

/** bd status strings → the tracker's closed/open model (unknown non-closed stays open-counted). */
export function toTrackerStatus(status: string): "open" | "in_progress" | "blocked" | "closed" {
  if (status === "closed") return "closed";
  if (status === "blocked") return "blocked";
  if (status === "in_progress") return "in_progress";
  return "open";
}

/**
 * Live bd state for the verify-first lifecycle. bd exposes no run-owner and
 * no approval field, disclosed here rather than invented: runOwner stays
 * null (claim-if-unowned proceeds; a live other-run owner can only arrive
 * via a future bd field) and approvalValid stays false (reopen without a
 * covering approval refuses closed — F4-BI-03 fail-closed).
 */
export function toLiveState(b: BdIssue): LiveIssueState {
  return {
    id: b.id,
    status: b.status === "closed" ? "closed" : b.status === "blocked" ? "blocked" : b.status === "in_progress" ? "in_progress" : "open",
    assignee: b.assignee,
    runOwner: null,
    approvalValid: false,
  };
}

/** Verify store backed by one live `bd show`: transport failure reads as unreachable (refuse), not unknown. */
export function bdVerifyStore(cwd: string, runner: BdRunner, issueId: string): { store: LiveStore; transportError: string | null } {
  const r = runner.run(["show", issueId, "--json"], cwd);
  if (!r.ok) {
    const store: LiveStore = { reachable: false, readLive: () => null };
    return { store, transportError: r.out === "" ? "bd show failed with no output" : r.out };
  }
  const found = parseBdIssues(r.out).find((b) => b.id === issueId) ?? parseBdIssues(r.out)[0] ?? null;
  const live = found === null ? null : toLiveState(found);
  const store: LiveStore = { reachable: true, readLive: (id) => (live !== null && id === issueId ? live : null) };
  return { store, transportError: null };
}

// --- F4 execute paths (runner + locks injected; the registered tools pass the real ones) ---

/** Session-derived run owner tag: the session file when present, else the project root. */
export function runIdForSession(sessionFile: string | undefined, cwd: string): string {
  return `pi-session:${sessionFile ?? cwd}`;
}

export interface BeadReadCall {
  cwd: string;
  seat: SeatId;
  tool: string;
  bdArgs: string[];
  limit?: number | undefined;
}

/** Typed read via bd: seat authority first (F4-BI-07), then the live query. Never blank on failure. */
export function executeBeadRead(runner: BdRunner, call: BeadReadCall): string {
  const authority = toolAuthority(call.seat, call.tool);
  if (!authority.allowed) return `refused: ${authority.reason}`;
  const r = runner.run(call.bdArgs, call.cwd);
  if (!r.ok) {
    return `error: tracker read failed for ${call.tool}: ${r.out === "" ? "bd returned no output" : r.out} (manual refresh stays available independent of the retry cap)`;
  }
  if (call.limit !== undefined) {
    const items = parseBdIssues(r.out);
    if (items.length > call.limit) return bound(JSON.stringify(items.slice(0, call.limit)));
  }
  return r.out === "" ? `error: tracker read for ${call.tool} returned empty output (never blank)` : r.out;
}

export interface BeadMutationCall {
  cwd: string;
  seat: SeatId;
  tool: (typeof BEADS_MUTATION_TOOLS)[number];
  kind: MutationRequest["kind"];
  issueId: string;
  runId: string;
  bdArgs: string[];
  createsCycle?: boolean;
}

/**
 * Dispatcher-owned verify-then-mutate (F4-BS-03/F4-BI-09): authority, then
 * the per-issue lock (held → park, stale-never-authorizes extends to the
 * race), then live verify, then the bd mutation. The lock always releases.
 */
export function executeBeadMutation(runner: BdRunner, locks: IssueLocks, call: BeadMutationCall, nowMs = Date.now()): string {
  const authority = toolAuthority(call.seat, call.tool);
  if (!authority.allowed) return `refused: ${authority.reason}`;
  // Create verifies nothing live: no issue exists yet to read or lock
  // (F4-BI-01: pre-approval creation allowed; creation never authorizes execution).
  if (call.kind === "create") {
    const created = runner.run(call.bdArgs, call.cwd);
    if (!created.ok) return `error: ${call.tool} failed: ${created.out === "" ? "bd returned no output" : created.out} (no blind replay — reconcile live state first, F4-BI-06)`;
    return `ok: ${call.tool} proceeded (pre-approval creation; creation never authorizes execution): ${bound(created.out === "" ? "ok (bd returned no output)" : created.out)}`;
  }
  if (!locks.tryAcquire(call.issueId, nowMs, LOCK_TTL_MS)) {
    return `park: per-issue lock on ${call.issueId} held by another verifier; re-parked with disclosure — re-verify before retry (F4-BI-09)`;
  }
  try {
    const { store, transportError } = bdVerifyStore(call.cwd, runner, call.issueId);
    if (transportError !== null) {
      return `refuse: tracker unreachable for ${call.tool} on ${call.issueId}: ${transportError} (F4-BI-09; the outage path governs)`;
    }
    const verdict = verifyMutation(store, {
      kind: call.kind,
      issueId: call.issueId,
      runId: call.runId,
      ...(call.createsCycle === undefined ? {} : { createsCycle: call.createsCycle }),
    });
    if (verdict.decision !== "proceed") return `${verdict.decision}: ${verdict.reason}`;
    const r = runner.run(call.bdArgs, call.cwd);
    if (!r.ok) return `error: ${call.tool} on ${call.issueId} failed: ${r.out === "" ? "bd returned no output" : r.out} (no blind replay — reconcile live state first, F4-BI-06)`;
    let tail = "";
    if (call.kind === "dep") tail = depCycleTail(runner, call.cwd);
    const body = r.out === "" ? "ok (bd returned no output)" : r.out;
    return `ok: ${call.tool} on ${call.issueId} proceeded (${verdict.reason}): ${bound(body)}${tail}`;
  } finally {
    locks.release(call.issueId);
  }
}

/** Post-add cycle disclosure for dep edges (F4-BI-11): a cycle parks affected scheduling, never loops silently. */
function depCycleTail(runner: BdRunner, cwd: string): string {
  const r = runner.run(["dep", "cycles", "--json"], cwd);
  if (!r.ok) return " | cycle check unavailable (bd dep cycles failed; disclosed)";
  const t = r.out.trim();
  if (t === "" || t === "[]" || t === "{}" || t === "null") return " | cycle check: none";
  return ` | cycle check: ${bound(t)}`;
}

// --- F4 tool definitions (register via pi.registerTool; default direct exposure keeps them active, gate still intercepts) ---

const mutationLocks: IssueLocks = createIssueLocks();

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

function readExecute(tool: string, bdArgsOf: (p: Record<string, unknown>) => { args: string[]; limit?: number | undefined }) {
  return (_toolCallId: string, params: unknown, _signal: unknown, _onUpdate: unknown, ctx: unknown) => {
    const c = ctx as { cwd: string; sessionManager: { getSessionFile: () => string | undefined } };
    const seatCtx = c as unknown as ExtensionContext;
    const p = (params ?? {}) as Record<string, unknown>;
    const { args, limit } = bdArgsOf(p);
    return Promise.resolve(
      textResult(executeBeadRead(realBdRunner, { cwd: c.cwd, seat: seatForSession(seatCtx), tool, bdArgs: args, limit })),
    );
  };
}

function mutationExecute(tool: (typeof BEADS_MUTATION_TOOLS)[number], kind: MutationRequest["kind"], bdArgsOf: (p: Record<string, unknown>) => { issueId: string; args: string[] }) {
  return (_toolCallId: string, params: unknown, _signal: unknown, _onUpdate: unknown, ctx: unknown) => {
    const c = ctx as { cwd: string; sessionManager: { getSessionFile: () => string | undefined } };
    const p = (params ?? {}) as Record<string, unknown>;
    const { issueId, args } = bdArgsOf(p);
    const seatCtx = c as unknown as ExtensionContext;
    let sessionFile: string | undefined;
    try {
      sessionFile = c.sessionManager.getSessionFile();
    } catch {
      sessionFile = undefined;
    }
    return Promise.resolve(
      textResult(
        executeBeadMutation(realBdRunner, mutationLocks, {
          cwd: c.cwd,
          seat: seatForSession(seatCtx),
          tool,
          kind,
          issueId,
          runId: runIdForSession(sessionFile, c.cwd),
          bdArgs: args,
        }),
      ),
    );
  };
}

function strParam(p: Record<string, unknown>, key: string): string | undefined {
  const v = p[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function numParam(p: Record<string, unknown>, key: string): number | undefined {
  const v = p[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** The 12 typed beads tools: 6 reads (seat-config grants) + 6 Dispatcher-owned mutations. */
export function buildBeadsTools(): ToolDefinition[] {
  return [
    {
      name: "beads_show",
      label: "Beads show",
      description: "Show one beads issue with live detail (typed read; seat-config grants apply).",
      parameters: Type.Object({ id: Type.String() }),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_show", (p) => ({ args: ["show", String(p["id"]), "--json"] })),
    },
    {
      name: "beads_list",
      label: "Beads list",
      description: "List beads issues in this project (typed read; seat-config grants apply).",
      parameters: Type.Object({
        status: Type.Optional(Type.String()),
        assignee: Type.Optional(Type.String()),
        limit: Type.Optional(Type.Number()),
        all: Type.Optional(Type.Boolean()),
      }),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_list", (p) => {
        const args = ["list", "--json"];
        if (p["all"] === true) args.push("--all");
        const status = strParam(p, "status");
        if (status !== undefined) args.push("-s", status);
        const assignee = strParam(p, "assignee");
        if (assignee !== undefined) args.push("-a", assignee);
        const limit = numParam(p, "limit");
        if (limit !== undefined) args.push("-n", String(Math.floor(limit)));
        return { args };
      }),
    },
    {
      name: "beads_ready",
      label: "Beads ready",
      description: "Show ready work in bd native ready order (typed read; seat-config grants apply).",
      parameters: Type.Object({ limit: Type.Optional(Type.Number()) }),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_ready", (p) => ({ args: ["ready", "--json"], limit: numParam(p, "limit") })),
    },
    {
      name: "beads_blocked",
      label: "Beads blocked",
      description: "Show blocked beads issues (typed read; seat-config grants apply).",
      parameters: Type.Object({}),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_blocked", () => ({ args: ["blocked", "--json"] })),
    },
    {
      name: "beads_search",
      label: "Beads search",
      description: "Search beads issues by text (typed read; seat-config grants apply).",
      parameters: Type.Object({ query: Type.String() }),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_search", (p) => ({ args: ["search", String(p["query"]), "--json"] })),
    },
    {
      name: "beads_memories",
      label: "Beads memories",
      description: "List or search persistent beads memories (typed read; seat-config grants apply).",
      parameters: Type.Object({ query: Type.Optional(Type.String()) }),
      annotations: { readOnlyHint: true },
      execute: readExecute("beads_memories", (p) => {
        const query = strParam(p, "query");
        return { args: query === undefined ? ["memories", "--json"] : ["memories", query, "--json"] };
      }),
    },
    {
      name: "beads_create",
      label: "Beads create",
      description: "Create a beads issue (Dispatcher-owned typed mutation; verify-first; other seats refused).",
      parameters: Type.Object({
        title: Type.String(),
        description: Type.Optional(Type.String()),
        priority: Type.Optional(Type.String()),
        assignee: Type.Optional(Type.String()),
        deps: Type.Optional(Type.String()),
      }),
      execute: (toolCallId, params, signal, onUpdate, ctx) => {
        const exec = mutationExecute("beads_create", "create", (p) => {
          const args = ["create", String(p["title"]), "--json"];
          const description = strParam(p, "description");
          if (description !== undefined) args.push("-d", description);
          const priority = strParam(p, "priority");
          if (priority !== undefined) args.push("-p", priority);
          const assignee = strParam(p, "assignee");
          if (assignee !== undefined) args.push("-a", assignee);
          const deps = strParam(p, "deps");
          if (deps !== undefined) args.push("--deps", deps);
          return { issueId: `pending:${String(p["title"])}`, args };
        });
        return exec(toolCallId, params, signal, onUpdate, ctx);
      },
    },
    {
      name: "beads_update",
      label: "Beads update",
      description: "Update typed living-spec fields on a beads issue (Dispatcher-owned typed mutation; other seats refused).",
      parameters: Type.Object({
        id: Type.String(),
        title: Type.Optional(Type.String()),
        description: Type.Optional(Type.String()),
        priority: Type.Optional(Type.String()),
        assignee: Type.Optional(Type.String()),
        status: Type.Optional(Type.String()),
      }),
      execute: mutationExecute("beads_update", "update", (p) => {
        const args = ["update", String(p["id"]), "--json"];
        const title = strParam(p, "title");
        if (title !== undefined) args.push("--title", title);
        const description = strParam(p, "description");
        if (description !== undefined) args.push("-d", description);
        const priority = strParam(p, "priority");
        if (priority !== undefined) args.push("-p", priority);
        const assignee = strParam(p, "assignee");
        if (assignee !== undefined) args.push("-a", assignee);
        const status = strParam(p, "status");
        if (status !== undefined) args.push("-s", status);
        return { issueId: String(p["id"]), args };
      }),
    },
    {
      name: "beads_claim",
      label: "Beads claim",
      description: "Atomically claim a beads issue (Dispatcher-owned typed mutation; verify-first claim-if-unowned; other seats refused).",
      parameters: Type.Object({ id: Type.String() }),
      execute: mutationExecute("beads_claim", "claim", (p) => ({ issueId: String(p["id"]), args: ["update", String(p["id"]), "--claim", "--json"] })),
    },
    {
      name: "beads_close",
      label: "Beads close",
      description: "Close a beads issue (Dispatcher-owned typed mutation; close declares no verified completion; other seats refused).",
      parameters: Type.Object({ id: Type.String(), reason: Type.Optional(Type.String()) }),
      execute: mutationExecute("beads_close", "close", (p) => {
        const args = ["close", String(p["id"]), "--json"];
        const reason = strParam(p, "reason");
        if (reason !== undefined) args.push("--reason", reason);
        return { issueId: String(p["id"]), args };
      }),
    },
    {
      name: "beads_reopen",
      label: "Beads reopen",
      description: "Reopen a beads issue (Dispatcher-owned typed mutation; closed-only; refuses-with-reason without a covering approval; other seats refused).",
      parameters: Type.Object({ id: Type.String() }),
      execute: mutationExecute("beads_reopen", "reopen", (p) => ({ issueId: String(p["id"]), args: ["reopen", String(p["id"]), "--json"] })),
    },
    {
      name: "beads_dep",
      label: "Beads dep",
      description: "Add a beads dependency edge: blockedId depends on blockerId (Dispatcher-owned typed mutation; cycle disclosed; other seats refused).",
      parameters: Type.Object({ blockedId: Type.String(), blockerId: Type.String() }),
      execute: mutationExecute("beads_dep", "dep", (p) => ({
        issueId: String(p["blockedId"]),
        args: ["dep", "add", String(p["blockedId"]), String(p["blockerId"]), "--json"],
      })),
    },
  ];
}

// --- F18 tracker statusline ---

/** setStatus slot for the always-on tracker presence. */
export const TRACKER_STATUS_KEY = "dispatch-tracker" as const;

/**
 * Retry-cap provenance UNVERIFIED: PIN-RECORD holds no tracker-specific
 * retry-cap entry (checked 2026-09-30; BUILD_PINS.retryCap pins at C3, which
 * has not run) — no value is borrowed as a pin here. The refresh loop keeps
 * the current behavior (SETUP_RETRY_CAP, tested == 3) with this disclosure
 * instead of inventing a second number.
 */
export const TRACKER_READ_RETRY_CAP = SETUP_RETRY_CAP;

export interface TrackerUi {
  hasUI: boolean;
  cwd: string;
  ui: { setStatus(key: string, text: string | undefined): void };
}

export interface TrackerState {
  snapshot: TrackerSnapshot | null;
  lastError: string | null;
  retry: ReadRetry;
}

export function createTrackerState(): TrackerState {
  return { snapshot: null, lastError: null, retry: createReadRetry(TRACKER_READ_RETRY_CAP) };
}

/** Shared singleton for the session-event refresh loop (tests use their own state). */
const sharedTrackerState: TrackerState = createTrackerState();

export interface TrackerRefresh {
  text: string;
  snapshot: TrackerSnapshot | null;
  error: string | null;
  retriesLeft: number;
}

function formatAgo(ms: number): string {
  if (ms < 5000) return "just now";
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

/** One-line statusline text from a rendered statusline (empty store → "no issues"; stale → disclosure, never just the timestamp). */
export function statuslineText(line: Statusline, issueCount: number, now: number): string {
  const ago = formatAgo(now - line.lastRefreshedAt);
  const stale = line.stale ? " · stale (max-age 120s; manual refresh or the next session event re-reads)" : "";
  if (issueCount === 0) return `beads: no issues · updated ${ago}${stale}`;
  return `beads: ${line.openCount} open · next ${line.nextReadyId ?? "—"} · updated ${ago}${stale}`;
}

/** Explicit error row: never blank (tgo-hv6); carries retries-left and the refresh indicator. */
export function trackerErrorText(message: string, retriesLeft: number, now: number, lastRefreshedAt: number | null): string {
  const short = message === "" ? "unreadable tracker error" : message.slice(0, 160);
  const ago = formatAgo(now - (lastRefreshedAt ?? now));
  return `beads: tracker error (${short}) · retries left ${retriesLeft} · updated ${ago}`;
}

/**
 * Refresh the tracker snapshot (session events + manual). Manual always
 * attempts a fresh read independent of the retry cap
 * (MANUAL_REFRESH_BYPASSES_RETRY_CAP); an exhausted non-manual refresh
 * serves the last-known snapshot (staleness disclosed on it) or the error
 * row when nothing was ever read — never blank.
 */
/** True when text parses as bd JSON (array or object); garbage — notably the
 * "no beads database found" notice bd prints with exit 0 — never reads as
 * an empty store (tgo-88fa probe fix). */
function readsAsBdJson(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) || (typeof parsed === "object" && parsed !== null);
  } catch {
    return false;
  }
}

export function buildTrackerRefresh(cwd: string, runner: BdRunner, manual: boolean, now: number, state: TrackerState): TrackerRefresh {
  // Missing store reads as the explicit error row, never the empty state
  // (F18: "no issues" ONLY when the store exists and reads clean). bd
  // prints its no-database notice with exit 0, so the JSON guard below is
  // the second layer — neither path renders blank or "no issues".
  if (!existsSync(join(cwd, ".beads"))) {
    const message = "beads store missing (.beads/ absent — run bd init via the bootstrap step 3 or manually)";
    state.lastError = message;
    const rec = state.retry.recordFailure();
    void rec;
    const retriesLeft = Math.max(0, TRACKER_READ_RETRY_CAP - state.retry.attempts);
    return { text: trackerErrorText(message, retriesLeft, now, state.snapshot?.lastRefreshedAt ?? null), snapshot: state.snapshot, error: message, retriesLeft };
  }
  if (!manual && state.retry.exhausted) {
    if (state.snapshot !== null) {
      const line = renderStatusline(state.snapshot, { now, maxAgeMs: STALENESS_MAX_AGE_MS });
      return { text: statuslineText(line, state.snapshot.issues.length, now), snapshot: state.snapshot, error: state.lastError, retriesLeft: 0 };
    }
    return {
      text: trackerErrorText(state.lastError ?? "", 0, now, null),
      snapshot: null,
      error: state.lastError,
      retriesLeft: 0,
    };
  }
  const list = runner.run(["list", "--all", "--json"], cwd);
  const ready = runner.run(["ready", "--json"], cwd);
  const unreadable = list.ok && ready.ok && (!readsAsBdJson(list.out) || !readsAsBdJson(ready.out));
  if (!list.ok || !ready.ok || unreadable) {
    const failure = !list.ok ? list.out : !ready.ok ? ready.out : `unreadable tracker output (expected bd JSON): ${(list.out === "" ? ready.out : list.out).slice(0, 160)}`;
    const message = failure === "" ? "bd returned no output" : failure;
    state.lastError = message;
    const rec = state.retry.recordFailure();
    const retriesLeft = Math.max(0, TRACKER_READ_RETRY_CAP - state.retry.attempts);
    void rec;
    if (!manual && state.snapshot !== null) {
      const line = renderStatusline(state.snapshot, { now, maxAgeMs: STALENESS_MAX_AGE_MS });
      return { text: statuslineText(line, state.snapshot.issues.length, now), snapshot: state.snapshot, error: message, retriesLeft };
    }
    return { text: trackerErrorText(message, retriesLeft, now, state.snapshot?.lastRefreshedAt ?? null), snapshot: state.snapshot, error: message, retriesLeft };
  }
  const issues = parseBdIssues(list.out);
  const readyOrder = parseBdIssues(ready.out).map((b) => b.id);
  const current = issues.find((b) => b.status === "in_progress") ?? null;
  const progressPath = current === null ? null : join(".tgo", current.id, "progress.md");
  const snapshot: TrackerSnapshot = {
    projectRoot: cwd,
    issues: issues.map((b) => ({
      id: b.id,
      title: b.title,
      status: toTrackerStatus(b.status),
      assignee: b.assignee,
      priority: b.priority,
      deps: b.deps,
      createdAt: b.createdAt,
    })),
    readyOrder,
    currentTaskId: current?.id ?? null,
    progressPath,
    progressPresent: progressPath === null ? false : existsSync(join(cwd, progressPath)),
    lastRefreshedAt: now,
  };
  state.snapshot = snapshot;
  state.lastError = null;
  state.retry = createReadRetry(TRACKER_READ_RETRY_CAP);
  const line = renderStatusline(snapshot, { now, maxAgeMs: STALENESS_MAX_AGE_MS });
  return { text: statuslineText(line, snapshot.issues.length, now), snapshot, error: null, retriesLeft: TRACKER_READ_RETRY_CAP };
}

// --- F18 on-demand board (dispatch_board; F18-VT-02 lean v1) ---

/**
 * Dep-depth bound for the live board render. Section-7 build-pin shape
 * (F18-VT-02; C3 holds): the VALUE pins at build via PS-GATE-06; the bound
 * plus the truncation disclosure hold now. Pin state: UNVERIFIED.
 */
export const BOARD_DEP_DEPTH_CAP = 3 as const;
/** Pin state of the live board depth bound: UNVERIFIED pending the build pin. */
export const BOARD_DEP_DEPTH_CAP_PIN = "UNVERIFIED" as const;

/** CANDIDATE board disclosures (F13-VH-11): wording earns sign-off at spec
 * review + pre-pilot, never asserted final. */
export const BOARD_ERROR_DISCLOSURE =
  "manual refresh stays available independent of the retry cap (F18-VT-09)" as const;

function formatBoardRow(r: BoardRow): string {
  const deps =
    r.depChain.chain.length === 0
      ? "deps: none"
      : `deps: [${r.depChain.chain.join(", ")}]${r.depChain.truncated ? " (truncated)" : ""}`;
  return `${r.id} - ${r.title} · ${r.status} · ${r.assignee ?? "unassigned"} · ${r.priority ?? "p?"} · ${deps}`;
}

function formatBoardSection(name: string, rows: BoardRow[]): string {
  if (rows.length === 0) return `${name} (0): (none)`;
  return `${name} (${rows.length}):\n${rows.map((r) => `  ${formatBoardRow(r)}`).join("\n")}`;
}

/**
 * Board text from a rendered board: the open/ready/blocked lists
 * (id/title/status/assignee/priority per issue), the next-ready per the bd
 * ready order, the current task plus its progress-file path (or the
 * disclosed absence), and the last-refreshed indicator with the pinned
 * 120s staleness disclosure. Empty store renders "no issues"; zero
 * current renders no highlight — each its disclosed state, none an error.
 */
export function formatBoardText(board: BoardView, line: Statusline, issueCount: number, now: number): string {
  const ago = formatAgo(now - board.lastRefreshedAt);
  const stale = board.stale
    ? ` · stale (max-age 120s; ${board.staleDisclosure ?? "manual refresh or the next session event re-reads"})`
    : "";
  const head =
    issueCount === 0
      ? `beads board: no issues · updated ${ago}${stale}`
      : `beads board: ${line.openCount} open · next ${line.nextReadyId ?? "none"} (${line.tieBreak}) · updated ${ago}${stale}`;
  const current =
    board.current === null
      ? "current: none (zero current tasks: no highlight, not an error)"
      : "progressPath" in board.current
        ? `current: ${board.current.issue.id} - ${board.current.issue.title} · progress ${board.current.progressPath}`
        : `current: ${board.current.issue.id} - ${board.current.issue.title} · progress absent (disclosed)`;
  return [
    head,
    formatBoardSection("open", board.open),
    formatBoardSection("ready", board.ready),
    formatBoardSection("blocked", board.blocked),
    current,
    `dep chains bounded at depth ${BOARD_DEP_DEPTH_CAP} (${BOARD_DEP_DEPTH_CAP_PIN} build pin; truncation disclosed)`,
  ].join("\n");
}

/**
 * On-demand board read (F18-VT-05 manual path): always attempts a fresh
 * read independent of the retry cap (MANUAL_REFRESH_BYPASSES_RETRY_CAP).
 * A failed read renders the explicit error row (never blank, tgo-hv6) with
 * retries-left; the retry is the bounded backoff of the failed read, kept
 * on the passed state. Data scope is the current project's store only
 * (F18-VT-06): the tool takes no path params, so no cross-project read is
 * expressible. Panel mutations are refused by construction (F18-VT-03/04):
 * this tool exposes no mutation params.
 */
export function executeBoardRead(
  runner: BdRunner,
  cwd: string,
  now: number,
  state: TrackerState = createTrackerState(),
): string {
  const refresh = buildTrackerRefresh(cwd, runner, true, now, state);
  if (refresh.snapshot === null) {
    const message = refresh.error === null || refresh.error === "" ? "bd returned no output" : refresh.error;
    return bound(
      `beads board: tracker error (${message.slice(0, 160)}) · retries left ${refresh.retriesLeft} · ${BOARD_ERROR_DISCLOSURE}`,
    );
  }
  const board = renderBoard(refresh.snapshot, { depDepthCap: BOARD_DEP_DEPTH_CAP }, { now, maxAgeMs: STALENESS_MAX_AGE_MS });
  const line = renderStatusline(refresh.snapshot, { now, maxAgeMs: STALENESS_MAX_AGE_MS });
  return bound(formatBoardText(board, line, refresh.snapshot.issues.length, now));
}

/** dispatch_board tool definition: read-only, explicit direct exposure; the tool_call gate still intercepts every call. */
export function buildDispatchBoardTool(): ToolDefinition {
  return {
    name: "dispatch_board",
    label: "Dispatch board",
    description:
      "Render the on-demand beads board for this project (read-only: open/ready/blocked lists with the current task and its progress path; F18-VT-02).",
    parameters: Type.Object({}),
    annotations: { readOnlyHint: true },
    execute: (_toolCallId, _params, _signal, _onUpdate, ctx) => {
      const c = ctx as { cwd: string };
      return Promise.resolve(textResult(executeBoardRead(realBdRunner, c.cwd, Date.now())));
    },
  };
}

/** Push the refreshed presence into the TUI status bar; best-effort (a throw never breaks the turn). */
export function pokeTrackerStatus(ctx: TrackerUi | undefined, cwd: string, manual: boolean, now = Date.now(), runner: BdRunner = realBdRunner): TrackerRefresh {
  const refresh = buildTrackerRefresh(cwd, runner, manual, now, sharedTrackerState);
  try {
    if (ctx !== undefined && ctx.hasUI) ctx.ui.setStatus(TRACKER_STATUS_KEY, refresh.text);
  } catch {
    // Best-effort presence only; the probe text still carries the state.
  }
  return refresh;
}
