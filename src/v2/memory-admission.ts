// STAGE-B durable-memory admission flow: the tool-surface kernel for
// dispatch_memory (auto-stamp, verifier pass, promotion gate, KV mirror).
//
// Authority: F11-DM-03/04/05/07/10/11 + the digest at
// .tgo/dispatch-f11/digest.md + the I/O-surface verdict at
// .tgo/dispatch-f11/io-surface.md. The vault files are the record
// (src/v2/memory-vault.ts); this module holds the admission flow's
// in-memory state (verifier outcomes, compile queue, KV mirror, pass-run
// timestamps) with snapshot/restore for the adapter (the BeadOperationLedger
// pattern) — the snapshot carries the mirror DERIVED CACHE (recall-aid
// content copies) plus the in-memory state, never the authoritative files;
// the files stay the record and re-derive the cache on demand.
//
// PROBE (inside this task — the ctx model-call surface): the live server
// reference (opencode.ai/docs/build/plugins/server/) shows Generate as
// experimental with `ctx.generate.text` DEPRECATED in favor of
// `ctx.experimental.generate.text({ model: { providerID, id }, prompt })`
// (text/image/decisions variants; "these APIs may change"). DispatchHostContext
// (plugin.ts) carries NO model-call surface by design (dependency-free), so
// the pass takes an injected VerifierModelCall seam shaped like the
// experimental generate: { model, prompt, maxTokens } -> { text, costUsd? }.
// The model is the resolved seeker assignment string (muse-spark on personal,
// Luna on work); the host binding maps it to the provider/id ref the host
// requires (adapter duty — it owns host access and the Copilot catalog).
// Absent/unavailable binding runs no pass: the entry stays staged with a
// memory.verifier.failed disclosure — the same shape as a model-call error,
// never silent, never blocking the stage.
//
// DESIGN DECISIONS (mine — recorded for Stage C / Horowitz):
// 1. The verify op ALSO runs automatically after each stage (and each
//    supersede's new entry): the batch is the just-staged entry, one model
//    call per batch (DECISIONS.md:838-840 — one pass per admission batch,
//    never per entry beyond the batch). The verify op is the manual re-run.
// 2. Bounds: cost/rate bounds are plugin options (no invented defaults);
//    absent means no bound beyond the structural cap. Breach is fail-closed:
//    rate breach refuses the pass, cost breach discards the outcomes —
//    entries stay staged + disclosed either way.
// 3. Record reads NEVER consult the mirror (Stage-A structural enforcement
//    stands). The mirror serves the plugin's fast list/recall path ONLY via
//    recallFromMirror (vault module), whose hits resolve content + citations
//    to the files.
// 4. The compile op only RECORDS the trigger request (MEMORY-COMPILE-QUEUED);
//    Stage C owns the job and consumes the queue (plus the Stage-A log
//    triggers).
// 5. Scope stamp: seat = the verified caller (user-write stamps seat=user —
//    the DM-07 "or user" branch, since the dispatcher is only the carrier);
//    project = the vault path's project (basename of projectDir); scope = the
//    model preset (work|personal; preset none refuses fail-closed); task =
//    the input's optional task link, else task=none; status staged/promoted.
//    Hand-written stamp fields are IGNORED (overrodeStamp flags the override).

import { basename } from "node:path";
import {
  checkAdmissionContract,
  stampScope,
  type VaultKind,
} from "./memory-context.js";
import { MODEL_PRESETS, resolveModelPreset, type ModelPresetId } from "./agents.js";
import { DISPATCH_SEATS, type SeatId } from "./seats.js";
import {
  listEntries,
  mirrorEntryKey,
  readEntry,
  type RecallMirror,
  type RecallMirrorEntry,
  type VaultPaths,
} from "./memory-vault.js";

// ------------------------------------------------------------------- tags --

export const MEMORY_TOOL_OPERATIONS = [
  "stage",
  "verify",
  "promote",
  "delete",
  "recall",
  "supersede",
  "user-write",
  "compile",
  "export",
] as const;

export type MemoryToolOperation = (typeof MEMORY_TOOL_OPERATIONS)[number];

/** User-write provenance kinds (the F2-Q6 pattern): only these two count,
 * verbatim + non-empty instruction. quote/tool-output/specialist refuse. */
export const MEMORY_USER_PROVENANCE_KINDS = ["user-direct", "explicit-instruction"] as const;

