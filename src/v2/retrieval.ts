// Phase-3 scaffold: the real retrieval path (Option-B chain: 2.4.4 native
// websearch/webfetch primary + donsetch deep-crawl/PDF lane; Exa entry below
// is the keyed BYOK diversity slot, NOT an anonymous primary).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: retrieval) +
// PLAN section 10 item 4 as amended Option B 2026-12-06 (USER-APPROVED:
// 2.4.4 native websearch/webfetch primary; donsetch integrated as the
// deep-crawl/PDF lane; Exa/Parallel keyed BYOK diversity slots — the Exa
// remote-MCP entry below is the BYOK slot under the two-gate, not an
// anonymous primary; G8 native-tools finding stands for native provider
// tools only) +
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

// F10-WR-01 (Option B) + F10-WR-06 + E45/E46 — KEYED BYOK SLOT: the Exa
// hosted MCP reached through the V2 remote-server shape. The native
// websearch/webfetch is the PRIMARY (Option-B amendment 2026-12-06); this
// Exa surface is the keyed BYOK diversity slot governed by the grant + key
// two-gate below — a key without a grant stays disabled, a grant without a
// key fails auth. (Pre-Option-B "zero-paid primary" framing superseded.)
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
/** Subprocess adapter lanes (Stage B FIX 1): fetch/crawl/pdf (MCP-lane
 * heritage) plus search (the `donsetch search` CLI the dispatch_retrieve
 * tool shells). The guard still enforces the subprocess form only. */
export type DonsetchLane = "fetch" | "crawl" | "pdf" | "search";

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

// --------------------------------- OPTION-B CHAIN KERNEL (STAGE A, dispatch-43u) --

// F10-WR-01 as amended 2026-12-06 (Option B, USER-APPROVED; see
// docs/features/web-mcp-retrieval.md section 2.1 and the DECISIONS row):
// the 2.4.4 native websearch/webfetch is PRIMARY (search + fetch lanes);
// Context7 serves versioned docs; donsetch is INTEGRATED as the
// deep-crawl/PDF lane (the user's rationale: the native search's depth
// limits — the Reddit-post example); Exa/Parallel REMAIN keyed BYOK
// diversity slots; the Tavily/Firecrawl reserves are UNCHANGED
// (documented exhaustion only); Brave/Serper STAY disqualified.
//
// Kernel placement decision (recorded): the chain kernel lives IN this
// module (extension, not a new src/v2/retrieval-stack.ts) — one kernel,
// one import surface, beside the seat/stamp/fallback/ship gates it
// composes with. Pure in-memory kernel: no I/O, no network, no spawn.

export type RetrievalLane = "search" | "fetch" | "docs";

export type TierKind = "native" | "mcp" | "subprocess" | "http";

export type CapSource = "shared-pool" | "byok" | "reserve-pool" | "unbounded";

export interface TierDescriptor {
  readonly id: string;
  readonly lane: RetrievalLane | "reserve";
  readonly kind: TierKind;
  readonly byok: boolean;
  readonly capSource: CapSource;
}

/** Pinned Option-B tier registry: id -> descriptor. Order lives in the lane chains below. */
export const TIER_REGISTRY: Readonly<Record<string, TierDescriptor>> = Object.freeze({
  "native-websearch": { id: "native-websearch", lane: "search", kind: "native", byok: false, capSource: "unbounded" },
  "donsetch-search": { id: "donsetch-search", lane: "search", kind: "subprocess", byok: false, capSource: "shared-pool" },
  exa: { id: "exa", lane: "search", kind: "mcp", byok: true, capSource: "byok" },
  parallel: { id: "parallel", lane: "search", kind: "http", byok: true, capSource: "byok" },
  "native-webfetch": { id: "native-webfetch", lane: "fetch", kind: "native", byok: false, capSource: "unbounded" },
  "donsetch-fetch": { id: "donsetch-fetch", lane: "fetch", kind: "subprocess", byok: false, capSource: "shared-pool" },
  "markdown.new": { id: "markdown.new", lane: "fetch", kind: "http", byok: false, capSource: "shared-pool" },
  jina: { id: "jina", lane: "fetch", kind: "http", byok: false, capSource: "shared-pool" },
  tinyfish: { id: "tinyfish", lane: "fetch", kind: "http", byok: false, capSource: "shared-pool" },
  context7: { id: "context7", lane: "docs", kind: "mcp", byok: false, capSource: "shared-pool" },
  tavily: { id: "tavily", lane: "reserve", kind: "http", byok: false, capSource: "reserve-pool" },
  firecrawl: { id: "firecrawl", lane: "reserve", kind: "http", byok: false, capSource: "reserve-pool" },
});

