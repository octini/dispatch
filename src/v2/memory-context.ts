// Phase-3 scaffold: the real vault/recall/context path (F11 + F12 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services:
// vault/recall/context) + docs/features/durable-memory.md F11-DM-01 …
// F11-DM-12 + docs/features/working-context.md F12-WC-01 … F12-WC-09 +
// DECISIONS.md Phase-2 decision slate (posture B Magic-managed NOT VERIFIED
// at threshold per RUN12A; posture-A fallback TRIGGERED; Magic
// knowledge/archive only with all writes through F11 staged admission;
// Exa-MCP primary + donsetch pilot lane). G8–G12 are the exit obligation;
// Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected content: this module performs no I/O,
// starts no historian, runs no probe, and never invents vault entries,
// recall results, or compaction observations. Order is load-bearing
// throughout: contract check before staging, staging before promotion,
// admission before record, archive before recall, posture before compress.

import type { SeatId } from "./seats.js";
import { PROMPT_HARD_CAP_TOKENS, PROMPT_TARGET_TOKENS } from "./skills.js";

// ---------------------------------------------------------------- VAULT --

// F11-DM-01 — DUAL-VAULT SSOT: the per-project vault lives IN that
// project's git repo; the machine-shared vault lives in its OWN user-level
// repo. Both follow the wiki pattern: raw/ immutable + wiki/ compiled +
// index + log. Databases are RECALL-ONLY — never the record.
export type VaultKind = "project" | "machine";

export const VAULT_LAYOUT = ["raw", "wiki", "index", "log"] as const;

export interface Vault {
  readonly kind: VaultKind;
  readonly repo: string;
  readonly initialized: boolean;
}

export function projectVault(repo: string): Vault {
  return { kind: "project", repo, initialized: true };
}

/** Machine vault lazy-inits its own repo; the init is disclosed, never silent. */
export function machineVault(
  repo: string,
  exists: boolean,
): { vault: Vault; disclosure: string | null } {
  if (exists) return { vault: { kind: "machine", repo, initialized: true }, disclosure: null };
  return {
    vault: { kind: "machine", repo, initialized: true },
    disclosure: `machine vault lazily initialized at ${repo}`,
  };
}

/** Record reads resolve to vault files; a database write never counts. */
export function resolveRecord(vault: Vault, entryPath: string): { file: string; layout: typeof VAULT_LAYOUT } {
  return { file: `${vault.repo}/${entryPath}`, layout: VAULT_LAYOUT };
}

export function refuseDatabaseAsRecord(): { refused: string } {
  return { refused: "databases serve recall only; record reads resolve to vault files (F11-DM-01)" };
}

// F11-DM-02 — RECALL-BACKEND PROBE: unselected pending the once-per-build
// comparative run (Mem0 / MemPalace / qmd hybrid / custom file-index).
// MemPalace identity pins to github.com/MemPalace/mempalace ONLY — the
// tech/net lookalikes are MALWARE: refused, never fetched.
export const MEMPALACE_IDENTITY_PIN = "github.com/MemPalace/mempalace" as const;

const LOOKALIKE_IDENTITY_PATTERNS: readonly RegExp[] = [/mempalace/i, /mem[\-_\s]?palace/i];

/** Identity gate: the pin admits; a lookalike is REFUSED + disclosed; unrelated names pass. */
export function admitVaultBackend(claimedBackend: string): { admitted: true } {
  if (claimedBackend === MEMPALACE_IDENTITY_PIN) return { admitted: true };
  if (LOOKALIKE_IDENTITY_PATTERNS.some((pattern) => pattern.test(claimedBackend))) {
    throw new Error(
      `lookalike backend refused + disclosed: "${claimedBackend}" resembles the pinned recall identity ${MEMPALACE_IDENTITY_PIN}; only ${MEMPALACE_IDENTITY_PIN} admits (F11-DM-02)`,
    );
  }
  return { admitted: true };
}

