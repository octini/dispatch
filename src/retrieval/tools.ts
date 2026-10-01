// Live Pi retrieval tools (F10-WR-02/12; F2-PE-13).
//
// web_search / web_fetch / web_crawl registered on the host behind the F2
// gate: the tool_call hook stays the enforcement (this module never
// authorizes by name); execute re-maps the F2-PE-13 quadruple
// (capability + operation + arguments + resolved-targets) and runs the
// subprocess adapter (donsetch CLI/MCP subprocess ONLY — never linked,
// F6-Q5/F10-WR-02).
//
// F2-PE-13 mapping per tool:
//   web_search: capability=web_search, operation=search (docs=true -> docs),
//     arguments={query[, docs]}, resolved-targets=URL/host validation below.
//   web_fetch: capability=web_fetch, operation=fetch (docs=true -> docs),
//     arguments={url[, docs]}, resolved-targets=the URL/host (http(s) only).
//   web_crawl: capability=web_crawl, operation=crawl,
//     arguments={url}, resolved-targets=the URL/host (http(s) only).
// Unknown tools never reach here: the gate parks them (deny-log-and-park).
//
// Seat matrix (F10-WR-03, via the adapter): Seeker = full retrieval; Writer
// = Context7-direct (docs=true) plus approval-live lookups (adapter-owned;
// without task-record approvals plumbed, non-Context7 Writer lookups refuse
// fail-closed with disclosure — see WRITER_APPROVAL_GAP); Dispatcher/Expert
// = list-only (titles + URLs + bounded snippets, F10-Q10; docs=true refused
// for list-only seats here so no full body leaks past the bound).
//
// Fallback chain per the F10 stack (SCHED-09 user word 2026-09-28):
// donsetch subprocess primary -> markdown.new -> Context7; reserves ONLY on
// the documented exhaustion trail (adapter-owned, F10-WR-08). Caps are the
// SCHED-07 probe pins (retrieval/stack.ts), UNVERIFIED-marked where the
// record marks them. Gap disclosure per F10-Q8/Q18 (adapter-owned);
// acceptance-critical gaps park fail-closed.
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { runRetrieval, surfaceFor, type RetrievalOperation } from "../adapter/donsetch-adapter.js";
import type { SeatId } from "../config.js";
import type { PermissionGate } from "../permission-gate.js";
import { seatForSession } from "../pi-seat.js";

/** F2-PE-13 capability->operation base map (docs flag upgrades to docs). */
export const RETRIEVAL_TOOL_OPERATIONS: Record<string, RetrievalOperation> = {
  web_search: "search",
  web_fetch: "fetch",
  web_crawl: "crawl",
};

export function isRetrievalTool(tool: string): boolean {
  return tool in RETRIEVAL_TOOL_OPERATIONS;
}

/** F2-PE-13 operation mapping for the gate + execute (docs=true selects the
 * versioned-docs operation for the Context7 tier; unknown tools read "call"
 * and the gate parks them). */
export function retrievalOperationFor(tool: string, args: Record<string, unknown>): RetrievalOperation | "call" {
  const base = RETRIEVAL_TOOL_OPERATIONS[tool];
  if (base === undefined) return "call";
  if (args["docs"] === true) return "docs";
  return base;
}

/** Resolved-target validation (F2-PE-13): no fetch beyond the seat policy.
// Search takes a query; fetch/crawl take an absolute http(s) URL. Anything
// else refuses fail-closed here, before the subprocess runs. */
export interface ResolvedRetrievalTarget {
  target: string;
  host: string;
}

const MAX_TARGET_LEN = 512;