/** Search lane (WR-06 as amended): native primary, donsetch deep-crawl/search, Exa BYOK, Parallel BYOK fallback. */
export const SEARCH_LANE_CHAIN = ["native-websearch", "donsetch-search", "exa", "parallel"] as const;

/** Fetch lane (WR-07 as amended): native primary, donsetch crawl/PDF, then the pinned keyless fetch chain. */
export const FETCH_LANE_CHAIN = [
  "native-webfetch",
  "donsetch-fetch",
  "markdown.new",
  "jina",
  "tinyfish",
] as const;

/** Docs lane (WR-05 as amended): Context7 serves versioned docs. */
export const DOCS_LANE_CHAIN = ["context7"] as const;

/** Reserves (WR-01/08, UNCHANGED by the amendment): documented-exhaustion activation only, never silent. */
export const RESERVE_CHAIN = ["tavily", "firecrawl"] as const;

/** Full pinned order: search lane, fetch lane, docs lane, reserves. */
export const RETRIEVAL_CHAIN: readonly string[] = Object.freeze([
  ...SEARCH_LANE_CHAIN,
  ...FETCH_LANE_CHAIN,
  ...DOCS_LANE_CHAIN,
  ...RESERVE_CHAIN,
]);

/** Disqualified defaults (WR-01): never chain-eligible, not relitigated here. */
export const DISQUALIFIED_TIERS: readonly string[] = Object.freeze(["brave", "serper"]);

/** Chain-eligibility refusal for a disqualified tier name. */
export function assertTierNotDisqualified(tierId: string): void {
  if ((DISQUALIFIED_TIERS as readonly string[]).includes(tierId)) {
    throw new Error(`retrieval tier "${tierId}" refused: disqualified default (F10-WR-01)`);
  }
}

function laneChain(lane: RetrievalLane): readonly string[] {
  if (lane === "search") return SEARCH_LANE_CHAIN;
  if (lane === "fetch") return FETCH_LANE_CHAIN;
  return DOCS_LANE_CHAIN;
}

/** Lane chain owning a tier id: the lane chain for lane tiers, the reserve
 * chain for reserves, empty for unknown tiers. */
export function laneChainForTier(tierId: string): readonly string[] {
  const descriptor = TIER_REGISTRY[tierId];
  if (descriptor === undefined) return [];
  if (descriptor.lane === "reserve") return RESERVE_CHAIN;
  return laneChain(descriptor.lane);
}

// ------------------------------------------- KEYED-GRANT TWO-GATE (WR-04) --

// Port of the Pi-era stack.ts:107-143 shape into the V2 kernel.
//
// THE TWO-GATE: the GRANT (the BYOK tier enabled) + the KEY (the actual key
// present). The grant enables the tier in the chain; the key authenticates
// the call. A grant WITHOUT a key -> the tier is chain-eligible but the
// call fails auth (the failure records verbatim). A key WITHOUT a grant ->
// the tier stays DISABLED (the grant is the authority).
//
// BYOK STORAGE SHAPE (decision recorded): keys live in the CONFIG's MCP
// server env (the standard MCP pattern — the donsetch/exa MCP servers take
// their keys via env). The kernel NEVER holds key VALUES: the grant is a
// boolean, key presence is a boolean checked at the config layer, and both
// cross this boundary as booleans only.

/** BYOK grant record: booleans only — never a key value. */
export interface ByokGrant {
  readonly granted: boolean;
  readonly revoked?: boolean;
  readonly expiresAt?: string;
}

/** Key-presence record: booleans only, read at the config layer. Never key values. */
export interface ByokKeyPresence {
  readonly exa: boolean;
  readonly parallel: boolean;
}

/** BYOK storage decision record line: env-held keys, boolean-only kernel. */
export const BYOK_STORAGE_DECISION =
  "BYOK keys live in the config MCP server env (standard MCP pattern); the kernel holds grant booleans + key-presence booleans only, never key values (F10-WR-04)" as const;