export type MemoryUserProvenanceKind = (typeof MEMORY_USER_PROVENANCE_KINDS)[number];

export function isUserProvenanceKind(value: unknown): value is MemoryUserProvenanceKind {
  return value === "user-direct" || value === "explicit-instruction";
}

/** Provenance evidence check (never free text): the kind must be one of the
 * two and the instruction verbatim non-empty. */
export function checkUserProvenance(input: {
  readonly provenanceKind?: unknown;
  readonly instruction?: unknown;
}): { ok: true; instruction: string } | { ok: false; reason: string; detail: string } {
  if (!isUserProvenanceKind(input.provenanceKind)) {
    return {
      ok: false,
      reason: "MEMORY-BAD-PROVENANCE",
      detail: `forged provenance kind refused (only user-direct|explicit-instruction count): ${String(input.provenanceKind)}`,
    };
  }
  if (typeof input.instruction !== "string" || input.instruction.length === 0) {
    return {
      ok: false,
      reason: "MEMORY-BAD-PROVENANCE",
      detail: "user instruction required verbatim and non-empty (F2-Q6 pattern)",
    };
  }
  return { ok: true, instruction: input.instruction };
}

// ------------------------------------------------------------------ caller --

function isMemorySeat(agent: string): agent is SeatId {
  return DISPATCH_SEATS.some((s) => s.id === agent);
}

/** Per-op caller matrix (the sddCallerRefused if-chain pattern): stage,
 * recall, and supersede are any-seat; verify, promote, delete, user-write,
 * and compile are dispatcher-only. Unknown agents refuse everywhere. */
export function memoryCallerRefused(op: string, agent: string): string | undefined {
  if (op === "stage" || op === "recall" || op === "supersede") {
    if (isMemorySeat(agent)) return undefined;
    return "MEMORY-CALLER-DENIED";
  }
  if (agent === "dispatcher") return undefined;
  return "MEMORY-CALLER-DENIED";
}

// ------------------------------------------------------------------- stamp --

/** Scope for the stamp: the model preset (work|personal — the Q3 split).
 * Preset none carries no scope: refuse fail-closed (the contract needs a
 * scope; nothing is invented). */
export function scopeForPreset(preset: ModelPresetId): "personal" | "work" {
  const resolved = resolveModelPreset(preset);
  if (resolved === "personal" || resolved === "work") return resolved;
  throw new Error("MEMORY-NO-SCOPE: model preset none carries no work|personal scope — stage refuses fail-closed");
}

export interface AutoStampContext {
  /** Verified caller seat — or "user" for the user-write channel. */
  readonly agent: string;
  readonly projectDir: string;
  readonly preset: ModelPresetId;
  readonly task?: string | undefined;
  readonly status: "staged" | "promoted";
}

/** DM-07 auto-stamp: the admitting context stamps, never hand-written text. */
export function autoStamp(ctx: AutoStampContext): string {
  const scope = scopeForPreset(ctx.preset);
  const project = basename(ctx.projectDir);
  if (project.length === 0) {
    throw new Error("MEMORY-BAD-REQUEST: vault project dir has no basename — cannot stamp project");
  }
  const task = ctx.task !== undefined && ctx.task.length > 0 ? ctx.task : "none";
  return stampScope({ project, scope, seat: ctx.agent, task, status: ctx.status });
}

/** Hand-written stamp fields in the tool input (IGNORED — the auto-stamp
 * overrides; presence only flags the override for auditability). */
const STAMP_INPUT_FIELDS = ["scopeStamp", "seat", "project", "scope"] as const;

export function stampOverridePresent(input: Record<string, unknown>): boolean {
  return STAMP_INPUT_FIELDS.some((field) => input[field] !== undefined);
}

// ---------------------------------------------------------------- verifier --

export type VerifierVerdict = "promoted" | "flagged" | "contract-fail";

export interface VerifierOutcome {
  readonly verdict: VerifierVerdict;
  readonly contradictions: readonly string[];
  readonly at: string;
  readonly model: string;
  readonly batchId: string;
}

export interface VerifierGenerateInput {
  readonly model: string;
  readonly prompt: string;
  readonly maxTokens: number;
}

export interface VerifierGenerateOutput {
  readonly text: string;
  readonly costUsd?: number;
}