// F11-DM-03 + F11-DM-11 — STAGED ADMISSION + VERIFIER: agents stage
// UNVERIFIED entries only, each with a REQUIRED source link (no link, no
// staging) plus the scope stamp. Layered verifier: deterministic contract
// checks + automatic contradiction lint + an EPHEMERAL semantic promotion
// pass — never a standing seat. The user writes/promotes/deletes directly
// at any time; NO separate Expert review gate.
export interface StagedEntry {
  readonly content: string;
  readonly sourceLink: string | null;
  readonly scopeStamp: string | null;
  readonly status: "UNVERIFIED";
}

export interface ContractResult {
  readonly admitted: boolean;
  readonly reasons: readonly string[];
}

export function checkAdmissionContract(entry: StagedEntry): ContractResult {
  const reasons: string[] = [];
  if (entry.sourceLink === null || entry.sourceLink.length === 0) {
    reasons.push("no link, no staging (F11-DM-03)");
  }
  if (entry.scopeStamp === null || entry.scopeStamp.length === 0) {
    reasons.push("scope stamp required at admission (F11-DM-11)");
  }
  return { admitted: reasons.length === 0, reasons };
}

/** Ephemeral verifier pass: a short-lived job that ends when the pass ends. */
export function runVerifierPass(
  entry: StagedEntry,
  lint: (content: string) => string[],
): { promoted: boolean; contradictions: string[]; standingSeat: false } {
  const contract = checkAdmissionContract(entry);
  if (!contract.admitted) throw new Error(`admission blocked: ${contract.reasons.join("; ")}`);
  return { promoted: true, contradictions: lint(entry.content), standingSeat: false };
}

/** The user writes, promotes, and deletes directly at any time — no gate. */
export function userDirectWrite(content: string): { written: true; status: "promoted" } {
  void content;
  return { written: true, status: "promoted" };
}

// F11-DM-07 — SCOPE TAGS: minimal FIXED set, stamped AUTOMATICALLY from the
// admitting context — never hand-written. Installations never share vaults.
export const SCOPE_TAGS = ["project", "scope", "seat", "task", "status"] as const;

export type ScopeTag = (typeof SCOPE_TAGS)[number];

export function stampScope(context: Record<ScopeTag, string>): string {
  return SCOPE_TAGS.map((tag) => `${tag}=${context[tag]}`).join(" ");
}

// F11-DM-04 — SUPERSEDE MODEL: corrections SUPERSEDE — the old claim stays
// with its supersedes link intact; the lint surfaces contradictions.
// One-home rule: cross-repo supersedes are forbidden.
export interface SupersedeChain {
  readonly oldId: string;
  readonly newId: string;
  readonly vaultRepo: string;
}

export function supersede(chain: SupersedeChain, targetRepo: string): SupersedeChain {
  if (chain.vaultRepo !== targetRepo) {
    throw new Error("cross-repo supersede forbidden: one-home rule (F11-DM-04)");
  }
  return chain;
}

// F11-DM-05 — DELETION POLICY: supersede default; hard-delete ONLY for (a)
// explicit user deletes, (b) staged contract-failing entries in-window (the
// verifier may delete those; the window never renews), (c) worthless entries
// as TOMBSTONES with reasons. Nobody but the user hard-deletes a promoted
// entry. NO AUTO-DELETION OF MEMORY, EVER.
export const STAGING_WINDOW = "UNVERIFIED (section-7 shape; a failing staged entry's window never renews)" as const;

export type DeleteActor = "user" | "verifier";

export interface DeleteRequest {
  readonly actor: DeleteActor;
  readonly status: "staged" | "promoted";
  readonly contractFailing: boolean;
  readonly inWindow: boolean;
  readonly worthless: boolean;
}

export type DeleteOutcome =
  | { deleted: true; tombstone: false }
  | { deleted: true; tombstone: true; reason: string }
  | { refused: string };

export function hardDelete(request: DeleteRequest): DeleteOutcome {
  if (request.worthless) {
    return { deleted: true, tombstone: true, reason: "worthless entry (duplicate, junk, malware-shaped): content gone, tombstone recorded" };
  }
  if (request.status === "promoted" && request.actor !== "user") {
    return { refused: "blocked: verifier supersedes or flags instead (F11-DM-05)" };
  }
  if (request.status === "staged" && request.contractFailing && request.inWindow) {
    return { deleted: true, tombstone: false };
  }
  if (request.actor === "user") return { deleted: true, tombstone: false };
  return { refused: "blocked: outside the never-renewing contract-failure window (F11-DM-05)" };
}

