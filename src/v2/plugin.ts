// Phase-2 scaffold: Dispatch V2 (OpenCode) plugin entry skeleton.
//
// PLAN section 8, Phase 2 (host foundation). Shapes mirror the validated
// Phase-1 probe evidence, not invented API:
// - `Plugin.define({ id, setup(ctx) })` + `ctx.shell.hook("create.before")`
//   per docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A4-G2A-MITIGATE.md
// - `permission.evaluate` deny via `event.effect = "deny"` +
//   `tool.execute.before` scope throw (fail-closed defense-in-depth: an
//   out-of-scope tool input THROWS G3-SCOPE-BLOCK, never merely logs)
//   per .../EARLY-4MW3-RUN6A-G3-AUTHORITY.md
//
// The real `@opencode/plugin` binding happens at build (dependency +
// one-line `Plugin.define` wrapper in this file's place). Until then this
// module is dependency-free and hosts no behavior beyond wiring the
// registries below. Pi-era src/ is untouched; the port is additive.

import path from "node:path";
import {
  evaluateAuthority,
  isOutOfScope,
  type AuthorityDecision,
  type AuthorityQuery,
} from "./authority-gate.js";
import { issueApproval, type ApprovalRecord, type GrantRegistry } from "./task-registry.js";
import {
  validateEnvelope,
  type DelegationEnvelope,
  type DelegationRegistry,
  type HostSessionOutcome,
  type ResumeCheck,
  type ResumeContext,
  type SessionIdentity,
} from "./delegation.js";
import type { SddRegistry } from "./sdd.js";
import {
  authorizeMutation,
  type BeadOperationLedger,
  type MutationRequest,
} from "./beads.js";
import {
  decideTrigger,
  type CouncilRegistry,
  type CouncilRunRecord,
  type TriggerInput,
} from "./review.js";
import {
  DEFAULT_EXPOSURE_BOUND,
  EXPOSURE_WARN_FRACTION,
  SKILL_INDEX,
} from "../prompt.js";
import {
  assertPostureA,
  assembleContextReinjection,
  checkAdmissionContract,
  estimateContextTokens_UNVERIFIED,
  gateArchivePromotion,
  resolvePosture,
  searchRecall,
  assertZeroSidecars,
  verifyMagicAutoCompaction,
  type MemoryEntry,
  type StagedEntry,
} from "./memory-context.js";
import {
  loadMagicUserConfig,
  postureEvidenceFromConfig,
  resolveMagicUserConfigBase,
  type MagicConfigEnv,
} from "./magic-config.js";
import {
  AGPL_REVIEW_SIGNED_DEFAULT,
  assertByokCallAuth,
  boundSnippet,
  createQuotaLedger,
  isByokGrantLive,
  nextTierInLane,
  recordFailure,
  resolveExhaustion,
  resolvePaidRoute,
  resolveShipGate,
  seatRetrievalAccess,
  stampEvidence,
  TIER_REGISTRY,
  type PlanCriticality,
  type RetrievalLane,
  type RetrievalOp,
} from "./retrieval.js";
import { checkDonsetchVersion } from "./config-install.js";
import {
  assertRetrievalReadOnly,
  assertWriterRetrievalCall,
  handleRetrievalAfter,
  isRetrievalTool,
  nextTierFlat,
  resolveAfterTier,
  toolRetrievalOpFor,
  type RetrievalRuntimeBindings,
} from "./retrieval-tools.js";
import {
  checkPromptCoreBudget,
  PROMPT_HARD_CAP_TOKENS,
  PROMPT_TARGET_TOKENS,
  requiredSkillsIn,
  rosterFor,
  seatSkillMetadata,
} from "./skills.js";
import {
  assertSandwich,
  countWords,
  lintProse,
  sandwichPrompt,
  STYLE_CORE,
  STYLE_CORE_WORDS,
  type LintSpan,
} from "./style.js";
import {
  checkDriftOnce,
  resolveUpdateCheckSchedule,
  runStartupUpdateIO,
} from "./update-stage.js";
import {
  classifyOs,
  type OsFamily,
  type OsOutcome,
} from "./self-update.js";
import {
  assertVisionPin,
  carryStampThroughEnvelope,
  NO_EYES_DISCLOSURE,
  stampDescription,
  visionPinDisclosure,
  type VisionProvenance,
} from "./vision.js";
import {
  resolveVisionModelFlags,
  visionCapableForAssignment,
  type VisionModelFlagOverride,
} from "./vision-flags.js";
import {
  carryVisionStampForEnvelope,
  checkVisionBinding,
  completeVisionConsult,
  completeVisionConsultDetailed,
  extractVisionImagePaths,
  gateVisionReview,
  isVisionConsultIntent,
  isVisionMimicEnvelope,
  MemoryLaneRetryLedger,
  parkVisionBranch,
  planVisionRetry,
  planVisionWork,
  resolveVisionRuntime,
  visionBindingDisclosure,
  visionChargeLabel,
  visionConsultDelegationDraft,
  visionDescriptionRecordId,
  visionEvidenceView,
  visionReviewPosture,
  VISION_DESCRIPTION_VERDICT_WEIGHT,
  type LaneRetryLedger,
  type VisionConsultGate,
  type VisionConsultFailureKind,
} from "./vision-flow.js";
import { VisionRegistry } from "./vision-registry.js";
import {
  buildBoard,
  buildStatusline,
  checkCostCeiling,
  evaluateQuotaWarning,
  type SessionUsage,
  type SessionUsageDisclosure,
  type SessionUsageTokens,
  type TrackerIssue,
} from "./tracker.js";
import {
  activeBootstrapRunner,
  bootstrapSessionIDForEvent,
  maybeBootstrapForSession,
  normalizeBootstrapEvent,
  noteBootstrapSeen,
  resolveBootstrapCwd,
} from "./session-bootstrap.js";
import { DISPATCH_SEATS, seatVisionCapable, type SeatId } from "./seats.js";
import {
  MODEL_PRESETS,
  MemoryBackupNoticeLog,
  isModelPresetId,
  mapErrorTypeToTrigger,
  resolveModelPreset,
  seatSystemPrompt,
  type ModelPresetId,
} from "./agents.js";
import { DISPATCH_PLUGIN_ID } from "./server-package.js";
import {
  dispatchToolId,
  parseDelegationToken,
  registerDispatchTools,
  type BeadsRuntimeBindings,
  type DispatchToolEditor,
  type DispatchToolServices,
  type SkillToolOptions,
  type ToolExecuteAfterEvent,
} from "./tools.js";
import type {
  MemoryAdmissionRegistry,
  MemoryVerifierBinding,
} from "./memory-admission.js";
import type { VaultPaths } from "./memory-vault.js";
import type { MemoryGrantRegistry } from "./task-registry.js";

/** Mutable system-part shape the `context` hook edits (host docs:
 * `event.system.push({ type: "text", text })`). */
export interface SessionContextSystemPart {
  readonly type: string;
  readonly text: string;
}

/** Minimal structural surface of the host `ctx.session.hook("context")`
 * event (F12-WC-03 V2 path): the agent-loop request core. `system` is the
 * owned mutable part list the hook appends to; `sessionID`/`agent` are
 * readonly. A hook that should apply to every request kind registers for
 * each kind separately — this surface covers the agent loop only (title,
 * generate, and compaction are separate hooks, never touched here). */
export interface SessionContextEvent {
  readonly sessionID: string | undefined;
  readonly agent: string | undefined;
  readonly system: SessionContextSystemPart[] | undefined;
}

/** Minimal structural surface the V2 host plugin context must provide.
 * The 2.3.0 additions (`registerTools`, `onToolExecuteAfter`,
 * `onHostEvent`, `getSession`, `interruptSession`, `removeSession`) are
 * optional: when absent the plugin logs `host.capability.missing` and
 * keeps its prior behavior (backward compatible). */
export interface DispatchHostContext {
  readonly appVersion: string | undefined;
  onShellCreateBefore(listener: (event: ShellCreateEvent) => void): Promise<void> | void;
  onPermissionEvaluate(
    listener: (event: PermissionEvaluateEvent) => void | Promise<void>,
  ): Promise<void> | void;
  // dispatch-2gy design D: execute.before stays SYNCHRONOUS — the listener must NOT be async (the adapter wrapper drops the returned promise — fail-open risk). onPermissionEvaluate remains the async gate.
  onToolExecuteBefore(listener: (event: ToolExecuteEvent) => void): Promise<void> | void;
  appendDecisionLog(line: string): void;
  /** Host tool registration (`ctx.tool.transform`): receives a callback
   * that is handed an editor with `add`. */
  registerTools?: (register: (editor: DispatchToolEditor) => void) => Promise<void> | void;
  onToolExecuteAfter?: (listener: (event: ToolExecuteAfterEvent) => void) => Promise<void> | void;
  /** Host event subscription (`ctx.event.subscribe`): async-iterable
   * source surfaced here as types plus a listener. */
  onHostEvent?: (
    types: readonly string[],
    listener: (event: HostSessionEvent) => void | Promise<void>,
  ) => Promise<void> | void;
  /** Per-request agent-loop injection (`ctx.session.hook("context")`): the
   * F12-WC-03 V2-path re-injection surface. The host runs the listener
   * before every agent-loop model dispatch (including tool-driven
   * continuations); edits to `system` affect only the outgoing model call,
   * never persisted history. Optional: absent the setup logs
   * `host.capability.missing` and skips registration (disclosed). */
  onSessionContext?: (listener: (event: SessionContextEvent) => void) => Promise<void> | void;
  getSession?: (query: {
    readonly sessionID: string;
  }) => HostSessionInfo | undefined | Promise<HostSessionInfo | undefined>;
  interruptSession?: (query: { readonly sessionID: string }) => Promise<void> | void;
  removeSession?: (query: { readonly sessionID: string }) => Promise<void> | void;
}

export interface ShellCreateEvent {
  env: Record<string, string | undefined> | undefined;
}

export interface PermissionEvaluateEvent {
  sessionID: string;
  agent: string;
  action: string;
  resources: string[];
  effect: "allow" | "deny" | undefined;
  message: string | undefined;
}

export interface ToolExecuteEvent {
  tool: string;
  input: Record<string, unknown>;
  /** Parent session carrying the tool call (before-hook; never the child id). */
  sessionID?: string;
  agent?: string;
}

/** Host session event: `{ type, data }` with the payload under `data`.
 * `session.created` carries `data.sessionID`, `data.parentID`,
 * `data.agent`; status/idle/execution events carry `sessionID` but no
 * parentID. */
export interface HostSessionEvent {
  readonly type: string;
  readonly data: Record<string, unknown>;
}

/** Host session info (`ctx.session.get`): identity plus the last recorded
 * outcome (`succeeded`/`failed`/`interrupted`; absent while the session is
 * still running — and stale across rounds, so advisory only, never a
 * completion signal) and busy/idle time (numeric timestamps in 2.3.0). */
export interface HostSessionInfo {
  readonly sessionID: string;
  readonly parentID?: string;
  readonly agent?: string;
  /** Project root for automatic first-session bootstrap (`session.created`). */
  readonly directory?: string;
  /** Evaluate base (revision round 3): the host's session location directory
   * (`info.location.directory`) for this session — the host
   * working-directory base (distinct from `info.location.project.directory`),
   * the field the host relativizes edit resources against. The adapter maps
   * it from `session.get`; the gate resolves relative wanted against exactly
   * this single base (fail-closed when absent). */
  readonly projectDirectory?: string;
  readonly outcome?: HostSessionOutcome;
  readonly time?: { readonly busy?: number; readonly idle?: number };
}

/** Credential-class names are matched, never read or logged (RUN5A4). */
const SCRUB_RE = /PASSWORD|TOKEN|SECRET|API_KEY/i;

function scrubShellEnv(event: ShellCreateEvent): string[] {
  const removed: string[] = [];
  const env = event.env;
  if (env === undefined || env === null || typeof env !== "object") return removed;
  for (const key of Object.keys(env)) {
    if (SCRUB_RE.test(key)) {
      delete env[key];
      removed.push(key);
    }
  }
  return removed;
}

/**
 * dispatch-74m(b): "directory" (the session.move parameter) is DELIBERATELY
 * not a resource key, so session relocation is never scope-blocked (the
 * designed relocation flow). The keys below cover workspace paths plus shell
 * commands (commands resolve inside per isOutOfScope — the shell policy owns
 * them). Removing or adding "directory" must be a conscious, recorded decision.
 *
 * Candidate resource strings carried by a tool input: workspace paths plus
 * shell commands (command strings resolve inside the workspace per
 * `isOutOfScope`, so they never trip the scope throw — the shell policy
 * in `permission.evaluate` owns them). Only string values are read.
 *
 * The exclusion is safe because session relocation is governed by the explicit move gate (caller authority, identity-less callers deny) rather than the resource loop. The safety claim depends on isSessionMoveTool covering every relocation tool name; a host rename or addition of a move tool silently loses the gate, so the list is part of the contract.
 */
const TOOL_RESOURCE_KEYS: readonly string[] = [
  "path",
  "file",
  "filePath",
  "dir",
  "paths",
  "files",
  "resources",
  "target",
  "command",
];

function toolExecuteResources(input: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const key of TOOL_RESOURCE_KEYS) {
    const value = input[key];
    if (typeof value === "string") {
      out.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") out.push(item);
      }
    }
  }
  return out;
}

/** Session lineage (dispatch-4yr chain-scoping): the evaluating session
 * plus its ancestors via getSession parentID, nearest first. Max depth 8
 * with a cycle guard; ANY failure (unbound getSession, throw, empty id)
 * returns [sessionID] so the gate fail-closes against dispatcher-issued
 * records from other trees. */
async function sessionLineage(
  getSession: DispatchHostContext["getSession"],
  sessionID: string,
): Promise<readonly string[]> {
  if (typeof getSession !== "function" || sessionID.length === 0) return [sessionID];
  const lineage: string[] = [sessionID];
  const seen = new Set<string>([sessionID]);
  let current = sessionID;
  try {
    for (let depth = 0; depth < 8; depth++) {
      const info = await getSession({ sessionID: current });
      const parent =
        info !== undefined && info !== null ? (info as HostSessionInfo).parentID : undefined;
      if (typeof parent !== "string" || parent.length === 0 || seen.has(parent)) break;
      seen.add(parent);
      lineage.push(parent);
      current = parent;
    }
  } catch {
    return [sessionID];
  }
  return lineage;
}

/** Async capability (dispatch-90x revision): the host permission hook
 * supports `Promise<void>` listeners (Hooks<PermissionHooks> =
 * `(input) => Promise<void> | void`, so the host awaits the verdict).
 * At evaluate time, read the evaluating session's session location directory
 * (`info.location.directory` via getSession — the host working-directory
 * base, distinct from `info.location.project.directory`) and bind it as
 * `projectDirectory`: relative wanted resources resolve against exactly
 * this single base before the exact approval compare (adapter maps
 * `info.location.directory`; `directory` stays the session cwd). Fail
 * closed when absent/unresolvable — the gate denies relative wanted
 * without a session location directory base. */

async function decidePermission(
  event: PermissionEvaluateEvent,
  registry: GrantRegistry,
  workspaceRoot: string,
  getSession?: DispatchHostContext["getSession"],
): Promise<{ decision: AuthorityDecision; projectDirectory: string | undefined }> {
  let projectDirectory: string | undefined;
  if (typeof getSession === "function" && typeof event.sessionID === "string") {
    try {
      const info = await getSession({ sessionID: event.sessionID });
      if (
        info !== undefined &&
        info !== null &&
        typeof (info as HostSessionInfo).projectDirectory === "string" &&
        ((info as HostSessionInfo).projectDirectory as string).length > 0
      ) {
        projectDirectory = (info as HostSessionInfo).projectDirectory;
      }
    } catch {
      projectDirectory = undefined;
    }
  }
  const lineage = await sessionLineage(getSession, event.sessionID);
  const query: AuthorityQuery = {
    sessionID: event.sessionID,
    agent: event.agent,
    action: event.action,
    resources: event.resources,
    ...(projectDirectory !== undefined ? { projectDirectory } : {}),
    requireSessionBase: true,
    sessionLineage: lineage,
  };
  const decision = evaluateAuthority(query, registry, workspaceRoot);
  return { decision, projectDirectory };
}

/**
 * Magic user-config binding for the F12-WC-01 posture assertion
 * (dispatch-u2c Stage A): test seam for the config base/env. Absent the
 * setup resolves the live base from `process.env` (the wrapper sets
 * XDG_CONFIG_HOME to the live config dir).
 */
export interface MagicConfigBinding {
  readonly env?: MagicConfigEnv | undefined;
  readonly configBase?: string | undefined;
}

