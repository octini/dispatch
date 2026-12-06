// Retrieval wiring kernels (Stage B, dispatch-43u): the tool-name registry,
// the per-call gate predicates, the result extraction, the failure
// classification, and the list-only shaping. All pure (no I/O, no spawn);
// the plugin's before/after hooks are thin callers. Pi-era src/ untouched.

import { spawnSync } from "node:child_process";
import type { DonsetchVersionResult } from "./config-install.js";
import {
  boundSnippet,
  buildDonsetchInvocation,
  checkCap,
  guardProductionSeam,
  isApprovedLookup,
  laneChainForTier,
  nextTier,
  recordCall,
  recordCaptcha,
  recordDegraded,
  recordFailure,
  RESERVE_CHAIN,
  stampEvidence,
  TIER_REGISTRY,
  type ByokGrant,
  type FailureRecord,
  type QuotaCapsConfig,
  type QuotaLedger,
  type RetrievalCallKind,
  type RetrievalLane,
  type RetrievalOp,
} from "./retrieval.js";
import type { SeatId } from "./seats.js";

// ------------------------------------------------- TOOL-NAME REGISTRY --

// Tier -> the tool names serving it (pre-revision note; the registry below
// now pins the model-visible set). The donsetch MCP names were
// catalog-listed in 4.3.3 (web_fetch/web_search/web_crawl/web_screenshot);
// the installed 2.3.4 advertises exactly 3 tools — web_screenshot absent
// (2026-12-06 surfacing probe, progress.md:177-181).
// the native names are the host contract (2.4.4 websearch/webfetch). The
// TWO-LAYER distinction (recorded): the MCP-layer names (donsetch
// web_fetch/web_search/web_crawl; context7 resolve-library-id/query-docs)
// are the subprocess adapter's INTERNAL vocabulary — they never reach the
// model's direct surface (RUN8C holds on 2.4.4), so they LEAVE this
// registry. The registry pins exactly what the model can call: the host
// built-ins, the plugin's own dispatch_retrieve, and the Code Mode
// dot-namespaced exa tools (m6 working path: exa.web_search_exa +
// exa.web_fetch_exa both first-attempt success; web_fetch_exa listed in the
// model-visible probe, web_search_exa confirmed via the partial-catalog
// caveat — recorded).
//
// G1 PARK DECISION (recorded): unregistered names PASS ungated — the
// registry IS the retrieval gate by definition (a tool not in the registry
// is not a retrieval tool). The periodic probe maintains the registry as
// new host tools surface. The WR-12 park applies to the REGISTRY's own
// resolution failures (a registered tool whose tier/op/lane fails to
// resolve parks fail-closed), never to every unknown tool name.
export const RETRIEVAL_TOOL_NAMES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "native-websearch": Object.freeze(["websearch"]),
  "native-webfetch": Object.freeze(["webfetch"]),
  "donsetch-adapter": Object.freeze(["dispatch_retrieve"]),
  exa: Object.freeze(["tools.exa.web_search_exa", "tools.exa.web_fetch_exa"]),
});

/** Code Mode namespace prefix (`tools.<ns>.<tool>`): stripped by the
 * tolerant match for future surfaced forms (G11 — moot on the direct
 * surface today since no MCP tools surface there; recorded, kept for the
 * future). Exact match always wins; tolerance never invents a tier. */
const CODE_MODE_PREFIX_RE = /^tools\.[A-Za-z0-9_-]+\./;

/** Tolerant match for future surfaced forms: exact first, then the
 * Code Mode prefix stripped. Null when neither resolves (park). */
export function matchRetrievalToolLoose(name: string): string | null {
  const exact = toolRetrievalTier(name);
  if (exact !== null) return exact;
  const stripped = name.replace(CODE_MODE_PREFIX_RE, "");
  if (stripped !== name) return toolRetrievalTier(stripped);
  return null;
}

/** Reverse lookup: the tier serving a tool name, or null when the tool is
 * not a registered retrieval tool (WR-12 park — never treated as retrieval). */