/** Age/size/quota pressure discloses and parks — never auto-deletes. */
export function handleVaultPressure(): { deleted: false; disclosure: string } {
  return { deleted: false, disclosure: "vault pressure discloses and parks for the user; nothing auto-deletes (F11-DM-05)" };
}

// F11-DM-06 — WIKI COMPILE: compile-once-keep-current — the trigger fires on
// PROMOTION + SUPERSEDE + USER REQUEST. Index/log updates are deterministic
// and immediate; the owner is ephemeral, never a standing seat.
export type CompileTrigger = "promotion" | "supersede" | "user-request";

export function compileWiki(trigger: CompileTrigger): { recompiled: true; standingSeat: false } {
  void trigger;
  return { recompiled: true, standingSeat: false };
}

// F11-DM-09 — MIGRATION + RECOVERY: versioned converters with a DRY-RUN DIFF
// shown to the user BEFORE applying — nothing applies silently. Recovery is
// git history plus explicit export.
export function migrationDryRun(diff: string, userApproved: boolean): { applied: boolean } {
  void diff;
  if (!userApproved) return { applied: false };
  return { applied: true };
}

// ---------------------------------------------------------------- RECALL --

// F11-DM-02 recall surface: the file-index floor holds for v1 — the
// once-per-build comparative probe (Mem0 / MemPalace / qmd hybrid /
// file-index, accuracy-floor-first) is the Phase-2 pilot's territory, so
// nothing else pins here.
export const RECALL_BACKEND_SELECTION =
  "file-index (zero-survivor floor for v1; F11-DM-02 comparative probe pending in the Phase-2 pilot — no invention)" as const;

/** Probe-selected comparison hook: a winner pins ONLY on a recorded probe
 * run, and a lookalike winner is refused at the identity gate. */
export function selectRecallBackend(probe: { recorded: boolean; winner: string }): { selected: string } {
  if (!probe.recorded) {
    throw new Error("recall selection refused: no recorded comparative probe run (F11-DM-02)");
  }
  admitVaultBackend(probe.winner);
  return { selected: probe.winner };
}

export interface MemoryEntry {
  readonly id: string;
  readonly content: string;
  readonly sources: readonly string[];
}

export interface RecalledMemory {
  readonly id: string;
  readonly content: string;
  readonly sources: readonly string[];
}

// F11-DM-10 — RECALL CITATIONS: recalled memory carries its source links at
// use time — every recall surfaces the stored links alongside the content.
export function recallWithSources(entry: MemoryEntry): RecalledMemory {
  return { id: entry.id, content: entry.content, sources: [...entry.sources] };
}

/** File-index floor recall over injected vault entries (file-index floor per
 * the settled decisions; the probe-selected backend comparison is the
 * Phase-2 pilot's territory). */
export function searchRecall(entries: readonly MemoryEntry[], query: string): RecalledMemory[] {
  const lowered = query.toLowerCase();
  return entries
    .filter((e) => e.content.toLowerCase().includes(lowered))
    .map(recallWithSources);
}

// ---------------------------------------------------------------- CONTEXT --

// F12-WC-01 compressor posture: RUN12A TRIGGERED the posture-A fallback
// (native-owned, the v1 owner) — posture B (Magic-managed, the TGO-proven
// pattern) NOT VERIFIED at threshold. The host compressor owns compaction
// under posture A; Magic stays the knowledge/archive layer ONLY with its
// compaction OFF per the settled reconciliation. Single owner, never both.
export type CompressorPosture = "magic-managed" | "native-owned";

export const ACTIVE_POSTURE: CompressorPosture = "native-owned";

export const FALLBACK_POSTURE: CompressorPosture = "native-owned";

/** Host compaction is ON under the TRIGGERED posture A (RUN12A verdict:
 * the host compressor owns compaction; Magic compaction stays off). */
export const HOST_COMPACTION: "on" = "on";