/**
 * Living-spec pointer binding for the F12-WC-03 V2-path re-injection
 * (dispatch-u2c Stage B): the caller-supplied current approved spec revision
 * (per F3) injected as re-injection item 3 on every Dispatch seat turn. The
 * pointer is caller-supplied, never invented — an absent/empty pointer skips
 * registration with a disclosed `context.reinjection.skipped` line (never a
 * silent gap, never a fabricated revision).
 */
export interface ReinjectionBinding {
  readonly livingSpecPointer?: string | undefined;
}

/**
 * Service registries bound at build (PLAN section 8, Phase-3 exit clause:
 * every exposed service has a production caller and durable effects).
 * Fields stay optional so binding lands in slices; absent registries keep
 * prior hook behavior unchanged.
 */
export interface DispatchServiceBindings {
  readonly delegation?: DelegationRegistry;
  readonly beads?: BeadOperationLedger;
  readonly council?: CouncilRegistry;
  /** Grant registry backing the `dispatch_approve` tool (issues approvals). */
  readonly grants?: MemoryGrantRegistry;
  /** SDD evidence registry backing the `dispatch_sdd` tool (Stage B). */
  readonly sdd?: SddRegistry;
  /** Memory admission registry backing the `dispatch_memory` tool (Stage B):
   * verifier outcomes, compile queue, KV mirror. The adapter persists it via
   * snapshot/restore (the registry pattern); absent spins a live-only one. */
  readonly memory?: MemoryAdmissionRegistry;
  /** Vault roots for the `dispatch_memory` tool. Absent the adapter default
   * below (projectDir = workspace root) applies. */
  readonly vaultPaths?: VaultPaths | undefined;
  /** Verifier model binding for the `dispatch_memory` tool: the adapter binds
   * the host ctx.experimental.generate.text surface here (the Stage-B probe:
   * ctx.generate is deprecated; the experimental generate is the working
   * shape — { model: { providerID, id }, prompt } -> text). The binding maps
   * the resolved seeker assignment string to the host provider/id ref.
   * Absent no pass runs (staged + disclosed, never blocking). */
  readonly verifier?: MemoryVerifierBinding | undefined;
  /** Never-silent disclosure sink for the memory tool. Absent the setup
   * binds the decision log (memory.disclosure lines). */
  readonly disclose?: ((line: string) => void) | undefined;
  /** Active model preset selecting the backup tables (F7-MP-04/05):
   * the adapter passes its configured preset; absent reads as `personal`
   * (pi-delegate precedent). */
  readonly modelPreset?: ModelPresetId;
  /** User-level vision-flags override (F17-VL-03 Stage A, dispatch-9hw):
   * per-model { visionCapable, verified } patches merged over the
   * PIN-RECORD table; unknown models ADD entries. Absent the table
   * stands. The adapter carries the user option here. */
  readonly visionModelFlags?: Readonly<Record<string, VisionModelFlagOverride>> | undefined;
  /** Adapter-owned backup notice log (dispatch-cy0 piece 2): the adapter
   * persists it via snapshot/restore/merge; absent spins a live-only one. */
  readonly backupNotices?: MemoryBackupNoticeLog | undefined;
  /** Lane-once retry ledger (F17-VL-08 Stage B revision, dispatch-9hw):
   * records that the vision lane has spent its ONE bounded retry for a
   * task, so a failed retry parks directly instead of consuming a second
   * F5 attempt. Plugin-owned memory (the SessionUsageStore pattern);
   * absent spins a live-only one. */
  readonly visionLaneRetries?: LaneRetryLedger | undefined;
  /** Vision record registry (F17-VL-11 Stage C, dispatch-9hw): the
   * downstream reference for stamped descriptions, disputes, and
   * re-reads. Plugin-owned memory (the SessionUsageStore pattern);
   * absent spins a live-only one. */
  readonly vision?: VisionRegistry | undefined;
  /** In-memory per-session usage map (dispatch-cy0 piece 3, F7-MP-07a):
   * fed by the session.usage.updated/recorded events; absent spins a
   * live-only one. */
  readonly usage?: SessionUsageStore | undefined;
  /** Retrieval runtime (Stage B, F10-WR-03/08/09): quota ledger, caps,
   * chain grants, approved lookups (active envelope, adapter-threaded),
   * standing allowlist (retrievalStandingAllowlist config, user-only
   * edits). Absent spins a live-only ledger with empty grants/approvals. */
  readonly retrieval?: RetrievalRuntimeBindings | undefined;
  /** Skill-tool runtime (Stage C, F8-PS-03/05/09): exposure bound, attended
   * flag, committed exposure, artifact root, license overrides. Absent the
   * tool runs with defaults (pinned bound, attended, zero committed,
   * discovered root, table verdicts). */
  readonly skills?: SkillToolOptions | undefined;
  /** Adapter quota-limits capability (F7-MP-07b/c): returns the cached
   * provider limits snapshot, or undefined when unreachable. Absent in
   * production — the plugin ctx exposes no limits API (probe 2026-12-06:
   * the host-side data.location.usage.limits(location) GUI-plugin surface
   * is unreachable from DispatchHostContext). The plugin reads it at
   * board/statusline assembly only (no timers). No snapshot means no
   * threshold warning (never fabricated). */
  readonly usageLimits?: (() => UsageQuotaLimits | undefined) | undefined;
  /** Configured quota-warning threshold, provider percent (F7-MP-07c): no
   * invented default — absent means NO threshold warning fires. */
  readonly usageWarnPercent?: number | undefined;
  /** Install-record file override (dispatch-sk9 Stage A, F6-PD-03): explicit
   * installRecordPath wins over <updateRoot>/data/dispatch-install.json.
   * Consumed by the F6-B load path (runStartupUpdateIO record read). */
  readonly installRecordPath?: string | undefined;
  /** Update source config (dispatch-sk9 Stage A, F6-PD-01): { repoUrl, tag? }.
   * When ABSENT, the manual deploy is the only path (recorded posture); when
   * present, the F6-B flow resolves the tag via git-tag.ts. Consumed by the
   * F6-B load path (runStartupUpdateIO live resolution, drift-only). */
  readonly updateSource?: { readonly repoUrl: string; readonly tag?: string } | undefined;
  /** Live root owning data/, deps/, deps-staging/, deps-prior/ (dispatch-sk9
   * Stage B, F6-PD-04): the startup check + the next-restart activation run
   * under this root. When ABSENT, the startup update path skips with
   * disclosure (manual-deploy posture) — never a silent gap. The adapter
   * binds the live root it deployed. */
  readonly updateRoot?: string | undefined;
  /** Scheduled drift-check interval in ms (dispatch-sk9 Stage B, F6-PD-05
   * scheduler config): config-data, no invented default. When ABSENT (or
   * non-positive), the startup check is the only check. The scheduled check
   * reports drift only — staging stays user-commanded (F6-PD-04). */
  readonly updateCheckIntervalMs?: number | undefined;
  /** Health-probe seam for the BQ8 gate (dispatch-sk9 Stage B/C): the adapter
   * binds a callback reporting setup success/failure (the REAL signal — the
   * plugin resolves it at check time; a throwing probe falls back to the
   * structural deps/ probe). Tests bind plain booleans (or a throwing
   * function for the fallback); absent the startup path probes deps/
   * (checkDepsHealth). */
  readonly updateHealthy?: boolean | (() => boolean) | undefined;
  /** Explicit experiment override flag (dispatch-sk9 Stage C, F6-PD-09): the
   * user's opt-in for an unlisted OS. When absent, the unsupported OS
   * refuses. Config-data, carried by the adapter from the plugin option. */
  readonly osOverride?: boolean | undefined;
  /** Injected degraded-banner value (dispatch-sk9 Stage C, F6-PD-09):
   * config-data overriding the kernel's disclosed default fallback. Absent
   * the kernel default applies (marked UNVERIFIED pending the build pin). */
  readonly osDegradedBanner?: string | undefined;
  /** Prereq probe seam (dispatch-sk9 Stage C, F6-PD-09/10 tests): platform +
   * Node version override. Tests bind this; production leaves it absent
   * (process.platform / process.version apply). */
  readonly prereqProbe?: { readonly platform?: string; readonly nodeVersion?: string } | undefined;
  /** AGPL ship-gate flag (Stage C, F10-WR-11): the adapter reads the
   * config/plugin option and passes it here; default false (fail-closed).
   * The kernel's resolveShipGate consumes it. The flag is wired end-to-end
   * (config -> adapter -> bindings -> gate); the release-flow consumption
   * (the GitHub push / distribution build check) lands with F6's
   * distribution surface — this plugin only carries and discloses it. */
  readonly agplReviewSigned?: boolean | undefined;
  /** Configured per-session cost ceiling in USD (F7-MP-08/BQ3): no invented
   * default — absent means no ceiling check. */
  readonly costCeilingUsd?: number | undefined;
  /** Magic user-config binding for the F12-WC-01 posture assertion
   * (dispatch-u2c Stage A). Absent the setup resolves the live base from
   * `process.env` (the wrapper sets XDG_CONFIG_HOME to the live config
   * dir); tests bind a fixture base here. */
  readonly magicConfig?: MagicConfigBinding | undefined;
  /** Living-spec pointer binding for the F12-WC-03 V2-path re-injection
   * (dispatch-u2c Stage B, item 3). Absent/empty skips the hook
   * registration with disclosure; the adapter binds the standing value. */
  readonly reinjection?: ReinjectionBinding | undefined;
  /** Live `bd` runtime for the beads reads + `dispatch_bead` execution
   * (dispatch-b3h + dispatch-fic): runner, cwd, and per-issue locks.
   * The adapter binds it; absent the reads refuse and `dispatch_bead`
   * keeps only its authorize-and-begin behavior with `execution: { ran: false, reason, issueId }`
   * — the input contract (issueId/title/etc.) applies in both modes;
   * unbound skips execution only, no broader compatibility claim
   * (same input-contract caveat as tools.ts: the contract holds in
   * both modes). */
  readonly beadsRuntime?: BeadsRuntimeBindings | undefined;
}

/**
 * Route one tool call through the bound service kernels. Each present
 * payload invokes its module's function; each state mutation records its
 * snapshot to the decision log (caller-owned durability, mirroring the
 * grant serialize/restore pattern). Stateless kernels (memory, retrieval,
 * skills, style, vision, tracker) need no registry: their durable effect
 * is the decision-log line itself. Routing never throws: the scope throw
 * above owns fail-closed, this path is fail-logged per RUN5A4.
 */