export function checkRetrievalTarget(tool: string, params: Record<string, unknown>): ResolvedRetrievalTarget {
  const query = typeof params["query"] === "string" ? params["query"] : "";
  const url = typeof params["url"] === "string" ? params["url"] : "";
  if (tool === "web_search") {
    const q = (url !== "" ? url : query).trim();
    if (q.length === 0 || q.length > MAX_TARGET_LEN) {
      throw new Error(`${tool} refused: query must be a non-empty string up to ${MAX_TARGET_LEN} chars`);
    }
    return { target: q, host: hostOf(q) };
  }
  const u = url.trim();
  if (u.length === 0 || u.length > MAX_TARGET_LEN) {
    throw new Error(`${tool} refused: url must be a non-empty string up to ${MAX_TARGET_LEN} chars`);
  }
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    throw new Error(`${tool} refused: url must be an absolute http(s) URL`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${tool} refused: url scheme ${parsed.protocol} blocked — http(s) only, no fetch beyond the seat policy (F10-WR-03)`);
  }
  return { target: u, host: parsed.host };
}

function hostOf(q: string): string {
  try {
    const parsed = new URL(q);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.host;
    return "";
  } catch {
    return "";
  }
}

/** Writer approval plumbing gap (fail-closed, disclosed): the adapter's
// task-scoped approved lookups (F10-Q7 named-in-plan/standing-allowlist with
// task expiry + the revocation split) need the task record at call time;
// the tool context carries no task record, so non-Context7 Writer lookups
// refuse with disclosure instead of self-attesting approval. The Dispatcher
// routes added evidence (seeker instructions). */
export const WRITER_APPROVAL_GAP =
  "writer lookup refused: Context7-direct (docs=true) or an approval-live lookup only (F10-WR-03); approvals ride the task record, which the tool context does not carry — request added evidence through the Dispatcher" as const;

/** Bounded tool-result surface: retrieval bodies stay usable without flooding context. */
export const RETRIEVAL_OUTPUT_BOUND = 8000 as const;

function bound(text: string): string {
  return text.length > RETRIEVAL_OUTPUT_BOUND ? `${text.slice(0, RETRIEVAL_OUTPUT_BOUND)}…[truncated]` : text;
}

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

function renderOutcome(tool: string, result: ReturnType<typeof runRetrieval>): string {
  const lines = [`${result.outcome}: ${result.reason}`];
  if (result.stamp !== undefined) {
    const s = result.stamp;
    lines.push(
      `evidence: url=${s.url} retrievedAt=${s.retrievedAt} source=${s.source} seat:taskId=${s.sessionProvenance} sha256=${s.contentHash} length=${s.contentLength}${s.snippetBound !== undefined ? ` snippetBound=${s.snippetBound}` : ""}`,
    );
  }
  if (result.body !== undefined) lines.push(bound(result.body));
  if (result.disclosure !== undefined) lines.push(`disclosure: ${result.disclosure}`);
  if (result.failureTrail.length > 0) {
    lines.push(`trail: ${result.failureTrail.map((f) => `${f.tier}/${f.status}`).join(", ")}`);
  }
  void tool;
  return lines.join("\n");
}

/** Build the three live retrieval tools. getGate reads the session gate
 * lazily (fail-closed when session_start did not run); seat derives from
 * the session (spawned sessions evaluate under DISPATCH_SEAT). */
export function buildRetrievalTools(getGate: () => PermissionGate): ToolDefinition[] {
  const executeFor = (tool: string) => {
    return (toolCallId: string, params: unknown, _signal: unknown, _onUpdate: unknown, ctx: unknown) => {
      const p = ((params ?? {}) as Record<string, unknown>);
      if (p["docs"] !== undefined && typeof p["docs"] !== "boolean") {
        return Promise.resolve(textResult(`refused: ${tool} docs flag must be a boolean`));
      }
      let resolved: ResolvedRetrievalTarget;
      try {
        resolved = checkRetrievalTarget(tool, p);
      } catch (err) {
        return Promise.resolve(textResult(`refused: ${err instanceof Error ? err.message : "invalid arguments"}`));
      }
      const operation = retrievalOperationFor(tool, p);
      if (operation === "call") {
        return Promise.resolve(textResult(`refused: unknown retrieval tool ${tool} — parked pending mapping (F10-WR-12)`));
      }
      const seat = seatForSession(ctx as unknown as ExtensionContext | undefined);
      const c = ctx as { cwd: string };
      // List-only seats never take the docs operation here: docs would serve
      // a full body past the F10-Q10 bound (the adapter projects search
      // only), so refuse up front rather than leak.
      if (operation === "docs" && surfaceFor(seat as SeatId) === "list-only") {
        return Promise.resolve(
          textResult(`refused: ${seat} is list-only: titles + URLs + bounded snippets only, no raw fetch (F10-WR-03)`),
        );
      }
      let gate: PermissionGate;
      try {
        gate = getGate();
      } catch (err) {
        return Promise.resolve(textResult(`refused (fail-closed): ${err instanceof Error ? err.message : "gate not attached"}`));
      }
      const result = runRetrieval(
        {
          seat: seat as SeatId,
          capability: tool,
          operation,
          args: { ...p },
          cwd: c.cwd,
          taskId: toolCallId,
          scopePaths: [],
          target: resolved.target,
        },
        { gate },
      );
      // Writer approval-plumbing disclosure (F10-WR-03/F10-Q7): the adapter's
      // generic refusal names the rule; the tool surface renders the WHY —
      // approvals ride the task record, which the tool context does not
      // carry, so non-Context7 Writer lookups refuse fail-closed here.
      if (result.outcome === "refused" && seat === "writer" && result.reason.includes("approval-live lookup")) {
        return Promise.resolve(textResult(`${renderOutcome(tool, result)}\ndisclosure: ${WRITER_APPROVAL_GAP}`));
      }
      return Promise.resolve(textResult(renderOutcome(tool, result)));
    };
  };
  return [
    {
      name: "web_search",
      label: "Web search",
      description: "Search the web via the F10 keyless trio (donsetch scraped-SERP -> markdown.new -> Context7; docs=true for versioned Context7 docs). Seat matrix applies; evidence stamped; seat-config grants apply.",
      parameters: Type.Object({
        query: Type.String(),
        docs: Type.Optional(Type.Boolean()),
      }),
      annotations: { readOnlyHint: true },
      execute: executeFor("web_search"),
    },
    {
      name: "web_fetch",
      label: "Web fetch",
      description: "Fetch an http(s) URL via the F10 chain (resolved-target validated; no fetch beyond the seat policy). List-only seats refused. Seat-config grants apply.",
      parameters: Type.Object({
        url: Type.String(),
        docs: Type.Optional(Type.Boolean()),
      }),
      annotations: { readOnlyHint: true },
      execute: executeFor("web_fetch"),
    },
    {
      name: "web_crawl",
      label: "Web crawl",
      description: "Crawl an http(s) URL via the donsetch subprocess tier (Seeker-full surface; list-only seats refused). Seat-config grants apply.",
      parameters: Type.Object({
        url: Type.String(),
      }),
      annotations: { readOnlyHint: true },
      execute: executeFor("web_crawl"),
    },
  ];
}
