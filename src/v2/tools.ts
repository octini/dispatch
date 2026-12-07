// Dispatch V2 host tools (OpenCode 2.3.0): the ten callable tools under
// the `dispatch` namespace, backed by the existing kernels.
//
// Authority: dispatch-xym (production-gap audit: the port registered no
// host tools and its delegation registry had no live lifecycle).
// `ctx.tool.transform((editor) => { editor.add({ name, description, input,
// options, execute }) })` with `options: { namespace: "dispatch", codemode:
// false }` yields the effective id `dispatch_<name>`. `execute(input,
// context)` returns `{ content, output?, metadata? }`; context carries
// `sessionID` (the parent session for delegate), `agent`, `messageID`,
// `signal`, `progress`.
//
// Handlers return `{ content: JSON.stringify(...) }`; domain refusals are
// content, never throws. Pi-era src/ is untouched; the port is additive.

import {
  validateEnvelope,
  type DelegationEnvelope,
  type DelegationRegistry,
} from "./delegation.js";
import {
  issueApproval,
  normalizeResourcePath,
  type MemoryGrantRegistry,
} from "./task-registry.js";
import {
  authorizeCompletionDeclaration,
  authorizeMutation,
  type BeadOperationLedger,
  type MutationRequest,
} from "./beads.js";
import {
  decideTrigger,
  type CouncilRegistry,
} from "./review.js";
import { validateClaimFindingsSection } from "./claims-detector.js";
import { type VisionRegistry } from "./vision-registry.js";
import {
  extractVisionImagePaths,
  isVisionMimicEnvelope,
  parkVisionBranch,
  resolveVisionRuntime,
  visionConsultDelegationDraft,
  type VisionConsultGate,
} from "./vision-flow.js";
import { NO_EYES_DISCLOSURE } from "./vision.js";
import {
  type AuthorizationProvenance,
  type AutoParkInput,
  type ClassVerdict,
  type CompactSpecRecord,
  type DeviationRecord,
  type DimensionState,
  type FourDimensionJustification,
  type ImpactCheckRecord,
  type ImpactItemNeed,
  type MaterialityInput,
  type ParkClass,
  type ParkRecord,
  type RenewalNeed,
  type SddRegistry,
  type TinyEligibilityInput,
} from "./sdd.js";
import path from "node:path";
import { normalizeAction } from "./authority-gate.js";
import { DISPATCH_SEATS, type SeatId } from "./seats.js";
import {
  backupModelFor,
  isBackupTrigger,
  resolveModelPreset,
  type BackupNoticeLog,
  type BackupUserDeclaration,
  type ModelPresetId,
} from "./agents.js";
import {
  MEMORY_TOOL_OPERATIONS,
  autoStamp,
  checkUserProvenance,
  memoryCallerRefused,
  runAdmissionPass,
  stampOverridePresent,
  vaultRefusalFromError,
  type MemoryAdmissionRegistry,
  type MemoryToolOperation,
  type MemoryVerifierBinding,
} from "./memory-admission.js";
import {
  deleteEntry,
  findIndexEntry,
  listEntries,
  promoteEntry,
  recallEntries,
  recallFromMirror,
  stageEntry,
  supersedeEntry,
  tombstoneRefusal,
  userDirectWriteEntry,
  type VaultDeps,
  type VaultPaths,
} from "./memory-vault.js";
import { RECALL_BACKEND_SELECTION, type CompileTrigger, type VaultKind } from "./memory-context.js";
import {
  assertRetrievalReadOnly,
  assertWriterRetrievalCall,
  classifyRetrievalFailure,
  donsetchTierFor,
  extractRetrievalTarget,
  extractStampSource,
  isListOnlySeat,
  resolveAfterTier,
  retrieveOpForLane,
  runDonsetchRetrieval,
  runDonsetchSubprocess,
  shapeListOnlyResult,
  type DonsetchSubprocessRunner,
  type RetrievalRuntimeBindings,
} from "./retrieval-tools.js";
import {
  createQuotaLedger as createRetrievalLedger,
  recordCall as recordRetrievalCall,
  stampEvidence as stampRetrievalEvidence,
} from "./retrieval.js";
import {
  exportVault,
  runWikiCompile,
  type WikiCompileResult,
} from "./memory-compile.js";
import {
  assertPermissionsInvariant,
  canonicalSkillName,
  resolveStillOver,
  seatSkillMetadata,
  trimToCap,
  HUMAN_ONLY_STEPS,
  type LicenseVerdict,
} from "./skills.js";
import {
  DEFAULT_EXPOSURE_BOUND,
  EXPOSURE_WARN_FRACTION,
  SKILL_INDEX,
  loadSkillBody,
  type LoadedSkillBody,
} from "../prompt.js";

/** Tool namespace: every registered tool executes as `dispatch_<name>`. */
export const DISPATCH_TOOL_NAMESPACE = "dispatch" as const;

export const DISPATCH_TOOL_NAMES = [
  "delegate",
  "status",
  "complete",
  "approve",
  "bead",
  "review",
  "sdd",
  "memory",
  "retrieve",
  "skill",
  "vision",
] as const;

export type DispatchToolName = (typeof DISPATCH_TOOL_NAMES)[number];

/** Effective host tool id for a Dispatch tool name. */
export function dispatchToolId(name: DispatchToolName): string {
  return `${DISPATCH_TOOL_NAMESPACE}_${name}`;
}

/** Minimal structural tool context (no host import): the fields the
 * 2.3.0 `execute(input, context)` contract guarantees. */
export interface DispatchToolExecuteContext {
  readonly sessionID: string;
  readonly agent: string;
  readonly messageID?: string;
  readonly signal?: unknown;
  readonly progress?: unknown;
}

export interface DispatchToolResult {
  readonly content: string;
  readonly output?: unknown;
  readonly metadata?: Record<string, unknown>;
}

/** Minimal structural tool definition mirroring the host `editor.add`. */
export interface DispatchToolDefinition {
  readonly name: DispatchToolName;
  readonly description: string;
  /** JSON Schema for the tool input. */
  readonly input: Record<string, unknown>;
  readonly options: { readonly namespace: "dispatch"; readonly codemode: false };
  readonly execute: (
    input: Record<string, unknown>,
    context: DispatchToolExecuteContext,
  ) => DispatchToolResult | Promise<DispatchToolResult>;
}

/** Minimal structural editor: the `editor` in `transform((editor) => …)`. */
export interface DispatchToolEditor {
  add(def: DispatchToolDefinition): void | Promise<void>;
}

/** Kernels backing the tools. All optional so registration always yields
 * the full surface; handlers refuse (as content) when their kernel is
 * unbound. */
export interface DispatchToolServices {
  readonly delegation?: DelegationRegistry | undefined;
  readonly grants?: MemoryGrantRegistry | undefined;
  readonly beads?: BeadOperationLedger | undefined;
  readonly council?: CouncilRegistry | undefined;
  /** SDD evidence registry backing the `dispatch_sdd` tool. */
  readonly sdd?: SddRegistry | undefined;
  /** Memory admission registry backing the `dispatch_memory` tool (verifier
   * outcomes, compile queue, KV mirror). Unbound every memory op refuses. */
  readonly memory?: MemoryAdmissionRegistry | undefined;
  /** Vault roots for the `dispatch_memory` tool (project dir + optional
   * machine override). Absent every memory op refuses (MEMORY-UNBOUND). */
  readonly vaultPaths?: VaultPaths | undefined;
  /** Verifier model binding for the `dispatch_memory` tool (model-call seam
   * plus optional cost/rate bounds). Absent the pass cannot run: stages
   * still land, the verifier section reports unbound (never silent). */
  readonly verifier?: MemoryVerifierBinding | undefined;
  /** Never-silent disclosure sink for the `dispatch_memory` tool (the
   * adapter binds the decision log; absent disclosures ride the content). */
  readonly disclose?: ((line: string) => void) | undefined;
  /** Active model preset selecting the backup tables (F7-MP-04/05).
   * Defaults to `personal` when absent (pi-delegate precedent); `none`
   * carries no table, so every backup dispatch refuses. */
  readonly modelPreset?: ModelPresetId | undefined;
  /** Decision-log slot for the backup notice (F7-MP-06, never silent).
   * A backup dispatch with no log bound refuses. */
  readonly backupNotices?: BackupNoticeLog | undefined;
  /** Retrieval runtime backing the `dispatch_retrieve` tool (Stage B,
   * F10-WR-01/02/03): quota ledger, caps, chain grants, key presence,
   * approved lookups (active envelope, adapter-threaded), standing
   * allowlist (user-only edits), injected subprocess runner + version
   * check. Absent the tool runs live-only (fresh ledger, empty
   * grants/approvals — writer search/fetch refuses until approvals thread
   * through). */
  readonly retrieval?: RetrievalRuntimeBindings | undefined;
  /** Skill-tool runtime (Stage C, F8-PS-03/05/09): exposure bound, attended
   * flag, committed exposure, artifact root, license overrides. Absent the
   * tool runs with defaults (pinned bound, attended, zero committed,
   * discovered root, table verdicts). */
  readonly skills?: SkillToolOptions | undefined;
  /** Vision record registry (F17-VL-11 Stage C, dispatch-9hw): the
   * downstream reference for stamped descriptions, disputes, and
   * re-reads. Absent every vision op refuses (VISION-UNBOUND). */
  readonly vision?: VisionRegistry | undefined;
  /** Live consult gate (F17-VL-10, accumulated review): the composition
   * the delegate tool's consult paths gate on — the merged flags
   * table, the preset's dispatcher capability, and the serving seeker
   * model (computed once per setup from the same sources as the
   * vision.pin derivation). Absent the tool refuses + parks every
   * consult (fail-closed: no known eyes). */
  readonly visionConsultGate?: VisionConsultGate | undefined;
}

/** Minimal structural after-hook event for tool results. */
export interface ToolExecuteAfterEvent {
  readonly tool: string;
  readonly input: Record<string, unknown>;
  readonly result: unknown;
  readonly sessionID?: string | undefined;
  readonly agent?: string | undefined;
}

/** Delegation token carried in the subagent prompt; the plugin's
 * before-hook parses it to enforce seat identity fail-closed. */
export const DELEGATION_TOKEN_PREFIX = "DISPATCH-DELEGATION";

const DELEGATION_TOKEN_RE = /DISPATCH-DELEGATION\s+([A-Za-z0-9_-]+)/;

/** Parse the delegation token from a subagent prompt; undefined when absent.
 * No-authority extractor (dispatch-aim): parsing never authorizes. The token
 * is a fast-fail pre-check input to `DelegationRegistry.authorizeSubagentLaunch`
 * (the single envelope gate), which re-validates the stored envelope, seat,
 * terminal state, and parent binding on every launch. */
export function parseDelegationToken(prompt: unknown): string | undefined {
  if (typeof prompt !== "string") return undefined;
  const match = DELEGATION_TOKEN_RE.exec(prompt);
  const token = match?.[1];
  return token === undefined || token.length === 0 ? undefined : token;
}

/** Prompt prefix the delegate tool returns for a fresh delegation: the
 * fail-closed delegation token plus one concise seat/role line — the
 * identity carrier on the subagent path (the host does not apply agent
 * config prompts there). The token stays first so `parseDelegationToken`
 * and the before-hook enforcement match unchanged. Role text reuses the
 * seat's configured role (seats.ts), never a duplicated prompt. */
export function delegationPromptPrefix(delegationId: string, seat?: SeatId): string {
  if (seat === undefined) return `${DELEGATION_TOKEN_PREFIX} ${delegationId}`;
  const role = DISPATCH_SEATS.find((s) => s.id === seat)?.role ?? seat;
  return `${DELEGATION_TOKEN_PREFIX} ${delegationId}\nSeat: ${seat} \u2014 ${role}`;
}

function result(payload: unknown): DispatchToolResult {
  return { content: JSON.stringify(payload) };
}

/** Caller authority: every mutating Dispatch tool is dispatcher-only.
 * A specialist (or absent/unknown) caller is refused as content — never
 * thrown — so a compromised child cannot self-mint approvals, mutate
 * Beads, or forge a council verdict. `status` stays read-only for all. */
function callerRefused(context: DispatchToolExecuteContext): DispatchToolResult | undefined {
  if (context.agent === "dispatcher") return undefined;
  return result({
    refused: true,
    reason: "DISPATCH-CALLER-DENIED",
    agent: typeof context.agent === "string" ? context.agent : typeof context.agent,
  });
}

function isSeatId(value: unknown): value is SeatId {
  return typeof value === "string" && DISPATCH_SEATS.some((s) => s.id === value);
}

function stringField(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  return typeof value === "string" ? value : "";
}