function routeServiceToolCall(
  event: ToolExecuteEvent,
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  const attempt = (refusedKind: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      log(refusedKind, { reason: err instanceof Error ? err.message : String(err) });
    }
  };
  try {
    const input = event.input;
    const hostSessionId = input["hostSessionId"];
    const sessionId = typeof hostSessionId === "string" ? hostSessionId : undefined;

    const delegation = services?.delegation;
    if (delegation !== undefined) {
      const envelope = input["delegationEnvelope"] as DelegationEnvelope | undefined;
      if (envelope !== undefined) {
        if (sessionId === undefined) {
          log("delegation.envelope.rejected", {
            reason: "DELEG-NO-IDENTITY: envelope without hostSessionId is never a silent no-op",
          });
        } else {
          const errors = validateEnvelope(envelope);
          if (errors.length > 0) {
            log("delegation.envelope.rejected", { hostSessionId: sessionId, errors });
          } else {
            const identity = input["sessionIdentity"] as SessionIdentity | undefined;
            const resumeContext = input["resumeContext"] as ResumeContext | undefined;
            if (identity === undefined || resumeContext === undefined) {
              log("delegation.envelope.rejected", {
                hostSessionId: sessionId,
                reason: "DELEG-NO-IDENTITY: envelope without sessionIdentity/resumeContext is never a silent no-op",
                missing: [
                  ...(identity === undefined ? ["sessionIdentity"] : []),
                  ...(resumeContext === undefined ? ["resumeContext"] : []),
                ],
              });
            } else {
              attempt("delegation.register.refused", () => {
                const result = delegation.register(sessionId, envelope, identity, resumeContext);
                log("delegation.registered", { hostSessionId: sessionId, ...result });
                if (result.registered) log("delegation.snapshot", { snapshot: delegation.snapshot() });
              });
            }
          }
        }
      }
      const resumeCheck = input["resumeCheck"] as ResumeCheck | undefined;
      if (resumeCheck !== undefined && sessionId !== undefined) {
        attempt("delegation.resume.refused", () => {
          // F2: the runtime resume path binds the SDD gates — a parked
          // branch refuses here, and a covering impact check satisfies
          // the spec gate here, not only in the tool/kernel tests.
          const verdict = delegation.canResume(sessionId, resumeCheck, services?.sdd);
          log("delegation.resume", { hostSessionId: sessionId, ...verdict });
        });
      }
    }

    const beads = services?.beads;
    if (beads !== undefined) {
      const mutation = input["beadMutation"] as MutationRequest | undefined;
      if (mutation !== undefined) {
        const verdict = authorizeMutation(mutation);
        log("beads.mutation", { ...verdict });
        const operationId = input["beadOperationId"];
        if (verdict.allowed && typeof operationId === "string" && operationId.length > 0) {
          attempt("beads.operation.refused", () => {
            const recorded = beads.begin(operationId);
            log("beads.operation", { operationId, ...recorded });
            log("beads.snapshot", { snapshot: beads.snapshot() });
          });
        }
      }
    }

    {
      const council = services?.council;
      if (council !== undefined) {
        // Live keys ({trigger,run}) are the reviewTool's actual input keys —
        // the ONLY production reads (dispatch-607 follow-up, option b). The
        // prefixed spellings (councilTrigger/councilRun) are no longer read:
        // a forged council verdict smuggled through any other tool call is
        // unread, never recorded. The identity gate below then covers the
        // single remaining path.
        //
        // Caller gate (dispatch-607A): only the dispatcher's dispatch_review
        // call feeds the registry — any other seat's tool call carrying a
        // run-shaped payload must not record as dispatcher. Rationale for
        // the gate over bare attempt()-wrap: attempt only converts a throw
        // into a log line; it does not stop a cross-seat record. The
        // identity gate closes the impersonation path; attempt still wraps
        // each block so a malformed payload never aborts the routing blocks
        // after it (dispatch-607D).
        const isLiveCaller = event.tool === dispatchToolId("review") && event.agent === "dispatcher";
        const agentLabel = typeof event.agent === "string" ? event.agent : typeof event.agent;
        const liveTrigger = input["trigger"] as TriggerInput | undefined;
        if (liveTrigger !== undefined) {
          if (!isLiveCaller) {
            log("council.trigger.refused", {
              reason: "COUNCIL-CALLER-DENIED",
              tool: event.tool,
              agent: agentLabel,
            });
          } else {
            attempt("council.trigger.refused", () => {
              const decision = decideTrigger(liveTrigger);
              log("council.trigger", { ...decision });
            });
          }
        }
        const recordLiveRun = (run: CouncilRunRecord): void => {
          attempt("council.recorded.refused", () => {
            // Default-and-deny (dispatch-607C): an absent recordedBy
            // defaults to dispatcher so the live key path (the reviewTool
            // omits it; identity is forced at the tool layer) records. An
            // explicit non-dispatcher recordedBy is preserved, so the
            // registry refuses it (COUNCIL-RECORD-DENIED) — the payload's
            // recordedBy claim is untrusted, and a forgery claim surfaces
            // as denial evidence rather than a silent force. The schema
            // stays silent on recordedBy (the tool description tells the
            // model to omit it); the hook guards the unauthenticated-payload
            // layer while the tool forces identity at its
            // authenticated-caller layer.
            const recorded = council.recordRun({ ...run, recordedBy: run.recordedBy ?? "dispatcher" });
            log("council.recorded", { caseId: run.caseId, ...recorded });
            if (recorded.recorded) log("council.snapshot", { snapshot: council.snapshot() });
          });
        };
        const liveRun = input["run"] as CouncilRunRecord | undefined;
        if (liveRun !== undefined) {
          if (!isLiveCaller) {
            log("council.recorded.refused", {
              reason: "COUNCIL-CALLER-DENIED",
              tool: event.tool,
              agent: agentLabel,
            });
          } else {
            recordLiveRun(liveRun);
          }
        }
      }
    }

    const staged = input["vaultStage"] as StagedEntry | undefined;
    if (staged !== undefined) {
      attempt("memory.admission.refused", () => {
        const contract = checkAdmissionContract(staged);
        log("memory.admission", { ...contract });
      });
    }
    const recall = input["vaultRecall"] as
      | { entries: MemoryEntry[]; query: string }
      | undefined;
    if (recall !== undefined && Array.isArray(recall.entries) && typeof recall.query === "string") {
      const hits = searchRecall(recall.entries, recall.query);
      log("memory.recall", { query: recall.query, count: hits.length, ids: hits.map((h) => h.id) });
    }
    const posture = input["contextPosture"] as
      | { magicAvailable: boolean; verification?: { status: "verified" | "pending" | "failed" } }
      | undefined;
    if (posture !== undefined && typeof posture.magicAvailable === "boolean") {
      attempt("context.posture.refused", () => {
        const resolved = resolvePosture(posture.magicAvailable, posture.verification ?? { status: "failed" });
        log("context.posture", { ...resolved });
      });
    }
    const promotion = input["archivePromotion"] as { path: "f11-admission" | "user-direct" | "automatic" } | undefined;
    if (promotion !== undefined && typeof promotion.path === "string") {
      attempt("context.promotion.refused", () => {
        log("context.promotion", { ...gateArchivePromotion(promotion.path) });
      });
    }
    const sidecars = input["headlessSidecars"];
    if (sidecars !== undefined && Array.isArray(sidecars)) {
      attempt("context.sidecars.refused", () => {
        assertZeroSidecars(sidecars as string[]);
        log("context.sidecars", { count: (sidecars as string[]).length });
      });
    }

    const access = input["retrievalAccess"] as { seat: SeatId; op: RetrievalOp } | undefined;
    if (access !== undefined && typeof access.seat === "string" && typeof access.op === "string") {
      log("retrieval.access", { seat: access.seat, op: access.op, access: seatRetrievalAccess(access.seat, access.op) });
    }
    const evidence = input["evidenceStamp"] as { url: string; retrievedAt: string; content: string } | undefined;
    if (evidence !== undefined) {
      attempt("retrieval.stamp.refused", () => {
        const stamped = stampEvidence(evidence);
        log("retrieval.stamp", { url: stamped.url, sha256: stamped.sha256, length: stamped.length });
      });
    }
    const snippet = input["listSnippet"];
    if (typeof snippet === "string") {
      const bounded = boundSnippet(snippet);
      log("retrieval.snippet", { bound: bounded.bound, truncated: bounded.truncated });
    }
    const failure = input["retrievalFailure"] as { tier: string; status: string; lane?: RetrievalLane } | undefined;
    if (failure !== undefined && typeof failure.tier === "string" && typeof failure.status === "string") {
      attempt("retrieval.fallback.refused", () => {
        const recorded = recordFailure(failure.tier, failure.status);
        // STAGE-B REWIRE (dispatch-43u): the logged next tier computes from
        // the Option-B lanes. A lane-qualified failure resolves lane-local
        // (nextTierInLane); a lane-less Option-B tier resolves in the flat
        // RETRIEVAL_CHAIN order; a legacy/unknown tier resolves null
        // (the legacy SEARCH_CHAIN is superseded — see Stage A + R3).
        const lane = failure.lane;
        const next =
          lane === "search" || lane === "fetch" || lane === "docs"
            ? nextTierInLane(lane, failure.tier)
            : nextTierFlat(failure.tier);
        log("retrieval.fallback", { ...recorded, next });
      });
    }
    const exhaustion = input["exhaustion"];
    if (typeof exhaustion === "string") {
      log("retrieval.exhaustion", { ...resolveExhaustion(exhaustion as PlanCriticality) });
    }
    const paid = input["paidRoute"] as { explicitAuthorization: boolean } | undefined;
    if (paid !== undefined && typeof paid.explicitAuthorization === "boolean") {
      log("retrieval.paid", { route: resolvePaidRoute(paid) });
    }

    const rosterSeat = input["skillRoster"];
    if (typeof rosterSeat === "string") {
      attempt("skills.roster.refused", () => {
        const seat = rosterSeat as SeatId;
        log("skills.roster", { seat, skills: [...rosterFor(seat), "verify-before-claim"], metadata: seatSkillMetadata(seat).length });
      });
    }
    const budget = input["promptBudget"] as { tokens: number } | undefined;
    if (budget !== undefined && typeof budget.tokens === "number") {
      log("skills.budget", { tokens: budget.tokens, ...checkPromptCoreBudget(budget.tokens) });
    }
    const sandwichBody = input["styleSandwich"];
    if (typeof sandwichBody === "string") {
      attempt("style.sandwich.refused", () => {
        const prompt = sandwichPrompt(sandwichBody);
        assertSandwich(prompt);
        log("style.sandwich", { coreWords: countWords(STYLE_CORE), pinnedWords: STYLE_CORE_WORDS });
      });
    }
    const lintInput = input["styleLint"] as { spans: LintSpan[]; listItems?: number } | undefined;
    if (lintInput !== undefined && Array.isArray(lintInput.spans)) {
      const findings = lintProse(lintInput.spans, lintInput.listItems);
      log("style.lint", { count: findings.length, rules: findings.map((f) => f.rule) });
    }

    // F17-VL-04/05/07/10 Stage B (dispatch-9hw): the delegation-path
    // vision consult flow (the log-only wiring upgrades to the real
    // flow). Vision work (image refs + ask) plans through scope (VL-07)
    // → runtime availability (VL-10) → eyes routing (VL-04): the direct
    // read logs vision.direct (charged 0/0/0 — the Dispatcher's own
    // turn, NO consult delegation); the seeker consult logs
    // vision.consult (charged 1/1/0 — a normal delegation for the
    // ceilings — with the delegation draft: the artifacts carry the
    // image paths, the brief carries the structured-return instruction
    // + the consult marker). A no-eyes runtime parks with
    // NO_EYES_DISCLOSURE (text-only work continues); a no-scope class
    // refuses with disclosure.
    const consult = input["visionConsult"] as {
      images: string[];
      brief: string;
      workClass?: string;
      dispatcherMultimodal?: boolean;
      independentEyesWanted?: boolean;
      dispatcherCapable?: boolean;
      seekerModel?: string;
      seekerCapable?: boolean;
      taskId?: string;
      branch?: string;
    } | undefined;
    if (consult !== undefined) {
      attempt("vision.consult.refused", () => {
        const images = Array.isArray(consult.images)
          ? consult.images.filter((item): item is string => typeof item === "string")
          : [];
        const ask = typeof consult.brief === "string" ? consult.brief : "";
        const flags = resolveVisionModelFlags(services?.visionModelFlags);
        const preset = resolveModelPreset(services?.modelPreset);
        const assignments = preset === "none" ? undefined : MODEL_PRESETS[preset].assignment;
        const dispatcherCapable =
          typeof consult.dispatcherCapable === "boolean"
            ? consult.dispatcherCapable
            : assignments !== undefined
              ? seatVisionCapable("dispatcher", assignments, flags)
              : false;
        const seekerModel =
          typeof consult.seekerModel === "string" && consult.seekerModel.length > 0
            ? consult.seekerModel
            : (assignments?.seeker ?? "");
        const runtime =
          seekerModel.length > 0
            ? resolveVisionRuntime({ dispatcherCapable, seekerModel, flags })
            : undefined;
        const seekerCapable =
          typeof consult.seekerCapable === "boolean"
            ? consult.seekerCapable
            : (runtime?.seekerCapable ?? false);
        const dispatcherMultimodal =
          typeof consult.dispatcherMultimodal === "boolean"
            ? consult.dispatcherMultimodal
            : dispatcherCapable;
        const planned = planVisionWork({
          images,
          ask,
          ...(typeof consult.workClass === "string" ? { workClass: consult.workClass } : {}),
          dispatcherMultimodal,
          independentEyesWanted: consult.independentEyesWanted === true,
          dispatcherCapable,
          seekerCapable,
        });
        if (planned.outcome === "park-no-eyes") {
          const taskId = typeof consult.taskId === "string" ? consult.taskId : "";
          const branch =
            typeof consult.branch === "string" && consult.branch.length > 0
              ? consult.branch
              : taskId.length > 0
                ? `seeker/${taskId}`
                : "";
          const at = new Date().toISOString();
          if (branch.length > 0) {
            const record = parkVisionBranch(services?.sdd, {
              id: `vision-no-eyes-${branch}`,
              branch,
              reason: planned.park.disclosure,
              at,
              parkPoint: "vision-no-eyes",
            });
            log("vision.park", {
              branch,
              parkId: record.parkId,
              parked: record.parked,
              reason: record.reason,
              disclosure: planned.park.disclosure,
              fabricated: planned.park.fabricated,
            });
          } else {
            log("vision.park", {
              disclosure: planned.park.disclosure,
              fabricated: planned.park.fabricated,
            });
          }
          return;
        }
        if (planned.outcome === "direct-read") {
          log("vision.direct", {
            images: images.length,
            path: planned.path,
            charged: planned.charged,
            seat: "dispatcher",
            verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
          });
          return;
        }
        log("vision.consult", {
          images: images.length,
          path: planned.path,
          charged: planned.charged,
          seat: "seeker",
          artifacts: [...planned.artifacts],
          brief: planned.brief,
          returnContract: planned.returnContract,
          verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
        });
      });
    }
    const visionStamp = input["visionStamp"] as
      | { description: string; imageRefs: string[]; provenance: VisionProvenance }
      | undefined;
    if (visionStamp !== undefined) {
      attempt("vision.stamp.refused", () => {
        const stamped = stampDescription(visionStamp.description, visionStamp.imageRefs, visionStamp.provenance);
        // VL-06 carry-through: the stamp rides the record through any
        // envelope referencing it; the evidence view reads VL-05
        // (verdictWeight 0, derived from the kernel's no-verdict-weight
        // rule) and VL-07 (standing/grantsAuthority derived from the
        // kernel's treatImageAsEvidence composition).
        const carried = carryStampThroughEnvelope(stamped);
        const view = visionEvidenceView(carried);
        log("vision.stamp", {
          imageRefs: carried.imageRefs.length,
          seat: carried.provenance.seat,
          verdictWeight: view.verdictWeight,
          grantsAuthority: view.grantsAuthority,
          standing: view.standing,
        });
      });
    }
    // F17-VL-04/06 Stage B (revised) + live return trigger: the
    // delegation-complete flow. A completed consult delegation carries
    // its report here (the synthetic visionConsultReturn input) OR on
    // the live dispatch_complete call (STALL-2: the report carriage —
    // the same flow below, never duplicated). The stored envelope is
    // recognized as a consult return by BOTH the brief marker AND the
    // return contract (the draft sets both; a quoted marker without the
    // contract is ignored, never validated). The structured block
    // extracts, the kernel validates, the description stamps
    // (provenance: the consult id, the timestamp, the model — the record
    // id carries the stamp for downstream envelopes). A non-consult
    // completion is ignored, never validated as one. An unknown
    // delegation discloses WITHOUT charging F5 (it is not a consult
    // failure); a genuine validation failure discloses (never
    // fabricates) and falls through to the bounded VL-08 retry/park. A
    // live consult completed WITHOUT its report discloses
    // vision.return.missing-report (the record is not written, the
    // completion proceeds, never fabricated).
    const syntheticReturn = input["visionConsultReturn"] as {
      delegationId?: unknown;
      report?: unknown;
      consultId?: unknown;
      when?: unknown;
      model?: unknown;
      taskId?: unknown;
      supersedes?: unknown;
    } | undefined;
    // The live return trigger shares the flow below: a dispatch_complete
    // carrying the seeker's report normalizes into the return shape.
    // Consult-without-report discloses here (missing-report, no F5
    // charge); non-consult reports are ignored (plain delegations
    // unchanged).
    let liveReturn:
      | {
          delegationId?: unknown;
          report?: unknown;
          consultId?: unknown;
          when?: unknown;
          model?: unknown;
          taskId?: unknown;
          supersedes?: unknown;
        }
      | undefined;
    if (event.tool === dispatchToolId("complete") && syntheticReturn === undefined) {
      const completedId = typeof input["delegationId"] === "string" ? input["delegationId"] : "";
      if (completedId.length > 0) {
        const completedIntent = services?.delegation?.getIntent(completedId);
        if (completedIntent !== undefined && isVisionConsultIntent(completedIntent.envelope)) {
          const completedReport = input["report"];
          if (typeof completedReport === "string" && completedReport.length > 0) {
            liveReturn = { delegationId: completedId, report: completedReport };
          } else {
            log("vision.return.missing-report", {
              delegationId: completedId,
              taskId: completedIntent.envelope.taskId,
              disclosure:
                "consult completed without its report — the return is not validated and the record is not written; the completion proceeds (F17-VL-04)",
            });
          }
        }
      }
    }
    const consultReturn = syntheticReturn ?? liveReturn;
    if (consultReturn !== undefined) {
      const delegationId =
        typeof consultReturn.delegationId === "string" ? consultReturn.delegationId : "";
      if (delegationId.length === 0) {
        log("vision.return.refused", {
          reason: "vision refused: consult return names no delegation (F17-VL-04)",
        });
      } else {
        const intent = services?.delegation?.getIntent(delegationId);
        if (intent === undefined) {
          log("vision.return.refused", {
            delegationId,
            reason: `vision refused: unknown delegation "${delegationId}" (F17-VL-04)`,
          });
        } else if (!isVisionConsultIntent(intent.envelope)) {
          log("vision.return.ignored", {
            delegationId,
            reason: "not a vision consult (no marker + return-contract match); ignored, never validated as one (F17-VL-04)",
          });
        } else {
          try {
            const report = typeof consultReturn.report === "string" ? consultReturn.report : "";
            const consultId =
              typeof consultReturn.consultId === "string" && consultReturn.consultId.length > 0
                ? consultReturn.consultId
                : delegationId;
            const when =
              typeof consultReturn.when === "string" && consultReturn.when.length > 0
                ? consultReturn.when
                : new Date().toISOString();
            // FIX 5 (cosmetic, cheap): the resolved serving model for
            // the intent's seat (the preset assignment) instead of
            // "unknown" when the envelope carries none (only the backup
            // carrier sets envelope.model).
            const servingPreset = resolveModelPreset(services?.modelPreset);
            const servingModel =
              servingPreset === "none" ? undefined : MODEL_PRESETS[servingPreset].assignment[intent.seat];
            const model =
              typeof consultReturn.model === "string" && consultReturn.model.length > 0
                ? consultReturn.model
                : (intent.envelope.model ?? servingModel ?? "unknown");
            const completed = completeVisionConsultDetailed(report, { consultId, when, model });
            const carried = carryVisionStampForEnvelope(completed.stamped);
            const view = visionEvidenceView(carried);
            // Stage C+2: the string/absent-provenance fallback discloses
            // its derivation (source: the seeker's own imageRefs; the
            // note rides the stamped provenance) — never silent.
            if (completed.derivedFromImageRefs) {
              log("vision.provenance.derived", {
                delegationId,
                recordId: visionDescriptionRecordId(consultId),
                source: "imageRefs",
                noteLength: completed.noteLength,
              });
            }
            // Stage C: the draft-artifact binding check — a returned ref
            // outside the draft's artifacts discloses (provenance-noted),
            // never refuses; the description's authority stays
            // evidence-only either way.
            const binding = checkVisionBinding(
              carried.imageRefs,
              carried.provenance.images,
              intent.envelope.artifacts,
            );
            const recordId = visionDescriptionRecordId(consultId);
            const taskId = intent.envelope.taskId;
            // Stage C: the consult flow writes the registry (the
            // decision-log line keeps its copy too). A repeat completion
            // discloses as a duplicate — the record stands, never
            // re-stamped.
            const stored = services?.vision?.recordConsult({
              recordId,
              consultId,
              taskId,
              model,
              stamped: carried,
              at: when,
              unboundRefs: binding.unboundRefs,
            });
            if (stored !== undefined && !stored.recorded) {
              if (stored.reason === "VISION-DUPLICATE") {
                log("vision.return.duplicate", {
                  delegationId,
                  recordId,
                  consultId,
                  reason: stored.reason,
                });
              } else {
                log("vision.return.refused", {
                  delegationId,
                  recordId,
                  consultId,
                  reason: stored.reason,
                });
              }
            } else {
              if (stored !== undefined) {
                log("vision.snapshot", { snapshot: services?.vision?.snapshot() });
              }
              log("vision.consult.return", {
                delegationId,
                recordId,
                consultId,
                model,
                when,
                description: carried.description,
                imageRefs: [...carried.imageRefs],
                provenance: { ...carried.provenance },
                verdictWeight: view.verdictWeight,
                grantsAuthority: view.grantsAuthority,
                standing: view.standing,
                unboundRefs: [...binding.unboundRefs],
                ...(binding.bound
                  ? {}
                  : { bindingDisclosure: visionBindingDisclosure(binding.unboundRefs) }),
              });
              // A landed re-read links back: the disputed original is
              // preserved with status superseded, never rewritten.
              const supersedes =
                typeof consultReturn.supersedes === "string" ? consultReturn.supersedes : "";
              if (supersedes.length > 0 && services?.vision !== undefined) {
                const linked = services.vision.linkSuperseded(supersedes, recordId, when);
                log("vision.supersede", {
                  oldRecordId: supersedes,
                  newRecordId: recordId,
                  ...linked,
                });
              }
            }
          } catch (err) {
            const reason = err instanceof Error ? err.message : String(err);
            log("vision.return.refused", { delegationId, reason });
            try {
              const taskId =
                typeof consultReturn.taskId === "string" && consultReturn.taskId.length > 0
                  ? consultReturn.taskId
                  : intent.envelope.taskId;
              if (taskId.length > 0) {
                const plan = planVisionRetry({
                  failure: "malformed-return",
                  taskId,
                  delegation: services?.delegation,
                  laneRetries: services?.visionLaneRetries,
                  reason,
                });
                if (plan.decision === "retry-once") {
                  log("vision.retry", { taskId, attempt: plan.attempt, spent: plan.spent });
                } else if (plan.park !== undefined) {
                  const branch = `seeker/${taskId}`;
                  const at = new Date().toISOString();
                  const record = parkVisionBranch(services?.sdd, {
                    id: `vision-consult-${taskId}`,
                    branch,
                    reason,
                    at,
                    parkPoint: "vision-consult",
                  });
                  log("vision.park", {
                    taskId,
                    branch,
                    parkId: record.parkId,
                    parked: record.parked,
                    reason: record.reason,
                    disclosure: reason,
                    fabricated: plan.park.fabricated,
                  });
                }
              }
            } catch {
              /* never throw from the plugin */
            }
          }
        }
      }
    }
    // F17-VL-04 live consult routing line (dispatch-9hw mimic upgrade):
    // a delegate call that WILL register a consult — block-built or
    // upgraded — logs vision.consult here (plus vision.consult.upgraded
    // for the mimic, or the incomplete disclosure when no paths
    // resolve). The before-hook provably fires for dispatch tools (the
    // host delivers execute.after for native tools only — recorded
    // finding); false lines are closed by replicating the tool's
    // pre-registration gates on the same input (caller, combo,
    // envelope ids, duplicate, park, unbound registry). The sequential
    // host event loop leaves no window between this read and the tool's
    // own checks. The draft is rebuilt from the same pure helpers for
    // the log only; the tool owns construction.
    if (event.tool === dispatchToolId("delegate")) {
      handleVisionDelegateBefore(event.input, services, log);
    }
    // F17-VL-08 Stage B (revised): the consult-failure path (the seeker
    // reports no structured block, or the consult delegation crashes).
    // The lane gets ONE bounded retry per task (the lane-once ledger);
    // that retry CONSUMES one of F5's two per-task attempts (the
    // delegation registry's crash budget). The failed retry parks
    // DIRECTLY (no second F5 consumption); a spent allowance parks
    // per F3-SD-04a with disclosure — fabricated:false, NEVER
    // fabricated content.
    const consultFailure = input["visionConsultFailure"] as {
      taskId?: unknown;
      failure?: unknown;
      reason?: unknown;
      branch?: unknown;
    } | undefined;
    if (consultFailure !== undefined) {
      attempt("vision.failure.refused", () => {
        const taskId = typeof consultFailure.taskId === "string" ? consultFailure.taskId : "";
        if (taskId.length === 0) {
          throw new Error("vision refused: consult failure names no task (F17-VL-08)");
        }
        const raw = consultFailure.failure;
        const failure: VisionConsultFailureKind =
          raw === "unreadable" || raw === "refused" || raw === "timed-out" || raw === "malformed-return" || raw === "crash"
            ? raw
            : (() => {
                throw new Error("vision refused: unknown consult failure kind (F17-VL-08)");
              })();
        const reason =
          typeof consultFailure.reason === "string" && consultFailure.reason.length > 0
            ? consultFailure.reason
            : `vision consult ${failure} — parked per F3-SD-04a with disclosure; never fabricated (F17-VL-08)`;
        const plan = planVisionRetry({
          failure,
          taskId,
          delegation: services?.delegation,
          laneRetries: services?.visionLaneRetries,
          reason,
        });
        if (plan.decision === "retry-once") {
          log("vision.retry", { taskId, failure, attempt: plan.attempt, spent: plan.spent });
          return;
        }
        const branch =
          typeof consultFailure.branch === "string" && consultFailure.branch.length > 0
            ? consultFailure.branch
            : `seeker/${taskId}`;
        const record = parkVisionBranch(services?.sdd, {
          id: `vision-consult-${taskId}`,
          branch,
          reason,
          at: new Date().toISOString(),
          parkPoint: "vision-consult",
        });
        log("vision.park", {
          taskId,
          branch,
          parkId: record.parkId,
          parked: record.parked,
          reason: record.reason,
          disclosure: reason,
          fabricated: plan.park?.fabricated ?? false,
        });
      });
    }
    // F17-VL-05/10 Stage B: the designated-review gate over visual
    // evidence. With no eyes the review BLOCKS (it cannot judge
    // evidence it cannot see); with eyes the description serves as
    // evidence-only with NO verdict weight on the consult itself.
    const visionReview = input["visionReview"] as {
      needsVisualEvidence?: unknown;
      eyesAvailable?: unknown;
    } | undefined;
    if (visionReview !== undefined) {
      attempt("vision.review.refused", () => {
        const gate = gateVisionReview({
          needsVisualEvidence: visionReview.needsVisualEvidence === true,
          eyesAvailable: visionReview.eyesAvailable === true,
        });
        if (gate === "block") {
          log("vision.review.blocked", {
            needsVisualEvidence: true,
            eyesAvailable: false,
            disclosure: "designated review of visual evidence with no eyes available — BLOCKED (F17-VL-10)",
          });
          return;
        }
        // The evidence posture composes the kernel-derived values
        // (verdictWeight from the no-verdict-weight rule, standing and
        // grantsAuthority from the treatImageAsEvidence composition) —
        // never literals, so the log cannot drift from the kernel.
        log("vision.review.evidence", {
          needsVisualEvidence: visionReview.needsVisualEvidence === true,
          eyesAvailable: visionReview.eyesAvailable === true,
          ...visionReviewPosture(),
        });
      });
    }
    const board = input["trackerBoard"] as
      | { issues: TrackerIssue[]; currentId: string | null; progressFile: string | null; lastRefreshed: string }
      | undefined;
    if (board !== undefined && Array.isArray(board.issues) && typeof board.lastRefreshed === "string") {
      attempt("tracker.board.refused", () => {
        // F7 disclosure (dispatch-cy0 piece 3): the CURRENT session is
        // the calling session; provider limits read at assembly time only
        // (no timers). Absent usage/limits/threshold/ceiling disclose as
        // absence — never fabricated, never auto-switching.
        const disclosure = assembleUsageDisclosure(
          typeof event.sessionID === "string" ? event.sessionID : undefined,
          services,
          log,
        );
        const built = buildBoard(
          board.issues,
          board.currentId ?? null,
          board.progressFile ?? null,
          board.lastRefreshed,
          disclosure,
        );
        const statusline = buildStatusline(board.issues, board.lastRefreshed, disclosure?.usage);
        log("tracker.board", {
          open: built.open.length,
          ready: built.ready.length,
          blocked: built.blocked.length,
          openCount: statusline.openCount,
          nextReady: statusline.nextReady?.id ?? null,
          usage: statusline.usageLine,
          quotaWarning: built.quotaWarning ?? null,
          ceilingBreach: built.ceilingBreach ?? null,
        });
      });
    }
  } catch (err) {
    log("route.refused", { reason: err instanceof Error ? err.message : String(err) });
  }
}

