// Phase-3 scaffold: the real retrieval path (Exa remote-MCP primary + donsetch lane).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: retrieval) +
// PLAN section 10 item 4 (SETTLED retrieval stack: Exa remote MCP
// mcp.servers.exa type:remote as the zero-paid primary, donsetch kept for
// crawl/PDF and compared in the Phase-2 pilot; G8 native-tools finding
// stands for native provider tools only) +
// docs/features/web-mcp-retrieval.md F10-WR-01 … F10-WR-14 +
// EVIDENCE.md E45 (V1 free Exa = the hosted-MCP path, no API key) + E46
// (V2 shape mcp.servers.<name> with type:remote + url; the Exa hosted MCP
// https://mcp.exa.ai/mcp is no-API-key) + E42 (G8 no-key legs). G8–G12 are
// the exit obligation; Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected records: this module performs no I/O,
// opens no network connection, spawns no subprocess, imports no donsetch
// code, and never invents search results. Order is load-bearing throughout:
// seat gate, then zero-paid gate, then read-only gate, then invocation,
// then stamp, then fallback routing. Live quota and result behavior belong
// to the Phase-2 pilot; here only the config surface and the policy gates
// exist.

import { createHash } from "node:crypto";
import type { SeatId } from "./seats.js";

// --------------------------------------------------- EXA REMOTE MCP (E46) --

// F10-WR-01 + F10-WR-06 + E45/E46 — ZERO-PAID PRIMARY: the Exa hosted MCP
// reached through the V2 remote-server shape. No API key anywhere on this
// surface (E45: "No API key is required"; E46: "No API key required").
export const EXA_MCP_SERVER_NAME = "exa" as const;
export const EXA_MCP_URL = "https://mcp.exa.ai/mcp" as const;

/** V2 remote MCP server shape (E46: mcp.servers.<name> with type:remote + url). */
export interface RemoteMcpServerConfig {
  readonly type: "remote";
  readonly url: string;
}

export const EXA_MCP_SERVER: RemoteMcpServerConfig = {
  type: "remote",
  url: EXA_MCP_URL,
};

/** The mcp.servers.exa config entry the host reads; keyed exactly `exa`. */
export function exaMcpServersEntry(): {
  readonly servers: Readonly<Record<string, RemoteMcpServerConfig>>;
} {
  return { servers: { [EXA_MCP_SERVER_NAME]: EXA_MCP_SERVER } };
}

/** Config-surface check: remote form, https URL, and no key field anywhere. */
export function assertRemoteNoKeyConfig(name: string, candidate: unknown): void {
  const record = candidate as Record<string, unknown>;
  if (typeof candidate !== "object" || candidate === null) {
    throw new Error(`mcp.servers.${name} refused: not an object (E46)`);
  }
  if (record["type"] !== "remote") {
    throw new Error(`mcp.servers.${name} refused: type must be "remote" (E46)`);
  }
  const url = record["url"];
  if (typeof url !== "string" || !url.startsWith("https://")) {
    throw new Error(`mcp.servers.${name} refused: url must be https (E46)`);
  }
  if ("apiKey" in record || "api_key" in record || "key" in record) {
    throw new Error(`mcp.servers.${name} refused: zero-paid surface carries no key (E45)`);
  }
}

// ------------------------------------------------- DONSETCH SUBPROCESS LANE --

// F10-WR-02 — THIN ADAPTER, SUBPROCESS FORM: our policy adapter shells out
// to the donsetch CLI/MCP subprocess. NEVER linked as a library
// (separate-process AGPL boundary per F6-Q5; F10-WR-11 sign-off gates any
// shared build). This module imports no donsetch code; the lane below is
// the crawl/PDF lane the settled decision keeps beside the Exa primary.
export type DonsetchLane = "fetch" | "crawl" | "pdf";

export interface DonsetchInvocation {
  readonly form: "subprocess";
  readonly runner: "donsetch";
  readonly lane: DonsetchLane;
  readonly target: string;
  readonly argv: readonly string[];
}

/** Frozen runner descriptor: the production seam only ever spawns. */
export const DONSETCH_RUNNER = Object.freeze({
  command: "donsetch",
  form: "subprocess",
} as const);