/** Grant liveness: ungranted, revoked, or stale (expired) grants never open the chain. */
export function isByokGrantLive(grant: ByokGrant | undefined, nowIso?: string): boolean {
  if (grant === undefined) return false;
  if (grant.granted !== true) return false;
  if (grant.revoked === true) return false;
  if (grant.expiresAt !== undefined) {
    const now = nowIso ?? new Date().toISOString();
    const expiry = Date.parse(grant.expiresAt);
    const at = Date.parse(now);
    if (Number.isNaN(expiry) || Number.isNaN(at)) return false;
    if (at >= expiry) return false;
  }
  return true;
}

/** Revocation clears the grant: the tier drops from the chain (WR-04). */
export function revokeByokGrant(
  grants: Partial<Record<string, ByokGrant>> | undefined,
  tier: string,
): Partial<Record<string, ByokGrant>> {
  return { ...(grants ?? {}), [tier]: { granted: false, revoked: true } };
}

export interface LaneFallbackGate {
  readonly grants?: Partial<Record<string, ByokGrant>>;
  readonly nowIso?: string;
  readonly documentedExhaustion?: boolean;
}

/** Chain eligibility for one tier: BYOK tiers need a live grant; reserves
 * need documented exhaustion; unknown tiers park fail-closed (WR-12). Key
 * presence deliberately NEVER enables a tier — the grant is the authority. */
export function isTierChainEligible(tierId: string, gate?: LaneFallbackGate): boolean {
  const descriptor = TIER_REGISTRY[tierId];
  if (descriptor === undefined) return false;
  if (descriptor.lane === "reserve") return gate?.documentedExhaustion === true;
  if (descriptor.byok) return isByokGrantLive(gate?.grants?.[tierId], gate?.nowIso);
  return true;
}

/** Lane fallback resolution (WR-06/08): the single next ELIGIBLE tier after
 * the failure, or null when the lane is exhausted. Never eager-chains (one
 * tier per fall); reserves engage only through resolveLaneFallback on
 * documented exhaustion. */
export function nextTierInLane(
  lane: RetrievalLane,
  failedTier: string,
  gate?: LaneFallbackGate,
): string | null {
  const chain = laneChain(lane);
  const index = chain.indexOf(failedTier);
  if (index === -1 || index + 1 >= chain.length) return null;
  for (const candidate of chain.slice(index + 1)) {
    if (isTierChainEligible(candidate, gate)) return candidate;
  }
  return null;
}

/** Lane fallback with reserve engagement: lane-next first; when the lane is
 * exhausted AND exhaustion is documented, the reserve chain head engages;
 * a failed reserve falls within the reserve chain. Reserves never engage
 * without documented exhaustion (WR-01/08). */
export function resolveLaneFallback(
  lane: RetrievalLane,
  failedTier: string,
  gate?: LaneFallbackGate,
): string | null {
  const descriptor = TIER_REGISTRY[failedTier];
  if (descriptor !== undefined && descriptor.lane === "reserve") {
    if (gate?.documentedExhaustion !== true) return null;
    return nextTier(RESERVE_CHAIN, failedTier);
  }
  if (!laneChain(lane).includes(failedTier)) {
    return null;
  }
  const laneNext = nextTierInLane(lane, failedTier, gate);
  if (laneNext !== null) return laneNext;
  if (gate?.documentedExhaustion === true && isTierChainEligible(RESERVE_CHAIN[0], gate)) {
    return RESERVE_CHAIN[0];
  }
  return null;
}

/** Call-time auth for a BYOK tier (second gate): a live grant WITHOUT a key
 * fails auth — the tier was chain-eligible but the call cannot authenticate
 * (the caller records the failure verbatim). A key WITHOUT a live grant
 * stays disabled — the grant is the authority. */
export function assertByokCallAuth(tierId: string, grant: ByokGrant | undefined, hasKey: boolean): true {
  if (!isByokGrantLive(grant)) {
    throw new Error(`BYOK tier "${tierId}" blocked: no live grant — a key without a grant stays disabled (F10-WR-04)`);
  }
  if (hasKey !== true) {
    throw new Error(
      `BYOK tier "${tierId}" auth failed: live grant without a key — chain-eligible but the call fails auth; record verbatim (F10-WR-04)`,
    );
  }
  return true;
}