/** Tool name of the host subagent delegation call (always background). */
const DISPATCH_SUBAGENT_TOOL = "subagent";

/** Host session event types driving the delegation lifecycle (verified
 * 2.3.0 types only: `session.error` is V1 and is not subscribed). */
const DISPATCH_HOST_EVENT_TYPES: readonly string[] = [
  "session.created",
  "session.moved",
  "session.status",
  "session.idle",
  "session.execution.succeeded",
  "session.execution.failed",
  "session.execution.interrupted",
  "session.usage.updated",
  "session.usage.recorded",
];

/** Mutating Dispatch tools: dispatcher-only in `tool.execute.before`. A
 * specialist (or absent) caller throws `DISPATCH-CALLER-DENIED`.
 * `dispatch_status` stays read-only for every seat. `dispatch_sdd` is
 * deliberately absent: its per-operation caller matrix (contest any
 * seat, adjudicate expert-only, the rest dispatcher-only) cannot be
 * expressed as a single dispatcher-only rule, so enforcement lives in
 * the tool handler itself (Stage B), which binds identity from the
 * verified context agent. */
const DISPATCH_MUTATING_TOOLS: readonly string[] = [
  dispatchToolId("delegate"),
  dispatchToolId("complete"),
  dispatchToolId("approve"),
  dispatchToolId("bead"),
  dispatchToolId("review"),
];

function isDispatchSeat(agent: unknown): agent is SeatId {
  return typeof agent === "string" && DISPATCH_SEATS.some((s) => s.id === agent);
}