function stringArrayField(input: Record<string, unknown>, key: string): string[] {
  const value = input[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function optionalStringArray(input: Record<string, unknown>, key: string): string[] | undefined {
  const value = input[key];
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function delegationEnvelopeFromInput(input: Record<string, unknown>): DelegationEnvelope {
  const approvedLookups = optionalStringArray(input, "approvedLookups");
  const base = {
    delegationId: stringField(input, "delegationId"),
    lineageId: stringField(input, "lineageId"),
    taskId: stringField(input, "taskId"),
    seat: (isSeatId(input["seat"]) ? input["seat"] : "writer") as SeatId,
    issuedBy: input["issuedBy"] as DelegationEnvelope["issuedBy"],
    taskContent: stringField(input, "taskContent"),
    requirements: stringArrayField(input, "requirements"),
    prohibitions: stringArrayField(input, "prohibitions"),
    artifacts: stringArrayField(input, "artifacts"),
    omissions: stringArrayField(input, "omissions"),
    specRevision: stringField(input, "specRevision"),
    returnContract: stringField(input, "returnContract"),
    issuedAt: stringField(input, "issuedAt"),
  };
  if (approvedLookups === undefined) return base;
  return { ...base, approvedLookups };
}

const ENVELOPE_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: [
    "delegationId",
    "lineageId",
    "taskId",
    "seat",
    "issuedBy",
    "taskContent",
    "requirements",
    "prohibitions",
    "artifacts",
    "specRevision",
    "returnContract",
    "issuedAt",
  ],
  properties: {
    delegationId: { type: "string" },
    lineageId: { type: "string" },
    taskId: { type: "string" },
    seat: { type: "string", enum: ["dispatcher", "writer", "seeker", "expert"] },
    issuedBy: { type: "string", const: "dispatcher" },
    taskContent: { type: "string" },
    approvedLookups: { type: "array", items: { type: "string" } },
    requirements: { type: "array", items: { type: "string" } },
    prohibitions: { type: "array", items: { type: "string" } },
    artifacts: { type: "array", items: { type: "string" } },
    // dispatch-90x: optional with a [] default — the dispatcher model
    // omits it on the first call and a schema rejection stalls the run.
    // Absence already coerces to [] in delegationEnvelopeFromInput.
    omissions: { type: "array", items: { type: "string" }, default: [] },
    specRevision: { type: "string" },
    returnContract: { type: "string" },
    issuedAt: { type: "string" },
    // dispatch-9hw live legs (F17-VL-04): the optional consult block —
    // image paths + ask from which the tool constructs the marked Seeker
    // consult (the brief carries the marker + structured-return
    // instruction, the returnContract carries the consult contract, the
    // artifacts carry the image paths). Seat must be seeker; never
    // composes with backup/repair carriers. Host-enforced where the host
    // enforces schemas; the tool re-validates strictly.
    consult: {
      type: "object",
      properties: {
        imagePaths: { type: "array", items: { type: "string" } },
        ask: { type: "string" },
      },
    },
    // dispatch-cy0 piece 1 (F7-MP-04/05/06): optional backup carrier —
    // dispatches the ONE named backup from the preset table as a FRESH
    // intent with a logged notice. Host-enforced where the host enforces
    // schemas; the tool re-validates strictly.
    backup: {
      type: "object",
      required: ["forSeat", "trigger"],
      properties: {
        forSeat: { type: "string", enum: ["dispatcher", "writer", "seeker", "expert"] },
        trigger: {
          type: "string",
          enum: ["unavailability", "bounded-retry-failure", "user-declaration"],
        },
        priorDelegationId: { type: "string" },
        userDeclaration: {
          type: "object",
          required: ["kind", "instruction"],
          properties: {
            kind: { type: "string" },
            instruction: { type: "string" },
          },
        },
      },
    },
    // Round 1 F2: optional repair carrier — a re-review delegation spends
    // one repair cycle (the tool derives the cycle; the dispatcher never
    // supplies it). Absent = a fresh dispatch, no budget touched.
    repair: {
      type: "object",
      required: ["taskId", "kind"],
      properties: {
        taskId: { type: "string" },
        kind: { type: "string", enum: ["task", "integration"] },
        findingId: { type: "string" },
      },
    },
  },
};

/**
 * F7 backup carrier (dispatch-cy0 piece 1: F7-MP-04/05/06) — the ONLY
 * substitution path. The envelope's model resolves from the preset backup
 * table (personal path; work path when the preset is work); a seat with no
 * named backup refuses. The notice logs BEFORE registration (a dispatch
 * that cannot log refuses — never silent); the backup is a NEW intent
 * (a resume-shaped carrier refuses); the affected branch parks until the
 * backup registration owns it (mechanical clear, no user ask). Backup
 * dispatches charge the SAME per-task crash budget (F5-Q2 ≤2/task — reuse);
 * at the max the dispatch refuses and the branch escalates. Only the
 * unavailability crash class escalates a backup crash (dual-unavailable —
 * kernel `noteBackupCrash`); the trigger classes stay parameters throughout.
 *
 * ENFORCEMENT BOUNDARY (recorded, not implemented): this carrier is the
 * substitution path only. Refusing off-assignment models on normal
 * dispatches (the per-seat hard pin) is the hard-pin probe's outcome — not
 * built here: normal dispatches ignore input.model entirely.
 */
function executeBackupDelegate(
  delegation: DelegationRegistry | undefined,
  sdd: SddRegistry | undefined,
  preset: ModelPresetId,
  notices: BackupNoticeLog | undefined,
  envelope: DelegationEnvelope,
  backupInput: Record<string, unknown>,
  input: Record<string, unknown>,
  context: DispatchToolExecuteContext,
): DispatchToolResult {
  const delegationId = envelope.delegationId;
  // The envelope seat does the work; the carrier names whose substitution
  // this is — they must agree, or the parked branch is ambiguous.
  const forSeat: unknown = backupInput["forSeat"];
  if (!isSeatId(forSeat)) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-SEAT", delegationId });
  }
  if (forSeat !== envelope.seat) {
    return result({ registered: false, reason: "DELEG-BACKUP-SEAT-MISMATCH", delegationId });
  }
  // The preset table is the ONLY model source: a caller-supplied model on
  // a backup carrier refuses (normal dispatches ignore input.model —
  // assignment enforcement is the probe's outcome, recorded boundary).
  if (input["model"] !== undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-REQUEST", delegationId });
  }
  // Backup + repair never compose (unspecified composition refuses). A
  // present-but-malformed repair refuses as DELEG-BAD-REQUEST (piece-2
  // review rider a — the never-silent class: a junk carrier must not
  // proceed as a backup dispatch with the repair silently dropped).
  if (input["repair"] !== undefined && recordField(input, "repair") === undefined) {
    return result({ registered: false, reason: "DELEG-BAD-REQUEST", delegationId });
  }
  if (recordField(input, "repair") !== undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-REQUEST", delegationId });
  }
  const trigger: unknown = backupInput["trigger"];
  if (!isBackupTrigger(trigger)) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-TRIGGER", delegationId });
  }
  // Fresh session, never a resume: relabeling the prior delegation refuses
  // here — before every probe and side effect, so the resume shape is named
  // even for a registered or parked id. A present-but-malformed prior id
  // refuses (never silently dropped).
  const priorRaw = backupInput["priorDelegationId"];
  if (priorRaw !== undefined && typeof priorRaw !== "string") {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-REQUEST", delegationId });
  }
  const priorDelegationId = typeof priorRaw === "string" ? priorRaw : "";
  if (priorDelegationId !== "" && priorDelegationId === delegationId) {
    return result({ registered: false, reason: "DELEG-BACKUP-RESUME", delegationId });
  }
  // Tool-level park gate + duplicate-id probe (normal-path order): a parked
  // branch or a reused id refuses BEFORE the budget charge and the notice —
  // neither is spent on a dispatch that cannot register.
  const branch = `${forSeat}/${envelope.taskId}`;
  if (sdd !== undefined && sdd.isBranchParked(branch)) {
    return result({ registered: false, reason: "DELEG-BRANCH-PARKED", delegationId });
  }
  if (delegation !== undefined && delegation.getIntent(delegationId) !== undefined) {
    return result({ registered: false, reason: "DELEG-DUPLICATE", delegationId });
  }
  // The prior delegation must own this branch (same seat, same task).
  if (priorDelegationId !== "") {
    if (delegation === undefined) {
      return result({ registered: false, reason: "DELEG-UNBOUND", delegationId });
    }
    const prior = delegation.getIntent(priorDelegationId);
    if (
      prior === undefined ||
      prior.seat !== forSeat ||
      prior.envelope.taskId !== envelope.taskId
    ) {
      return result({ registered: false, reason: "DELEG-BACKUP-BAD-PRIOR", delegationId });
    }
  }
  // User-declaration provenance (F2-Q6 pattern): required on its trigger,
  // refused elsewhere; only the two kinds count, verbatim + non-empty.
  const declarationRaw = backupInput["userDeclaration"];
  const declarationInput = recordField(backupInput, "userDeclaration");
  if (declarationRaw !== undefined && declarationInput === undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-REQUEST", delegationId });
  }
  let declaration: BackupUserDeclaration | undefined;
  if (trigger === "user-declaration") {
    if (declarationInput === undefined) {
      return result({ registered: false, reason: "DELEG-BACKUP-NO-INSTRUCTION", delegationId });
    }
    const kind = declarationInput["kind"];
    const instruction = declarationInput["instruction"];
    if (kind !== "user-direct" && kind !== "explicit-instruction") {
      return result({ registered: false, reason: "DELEG-BACKUP-BAD-PROVENANCE", delegationId });
    }
    if (typeof instruction !== "string" || instruction.length === 0) {
      return result({ registered: false, reason: "DELEG-BACKUP-NO-INSTRUCTION", delegationId });
    }
    declaration = { kind, instruction };
  } else if (declarationInput !== undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-BAD-REQUEST", delegationId });
  }
  // One named backup per seat per path — no backup means no substitution
  // (the affected branch parks per F3-SD-04a instead — caller duty).
  const backupModel = backupModelFor(preset, forSeat);
  if (backupModel === undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-NO-BACKUP", delegationId });
  }
  if (delegation === undefined) {
    return result({ registered: false, reason: "DELEG-UNBOUND", delegationId });
  }
  // Park-until-owned and the exhausted-path escalation need the park
  // lifecycle: without sdd the backup refuses (fail-closed, never silent).
  if (sdd === undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-NO-SDD", delegationId });
  }
  // Item 2: backup dispatches charge the SAME per-task crash budget (F5-Q2
  // ≤2/task — reuse, recorded). At the max the dispatch refuses and the
  // affected branch parks + escalates (the parked-escalated terminal).
  const budget = delegation.noteCrash(envelope.taskId);
  if (!budget.allowed) {
    const now = new Date().toISOString();
    const branch = `${forSeat}/${envelope.taskId}`;
    const parkId = `backup-exhausted-${delegationId}`;
    const parked = sdd.parkBranch({
      id: parkId,
      affectedBranch: branch,
      parkPoint: "backup-dispatch",
      whatStaysFree: "independent branches proceed",
      perCaseMaterialityJustification: `backup dispatch refused: per-task crash/recovery budget exhausted (attempt ${budget.attempt}) — F7-MP-06`,
      class: "mechanical",
      parkedAt: now,
    });
    const escalated = parked.parked
      ? sdd.markParkEscalated(parkId, now)
      : { escalated: false, reason: parked.reason };
    return result({
      registered: false,
      reason: "DELEG-BACKUP-EXHAUSTED",
      delegationId,
      detail: budget.reason,
      escalatedParkId: parkId,
      escalated: escalated.escalated,
    });
  }
  // Item 1 (F7-MP-06, never silent): the notice lands BEFORE registration.
  // A dispatch that cannot log the notice refuses — the intent never stores.
  if (notices === undefined) {
    return result({ registered: false, reason: "DELEG-BACKUP-NOTICE-UNBOUND", delegationId });
  }
  const logged = notices.record({
    // The notice id is the dispatch identity: first-wins merge key, so a
    // second record for the same dispatch refuses (never double-counts).
    id: delegationId,
    event: "backup.dispatched",
    priorSeat: forSeat,
    backupModel,
    trigger,
    ...(priorDelegationId === "" ? {} : { priorDelegationId }),
  });
  if (!logged.recorded) {
    // Piece-2 review rider c: the refusal carries the log's refusal
    // reason in detail — the DUPLICATE signal must reach the dispatcher.
    return result({
      registered: false,
      reason: "DELEG-BACKUP-NO-NOTICE",
      delegationId,
      detail: logged.reason,
    });
  }
  // Fresh session, never an identity-equality exception: a NEW intent.
  const stored: DelegationEnvelope = { ...envelope, model: backupModel };
  const storedIntent = delegation.registerIntent(
    stored,
    context.sessionID,
    sdd,
    { forSeat, trigger, backupModel },
  );
  if (!storedIntent.registered) {
    return result({ registered: false, reason: storedIntent.reason, delegationId });
  }
  // Park-until-owned: the affected branch parks (mechanical — no user ask)
  // and the backup registration itself clears it (clearEvidence names the
  // registration; the dispatcher clears when the backup owns the work).
  const now = new Date().toISOString();
  const parkId = `backup-park-${delegationId}`;
  const parked = sdd.parkBranch({
    id: parkId,
    affectedBranch: branch,
    parkPoint: "backup-dispatch",
    whatStaysFree: "independent branches proceed",
    perCaseMaterialityJustification: `backup dispatch ${delegationId}: ${forSeat} unavailable (${trigger}); fresh ${backupModel} session dispatched — F7-MP-06`,
    class: "mechanical",
    parkedAt: now,
  });
  const cleared = parked.parked
    ? sdd.clearPark(parkId, {
        clearEvidence: `backup-registration:${delegationId}`,
        clearedAt: now,
      })
    : { cleared: false, reason: parked.reason };
  return result({
    registered: true,
    reason: storedIntent.reason,
    delegationId,
    promptPrefix: delegationPromptPrefix(delegationId, envelope.seat),
    seat: envelope.seat,
    backup: {
      forSeat,
      backupModel,
      trigger,
      ...(priorDelegationId === "" ? {} : { priorDelegationId }),
      ...(declaration === undefined ? {} : { userDeclaration: { ...declaration } }),
      parkId,
      parkCleared: cleared.cleared,
      ...(cleared.cleared ? {} : { parkDetail: cleared.reason }),
      attempt: budget.attempt,
    },
  });
}