// ------------------------------------------------ QUOTA LEDGER (WR-04/05/08) --

// Port of the Pi-era stack.ts:33-72,101-199 shape into the V2 kernel:
// caps are CONFIG-DATA; the anonymous tiers form ONE SHARED POOL; the BYOK
// tiers hold their own pools; the unbounded tiers (native) hold no cap.

// SPEC-SOURCED reserve defaults (distinction recorded): the spec states
// Tavily/Firecrawl keyless 1k credits/mo each (web-mcp-retrieval.md:135-136),
// so the caps config carries them as DOCUMENTED defaults — not invented
// values. Config (reserveCaps) overrides per tier; absent override keeps
// the documented default.
export const RESERVE_DEFAULT_CAPS: Readonly<Record<string, number>> = Object.freeze({
  tavily: 1000,
  firecrawl: 1000,
});

/** Quota caps: config-data. Absent values mean uncapped — the absence is disclosed, never invented. */
export interface QuotaCapsConfig {
  /** One shared pool across all shared-pool tiers and all seats (WR-04). */
  readonly sharedPoolCap?: number;
  /** Per-tier pools for BYOK tiers (WR-04). */
  readonly byokCaps?: Readonly<Partial<Record<string, number>>>;
  /** Per-tier overrides for the keyless reserve pools; absent keeps the spec-sourced default (WR-01/08). */
  readonly reserveCaps?: Readonly<Partial<Record<string, number>>>;
  /** Probe calls budget separately from operational calls (WR-08). */
  readonly probeBudgetCap?: number;
  /** Low-pool disclosure threshold: remaining-at-or-below fires (WR-04). */
  readonly lowPoolThreshold?: number;
}

export interface QuotaLedger {
  sharedUsed: number;
  sharedPerSeat: Record<string, number>;
  byokUsed: Record<string, number>;
  byokPerSeat: Record<string, number>;
  reserveUsed: Record<string, number>;
  reservePerSeat: Record<string, number>;
  nativePerSeat: Record<string, number>;
  probeUsed: number;
  probePerSeat: Record<string, number>;
}

export type RetrievalCallKind = "operational" | "probe";

/** Fresh ledger: zero usage, empty per-seat attribution. */
export function createQuotaLedger(): QuotaLedger {
  return {
    sharedUsed: 0,
    sharedPerSeat: {},
    byokUsed: {},
    byokPerSeat: {},
    reserveUsed: {},
    reservePerSeat: {},
    nativePerSeat: {},
    probeUsed: 0,
    probePerSeat: {},
  };
}

export interface CapVerdict {
  readonly allowed: boolean;
  readonly disclosure: string;
}

/** Cap check for one tier: unbounded tiers never cap; shared-pool tiers draw
 * the one shared pool; BYOK tiers draw their own pool; reserve tiers draw
 * the keyless-capped pool (spec-sourced default, config override).
 * Unknown tiers park fail-closed (WR-12). Absent caps disclose uncapped —
 * never invented. */