export function toolRetrievalTier(tool: string): string | null {
  for (const tier of Object.keys(RETRIEVAL_TOOL_NAMES)) {
    if ((RETRIEVAL_TOOL_NAMES[tier] as readonly string[]).includes(tool)) return tier;
  }
  return null;
}

/** True when the tool name is a registered retrieval tool. */
export function isRetrievalTool(tool: string): boolean {
  return toolRetrievalTier(tool) !== null;
}

const TOOL_OPS: Readonly<Record<string, RetrievalOp>> = Object.freeze({
  websearch: "search",
  webfetch: "fetch",
  "tools.exa.web_search_exa": "search",
  "tools.exa.web_fetch_exa": "fetch",
});

/** Retrieval operation for a registered tool; null for unregistered names (park). */
export function toolRetrievalOp(tool: string): RetrievalOp | null {
  return TOOL_OPS[tool] ?? null;
}

/** dispatch_retrieve tool lanes (the tool's own input contract). */
export type RetrieveToolLane = "search" | "fetch" | "crawl";

/** Lane-aware op for the adapter tool: search -> search, fetch/crawl ->
 * fetch. Null on a missing/invalid lane (parks fail-closed per WR-12). */
export function retrieveOpForLane(lane: unknown): RetrievalOp | null {
  if (lane === "search") return "search";
  if (lane === "fetch" || lane === "crawl") return "fetch";
  return null;
}

/** Op for a retrieval call with its input: the adapter tool resolves
 * lane-aware; every other registered tool resolves static. */
export function toolRetrievalOpFor(tool: string, input?: Record<string, unknown>): RetrievalOp | null {
  if (tool === "dispatch_retrieve") {
    return retrieveOpForLane(input?.["lane"]);
  }
  return toolRetrievalOp(tool);
}

// ------------------------------------------------- APPROVED-LOOKUP STATE --

// V1 approved-lookup state (decision recorded): the adapter threads the
// ACTIVE envelope's approvedLookups into the gate state at dispatch time;
// the standing allowlist is the retrievalStandingAllowlist config option
// (user-only edits per F2-Q6). The kernel matches the call target against
// both lists — it never reads the envelope or the config itself.
export interface RetrievalApprovalState {
  /** Approved lookups from the active envelope (plan/envelope source). */
  readonly named: readonly string[];
  /** Standing allowlist entries (user-owned; domain match). */
  readonly allowlist: readonly string[];
}

/** Per-target approval: exact match on a named envelope entry, or the
 * target carries an allowlist domain (F10-WR-03 two-source rule). */
export function isApprovedLookupTarget(target: string, state: RetrievalApprovalState): boolean {
  return isApprovedLookup({
    namedInEnvelope: state.named.includes(target),
    onStandingAllowlist: state.allowlist.some((domain) => domain.length > 0 && target.includes(domain)),
  });
}

/** Extract the call target (URL/query) from a retrieval tool input. */
export function extractRetrievalTarget(input: Record<string, unknown>): string | null {
  for (const key of ["url", "query", "target", "q"]) {
    const value = input[key];
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  }
  return null;
}

/** Per-call writer gate (F10-WR-03): docs tools pass Context7-direct;
 * search/fetch tools require an approved lookup. Throws RETRIEVAL-NOT-APPROVED. */
export function assertWriterRetrievalCall(
  tool: string,
  input: Record<string, unknown>,
  state: RetrievalApprovalState,
): true {
  const op = toolRetrievalOp(tool);
  if (op === "docs") return true;
  const target = extractRetrievalTarget(input);
  if (target !== null && isApprovedLookupTarget(target, state)) return true;
  throw new Error(
    `RETRIEVAL-NOT-APPROVED: writer retrieval call "${tool}" blocked — neither named in the envelope nor on the standing allowlist (F10-WR-03)`,
  );
}

/** Seats whose retrieval results shape list-only (titles + URLs + snippets). */
export function isListOnlySeat(seat: string): boolean {
  return seat === "dispatcher" || seat === "expert";
}

// ------------------------------------------------- READ-ONLY GATE --