/** Magic compaction stays OFF: Magic is the knowledge/archive layer only;
 * compression ownership sits with the host under posture A (the settled
 * reconciliation's Magic-managed term was the B-posture term; F11 owns
 * admission in both postures). */
export const MAGIC_COMPACTION: "off" = "off";

/** Single compressor owner — NEVER both summarizing (non-negotiable). */
export function assertSingleCompressor(nativeSummarizing: boolean, magicSummarizing: boolean): void {
  if (nativeSummarizing && magicSummarizing) {
    throw new Error("dual compress refused: single compressor owner, never both summarizing (F12-WC-01)");
  }
}

/** Resolve the posture: B (Magic-managed) ONLY while Magic is available AND
 * the RUN12A-class verification item reports verified; every other shape —
 * unavailable, pending, or failed/not-verified — resolves to the TRIGGERED
 * posture-A fallback with disclosure. The default is the safe pole:
 * unverified => A. */
export function resolvePosture(
  magicAvailable: boolean,
  verification: { status: "verified" | "pending" | "failed" } = { status: "failed" },
): { posture: CompressorPosture; disclosure: string | null } {
  if (magicAvailable && verification.status === "verified") {
    return { posture: "magic-managed", disclosure: null };
  }
  return {
    posture: ACTIVE_POSTURE,
    disclosure: "posture-A fallback TRIGGERED (RUN12A: V2-Magic auto-compaction not verified at threshold; native owns compaction)",
  };
}

/** Phase-2 verification item (RUN12A CLOSED it as NOT VERIFIED): confirm
 * V2-Magic auto-compaction fires at threshold. The hook records an INJECTED
 * observation only — never invented here. Unobserved-after-probe maps to
 * failed (the triggered-fallback shape), not to a neutral pending. */
export function verifyMagicAutoCompaction(observed: { firedAtThreshold: boolean }): {
  status: "verified" | "failed";
  reason: string;
} {
  if (observed.firedAtThreshold) {
    return { status: "verified", reason: "V2-Magic auto-compaction observed firing at threshold (F12-WC-01 verification item)" };
  }
  return { status: "failed", reason: "V2-Magic auto-compaction NOT VERIFIED at threshold (RUN12A: 5K tuned threshold crossed at Magic-counted ~53k with no auto-fire; posture-A fallback TRIGGERED per the slate condition)" };
}

// Settled slate — Magic secondary memory: knowledge/archive ONLY; ALL
// memory writes go through F11 staged admission (automatic promotion
// requires separate approval).
export const MAGIC_MEMORY_ROLE =
  "knowledge/archive only; all memory writes through F11 staged admission (F11-DM-03)" as const;

export type MagicWritePath = "f11-admission" | "user-direct" | "automatic";

// F12-WC-01 Stage-A setup assertion (dispatch-u2c): the standing-config
// evidence resolves through the Magic predicates (compaction default ON,
// historian default runnable). The plugin ASSERTS posture-A regardless — a
// mismatch or an unreadable config is DISCLOSED, never silently accepted.
// Under posture-A the failed threshold-verification is the EXPECTED steady
// state (compaction off => Magic never fires => never both summarizing).
export interface PostureConfigEvidence {
  readonly compactionEnabled: boolean;
  readonly historianDisabled: boolean;
}

export interface PostureAssertion {
  readonly posture: CompressorPosture;
  readonly hostCompaction: typeof HOST_COMPACTION;
  readonly magicCompaction: "on" | "off";
  readonly verified: boolean;
  readonly observed: PostureConfigEvidence | null;
  readonly disclosure: string | null;
}

/** Why no config evidence exists: an absent file vs unparseable content.
 * The operator tells them apart from the disclosure alone. */
export type PostureReadFailure =
  | { readonly status: "absent"; readonly searched: readonly string[] }
  | { readonly status: "unparseable"; readonly reason: string };

/** Setup assertion: posture-A CONFIRMED only when the standing config shows
 * compaction off AND historian disabled; every other shape (mismatch or
 * unreadable config) still asserts posture-A fail-safe with disclosure. */