export interface VerifierModelCall {
  generateText(input: VerifierGenerateInput): Promise<VerifierGenerateOutput>;
}

/** Structural cap on the pass call (mechanism parameter, not a policy
 * threshold): the lint verdict is short JSON. */
export const VERIFIER_PASS_MAX_TOKENS = 512;

/** Wiki-context caps for the pass prompt (mechanism parameters): at most N
 * promoted entries, M chars each — the prompt stays a short call. */
export const VERIFIER_WIKI_CONTEXT_ENTRIES = 50;
export const VERIFIER_WIKI_CONTENT_CHARS = 200;

/** Seeker-tier model for the pass (DECISIONS.md:838-840 — verifier resourcing
 * is Seeker tier): muse-spark on personal, Luna on work (the cy0 binding). */
export function seekerModelFor(preset: ModelPresetId): string {
  const resolved = resolveModelPreset(preset);
  if (resolved === "none") {
    throw new Error("MEMORY-NO-MODEL: preset none carries no seeker assignment — verifier pass refuses fail-closed");
  }
  return MODEL_PRESETS[resolved].assignment.seeker;
}

export interface VerifierStagedEntry {
  readonly id: string;
  readonly content: string;
  readonly sourceLink: string;
  readonly scopeStamp: string;
}

export interface VerifierWikiEntry {
  readonly id: string;
  readonly snippet: string;
  readonly sourceLink: string;
}

/** One short prompt per batch: the staged entries + the existing wiki/index
 * context, demanding ONLY the verdict JSON back. */
export function buildVerifierPrompt(
  staged: readonly VerifierStagedEntry[],
  wiki: readonly VerifierWikiEntry[],
): string {
  const stagedLines = staged.map(
    (e) => `- id: ${e.id}\n  content: ${e.content}\n  sourceLink: ${e.sourceLink}\n  scopeStamp: ${e.scopeStamp}`,
  );
  const wikiLines = wiki.map((w) => `- id: ${w.id} (sources: ${w.sourceLink})\n  ${w.snippet}`);
  return [
    "You are the F11 durable-memory verifier pass (ephemeral: this call ends the pass).",
    "For EACH staged entry: run the contradiction lint (Q27) against the existing knowledge below,",
    "then set the promotion verdict: promoted (no contradiction, keep) | flagged (contradiction found,",
    "stays staged for review) | contract-fail (link/stamp/supersedes-link invalid).",
    "Return ONLY this JSON, no prose: {\"verdicts\":[{\"id\":\"...\",\"verdict\":\"...\",\"contradictions\":[\"...\"]}]}",
    "",
    "STAGED ENTRIES:",
    ...stagedLines,
    "",
    "EXISTING KNOWLEDGE (promoted index context):",
    ...(wikiLines.length > 0 ? wikiLines : ["(none yet)"]),
  ].join("\n");
}

/** Parse the pass response fail-closed: unparseable output, unknown verdicts,
 * and missing ids all flag (recorded, stays staged) — never promoted. */
export function parseVerifierResponse(
  text: string,
  entryIds: readonly string[],
): Map<string, { verdict: VerifierVerdict; contradictions: string[] }> {
  const out = new Map<string, { verdict: VerifierVerdict; contradictions: string[] }>();
  const flagAll = (reason: string): void => {
    for (const id of entryIds) out.set(id, { verdict: "flagged", contradictions: [reason] });
  };
  let parsed: unknown;
  try {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("no object");
    parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    flagAll("verifier output unparseable: recorded, stays staged");
    return out;
  }
  const verdicts = (parsed as { verdicts?: unknown }).verdicts;
  if (!Array.isArray(verdicts)) {
    flagAll("verifier output unparseable: recorded, stays staged");
    return out;
  }
  const seen = new Set<string>();
  for (const item of verdicts) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    const id = rec["id"];
    if (typeof id !== "string" || !entryIds.includes(id) || seen.has(id)) continue;
    seen.add(id);
    const contradictions = Array.isArray(rec["contradictions"])
      ? rec["contradictions"].filter((c): c is string => typeof c === "string")
      : [];
    const verdict = rec["verdict"];
    if (verdict === "promoted" || verdict === "flagged" || verdict === "contract-fail") {
      out.set(id, { verdict, contradictions });
    } else {
      out.set(id, {
        verdict: "flagged",
        contradictions: ["verifier returned an unknown verdict: recorded, stays staged"],
      });
    }
  }
  for (const id of entryIds) {
    if (!out.has(id)) {
      out.set(id, {
        verdict: "flagged",
        contradictions: ["verifier returned no verdict for this entry: recorded, stays staged"],
      });
    }
  }
  return out;
}