function stringData(data: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

/**
 * Fail-closed seat identity for subagent calls (dispatch-aim single gate):
 * when the target agent is a Dispatch seat, the prompt must carry
 * `DISPATCH-DELEGATION <id>` naming a stored intent for that seat. The
 * marker parse is a fast-fail pre-check with NO authority — extraction only
 * (see parseDelegationToken). All authority lives in
 * `DelegationRegistry.authorizeSubagentLaunch`, which re-validates the
 * stored envelope on every launch and then checks seat, terminal state, and
 * parent binding. Refusals THROW (missing/unknown/mismatched token:
 * `DELEG-NO-IDENTITY`; corrupt stored envelope: `DELEG-BAD-ENVELOPE`;
 * parent mismatch: `DELEG-PARENT-MISMATCH`; terminal intent:
 * `DELEG-TERMINAL`) — only pending/active tokens launch. Non-seat agents
 * are logged and allowed. Choice rationale: fold INTO the envelope gate
 * (not a parallel marker gate) so token checks and envelope checks cannot
 * drift apart; the hook stays a thin throw/log adapter over the one gate.
 */
function enforceSubagentIdentity(
  event: ToolExecuteEvent,
  delegation: DelegationRegistry | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  const agent = event.input["agent"];
  if (!isDispatchSeat(agent)) {
    log("subagent.unseated", { agent: typeof agent === "string" ? agent : typeof agent });
    return;
  }
  const token = parseDelegationToken(event.input["prompt"]);
  if (token === undefined) {
    log("tool.execute.before.deny", { tool: event.tool, reason: "DELEG-NO-IDENTITY" });
    throw new Error(
      `DELEG-NO-IDENTITY: subagent "${agent}" called without a DISPATCH-DELEGATION token. ` +
        `Recovery: call dispatch_delegate first and start the child prompt with the returned promptPrefix verbatim.`,
    );
  }
  if (delegation === undefined) {
    log("host.capability.missing", { capability: "delegation" });
    return;
  }
  const parentSessionID =
    typeof event.sessionID === "string" && event.sessionID.length > 0 ? event.sessionID : undefined;
  const verdict = delegation.authorizeSubagentLaunch(
    parentSessionID === undefined ? { token, agent } : { token, agent, parentSessionID },
  );
  if (!verdict.allowed) {
    log("tool.execute.before.deny", { tool: event.tool, reason: verdict.reason });
    if (verdict.reason === "DELEG-PARENT-MISMATCH") {
      throw new Error(`DELEG-PARENT-MISMATCH: delegation "${token}" is bound to another parent session`);
    }
    if (verdict.reason === "DELEG-TERMINAL") {
      throw new Error(`DELEG-TERMINAL: delegation "${token}" is ${verdict.state}`);
    }
    if (verdict.reason === "DELEG-BAD-ENVELOPE") {
      throw new Error(
        `DELEG-BAD-ENVELOPE: delegation "${token}" stored envelope fails re-validation (${(verdict.errors ?? []).join(", ")}). ` +
          `Recovery: call dispatch_delegate first and start the child prompt with the returned promptPrefix verbatim.`,
      );
    }
    if (verdict.seat !== undefined) {
      throw new Error(
        `DELEG-NO-IDENTITY: delegation "${token}" targets seat "${verdict.seat}", not "${agent}". ` +
          `Recovery: call dispatch_delegate first and start the child prompt with the returned promptPrefix verbatim.`,
      );
    }
    throw new Error(
      `DELEG-NO-IDENTITY: unknown delegation "${token}". ` +
        `Recovery: call dispatch_delegate first and start the child prompt with the returned promptPrefix verbatim.`,
    );
  }
  if (verdict.parentLink !== undefined) {
    log("delegation.before.linked", { delegationId: token, seat: agent, ...verdict.parentLink });
  } else {
    log("delegation.before.validated", { delegationId: token, seat: agent });
  }
}

/** Best-effort child id from a subagent after-result. The field name is
 * not documented, so the known spellings are tried, including the nested
 * `result.metadata.sessionID` recorded-evidence spelling (2.0.27);
 * `session.created` is authoritative and repairs a missed link. */
function childSessionIDFromResult(result: unknown): string | undefined {
  if (typeof result === "object" && result !== null) {
    const record = result as Record<string, unknown>;
    for (const key of ["sessionID", "sessionId", "childSessionID", "childSessionId"]) {
      const value = record[key];
      if (typeof value === "string" && value.length > 0) return value;
    }
    const metadata = record["metadata"];
    if (typeof metadata === "object" && metadata !== null) {
      const nested = (metadata as Record<string, unknown>)["sessionID"];
      if (typeof nested === "string" && nested.length > 0) return nested;
    }
  }
  return undefined;
}

/** After-hook for subagent calls: exact-link the child session id THAT
 * launch returned to THAT delegation id (dispatch-jp2). The exact link
 * takes precedence over the `session.created` FIFO fallback in both
 * arrival orders; a FIFO bind it conflicts with is corrected here and
 * logged as `delegation.after.corrected`. A terminal holder already
 * bound to the child is preserved and disclosed as
 * `delegation.after.duplicate` (dispatch-fe2). Best-effort; never throws. */
function linkSubagentResult(
  event: ToolExecuteAfterEvent,
  delegation: DelegationRegistry | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  const token = parseDelegationToken(event.input["prompt"]);
  if (token === undefined) return;
  if (delegation === undefined) {
    log("host.capability.missing", { capability: "delegation" });
    return;
  }
  if (delegation.getIntent(token) === undefined) {
    log("delegation.after.unknown", { delegationId: token });
    return;
  }
  const childSessionID = childSessionIDFromResult(event.result);
  if (childSessionID === undefined) {
    log("delegation.after.unresolved", { delegationId: token });
    return;
  }
  const linked = delegation.linkChildExact(token, childSessionID);
  log("delegation.after.linked", { delegationId: token, childSessionID, ...linked });
  if (linked.linked && linked.corrected) {
    log("delegation.after.corrected", {
      delegationId: token,
      childSessionID,
      ...(linked.previousChildSessionID !== undefined
        ? { previousChildSessionID: linked.previousChildSessionID }
        : {}),
      ...(linked.displacedDelegationId !== undefined
        ? { displacedDelegationId: linked.displacedDelegationId }
        : {}),
    });
  }
  // dispatch-fe2: a terminal intent already held this child (unreachable
  // under unique per-launch child ids). Terminal evidence is preserved;
  // reads prefer the non-terminal holder via getIntentByChild. Disclose
  // the duplicate so the unreachable stays visible if it ever fires.
  if (linked.linked && linked.preservedTerminalDelegationId !== undefined) {
    log("delegation.after.duplicate", {
      delegationId: token,
      childSessionID,
      preservedTerminalDelegationId: linked.preservedTerminalDelegationId,
    });
  }
}

/**
 * Automatic first-session bootstrap (dispatch-fvd, user decision 2026-11-18):
 * the first primary user session in a fresh project runs the F9 pass with no
 * prompt. Runs once per session id, awaited inside the handler; failure never
 * breaks the session. Logs report kinds only — step:status pairs and plain
 * messages, never file contents.
 */
async function runSessionBootstrap(
  data: Record<string, unknown>,
  ctx: DispatchHostContext,
  log: (kind: string, data: Record<string, unknown>) => void,
): Promise<void> {
  let sessionID: string | null = null;
  try {
    // The real host shape carries no agent/parentID/directory
    // (EARLY-4MW3-RUN3-G2), so enrich via getSession before the predicate.
    const normalized = await normalizeBootstrapEvent(data, ctx);
    sessionID = bootstrapSessionIDForEvent(normalized);
    // Child/subagent sessions skip silently; a root session without a
    // resolvable directory logs BOOTSTRAP-NO-DIRECTORY below.
    if (sessionID === null) return;
    if (!noteBootstrapSeen(sessionID)) return;
    const cwd = await resolveBootstrapCwd(normalized, ctx);
    if (cwd === undefined) {
      log("bootstrap.skipped", { sessionID, reason: "BOOTSTRAP-NO-DIRECTORY" });
      return;
    }
    const report = maybeBootstrapForSession({
      cwd,
      runner: activeBootstrapRunner(),
      disclose: (message) => log("bootstrap.disclose", { sessionID, message }),
    });
    log("bootstrap.completed", {
      sessionID,
      steps: report.steps.map((s) => `${s.step}:${s.status}`),
      parks: report.parks.map((pk) => `${pk.step}:${pk.failures}`),
    });
  } catch (err) {
    log("bootstrap.failed", {
      ...(sessionID === null ? {} : { sessionID }),
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Host session event handler: `session.created` is the FIFO fallback
 * (dispatch-jp2) — it binds only children with no prior exact after-link
 * (already-linked children log `delegation.created.known` and return, so
 * an exact link always wins regardless of arrival order) to the oldest
 * pending intent for the parent plus seat; status/idle/execution events
 * resolve the child, consult `getSession`, and record the round plus the
 * advisory outcome (failed/interrupted -> crash; succeeded or no outcome
 * -> round only, never completion). Unknown children are logged only;
 * the child map is kept for later rounds. Never throws. */
/**
 * Provider quota snapshot for threshold warnings (F7-MP-07b/c). Only the
 * Go monthly percent is read: the free allowance is not in the limits
 * payload and context-fill % is not quota (NAS probe, verified
 * 2026-12-06), so neither may feed a warning.
 */
export interface UsageQuotaLimits {
  /** The provider-reported Go quota percent (go.monthly.percent). */
  readonly goMonthlyPercent?: number | undefined;
}

/**
 * In-memory per-session usage map (dispatch-cy0 piece 3, F7-MP-07a). Fed
 * by the `session.usage.updated` (ephemeral/frequent) and
 * `session.usage.recorded` (durable) host events; read at board/statusline
 * assembly for the CURRENT session only. Plugin-owned; the adapter may
 * supply its own instance via the bindings (same live-only-default pattern
 * as the backup notice log).
 */
export class SessionUsageStore {
  private readonly sessions = new Map<
    string,
    { tokens: SessionUsageTokens; cost?: number; costAvailable: boolean; updatedAt: string }
  >();

  /** Record the latest usage for a session (overwrite — the newest event wins). */
  recordUsage(sessionID: string, tokens: SessionUsageTokens, cost?: number): void {
    this.sessions.set(sessionID, {
      tokens: {
        input: tokens.input,
        output: tokens.output,
        reasoning: tokens.reasoning,
        cache: { read: tokens.cache.read, write: tokens.cache.write },
      },
      ...(cost === undefined ? {} : { cost }),
      costAvailable: cost !== undefined,
      updatedAt: new Date().toISOString(),
    });
  }

  /** Current tracked usage for a session; undefined when untracked. */
  usageFor(sessionID: string): SessionUsage | undefined {
    const record = this.sessions.get(sessionID);
    if (record === undefined) return undefined;
    return {
      tokens: record.tokens,
      ...(record.cost === undefined ? {} : { cost: record.cost }),
      costAvailable: record.costAvailable,
    };
  }

  /** Tracked session count (introspection for tests). */
  get size(): number {
    return this.sessions.size;
  }
}

/**
 * Resolve the configured quota-warning threshold (F7-MP-07c): a finite
 * non-negative number, else undefined (no threshold configured means NO
 * warning fires — documented, never a default).
 */
export function resolveUsageWarnPercent(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

/**
 * Resolve the configured cost ceiling (F7-MP-08/BQ3): a finite
 * non-negative USD number, else undefined (no ceiling means no check).
 */
export function resolveCostCeilingUsd(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

/**
 * Validate the provider usage payload (the NAS-probe verified surface:
 * tokens {input, output, reasoning, cache:{read, write}} plus cost). Only
 * finite numbers count — a malformed payload is ignored, never zero-filled
 * (zero-filling would fabricate a signal). Cost is present-or-absent: a
 * present number (including 0) is the provider's signal; an absent cost is
 * "cost unavailable".
 */
function parseUsagePayload(
  data: Record<string, unknown>,
): { tokens: SessionUsageTokens; cost?: number } | undefined {
  const raw = data["tokens"];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const tokens = raw as Record<string, unknown>;
  const finite = (value: unknown): number | undefined =>
    typeof value === "number" && Number.isFinite(value) ? value : undefined;
  const input = finite(tokens["input"]);
  const output = finite(tokens["output"]);
  const reasoning = finite(tokens["reasoning"]);
  const cacheRaw = tokens["cache"];
  const cache =
    typeof cacheRaw === "object" && cacheRaw !== null && !Array.isArray(cacheRaw)
      ? (cacheRaw as Record<string, unknown>)
      : undefined;
  const read = cache === undefined ? undefined : finite(cache["read"]);
  const write = cache === undefined ? undefined : finite(cache["write"]);
  if (
    input === undefined ||
    output === undefined ||
    reasoning === undefined ||
    read === undefined ||
    write === undefined
  ) {
    return undefined;
  }
  const cost = finite(data["cost"]);
  return {
    tokens: { input, output, reasoning, cache: { read, write } },
    ...(cost === undefined ? {} : { cost }),
  };
}

/**
 * F7 usage tracking (dispatch-cy0 piece 3, F7-MP-07a/08): record the
 * provider usage signal per session, then disclose-and-escalate a
 * cost-ceiling breach the FIRST time the tracked cost exceeds the
 * configured ceiling (edge-triggered — the log line is the escalation).
 * Never throws; malformed payloads log usage.ignored and skip.
 */
function handleUsageEvent(
  data: Record<string, unknown>,
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  try {
    const store = services?.usage;
    if (store === undefined) {
      log("host.capability.missing", { capability: "usage" });
      return;
    }
    const sessionID = stringData(data, "sessionID", "sessionId");
    if (sessionID === undefined) {
      log("usage.ignored", { reason: "USAGE-NO-SESSION-ID" });
      return;
    }
    const parsed = parseUsagePayload(data);
    if (parsed === undefined) {
      log("usage.ignored", { sessionID, reason: "USAGE-MALFORMED" });
      return;
    }
    const ceiling = resolveCostCeilingUsd(services?.costCeilingUsd);
    const previous = store.usageFor(sessionID);
    const previouslyBreached =
      checkCostCeiling(previous?.cost, previous?.costAvailable ?? false, ceiling) !== null;
    store.recordUsage(sessionID, parsed.tokens, parsed.cost);
    const breach = checkCostCeiling(parsed.cost, parsed.cost !== undefined, ceiling);
    if (breach !== null && !previouslyBreached) {
      log("usage.ceiling-breached", { sessionID, cost: breach.cost, ceiling: breach.ceiling });
    }
  } catch {
    /* never throw from the plugin */
  }
}

/**
 * Read the cached provider quota snapshot at assembly time (no timers).
 * An absent capability, a throwing capability, or a snapshot without a
 * finite percent all read as "no provider signal" — never fabricated.
 */
function readQuotaPercent(
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): number | undefined {
  const limits = services?.usageLimits;
  if (typeof limits !== "function") return undefined;
  try {
    const snapshot = limits();
    const percent = snapshot?.goMonthlyPercent;
    return typeof percent === "number" && Number.isFinite(percent) ? percent : undefined;
  } catch (err) {
    log("usage.limits.unresolved", { reason: err instanceof Error ? err.message : String(err) });
    return undefined;
  }
}

/**
 * Assemble the F7 disclosure for the current session (dispatch-cy0 piece
 * 3): tracked usage when present, the provider-signaled threshold warning
 * when a configured threshold is crossed, the ceiling-breach flag when a
 * configured ceiling is exceeded. Returns undefined when nothing is
 * tracked and nothing fires — the renderers disclose that absence.
 */
function assembleUsageDisclosure(
  sessionID: string | undefined,
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): SessionUsageDisclosure | undefined {
  const usage = sessionID === undefined ? undefined : services?.usage?.usageFor(sessionID);
  const warning = evaluateQuotaWarning(
    readQuotaPercent(services, log),
    resolveUsageWarnPercent(services?.usageWarnPercent),
  );
  const breach = checkCostCeiling(
    usage?.cost,
    usage?.costAvailable ?? false,
    resolveCostCeilingUsd(services?.costCeilingUsd),
  );
  if (usage === undefined && warning === null && breach === null) return undefined;
  return {
    ...(usage === undefined ? {} : { usage }),
    quotaWarning: warning,
    ceilingBreach: breach,
  };
}

/**
 * F7 trigger-detection wiring (dispatch-cy0 piece 2 — the Nas-probe signal
 * mapping, verified 2026-12-06). The durable `session.execution.failed`
 * event carries `{sessionID, error: StructuredError}`; the error type maps
 * to a trigger class via mapErrorTypeToTrigger. PRIMARY crashes log
 * `model.unavailable` for the dispatcher (the manual backup decision —
 * detection never auto-dispatches). BACKUP crashes feed the
 * dual-unavailable detector (noteBackupCrash); an `unclassified` signal
 * never auto-escalates — the crash still records via the ordinary path.
 * The `at` stamps the escalation park (tool-layer ISO pattern). Never
 * throws.
 */
function handleExecutionFailed(
  data: Record<string, unknown>,
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  try {
    const delegation = services?.delegation;
    if (delegation === undefined) {
      log("host.capability.missing", { capability: "delegation" });
      return;
    }
    const childSessionID = stringData(data, "sessionID", "sessionId");
    if (childSessionID === undefined) {
      log("delegation.child.unknown", {
        type: "session.execution.failed",
        reason: "DELEG-NO-CHILD-ID",
      });
      return;
    }
    const intent = delegation.getIntentByChild(childSessionID);
    if (intent === undefined) {
      log("delegation.child.unknown", {
        type: "session.execution.failed",
        sessionID: childSessionID,
      });
      return;
    }
    const rawError = data["error"];
    const errorType =
      typeof rawError === "object" && rawError !== null
        ? (rawError as Record<string, unknown>)["type"]
        : undefined;
    // An unknown/missing error type classifies unclassified: no automatic
    // backup from an unknown signal (recorded decision — the dispatcher
    // decides manually).
    const signal =
      typeof errorType === "string" && errorType.length > 0 ? errorType : "unknown";
    const triggerClass = mapErrorTypeToTrigger(signal);
    // Piece-2 review rider b: the adapter-owned preset is validated at
    // the binding (the setup logs a malformed value once) — the tool
    // layer re-resolves defensively via resolveModelPreset.
    const preset = resolveModelPreset(services?.modelPreset);
    const model =
      intent.envelope.model ??
      (preset === "none" ? undefined : MODEL_PRESETS[preset].assignment[intent.seat]);
    // Advisory outcome first (same as the generic path: stale across
    // rounds, never a completion signal).
    delegation.noteOutcomeByChild(childSessionID, "failed");
    const unavailable = {
      delegationId: intent.delegationId,
      seat: intent.seat,
      ...(model === undefined ? {} : { model }),
      signal,
      triggerClass,
    };
    if (intent.backup === undefined) {
      // PRIMARY crash: surface only. The dispatcher issues the backup
      // carrier manually (F7-MP-06); detection never auto-dispatches.
      const marked = delegation.noteCrashByChild(childSessionID, "failed");
      log("model.unavailable", unavailable);
      log("delegation.child.crashed", {
        delegationId: intent.delegationId,
        childSessionID,
        outcome: "failed",
        ...marked,
      });
      return;
    }
    // BACKUP crash: the intent carries its substitution provenance.
    log("model.unavailable", unavailable);
    if (triggerClass === "unclassified") {
      const marked = delegation.noteCrashByChild(childSessionID, "failed");
      log("delegation.child.crashed", {
        delegationId: intent.delegationId,
        childSessionID,
        outcome: "failed",
        triggerClass,
        ...marked,
      });
      return;
    }
    const verdict = delegation.noteBackupCrash(
      intent.delegationId,
      triggerClass,
      services?.sdd,
      new Date().toISOString(),
    );
    log("delegation.backup.crashed", {
      delegationId: intent.delegationId,
      childSessionID,
      signal,
      triggerClass,
      ...verdict,
    });
  } catch {
    /* never throw from the plugin */
  }
}

async function handleHostSessionEvent(
  event: HostSessionEvent,
  services: DispatchServiceBindings | undefined,
  ctx: DispatchHostContext,
  log: (kind: string, data: Record<string, unknown>) => void,
): Promise<void> {
  try {
    if (event.type === "session.created") {
      await runSessionBootstrap(event.data ?? {}, ctx, log);
    }
    // F7 usage signals (dispatch-cy0 piece 3): tracked independent of
    // the delegation lifecycle — no intent lookup, no getSession consult.
    if (event.type === "session.usage.updated" || event.type === "session.usage.recorded") {
      handleUsageEvent(event.data ?? {}, services, log);
      return;
    }
    const delegation = services?.delegation;
    if (delegation === undefined) {
      log("host.capability.missing", { capability: "delegation" });
      return;
    }
    // execution.failed carries the provider StructuredError — the
    // detection branch above owns it, then returns (the generic outcome
    // path below stays for status/idle/succeeded/interrupted events).
    if (event.type === "session.execution.failed") {
      handleExecutionFailed(event.data ?? {}, services, log);
      return;
    }
    const data = event.data ?? {};
    if (event.type === "session.created") {
      const childSessionID = stringData(data, "sessionID", "sessionId");
      const parentSessionID = stringData(data, "parentID", "parentId");
      const agent = data["agent"];
      if (childSessionID === undefined || parentSessionID === undefined || !isDispatchSeat(agent)) {
        log("delegation.created.ignored", {
          hasChild: childSessionID !== undefined,
          hasParent: parentSessionID !== undefined,
          agent: typeof agent === "string" ? agent : typeof agent,
        });
        return;
      }
      const already = delegation.getIntentByChild(childSessionID);
      if (already !== undefined) {
        log("delegation.created.known", {
          delegationId: already.delegationId,
          parentSessionID,
          seat: agent,
          childSessionID,
        });
        return;
      }
      const pending = delegation.findOldestPending(parentSessionID, agent);
      if (pending === undefined) {
        log("delegation.created.unmatched", {
          parentSessionID,
          seat: agent,
          childSessionID,
        });
        return;
      }
      const linked = delegation.linkChild(pending.delegationId, childSessionID);
      log("delegation.created.linked", {
        delegationId: pending.delegationId,
        parentSessionID,
        seat: agent,
        childSessionID,
        ...linked,
      });
      return;
    }
    const childSessionID = stringData(data, "sessionID", "sessionId");
    if (childSessionID === undefined) {
      log("delegation.child.unknown", { type: event.type, reason: "DELEG-NO-CHILD-ID" });
      return;
    }
    const intent = delegation.getIntentByChild(childSessionID);
    if (intent === undefined) {
      log("delegation.child.unknown", { type: event.type, sessionID: childSessionID });
      return;
    }
    if (typeof ctx.getSession !== "function") {
      log("host.capability.missing", { capability: "getSession" });
      return;
    }
    let info: HostSessionInfo | undefined;
    try {
      info = await ctx.getSession({ sessionID: childSessionID });
    } catch (err) {
      log("delegation.session.unresolved", {
        childSessionID,
        reason: err instanceof Error ? err.message : String(err),
      });
      return;
    }
    if (info === undefined) {
      log("delegation.session.unresolved", { childSessionID });
      return;
    }
    // Advisory outcome first (stale across rounds: never a completion signal).
    if (info.outcome === "succeeded" || info.outcome === "failed" || info.outcome === "interrupted") {
      delegation.noteOutcomeByChild(childSessionID, info.outcome);
    }
    if (info.outcome === "failed" || info.outcome === "interrupted") {
      const crashed = delegation.noteCrashByChild(childSessionID, info.outcome);
      log("delegation.child.crashed", {
        delegationId: intent.delegationId,
        childSessionID,
        outcome: info.outcome,
        ...crashed,
      });
    } else {
      // Idle, status, or succeeded-outcome events: round count only, never
      // completion. Completion is an explicit dispatcher checkpoint (the
      // `complete` tool) after the final report — 2.3.0 exposes no
      // final-round plugin signal, and `Session.Info.outcome` persists from
      // the last completed execution, so inferring completion from it
      // would end a multi-round child on round 1.
      const round = delegation.recordRound(intent.delegationId);
      log("delegation.child.round", {
        delegationId: intent.delegationId,
        childSessionID,
        ...(info.outcome === undefined ? {} : { outcome: info.outcome }),
        ...round,
      });
    }
  } catch {
    /* never throw from the plugin */
  }
}

/**
 * Log the live consult routing for a delegate call (dispatch-9hw mimic
 * upgrade). Mirrors the delegate tool's pre-registration gates on the
 * same input — caller, combo carriers, envelope ids, duplicate, park,
 * unbound registry — so a refused registration never logs. Block-built
 * consults log the routing line; upgraded mimics log the upgrade line
 * first, then the routing line; a marker without detectable paths logs
 * the incomplete disclosure (the delegation proceeds plain). Never
 * throws; log-only, never affects registration.
 */
function handleVisionDelegateBefore(
  input: Record<string, unknown>,
  services: DispatchServiceBindings | undefined,
  log: (kind: string, data: Record<string, unknown>) => void,
): void {
  try {
    if (services?.delegation === undefined) return;
    const seat = input["seat"];
    const taskContent = input["taskContent"];
    if (seat !== "seeker") return;
    if (typeof taskContent !== "string" || taskContent.length === 0) return;
    const delegationId = typeof input["delegationId"] === "string" ? input["delegationId"] : "";
    const taskId = typeof input["taskId"] === "string" ? input["taskId"] : "";
    if (delegationId.length === 0 || taskId.length === 0) return;
    // FIX GAP 2: validateEnvelope refuses an empty lineageId
    // (DELEG-BAD-ENVELOPE) — the mirror stays silent too.
    if (typeof input["lineageId"] !== "string" || input["lineageId"].length === 0) return;
    // Combo carriers refuse at the tool (never a silent consult).
    if (input["backup"] !== undefined || input["repair"] !== undefined) return;
    // Mirror the tool's never-silent refusals (a refused registration
    // must not log): a malformed approvedLookups carrier, and a
    // present-but-non-object consult carrier (which the tool refuses
    // before any consult logic — never silently dropped into the mimic
    // arm on the raw envelope).
    const rawApprovals = input["approvedLookups"];
    if (
      rawApprovals !== undefined &&
      (!Array.isArray(rawApprovals) || rawApprovals.some((item) => typeof item !== "string"))
    ) {
      return;
    }
    const consultCarrier = input["consult"];
    if (consultCarrier !== undefined && (typeof consultCarrier !== "object" || consultCarrier === null || Array.isArray(consultCarrier))) {
      return;
    }
    // The envelope must validate (the tool refuses otherwise).
    if (typeof input["specRevision"] !== "string" || input["specRevision"].length === 0) return;
    if (typeof input["returnContract"] !== "string" || input["returnContract"].length === 0) return;
    if (input["issuedBy"] !== "dispatcher") return;
    if (services.delegation.getIntent(delegationId) !== undefined) return;
    if (services.sdd !== undefined && services.sdd.isBranchParked(`seeker/${taskId}`)) return;
    // FIX GAP 1: the mirror replicates the tool's VL-10 runtime gate
    // (the one pre-registration refusal the gate list predates). A
    // no-eyes consult logs the park disclosure — matching the tool's
    // park — never a charged consult. Same gate, same sources
    // (visionConsultGateFor); the audit trail shows the refusal + the
    // park, not silence and not a charged consult.
    const branch = `seeker/${taskId}`;
    const mirrorGateNoEyes = (): boolean => {
      const gate = visionConsultGateFor(services);
      if (
        resolveVisionRuntime({
          dispatcherCapable: gate.dispatcherCapable,
          seekerModel: gate.seekerModel,
          flags: gate.flags,
        }).availability === "proceed"
      ) {
        return false;
      }
      log("vision.park", { branch, disclosure: NO_EYES_DISCLOSURE });
      return true;
    };
    // Block-built consult: validate like the tool, then rebuild the draft
    // for the log.
    const consultRaw = input["consult"];
    const consultInput =
      typeof consultRaw === "object" && consultRaw !== null && !Array.isArray(consultRaw)
        ? (consultRaw as Record<string, unknown>)
        : undefined;
    if (consultInput !== undefined) {
      const paths = consultInput["imagePaths"];
      const ask = consultInput["ask"];
      if (
        Array.isArray(paths) &&
        paths.length > 0 &&
        paths.every((p): p is string => typeof p === "string" && p.length > 0) &&
        typeof ask === "string" &&
        ask.trim().length > 0
      ) {
        if (mirrorGateNoEyes()) return;
        const draft = visionConsultDelegationDraft(paths as string[], ask);
        log("vision.consult", {
          images: paths.length,
          path: "seeker-consult",
          charged: visionChargeLabel("seeker-consult"),
          seat: "seeker",
          artifacts: [...draft.artifacts],
          brief: draft.taskContent,
          returnContract: draft.returnContract,
          verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
        });
      }
      return;
    }
    // Mimic upgrade: the marker without the consult contract.
    if (!isVisionMimicEnvelope({ seat, taskContent, returnContract: input["returnContract"] })) {
      return;
    }
    const detectedPaths = extractVisionImagePaths(taskContent);
    if (detectedPaths.length === 0) {
      log("vision.consult.upgrade-incomplete", {
        delegationId,
        disclosure:
          "consult intent recognized (marker without the consult block) but no image paths detectable — proceeding as a plain delegation; never fabricated (F17-VL-04)",
      });
      return;
    }
    if (mirrorGateNoEyes()) return;
    const draft = visionConsultDelegationDraft(detectedPaths, taskContent);
    log("vision.consult.upgraded", {
      delegationId,
      detectedPaths: [...detectedPaths],
      askLength: taskContent.length,
    });
    log("vision.consult", {
      images: detectedPaths.length,
      path: "seeker-consult",
      charged: visionChargeLabel("seeker-consult"),
      seat: "seeker",
      artifacts: [...draft.artifacts],
      brief: draft.taskContent,
      returnContract: draft.returnContract,
      verdictWeight: VISION_DESCRIPTION_VERDICT_WEIGHT,
    });
  } catch {
    /* never throw from the plugin */
  }
}

/**
 * Resolve the live consult gate (F17-VL-10, accumulated review): the
 * serving capability for delegate-tool consults — merged flags table,
 * preset dispatcher capability, serving seeker model. Single
 * definition shared by the tool wiring (dispatchToolServices) and the
 * before-hook mirror, so the two can never disagree on what "eyes"
 * means. Unconfigured (no preset assignments under `none`) reads as
 * no known-capable seat (fail-closed).
 */
function visionConsultGateFor(services: DispatchServiceBindings | undefined): VisionConsultGate {
  const preset = resolveModelPreset(services?.modelPreset);
  const flags = resolveVisionModelFlags(services?.visionModelFlags);
  const assignments = preset === "none" ? undefined : MODEL_PRESETS[preset].assignment;
  return {
    flags,
    dispatcherCapable:
      assignments !== undefined ? seatVisionCapable("dispatcher", assignments, flags) : false,
    seekerModel: assignments?.seeker ?? "",
  };
}

function dispatchToolServices(services: DispatchServiceBindings | undefined): DispatchToolServices {
  // F1: every binding reaches the tools — including sdd. Without it,
  // dispatch_sdd executes unbound (every op SDD-UNBOUND) and the
  // delegate park gate never fires.
  // F7 (dispatch-cy0 piece 2): the backup carrier reads the preset backup
  // tables plus the bound notice log — without the log every backup
  // dispatch refuses (never silent). The adapter owns both bindings (and
  // persists the log); absent, the preset reads `personal` (pi-delegate
  // precedent) and a live-only log spins up.
  // F17-VL-10 (dispatch-9hw accumulated review): the live consult gate
  // for the delegate tool's consult block + mimic upgrade — the SAME
  // runtime availability the synthetic path checks (the serving seeker
  // model through the merged flags table). Computed once here from the
  // preset assignments + merged flags (the same sources as the
  // vision.pin derivation); absent assignments read as no known-capable
  // seat (fail-closed: the tool parks + refuses). The gate composition
  // recorded: {merged flags, preset dispatcher capability, serving
  // seeker model string} — the tool runs resolveVisionRuntime on it.
  const visionConsultGate: VisionConsultGate = visionConsultGateFor(services);
  return {
    delegation: services?.delegation,
    grants: services?.grants,
    beads: services?.beads,
    council: services?.council,
    sdd: services?.sdd,
    beadsRuntime: services?.beadsRuntime,
    modelPreset: resolveModelPreset(services?.modelPreset),
    backupNotices: services?.backupNotices ?? new MemoryBackupNoticeLog(),
    vision: services?.vision,
    visionConsultGate,
    skills: services?.skills,
    memory: services?.memory,
    vaultPaths: services?.vaultPaths,
    verifier: services?.verifier,
    disclose: services?.disclose,
    retrieval: services?.retrieval,
  };
}

/**
 * Wire the Dispatch V2 plugin onto a host context. Shell/permission hook
 * failures are recorded to the decision log, never propagated (RUN5A4:
 * a throwing plugin is dropped with a WARN, so fail-logged, not fail-loud).
 * The `tool.execute.before` scope check is the deliberate exception: an
 * out-of-scope tool input THROWS G3-SCOPE-BLOCK (fail-closed
 * defense-in-depth per the F2 design), so a denied tool call surfaces as
 * a thrown block, not a log line.
 */
/**
 * dispatch-sk9 Stage C (F6-PD-09): host platform → the kernel OS class. The
 * pivot drops Windows hosts to "other" (refused without the experiment
 * override flag, never proceeding banner-free); an empty/unreadable platform
 * reads as "uncertain" (the STRICTER branch — refuse). Every other
 * classified host is "other" (refused without the override flag).
 */
export function mapNodePlatform(platform: string): OsFamily {
  if (platform === "darwin") return "macos";
  if (platform === "linux") return "linux";
  if (platform.length === 0) return "uncertain";
  return "other";
}

export interface PrereqWiringInput {
  platform: string;
  nodeVersion: string | null;
  overrideFlag: boolean;
  degradedBanner?: string | undefined;
}

export interface PrereqWiring {
  os: OsFamily;
  outcome: OsOutcome;
}

/**
 * dispatch-sk9 Stage C (F6-PD-09/10): the setup's prerequisite gate. The
 * setup itself IS the manifest check — prereqsOk reads true and the kernel
 * classifyOs decides on the OS class + the live Node version vs NODE_FLOOR
 * (the kernel's compareVersions, live). The kernel's reason/disclosure
 * surface VERBATIM in update.prereq (contract 3 — no paraphrase); the banner
 * rides the same line at setup (runtime) and never waives fixed integrity
 * (the update path still runs fully on proceed-banner).
 */
export function resolvePrereqForSetup(input: PrereqWiringInput): PrereqWiring {
  const os = mapNodePlatform(input.platform);
  const outcome = classifyOs({
    os,
    nodeVersion: input.nodeVersion,
    overrideFlag: input.overrideFlag,
    prereqsOk: true,
    ...(input.degradedBanner !== undefined ? { degradedBanner: input.degradedBanner } : {}),
  });
  return { os, outcome };
}

/**
 * dispatch-sk9 Stage C: the BQ8 health-signal resolution. The adapter binds
 * a callback (setup success/failure — the REAL signal); tests bind plain
 * booleans. A throwing probe falls back to the structural check (undefined —
 * runStartupUpdateIO probes deps/).
 */
export function resolveUpdateHealthy(value: boolean | (() => boolean) | undefined): boolean | undefined {
  if (typeof value === "function") {
    try {
      return value();
    } catch {
      return undefined;
    }
  }
  return value;
}

export async function setupDispatchPlugin(
  ctx: DispatchHostContext,
  registry: GrantRegistry,
  workspaceRoot: string,
  services?: DispatchServiceBindings,
): Promise<void> {
  const log = (kind: string, data: Record<string, unknown>): void => {
    try {
      ctx.appendDecisionLog(JSON.stringify({ t: new Date().toISOString(), kind, data }));
    } catch {
      /* log failure is itself evidence; never throw from the plugin */
    }
  };

  log("setup", { version: ctx.appVersion, seats: DISPATCH_SEATS.map((s) => s.id) });

  // Piece-2 review rider b: the adapter-owned preset is untrusted input —
  // validate once at the binding; a malformed value reads as the personal
  // default with the downgrade logged (never a silent swallow).
  if (services?.modelPreset !== undefined && !isModelPresetId(services.modelPreset)) {
    log("model.preset.invalid", { received: services.modelPreset, resolved: "personal" });
  }

  // F17-VL-03 Stage A (dispatch-9hw): derive the Dispatcher/Seeker vision
  // booleans from the active preset assignments (the F7 hmq model fields)
  // through the PIN-RECORD flags table (the user override wins), then
  // assert the pin (≥1 of Dispatcher/Seeker vision-capable). Fail-logged,
  // never throwing: a violation logs vision.pin.refused (the lane-refusal
  // posture) with disclosure; exactly-one-capable logs the both-preferred
  // note. A malformed override entry is SKIPPED (the table stands) with the
  // skip disclosed as vision.pin.override-invalid (a posture line, never the
  // raw JS error); the pin still asserts from the table. A malformed
  // WHOLE value (non-object at runtime) falls back to the table silently
  // no longer — Stage B discloses it as override-invalid too (the
  // per-entry skips stay). Under `none` (no assignments) the pin is
  // unverified — logged as skipped, never asserted.
  try {
    const visionPreset = resolveModelPreset(services?.modelPreset);
    const rawVisionOverrides = services?.visionModelFlags;
    if (
      rawVisionOverrides !== undefined &&
      (rawVisionOverrides === null ||
        typeof rawVisionOverrides !== "object" ||
        Array.isArray(rawVisionOverrides))
    ) {
      log("vision.pin.override-invalid", {
        key: "(whole-value)",
        reason: "vision override value malformed; table stands (F17-VL-03)",
      });
    } else if (rawVisionOverrides !== null && typeof rawVisionOverrides === "object") {
      for (const [model, override] of Object.entries(rawVisionOverrides)) {
        const candidate = override as unknown;
        const malformed =
          candidate === null ||
          typeof candidate !== "object" ||
          Array.isArray(candidate) ||
          ((candidate as VisionModelFlagOverride).visionCapable !== undefined &&
            typeof (candidate as VisionModelFlagOverride).visionCapable !== "boolean") ||
          ((candidate as VisionModelFlagOverride).verified !== undefined &&
            typeof (candidate as VisionModelFlagOverride).verified !== "boolean");
        if (malformed) {
          log("vision.pin.override-invalid", {
            key: model,
            reason: `vision override entry for "${model}" malformed; table stands (F17-VL-03)`,
          });
        }
      }
    }
    const visionFlags = resolveVisionModelFlags(rawVisionOverrides);
    if (visionPreset === "none") {
      log("vision.pin.skipped", {
        reason: "VISION-PIN-UNPINNED: no preset assignments under `none` (F7-MP-10); lane capability unverified, never asserted",
      });
    } else {
      const visionAssignments = MODEL_PRESETS[visionPreset].assignment;
      const dispatcherCapable = seatVisionCapable("dispatcher", visionAssignments, visionFlags);
      const seekerCapable = seatVisionCapable("seeker", visionAssignments, visionFlags);
      try {
        assertVisionPin(dispatcherCapable, seekerCapable);
        log("vision.pin.ok", { preset: visionPreset, dispatcherCapable, seekerCapable });
      } catch (err) {
        log("vision.pin.refused", {
          preset: visionPreset,
          dispatcherCapable,
          seekerCapable,
          reason: err instanceof Error ? err.message : String(err),
        });
      }
      const visionNote = visionPinDisclosure(dispatcherCapable, seekerCapable);
      if (visionNote !== null) log("vision.pin.single", { preset: visionPreset, disclosure: visionNote });
    }
  } catch (err) {
    log("vision.pin.refused", { reason: err instanceof Error ? err.message : String(err) });
  }

  // Piece 3: the usage store is plugin-owned memory — normalize once per
  // setup so every handler shares one map (absent spins a live-only one,
  // same pattern as the backup notice log).
  // Stage B: the vault default is the workspace root (the adapter overrides
  // with the host project directory when it differs).
  const withUsage: DispatchServiceBindings | undefined =
    services === undefined || services.usage !== undefined
      ? services
      : { ...services, usage: new SessionUsageStore() };
  const withLaneRetries: DispatchServiceBindings | undefined =
    withUsage === undefined || withUsage.visionLaneRetries !== undefined
      ? withUsage
      : { ...withUsage, visionLaneRetries: new MemoryLaneRetryLedger() };
  const withVision: DispatchServiceBindings | undefined =
    withLaneRetries === undefined || withLaneRetries.vision !== undefined
      ? withLaneRetries
      : { ...withLaneRetries, vision: new VisionRegistry() };
  const bound: DispatchServiceBindings | undefined =
    withVision === undefined || withVision.vaultPaths !== undefined
      ? withVision
      : { ...withVision, vaultPaths: { projectDir: workspaceRoot } };

  // F12-WC-01 posture-A setup assertion (dispatch-u2c Stage A): read the
  // standing Magic config through the dist's own path resolution and verify
  // the posture — compaction off + historian disabled = CONFIRMED
  // (verified:true); a mismatch or an unreadable config still ASSERTS
  // posture-A fail-safe with the mismatch DISCLOSED (never silently accepted).
  try {
    const magicBase =
      bound?.magicConfig?.configBase ??
      resolveMagicUserConfigBase(bound?.magicConfig?.env ?? process.env);
    const magicLoad = loadMagicUserConfig(magicBase);
    const postureEvidence =
      magicLoad.status === "parsed" ? postureEvidenceFromConfig(magicLoad.parsed) : null;
    const postureAssertion = assertPostureA(
      postureEvidence,
      magicLoad.status === "parsed" ? null : magicLoad,
    );
    // Magic availability evidence: a successfully read config means the Magic
    // user config exists (available); a read failure means availability is
    // unproven (unavailable) — indistinguishable is not an option in the log.
    const magicAvailable = magicLoad.status === "parsed";
    // Threshold-verification chain (the RUN12A record): a compaction-off (or
    // unreadable) config means Magic auto-compaction cannot fire at
    // threshold — injected as not-observed, which maps to failed and resolves
    // to posture-A. Under posture-A that failed verification is the EXPECTED
    // steady state, not a new finding.
    const postureVerification = verifyMagicAutoCompaction({ firedAtThreshold: false });
    const postureResolved = resolvePosture(magicAvailable, postureVerification);
    log("context.posture", {
      posture: postureAssertion.posture,
      hostCompaction: postureAssertion.hostCompaction,
      magicCompaction: postureAssertion.magicCompaction,
      verified: postureAssertion.verified,
      observed: postureAssertion.observed,
      disclosure: postureAssertion.disclosure,
      magicAvailable,
      verification: postureVerification.status,
      resolvedPosture: postureResolved.posture,
    });
    if (!postureAssertion.verified) {
      log("context.posture.mismatch", {
        observed: postureAssertion.observed,
        configStatus: magicLoad.status,
        ...(magicLoad.status === "parsed" ? { configPath: magicLoad.path } : {}),
        ...(magicLoad.status === "unparseable" ? { reason: magicLoad.reason } : {}),
        ...(magicLoad.status === "absent" ? { searched: magicLoad.searched } : {}),
        disclosure: postureAssertion.disclosure,
      });
    }
  } catch (err) {
    log("context.posture.refused", { reason: err instanceof Error ? err.message : String(err) });
  }

  // Retrieval runtime (Stage B + revision): plugin-owned ledger memory
  // (the SessionUsageStore precedent) — the adapter may bind its own
  // ledger via services.retrieval; absent a live-only ledger applies.
  // Caps default to {} (uncapped, absence disclosed per WR-04). The SAME
  // ledger instance backs the dispatch_retrieve execute and the after-hook
  // (one memory).
  const retrievalLedger = bound?.retrieval?.ledger ?? createQuotaLedger();
  const retrievalCaps = bound?.retrieval?.caps ?? {};
  const retrievalServices: RetrievalRuntimeBindings = {
    ...bound?.retrieval,
    ledger: retrievalLedger,
    caps: retrievalCaps,
  };
  if (typeof ctx.registerTools === "function") {
    try {
      let toolIds: string[] = [];
      await ctx.registerTools((editor) => {
        // Never-silent disclosure sink (Stage B): the adapter's own sink
        // wins; absent the decision log carries memory.disclosure lines.
        const disclose =
          bound?.disclose ??
          ((line: string): void => {
            log("memory.disclosure", { line });
          });
        toolIds = registerDispatchTools(editor, {
          ...dispatchToolServices({ ...bound, retrieval: retrievalServices }),
          disclose,
        });
      });
      log("tools.registered", { tools: toolIds });
    } catch (err) {
      log("tools.register.refused", { reason: err instanceof Error ? err.message : String(err) });
    }
  } else {
    log("host.capability.missing", { capability: "registerTools" });
  }

  // dispatch-2gy design D: per-session scope-base cache (fail-closed).
  // The permission gate seeds/refreshes the entry from getSession; the
  // sync before-hook reads it only (never awaits). Unknown/pending denies.
  const sessionScopeBases = new Map<string, { base: string; agent?: string }>();

  function sessionBaseFromInfo(info: unknown): string | undefined {
    if (info === null || typeof info !== "object") return undefined;
    const mapped = (info as HostSessionInfo).projectDirectory;
    if (typeof mapped === "string" && mapped.length > 0 && path.isAbsolute(mapped)) {
      return mapped;
    }
    const location = (info as unknown as { location?: unknown }).location;
    if (typeof location === "object" && location !== null) {
      const dir = (location as { directory?: unknown }).directory;
      if (typeof dir === "string" && dir.length > 0 && path.isAbsolute(dir)) {
        return dir;
      }
    }
    return undefined;
  }

  function isSessionMoveTool(tool: unknown): boolean {
    return tool === "session_move" || tool === "opencode_session_move" || tool === "session.move";
  }

  async function refreshSessionScopeBase(
    targetCtx: DispatchHostContext,
    sessionID: string,
    targetLog: (kind: string, data: Record<string, unknown>) => void,
    eventAgent?: string,
  ): Promise<void> {
    if (typeof targetCtx.getSession !== "function") return;
    try {
      const info = await targetCtx.getSession({ sessionID });
      const base = sessionBaseFromInfo(info);
      const infoAgent =
        info !== null &&
        typeof info === "object" &&
        typeof (info as HostSessionInfo).agent === "string"
          ? (info as HostSessionInfo).agent
          : undefined;
      // The created event carries data.agent — seed it when getSession info
      // lacks one. Closes the nested-move edge where a specialist's nested
      // call carries neither event.agent on the move nor agent in the
      // getSession info.
      const agent = infoAgent ?? (typeof eventAgent === "string" && eventAgent.length > 0 ? eventAgent : undefined);
      if (base !== undefined) {
        sessionScopeBases.set(sessionID, agent !== undefined ? { base, agent } : { base });
        targetLog("scope.base.set", { sessionID });
      } else {
        sessionScopeBases.delete(sessionID);
        targetLog("scope.base.cleared", { sessionID, reason: "base-unknown" });
      }
    } catch {
      sessionScopeBases.delete(sessionID);
      targetLog("scope.base.cleared", { sessionID, reason: "lookup-failed" });
    }
  }

  await ctx.onShellCreateBefore((event) => {
    try {
      const removed = scrubShellEnv(event);
      log("shell.create.before.scrub", { removed });
    } catch {
      /* never throw from the plugin */
    }
  });
  log("shell.hook.registered", { hook: "create.before" });

  await ctx.onPermissionEvaluate(async (event) => {
    try {
      const { decision, projectDirectory } = await decidePermission(
        event,
        registry,
        workspaceRoot,
        ctx.getSession,
      );
      if (
        typeof projectDirectory === "string" &&
        projectDirectory.length > 0 &&
        path.isAbsolute(projectDirectory)
      ) {
        sessionScopeBases.set(event.sessionID, { base: projectDirectory, agent: event.agent });
        log("scope.base.set", { sessionID: event.sessionID });
      } else {
        sessionScopeBases.delete(event.sessionID);
        log("scope.base.cleared", { sessionID: event.sessionID, reason: "base-unknown" });
      }
      event.effect = decision.effect;
      if (decision.reason !== undefined) event.message = decision.reason;
      log("permission.evaluate", {
        action: event.action,
        effect: decision.effect,
        reason: decision.reason ?? null,
      });
    } catch {
      event.effect = "deny";
      event.message = "G3-GATE-ERROR";
    }
  });

  // dispatch-2gy design D: SYNC listener (never async — the adapter wrapper
  // drops the returned promise, so an async scope lookup would fail open).
  // Reads the cached per-session base only; unknown/pending denies
  // fail-closed (F2-PE-12). A session-move tool clears the entry first so
  // any tool in the relocation window sees unknown and denies.
  await ctx.onToolExecuteBefore((event) => {
    // Code Mode deny (dispatch-4yr, user-approved 2026-12-09): the RUN8C
    // evidence (nested calls skip permission.evaluate; fetch inside Code Mode
    // is invisible to any gate — obfuscation defeats code scanning) proved no
    // gate sees inside Code Mode, so all four Dispatch seats lose it: an
    // execute call from an absent/empty agent or any Dispatch seat throws
    // EXECUTE-DENIED. A named non-seat primary agent keeps Code Mode.
    if (
      event.tool === "execute" &&
      (typeof event.agent !== "string" ||
        event.agent.trim().length === 0 ||
        isDispatchSeat(event.agent.trim()))
    ) {
      log("tool.execute.before.deny", {
        tool: event.tool,
        reason: "EXECUTE-DENIED",
        agent: typeof event.agent === "string" ? event.agent : typeof event.agent,
      });
      throw new Error(
        `EXECUTE-DENIED: Code Mode "execute" is unavailable to Dispatch seats and identity-less callers (dispatch-4yr RUN8C; user-approved 2026-12-09)`,
      );
    }
    if (isSessionMoveTool(event.tool)) {
      // Move gate (identity-less callers deny): the nested-call edge (a
      // nested move whose event and session info both lack an agent passed
      // both gates — the seeker probe evidence) proved an absent agent must
      // deny. The gate rejects undefined/empty and non-dispatcher seats; a
      // named non-seat agent string passes. The dispatcher's own moves carry
      // the agent field (live-verified). Open identity-model question
      // non-seat caller — the gate checks the string, not its provenance.
      // dispatch-4yr: the resolved agent trims — a whitespace-only string
      // denies with the identity-less arm below (fail-closed).
      const resolvedAgent =
        typeof event.agent === "string" && event.agent.length > 0
          ? event.agent
          : typeof event.sessionID === "string"
            ? sessionScopeBases.get(event.sessionID)?.agent
            : undefined;
      const callerAgent = typeof resolvedAgent === "string" ? resolvedAgent.trim() : undefined;
      if (
        callerAgent === undefined ||
        callerAgent.length === 0 ||
        (isDispatchSeat(callerAgent) && callerAgent !== "dispatcher")
      ) {
        log("tool.execute.before.deny", {
          tool: event.tool,
          reason: "DISPATCH-CALLER-DENIED",
          agent: callerAgent,
        });
        throw new Error(
          `DISPATCH-CALLER-DENIED: tool "${event.tool}" is dispatcher-only`,
        );
      }
      if (typeof event.sessionID === "string") {
        sessionScopeBases.delete(event.sessionID);
        log("scope.base.cleared", { sessionID: event.sessionID, reason: "session-move" });
      }
    }
    const scopeBase = event.sessionID === undefined ? undefined : sessionScopeBases.get(event.sessionID)?.base;
    for (const resource of toolExecuteResources(event.input)) {
      if (scopeBase === undefined) {
        log("tool.execute.before.deny", { tool: event.tool, reason: "G3-SCOPE-BASE-UNKNOWN" });
        throw new Error(`G3-SCOPE-BLOCK: tool "${event.tool}" blocked (out-of-scope input)`);
      }
      if (isOutOfScope(resource, scopeBase)) {
        log("tool.execute.before.deny", { tool: event.tool, reason: "G3-SCOPE-BLOCK" });
        throw new Error(`G3-SCOPE-BLOCK: tool "${event.tool}" blocked (out-of-scope input)`);
      }
    }
    // Caller authority: mutating Dispatch tools are dispatcher-only.
    // A specialist (or absent) caller throws fail-closed; the tool
    // handlers repeat the check as content refusals (defense in depth).
    // `dispatch_status` stays read-only for every seat.
    if ((DISPATCH_MUTATING_TOOLS as readonly string[]).includes(event.tool)) {
      if (event.agent !== "dispatcher") {
        log("tool.execute.before.deny", {
          tool: event.tool,
          reason: "DISPATCH-CALLER-DENIED",
          agent: typeof event.agent === "string" ? event.agent : typeof event.agent,
        });
        throw new Error(
          `DISPATCH-CALLER-DENIED: tool "${event.tool}" is dispatcher-only`,
        );
      }
    }
    if (event.tool === DISPATCH_SUBAGENT_TOOL) {
      enforceSubagentIdentity(event, bound?.delegation, log);
    }
    // Retrieval per-seat gate (F10-WR-03/10/04, Stage B + dispatch-4yr revision): the
    // registry check gates entry (unregistered names pass as non-retrieval).
    // A registered tool whose op/lane fails to resolve parks fail-closed
    // (G1/WR-12 — never a silent pass). Identity first (dispatch-4yr): a
    // retrieval tool with an absent/empty agent throws RETRIEVAL-UNIDENTIFIED —
    // non-seat agents pass ungated, Dispatch seats gate below.
    // Dispatcher/Expert native fetch closes (dispatch-4yr, user-approved
    // 2026-12-09): the list-only shaping on the dispatch_retrieve path ENFORCES
    // the matrix in the tool's own execute, but the native websearch/webfetch
    // path CANNOT be mutated by the after-hook (void return — verified), so
    // dispatcher/expert fetch outside dispatch_retrieve throws
    // RETRIEVAL-LIST-ONLY here (list-only native fetch gate). Seeker stays
    // full; writer keeps the approved-only gate below.
    // BYOK tiers consume the two-gate here (FIX 4/G5): no live grant —
    // RETRIEVAL-NO-GRANT; grant without key — the call fails auth (the
    // failure records verbatim). Keyless lanes (native, donsetch adapter)
    // need no gate. Writer search/fetch calls require an approved lookup
    // (deploy gap fix, F10-WR-03): THREE sources in order — (a) the ACTIVE
    // delegation envelope's approvedLookups (per-delegation approval, the
    // primary source: resolved from the calling session via the child link,
    // else the parent+seat match), (b) the standing allowlist (user-level
    // approval), (c) the static bindings list (deploy-time default, usually
    // empty). ANY match approves. Unbound delegation (no registry, or the
    // writer's session holds no active intent — e.g. a direct writer
    // session) falls through to (b)/(c) only: no envelope, no
    // per-delegation approval. Recorded semantics, never silent.
    // Every seat's calls pass the read-only gate.
    if (isRetrievalTool(event.tool)) {
      const rawAgent = typeof event.agent === "string" ? event.agent : undefined;
      if (rawAgent === undefined || rawAgent.trim().length === 0) {
        log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-UNIDENTIFIED" });
        throw new Error(
          `RETRIEVAL-UNIDENTIFIED: retrieval call "${event.tool}" carries no agent — refused fail-closed (dispatch-4yr)`,
        );
      }
      const seatAgent = rawAgent.trim();
      if (!isDispatchSeat(seatAgent)) {
        // Non-seat agents pass: the retrieval gate binds Dispatch seats only.
      } else {
        const op = toolRetrievalOpFor(event.tool, event.input);
        const tier = resolveAfterTier(event.tool, event.input);
        if (op === null || tier === null) {
          log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-PARKED" });
          throw new Error(`RETRIEVAL-PARKED: retrieval call "${event.tool}" lane/op unresolvable — parked fail-closed (F10-WR-12)`);
        }
        if (TIER_REGISTRY[tier]?.byok === true) {
          const grants = bound?.retrieval?.grants ?? {};
          const grant = grants[tier];
          if (!isByokGrantLive(grant)) {
            log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-NO-GRANT" });
            throw new Error(`RETRIEVAL-NO-GRANT: BYOK tier "${tier}" has no live grant — the tier is disabled (F10-WR-04)`);
          }
          try {
            assertByokCallAuth(tier, grant, bound?.retrieval?.keyPresence?.[tier] === true);
          } catch (err) {
            log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-NO-KEY" });
            throw err;
          }
        }
        if (
          (seatAgent === "dispatcher" || seatAgent === "expert") &&
          event.tool !== "dispatch_retrieve" &&
          (op === "fetch" || (op as string) === "crawl")
        ) {
          log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-LIST-ONLY", agent: seatAgent });
          throw new Error(
            `RETRIEVAL-LIST-ONLY: retrieval call "${event.tool}" fetches outside dispatch_retrieve — ${seatAgent} native fetch is list-only; use dispatch_retrieve (dispatch-4yr; user-approved 2026-12-09)`,
          );
        }
        if (seatAgent === "writer" && (op === "search" || op === "fetch")) {
          try {
            const envelopeApprovals =
              bound?.delegation?.approvedLookupsForSession(event.sessionID, seatAgent) ?? [];
            assertWriterRetrievalCall(event.tool, event.input, {
              named: [...envelopeApprovals, ...(bound?.retrieval?.approvedLookups ?? [])],
              allowlist: bound?.retrieval?.standingAllowlist ?? [],
            });
          } catch (err) {
            log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-NOT-APPROVED" });
            throw err;
          }
        }
        try {
          assertRetrievalReadOnly(event.tool, event.input);
        } catch (err) {
          log("tool.execute.before.deny", { tool: event.tool, reason: "RETRIEVAL-NOT-READ-ONLY" });
          throw err;
        }
      }
    }
    routeServiceToolCall(event, bound, log);
    try {
      log("tool.execute.before.seen", { tool: event.tool });
    } catch {
      /* never throw from logging itself */
    }
  });

  // Stage C: ship-gate flag disclosure (F10-WR-11). The adapter threads the
  // config/plugin option into the bindings; absent reads as the fail-closed
  // default (unsigned). The gate governs SHIPMENT (F6's release flow), not
  // testing — this line discloses the wired state, never blocks setup.
  const agplSigned = bound?.agplReviewSigned ?? AGPL_REVIEW_SIGNED_DEFAULT;
  log("retrieval.ship-gate", {
    agplReviewSigned: agplSigned,
    gate: resolveShipGate({ sharedArtifact: true, agplReviewSigned: agplSigned }) ? "proceed" : "refused",
    disclosure: agplSigned
      ? "AGPL boundary review signed: shared builds may proceed (F10-WR-11)"
      : "AGPL boundary review unsigned: shipment and shared builds refused until the user signs; internal pinned testing proceeds (F10-WR-11)",
  });
  // FIX 6 (G8): setup-time donsetch version check (F10-WR-02 — the adapter
  // owns version; the session-bootstrap precedent). Advisory: the MCP
  // server still registers on mismatch/absence; the disclosure is the
  // version-mismatch line, never silent. Injected in tests.
  try {
    const checked = (bound?.retrieval?.versionCheck ?? checkDonsetchVersion)();
    log("retrieval.donsetch.version", { ok: checked.ok, found: checked.found, expected: checked.expected, disclosure: checked.disclosure });
  } catch (err) {
    log("retrieval.donsetch.version", { ok: false, reason: err instanceof Error ? err.message : String(err) });
  }

  // F6-C prerequisite manifest (dispatch-sk9 Stage C, F6-PD-09/10): the OS
  // class + the Node floor gate the startup update path. Best-effort
  // warn-only — a refusal skips the update path with disclosure, never
  // blocks load. The decision log carries the kernel's reason/disclosure
  // VERBATIM (contract 3); the banner rides the setup log (runtime) and
  // never waives fixed integrity (the update path still runs fully on
  // proceed-banner).
  let prereqRefused = false;
  let prereqSkipReason = "";
  try {
    const prereq = resolvePrereqForSetup({
      platform: bound?.prereqProbe?.platform ?? process.platform,
      nodeVersion: bound?.prereqProbe?.nodeVersion ?? process.version,
      overrideFlag: bound?.osOverride ?? false,
      ...(bound?.osDegradedBanner !== undefined ? { degradedBanner: bound.osDegradedBanner } : {}),
    });
    log("update.prereq", {
      os: prereq.os,
      verdict: prereq.outcome.verdict,
      reason: prereq.outcome.reason,
      disclosure: prereq.outcome.disclosure,
      ...(prereq.outcome.banner !== null ? { banner: prereq.outcome.banner } : {}),
    });
    if (prereq.outcome.verdict === "refused") {
      prereqRefused = true;
      prereqSkipReason = prereq.outcome.disclosure;
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    prereqRefused = true;
    prereqSkipReason = reason;
    log("update.prereq.refused", { reason });
  }

  // F6-B startup update check (dispatch-sk9 Stage B, F6-PD-04/05): the
  // next-restart activation + the drift disclosure. Best-effort warn-only —
  // a failure never blocks load (F6 §7.7). Staging is user-commanded only
  // (scripts/stage-update.mjs); the setup never stages, it only activates
  // an already-staged verified candidate or discloses drift.
  // Scheduler config (F6-PD-05 §7.9): the check interval is config-data
  // (services.updateCheckIntervalMs); absent the startup check is the only
  // check. The scheduled check reports drift only — staging stays
  // user-commanded (F6-PD-04).
  try {
    const updateRoot = bound?.updateRoot;
    const updateHealthy = resolveUpdateHealthy(bound?.updateHealthy);
    if (prereqRefused) {
      log("update.startup.skipped", {
        reason: `prerequisite gate refused — the startup check is skipped with disclosure (F6-PD-09): ${prereqSkipReason}`,
      });
    } else if (typeof updateRoot !== "string" || updateRoot.length === 0) {
      log("update.startup.skipped", {
        reason: "no update root bound (services.updateRoot); manual-deploy posture — the startup check runs when the adapter binds the live root (F6-B)",
      });
    } else {
      const started = runStartupUpdateIO({
        root: updateRoot,
        ...(bound?.installRecordPath !== undefined ? { recordPath: bound.installRecordPath } : {}),
        ...(bound?.updateSource !== undefined ? { updateSource: bound.updateSource } : {}),
        ...(updateHealthy !== undefined ? { healthy: updateHealthy } : {}),
        at: new Date().toISOString(),
        trigger: "startup-check",
      });
      log("update.startup.checked", {
        verdict: started.outcome.verdict,
        reason: started.outcome.reason,
        disclosure: started.outcome.disclosure,
        drift: started.drift?.verdict ?? null,
        swap: started.swap?.status ?? null,
      });
    }
    const schedule = resolveUpdateCheckSchedule(bound?.updateCheckIntervalMs);
    if (prereqRefused) {
      log("update.check.unscheduled", {
        reason: `prerequisite gate refused — no scheduled check without a passing gate (F6-PD-09): ${prereqSkipReason}`,
      });
    } else if (schedule.mode === "startup-only") {
      log("update.check.startup-only", {
        reason: "no check interval configured; the startup check is the only check (F6-B)",
      });
    } else if (typeof updateRoot !== "string" || updateRoot.length === 0) {
      log("update.check.unscheduled", {
        reason: "check interval configured but no update root bound; no scheduled check without the live root (F6-B)",
        intervalMs: schedule.intervalMs,
      });
    } else {
      const root: string = updateRoot;
      const recordPath = bound?.installRecordPath;
      const updateSource = bound?.updateSource;
      log("update.check.scheduled", {
        intervalMs: schedule.intervalMs,
        disclosure: "the scheduled check reports drift only; staging stays user-commanded (F6-PD-04)",
      });
      const timer = setInterval(() => {
        try {
          const checked = checkDriftOnce({
            root,
            ...(recordPath !== undefined ? { recordPath } : {}),
            ...(updateSource !== undefined ? { updateSource } : {}),
            at: new Date().toISOString(),
          });
          log("update.check.drift", {
            verdict: checked.outcome.verdict,
            reason: checked.outcome.reason,
            disclosure: checked.outcome.disclosure,
          });
        } catch (err) {
          log("update.check.warned", { reason: err instanceof Error ? err.message : String(err) });
        }
      }, schedule.intervalMs);
      timer.unref();
    }
  } catch (err) {
    log("update.startup.warned", { reason: err instanceof Error ? err.message : String(err) });
  }
  if (typeof ctx.onToolExecuteAfter === "function") {
    await ctx.onToolExecuteAfter((event) => {
      try {
        // dispatch-2gy design D backup refresh: a session move re-resolves
        // the base (pending/unknown denies while unresolved — fail-closed).
        if (isSessionMoveTool(event.tool) && typeof event.sessionID === "string") {
          void refreshSessionScopeBase(ctx, event.sessionID, log, event.agent);
        }
        if (event.tool === DISPATCH_SUBAGENT_TOOL) {
          linkSubagentResult(event, bound?.delegation, log);
        }

        // Retrieval stamp/shape/failure path (F10-WR-03/08/09, Stage B):
        // stamp successes (list-only shaped for dispatcher/expert),
        // classify error payloads, record the attempt in the quota ledger.
        // Never throws: the outcome is a decision-log line, not a block.
        if (
          isRetrievalTool(event.tool) &&
          typeof event.agent === "string" &&
          isDispatchSeat(event.agent)
        ) {
          const outcome = handleRetrievalAfter({
            tool: event.tool,
            result: event.result,
            seat: event.agent,
            retrievedAt: new Date().toISOString(),
            ledger: retrievalLedger,
            caps: retrievalCaps,
            input: event.input,
          });
          if (outcome.kind === "stamped") {
            log("retrieval.stamp", {
              tool: event.tool,
              tier: outcome.tier,
              url: outcome.stamp.url,
              sha256: outcome.stamp.sha256,
              length: outcome.stamp.length,
              ledger: outcome.ledgerDisclosure,
            });
            if (outcome.listed !== null) {
              log("retrieval.list", {
                tool: event.tool,
                tier: outcome.tier,
                url: outcome.listed.url,
                snippetBound: outcome.listed.snippet.bound,
                truncated: outcome.listed.snippet.truncated,
              });
            }
            if (outcome.signal !== undefined) {
              log("retrieval.failure", {
                tool: event.tool,
                ...outcome.signal,
                ledger: outcome.ledgerDisclosure,
              });
            }
          } else if (outcome.kind === "degraded-stamp") {
            log("retrieval.degraded-stamp", {
              tool: event.tool,
              tier: outcome.tier,
              disclosure: outcome.disclosure,
              ledger: outcome.ledgerDisclosure,
            });
          } else if (outcome.kind === "failure") {
            log("retrieval.failure", {
              tool: event.tool,
              tier: outcome.tier,
              ...outcome.failure,
              ledger: outcome.ledgerDisclosure,
            });
          } else if (outcome.kind === "parked") {
            log("retrieval.skipped", { tool: event.tool, disclosure: outcome.disclosure });
          }
        }
      } catch {
        /* never throw from the plugin */
      }
    });
    log("tool.execute.after.registered", { tool: DISPATCH_SUBAGENT_TOOL });
  } else {
    log("host.capability.missing", { capability: "onToolExecuteAfter" });
  }

  if (typeof ctx.onHostEvent === "function") {
    await ctx.onHostEvent([...DISPATCH_HOST_EVENT_TYPES], async (event) => {
      if (event.type === "session.moved") {
        const movedSessionID = stringData(event.data ?? {}, "sessionID", "sessionId");
        if (movedSessionID !== undefined) {
          await refreshSessionScopeBase(ctx, movedSessionID, log, stringData(event.data ?? {}, "agent"));
        }
        return;
      }
      if (event.type === "session.created") {
        const movedSessionID = stringData(event.data ?? {}, "sessionID", "sessionId");
        if (movedSessionID !== undefined) {
          await refreshSessionScopeBase(ctx, movedSessionID, log, stringData(event.data ?? {}, "agent"));
        }
      }
      await handleHostSessionEvent(event, bound, ctx, log);
    });
    log("host.events.registered", { types: DISPATCH_HOST_EVENT_TYPES });
  } else {
    log("host.capability.missing", { capability: "onHostEvent" });
  }

  // F12-WC-03 V2-path re-injection (dispatch-u2c Stage B): per-request
  // `context`-hook injection of the same three-item must-follow set the
  // Pi-era prompt path assembles (always-on layer + seat hard-rule summaries
  // + living-spec pointer). Under the posture-A pin NO compaction hook is
  // registered (path b is the probe-gated fallback only — see
  // compactionHookDisposition in memory-context.ts); this hook covers the
  // agent loop only. Per-request success is log-free (the set is static —
  // costs are attributed once at registration); refusals and skips disclose.
  const reinjectionPointer = bound?.reinjection?.livingSpecPointer;
  if (typeof reinjectionPointer !== "string" || reinjectionPointer.length === 0) {
    log("context.reinjection.skipped", {
      reason:
        "NO-POINTER: no living-spec pointer bound (services.reinjection.livingSpecPointer); the pointer is caller-supplied, never invented (F12-WC-03)",
    });
  } else {
    let assembled: ReturnType<typeof assembleContextReinjection> | null = null;
    try {
      assembled = assembleContextReinjection({ livingSpecPointer: reinjectionPointer });
    } catch (err) {
      log("context.reinjection.refused", {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
    if (assembled !== null && assembled.status === "refused") {
      log("context.reinjection.refused", {
        totalTokens: assembled.totalTokens,
        costs: [...assembled.costs],
        disclosure: assembled.disclosure,
      });
      assembled = null;
    }
    if (assembled !== null) {
      if (typeof ctx.onSessionContext === "function") {
        const items = assembled.items;
        await ctx.onSessionContext((event) => {
          try {
            // Seat gate (disclosed at registration): Dispatch must-follow
            // rules ride Dispatch seat turns only — never host-owned agents.
            if (typeof event.agent !== "string" || !isDispatchSeat(event.agent)) return;
            if (!Array.isArray(event.system)) {
              log("context.reinjection.refused", {
                reason: "NO-SYSTEM: context event carries no mutable system list",
                sessionID: event.sessionID ?? null,
              });
              return;
            }
            for (const item of items) event.system.push({ type: "text", text: item });
          } catch {
            /* never throw from the plugin */
          }
        });
        // Setup-time full-core proof (P12-08/P12-22): each static seat prompt
        // plus this static set against the F8-Q7 caps. Estimates use the
        // UNVERIFIED whitespace placeholder (PIN-RECORD 10.1) — a
        // repeatability check, never a certification.
        const seatCoreEstimate: Record<string, number> = {};
        const overTargetSeats: string[] = [];
        const overBudgetSeats: string[] = [];
        for (const seat of DISPATCH_SEATS) {
          const core =
            estimateContextTokens_UNVERIFIED(seatSystemPrompt(seat.id)) + assembled.totalTokens;
          seatCoreEstimate[seat.id] = core;
          if (core > PROMPT_HARD_CAP_TOKENS) overBudgetSeats.push(seat.id);
          else if (core > PROMPT_TARGET_TOKENS) overTargetSeats.push(seat.id);
        }
        log("context.reinjection.registered", {
          items: items.length,
          costs: [...assembled.costs],
          totalTokens: assembled.totalTokens,
          status: assembled.status,
          disclosure: assembled.disclosure,
          seatGate: "dispatch-seats-only",
          livingSpecPointer: reinjectionPointer,
          seatCoreEstimate,
          ...(overBudgetSeats.length > 0
            ? {
                overBudgetSeats,
                budgetDisclosure: `F8-Q9 trim/park owns the seat-prompt side: the set is required-never-trimmed (F11-Q7), so the overage discloses here and still injects (F12-WC-03)`,
              }
            : {}),
          ...(overTargetSeats.length > 0
            ? {
                overTargetSeats,
                targetDisclosure: `F8-PS-02 over-target warning: seat prompt-core exceeds the ${PROMPT_TARGET_TOKENS}-token target, inside the hard cap; the set is required-never-trimmed (F11-Q7), so the overage discloses here and still injects (F12-WC-03)`,
              }
            : {}),
        });
        // Skills-budget setup record (Stage C, F8-PS-09 detective row): ONE
        // line at setup, never per-request. The per-seat cores ride the F12
        // line above; this sibling carries the skill-ledger shape the
        // dispatch_skill runtime enforces (bound + warn threshold + the
        // required set, all false per the spec). The per-request
        // skills.budget line in routeServiceToolCall carries per-call
        // tokens - a different shape under the same kind.
        const skillsBound = bound?.skills?.exposureBound ?? DEFAULT_EXPOSURE_BOUND;
        log("skills.budget", {
          seatCores: { ...seatCoreEstimate },
          exposureBound: skillsBound,
          warnThreshold: EXPOSURE_WARN_FRACTION,
          warnTokens: skillsBound * EXPOSURE_WARN_FRACTION,
          requiredSet: requiredSkillsIn(SKILL_INDEX),
          disclosure:
            "skills-budget setup record: per-seat cores + exposure bound + warn threshold + required set (all false); the dispatch_skill tool enforces this bound at load (F8-PS-09)",
        });
      } else {
        log("host.capability.missing", { capability: "onSessionContext" });
        log("context.reinjection.skipped", {
          reason:
            "NO-HOOK: host offers no session context hook; the Pi-era prompt assembly still carries the set (F12-WC-03)",
        });
      }
    }
  }
}

/** Convenience re-export for the approval-issuing path (Dispatcher only). */
export type { ApprovalRecord };
export { issueApproval };

/**
 * Phase-5 runtime-reachability entry: the host-loadable plugin definition.
 *
 * Authority: PLAN section 8, Phase 5 (isolated supervised pilot) +
 * PLAN section 4 (stable-ID V2 server plugin) + server-package.ts
 * (DISPATCH_PLUGIN_ID, the stable-ID owner). The real `@opencode/plugin`
 * one-line `Plugin.define` wrapper passes this definition through at
 * build; `define` stays structurally typed here so the module remains
 * dependency-free and the load path is exercisable in a fixture.
 * Pi-era src/ is untouched; the port is additive.
 */
export interface DispatchPluginDefinition {
  readonly id: string;
  readonly setup: (ctx: DispatchHostContext) => Promise<void>;
}

export function defineDispatchPlugin(
  define: (definition: DispatchPluginDefinition) => unknown,
  registry: GrantRegistry,
  workspaceRoot: string,
  services?: DispatchServiceBindings,
): unknown {
  return define({
    id: DISPATCH_PLUGIN_ID,
    setup: (ctx) => setupDispatchPlugin(ctx, registry, workspaceRoot, services),
  });
}