// Fetch/search/docs tools are read-only by shape (webfetch fetches; MCP
// tools get). The gate refuses on POSITIVE evidence of state change only:
// a method field outside the read allowlist, or a body/form payload. A
// method-less call passes — reads carry no method.
const READ_ONLY_METHODS: readonly string[] = Object.freeze(["GET", "HEAD", "read"]);

/** Read-only gate over a retrieval call input (F10-WR-10). Throws RETRIEVAL-NOT-READ-ONLY. */
export function assertRetrievalReadOnly(tool: string, input: Record<string, unknown>): true {
  const method = input["method"];
  if (typeof method === "string" && !(READ_ONLY_METHODS as readonly string[]).includes(method)) {
    throw new Error(`RETRIEVAL-NOT-READ-ONLY: retrieval call "${tool}" with method "${method}" blocked — reads only (F10-WR-10)`);
  }
  for (const key of ["body", "formData", "form", "postData"]) {
    if (input[key] !== undefined) {
      throw new Error(`RETRIEVAL-NOT-READ-ONLY: retrieval call "${tool}" carries "${key}" — reads only (F10-WR-10)`);
    }
  }
  return true;
}

// ------------------------------------------------- RESULT EXTRACTION (WR-09) --

// Result-shape mapping (recorded): the host webfetch result and the MCP
// tool results vary — URL from url/source/link, content from
// content/text/body/markdown (else the JSON form). A result with no URL is
// UNEXTRACTABLE: the caller records the stamp attempt as degraded, never
// silent and never a clean stamp.
export interface StampSource {
  readonly url: string;
  readonly content: string;
}

function stringField(record: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim().length > 0) return value;
  }
  return null;
}

/** Extract the stamp source from a retrieval result; null when unextractable. */
export function extractStampSource(result: unknown): StampSource | null {
  if (typeof result === "string") {
    return result.trim().length > 0 ? { url: "", content: result } : null;
  }
  if (typeof result !== "object" || result === null) return null;
  const record = result as Record<string, unknown>;
  const content =
    stringField(record, ["content", "text", "body", "markdown"]) ?? JSON.stringify(record);
  const url = stringField(record, ["url", "source", "link"]);
  if (url === null) return null;
  return { url, content };
}

// ------------------------------------------------- FAILURE CLASSIFICATION (WR-08) --

const RATE_CLASS_RE = /429|403|captcha|rate.?limit|payment_required|authenticationrequired/i;
const DEGRADED_CONTENT_RE = /empty|paywall|truncated/i;

/** Classify a failed retrieval outcome into the kernel record shape:
 * rate-class (429/403/captcha → verbatim failure, captcha → the captcha
 * record) or degraded content (empty/paywall-stub/truncated); unknown
 * outcomes record verbatim as failures, never smoothed. */
export function classifyRetrievalFailure(
  tier: string,
  outcome: string,
): FailureRecord | { readonly tier: string; readonly status: string; readonly action: "back-off-and-fall"; readonly verbatim: string } {
  const text = outcome.trim().length > 0 ? outcome : "unknown failure";
  if (/captcha/i.test(text)) return recordCaptcha(tier, text);
  if (RATE_CLASS_RE.test(text)) return recordFailure(tier, text);
  if (DEGRADED_CONTENT_RE.test(text)) return recordDegraded(tier, text);
  return recordFailure(tier, text);
}

// ------------------------------------------------- LIST-ONLY SHAPING (WR-03) --

export interface ListOnlyResult {
  readonly title: string;
  readonly url: string;
  readonly snippet: { readonly text: string; readonly bound: number; readonly truncated: boolean };
}

/** Shape a retrieval result list-only: title + URL + the 280-char bounded
 * snippet (the kernel bound, disclosed on the record). */
export function shapeListOnlyResult(input: {
  readonly title?: string;
  readonly url: string;
  readonly text: string;
}): ListOnlyResult {
  return {
    title: input.title ?? input.url,
    url: input.url,
    snippet: boundSnippet(input.text),
  };
}

// ------------------------------------------------- SUBPROCESS RUNNER (FIX 1) --