export interface VerifierBatchEntry extends VerifierStagedEntry {
  readonly vault: VaultKind;
}

export interface VerifierBatchResult {
  readonly outcomes: Array<{ vault: VaultKind; id: string; outcome: VerifierOutcome }>;
  readonly modelCalled: boolean;
  readonly model: string;
  readonly batchId: string;
  readonly costUsd?: number;
}

/** ONE short model call per admission batch. Layered: the deterministic
 * contract check runs first per entry (contract-failing entries record
 * contract-fail with NO model call); when every entry fails the contract the
 * call is skipped entirely. */
export async function runVerifierPassBatch(args: {
  readonly batchId: string;
  readonly staged: readonly VerifierBatchEntry[];
  readonly wiki: readonly VerifierWikiEntry[];
  readonly model: string;
  readonly at: string;
  readonly generateText: VerifierModelCall["generateText"];
}): Promise<VerifierBatchResult> {
  const outcomes: VerifierBatchResult["outcomes"] = [];
  const eligible: VerifierBatchEntry[] = [];
  for (const entry of args.staged) {
    const contract = checkAdmissionContract({
      content: entry.content,
      sourceLink: entry.sourceLink,
      scopeStamp: entry.scopeStamp,
      status: "UNVERIFIED",
    });
    if (!contract.admitted) {
      outcomes.push({
        vault: entry.vault,
        id: entry.id,
        outcome: {
          verdict: "contract-fail",
          contradictions: [...contract.reasons],
          at: args.at,
          model: args.model,
          batchId: args.batchId,
        },
      });
    } else {
      eligible.push(entry);
    }
  }
  if (eligible.length === 0) {
    return { outcomes, modelCalled: false, model: args.model, batchId: args.batchId };
  }
  const prompt = buildVerifierPrompt(eligible, args.wiki);
  const response = await args.generateText({ model: args.model, prompt, maxTokens: VERIFIER_PASS_MAX_TOKENS });
  const parsed = parseVerifierResponse(response.text, eligible.map((e) => e.id));
  for (const entry of eligible) {
    const hit = parsed.get(entry.id) ?? {
      verdict: "flagged" as const,
      contradictions: ["verifier returned no verdict for this entry: recorded, stays staged"],
    };
    outcomes.push({
      vault: entry.vault,
      id: entry.id,
      outcome: {
        verdict: hit.verdict,
        contradictions: [...hit.contradictions],
        at: args.at,
        model: args.model,
        batchId: args.batchId,
      },
    });
  }
  return {
    outcomes,
    modelCalled: true,
    model: args.model,
    batchId: args.batchId,
    ...(response.costUsd === undefined ? {} : { costUsd: response.costUsd }),
  };
}

/** Rate bound (optional plugin option): at most ratePerHour passes per rolling
 * hour. Absent means no bound beyond the structural cap. */
export function verifierRateAllows(
  runs: readonly string[],
  nowIso: string,
  ratePerHour?: number,
): boolean {
  if (ratePerHour === undefined) return true;
  const now = Date.parse(nowIso);
  if (Number.isNaN(now)) return false;
  const windowStart = now - 3_600_000;
  let count = 0;
  for (const stamp of runs) {
    const ms = Date.parse(stamp);
    if (!Number.isNaN(ms) && ms > windowStart && ms <= now) count += 1;
  }
  return count < ratePerHour;
}

/** Outcome-key binding: vault:id with a live vault and a non-empty id. */
function isOutcomeKey(key: string): boolean {
  const cut = key.indexOf(":");
  if (cut < 0) return false;
  const head = key.slice(0, cut);
  const id = key.slice(cut + 1);
  return (head === "project" || head === "machine") && id.length > 0;
}

/** Fail-closed outcome shape: the verdict enum plus string at/model/batchId
 * plus a string-only contradictions list. Anything else refuses at restore
 * (a corrupted snapshot never seats verdict:promoted past the gate). */