export function assertPostureA(
  evidence: PostureConfigEvidence | null,
  readFailure: PostureReadFailure | null = null,
): PostureAssertion {
  if (evidence === null) {
    const cause =
      readFailure !== null && readFailure.status === "unparseable"
        ? `Magic config unparseable (${readFailure.reason})`
        : readFailure !== null
          ? `Magic config absent (searched ${readFailure.searched.join(", ")})`
          : "Magic config unreadable";
    return {
      posture: ACTIVE_POSTURE,
      hostCompaction: HOST_COMPACTION,
      magicCompaction: MAGIC_COMPACTION,
      verified: false,
      observed: null,
      disclosure:
        `posture-A fail-safe ASSERTED: ${cause} — posture-A holds regardless; the read failure is DISCLOSED, never silently accepted (F12-WC-01)`,
    };
  }
  let dualViolation: string | null = null;
  try {
    assertSingleCompressor(true, evidence.compactionEnabled);
  } catch (err) {
    dualViolation = err instanceof Error ? err.message : String(err);
  }
  const magicCompaction = evidence.compactionEnabled ? ("on" as const) : ("off" as const);
  if (dualViolation !== null || !evidence.historianDisabled) {
    return {
      posture: ACTIVE_POSTURE,
      hostCompaction: HOST_COMPACTION,
      magicCompaction,
      verified: false,
      observed: evidence,
      disclosure:
        `posture-A ASSERTED with MISMATCH disclosed: observed compaction.enabled=${String(evidence.compactionEnabled)} historian.disable=${String(evidence.historianDisabled)} (expected false/true); ${dualViolation ?? "historian still runnable"} (F12-WC-01)`,
    };
  }
  return {
    posture: ACTIVE_POSTURE,
    hostCompaction: HOST_COMPACTION,
    magicCompaction: MAGIC_COMPACTION,
    verified: true,
    observed: evidence,
    disclosure: null,
  };
}

// F12-WC-01 path-(b) DISPOSITION (dispatch-u2c Stage B, posture-A pin):
// the session_before_compact custom archiver runs ONLY as the probe-gated
// fallback (P12-02 — only if path a fails its bar; P12-03 — nothing pins
// before the user sees the probe result). Under the pinned posture-A the
// native compressor owns compaction (standing config compaction.enabled:false
// + historian.disable:true), so the plugin registers NO compaction hook.
// This kernel records that disposition (both poles unregistered today — the
// difference is the reason) instead of specifying unverified fallback
// mechanics (section 7 owns those).
/** Path-(b) compaction-hook disposition: never registered under posture-A;
 * probe-gated fallback otherwise (no pin before the user sees the result). */
export function compactionHookDisposition(posture: CompressorPosture): {
  readonly register: false;
  readonly reason: string;
} {
  if (posture === ACTIVE_POSTURE) {
    return {
      register: false,
      reason:
        "path-b compaction hook unregistered: posture-A pins native-owned compaction (standing config compaction.enabled:false + historian.disable:true); path b is the probe-gated fallback only (P12-02/03) (F12-WC-01)",
    };
  }
  return {
    register: false,
    reason:
      "path-b compaction hook unregistered pending the user-gated probe: no pin before the user sees the probe result (P12-03) (F12-WC-01)",
  };
}

/** Magic writes admit only via F11 staged admission or user direct writes;
 * an automatic promotion path is blocked (separate approval required). */
export function gateMagicMemoryWrite(path: MagicWritePath): { allowed: boolean } {
  if (path === "automatic") {
    throw new Error("Magic memory write blocked: automatic promotion requires separate approval; F11 staged admission is the gate");
  }
  return { allowed: true };
}

// F12-WC-02 — ARCHIVER MODEL: the Seeker-tier pass with per-pass cost + rate
// bounds (bound VALUES are section-7 — unverified here). A bound breach
// discards the pass CLEANLY — no partial archive entry — and parks for
// bounded retry; never silent truncation.
export const ARCHIVER_TIER = "seeker-tier" as const;

export function atomicArchivePass(boundBreached: boolean): { persisted: boolean; parked: boolean } {
  if (boundBreached) return { persisted: false, parked: true };
  return { persisted: true, parked: false };
}