// The thin-adapter subprocess contract (F10-WR-02): permission-check (the
// seat gate, already passed) -> subprocess invoke (buildDonsetchInvocation
// argv, guardProductionSeam enforces the subprocess form) -> stamp ->
// fallback route. The donsetch CLI contract is probe-verified live:
// `donsetch search <query>` / `fetch <url>` / `crawl <url>` print markdown
// to stdout; exit 0 success, 1 permanent, 2 transient (retry), 3 walled.
export interface DonsetchSubprocessResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export type DonsetchSubprocessRunner = (
  argv: readonly string[],
) => DonsetchSubprocessResult;

// Spawn timeout (WR-02 mechanism parameter, NOT a policy threshold):
// config-data via RetrievalRuntimeBindings.donsetchTimeoutMs; the
// documented default below applies when absent (a mechanism default,
// never a policy). CANCEL LIMITATION (recorded): spawnSync has no cancel
// — the sync spawn blocks up to the timeout; true cancellation is a FUTURE
// async-spawn item (the tool's execute cannot be interrupted mid-spawn).
export const DONSETCH_SPAWN_TIMEOUT_MS = 30_000 as const;

export interface DonsetchSpawnConfig {
  readonly timeoutMs?: number;
}

export function runDonsetchSubprocess(
  argv: readonly string[],
  config?: DonsetchSpawnConfig,
): DonsetchSubprocessResult {
  const out = spawnSync(argv[0] as string, [...argv.slice(1)], {
    encoding: "utf8",
    timeout: config?.timeoutMs ?? DONSETCH_SPAWN_TIMEOUT_MS,
  });
  return {
    status: out.status,
    stdout: typeof out.stdout === "string" ? out.stdout : "",
    stderr: typeof out.stderr === "string" ? out.stderr : "",
  };
}

function defaultDonsetchRunner(argv: readonly string[]): DonsetchSubprocessResult {
  return runDonsetchSubprocess(argv);
}

/** Adapter tool lanes -> donsetch invocation lanes. */
export function donsetchLaneFor(lane: RetrieveToolLane): "search" | "fetch" | "crawl" {
  if (lane === "fetch") return "fetch";
  if (lane === "crawl") return "crawl";
  return "search";
}

/** Adapter tier for a tool lane: search serves donsetch-search (deep
 * search); fetch/crawl serve donsetch-fetch (crawl/PDF). */
export function donsetchTierFor(lane: RetrieveToolLane): "donsetch-search" | "donsetch-fetch" {
  return lane === "search" ? "donsetch-search" : "donsetch-fetch";
}

export interface DonsetchRetrieval {
  readonly ok: boolean;
  readonly tier: "donsetch-search" | "donsetch-fetch";
  readonly content: string;
  readonly status: string;
}

/** Shell the donsetch subprocess for one adapter call: argv from
 * buildDonsetchInvocation (subprocess form guarded before the spawn),
 * stdout content on exit 0; exit 1/2/3 and empty output map to the
 * verbatim/degraded vocabulary the classifier consumes. */
export function runDonsetchRetrieval(
  lane: RetrieveToolLane,
  target: string,
  run: DonsetchSubprocessRunner = defaultDonsetchRunner,
): DonsetchRetrieval {
  const tier = donsetchTierFor(lane);
  const invocation = buildDonsetchInvocation(donsetchLaneFor(lane), target);
  guardProductionSeam({ form: invocation.form });
  let result: DonsetchSubprocessResult;
  try {
    result = run([...invocation.argv]);
  } catch (err) {
    return { ok: false, tier, content: "", status: `spawn-error: ${err instanceof Error ? err.message : String(err)}` };
  }
  const out = result.stdout.trim();
  if (result.status === 0 && out.length > 0) {
    return { ok: true, tier, content: result.stdout, status: "200" };
  }
  const verbatim = [result.stderr.trim(), out].filter((s) => s.length > 0).join(" ").trim();
  const signal = verbatim.length > 0 ? verbatim : `exit ${String(result.status)}`;
  if (result.status === 2 || result.status === 3) {
    return { ok: false, tier, content: "", status: signal };
  }
  if (out.length === 0) {
    return { ok: false, tier, content: "", status: `empty: ${signal}` };
  }
  return { ok: false, tier, content: "", status: signal };
}