function isVerifierOutcome(value: unknown): value is VerifierOutcome {
  if (typeof value !== "object" || value === null) return false;
  const rec = value as Record<string, unknown>;
  const verdict = rec["verdict"];
  if (verdict !== "promoted" && verdict !== "flagged" && verdict !== "contract-fail") return false;
  if (typeof rec["at"] !== "string" || typeof rec["model"] !== "string" || typeof rec["batchId"] !== "string") {
    return false;
  }
  const contradictions = rec["contradictions"];
  return Array.isArray(contradictions) && contradictions.every((c): c is string => typeof c === "string");
}

// ----------------------------------------------------------------- registry --

export interface CompileRequest {
  readonly trigger: "promotion" | "supersede" | "user-request";
  readonly vault?: VaultKind;
  readonly entryId?: string;
  readonly at: string;
  readonly by: string;
}

export interface AdmissionSnapshot {
  readonly version: 1;
  readonly outcomes: Readonly<Record<string, VerifierOutcome>>;
  readonly compileQueue: readonly CompileRequest[];
  readonly passRuns: readonly string[];
  /** Mirror entries keyed vault:id, each carrying its vault for restore. */
  readonly mirror: Readonly<Record<string, RecallMirrorEntry & { readonly vault: VaultKind }>>;
}

/** In-memory admission state: pending verifier outcomes, the compile queue
 * (Stage C consumes it), the KV-mirror map, and pass-run timestamps for the
 * rate bound. Vault FILES are the record — this snapshot carries none. */
export class MemoryAdmissionRegistry {
  private readonly outcomes = new Map<string, VerifierOutcome>();
  private readonly queue: CompileRequest[] = [];
  private readonly runs: string[] = [];
  private readonly mirror: RecallMirror = new Map();

  static outcomeKey(vault: VaultKind, id: string): string {
    return `${vault}:${id}`;
  }

  recordOutcome(vault: VaultKind, id: string, outcome: VerifierOutcome): void {
    this.outcomes.set(MemoryAdmissionRegistry.outcomeKey(vault, id), outcome);
  }

  getOutcome(vault: VaultKind, id: string): VerifierOutcome | undefined {
    return this.outcomes.get(MemoryAdmissionRegistry.outcomeKey(vault, id));
  }

  /** Consume the pass outcome (the promote gate spends it — no double-promote). */
  consumeOutcome(vault: VaultKind, id: string): VerifierOutcome | undefined {
    const key = MemoryAdmissionRegistry.outcomeKey(vault, id);
    const found = this.outcomes.get(key);
    if (found !== undefined) this.outcomes.delete(key);
    return found;
  }

  pendingOutcomes(): Readonly<Record<string, VerifierOutcome>> {
    return Object.fromEntries(this.outcomes);
  }

  queueCompile(request: CompileRequest): number {
    this.queue.push(request);
    return this.queue.length;
  }

  /** Drain the compile queue for a trigger-time run (order preserved).
   * The caller re-queues the unconsumed entries (and everything, on a
   * compile failure — the queue entry stays for retry on the next trigger). */
  drainCompileQueue(): CompileRequest[] {
    const out = [...this.queue];
    this.queue.length = 0;
    return out;
  }

  getCompileQueue(): readonly CompileRequest[] {
    return [...this.queue];
  }

  notePassRun(at: string): void {
    this.runs.push(at);
  }

  passRuns(): readonly string[] {
    return [...this.runs];
  }

  /** Mirror the file record into the KV map (recall aid only — NEVER the record). */
  mirrorSyncFromFiles(paths: VaultPaths, vault: VaultKind, id: string): void {
    const key = mirrorEntryKey(vault, id);
    try {
      const { raw, index } = readEntry(paths, vault, id);
      if (index.tombstone !== undefined) {
        this.mirror.delete(key);
        return;
      }
      this.mirror.set(key, { id, content: raw.content, sources: [raw.sourceLink] });
    } catch {
      this.mirror.delete(key);
    }
  }

  mirrorRemove(vault: VaultKind, id: string): void {
    this.mirror.delete(mirrorEntryKey(vault, id));
  }

  mirrorMap(): RecallMirror {
    return this.mirror;
  }