function delegateTool(
  delegation: DelegationRegistry | undefined,
  sdd: SddRegistry | undefined,
  backup?: {
    readonly preset?: ModelPresetId | undefined;
    readonly notices?: BackupNoticeLog | undefined;
  },
  gate?: VisionConsultGate | undefined,
): DispatchToolDefinition {
  const backupPreset = backup?.preset ?? "personal";
  const backupNotices = backup?.notices;
  return {
    name: "delegate",
    description: "Delegate a task envelope to a Dispatch seat. Delegation is two-step: call dispatch_delegate FIRST; it returns promptPrefix. Start every child subagent prompt with that exact prefix verbatim; a subagent call without the delegation token is refused (DELEG-NO-IDENTITY). Optional repair:{taskId, kind:task|integration, findingId?} spends one repair cycle from the task or integration budget (the cycle derives from the used count); an exhausted budget refuses the delegation (DELEG-REPAIR-EXHAUSTED). Optional backup:{forSeat, trigger:unavailability|bounded-retry-failure|user-declaration, priorDelegationId?, userDeclaration?} (F7-MP-04/05/06) dispatches the ONE named backup from the preset table as a FRESH intent with a logged notice before registration, parks the affected branch until the backup registration owns it, and charges the per-task crash budget; at the max the branch escalates. Backup + repair never compose. VISION CONSULT (F17-VL-04) — to ask the seeker about images, pass seat:seeker with consult:{imagePaths, ask}. The tool builds the marked brief (observe + report + structured-return instruction), sets returnContract to the consult contract, and carries the image paths as artifacts; the consult routes to the seeker only (the multimodal Dispatcher reads directly — never use consult with another seat, and never hand-roll the marker into taskContent). The seeker reads the images and must return the structured JSON block {description, imageRefs, provenance}; the description is evidence-only, never ground truth. When the seeker reports, complete the delegation passing its report in dispatch_complete report. Consult never composes with backup/repair.", 
    input: ENVELOPE_SCHEMA,
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      let envelope = delegationEnvelopeFromInput(input);
      const errors = validateEnvelope(envelope);
      if (errors.length > 0) {
        return result({ registered: false, reason: "DELEG-BAD-ENVELOPE", errors });
      }
      if (!isSeatId(input["seat"])) {
        return result({ registered: false, reason: "DELEG-BAD-SEAT" });
      }
      // VL-10 runtime gate (dispatch-9hw accumulated review): a consult
      // needs a vision-capable seat AT CONSULT TIME — the same runtime
      // availability the synthetic path checks (serving seeker model
      // through the merged flags). No known eyes (or an unconfigured
      // gate) refuses with the VL-10 disclosure and parks the branch
      // per VL-10 (text-only work continues). Well-formed consults only:
      // malformed input refuses above without parking.
      const refuseNoEyesConsult = (): DispatchToolResult | undefined => {
        if (
          gate !== undefined &&
          resolveVisionRuntime({
            dispatcherCapable: gate.dispatcherCapable,
            seekerModel: gate.seekerModel,
            flags: gate.flags,
          }).availability === "proceed"
        ) {
          return undefined;
        }
        const branch = `seeker/${envelope.taskId}`;
        const at = new Date().toISOString();
        const parked = parkVisionBranch(sdd, {
          id: `vision-no-eyes-${branch}`,
          branch,
          reason: NO_EYES_DISCLOSURE,
          at,
          parkPoint: "vision-no-eyes",
        });
        return result({
          registered: false,
          reason: "DELEG-NO-EYES",
          delegationId: envelope.delegationId,
          disclosure: NO_EYES_DISCLOSURE,
          parked: parked.parked,
          parkId: parked.parkId,
        });
      };
      // G4(a): the approved-lookups carrier is validated here — a present
      // but non-string-array value refuses (never a silent fall-through to
      // an unapproved envelope); absence reads as no task-scoped approval.
      if (input["approvedLookups"] !== undefined) {
        const raw = input["approvedLookups"];
        if (!Array.isArray(raw) || raw.some((item) => typeof item !== "string")) {
          return result({ registered: false, reason: "DELEG-BAD-REQUEST" });
        }
      }
      // F7 backup carrier (dispatch-cy0): the substitution path.
      // Present-but-malformed shapes refuse (never a silent fall-through
      // to a normal dispatch — the never-silent posture).
      const backupRaw = input["backup"];
      const backupInput = recordField(input, "backup");
      if (backupRaw !== undefined && backupInput === undefined) {
        return result({
          registered: false,
          reason: "DELEG-BAD-REQUEST",
          delegationId: envelope.delegationId,
        });
      }
      // F17-VL-04 consult block (dispatch-9hw live legs): the tool
      // constructs the CONSULT delegation — the marked brief, the
      // consult returnContract, the image paths as artifacts — so the
      // live dispatcher reaches the vision flow through the tool
      // schema, not free text. The consult routes to the seeker only
      // (the multimodal Dispatcher reads directly); a present-but-
      // malformed block refuses, never a silent plain dispatch.
      const consultRaw = input["consult"];
      const consultInput = recordField(input, "consult");
      if (consultRaw !== undefined && consultInput === undefined) {
        return result({
          registered: false,
          reason: "DELEG-BAD-REQUEST",
          delegationId: envelope.delegationId,
        });
      }
      if (consultInput !== undefined) {
        if (backupInput !== undefined || input["repair"] !== undefined) {
          return result({
            registered: false,
            reason: "DELEG-CONSULT-BAD-REQUEST",
            delegationId: envelope.delegationId,
          });
        }
        if (envelope.seat !== "seeker") {
          return result({
            registered: false,
            reason: "DELEG-CONSULT-SEAT-MISMATCH",
            delegationId: envelope.delegationId,
          });
        }
        const rawPaths: unknown = consultInput["imagePaths"];
        const imagePaths = Array.isArray(rawPaths)
          ? rawPaths.filter((p): p is string => typeof p === "string" && p.length > 0)
          : [];
        if (!Array.isArray(rawPaths) || imagePaths.length !== rawPaths.length || imagePaths.length === 0) {
          return result({
            registered: false,
            reason: "DELEG-CONSULT-NO-IMAGES",
            delegationId: envelope.delegationId,
          });
        }
        const ask: unknown = consultInput["ask"];
        if (typeof ask !== "string" || ask.trim().length === 0) {
          return result({
            registered: false,
            reason: "DELEG-CONSULT-NO-ASK",
            delegationId: envelope.delegationId,
          });
        }
        const noEyesBlock = refuseNoEyesConsult();
        if (noEyesBlock !== undefined) return noEyesBlock;
        const draft = visionConsultDelegationDraft(imagePaths, ask);
        envelope = {
          ...envelope,
          taskContent: draft.taskContent,
          artifacts: [...draft.artifacts],
          returnContract: draft.returnContract,
        };
      }
      if (backupInput !== undefined) {
        return executeBackupDelegate(
          delegation,
          sdd,
          backupPreset,
          backupNotices,
          envelope,
          backupInput,
          input,
          context,
        );
      }
      // F17-VL-04 mimic upgrade (dispatch-9hw live emission stall): the
      // dispatcher model free-texts the consult protocol (marker prose,
      // invented shapes) instead of emitting the consult object. A
      // seeker envelope carrying the marker WITHOUT the consult contract
      // is recognized and upgraded to a proper consult here — the only
      // site where the envelope is still malleable (the backup path
      // above owns its envelope and is never upgraded). The image paths
      // extract from the brief; the brief is preserved verbatim as the
      // ask; the draft regenerates the proper marked brief (teaching the
      // exact return shape). No paths detectable → proceed plain with
      // the incomplete disclosure (never fabricate paths).
      let consultNote:
        | { upgraded: true; detectedPaths: string[]; askLength: number }
        | { upgraded: false; reason: string; disclosure: string }
        | undefined;
      if (
        isVisionMimicEnvelope({
          seat: envelope.seat,
          taskContent: envelope.taskContent,
          returnContract: envelope.returnContract,
        })
      ) {
        const askText = envelope.taskContent;
        const detectedPaths = extractVisionImagePaths(askText);
        if (detectedPaths.length > 0) {
          const noEyesMimic = refuseNoEyesConsult();
          if (noEyesMimic !== undefined) return noEyesMimic;
          const draft = visionConsultDelegationDraft(detectedPaths, askText);
          envelope = {
            ...envelope,
            taskContent: draft.taskContent,
            artifacts: [...draft.artifacts],
            returnContract: draft.returnContract,
          };
          consultNote = {
            upgraded: true,
            detectedPaths: [...detectedPaths],
            askLength: askText.length,
          };
        } else {
          consultNote = {
            upgraded: false,
            reason: "VISION-CONSULT-NO-PATHS",
            disclosure:
              "consult intent recognized (marker without the consult block) but no image paths detectable — proceeding as a plain delegation; never fabricated (F17-VL-04)",
          };
        }
      }
      // Park gate (F3-SD-04, Stage B): a parked branch refuses new
      // delegations; independent branches proceed.
      if (sdd !== undefined && sdd.isBranchParked(`${envelope.seat}/${envelope.taskId}`)) {
        return result({
          registered: false,
          reason: "DELEG-BRANCH-PARKED",
          delegationId: envelope.delegationId,
        });
      }
      if (delegation === undefined) {
        return result({ registered: false, reason: "DELEG-UNBOUND" });
      }
      // Round 1 F2: a repair delegation spends one budget cycle BEFORE the
      // intent stores — an exhausted budget refuses the delegation and the
      // dispatcher escalates/parks per the lifecycle. The tool derives the
      // cycle from the used count; the dispatcher never supplies it.
      let repairSpent: { kind: string; repairsUsed: number } | undefined;
      const repairInput = recordField(input, "repair");
      // Piece-2 rider (piece-1 review ruling): a present-but-malformed
      // repair carrier refuses (never a silent fresh dispatch).
      if (input["repair"] !== undefined && repairInput === undefined) {
        return result({
          registered: false,
          reason: "DELEG-BAD-REQUEST",
          delegationId: envelope.delegationId,
        });
      }
      if (repairInput !== undefined) {
        const repairTaskId = typeof repairInput["taskId"] === "string" ? repairInput["taskId"] : "";
        const repairKind = repairInput["kind"];
        if (
          repairTaskId.length === 0 ||
          (repairKind !== "task" && repairKind !== "integration")
        ) {
          return result({
            registered: false,
            reason: "DELEG-BAD-REQUEST",
            delegationId: envelope.delegationId,
          });
        }
        // Round 2 GAP 1: the carrier is bound to the delegated work — a
        // repair for any other task refuses, so an exhausted task cannot
        // be rescued by relabeling (M8 derive-and-verify pattern).
        if (repairTaskId !== envelope.taskId) {
          return result({
            registered: false,
            reason: "DELEG-REPAIR-TASK-MISMATCH",
            delegationId: envelope.delegationId,
          });
        }
        if (repairKind === "task") {
          // Round 2 GAP 3: no pre-check — the clamped cycle lets the kernel
          // refusal surface with its own reason in detail.
          const used = delegation.repairUsed(repairTaskId);
          const spent = delegation.registerRepair(repairTaskId, used >= 2 ? 2 : used + 1);
          if (!spent.allowed) {
            return result({
              registered: false,
              reason: "DELEG-REPAIR-EXHAUSTED",
              delegationId: envelope.delegationId,
              detail: spent.reason,
            });
          }
          repairSpent = { kind: "task", repairsUsed: spent.repairsUsed };
        } else {
          const findingId =
            typeof repairInput["findingId"] === "string" && repairInput["findingId"].length > 0
              ? repairInput["findingId"]
              : envelope.delegationId;
          const spent = delegation.registerIntegrationRepair(repairTaskId, findingId);
          if (!spent.allowed) {
            return result({
              registered: false,
              reason: "DELEG-REPAIR-EXHAUSTED",
              delegationId: envelope.delegationId,
              detail: spent.reason,
            });
          }
          repairSpent = { kind: "integration", repairsUsed: spent.repairsUsed };
        }
      }
      const stored = delegation.registerIntent(envelope, context.sessionID, sdd);
      if (!stored.registered) {
        return result({
          registered: false,
          reason: stored.reason,
          delegationId: envelope.delegationId,
        });
      }
      return result({
        registered: true,
        reason: stored.reason,
        delegationId: envelope.delegationId,
        promptPrefix: delegationPromptPrefix(envelope.delegationId, envelope.seat),
        seat: envelope.seat,
        ...(repairSpent === undefined ? {} : { repair: repairSpent }),
        ...(consultNote === undefined ? {} : { consult: consultNote }),
      });
    },
  };
}

function statusTool(delegation: DelegationRegistry | undefined): DispatchToolDefinition {
  return {
    name: "status",
    description: "Report a delegation intent: lifecycle state, linked child, and round count.",
    input: {
      type: "object",
      required: ["delegationId"],
      properties: { delegationId: { type: "string" } },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input) => {
      const delegationId = stringField(input, "delegationId");
      if (delegation === undefined) {
        return result({ found: false, reason: "DELEG-UNBOUND", delegationId });
      }
      const intent = delegation.getIntent(delegationId);
      if (intent === undefined) {
        return result({ found: false, reason: "DELEG-NO-RECORD", delegationId });
      }
      return result({
        found: true,
        delegationId: intent.delegationId,
        state: intent.state,
        seat: intent.seat,
        parentSessionID: intent.parentSessionID ?? null,
        childSessionID: intent.childSessionID ?? null,
        rounds: intent.rounds,
        // Advisory only: the last host-reported outcome, never a completion signal.
        outcome: intent.lastOutcome ?? null,
      });
    },
  };
}

/** Explicit dispatcher checkpoint: the only path that completes an
 * intent. Pending/active become completed; terminal and unknown ids
 * refuse. Never inferred from a host outcome. */
function completeTool(delegation: DelegationRegistry | undefined): DispatchToolDefinition {
  return {
    name: "complete",
    description:
      "Mark a delegation intent completed after the final report (dispatcher checkpoint). " +
      "Optional report: the specialist's report text — for a vision consult (F17-VL-04) carry the seeker's report verbatim here; " +
      "the return flow validates, stamps, and records it (a missing report discloses, never fabricates; a non-consult report is ignored). " +
      "Pending/active become completed; terminal and unknown ids refuse.",
    input: {
      type: "object",
      required: ["delegationId"],
      properties: { delegationId: { type: "string" }, report: { type: "string" } },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const delegationId = stringField(input, "delegationId");
      if (delegationId.length === 0) {
        return result({ completed: false, reason: "DELEG-BAD-REQUEST", delegationId });
      }
      if (delegation === undefined) {
        return result({ completed: false, reason: "DELEG-UNBOUND", delegationId });
      }
      const done = delegation.completeIntent(delegationId);
      return result({ ...done, delegationId });
    },
  };
}