export function buildDonsetchInvocation(
  lane: DonsetchLane,
  target: string,
): DonsetchInvocation {
  if (target.trim().length === 0) {
    throw new Error("donsetch invocation refused: empty target (F10-WR-12)");
  }
  return {
    form: DONSETCH_RUNNER.form,
    runner: DONSETCH_RUNNER.command,
    lane,
    target,
    argv: Object.freeze([DONSETCH_RUNNER.command, lane, target]),
  };
}

/** Production-seam guard: a library-link proposal is refused, never adapted. */
export function guardProductionSeam(proposed: { readonly form: string }): void {
  if (proposed.form !== "subprocess") {
    throw new Error(
      `donsetch form "${proposed.form}" refused: separate-process-only per F6-Q5 (F10-WR-02)`,
    );
  }
}

// ------------------------------------------------------------ SEAT MATRIX --

// F10-WR-03 — PER-SEAT ACCESS SURFACES: Seeker full retrieval; Writer
// Context7-direct (docs) plus approved adapter lookups; Dispatcher/Expert
// list-only (titles + URLs + snippets, no raw fetch); no seat via bash.
export type RetrievalOp = "search" | "fetch" | "docs" | "list";

export type SeatAccess = "allow" | "deny" | "approved-only";

export function seatRetrievalAccess(seat: SeatId, op: RetrievalOp): SeatAccess {
  if (seat === "seeker") return "allow";
  if (seat === "writer") {
    if (op === "docs" || op === "list") return "allow";
    return "approved-only";
  }
  if (op === "list") return "allow";
  return "deny";
}

/** Writer lookup approval (F10-Q7): exactly two bounded sources admit. */
export interface WriterLookupApproval {
  /** Named in the approved plan or delegation envelope (F3/F1 composition). */
  readonly namedInEnvelope: boolean;
  /** On the user's standing allowlist (user-only to edit per F2-Q6). */
  readonly onStandingAllowlist: boolean;
}

export function isApprovedLookup(approval: WriterLookupApproval): boolean {
  return approval.namedInEnvelope || approval.onStandingAllowlist;
}

export function assertWriterLookup(approval: WriterLookupApproval): void {
  if (!isApprovedLookup(approval)) {
    throw new Error(
      "writer lookup blocked: neither named in the envelope nor on the standing allowlist (F10-WR-03)",
    );
  }
}

/** No seat reaches the web through bash — the denial is unconditional. */
export function assertNoBashWeb(seat: SeatId): void {
  throw new Error(`bash web blocked for ${seat}: no seat retrieves via bash (F10-WR-03)`);
}

// F10-WR-03 + F10-Q10 — LIST-ONLY SNIPPET BOUND: bounded and disclosed in
// the evidence record. The 280-char bound is the given build pin.
export const LIST_SNIPPET_MAX = 280 as const;

export interface BoundedSnippet {
  readonly text: string;
  readonly bound: number;
  readonly truncated: boolean;
}

export function boundSnippet(snippet: string): BoundedSnippet {
  if (snippet.length <= LIST_SNIPPET_MAX) {
    return { text: snippet, bound: LIST_SNIPPET_MAX, truncated: false };
  }
  return { text: snippet.slice(0, LIST_SNIPPET_MAX), bound: LIST_SNIPPET_MAX, truncated: true };
}

// ------------------------------------------------- CITATIONS + EVIDENCE STAMPS --

// F10-WR-09 — CITATION DISCIPLINE: source URL + retrieval time + content
// hash/length binding on every result, so conflicting content is detectable
// after the fact.
export interface EvidenceStamp {
  readonly url: string;
  readonly retrievedAt: string;
  readonly sha256: string;
  readonly length: number;
}

export function stampEvidence(input: {
  readonly url: string;
  readonly retrievedAt: string;
  readonly content: string;
}): EvidenceStamp {
  if (input.url.trim().length === 0) {
    throw new Error("evidence stamp refused: missing source URL (F10-WR-09)");
  }
  return {
    url: input.url,
    retrievedAt: input.retrievedAt,
    sha256: createHash("sha256").update(input.content, "utf8").digest("hex"),
    length: Buffer.byteLength(input.content, "utf8"),
  };
}

/** Divergent tier content: both records kept and flagged — never a silent winner. */
export function recordDivergence(
  first: EvidenceStamp,
  second: EvidenceStamp,
): { readonly flagged: true; readonly records: readonly [EvidenceStamp, EvidenceStamp] } {
  return { flagged: true, records: [first, second] };
}