  snapshot(): AdmissionSnapshot {
    const mirror: Record<string, RecallMirrorEntry & { readonly vault: VaultKind }> = {};
    for (const [key, entry] of this.mirror) {
      const cut = key.indexOf(":");
      const head = cut < 0 ? "" : key.slice(0, cut);
      if (head !== "project" && head !== "machine") continue;
      mirror[key] = { ...entry, sources: [...entry.sources], vault: head };
    }
    return {
      version: 1,
      outcomes: Object.fromEntries(this.outcomes),
      compileQueue: [...this.queue],
      passRuns: [...this.runs],
      mirror,
    };
  }

  restore(snapshot: AdmissionSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported memory admission snapshot");
    for (const [key, outcome] of Object.entries(snapshot.outcomes)) {
      if (!isOutcomeKey(key) || !isVerifierOutcome(outcome)) {
        throw new Error("malformed memory admission snapshot: outcome refused (fail-closed)");
      }
    }
    this.outcomes.clear();
    for (const [key, outcome] of Object.entries(snapshot.outcomes)) {
      this.outcomes.set(key, outcome);
    }
    this.queue.length = 0;
    this.queue.push(...snapshot.compileQueue);
    this.runs.length = 0;
    this.runs.push(...snapshot.passRuns);
    this.mirror.clear();
    for (const [key, entry] of Object.entries(snapshot.mirror)) {
      if (entry.vault !== "project" && entry.vault !== "machine") continue;
      if (mirrorEntryKey(entry.vault, entry.id) !== key) continue;
      this.mirror.set(key, { id: entry.id, content: entry.content, sources: [...entry.sources] });
    }
  }
}

/** Wiki/index context for the pass prompt: promoted entries only (tombstones
 * and staged drafts never feed the lint baseline), capped (mechanism caps). */