function approveTool(grants: MemoryGrantRegistry | undefined): DispatchToolDefinition {
  return {
    name: "approve",
    description: "Issue a single-use path-bound approval through the Dispatch grant registry. Resources must be ABSOLUTE paths (normalized); relative paths are refused — the gate exact-matches against the evaluating session's session location directory, so only absolute stored paths can ever match.",
    input: {
      type: "object",
      required: ["action", "resources"],
      properties: {
        action: { type: "string" },
        resources: { type: "array", items: { type: "string" } },
        issuedBy: { type: "string", enum: ["dispatcher", "user"] },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const action = stringField(input, "action");
      const resources = stringArrayField(input, "resources");
      if (action.length === 0 || !Array.isArray(input["resources"])) {
        return result({ approved: false, reason: "APPROVAL-BAD-REQUEST" });
      }
      if (grants === undefined) {
        return result({ approved: false, reason: "APPROVAL-UNBOUND" });
      }
      // Approvals are stored under the normalized action so one approval
      // covers the write/patch aliases the gate normalizes to edit.
      // Identity is forced: the caller is the dispatcher (checked above),
      // so input issuedBy is ignored, never trusted.
      // Revision round 3 (MEDIUM-3): stored resources must be absolute
      // (normalized). The dispatcher passes absolutes in every live approval
      // to date; a relative resource could never match the gate's resolved
      // absolute and would silently never authorize, so refuse with
      // instruction. The absolute path is the binding; the issuing session
      // is audit hygiene only.
      const normalized = resources.map((r) => normalizeResourcePath(String(r)));
      const relative = resources.find((r) => !path.isAbsolute(normalizeResourcePath(String(r))));
      if (relative !== undefined) {
        return result({
          approved: false,
          reason: "APPROVAL-RELATIVE-RESOURCE",
          hint: "resources must be absolute paths (e.g. /abs/project/file); the gate resolves host-relative edit paths against the evaluating session's session location directory and exact-matches, so relative stored paths never authorize. Re-issue with absolute paths.",
        });
      }
      const record = issueApproval(
        grants,
        normalizeAction(action),
        normalized,
        "dispatcher",
        undefined,
        context.sessionID,
      );
      return result({ approved: true, record });
    },
  };
}

const BEAD_MUTATIONS = ["create", "claim", "close", "update", "dep", "reopen"] as const;

function beadTool(
  beads: BeadOperationLedger | undefined,
  sdd: SddRegistry | undefined,
): DispatchToolDefinition {
  return {
    name: "bead",
    description:
      "Authorize a typed Beads lifecycle mutation and begin the operation. " +
      "A close is a completion declaration (F3-SD-10): it carries the completion evidence " +
      "(requiredChecksPassed/coveringReviewHeld/approvalValid/manualCloseOnly, all defaulting clean) " +
      "plus openBlockers (the open acceptance gates) and an optional acceptanceId naming a recorded " +
      "AcceptanceRecord. Open blockers with no covering acceptance REFUSE the close; a covering " +
      "task-scoped acceptance naming every blocker accepts it.",
    input: {
      type: "object",
      required: ["mutation", "tracker"],
      properties: {
        mutation: { type: "string", enum: [...BEAD_MUTATIONS] },
        seat: { type: "string", enum: ["dispatcher", "writer", "seeker", "expert"] },
        issueKind: {
          type: "string",
          enum: ["planning", "research", "decision", "proposed-implementation", "implementation"],
        },
        approvalHeld: { type: "boolean" },
        tracker: { type: "string", enum: ["reachable", "outage"] },
        operationId: { type: "string" },
        requiredChecksPassed: { type: "boolean" },
        coveringReviewHeld: { type: "boolean" },
        approvalValid: { type: "boolean" },
        manualCloseOnly: { type: "boolean" },
        openBlockers: { type: "array", items: { type: "string" } },
        acceptanceId: { type: "string" },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const mutation = input["mutation"];
      const tracker = input["tracker"];
      if (
        typeof mutation !== "string" ||
        !(BEAD_MUTATIONS as readonly string[]).includes(mutation) ||
        (tracker !== "reachable" && tracker !== "outage")
      ) {
        return result({ allowed: false, reason: "BEADS-BAD-REQUEST" });
      }
      // Identity is forced: the caller is the dispatcher (checked above),
      // so input seat is ignored, never trusted.
      const seat = "dispatcher" as const;
      const request: MutationRequest = {
        mutation: mutation as MutationRequest["mutation"],
        seat,
        tracker,
        ...(typeof input["issueKind"] === "string"
          ? { issueKind: input["issueKind"] as NonNullable<MutationRequest["issueKind"]> }
          : {}),
        ...(typeof input["approvalHeld"] === "boolean" ? { approvalHeld: input["approvalHeld"] } : {}),
      };
      const verdict = authorizeMutation(request);
      if (!verdict.allowed) return result({ ...verdict });
      // Round 1 F1: a close is a completion declaration — the gate runs
      // BEFORE the operation begins. Evidence defaults clean (absent =
      // no gates declared); open blockers need the covering acceptance.
      let completion: { allowed: boolean; reason: string } | undefined;
      if (mutation === "close") {
        // Round 2 GAP 2: malformed declaration shapes refuse — a non-array
        // openBlockers, foreign elements, non-boolean evidence fields, or
        // a non-string acceptanceId never collapse to a clean default.
        const blockersInput = input["openBlockers"];
        const acceptanceInput = input["acceptanceId"];
        const evidenceKeys = [
          "requiredChecksPassed",
          "coveringReviewHeld",
          "approvalValid",
          "manualCloseOnly",
        ] as const;
        if (
          (blockersInput !== undefined &&
            (!Array.isArray(blockersInput) ||
              blockersInput.some((blocker) => typeof blocker !== "string"))) ||
          (acceptanceInput !== undefined && typeof acceptanceInput !== "string") ||
          evidenceKeys.some((key) => input[key] !== undefined && typeof input[key] !== "boolean")
        ) {
          return result({ allowed: false, reason: "BEADS-BAD-REQUEST" });
        }
        completion = authorizeCompletionDeclaration(
          {
            requiredChecksPassed: booleanField(input, "requiredChecksPassed") ?? true,
            coveringReviewHeld: booleanField(input, "coveringReviewHeld") ?? true,
            approvalValid: booleanField(input, "approvalValid") ?? true,
            manualCloseOnly: booleanField(input, "manualCloseOnly") ?? false,
          },
          {
            level: "task",
            openBlockers: stringArrayField(input, "openBlockers"),
            ...(typeof input["acceptanceId"] === "string" && input["acceptanceId"].length > 0
              ? { acceptanceId: input["acceptanceId"] }
              : {}),
          },
          sdd,
        );
        if (!completion.allowed) {
          return result({ ...completion, mutation: { ...verdict } });
        }
      }
      const operationId = input["operationId"];
      if (typeof operationId !== "string" || operationId.length === 0) {
        return result({ ...verdict, operation: { recorded: false, reason: "BEADS-NO-OPERATION-ID" } });
      }
      if (beads === undefined) {
        return result({ ...verdict, operation: { recorded: false, reason: "BEADS-LEDGER-UNBOUND" } });
      }
      const operation = beads.begin(operationId);
      return result({
        ...verdict,
        ...(completion === undefined ? {} : { completion: { ...completion } }),
        operation: { operationId, ...operation },
      });
    },
  };
}

/** F3-SD-09 evidence kinds: machine/model/user stay separate at the tool
 * boundary too — the kernel re-checks them. */
const COUNCIL_EVIDENCE_KINDS: readonly string[] = ["machine", "model", "user"];

function isEvidenceEnumerationInput(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const enumeration = value as Record<string, unknown>;
  for (const key of ["executedChecks", "inspectedEvidence"]) {
    const list = enumeration[key];
    if (!Array.isArray(list)) return false;
    for (const entry of list) {
      if (typeof entry !== "object" || entry === null) return false;
      const item = entry as Record<string, unknown>;
      if (typeof item["kind"] !== "string" || !COUNCIL_EVIDENCE_KINDS.includes(item["kind"])) {
        return false;
      }
      if (typeof item["ref"] !== "string" || item["ref"].length === 0) return false;
    }
  }
  return true;
}

function isSubstituteOfInput(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const substitute = value as Record<string, unknown>;
  return (
    typeof substitute["caseId"] === "string" &&
    substitute["caseId"].length > 0 &&
    typeof substitute["revision"] === "string" &&
    substitute["revision"].length > 0
  );
}

/** Controlled waiver scopes (F3-SD-11, round 1): the boundary enforces
 * the enum — a paraphrase scope never reaches the kernel. */
const COUNCIL_WAIVER_SCOPES: readonly string[] = [
  "self-authorization",
  "forged-approval",
  "validation-bypass",
  "text-granted-authority",
  "configurable-change",
];

function isWaiverInput(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const waiver = value as Record<string, unknown>;
  if (typeof waiver["scope"] !== "string" || !COUNCIL_WAIVER_SCOPES.includes(waiver["scope"])) {
    return false;
  }
  const flow = waiver["changeFlow"];
  if (flow !== undefined && (typeof flow !== "object" || flow === null)) return false;
  return true;
}

/** Structural run-shape check before `recordRun`: the kernel dereferences
 * `run.verdict.verdict`, so a malformed run would throw. Malformed input
 * refuses as content, never throws. */
function isCouncilRunRecord(value: unknown): value is Parameters<CouncilRegistry["recordRun"]>[0] {
  if (typeof value !== "object" || value === null) return false;
  const run = value as Record<string, unknown>;
  if (typeof run["caseId"] !== "string" || typeof run["artifactRevision"] !== "string") return false;
  const trigger = run["trigger"];
  if (trigger !== "designated" && trigger !== "on-demand" && trigger !== "routine") return false;
  const packet = run["packet"];
  if (typeof packet !== "object" || packet === null) return false;
  // F15-RD-05: the packet assembly carries the detector's pass — an absent
  // or malformed claimFindings section refuses at the boundary (never a
  // silent unsectioned record).
  if (
    validateClaimFindingsSection((packet as Record<string, unknown>)["claimFindings"]).length > 0
  ) {
    return false;
  }
  const returns = run["returns"];
  if (!Array.isArray(returns)) return false;
  // Exactly-3 at the tool boundary (dispatch-607B): the schema's
  // min/maxItems is host-dependent, so the shape check re-pins it and
  // the registry re-checks it — a 2-lens run refuses as BAD-REQUEST here.
  if (returns.length !== 3) return false;
  const verdict = run["verdict"];
  if (typeof verdict !== "object" || verdict === null) return false;
  const outcome = (verdict as Record<string, unknown>)["verdict"];
  if (outcome !== "pass" && outcome !== "block" && outcome !== "no-verdict") return false;
  // F3-SD-09: the enumeration must be present (empty arrays allowed); the
  // kernel refuses the record without it. Substitute and waiver labels are
  // optional, but malformed labels refuse here.
  if (!isEvidenceEnumerationInput(run["evidenceEnumeration"])) return false;
  const substituteOf = run["substituteOf"];
  if (substituteOf !== undefined && !isSubstituteOfInput(substituteOf)) return false;
  const waiver = run["waiver"];
  if (waiver !== undefined && !isWaiverInput(waiver)) return false;
  return true;
}

/** Evidence item shape for the F3-SD-09 enumeration (dispatch-4sk Stage C):
 * {kind: machine/model/user, ref: string}. Host-enforced where the host
 * enforces schemas; the registry re-checks it at record time. */
const EVIDENCE_REF_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["kind", "ref"],
  properties: {
    kind: { type: "string", enum: ["machine", "model", "user"] },
    ref: { type: "string" },
  },
};

/** LensFinding item shape for the findings arrays (dispatch-607B):
 * the description already promises {id, severity, text} — the schema now
 * pins it instead of a bare {type:"array"}. Host-enforced where the host
 * enforces schemas; the registry deliberately does NOT re-police finding
 * content at record time (RECORD-NEVER-JUDGE carries findings verbatim). */
const LENS_FINDING_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["id", "severity", "text"],
  properties: {
    id: { type: "string" },
    severity: { type: "string", enum: ["info", "concern", "safety"] },
    text: { type: "string" },
  },
};

function reviewTool(council: CouncilRegistry | undefined): DispatchToolDefinition {
  return {
    name: "review",
    description:
      "Decide a council trigger and/or record a council run through the review kernel. " +
      "trigger: {designatedClass:boolean, onDemandRequested:boolean}. " +
      "run: {caseId:string, artifactRevision:string, trigger:designated/on-demand/routine, " +
      "packet:{caseId:string, artifactRevision:string, frozen:true, hasRawTranscript:false, truncated:boolean, " +
      "claimFindings:{findings:[{claim:string, position:number, classification:link/file:line/user/none, disclosure?:string}], detectorVersion:string}} (REQUIRED — the detector's pass on the artifact, present even when empty; absence refuses), " +
      "returns:[{lens:risk/quality/structure, vote:pass/block/insufficient-evidence, " +
      "dissent?:string, findings:[{id:string, severity:info/concern/safety, text:string}]}], " +
      "verdict:{verdict:pass/block/no-verdict, reason:string, dissent?:string, findings:[...]}, " +
      "evidenceEnumeration:{executedChecks:[{kind:machine/model/user, ref:string}], inspectedEvidence:[...]} (REQUIRED — empty arrays allowed, absence refuses; the verdict binds only the reviewed revision + these checks + this evidence), " +
      "substituteOf?:{caseId:string, revision:string} (a substitute pass is labelled as substitute ONLY — it never proves the original), " +
      "waiver?:{id:string, scope:self-authorization|forged-approval|validation-bypass|text-granted-authority|configurable-change, " +
      "changeFlow?:{provenance,change,scope,duration}} (fixed-authority scopes refuse; configurable-change needs the flow)} " +
      "(recordedBy is forced to dispatcher; omit it). Empty calls refuse COUNCIL-BAD-REQUEST.",
    input: {
      type: "object",
      properties: {
        trigger: {
          type: "object",
          required: ["designatedClass", "onDemandRequested"],
          properties: {
            designatedClass: { type: "boolean" },
            onDemandRequested: { type: "boolean" },
          },
        },
        run: {
          type: "object",
          required: [
            "caseId",
            "artifactRevision",
            "trigger",
            "packet",
            "returns",
            "verdict",
            "evidenceEnumeration",
          ],
          properties: {
            caseId: { type: "string" },
            artifactRevision: { type: "string" },
            trigger: { type: "string", enum: ["designated", "on-demand", "routine"] },
            packet: {
              type: "object",
              required: [
                "caseId",
                "artifactRevision",
                "frozen",
                "hasRawTranscript",
                "truncated",
                "claimFindings",
              ],
              properties: {
                caseId: { type: "string" },
                artifactRevision: { type: "string" },
                frozen: { type: "boolean", enum: [true] },
                hasRawTranscript: { type: "boolean", enum: [false] },
                truncated: { type: "boolean" },
                claimFindings: {
                  type: "object",
                  required: ["findings", "detectorVersion"],
                  properties: {
                    findings: {
                      type: "array",
                      items: {
                        type: "object",
                        required: ["claim", "position", "classification", "categories"],
                        properties: {
                          claim: { type: "string" },
                          position: { type: "number" },
                          classification: {
                            type: "string",
                            enum: ["source-link", "file:line", "user-instruction", "none"],
                          },
                          categories: {
                            type: "array",
                            items: {
                              type: "string",
                              enum: [
                                "versions",
                                "prices",
                                "apis",
                                "library-behavior",
                                "standards",
                                "release-dates",
                              ],
                            },
                          },
                          disclosure: { type: "string" },
                        },
                      },
                    },
                    detectorVersion: { type: "string" },
                  },
                },
              },
            },
            returns: {
              type: "array",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "object",
                required: ["lens", "vote", "findings"],
                properties: {
                  lens: { type: "string", enum: ["risk", "quality", "structure"] },
                  vote: { type: "string", enum: ["pass", "block", "insufficient-evidence"] },
                  dissent: { type: "string" },
                  findings: { type: "array", items: LENS_FINDING_SCHEMA },
                },
              },
            },
            verdict: {
              type: "object",
              required: ["verdict", "reason"],
              properties: {
                verdict: { type: "string", enum: ["pass", "block", "no-verdict"] },
                reason: { type: "string" },
                dissent: { type: "string" },
                findings: { type: "array", items: LENS_FINDING_SCHEMA },
              },
            },
            evidenceEnumeration: {
              type: "object",
              required: ["executedChecks", "inspectedEvidence"],
              properties: {
                executedChecks: { type: "array", items: EVIDENCE_REF_SCHEMA },
                inspectedEvidence: { type: "array", items: EVIDENCE_REF_SCHEMA },
              },
            },
            substituteOf: {
              type: "object",
              required: ["caseId", "revision"],
              properties: {
                caseId: { type: "string" },
                revision: { type: "string" },
              },
            },
            waiver: {
              type: "object",
              required: ["scope"],
              properties: {
                id: { type: "string" },
                scope: {
                  type: "string",
                  enum: [
                    "self-authorization",
                    "forged-approval",
                    "validation-bypass",
                    "text-granted-authority",
                    "configurable-change",
                  ],
                },
                changeFlow: { type: "object" },
              },
            },
          },
        },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const trigger = input["trigger"] as
        | { designatedClass?: unknown; onDemandRequested?: unknown }
        | undefined;
      const run = input["run"];
      if (trigger === undefined && run === undefined) {
        return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
      }
      const payload: Record<string, unknown> = {};
      if (trigger !== undefined) {
        if (typeof trigger.designatedClass !== "boolean" || typeof trigger.onDemandRequested !== "boolean") {
          return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
        }
        payload["trigger"] = decideTrigger({
          designatedClass: trigger.designatedClass,
          onDemandRequested: trigger.onDemandRequested,
        });
      }
      if (run !== undefined) {
        if (!isCouncilRunRecord(run)) {
          return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
        }
        if (council === undefined) {
          payload["recorded"] = { recorded: false, reason: "COUNCIL-UNBOUND" };
        } else {
          // Identity is forced: the caller is the dispatcher (checked
          // above), so the run is recorded as dispatcher whatever the
          // input claims.
          payload["recorded"] = council.recordRun({ ...run, recordedBy: "dispatcher" });
        }
      }
      return result(payload);
    },
  };
}