// ------------------------------------------- FALLBACK CHAIN + EXHAUSTION --

// F10-WR-06 — SEARCH SLOT: Exa anonymous primary + Parallel anonymous named
// fallback (429/empty triggers the fall; never eager-chaining). Lane IDs
// only — no endpoint is touched here; the pilot proves live behavior.
export const SEARCH_CHAIN = ["exa-mcp", "parallel-fallback"] as const;

export type SearchTier = (typeof SEARCH_CHAIN)[number];

/** Next tier after a failure, or null when the chain is exhausted. */
export function nextTier(
  chain: readonly string[],
  failedTier: string,
): string | null {
  const index = chain.indexOf(failedTier);
  if (index === -1 || index + 1 >= chain.length) return null;
  return chain[index + 1];
}

export interface FailureRecord {
  readonly tier: string;
  /** Verbatim outcome: 429, 403, captcha, or the suspected-degraded kind. */
  readonly status: string;
  readonly action: "back-off-and-fall";
}

/** 429/403/captcha outcomes record VERBATIM, back off, and fall down-chain. */
export function recordFailure(tier: string, status: string): FailureRecord {
  if (status.trim().length === 0) {
    throw new Error("failure record refused: status must be verbatim (F10-WR-08)");
  }
  return { tier, status, action: "back-off-and-fall" };
}

/** Empty/paywall-stub/truncated results are suspected-degraded, never clean. */
export function recordDegraded(tier: string, kind: string): FailureRecord {
  return recordFailure(tier, `suspected-degraded:${kind}`);
}

// F10-WR-08 — EXHAUSTION: plan-time criticality governs; a seat never
// self-labels. An uncovered demand fails CLOSED: acceptance-critical, the
// affected branch stops, and the gap discloses.
export type PlanCriticality = "critical" | "non-critical" | "uncovered";

export interface ExhaustionVerdict {
  readonly outcome: "stop-branch" | "proceed-disclosed";
  readonly disclosure: string;
}

export function resolveExhaustion(criticality: PlanCriticality): ExhaustionVerdict {
  if (criticality === "non-critical") {
    return {
      outcome: "proceed-disclosed",
      disclosure:
        "retrieval chain exhausted on a non-acceptance-critical gap; reversible work proceeds with the gap disclosed (F10-WR-08)",
    };
  }
  return {
    outcome: "stop-branch",
    disclosure:
      criticality === "uncovered"
        ? "retrieval chain exhausted on an uncovered demand: fail-closed as acceptance-critical; affected branch stops with the gap disclosed (F10-WR-08)"
        : "retrieval chain exhausted on an acceptance-critical gap; affected branch stops with the gap disclosed (F10-WR-08)",
  };
}

// ------------------------------------------------- ZERO-PAID + READ-ONLY --

// F10-WR-04 — ZERO-PAID DEFAULT: no paid endpoint touched, no auto paid
// escalation ever; always-trust never authorizes paid fallback.
export type PaidRoute = "off" | "explicitly-authorized";

export function resolvePaidRoute(input: {
  readonly explicitAuthorization: boolean;
}): PaidRoute {
  return input.explicitAuthorization ? "explicitly-authorized" : "off";
}

// F10-WR-10 — READ-ONLY RETRIEVAL: no posts, form submissions,
// state-changing calls, or external side effects.
const READ_METHODS: readonly string[] = ["GET", "HEAD", "read"];

export function assertReadOnly(method: string): void {
  if (!READ_METHODS.includes(method)) {
    throw new Error(`retrieval method "${method}" blocked: read-only retrieval (F10-WR-10)`);
  }
}

// ------------------------------------------------------- AGPL SHIP GATE --

// F10-WR-11 — AGPL SIGN-OFF GATE: the written user-signed boundary review
// gates shipping and any shared build ("if it could leave, it is shared").
// Pure-local fixtures and local-only CI artifacts count as internal
// build-time testing, which proceeds with the pinned artifact.
export function shipAllowed(input: {
  readonly sharedArtifact: boolean;
  readonly userSignedReview: boolean;
}): boolean {
  if (!input.sharedArtifact) return true;
  return input.userSignedReview;
}