// F12-WC-05 — ctx_* SURFACES mirroring the F10 pattern: Seeker full archive
// retrieval; Writer scoped to its TASK-ID archive (follows the TASK ID
// across rollover/reuse) plus shared lookups; Dispatcher/Expert LIST-ONLY
// (titles + timestamps + BOUNDED snippets).
export type ArchiveScope = "seeker-full" | "writer-task-scoped" | "list-only";

export function taskArchive(taskId: string): { key: string; scope: ArchiveScope } {
  return { key: `task-archive:${taskId}`, scope: "writer-task-scoped" };
}

export function archiveScope(seat: SeatId): ArchiveScope {
  if (seat === "seeker") return "seeker-full";
  if (seat === "writer") return "writer-task-scoped";
  return "list-only";
}

// F12-WC-03 — MUST-FOLLOW RE-INJECTION: exactly three items ride every turn —
// (1) the thin always-on layer, (2) each seat's hard-rule summary, (3) the
// living-spec pointer — inside the F8-Q7 prompt-core budget. The set is
// REQUIRED content and never trimmed; skill bodies sit on the separate
// disclosed exposure budget.
export type ReinjectionSet = readonly [alwaysOn: string, seatRules: string, specPointer: string];

// F12-WC-03 V2-PATH SOURCES (dispatch-u2c Stage B): the same three
// spec-defined items the Pi-era prompt path assembles (src/prompt.ts
// buildReinjectionSet over THIN_ALWAYS_ON_LAYER + seats/*/hardRuleSummary +
// the caller-supplied living-spec pointer), rendered here as V2-side
// spec-pinned sources. The V2 layer never imports Pi-era modules (Pi imports
// V2, never the reverse); cross-layer equality is locked by the Stage B test
// (V2 items === Pi items for the same pointer), not by shared code.
/** F12-WC-03 item 1 (V2 side): the thin always-on layer — the same approved
 * text as the Pi-era THIN_ALWAYS_ON_LAYER (the F9-Q2 AGENTS.md block). */
export const REINJECTION_ALWAYS_ON =
  "Dispatch seats act in scoped roles. Retrieve before asserting outside facts. Disclose gaps aloud. Never act past authority." as const;

/** F12-WC-03 item 2 (V2 side): each seat's hard-rule summary (policy ceiling
 * in a few lines, never the full seat prompt) — the same approved texts as
 * the Pi-era seats slash-star hardRuleSummary constants. */
export const SEAT_HARD_RULE_SUMMARIES: Readonly<Record<SeatId, string>> = {
  dispatcher:
    "Dispatcher: single entry. Beads mutation typed-tools only. No artifact edits. No overrule of blocking findings.",
  writer:
    "Writer: sole editing role, approved scope only. Beads reads only. Intent preserved verbatim.",
  seeker:
    "Seeker: read-only. No edits, no Beads mutation. Shell allowlisted forms only; unclassifiable shell denied.",
  expert:
    "Expert: read-only review. One verdict per case plus revision. Advice binds nothing.",
};

/** Item 2 combined (all seats, every turn — the Pi-era join order). */
export function combinedSeatHardRules(): string {
  return [SEAT_HARD_RULE_SUMMARIES.dispatcher, SEAT_HARD_RULE_SUMMARIES.writer, SEAT_HARD_RULE_SUMMARIES.seeker, SEAT_HARD_RULE_SUMMARIES.expert].join(" | ");
}

/** Whitespace placeholder estimator (P12-30 cost attribution unit).
 * TOKEN UNIT UNVERIFIED (PIN-RECORD 10.1): placeholder parity with the
 * Pi-era estimateTokens_UNVERIFIED — budget certification against a pinned
 * tokenizer is refused without the pin record. */
export function estimateContextTokens_UNVERIFIED(text: string): number {
  return text.split(/\s+/).filter((t) => t.length > 0).length;
}

/** F12-WC-03 per-item cost attribution (P12-30, V2 side): placeholder-token
 * cost of each re-injection item in order. A short input pads with zero,
 * never throws (the set is exactly three upstream). */