export function checkCap(ledger: QuotaLedger, caps: QuotaCapsConfig, tierId: string): CapVerdict {
  const descriptor = TIER_REGISTRY[tierId];
  if (descriptor === undefined) {
    return {
      allowed: false,
      disclosure: `quota check parked fail-closed: unknown tier "${tierId}" (F10-WR-12)`,
    };
  }
  if (descriptor.capSource === "unbounded") {
    return { allowed: true, disclosure: `tier "${tierId}" is unbounded (native): no cap (F10-WR-04)` };
  }
  if (descriptor.capSource === "byok") {
    const cap = caps.byokCaps?.[tierId];
    if (cap === undefined) {
      return { allowed: true, disclosure: `tier "${tierId}" BYOK pool uncapped: no per-tier cap configured; absence disclosed (F10-WR-04)` };
    }
    const used = ledger.byokUsed[tierId] ?? 0;
    if (used >= cap) {
      return { allowed: false, disclosure: `tier "${tierId}" BYOK pool exhausted (${used}/${cap}): quota failure discloses, never assumes (F10-WR-04)` };
    }
    return { allowed: true, disclosure: `tier "${tierId}" BYOK pool holds (${used}/${cap}) (F10-WR-04)` };
  }
  if (descriptor.capSource === "reserve-pool") {
    const cap = caps.reserveCaps?.[tierId] ?? RESERVE_DEFAULT_CAPS[tierId];
    if (cap === undefined) {
      return { allowed: true, disclosure: `tier "${tierId}" reserve pool uncapped: no per-tier cap configured and no spec-sourced default; absence disclosed (F10-WR-01)` };
    }
    const used = ledger.reserveUsed[tierId] ?? 0;
    if (used >= cap) {
      return { allowed: false, disclosure: `tier "${tierId}" reserve pool exhausted (${used}/${cap}): quota failure discloses, never assumes (F10-WR-01/08)` };
    }
    return { allowed: true, disclosure: `tier "${tierId}" reserve pool holds (${used}/${cap}) (F10-WR-01)` };
  }
  if (caps.sharedPoolCap === undefined) {
    return { allowed: true, disclosure: "shared pool uncapped: no shared-pool cap configured; absence disclosed (F10-WR-04)" };
  }
  if (ledger.sharedUsed >= caps.sharedPoolCap) {
    return {
      allowed: false,
      disclosure: `shared pool exhausted (${ledger.sharedUsed}/${caps.sharedPoolCap}): quota failure discloses, never assumes (F10-WR-04)`,
    };
  }
  return {
    allowed: true,
    disclosure: `shared pool holds (${ledger.sharedUsed}/${caps.sharedPoolCap}) (F10-WR-04)`,
  };
}

export interface CallRecord {
  readonly recorded: boolean;
  readonly capped: boolean;
  readonly disclosure: string;
}

/** Record one call: probe calls budget SEPARATELY (never consume the
 * operational budget); capped calls are NOT recorded as usage. Per-seat
 * attribution lands on every recorded call — shared-pool calls in
 * sharedPerSeat, BYOK calls in byokPerSeat, reserve calls in
 * reservePerSeat, unbounded native calls in nativePerSeat (no usage
 * counter: unbounded tiers hold no cap). */
export function recordCall(
  ledger: QuotaLedger,
  caps: QuotaCapsConfig,
  tierId: string,
  seat: SeatId,
  kind: RetrievalCallKind,
): CallRecord {
  if (kind === "probe") {
    if (TIER_REGISTRY[tierId] === undefined) {
      return {
        recorded: false,
        capped: true,
        disclosure: `probe call parked fail-closed: unknown tier "${tierId}" (F10-WR-12)`,
      };
    }
    const cap = caps.probeBudgetCap;
    if (cap !== undefined && ledger.probeUsed >= cap) {
      return {
        recorded: false,
        capped: true,
        disclosure: `probe budget exhausted (${ledger.probeUsed}/${cap}): probe calls budget separately; failure discloses (F10-WR-08)`,
      };
    }
    ledger.probeUsed += 1;
    ledger.probePerSeat[seat] = (ledger.probePerSeat[seat] ?? 0) + 1;
    return { recorded: true, capped: false, disclosure: `probe call recorded for ${seat} (probe ${ledger.probeUsed}${cap === undefined ? ", uncapped" : `/${cap}`}); operational budget untouched (F10-WR-08)` };
  }
  const verdict = checkCap(ledger, caps, tierId);
  if (!verdict.allowed) return { recorded: false, capped: true, disclosure: verdict.disclosure };
  const descriptor = TIER_REGISTRY[tierId];
  if (descriptor?.capSource === "shared-pool") {
    ledger.sharedUsed += 1;
    ledger.sharedPerSeat[seat] = (ledger.sharedPerSeat[seat] ?? 0) + 1;
  } else if (descriptor?.capSource === "byok") {
    ledger.byokUsed[tierId] = (ledger.byokUsed[tierId] ?? 0) + 1;
    ledger.byokPerSeat[seat] = (ledger.byokPerSeat[seat] ?? 0) + 1;
  } else if (descriptor?.capSource === "reserve-pool") {
    ledger.reserveUsed[tierId] = (ledger.reserveUsed[tierId] ?? 0) + 1;
    ledger.reservePerSeat[seat] = (ledger.reservePerSeat[seat] ?? 0) + 1;
  } else if (descriptor?.capSource === "unbounded") {
    ledger.nativePerSeat[seat] = (ledger.nativePerSeat[seat] ?? 0) + 1;
  }
  return { recorded: true, capped: false, disclosure: verdict.disclosure };
}