/** Stage B operations on the SDD evidence registry. Caller rules bind
 * identity from the tool context's agent — the same trust as the
 * existing dispatcher-only checks — and the registry records the
 * VERIFIED caller plus who/when/why provenance, never a free-text
 * label (G2). Per-operation rules: record-deviation, park, clear-park,
 * mark-park-escalated, record-impact-check, record-compact,
 * promote-compact, record-authorization, complete-authorization are
 * dispatcher-only; contest is any seat; adjudicate is expert-only;
 * arbitrate is dispatcher-only and carries the user's direct
 * instruction verbatim plus its kind (F2-Q6). */
export const SDD_TOOL_OPERATIONS = [
  "record-deviation",
  "contest",
  "adjudicate",
  "arbitrate",
  "park",
  "clear-park",
  "clear-park-user",
  "mark-park-escalated",
  "record-impact-check",
  "record-compact",
  "promote-compact",
  "record-authorization",
  "complete-authorization",
] as const;

export type SddToolOperation = (typeof SDD_TOOL_OPERATIONS)[number];

function sddDenied(agent: string): DispatchToolResult {
  return result({
    ok: false,
    refused: true,
    reason: "DISPATCH-CALLER-DENIED",
    agent,
  });
}

/** Per-operation caller rule from the VERIFIED context agent. Unknown
 * agents are refused everywhere — contest is any SEAT, not any string. */
function sddCallerRefused(op: string, agent: string): DispatchToolResult | undefined {
  if (op === "contest") {
    if (isSeatId(agent)) return undefined;
    return sddDenied(agent);
  }
  if (op === "adjudicate") {
    if (agent === "expert") return undefined;
    return sddDenied(agent);
  }
  if (agent === "dispatcher") return undefined;
  return sddDenied(agent);
}

function booleanField(input: Record<string, unknown>, key: string): boolean | undefined {
  const value = input[key];
  return typeof value === "boolean" ? value : undefined;
}

function recordField(input: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = input[key];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

function dimensionField(value: unknown): DimensionState | undefined {
  if (value === "changed" || value === "unchanged" || value === "uncertain") return value;
  return undefined;
}

function materialityFromInput(input: Record<string, unknown>): MaterialityInput | undefined {
  const outcome = dimensionField(input["outcome"]);
  const scope = dimensionField(input["scope"]);
  const acceptance = dimensionField(input["acceptance"]);
  const consequences = dimensionField(input["consequences"]);
  if (
    outcome === undefined ||
    scope === undefined ||
    acceptance === undefined ||
    consequences === undefined
  ) {
    return undefined;
  }
  return { outcome, scope, acceptance, consequences };
}

function justificationFromInput(
  input: Record<string, unknown>,
): FourDimensionJustification | undefined {
  const outcome = input["outcome"];
  const scope = input["scope"];
  const acceptance = input["acceptance"];
  const consequences = input["consequences"];
  if (
    typeof outcome !== "string" ||
    typeof scope !== "string" ||
    typeof acceptance !== "string" ||
    typeof consequences !== "string" ||
    outcome.length === 0 ||
    scope.length === 0 ||
    acceptance.length === 0 ||
    consequences.length === 0
  ) {
    return undefined;
  }
  return { outcome, scope, acceptance, consequences };
}

function tinyEligibilityFromInput(
  input: Record<string, unknown>,
): TinyEligibilityInput | undefined {
  const boundedTouchSet = booleanField(input, "boundedTouchSet");
  const explicitTransformation = booleanField(input, "explicitTransformation");
  const reversibility = booleanField(input, "reversibility");
  const deterministicVerification = booleanField(input, "deterministicVerification");
  if (
    boundedTouchSet === undefined ||
    explicitTransformation === undefined ||
    reversibility === undefined ||
    deterministicVerification === undefined
  ) {
    return undefined;
  }
  return { boundedTouchSet, explicitTransformation, reversibility, deterministicVerification };
}

function sddBadRequest(): DispatchToolResult {
  return result({ ok: false, reason: "SDD-BAD-REQUEST" });
}

const SDD_INPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["operation"],
  properties: {
    operation: { type: "string", enum: [...SDD_TOOL_OPERATIONS] },
  },
};

function sddTool(sdd: SddRegistry | undefined): DispatchToolDefinition {
  return {
    name: "sdd",
    description:
      "Record or route SDD/drift evidence through the SddRegistry. operation is one of: " +
      "record-deviation (dispatcher-only; deviation fields + seat + classifierOutcome + materiality{outcome,scope,acceptance,consequences} + park{parkPoint,whatStaysFree,class,perCaseMaterialityJustification} when material/uncertain — the branch derives from seat/taskId; timestamps: recordedAt), " +
      "contest (any seat; recordId, reason — caller is the verified context agent; at stamped ISO 8601 by the tool), " +
      "adjudicate (expert-only; recordId, verdict material/nonmaterial — at stamped by the tool), " +
      "arbitrate (dispatcher-only; recordId, verdict, provenanceKind user-direct/explicit-instruction, userInstruction verbatim — at stamped by the tool), " +
      "park (dispatcher-only; full park fields), clear-park (dispatcher-only; recordId, clearEvidence, clearedBy? — clearedAt stamped by the tool), " +
      "clear-park-user (dispatcher-only; recordId, userInstruction verbatim, provenanceKind, clearedBy? — the user release path for user-needed parks; clearedAt stamped by the tool), " +
      "mark-park-escalated (dispatcher-only; recordId — at stamped by the tool), " +
      "record-impact-check (dispatcher-only; full impact-check fields — recordedAt is caller evidence but must be ISO 8601 UTC; garbage refuses at the kernel with SDD-IMPACT-BAD-TIME), " +
      "record-compact (dispatcher-only; full compact fields), " +
      "promote-compact (dispatcher-only; recordId, materiality, fullerRequirement — promotedAt stamped by the tool), " +
      "record-authorization (dispatcher-only; id, requestedChange, provenanceKind, instruction?, recordedAt), " +
      "complete-authorization (dispatcher-only; recordId, reviewRef — completedAt stamped by the tool). " +
      "Returns the record or the refusal tag.",
    input: SDD_INPUT_SCHEMA,
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const op = stringField(input, "operation");
      if (!(SDD_TOOL_OPERATIONS as readonly string[]).includes(op)) {
        return sddBadRequest();
      }
      const agent = context.agent;
      const denied = sddCallerRefused(op, agent);
      if (denied !== undefined) return denied;
      if (sdd === undefined) {
        return result({ ok: false, reason: "SDD-UNBOUND" });
      }
      switch (op as SddToolOperation) {
        case "record-deviation": {
          const status = input["status"];
          const classifierOutcome = input["classifierOutcome"];
          if (
            (status !== "nonmaterial" && status !== "material-or-uncertain") ||
            (classifierOutcome !== "material" &&
              classifierOutcome !== "uncertain" &&
              classifierOutcome !== "nonmaterial")
          ) {
            return sddBadRequest();
          }
          const justification = justificationFromInput(recordField(input, "justification") ?? {});
          const materiality = materialityFromInput(recordField(input, "materiality") ?? {});
          if (justification === undefined || materiality === undefined) return sddBadRequest();
          const id = stringField(input, "id");
          const delegationId = stringField(input, "delegationId");
          const taskId = stringField(input, "taskId");
          // M8: the reporting seat — the auto-park branch derives from it.
          if (!isSeatId(input["seat"])) return sddBadRequest();
          const seat = input["seat"] as SeatId;
          const whatDeviated = stringField(input, "whatDeviated");
          const beadsLink = stringField(input, "beadsLink");
          const dispatcherSignature = stringField(input, "dispatcherSignature");
          const recordedAt = stringField(input, "recordedAt");
          if (
            id.length === 0 ||
            delegationId.length === 0 ||
            taskId.length === 0 ||
            whatDeviated.length === 0 ||
            beadsLink.length === 0 ||
            dispatcherSignature.length === 0 ||
            recordedAt.length === 0
          ) {
            return sddBadRequest();
          }
          const record: DeviationRecord = {
            id,
            delegationId,
            taskId,
            seat,
            whatDeviated,
            justification,
            beadsLink,
            dispatcherSignature,
            recordedAt,
            status,
            classifierOutcome,
          };
          let autoPark: AutoParkInput | undefined;
          const parkInput = recordField(input, "park");
          if (parkInput !== undefined) {
            const parkClass: ParkClass | undefined =
              parkInput["class"] === "mechanical" || parkInput["class"] === "user-needed"
                ? parkInput["class"]
                : undefined;
            // M8: the branch derives single-sourced from seat/taskId — a
            // supplied branch that does not match is refused.
            const affectedBranch = stringField(parkInput, "affectedBranch");
            const parkPoint = stringField(parkInput, "parkPoint");
            const whatStaysFree = stringField(parkInput, "whatStaysFree");
            const perCaseMaterialityJustification = stringField(
              parkInput,
              "perCaseMaterialityJustification",
            );
            if (
              parkClass === undefined ||
              affectedBranch !== `${seat}/${taskId}` ||
              parkPoint.length === 0 ||
              whatStaysFree.length === 0 ||
              perCaseMaterialityJustification.length === 0
            ) {
              return sddBadRequest();
            }
            autoPark = {
              affectedBranch,
              parkPoint,
              whatStaysFree,
              perCaseMaterialityJustification,
              class: parkClass,
            };
          }
          const out = sdd.recordDeviation(record, materiality, autoPark);
          if (!out.recorded) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getDeviation(id) });
        }
        case "contest": {
          const recordId = stringField(input, "recordId");
          const reason = stringField(input, "reason");
          if (recordId.length === 0 || reason.length === 0) {
            return sddBadRequest();
          }
          // G2: the caller is the VERIFIED context agent — no input
          // flagger label exists to forge. M7: the tool stamps `at`
          // (ISO 8601); the kernel validates the format.
          const out = sdd.contestDeviation(
            recordId,
            agent as SddToolCallerSeat,
            reason,
            new Date().toISOString(),
          );
          if (!out.contested) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getDeviation(recordId) });
        }
        case "adjudicate": {
          const recordId = stringField(input, "recordId");
          const verdict: ClassVerdict | undefined =
            input["verdict"] === "material" || input["verdict"] === "nonmaterial"
              ? input["verdict"]
              : undefined;
          if (recordId.length === 0 || verdict === undefined) {
            return sddBadRequest();
          }
          // M7: stamped, never caller free-text.
          const out = sdd.adjudicateDeviation(
            recordId,
            "expert",
            verdict,
            new Date().toISOString(),
          );
          if (!out.adjudicated) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getDeviation(recordId) });
        }
        case "arbitrate": {
          const recordId = stringField(input, "recordId");
          const verdict: ClassVerdict | undefined =
            input["verdict"] === "material" || input["verdict"] === "nonmaterial"
              ? input["verdict"]
              : undefined;
          const provenanceKind = stringField(input, "provenanceKind");
          const userInstruction = stringField(input, "userInstruction");
          if (
            recordId.length === 0 ||
            verdict === undefined ||
            (provenanceKind !== "user-direct" && provenanceKind !== "explicit-instruction") ||
            userInstruction.length === 0
          ) {
            return sddBadRequest();
          }
          const provenance: AuthorizationProvenance =
            provenanceKind === "explicit-instruction"
              ? { kind: provenanceKind, instruction: userInstruction }
              : { kind: "user-direct" };
          // M7: stamped, never caller free-text.
          const out = sdd.userArbitrate(recordId, verdict, provenance, new Date().toISOString());
          if (!out.arbitrated) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getDeviation(recordId) });
        }
        case "park": {
          const parkClass: ParkClass | undefined =
            input["class"] === "mechanical" || input["class"] === "user-needed"
              ? input["class"]
              : undefined;
          const record: ParkRecord | undefined =
            parkClass === undefined
              ? undefined
              : {
                  id: stringField(input, "id"),
                  affectedBranch: stringField(input, "affectedBranch"),
                  parkPoint: stringField(input, "parkPoint"),
                  whatStaysFree: stringField(input, "whatStaysFree"),
                  perCaseMaterialityJustification: stringField(
                    input,
                    "perCaseMaterialityJustification",
                  ),
                  class: parkClass,
                  parkedAt: stringField(input, "parkedAt"),
                };
          if (
            record === undefined ||
            record.id.length === 0 ||
            record.affectedBranch.length === 0 ||
            record.parkPoint.length === 0 ||
            record.whatStaysFree.length === 0 ||
            record.perCaseMaterialityJustification.length === 0 ||
            record.parkedAt.length === 0
          ) {
            return sddBadRequest();
          }
          const out = sdd.parkBranch(record);
          if (!out.parked) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getPark(record.id) });
        }
        case "clear-park": {
          const recordId = stringField(input, "recordId");
          const clearEvidence = stringField(input, "clearEvidence");
          const clearedBy = stringField(input, "clearedBy");
          if (recordId.length === 0 || clearEvidence.length === 0) {
            return sddBadRequest();
          }
          // Round 2 residue: clearedAt is stamped (ISO 8601), never caller text.
          const out = sdd.clearPark(recordId, {
            clearEvidence,
            clearedAt: new Date().toISOString(),
            ...(clearedBy === "" ? {} : { clearedBy }),
          });
          if (!out.cleared) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getPark(recordId) });
        }
        case "clear-park-user": {
          // M2: the user release path for user-needed parks — the
          // authority is the user's direct instruction, carried verbatim
          // plus its kind. clearedAt is stamped (M7), never caller text.
          const recordId = stringField(input, "recordId");
          const userInstruction = stringField(input, "userInstruction");
          const provenanceKind = stringField(input, "provenanceKind");
          const clearedBy = stringField(input, "clearedBy");
          if (
            recordId.length === 0 ||
            userInstruction.length === 0 ||
            (provenanceKind !== "user-direct" && provenanceKind !== "explicit-instruction")
          ) {
            return sddBadRequest();
          }
          const out = sdd.clearParkUser(recordId, {
            userInstruction,
            provenanceKind,
            clearedAt: new Date().toISOString(),
            ...(clearedBy === "" ? {} : { clearedBy }),
          });
          if (!out.cleared) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getPark(recordId) });
        }
        case "mark-park-escalated": {
          const recordId = stringField(input, "recordId");
          if (recordId.length === 0) return sddBadRequest();
          // M7: stamped, never caller free-text.
          const out = sdd.markParkEscalated(recordId, new Date().toISOString());
          if (!out.escalated) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getPark(recordId) });
        }
        case "record-impact-check": {
          const id = stringField(input, "id");
          const changedRevision = stringField(input, "changedRevision");
          const outcome = stringField(input, "outcome");
          const recordedAt = stringField(input, "recordedAt");
          const affectedBranches = stringArrayField(input, "affectedBranches");
          const rawItems = input["perItemNeed"];
          if (
            id.length === 0 ||
            changedRevision.length === 0 ||
            outcome.length === 0 ||
            recordedAt.length === 0 ||
            affectedBranches.length === 0 ||
            affectedBranches.some((b) => b.length === 0) ||
            !Array.isArray(rawItems) ||
            rawItems.length === 0
          ) {
            return sddBadRequest();
          }
          const perItemNeed: ImpactItemNeed[] = [];
          for (const raw of rawItems) {
            if (typeof raw !== "object" || raw === null) return sddBadRequest();
            const item = raw as Record<string, unknown>;
            const branch = typeof item["branch"] === "string" ? item["branch"] : "";
            const need: RenewalNeed | undefined =
              item["need"] === "material" || item["need"] === "proceed-editorial"
                ? item["need"]
                : undefined;
            const applicabilityAssessment =
              typeof item["applicabilityAssessment"] === "string"
                ? item["applicabilityAssessment"]
                : "";
            if (branch.length === 0 || need === undefined) return sddBadRequest();
            perItemNeed.push({
              branch,
              need,
              ...(applicabilityAssessment === "" ? {} : { applicabilityAssessment }),
            });
          }
          const record: ImpactCheckRecord = {
            id,
            changedRevision,
            affectedBranches,
            perItemNeed,
            outcome,
            recordedAt,
          };
          const out = sdd.recordImpactCheck(record);
          if (!out.recorded) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getImpactCheck(id) });
        }
        case "record-compact": {
          const tinyEligibility = tinyEligibilityFromInput(recordField(input, "tinyEligibility") ?? {});
          const id = stringField(input, "id");
          const intent = stringField(input, "intent");
          const boundaries = stringField(input, "boundaries");
          const acceptance = stringField(input, "acceptance");
          const specRevision = stringField(input, "specRevision");
          const recordedAt = stringField(input, "recordedAt");
          if (
            tinyEligibility === undefined ||
            id.length === 0 ||
            intent.length === 0 ||
            boundaries.length === 0 ||
            acceptance.length === 0 ||
            specRevision.length === 0 ||
            recordedAt.length === 0
          ) {
            return sddBadRequest();
          }
          const record: CompactSpecRecord = {
            id,
            intent,
            boundaries,
            acceptance,
            tinyEligibility,
            specRevision,
            recordedAt,
          };
          const out = sdd.recordCompact(record);
          if (!out.recorded) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getCompact(id) });
        }
        case "promote-compact": {
          const recordId = stringField(input, "recordId");
          const materiality = materialityFromInput(recordField(input, "materiality") ?? {});
          const fullerRequirement = stringField(input, "fullerRequirement");
          if (
            recordId.length === 0 ||
            materiality === undefined ||
            fullerRequirement.length === 0
          ) {
            return sddBadRequest();
          }
          // Round 2 residue: promotedAt is stamped (ISO 8601), never caller text.
          const out = sdd.promoteCompact(
            recordId,
            materiality,
            fullerRequirement,
            new Date().toISOString(),
          );
          if (!out.promoted) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getCompact(recordId) });
        }
        case "record-authorization": {
          const id = stringField(input, "id");
          const requestedChange = stringField(input, "requestedChange");
          const provenanceKind = stringField(input, "provenanceKind");
          const instruction = stringField(input, "instruction");
          const recordedAt = stringField(input, "recordedAt");
          if (
            id.length === 0 ||
            requestedChange.length === 0 ||
            (provenanceKind !== "user-direct" && provenanceKind !== "explicit-instruction") ||
            recordedAt.length === 0
          ) {
            return sddBadRequest();
          }
          const out = sdd.recordAuthorization({
            id,
            requestedChange,
            provenance: {
              kind: provenanceKind,
              ...(instruction === "" ? {} : { instruction }),
            },
            recordedAt,
          });
          if (!out.recorded) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getAuthorization(id) });
        }
        case "complete-authorization": {
          const recordId = stringField(input, "recordId");
          const reviewRef = stringField(input, "reviewRef");
          if (recordId.length === 0 || reviewRef.length === 0) {
            return sddBadRequest();
          }
          // Round 2 residue: completedAt is stamped (ISO 8601), never caller text.
          const out = sdd.completeAuthorization(recordId, reviewRef, new Date().toISOString());
          if (!out.completed) return result({ ok: false, reason: out.reason });
          return result({ ok: true, reason: out.reason, record: sdd.getAuthorization(recordId) });
        }
      }
    },
  };
}