export function buildWikiContext(
  paths: VaultPaths,
  kinds: readonly VaultKind[],
  maxEntries: number = VERIFIER_WIKI_CONTEXT_ENTRIES,
  maxChars: number = VERIFIER_WIKI_CONTENT_CHARS,
): VerifierWikiEntry[] {
  const out: VerifierWikiEntry[] = [];
  for (const kind of kinds) {
    for (const entry of listEntries(paths, kind, { status: "promoted" })) {
      if (out.length >= maxEntries) return out;
      try {
        const { raw } = readEntry(paths, kind, entry.id);
        out.push({
          id: entry.id,
          snippet: raw.content.slice(0, maxChars),
          sourceLink: entry.sourceLink,
        });
      } catch {
        continue;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------- pass run --

/** Verifier plugin options (no invented defaults): cost/rate bounds are
 * optional; absent means no bound beyond the structural cap
 * (VERIFIER_PASS_MAX_TOKENS). */
export interface MemoryVerifierBinding {
  readonly generateText: VerifierModelCall["generateText"];
  readonly costBoundUsd?: number | undefined;
  readonly ratePerHour?: number | undefined;
}

export interface AdmissionPassRequest {
  readonly registry: MemoryAdmissionRegistry;
  readonly paths: VaultPaths;
  readonly entries: ReadonlyArray<{ readonly vault: VaultKind; readonly id: string }>;
  readonly verifier: MemoryVerifierBinding | undefined;
  readonly preset: ModelPresetId;
  readonly disclose: ((line: string) => void) | undefined;
  readonly batchId: string;
  readonly at: string;
}

export interface AdmissionPassResult {
  readonly ran: boolean;
  readonly reason?: string;
  readonly batchId?: string;
  readonly model?: string;
  readonly modelCalled?: boolean;
  readonly outcomes?: ReadonlyArray<{
    readonly vault: VaultKind;
    readonly id: string;
    readonly verdict: VerifierVerdict;
    readonly contradictions: readonly string[];
  }>;
  readonly detail?: string;
}

/** Run the ephemeral verifier pass over staged entries (ONE model call per
 * batch) and record the outcomes. Fail-closed throughout: no model, no
 * binding, rate breach, cost breach, or model error all leave the entries
 * staged + disclosed — never silent, never blocking the stage. */
export async function runAdmissionPass(req: AdmissionPassRequest): Promise<AdmissionPassResult> {
  const scope = req.entries.map((e) => `${e.vault}:${e.id}`).join(",");
  let model: string;
  try {
    model = seekerModelFor(req.preset);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    req.disclose?.(`memory.verifier.failed ${scope} :: ${detail}`);
    return { ran: false, reason: "MEMORY-NO-MODEL", detail };
  }
  if (req.verifier === undefined) {
    const detail = "no verifier model binding — pass skipped, entries stay staged";
    req.disclose?.(`memory.verifier.unbound ${scope} :: ${detail}`);
    return { ran: false, reason: "MEMORY-VERIFIER-UNBOUND", detail };
  }
  if (!verifierRateAllows(req.registry.passRuns(), req.at, req.verifier.ratePerHour)) {
    const detail = `rate bound reached (${String(req.verifier.ratePerHour)}/hour) — pass skipped, entries stay staged`;
    req.disclose?.(`memory.verifier.rate-limited ${scope} :: ${detail}`);
    return { ran: false, reason: "MEMORY-VERIFIER-RATE-LIMITED", detail };
  }
  const batch: VerifierBatchEntry[] = [];
  for (const entry of req.entries) {
    try {
      const { raw } = readEntry(req.paths, entry.vault, entry.id);
      batch.push({
        vault: entry.vault,
        id: entry.id,
        content: raw.content,
        sourceLink: raw.sourceLink,
        scopeStamp: raw.scopeStamp,
      });
    } catch {
      continue;
    }
  }
  if (batch.length === 0) {
    return { ran: true, batchId: req.batchId, model, modelCalled: false, outcomes: [] };
  }
  const wiki = buildWikiContext(req.paths, ["project", "machine"]);
  let batchResult: VerifierBatchResult;
  try {
    batchResult = await runVerifierPassBatch({
      batchId: req.batchId,
      staged: batch,
      wiki,
      model,
      at: req.at,
      generateText: req.verifier.generateText,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    req.disclose?.(`memory.verifier.failed ${scope} :: ${detail}`);
    return { ran: false, reason: "MEMORY-VERIFIER-FAILED", detail };
  }
  if (
    req.verifier.costBoundUsd !== undefined &&
    batchResult.costUsd !== undefined &&
    batchResult.costUsd > req.verifier.costBoundUsd
  ) {
    const detail = `cost bound exceeded (reported $${batchResult.costUsd} > $${req.verifier.costBoundUsd}) — outcomes discarded, entries stay staged`;
    req.disclose?.(`memory.verifier.cost-bound ${scope} :: ${detail}`);
    req.registry.notePassRun(req.at);
    return { ran: false, reason: "MEMORY-VERIFIER-COST-BOUND", detail };
  }
  for (const outcome of batchResult.outcomes) {
    req.registry.recordOutcome(outcome.vault, outcome.id, outcome.outcome);
  }
  req.registry.notePassRun(req.at);
  return {
    ran: true,
    batchId: req.batchId,
    model,
    modelCalled: batchResult.modelCalled,
    outcomes: batchResult.outcomes.map((o) => ({
      vault: o.vault,
      id: o.id,
      verdict: o.outcome.verdict,
      contradictions: [...o.outcome.contradictions],
    })),
  };
}

/** Translate vault/admission throws into stable MEMORY-* content refusals
 * (handlers return content, never throw). */
export function vaultRefusalFromError(err: unknown): { reason: string; detail: string } {
  const message = err instanceof Error ? err.message : String(err);
  const tagged = /^MEMORY-[A-Z-]+/.exec(message);
  if (tagged !== null) return { reason: tagged[0], detail: message };
  if (/admission blocked/.test(message)) return { reason: "MEMORY-ADMISSION-BLOCKED", detail: message };
  if (/already staged/.test(message)) return { reason: "MEMORY-DUPLICATE", detail: message };
  if (/unknown entry/.test(message)) return { reason: "MEMORY-NO-ENTRY", detail: message };
  if (/cross-repo supersede forbidden/.test(message)) return { reason: "MEMORY-CROSS-REPO", detail: message };
  if (/tombstoned/.test(message)) return { reason: "MEMORY-ENTRY-TOMBSTONED", detail: message };
  if (/invalid entry id/.test(message)) return { reason: "MEMORY-BAD-REQUEST", detail: message };
  if (/tombstone reason required/.test(message)) return { reason: "MEMORY-BAD-REQUEST", detail: message };
  if (/only staged entries promote/.test(message)) return { reason: "MEMORY-NOT-STAGED", detail: message };
  if (/lives in .* not /.test(message)) return { reason: "MEMORY-WRONG-VAULT", detail: message };
  return { reason: "MEMORY-FAILED", detail: message };
}