export interface LowPoolVerdict {
  readonly low: boolean;
  readonly disclosure: string;
}

/** Low-pool evaluation (WR-04): the threshold is config-data; when absent,
 * no warning fires and the absence is disclosed (no invented defaults). */
export function evaluateLowPool(ledger: QuotaLedger, caps: QuotaCapsConfig): LowPoolVerdict {
  if (caps.lowPoolThreshold === undefined) {
    return {
      low: false,
      disclosure: "no low-pool threshold configured: no warning fires; absence disclosed, never invented (F10-WR-04)",
    };
  }
  if (caps.sharedPoolCap === undefined) {
    return {
      low: false,
      disclosure: "no shared-pool cap configured: low-pool has nothing to measure against; absence disclosed (F10-WR-04)",
    };
  }
  const remaining = caps.sharedPoolCap - ledger.sharedUsed;
  if (remaining <= caps.lowPoolThreshold) {
    return {
      low: true,
      disclosure: `shared pool low: ${remaining} remaining of ${caps.sharedPoolCap} at threshold ${caps.lowPoolThreshold} (F10-WR-04)`,
    };
  }
  return {
    low: false,
    disclosure: `shared pool holds: ${remaining} remaining of ${caps.sharedPoolCap} above threshold ${caps.lowPoolThreshold} (F10-WR-04)`,
  };
}

/** Snapshot/restore (registry pattern): deep-clone round-trip for ledger handoff. */
export function snapshotQuotaLedger(ledger: QuotaLedger): QuotaLedger {
  return {
    sharedUsed: ledger.sharedUsed,
    sharedPerSeat: { ...ledger.sharedPerSeat },
    byokUsed: { ...ledger.byokUsed },
    byokPerSeat: { ...ledger.byokPerSeat },
    reserveUsed: { ...ledger.reserveUsed },
    reservePerSeat: { ...ledger.reservePerSeat },
    nativePerSeat: { ...ledger.nativePerSeat },
    probeUsed: ledger.probeUsed,
    probePerSeat: { ...ledger.probePerSeat },
  };
}

// TRUSTED-BOUNDARY rationale (recorded): restore installs the snapshot
// WITHOUT validation — the snapshot boundary IS trusted (the adapter's own
// state file, never a seat- or subprocess-supplied value). Validation at
// this boundary is deferred with this rationale: the untrusted inputs
// (tier ids, seat ids) are validated at recordCall/checkCap (WR-12 park),
// not at restore.
/** Restore a snapshot into a ledger: the target reads exactly the snapshot. */
export function restoreQuotaLedger(ledger: QuotaLedger, snapshot: QuotaLedger): QuotaLedger {
  ledger.sharedUsed = snapshot.sharedUsed;
  ledger.sharedPerSeat = { ...snapshot.sharedPerSeat };
  ledger.byokUsed = { ...snapshot.byokUsed };
  ledger.byokPerSeat = { ...snapshot.byokPerSeat };
  ledger.reserveUsed = { ...snapshot.reserveUsed };
  ledger.reservePerSeat = { ...snapshot.reservePerSeat };
  ledger.nativePerSeat = { ...snapshot.nativePerSeat };
  ledger.probeUsed = snapshot.probeUsed;
  ledger.probePerSeat = { ...snapshot.probePerSeat };
  return ledger;
}

// --------------------------------------- UNLOCKER + CAPTCHA POSTURE (WR-04/08) --

/** The captcha unlocker STAYS disabled: never auto-unlocks, never auto-enables (WR-04). */
export const CAPTCHA_UNLOCKER_ENABLED = false as const;

/** Any auto-unlock attempt is refused — the unlocker never self-enables. */
export function requestAutoUnlock(tier: string): never {
  throw new Error(`auto-unlock refused for tier "${tier}": the captcha unlocker is DISABLED and never auto-enables (F10-WR-04)`);
}