/** Trigger-time wiki compile (Stage C): drain the queue, compile the
 * mutated kinds, re-queue whatever was not consumed (and everything, when the
 * compile throws — the queue entry stays for retry on the next trigger).
 * A compile failure never fails the mutation op; it rides the result. */
function triggerTimeCompile(
  memory: MemoryAdmissionRegistry,
  paths: VaultPaths,
  kinds: readonly VaultKind[],
  at: string,
  disclose: ((line: string) => void) | undefined,
): {
  compiled: boolean;
  triggers?: CompileTrigger[];
  pages?: string[];
  entries?: number;
  excluded?: number;
  parked?: number;
  detail?: string;
} {
  const queued = memory.drainCompileQueue();
  try {
    const { result, unconsumed } = runWikiCompile({ paths, kinds, disclose, at, queued });
    for (const q of unconsumed) memory.queueCompile(q);
    if (!result.compiled) return { compiled: false, detail: "nothing to compile" };
    return {
      compiled: true,
      triggers: [...result.triggers],
      pages: [...result.pages],
      entries: result.entries,
      excluded: result.excluded.length,
      parked: result.parked.length,
    };
  } catch (err) {
    for (const q of queued) memory.queueCompile(q);
    const detail = err instanceof Error ? err.message : String(err);
    disclose?.(`memory.compile.failed :: ${detail}`);
    return { compiled: false, detail };
  }
}

/** Vault field: `project` (default) or `machine`. An explicit other value
 * refuses (MEMORY-BAD-REQUEST) — never a silent default. */
function memoryVaultField(input: Record<string, unknown>, key = "vault"): VaultKind | { bad: true } {
  const value = input[key];
  if (value === undefined) return "project";
  if (value === "project" || value === "machine") return value;
  return { bad: true };
}

const MEMORY_INPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["operation"],
  properties: {
    operation: { type: "string", enum: [...MEMORY_TOOL_OPERATIONS] },
  },
};

function memoryBadRequest(detail: string): DispatchToolResult {
  return result({ ok: false, reason: "MEMORY-BAD-REQUEST", detail });
}

export interface MemoryToolDeps {
  readonly memory?: MemoryAdmissionRegistry | undefined;
  readonly vaultPaths?: VaultPaths | undefined;
  readonly verifier?: MemoryVerifierBinding | undefined;
  readonly preset?: ModelPresetId | undefined;
  readonly disclose?: ((line: string) => void) | undefined;
}