// ------------------------------------------------- AFTER-HOOK HANDLER --

// The host's after-event carries NO error surface (tool/input/result only),
// so error payloads surfacing inside result (a string or { error }) classify
// through the same handler — recorded, never silent. ToolExecuteAfterEvent
// DOES carry the input (verified on the type), so the handler threads it:
// the adapter tier + the stamp URL both fall back to the call input (FIX 7b).
export interface RetrievalAfterInput {
  readonly tool: string;
  readonly result: unknown;
  readonly seat: string;
  readonly retrievedAt: string;
  readonly ledger: QuotaLedger;
  readonly caps: QuotaCapsConfig;
  readonly input?: Record<string, unknown>;
}

/** After-hook tier resolution: the adapter tool resolves lane-aware from
 * the call input (search -> donsetch-search, fetch/crawl ->
 * donsetch-fetch); every other registered tool resolves static. Null when
 * the tool is unregistered OR the adapter lane is unresolvable (park). */
export function resolveAfterTier(tool: string, input?: Record<string, unknown>): string | null {
  if (tool === "dispatch_retrieve") {
    const lane = input?.["lane"];
    if (lane === "search") return "donsetch-search";
    if (lane === "fetch" || lane === "crawl") return "donsetch-fetch";
    return null;
  }
  return toolRetrievalTier(tool);
}

export type RetrievalAfterOutcome =
  | {
      readonly kind: "stamped";
      readonly tier: string;
      readonly stamp: { readonly url: string; readonly retrievedAt: string; readonly sha256: string; readonly length: number };
      readonly listed: ListOnlyResult | null;
      /** Failure signal ALSO present on stamped content (FIX 7a: the
       * content was delivered but carries a failure keyword — stamp and
       * record both, never a silent signal). Absent on clean content.
       * Always status-bearing (classify never returns a bare verbatim). */
      readonly signal?: FailureRecord;
      readonly ledgerRecorded: boolean;
      readonly ledgerDisclosure: string;
    }
  | {
      readonly kind: "degraded-stamp";
      readonly tier: string;
      readonly disclosure: string;
      readonly ledgerRecorded: boolean;
      readonly ledgerDisclosure: string;
    }
  | {
      readonly kind: "failure";
      readonly tier: string;
      readonly failure: FailureRecord | { readonly verbatim: string };
      readonly ledgerRecorded: boolean;
      readonly ledgerDisclosure: string;
    }
  | { readonly kind: "parked"; readonly disclosure: string };

/** Error-shaped payloads classify WITHOUT stamping: an object carrying a
 * string `error` field. Bare strings STAMP FIRST (FIX 7a — the content is
 * a success candidate); the failure keywords on stamped content ALSO record
 * the signal alongside the stamp. */
function errorTextOf(result: unknown): string | null {
  if (typeof result === "object" && result !== null) {
    const error = (result as Record<string, unknown>)["error"];
    if (typeof error === "string" && error.trim().length > 0) return error;
  }
  return null;
}

/** Failure signal on delivered content: rate/degraded keywords present. */
function signalTextOf(content: string): string | null {
  if (content.trim().length === 0) return null;
  if (RATE_CLASS_RE.test(content) || DEGRADED_CONTENT_RE.test(content)) return content;
  return null;
}

/** Pure after-hook handler: error-shaped payloads classify without
 * stamping; bare strings and content results STAMP FIRST (the content is a
 * success candidate — FIX 7a), with the failure signal ALSO recorded when
 * the stamped content carries one; dispatcher/expert results shape
 * list-only. The attempt records in the quota ledger (consumed — successes
 * and failures alike). Unregistered tools park (WR-12); unextractable
 * stamps degrade, never silent. */