// CAPTCHA-RECORD decision (recorded): the verbatim rides as its own FIELD
// alongside the suspected-degraded status — NOT folded into the status, so
// the status stays machine-matchable for the rate-class audit while the
// validated non-empty outcome persists verbatim in the record (WR-08).
/** Captcha detection: the suspected-degraded mark + the verbatim outcome
 * persisted in the record + disclosure (WR-08). The verbatim outcome is
 * REQUIRED — empty refuses. */
export interface CaptchaRecord extends FailureRecord {
  readonly verbatim: string;
}
export function recordCaptcha(tier: string, verbatim: string): CaptchaRecord {
  if (verbatim.trim().length === 0) {
    throw new Error("captcha record refused: verbatim outcome required (F10-WR-08)");
  }
  return { ...recordDegraded(tier, "captcha"), verbatim };
}

/** Captcha disclosure line: blocked without the unlocker, recorded + disclosed. */
export const CAPTCHA_DISCLOSURE =
  "captcha wall: blocked WITHOUT the paid unlocker; recorded suspected-degraded with the verbatim outcome and disclosed (F10-WR-04/08)" as const;

// ------------------------------------------------ BACKOFF SHAPE (WR-08) --

// Mechanism parameters, NOT policy thresholds (distinction recorded): the
// base/cap ride in CONFIG-DATA; the documented minimal default applies only
// when config is absent (base 1s, cap 30s — mechanism parameters, NOT
// policy thresholds).

/** Documented minimal default: base 1s, cap 30s — mechanism parameters, NOT policy thresholds. */
export const BACKOFF_DEFAULT_BASE_MS = 1000 as const;
export const BACKOFF_DEFAULT_CAP_MS = 30_000 as const;

export interface BackoffConfig {
  readonly baseMs?: number;
  readonly capMs?: number;
}

// PARTIAL-CONFIG semantics (recorded): defaultsApplied is true when EITHER
// side rides the documented minimal default — a half-configured backoff
// still discloses that a default is in force (never a silent default).
export interface BackoffDelay {
  readonly delayMs: number;
  readonly baseMs: number;
  readonly capMs: number;
  readonly defaultsApplied: boolean;
}

/** Exponential backoff with full jitter: ceiling = min(cap, base * 2^attempt),
 * delay = floor(rand * ceiling). Inject rand for determinism (tests pin it). */
export function computeBackoffDelayMs(
  attempt: number,
  config?: BackoffConfig,
  rand?: () => number,
): BackoffDelay {
  const baseMs = config?.baseMs ?? BACKOFF_DEFAULT_BASE_MS;
  const capMs = config?.capMs ?? BACKOFF_DEFAULT_CAP_MS;
  if (!(baseMs > 0) || !(capMs > 0)) {
    throw new Error("backoff refused: baseMs and capMs must be positive mechanism parameters (F10-WR-08)");
  }
  const safeAttempt = attempt < 0 ? 0 : attempt;
  const ceiling = Math.min(capMs, baseMs * 2 ** safeAttempt);
  const draw = rand?.() ?? Math.random();
  if (!(draw >= 0) || !(draw < 1)) {
    throw new Error("backoff refused: rand must draw from [0, 1) (F10-WR-08)");
  }
  return {
    delayMs: Math.floor(draw * ceiling),
    baseMs,
    capMs,
    defaultsApplied: config?.baseMs === undefined || config?.capMs === undefined,
  };
}

// ------------------------------------------ AGPL SHIP-GATE WIRING (WR-11) --

// shipAllowed (above) is the predicate; this section wires it to the
// signed-review STATE: a config/plugin-option flag (agplReviewSigned,
// default false). The gate refuses shipment while false; internal pinned
// testing PROCEEDS — the gate governs SHIPMENT, not testing.

/** Signed-review flag default: false — shipment refuses until the user signs (WR-11). */
export const AGPL_REVIEW_SIGNED_DEFAULT = false as const;

export interface ShipGateOptions {
  readonly sharedArtifact: boolean;
  readonly agplReviewSigned?: boolean;
}

/** Shipment verdict from the signed-review state. */
export function resolveShipGate(options: ShipGateOptions): boolean {
  if (!options.sharedArtifact) return true;
  return (options.agplReviewSigned ?? AGPL_REVIEW_SIGNED_DEFAULT) === true;
}

/** Internal pinned testing proceeds regardless of the signed-review state (WR-11). */
export function internalTestingProceeds(): true {
  return true;
}