export function contextReinjectionCosts(items: readonly string[]): readonly [number, number, number] {
  const [first = "", second = "", third = ""] = items;
  return [
    estimateContextTokens_UNVERIFIED(first),
    estimateContextTokens_UNVERIFIED(second),
    estimateContextTokens_UNVERIFIED(third),
  ];
}

export interface ContextReinjectionAssembly {
  readonly items: ReinjectionSet;
  readonly costs: readonly [number, number, number];
  readonly totalTokens: number;
  readonly status: "within-target" | "over-target" | "refused";
  readonly disclosure: string | null;
}

/** V2-path re-injection assembly (the per-request `context`-hook kernel):
 * exactly the three items, per-item costs attributed, budget-checked against
 * the F8-Q7 prompt-core pair (the single home in skills.ts). The set is
 * REQUIRED content and never trimmed (F11-Q7 exemption): an over-hard-cap
 * set REFUSES (never silently injects over budget); an over-target set
 * still injects with disclosure (inside the hard cap, F8-Q9 owns the rest).
 * Skill bodies never ride this path (separate disclosed exposure budget). */
export function assembleContextReinjection(input: {
  readonly livingSpecPointer: string;
  readonly alwaysOn?: string;
  readonly seatRules?: string;
}): ContextReinjectionAssembly {
  const items = buildReinjectionSet(
    input.alwaysOn ?? REINJECTION_ALWAYS_ON,
    input.seatRules ?? combinedSeatHardRules(),
    input.livingSpecPointer,
  );
  const costs = contextReinjectionCosts(items);
  const totalTokens = (costs[0] ?? 0) + (costs[1] ?? 0) + (costs[2] ?? 0);
  if (totalTokens > PROMPT_HARD_CAP_TOKENS) {
    return {
      items,
      costs,
      totalTokens,
      status: "refused",
      disclosure:
        `context re-injection refused: set ${totalTokens} exceeds the ${PROMPT_HARD_CAP_TOKENS} hard cap; over-cap sets never inject (F12-WC-03 + F8-Q9 trim/park path)`,
    };
  }
  if (totalTokens > PROMPT_TARGET_TOKENS) {
    return {
      items,
      costs,
      totalTokens,
      status: "over-target",
      disclosure:
        `context re-injection ${totalTokens} exceeds the ${PROMPT_TARGET_TOKENS}-token target, inside the hard cap (F12-WC-03)`,
    };
  }
  return { items, costs, totalTokens, status: "within-target", disclosure: null };
}

export function buildReinjectionSet(alwaysOn: string, seatRules: string, specPointer: string): ReinjectionSet {
  for (const [name, item] of [["always-on layer", alwaysOn], ["seat hard-rule summary", seatRules], ["living-spec pointer", specPointer]] as const) {
    if (item.length === 0) throw new Error(`re-injection refused: empty ${name} (F12-WC-03)`);
  }
  return [alwaysOn, seatRules, specPointer];
}

// F12-WC-04 — ARCHIVE→DURABLE BOUNDARY: session archives NEVER feed durable
// memory automatically — archives are recall sources only; durable promotion
// happens ONLY through F11 staged admission (source link) or user direct writes.
export function gateArchivePromotion(path: "f11-admission" | "user-direct" | "automatic"): { allowed: boolean } {
  if (path === "automatic") throw new Error("archive promotion blocked: F11 staged admission is the gate (F12-WC-04)");
  return { allowed: true };
}

// F12-WC-06 — PRINT/HEADLESS: ZERO sidecars in ANY non-interactive
// invocation; F1's delegation-envelope evidence return is the DECLARED SOLE
// CHANNEL for headless children's work.
export function assertZeroSidecars(sidecars: readonly string[]): void {
  if (sidecars.length > 0) {
    throw new Error(`print/headless refused: zero sidecars, found ${sidecars.length} (F12-WC-06)`);
  }
}

// F12-WC-09 — ARCHIVE RETENTION: no auto-deletion of session archives EVER;
// task close and session roll never purge; purge is an explicit USER-ONLY
// disposition.
export function purgeArchives(disposition: { userDirected: boolean }): { purged: boolean } {
  if (!disposition.userDirected) throw new Error("archive purge refused: user-only disposition (F12-WC-09)");
  return { purged: true };
}