export function handleRetrievalAfter(input: RetrievalAfterInput): RetrievalAfterOutcome {
  // FIX A (round 2): the adapter tool SKIPS the after-hook entirely. The
  // tool's own execute already owns stamp/ledger/shaping/failure (FIX 1
  // design) — a hook pass would DOUBLE-COUNT the ledger on the same
  // instance AND mislabel the refusal envelope (stamp-first on a refusal).
  // This exclusion resolves both in one branch: execute owns, hook skips.
  if (input.tool === "dispatch_retrieve") {
    return {
      kind: "parked",
      disclosure: `retrieval after-hook skips "dispatch_retrieve": the tool's execute already owns stamp/ledger/shaping/failure (FIX 1); the hook records nothing — no double-count, no refusal mislabel`,
    };
  }
  const tier = resolveAfterTier(input.tool, input.input);
  if (tier === null) {
    return { kind: "parked", disclosure: `retrieval after-hook parked: "${input.tool}" is not a registered retrieval tool or its lane is unresolvable (F10-WR-12)` };
  }
  const descriptor = TIER_REGISTRY[tier];
  const seat = input.seat as SeatId;
  const recordAttempt = (): { recorded: boolean; disclosure: string } => {
    if (descriptor === undefined) {
      return { recorded: false, disclosure: `quota attempt parked fail-closed: unknown tier "${tier}" (F10-WR-12)` };
    }
    const recorded = recordCall(input.ledger, input.caps, tier, seat, "operational" as RetrievalCallKind);
    return { recorded: recorded.recorded, disclosure: recorded.disclosure };
  };
  const failureText = errorTextOf(input.result);
  if (failureText !== null) {
    const attempt = recordAttempt();
    return {
      kind: "failure",
      tier,
      failure: classifyRetrievalFailure(tier, failureText) as FailureRecord,
      ledgerRecorded: attempt.recorded,
      ledgerDisclosure: attempt.disclosure,
    };
  }
  // Stamp-first with the input-URL fallback (FIX 7b, restricted FIX B):
  // only a URL-shaped fallback stamps — an http(s):// value. A search
  // call's query NEVER stamps as the source URL (it would pollute WR-09
  // conflict detection); query-only results degrade per the recorded policy.
  const fallbackTarget = extractRetrievalTarget(input.input ?? {});
  const fallbackUrl =
    fallbackTarget !== null && /^https?:\/\//i.test(fallbackTarget) ? fallbackTarget : null;
  const source = extractStampSource(input.result);
  const attempt = recordAttempt();
  const bareContent = typeof input.result === "string" ? input.result : null;
  // An empty source URL reads as missing (a bare string carries none) —
  // only a non-empty URL stamps, else the input fallback, else degraded.
  const url = source !== null && source.url.length > 0 ? source.url : fallbackUrl;
  const content = source?.content ?? bareContent;
  if (url === null || content === null) {
    return {
      kind: "degraded-stamp",
      tier,
      disclosure: `stamp attempt recorded suspected-degraded: result from "${input.tool}" carries no extractable source URL (F10-WR-08/09)`,
      ledgerRecorded: attempt.recorded,
      ledgerDisclosure: attempt.disclosure,
    };
  }
  const stamp = stampEvidence({ url, retrievedAt: input.retrievedAt, content });
  const signalText = signalTextOf(content);
  const signal =
    signalText === null ? undefined : (classifyRetrievalFailure(tier, signalText) as FailureRecord);
  const title = isListOnlySeat(input.seat) && typeof input.result === "object" && input.result !== null
    ? stringField(input.result as Record<string, unknown>, ["title"])
    : null;
  const listed =
    title === null && !isListOnlySeat(input.seat)
      ? null
      : shapeListOnlyResult(
          title === null ? { url, text: content } : { title, url, text: content },
        );
  return {
    kind: "stamped",
    tier,
    stamp,
    listed,
    ...(signal === undefined ? {} : { signal }),
    ledgerRecorded: attempt.recorded,
    ledgerDisclosure: attempt.disclosure,
  };
}

// ------------------------------------------------- RUNTIME BINDINGS --