function memoryTool(deps: MemoryToolDeps): DispatchToolDefinition {
  const preset = resolveModelPreset(deps.preset);
  return {
    name: "memory",
    description:
      "Durable-memory admission (F11): stage (any seat; auto-stamped from the caller context, contract-gated, auto verifier pass), " +
      "verify (dispatcher-only; manual re-run of the ephemeral verifier pass over staged entries), " +
      "promote (dispatcher-only; gated on the recorded verifier-pass outcome or user-direct evidence), " +
      "delete (dispatcher-only; the hardDelete authority matrix with operation evidence), " +
      "recall (any seat; file-index floor with citations, optional mirror fast path), " +
      "supersede (any seat; auto-stamped correction chain, one-home rule), " +
      "user-write (dispatcher-only; verbatim instruction plus user-direct|explicit-instruction kind, direct promote), " +
      "compile (dispatcher-only; runs the wiki compile at fire time). export (dispatcher-only; user-directed vault export to an absolute target). Returns the record or the refusal tag.",
    input: MEMORY_INPUT_SCHEMA,
    options: { namespace: "dispatch", codemode: false },
    execute: async (input, context) => {
      const op = stringField(input, "operation");
      if (!(MEMORY_TOOL_OPERATIONS as readonly string[]).includes(op)) {
        return memoryBadRequest(`unknown memory operation: ${op}`);
      }
      const agent = context.agent;
      if (memoryCallerRefused(op, agent) !== undefined) {
        return result({ ok: false, refused: true, reason: "MEMORY-CALLER-DENIED", op, agent });
      }
      const memory = deps.memory;
      if (memory === undefined) return result({ ok: false, reason: "MEMORY-UNBOUND", op });
      const paths = deps.vaultPaths;
      if (paths === undefined) {
        return result({ ok: false, reason: "MEMORY-UNBOUND", op, detail: "no vault paths bound" });
      }
      const vaultDeps: VaultDeps = deps.disclose === undefined ? {} : { disclose: deps.disclose };
      const at = new Date().toISOString();
      const batchInput = input["batchId"];
      const batchId =
        typeof batchInput === "string" && batchInput.length > 0 ? batchInput : `vpass-${Date.now()}`;
      const pass = (
        entries: ReadonlyArray<{ vault: VaultKind; id: string }>,
      ): Promise<import("./memory-admission.js").AdmissionPassResult> =>
        runAdmissionPass({
          registry: memory,
          paths,
          entries,
          verifier: deps.verifier,
          preset,
          disclose: deps.disclose,
          batchId,
          at,
        });
      switch (op as MemoryToolOperation) {
        case "stage": {
          const id = stringField(input, "id");
          const content = stringField(input, "content");
          const vaultField = memoryVaultField(input);
          if (id.length === 0 || content.length === 0 || typeof vaultField !== "string") {
            return memoryBadRequest("stage needs id, content, and vault project|machine");
          }
          const vault = vaultField;
          const sourceLink = typeof input["sourceLink"] === "string" ? input["sourceLink"] : null;
          const task = typeof input["task"] === "string" && input["task"].length > 0 ? input["task"] : undefined;
          let stamp: string;
          try {
            stamp = autoStamp({ agent, projectDir: paths.projectDir, preset, task, status: "staged" });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
          const overrodeStamp = stampOverridePresent(input);
          try {
            const staged = stageEntry(paths, vault, { id, content, sourceLink, scopeStamp: stamp }, vaultDeps);
            // FIX 1 (review round 1): a re-staged id must never inherit the
            // deleted entry's pass outcome — clear before the auto-pass so
            // only a fresh verdict gates promotion.
            memory.consumeOutcome(vault, id);
            memory.mirrorSyncFromFiles(paths, vault, id);
            const verifier = await pass([{ vault, id }]);
            if (deps.disclose !== undefined && !verifier.ran) {
              deps.disclose(`memory.stage.unverified ${vault}:${id} :: ${verifier.reason ?? "unknown"}`);
            }
            return result({
              ok: true,
              reason: "MEMORY-STAGED",
              id: staged.id,
              vault,
              status: staged.status,
              overrodeStamp,
              verifier,
            });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
        }
        case "verify": {
          const vaultField = input["vault"] === undefined ? undefined : memoryVaultField(input);
          if (vaultField !== undefined && typeof vaultField !== "string") {
            return memoryBadRequest("verify vault must be project|machine");
          }
          const kinds: readonly VaultKind[] =
            vaultField === undefined || typeof vaultField !== "string" ? (["project", "machine"] as const) : [vaultField];
          const idsRaw = input["ids"];
          const ids =
            Array.isArray(idsRaw) && idsRaw.every((v): v is string => typeof v === "string") ? idsRaw : undefined;
          const staged: Array<{ vault: VaultKind; id: string }> = [];
          for (const kind of kinds) {
            for (const entry of listEntries(paths, kind, { status: "staged" })) {
              if (ids !== undefined && !ids.includes(entry.id)) continue;
              staged.push({ vault: kind, id: entry.id });
            }
          }
          const verifier = await pass(staged);
          return result({ ok: true, reason: "MEMORY-VERIFIED", verifier });
        }
        case "promote": {
          const id = stringField(input, "id");
          const vaultField = memoryVaultField(input);
          if (id.length === 0 || typeof vaultField !== "string") {
            return memoryBadRequest("promote needs id and vault project|machine");
          }
          const vault = vaultField;
          const by = input["by"];
          if (by === "verifier-pass") {
            const outcome = memory.getOutcome(vault, id);
            if (outcome?.verdict !== "promoted") {
              return result({
                ok: false,
                reason: "MEMORY-PROMOTE-UNVERIFIED",
                id,
                vault,
                detail: "promotion needs the recorded verifier-pass outcome (promoted) or user-direct evidence",
              });
            }
            try {
              const promoted = promoteEntry(paths, vault, id, "verifier", vaultDeps);
              memory.mirrorSyncFromFiles(paths, vault, id);
              memory.consumeOutcome(vault, id);
              memory.queueCompile({ trigger: "promotion", vault, entryId: id, at, by: agent });
              const compile = triggerTimeCompile(memory, paths, [vault], at, deps.disclose);
              return result({ ok: true, reason: "MEMORY-PROMOTED", ...promoted, compile });
            } catch (err) {
              const refused = vaultRefusalFromError(err);
              return result({ ok: false, ...refused });
            }
          }
          if (by === "user-direct") {
            const provenance = checkUserProvenance({
              provenanceKind: input["provenanceKind"],
              instruction: input["instruction"],
            });
            if (!provenance.ok) {
              return result({ ok: false, reason: "MEMORY-BAD-PROVENANCE", detail: provenance.detail });
            }
            try {
              const promoted = promoteEntry(paths, vault, id, "user", vaultDeps);
              memory.mirrorSyncFromFiles(paths, vault, id);
              memory.queueCompile({ trigger: "promotion", vault, entryId: id, at, by: agent });
              const compile = triggerTimeCompile(memory, paths, [vault], at, deps.disclose);
              return result({ ok: true, reason: "MEMORY-PROMOTED", ...promoted, by: "user-direct", compile });
            } catch (err) {
              const refused = vaultRefusalFromError(err);
              return result({ ok: false, ...refused });
            }
          }
          return memoryBadRequest("promote by must be verifier-pass|user-direct");
        }
        case "delete": {
          const id = stringField(input, "id");
          const vaultField = memoryVaultField(input);
          const actor = input["actor"];
          if (id.length === 0 || typeof vaultField !== "string" || (actor !== "user" && actor !== "verifier")) {
            return memoryBadRequest("delete needs id, vault project|machine, and actor user|verifier");
          }
          const vault = vaultField;
          const worthless = input["worthless"] === true;
          const reasonText = typeof input["reason"] === "string" ? input["reason"] : "";
          // FIX 1 companion (review round 1): the outcome dies with the
          // entry, so a re-delete carries no pass evidence — route the
          // tombstone before the evidence gate via the canonical refusal.
          const existing = findIndexEntry(paths, vault, id);
          if (existing?.tombstone !== undefined) {
            return result({
              ok: false,
              reason: "MEMORY-DELETE-REFUSED",
              id,
              vault,
              detail: tombstoneRefusal(id, existing.tombstone.reason),
            });
          }
          if (actor === "user") {
            const provenance = checkUserProvenance({
              provenanceKind: input["provenanceKind"],
              instruction: input["instruction"],
            });
            if (!provenance.ok) {
              return result({ ok: false, reason: "MEMORY-DELETE-UNVERIFIED", id, vault, detail: provenance.detail });
            }
          } else {
            const outcome = memory.getOutcome(vault, id);
            const needed = worthless ? ["flagged", "contract-fail"] : ["contract-fail"];
            if (outcome === undefined || !needed.includes(outcome.verdict)) {
              return result({
                ok: false,
                reason: "MEMORY-DELETE-UNVERIFIED",
                id,
                vault,
                detail: `verifier delete needs the recorded pass evidence (${needed.join("|")}); got ${outcome?.verdict ?? "none"}`,
              });
            }
          }
          try {
            const deleted = deleteEntry(
              paths,
              vault,
              id,
              actor,
              worthless ? { worthless: true, reason: reasonText } : {},
              vaultDeps,
            );
            if (!deleted.deleted) {
              return result({ ok: false, reason: "MEMORY-DELETE-REFUSED", id, vault, detail: deleted.refused });
            }
            // FIX 1 (review round 1): the pass outcome dies with the
            // entry — tombstoned or hard-deleted, no verdict survives to
            // gate a same-id re-stage.
            memory.consumeOutcome(vault, id);
            memory.mirrorSyncFromFiles(paths, vault, id);
            if (deleted.tombstone) {
              return result({ ok: true, reason: "MEMORY-TOMBSTONED", id, vault, tombstoneReason: deleted.reason });
            }
            return result({ ok: true, reason: "MEMORY-DELETED", id, vault });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
        }
        case "recall": {
          const query = stringField(input, "query");
          if (query.length === 0) return memoryBadRequest("recall needs a non-empty query");
          const vaultField = input["vault"] === undefined ? undefined : memoryVaultField(input);
          if (vaultField !== undefined && typeof vaultField !== "string") {
            return memoryBadRequest("recall vault must be project|machine");
          }
          if (input["mirror"] === true) {
            const kinds: VaultKind | undefined =
              vaultField === undefined || typeof vaultField !== "string" ? undefined : vaultField;
            const mirrored = recallFromMirror(paths, memory.mirrorMap(), query, kinds);
            return result({ ok: true, reason: "MEMORY-RECALLED", mirror: true, backend: RECALL_BACKEND_SELECTION, ...mirrored });
          }
          const kinds: readonly VaultKind[] =
            vaultField === undefined || typeof vaultField !== "string" ? (["project", "machine"] as const) : [vaultField];
          const hits = kinds.flatMap((kind) =>
            recallEntries(paths, query, kind).map((hit) => ({ vault: kind, ...hit })),
          );
          return result({ ok: true, reason: "MEMORY-RECALLED", mirror: false, backend: RECALL_BACKEND_SELECTION, hits });
        }
        case "supersede": {
          const oldId = stringField(input, "oldId");
          const newId = stringField(input, "newId");
          const newContent = stringField(input, "newContent");
          const oldVaultField = input["oldVault"] === undefined ? undefined : memoryVaultField(input, "oldVault");
          const newVaultField = memoryVaultField(input);
          if (
            oldId.length === 0 ||
            newId.length === 0 ||
            newContent.length === 0 ||
            (oldVaultField !== undefined && typeof oldVaultField !== "string") ||
            typeof newVaultField !== "string"
          ) {
            return memoryBadRequest("supersede needs oldId, newId, newContent, and vaults project|machine");
          }
          const oldVault: VaultKind =
            oldVaultField === undefined || typeof oldVaultField !== "string" ? newVaultField : oldVaultField;
          const newVault: VaultKind = typeof newVaultField === "string" ? newVaultField : oldVault;
          const newSourceLink = typeof input["newSourceLink"] === "string" ? input["newSourceLink"] : null;
          const task = typeof input["task"] === "string" && input["task"].length > 0 ? input["task"] : undefined;
          let stamp: string;
          try {
            stamp = autoStamp({ agent, projectDir: paths.projectDir, preset, task, status: "staged" });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
          const overrodeStamp = stampOverridePresent(input);
          try {
            const chained = supersedeEntry(
              paths,
              {
                oldKind: oldVault,
                oldId,
                newKind: newVault,
                entry: { id: newId, content: newContent, sourceLink: newSourceLink, scopeStamp: stamp },
              },
              vaultDeps,
            );
            // FIX 1 (review round 1): same staleness class as stage —
            // the new id starts with no inherited outcome.
            memory.consumeOutcome(newVault, newId);
            memory.mirrorSyncFromFiles(paths, newVault, newId);
            memory.mirrorSyncFromFiles(paths, oldVault, oldId);
            const verifier = await pass([{ vault: newVault, id: newId }]);
            memory.queueCompile({ trigger: "supersede", vault: newVault, entryId: newId, at, by: agent });
            const kinds = oldVault === newVault ? [newVault] : [oldVault, newVault];
            const compile = triggerTimeCompile(memory, paths, kinds, at, deps.disclose);
            return result({ ok: true, reason: "MEMORY-SUPERSEDED", ...chained, overrodeStamp, verifier, compile });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
        }
        case "user-write": {
          const id = stringField(input, "id");
          const vaultField = memoryVaultField(input);
          if (id.length === 0 || typeof vaultField !== "string") {
            return memoryBadRequest("user-write needs id and vault project|machine");
          }
          const vault = vaultField;
          const provenance = checkUserProvenance({
            provenanceKind: input["provenanceKind"],
            instruction: input["instruction"],
          });
          if (!provenance.ok) {
            return result({ ok: false, reason: "MEMORY-BAD-PROVENANCE", detail: provenance.detail });
          }
          const task = typeof input["task"] === "string" && input["task"].length > 0 ? input["task"] : undefined;
          const sourceLink = typeof input["sourceLink"] === "string" ? input["sourceLink"] : null;
          let stamp: string;
          try {
            stamp = autoStamp({ agent: "user", projectDir: paths.projectDir, preset, task, status: "promoted" });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
          try {
            const written = userDirectWriteEntry(
              paths,
              vault,
              { id, content: provenance.instruction, sourceLink, scopeStamp: stamp },
              vaultDeps,
            );
            memory.mirrorSyncFromFiles(paths, vault, id);
            memory.queueCompile({ trigger: "user-request", vault, entryId: id, at, by: agent });
            const compile = triggerTimeCompile(memory, paths, [vault], at, deps.disclose);
            return result({ ok: true, reason: "MEMORY-USER-WROTE", instruction: provenance.instruction, ...written, compile });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
        }
        case "compile": {
          const trigger = input["trigger"];
          if (trigger !== "promotion" && trigger !== "supersede" && trigger !== "user-request") {
            return memoryBadRequest("compile trigger must be promotion|supersede|user-request");
          }
          const vaultField = input["vault"] === undefined ? undefined : memoryVaultField(input);
          if (vaultField !== undefined && typeof vaultField !== "string") {
            return memoryBadRequest("compile vault must be project|machine");
          }
          const entryId = typeof input["entryId"] === "string" && input["entryId"].length > 0 ? input["entryId"] : undefined;
          const queueLength = memory.queueCompile({
            trigger,
            ...(vaultField === undefined || typeof vaultField !== "string" ? {} : { vault: vaultField }),
            ...(entryId === undefined ? {} : { entryId }),
            at,
            by: agent,
          });
          const kinds: readonly VaultKind[] =
            vaultField === undefined || typeof vaultField !== "string" ? (["project", "machine"] as const) : [vaultField];
          const queued = memory.drainCompileQueue();
          try {
            const { result: compiled, unconsumed } = runWikiCompile({
              paths,
              kinds,
              disclose: deps.disclose,
              at,
              queued,
            });
            for (const q of unconsumed) memory.queueCompile(q);
            return result({ ok: true, reason: "MEMORY-COMPILE-QUEUED", trigger, queueLength, compile: { ...compiled } });
          } catch (err) {
            for (const q of queued) memory.queueCompile(q);
            const detail = err instanceof Error ? err.message : String(err);
            deps.disclose?.(`memory.compile.failed :: ${detail}`);
            return result({ ok: false, reason: "MEMORY-COMPILE-FAILED", trigger, queueLength, detail });
          }
        }
        case "export": {
          const vaultField = memoryVaultField(input);
          if (typeof vaultField !== "string") {
            return memoryBadRequest("export needs vault project|machine");
          }
          const vault = vaultField;
          const target = stringField(input, "target");
          if (target.length === 0) return memoryBadRequest("export needs an absolute target path");
          const provenance = checkUserProvenance({
            provenanceKind: input["provenanceKind"],
            instruction: input["instruction"],
          });
          if (!provenance.ok) {
            return result({ ok: false, reason: "MEMORY-BAD-PROVENANCE", detail: provenance.detail });
          }
          try {
            const exported = exportVault(paths, vault, target, { at });
            return result({ ok: true, reason: "MEMORY-EXPORTED", instruction: provenance.instruction, ...exported });
          } catch (err) {
            const refused = vaultRefusalFromError(err);
            return result({ ok: false, ...refused });
          }
        }
      }
    },
  };
}

/** Verified contest-caller seats at the tool boundary: the four seats.
 * The user flags through a seat's tool call; the registry accepts the
 * literal "user" only from direct (non-tool) kernel paths. */
type SddToolCallerSeat = "dispatcher" | "writer" | "seeker" | "expert";

/** Register the seven Dispatch tools on a host editor. Returns the effective
 * host ids (`dispatch_<name>`) in registration order. */
// --------------------------------- RETRIEVE TOOL (Stage B FIX 1) --

// The NINTH Dispatch tool: retrieval via the donsetch subprocess adapter
// (F10-WR-02 thin-adapter shape — permission-check -> subprocess invoke ->
// stamp -> fallback route, all inside the plugin's own tool so the plugin
// controls its result). The seeker runs full; the writer runs approved-only
// (envelope approvedLookups OR the standing allowlist); the
// dispatcher/expert run LIST-ONLY ENFORCED (shapeListOnlyResult applied in
// this execute — the G3 fix for this path; the native path cannot be
// mutated by the after-hook, recorded). The writer gate resolves the same
// three sources as the hook (the active envelope → the standing allowlist
// → the static bindings) via the delegation registry the registration
// passes alongside the retrieval bindings. Failures classify verbatim, the
// quota ledger records the attempt, the read-only gate applies. Version
// trust comes from setup (the setup logs the check); execute trusts setup.
const RETRIEVE_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["lane"],
  properties: {
    lane: { type: "string", enum: ["search", "fetch", "crawl"] },
    query: { type: "string" },
    url: { type: "string" },
  },
};

function retrieveTool(
  retrieval: RetrievalRuntimeBindings | undefined,
  delegation: DelegationRegistry | undefined,
): DispatchToolDefinition {
  return {
    name: "retrieve",
    description: "Retrieve from the web via the donsetch subprocess adapter (search a query; fetch or crawl a URL). Seeker full; writer approved-only (the lookup must be named in the delegation envelope or on the standing allowlist); dispatcher/expert list-only (titles + URLs + bounded snippets). Read-only: no posts, no state changes.",
    input: RETRIEVE_SCHEMA,
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const seat = context.agent;
      if (!isSeatId(seat)) {
        return result({ ok: false, reason: "RETRIEVAL-BAD-SEAT", agent: typeof seat });
      }
      const laneRaw = input["lane"];
      const op = retrieveOpForLane(laneRaw);
      if (op === null || (laneRaw !== "search" && laneRaw !== "fetch" && laneRaw !== "crawl")) {
        return result({ ok: false, reason: "RETRIEVAL-BAD-INPUT", detail: "lane must be search|fetch|crawl" });
      }
      const lane = laneRaw as "search" | "fetch" | "crawl";
      const target = lane === "search" ? extractRetrievalTarget({ query: input["query"] }) : extractRetrievalTarget({ url: input["url"] });
      if (target === null) {
        return result({ ok: false, reason: "RETRIEVAL-BAD-INPUT", detail: "search needs query, fetch/crawl need url" });
      }
      if (seat === "writer" && (op === "search" || op === "fetch")) {
        try {
          const envelopeApprovals =
            delegation?.approvedLookupsForSession(context.sessionID, "writer") ?? [];
          assertWriterRetrievalCall("dispatch_retrieve", { lane, ...(lane === "search" ? { query: target } : { url: target }) }, {
            named: [...envelopeApprovals, ...(retrieval?.approvedLookups ?? [])],
            allowlist: retrieval?.standingAllowlist ?? [],
          });
        } catch (err) {
          return result({ ok: false, reason: "RETRIEVAL-NOT-APPROVED", detail: err instanceof Error ? err.message : String(err) });
        }
      }
      try {
        assertRetrievalReadOnly("dispatch_retrieve", input);
      } catch (err) {
        return result({ ok: false, reason: "RETRIEVAL-NOT-READ-ONLY", detail: err instanceof Error ? err.message : String(err) });
      }
      const tier = donsetchTierFor(lane);
      const ledger = retrieval?.ledger ?? createRetrievalLedger();
      const caps = retrieval?.caps ?? {};
      const attempt = recordRetrievalCall(ledger, caps, tier, seat, "operational");
      if (!attempt.recorded) {
        return result({ ok: false, reason: "RETRIEVAL-CAPPED", tier, disclosure: attempt.disclosure });
      }
      const injected = retrieval?.donsetchRun;
      const configuredTimeout = retrieval?.donsetchTimeoutMs;
      const runner: DonsetchSubprocessRunner =
        injected ??
        ((argv: readonly string[]) =>
          runDonsetchSubprocess(argv, configuredTimeout === undefined ? undefined : { timeoutMs: configuredTimeout }));
      const ran = runDonsetchRetrieval(lane, target, runner);
      if (!ran.ok) {
        const failure = classifyRetrievalFailure(tier, ran.status);
        return result({ ok: false, reason: "RETRIEVAL-FAILURE", tier, failure, disclosure: attempt.disclosure });
      }
      // Stamp URL: the call URL for fetch/crawl; for search the first URL
      // in the content (the query is not a source); unresolvable degrades.
      const inputUrl = lane === "search" ? null : target;
      const firstUrl = /https?:\/\/[^\s)]+/.exec(ran.content)?.[0] ?? null;
      const url = inputUrl ?? firstUrl;
      if (url === null) {
        const degraded = { tier, status: `suspected-degraded:unstampable`, action: "back-off-and-fall" } as const;
        return result({ ok: false, reason: "RETRIEVAL-DEGRADED", tier, failure: degraded, disclosure: attempt.disclosure });
      }
      const stamp = stampRetrievalEvidence({ url, retrievedAt: new Date().toISOString(), content: ran.content });
      if (isListOnlySeat(seat)) {
        const listed = shapeListOnlyResult({ url, text: ran.content });
        return result({ ok: true, tier, stamp, result: listed, disclosure: attempt.disclosure });
      }
      return result({ ok: true, tier, stamp, content: ran.content, disclosure: attempt.disclosure });
    },
  };
}

/** Skill-tool runtime options (Stage C, F8-PS-03/05/09). Every field
 * optional: absent reads as the pinned default bound, an attended caller,
 * zero committed exposure, the loader-discovered artifact root, and the
 * table verdicts. No invented defaults beyond the pinned bound. */
export interface SkillToolOptions {
  /** Exposure-bound cap applied at load. Absent the pinned default. */
  readonly exposureBound?: number | undefined;
  /** False when no user is present: a still-over load parks under F3-SD-04a
   * instead of escalating. Absent reads as attended (escalate). */
  readonly attended?: boolean | undefined;
  /** Exposure already committed this turn (other loaded bodies). Absent zero. */
  readonly usedExposureTokens?: number | undefined;
  /** Explicit artifact root for body loads. Absent the loader discovers it. */
  readonly artifactRoot?: string | undefined;
  /** Per-family license-verdict override, checked BEFORE the table. */
  readonly licenseOverrides?: Readonly<Record<string, LicenseVerdict>> | undefined;
}

function skillTool(
  skills: SkillToolOptions | undefined,
  grants: MemoryGrantRegistry | undefined,
): DispatchToolDefinition {
  return {
    name: "skill",
    description:
      "Load a Dispatch skill body for the calling seat (lazy-loading runtime). " +
      "Call this tool when the work matches a skill by prose mention - no slash command needed; " +
      "the input is just { name }, the canonical skill name or its family label (bmad-deep-recon resolves to deep-recon). " +
      "Seat-filtered: a seat loads only its own roster plus the any-seat skill verify-before-claim; " +
      "human-only steps (wizard) never load for a seat and refuse with guidance; anything outside the seat's roster refuses with SKILL-NOT-FOR-SEAT. " +
      "Prose-invocation ambiguity: when several skills match one request, select explicitly or ask the user - never a silent pick. " +
      "Loaded bodies count against the disclosed exposure budget (default 2000 tokens, warnings at 75%); an over-bound load trims-and-discloses " +
      "(non-required bodies first, required exempt) and escalates - or parks the branch when no user is present - never silently. " +
      "Loading changes no permissions.",
    input: {
      type: "object",
      required: ["name"],
      properties: { name: { type: "string" } },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const seat = context.agent;
      if (!isSeatId(seat)) {
        return result({
          loaded: false,
          reason: "SKILL-NOT-FOR-SEAT",
          detail: `caller "${typeof seat === "string" ? seat : typeof seat}" is not a Dispatch seat; skills load for seats only (F8-PS-05)`,
        });
      }
      const raw = input["name"];
      if (typeof raw !== "string" || raw.trim().length === 0) {
        return result({
          loaded: false,
          reason: "SKILL-BAD-REQUEST",
          detail: "input needs { name: string } (F8-PS-06)",
        });
      }
      const canonical = canonicalSkillName(raw);
      if ((HUMAN_ONLY_STEPS as readonly string[]).includes(canonical)) {
        return result({
          loaded: false,
          reason: "SKILL-HUMAN-ONLY",
          name: canonical,
          guidance:
            "wizard runs human-only steps, never a seat: run its steps directly with the user instead of loading it here (F8-PS-01)",
        });
      }
      const allowed = seatSkillMetadata(seat).map((m) => m.name);
      if (!allowed.includes(canonical)) {
        return result({
          loaded: false,
          reason: "SKILL-NOT-FOR-SEAT",
          seat,
          name: canonical,
          allowed,
          detail: `skill "${canonical}" is outside the ${seat} roster; the seat loads only its own skills plus verify-before-claim (F8-PS-01)`,
        });
      }
      const permsBefore = JSON.stringify(grants?.snapshot() ?? { grants: "none" });
      let loadedBody: LoadedSkillBody;
      try {
        loadedBody = loadSkillBody(canonical, {
          ...(skills?.artifactRoot === undefined ? {} : { artifactRoot: skills.artifactRoot }),
          ...(skills?.licenseOverrides === undefined
            ? {}
            : { licenseOverrides: skills.licenseOverrides }),
        });
      } catch (err) {
        return result({
          loaded: false,
          reason: "SKILL-LOAD-REFUSED",
          name: canonical,
          detail: err instanceof Error ? err.message : String(err),
        });
      }
      try {
        assertPermissionsInvariant(permsBefore, JSON.stringify(grants?.snapshot() ?? { grants: "none" }));
      } catch (err) {
        return result({
          loaded: false,
          reason: "SKILL-PERMISSION-REFUSED",
          name: canonical,
          detail: err instanceof Error ? err.message : String(err),
        });
      }
      const bound = skills?.exposureBound ?? DEFAULT_EXPOSURE_BOUND;
      const used = skills?.usedExposureTokens ?? 0;
      const trimmed = trimToCap(
        used,
        [
          {
            id: canonical,
            kind: SKILL_INDEX.find((row) => row.name === canonical)?.required === true
              ? "required-body"
              : "non-required-body",
            tokens: loadedBody.tokens,
          },
        ],
        bound,
      );
      const warnTokens = bound * EXPOSURE_WARN_FRACTION;
      if (trimmed.trimmed.some((item) => item.id === canonical)) {
        const still = resolveStillOver(skills?.attended ?? true);
        return result({
          loaded: false,
          reason: "SKILL-TRIMMED",
          name: canonical,
          disclosure: trimmed.disclosure,
          action: still.action,
          escalation: still.disclosure,
          exposure: { used, tokens: loadedBody.tokens, bound, warnTokens },
        });
      }
      if (used + loadedBody.tokens > bound) {
        const still = resolveStillOver(skills?.attended ?? true);
        return result({
          loaded: false,
          reason: "SKILL-STILL-OVER",
          name: canonical,
          disclosure: `required content holds the load over the exposure bound ${bound}; ${still.disclosure}`,
          action: still.action,
          exposure: { used, tokens: loadedBody.tokens, bound, warnTokens },
        });
      }
      const total = used + loadedBody.tokens;
      return result({
        loaded: true,
        name: loadedBody.name,
        body: loadedBody.body,
        tokens: loadedBody.tokens,
        budget: loadedBody.budget,
        disclosure: loadedBody.disclosure,
        exposure: { used, total, bound, warnTokens, warned: total > warnTokens },
      });
    },
  };
}

/** F17-VL-11 challenge-path tool (dispatch-9hw Stage C): dispute,
 * re-read, or inspect a stamped vision description. One op per call —
 * a present-but-malformed carrier or a multi-op call refuses
 * (VISION-BAD-REQUEST, never a silent pick). Caller rules: dispute and
 * status are any-seat (VL-11: anyone may flag; a non-seat caller is
 * refused); re-read is dispatcher-only (the consult re-issue is the
 * dispatcher's — the same identity as the original consult). Identity
 * is forced from the tool context, never trusted from input. */
function visionTool(vision: VisionRegistry | undefined): DispatchToolDefinition {
  return {
    name: "vision",
    description:
      "Dispute, re-read, or inspect a stamped vision description (F17-VL-11 challenge path). " +
      "One op per call: dispute {recordId, reason} flags the reading DISPUTED (any seat may flag; the original is preserved, never erased); " +
      "reread {recordId, path: fresh-consult|user-eyes, budgetAvailable} authorizes the budgeted re-read (dispatcher-only; budgetAvailable must be true — absent or false refuses per never-silent-accept); " +
      "status {recordId} returns the standing, dispute, and re-read state (any seat). " +
      "Unknown records refuse; multi-op or malformed calls refuse.",
    input: {
      type: "object",
      properties: {
        dispute: {
          type: "object",
          required: ["recordId", "reason"],
          properties: { recordId: { type: "string" }, reason: { type: "string" } },
        },
        reread: {
          type: "object",
          required: ["recordId", "path", "budgetAvailable"],
          properties: {
            recordId: { type: "string" },
            path: { type: "string", enum: ["fresh-consult", "user-eyes"] },
            budgetAvailable: { type: "boolean" },
          },
        },
        status: {
          type: "object",
          required: ["recordId"],
          properties: { recordId: { type: "string" } },
        },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const agent = typeof context.agent === "string" ? context.agent : typeof context.agent;
      const dispute = recordField(input, "dispute");
      const reread = recordField(input, "reread");
      const status = recordField(input, "status");
      // Present-but-malformed carriers refuse (never a silent pick).
      for (const op of ["dispute", "reread", "status"] as const) {
        if (input[op] !== undefined && recordField(input, op) === undefined) {
          return result({ ok: false, reason: "VISION-BAD-REQUEST", op });
        }
      }
      const present = [dispute, reread, status].filter((op) => op !== undefined);
      if (present.length !== 1) {
        return result({ ok: false, reason: "VISION-BAD-REQUEST" });
      }
      if (vision === undefined) {
        return result({ ok: false, reason: "VISION-UNBOUND" });
      }
      if (dispute !== undefined) {
        if (!isSeatId(context.agent)) {
          return result({ disputed: false, reason: "DISPATCH-CALLER-DENIED", agent });
        }
        const recordId = typeof dispute["recordId"] === "string" ? dispute["recordId"] : "";
        const reason = typeof dispute["reason"] === "string" ? dispute["reason"] : "";
        if (recordId.length === 0 || reason.trim().length === 0) {
          return result({ disputed: false, reason: "VISION-BAD-REQUEST", recordId });
        }
        const verdict = vision.disputeRecord(recordId, {
          by: context.agent,
          reason,
          at: new Date().toISOString(),
        });
        return result({ recordId, ...verdict });
      }
      if (reread !== undefined) {
        const denied = callerRefused(context);
        if (denied !== undefined) return denied;
        const recordId = typeof reread["recordId"] === "string" ? reread["recordId"] : "";
        const path = reread["path"];
        const budgetAvailable = reread["budgetAvailable"];
        if (recordId.length === 0 || (path !== "fresh-consult" && path !== "user-eyes")) {
          return result({ authorized: false, reason: "VISION-BAD-REQUEST", recordId });
        }
        // The budget is never defaulted: absent/non-boolean refuses here;
        // false rides the kernel's never-silent-accept refusal below.
        if (typeof budgetAvailable !== "boolean") {
          return result({ authorized: false, reason: "VISION-BAD-REQUEST", recordId });
        }
        const verdict = vision.rereadRecord(recordId, {
          path,
          requestedBy: "dispatcher",
          budgetAvailable,
          at: new Date().toISOString(),
        });
        return result({ recordId, ...verdict });
      }
      const recordId = typeof (status as Record<string, unknown>)["recordId"] === "string"
        ? ((status as Record<string, unknown>)["recordId"] as string)
        : "";
      if (!isSeatId(context.agent)) {
        return result({ found: false, reason: "DISPATCH-CALLER-DENIED", agent });
      }
      if (recordId.length === 0) {
        return result({ found: false, reason: "VISION-BAD-REQUEST" });
      }
      const record = vision.getRecord(recordId);
      if (record === undefined) {
        return result({ found: false, reason: "VISION-NO-RECORD", recordId });
      }
      return result({ found: true, recordId, record });
    },
  };
}

export function registerDispatchTools(
  editor: DispatchToolEditor,
  services?: DispatchToolServices,
): string[] {
  const defs: DispatchToolDefinition[] = [
    delegateTool(
      services?.delegation,
      services?.sdd,
      {
        // Piece-2 review rider b: the adapter-owned preset is validated at
        // the binding — a malformed value reads as the personal default
        // (the setup logs the downgrade warning once).
        preset: resolveModelPreset(services?.modelPreset),
        notices: services?.backupNotices,
      },
      services?.visionConsultGate,
    ),
    statusTool(services?.delegation),
    completeTool(services?.delegation),
    approveTool(services?.grants),
    beadTool(services?.beads, services?.sdd),
    reviewTool(services?.council),
    sddTool(services?.sdd),
    memoryTool({
      memory: services?.memory,
      vaultPaths: services?.vaultPaths,
      verifier: services?.verifier,
      preset: services?.modelPreset,
      disclose: services?.disclose,
    }),
    retrieveTool(services?.retrieval, services?.delegation),
    skillTool(services?.skills, services?.grants),
    visionTool(services?.vision),
  ];
  for (const def of defs) {
    editor.add(def);
  }
  return defs.map((def) => dispatchToolId(def.name));
}