// Plugin-owned retrieval runtime (decision recorded): the adapter threads
// the ACTIVE envelope's approvedLookups into approvedLookups at dispatch
// time and the retrievalStandingAllowlist config option (user-only edits)
// into standingAllowlist. Absent spins a live-only ledger with empty
// grants/approvals (the SessionUsageStore precedent) — the gate then
// denies every writer search/fetch call until approvals thread through.
export interface RetrievalRuntimeBindings {
  readonly ledger?: QuotaLedger;
  readonly caps?: QuotaCapsConfig;
  readonly grants?: Partial<Record<string, ByokGrant>>;
  /** Key presence per BYOK tier (booleans only — never key values). */
  readonly keyPresence?: Partial<Record<string, boolean>>;
  readonly approvedLookups?: readonly string[];
  readonly standingAllowlist?: readonly string[];
  /** Injected donsetch subprocess runner (tests pin the contract). */
  readonly donsetchRun?: DonsetchSubprocessRunner;
  /** Subprocess timeout in ms (config-data; absent rides the documented
   * DONSETCH_SPAWN_TIMEOUT_MS default — a mechanism parameter). */
  readonly donsetchTimeoutMs?: number;
  /** Injected version check (tests pin match/mismatch/absence). */
  readonly versionCheck?: () => DonsetchVersionResult;
}

// ------------------------------------------------- LANE-GUARDED FLAT PATH (FIX 8, G9) --

// The lane-less flat path resolves WITHIN the failed tier's own lane: a
// lane-crossing resolves null (never a silent jump from search into fetch).
// Reserves resolve within the reserve chain. Unknown tiers resolve null.
export function nextTierFlat(tier: string): string | null {
  return nextTier([...laneChainForTier(tier)], tier);
}

// ------------------------------------------------- CONFIG GRANT RESOLVER (FIX 4, G5) --

// Honest scope (recorded): the grant map is adapter-threaded into the
// bindings at setup from the live config's mcp.servers (entry present +
// key env set -> grant live; entry absent -> no grant). This pure resolver
// is the kernel both the adapter and the tests drive. The Code Mode exa
// calls sit OUTSIDE the plugin's hook surface (recorded): the two-gate is
// config-state + kernel for v1; runtime consumption applies to the
// dispatch_retrieve path (keyless — no BYOK gate needed) and to any future
// surfaced BYOK tool.
export interface McpServerEntry {
  readonly type?: string;
  readonly url?: string;
  readonly command?: readonly string[];
  readonly env?: Readonly<Record<string, string>>;
}

/** Resolve BYOK grants from the config's mcp.servers + the live env. */
export interface ByokConfigResolution {
  readonly grants: Partial<Record<string, ByokGrant>>;
  readonly keyPresence: Partial<Record<string, boolean>>;
}

/** Resolve BYOK grants + key presence from the config's mcp.servers + the
 * live env: entry present -> grant live (the config enables); key present
 * when an entry env var is set in the live env (booleans only — never key
 * values). Parallel absent -> no grant. */
export function resolveByokGrantsFromConfig(
  servers: Readonly<Record<string, McpServerEntry>>,
  env: Readonly<Record<string, string | undefined>>,
): ByokConfigResolution {
  const grants: Partial<Record<string, ByokGrant>> = {};
  const keyPresence: Partial<Record<string, boolean>> = {};
  const exa = servers["exa"];
  if (exa !== undefined) {
    const entryEnv = exa.env ?? {};
    grants["exa"] = { granted: true };
    keyPresence["exa"] = Object.keys(entryEnv).some((k) => (env[k] ?? "").length > 0);
  }
  return { grants, keyPresence };
}

// ------------------------------------------------- GRANT-STATE HELPERS --

/** Chain grants map from the BYOK key-presence + grant inputs (kernel booleans only). */
export function grantsForTiers(entries: ReadonlyArray<{ readonly tier: string; readonly grant: ByokGrant }>): Partial<Record<string, ByokGrant>> {
  const grants: Partial<Record<string, ByokGrant>> = {};
  for (const entry of entries) grants[entry.tier] = entry.grant;
  return grants;
}
