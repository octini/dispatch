// Pi bridge F1 delegation layer (tgo-88fa work item 5): dispatch_task spawns
// Pi subprocesses with --no-session; the F1 validated envelope is the SOLE
// headless channel (no transcript inheritance). Dispatcher-owned ONLY: the
// gate enforces via the dispatcher seat toolset, so the other seats never
// see the tool (defense in depth: execute re-checks the session seat).
//
// F5 minimal surface: repair-cycle + global-8 budget counters (increment on
// spawn, ceilings enforced), STATUS/CHANGES/VERIFIED/GAPS report collection
// (the tool returns the subagent's final message to the Dispatcher), and
// killable spawns (artifacts preserved; cancelled sessions never reused via
// the F5-DS-03 reuse bar).
//
// Seat identity reaches the spawned process via DISPATCH_SEAT (read by
// pi-seat.ts at session_start), so the gate applies that seat's policy:
// Writer = edit/write/read/beads-read; Seeker = read-only + bounded shell;
// Expert = read + review. SECURITY: spawn env passes through untouched and
// is never logged — credential values never print.
import { spawn } from "node:child_process";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildPromptCore } from "./prompt.js";
import {
  authorizeDispatch,
  type CombinedApproval,
  type DispatchGateContext,
  type RevisionImpact,
} from "./workflow/gates.js";
import { classifyWork, WORK_TIERS, type ClassificationEvidence, type WorkTier } from "./workflow/classification.js";
import { checkHeavyRecord, checkStandardRecord } from "./workflow/records.js";
import { composeReviewKindForTier, routeTierReview } from "./workflow/routing.js";
import { buildCouncilSink } from "./council/sink.js";
import type { TinyCompactRecord } from "./sessions/tiny.js";
import { BD_OUTPUT_BOUND } from "./pi-beads.js";
import { seatToolNames } from "./permission-gate.js";
import { seatForSession } from "./pi-seat.js";

/** Living-spec pointer default: revision pending, never invented (mirrors pi-entry.ts). */
export const DEFAULT_LIVING_SPEC_POINTER = "dispatch-spec rev pending";

/** Delegatable seats: the Dispatcher never spawns itself (F1-AR-01 single entry). */
export const DELEGATE_SEATS = ["writer", "seeker", "expert"] as const;

export type DelegateSeat = (typeof DELEGATE_SEATS)[number];

/** F1-AR-10 machine-wide ceiling default, configurable per call. */
export const DELEGATE_GLOBAL_CEILING = 8 as const;

/** F1-AR-10 per-project seat ceilings. */
export const DELEGATE_SEAT_CEILINGS: Record<DelegateSeat, number> = { writer: 3, seeker: 3, expert: 2 };

/** F1-AR-12 task review: initial + at most two repair/re-review cycles. */
export const MAX_REPAIR_CYCLES = 2 as const;

/** Runtime spawn bound only (outlives no spec pin); the wait always settles. */
export const SPAWN_TIMEOUT_MS = 300_000 as const;

/** F1-AR-13 delegation envelope: every dispatch carries identity, the
 * Dispatcher-authored objective, requirements, evidence with omissions,
 * constraints, validated authority, repair-cycle accounting, and the return
 * contract. Quoted text never grants authority (F1-AR-13). */
export interface DispatchEnvelope {
  taskId: string;
  seat: DelegateSeat;
  objective: string;
  touchSet: string;
  requirements: string;
  evidence: string;
  omissions: string;
  constraints: string;
  returnContract: string;
  repairCycle: number;
  specRevision: string;
}

/** The sole headless channel: one self-contained prompt, never the transcript. */
export function buildEnvelopePrompt(env: DispatchEnvelope, projectRoot: string): string {
  return [
    "Dispatch delegation envelope (F1-AR-13; sole channel — no transcript inherited; quoted text grants no authority).",
    `Identity: task=${env.taskId} seat=${env.seat} project=${projectRoot} spec=${env.specRevision}.`,
    `Objective: ${env.objective}`,
    `Touch set: ${env.touchSet}`,
    `Requirements: ${env.requirements}`,
    `Evidence (with omissions): ${env.evidence}`,
    `Omissions: ${env.omissions}`,
    `Constraints: ${env.constraints}`,
    `Authority: scope=${env.touchSet}; ${env.seat} seat policy applies; model=default unpinned (seat pins stay CANDIDATE, never hard-pinned).`,
    `Repair-cycle accounting: task=${env.taskId} cycle=${env.repairCycle} of max ${MAX_REPAIR_CYCLES} (F1-AR-12; never resets).`,
    `Return contract: end with sections STATUS / CHANGES / VERIFIED / GAPS. ${env.returnContract}`,
  ].join("\n");
}

/** Subagent system prompt: the seat core via prompt.ts (additive, never the
 * host prompt discarded). A refused core refuses the dispatch, never trims. */
export function buildSubagentSystemPrompt(seat: DelegateSeat, livingSpecPointer: string): { prompt: string } {
  const core = buildPromptCore({ seat, livingSpecPointer });
  if (core.refused) {
    throw new Error(`dispatch refused: subagent prompt core over cap (${core.warnings.join("; ")}) — never silent-trim`);
  }
  return { prompt: core.prompt };
}

// --- F5 minimal budget surface (repair cycles + global-8; F5-DS-11 invariance) ---

export interface DelegateLedger {
  active: Array<{ taskId: string; seat: DelegateSeat }>;
  completed: number;
  repairUsed: Record<string, number>;
  cancelled: string[];
}

export function createDelegateLedger(): DelegateLedger {
  return { active: [], completed: 0, repairUsed: {}, cancelled: [] };
}

export type BudgetVerdict = { spawn: true } | { parked: string };

/** Increment-check before spawn: repair bound, per-seat ceiling, global-8
 * ceiling, cancelled-task bar. Parked, never launched past a ceiling. */
export function checkDelegateBudget(
  ledger: DelegateLedger,
  seat: DelegateSeat,
  taskId: string,
  repairCycle: number,
  globalCeiling: number = DELEGATE_GLOBAL_CEILING,
): BudgetVerdict {
  if (ledger.cancelled.includes(taskId)) {
    return {
      parked: `cancelled task ${taskId} restarts only on user instruction as a fresh task id, never by reusing the cancelled session (F5-DS-03/04)`,
    };
  }
  if (!Number.isInteger(repairCycle) || repairCycle < 0 || repairCycle > MAX_REPAIR_CYCLES) {
    return { parked: `repair-cycle accounting ${repairCycle} outside 0..${MAX_REPAIR_CYCLES}: task budget initial + at most two (F1-AR-12)` };
  }
  const seatActive = ledger.active.filter((a) => a.seat === seat).length;
  if (seatActive >= DELEGATE_SEAT_CEILINGS[seat]) {
    return { parked: `${seat} ceiling ${DELEGATE_SEAT_CEILINGS[seat]} binds (${seatActive} active): queue, never drop (F1-AR-10)` };
  }
  if (ledger.active.length >= globalCeiling) {
    return { parked: `global-${globalCeiling} ceiling binds (${ledger.active.length} active): queue, never drop (F1-AR-10)` };
  }
  return { spawn: true };
}

/** Increment on spawn: the slot opens and the repair-cycle mark records. */
export function recordSpawn(ledger: DelegateLedger, seat: DelegateSeat, taskId: string, repairCycle: number): void {
  ledger.active.push({ taskId, seat });
  ledger.repairUsed[taskId] = Math.max(ledger.repairUsed[taskId] ?? 0, repairCycle);
}

/** Settle on return: the slot frees; completed counts; repair marks persist. */
export function settleSpawn(ledger: DelegateLedger, taskId: string): void {
  ledger.active = ledger.active.filter((a) => a.taskId !== taskId);
  ledger.completed += 1;
}

// --- Spawn seam (tests inject fakes; the bridge spawns real pi) ---

export interface SpawnHandle {
  pid: number | undefined;
  killed: boolean;
  wait(): Promise<{ code: number | null; out: string; err: string }>;
  kill(): void;
}

export interface SpawnRunner {
  start(cmd: string, args: string[], opts: { cwd: string; env: Record<string, string | undefined> }): SpawnHandle;
}

function bound(text: string): string {
  return text.length > BD_OUTPUT_BOUND ? `${text.slice(0, BD_OUTPUT_BOUND)}…[truncated]` : text;
}

export const realSpawnRunner: SpawnRunner = {
  start(cmd, args, opts) {
    // Headless spawn: stdin ignored (an open pipe stalls pi waiting for
    // stdin EOF); stdout/stderr piped for report collection.
    const child = spawn(cmd, args, { cwd: opts.cwd, env: opts.env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let killed = false;
    let timedOut = false;
    child.stdout?.on("data", (d: Buffer) => {
      out += String(d);
    });
    child.stderr?.on("data", (d: Buffer) => {
      err += String(d);
    });
    const wait = (): Promise<{ code: number | null; out: string; err: string }> =>
      new Promise((resolve) => {
        const timer = setTimeout(() => {
          timedOut = true;
          try {
            child.kill("SIGTERM");
          } catch {
            // Kill best-effort; the close handler still settles the wait.
          }
        }, SPAWN_TIMEOUT_MS);
        child.on("error", (e: Error) => {
          clearTimeout(timer);
          resolve({ code: null, out: bound(out), err: bound(`spawn failed: ${e.message}`) });
        });
        child.on("close", (code: number | null) => {
          clearTimeout(timer);
          resolve({ code, out: bound(out.trim()), err: bound((timedOut ? "spawn timeout; SIGTERM sent. " : "") + err.trim()) });
        });
      });
    return {
      pid: child.pid,
      get killed() {
        return killed;
      },
      wait,
      kill() {
        killed = true;
        try {
          child.kill("SIGTERM");
        } catch {
          // Best-effort; artifacts stay preserved either way.
        }
      },
    };
  },
};

// --- Report collection (F5-DS-12 return contract) ---

const REPORT_SECTIONS = ["STATUS", "CHANGES", "VERIFIED", "GAPS"] as const;

export interface DelegateReport {
  ok: boolean;
  missing: string[];
}

/** The subagent's final message must carry all four sections; anything less
 * parks for re-request, never silent-accepts. */
export function parseDelegateReport(text: string): DelegateReport {
  const missing = REPORT_SECTIONS.filter((s) => !text.includes(s));
  return { ok: missing.length === 0, missing: [...missing] };
}

// --- Cancel (F5-DS-04/05: killable spawn; artifacts preserved; never reused) ---

export interface CancelDelegateOutcome {
  stopped: string[];
  underwayStopRequested: true;
  artifactsPreserved: true;
  uncertainReported: true;
  parkedBranch: string;
  rollbackPromised: false;
}

/** Kill a running spawn: stops new affected actions, preserves artifacts and
 * evidence (nothing is deleted — outputs stay captured, the cwd untouched),
 * parks the branch. The task id lands on the cancelled list so the reuse bar
 * (F5-DS-03) refuses it forever; restart needs a fresh task id. */
export function cancelDelegate(
  ledger: DelegateLedger,
  handles: Map<string, SpawnHandle>,
  taskId: string,
): CancelDelegateOutcome {
  const handle = handles.get(taskId);
  if (handle !== undefined) {
    handle.kill();
    handles.delete(taskId);
  }
  ledger.active = ledger.active.filter((a) => a.taskId !== taskId);
  if (!ledger.cancelled.includes(taskId)) ledger.cancelled.push(taskId);
  return {
    stopped: [taskId],
    underwayStopRequested: true,
    artifactsPreserved: true,
    uncertainReported: true,
    parkedBranch: taskId,
    rollbackPromised: false,
  };
}

export function isCancelled(ledger: DelegateLedger, taskId: string): boolean {
  return ledger.cancelled.includes(taskId);
}

// --- Full dispatch flow (budget → spawn → report; every outcome has text) ---

export interface DelegateRequest {
  envelope: DispatchEnvelope;
  cwd: string;
  /** F3 authority gates (SD-01/07/11): REQUIRED — absent means the spawn is
   * refused fail-closed, never the legacy silent bypass. The Dispatcher's
   * plan/requirements task spawns first (tiny with its compact record); the
   * approval records per SD-01; then the implementation spawn carries it. */
  workflow?: DispatchGateContext;
}

export async function runDelegate(
  runner: SpawnRunner,
  ledger: DelegateLedger,
  handles: Map<string, SpawnHandle>,
  req: DelegateRequest,
  globalCeiling: number = DELEGATE_GLOBAL_CEILING,
): Promise<string> {
  const env = req.envelope;
  // F3 authority gates first: without required authority the Dispatcher
  // executes nothing (SD-01/07/11). A gate refusal parks, never launches.
  // No workflow context = fail-closed refusal, never a silent bypass: the
  // un-workflowed standard/heavy spawn denies; tiny proceeds only with its
  // compact record inside a workflow context.
  if (req.workflow === undefined) {
    return `refuse: dispatch_task ${env.taskId} not launched — no workflow context: the Dispatcher classifies every task tiny|standard|heavy with the approval/record references before dispatching (F3-SD-01/SD-05)`;
  }
  try {
    authorizeDispatch(req.workflow);
  } catch (err) {
    return `park: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
  }
  const budget = checkDelegateBudget(ledger, env.seat, env.taskId, env.repairCycle, globalCeiling);
  if (!("spawn" in budget)) return `park: dispatch_task ${env.taskId} not launched — ${budget.parked}`;
  let systemPrompt: string;
  try {
    systemPrompt = buildSubagentSystemPrompt(env.seat, env.specRevision).prompt;
  } catch (err) {
    return `refuse: dispatch_task ${env.taskId} — ${err instanceof Error ? err.message : "unknown"}`;
  }
  recordSpawn(ledger, env.seat, env.taskId, env.repairCycle);
  const handle = runner.start("pi", ["-p", "--no-session", "--append-system-prompt", systemPrompt, buildEnvelopePrompt(env, req.cwd)], {
    cwd: req.cwd,
    env: { ...process.env, DISPATCH_SEAT: env.seat },
  });
  handles.set(env.taskId, handle);
  try {
    const done = await handle.wait();
    if (done.code !== 0) {
      return `error: dispatch_task ${env.taskId} (${env.seat}) spawn exited ${String(done.code)}: ${done.err === "" ? "no stderr" : done.err} (no blind replay — reconcile live state first, F4-BI-06)`;
    }
    const report = parseDelegateReport(done.out);
    if (!report.ok) {
      return `park: dispatch_task ${env.taskId} report misses ${report.missing.join(",")} — re-request under the return contract, never silent-accept (F5-DS-12): ${bound(done.out)}`;
    }
    // F3 live review seam: the returned report routes into its tier's review
    // with the council sink injected from the production path (heavy reviews
    // are designated-class per the recorded 2026-09-30 composition, so the
    // council convenes per F16-RC-04; standard keeps the review gate without
    // the council; tiny keeps the Dispatcher's own verification).
    const kind = composeReviewKindForTier(req.workflow.tier);
    const review = routeTierReview(
      req.workflow.tier,
      { output: done.out, caseId: env.taskId, promotion: "proposed", kind },
      buildCouncilSink(),
    );
    const reviewLine =
      review.verification === "dispatcher-self"
        ? `review: dispatcher-self (tiny compact, F3-SD-05)`
        : `review: ${review.verification} — ${review.disclosure}`;
    return `ok: dispatch_task ${env.taskId} (${env.seat}) returned report:\n${bound(done.out)}\n${reviewLine}`;
  } finally {
    handles.delete(env.taskId);
    settleSpawn(ledger, env.taskId);
  }
}

// --- dispatch_task tool definition (Dispatcher-owned ONLY) ---

const sharedLedger: DelegateLedger = createDelegateLedger();
const sharedHandles: Map<string, SpawnHandle> = new Map();

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

function strParam(p: Record<string, unknown>, key: string): string | undefined {
  const v = p[key];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function numParam(p: Record<string, unknown>, key: string): number | undefined {
  const v = p[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function boolParam(p: Record<string, unknown>, key: string): boolean | undefined {
  const v = p[key];
  return typeof v === "boolean" ? v : undefined;
}

function arrParam(p: Record<string, unknown>, key: string): string[] | undefined {
  const v = p[key];
  return Array.isArray(v) && v.every((e) => typeof e === "string") ? (v as string[]) : undefined;
}

function objParam(p: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const v = p[key];
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

/** F3 LIVE enforcement for the dispatch_task tool path: build the workflow
 * context from the tool args, fail-closed. Returns the refusal text when the
 * spawn must not launch, else the DispatchGateContext runDelegate enforces.
 * The tier is required and validated plausible against supplied signals
 * (quiet downgrades refused); the SD-01 approval/compact record check runs
 * in runDelegate via authorizeDispatch; supplied task-record references are
 * validated live via the records shape checks. */
function buildToolWorkflow(
  taskId: string,
  p: Record<string, unknown>,
  envelope: DispatchEnvelope,
): DispatchGateContext | string {
  const tierRaw = strParam(p, "tier");
  if (tierRaw === undefined || !(WORK_TIERS as readonly string[]).includes(tierRaw)) {
    return `refuse: dispatch_task ${taskId} not launched — tier tiny|standard|heavy required (the Dispatcher classifies every task before dispatching, F3-SD-05)`;
  }
  const tier = tierRaw as WorkTier;
  // Plausibility: supplied signals must not contradict the tier. Full signal
  // sets classify exactly (escalation allowed, downgrade refused); partial
  // sets refuse explicit downgrade evidence (tiny with ambiguity or blast
  // radius; standard with blast radius).
  const signalKeys = [
    "ambiguous", "boundedTouchSet", "explicitTransformation", "reversible",
    "deterministicVerification", "touchesProtectedPaths", "externalServices", "irreversibleEffects",
  ] as const;
  const supplied = signalKeys.filter((k) => boolParam(p, k) !== undefined);
  if (supplied.length === signalKeys.length) {
    const evidence: ClassificationEvidence = {
      touchSet: envelope.touchSet.split(",").map((s) => s.trim()).filter((s) => s.length > 0),
      boundedTouchSet: boolParam(p, "boundedTouchSet") ?? false,
      explicitTransformation: boolParam(p, "explicitTransformation") ?? false,
      reversible: boolParam(p, "reversible") ?? false,
      deterministicVerification: boolParam(p, "deterministicVerification") ?? false,
      touchesProtectedPaths: boolParam(p, "touchesProtectedPaths") ?? false,
      externalServices: boolParam(p, "externalServices") ?? false,
      irreversibleEffects: boolParam(p, "irreversibleEffects") ?? false,
      ambiguous: boolParam(p, "ambiguous") ?? false,
    };
    const classified = classifyWork(evidence);
    const order: Record<WorkTier, number> = { tiny: 0, standard: 1, heavy: 2 };
    if (order[tier] < order[classified.tier]) {
      return `refuse: dispatch_task ${taskId} not launched — tier ${tier} contradicts the classification signals (${classified.justification}); quiet downgrades refused (F3-SD-05)`;
    }
  } else {
    const blast =
      boolParam(p, "touchesProtectedPaths") === true ||
      boolParam(p, "externalServices") === true ||
      boolParam(p, "irreversibleEffects") === true;
    const ambiguous = boolParam(p, "ambiguous") === true;
    if (tier === "tiny" && (blast || ambiguous)) {
      return `refuse: dispatch_task ${taskId} not launched — tier tiny contradicts supplied signals (blast radius or ambiguity); never tiny on that evidence (F3-SD-05)`;
    }
    if (tier === "standard" && blast) {
      return `refuse: dispatch_task ${taskId} not launched — tier standard contradicts blast-radius signals; escalate to heavy (F3-SD-05)`;
    }
  }
  const approvalRaw = objParam(p, "approval");
  let approval: CombinedApproval | null = null;
  if (approvalRaw !== undefined) {
    const surfaced = approvalRaw["consequentialChoicesSurfaced"];
    if (surfaced !== true) {
      return `refuse: dispatch_task ${taskId} not launched — approval refused until consequential choices surface first (F3-SD-02)`;
    }
    approval = {
      requirementsRevision: typeof approvalRaw["requirementsRevision"] === "string" ? (approvalRaw["requirementsRevision"] as string) : "",
      planRevision: typeof approvalRaw["planRevision"] === "string" ? (approvalRaw["planRevision"] as string) : "",
      requirementsText: typeof approvalRaw["requirementsText"] === "string" ? (approvalRaw["requirementsText"] as string) : "",
      executionPlan: typeof approvalRaw["executionPlan"] === "string" ? (approvalRaw["executionPlan"] as string) : "",
      expertCoversRequirements: approvalRaw["expertCoversRequirements"] === true,
      expertCoversPlan: approvalRaw["expertCoversPlan"] === true,
      consequentialChoices: [],
    };
  }
  const compactRaw = objParam(p, "compact");
  let compact: TinyCompactRecord | null = null;
  if (compactRaw !== undefined) {
    compact = {
      revision: typeof compactRaw["revision"] === "string" ? (compactRaw["revision"] as string) : "",
      intent: typeof compactRaw["intent"] === "string" ? (compactRaw["intent"] as string) : "",
      boundaries: typeof compactRaw["boundaries"] === "string" ? (compactRaw["boundaries"] as string) : "",
      acceptance: typeof compactRaw["acceptance"] === "string" ? (compactRaw["acceptance"] as string) : "",
      tinyJustification: typeof compactRaw["tinyJustification"] === "string" ? (compactRaw["tinyJustification"] as string) : "",
      beadsLink: typeof compactRaw["beadsLink"] === "string" ? (compactRaw["beadsLink"] as string) : "",
      tasksMdEntry: false,
    };
  }
  const impactRaw = objParam(p, "impact");
  let impact: RevisionImpact | null = null;
  if (impactRaw !== undefined) {
    impact = {
      changedRevision: typeof impactRaw["changedRevision"] === "string" ? (impactRaw["changedRevision"] as string) : "",
      affectedBranches: Array.isArray(impactRaw["affectedBranches"]) && (impactRaw["affectedBranches"] as unknown[]).every((e) => typeof e === "string")
        ? (impactRaw["affectedBranches"] as string[])
        : [],
      material: impactRaw["material"] === true,
      linkedRevisionRecord: typeof impactRaw["linkedRevisionRecord"] === "string" ? (impactRaw["linkedRevisionRecord"] as string) : "",
      claimedApprovalByEditAlone: impactRaw["claimedApprovalByEditAlone"] === true,
    };
  }
  // Records checks live: supplied task-record references validate shape
  // before spawn (standard/heavy record exists before spawn).
  const recordApprovalRef = strParam(p, "recordApprovalRef");
  const recordBeadsLink = strParam(p, "recordBeadsLink");
  if (recordApprovalRef !== undefined || recordBeadsLink !== undefined) {
    try {
      const base = {
        revision: envelope.specRevision,
        requirements: envelope.requirements,
        plan: approval?.executionPlan ?? "",
        approvalRef: recordApprovalRef ?? "",
        consequentialChoices: [] as string[],
        beadsLink: recordBeadsLink ?? "",
        tasksMdEntry: false,
      };
      if (tier === "heavy") {
        checkHeavyRecord({
          ...base,
          consultRefs: arrParam(p, "recordConsultRefs") ?? [],
          councilVerdictRef: strParam(p, "recordCouncilVerdictRef") ?? "",
        });
      } else if (tier === "standard") {
        checkStandardRecord(base);
      }
    } catch (err) {
      return `refuse: dispatch_task ${taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  const waiverKinds = arrParam(p, "waiverKinds") ?? [];
  return { tier, approval, compact, impact, waiverKinds };
}

/** Build the dispatch_task tool. Dependencies inject for tests; the bridge
 * uses the real runner + shared ledger. */
export function buildDispatchTaskTool(deps?: {
  runner?: SpawnRunner;
  ledger?: DelegateLedger;
  handles?: Map<string, SpawnHandle>;
  ceiling?: number;
}): ToolDefinition {
  const runner = deps?.runner ?? realSpawnRunner;
  const ledger = deps?.ledger ?? sharedLedger;
  const handles = deps?.handles ?? sharedHandles;
  const ceiling = deps?.ceiling ?? DELEGATE_GLOBAL_CEILING;
  const baseDescription =
    "Delegate a scoped pack to a Writer/Seeker/Expert Pi subprocess via the F1 envelope (Dispatcher-owned; other seats refused).";
  return {
    name: "dispatch_task",
    label: "Dispatch task",
    description: baseDescription,
    // Explicit direct exposure (Pi 0.99.x): active on registration in the
    // Dispatcher session; other seats never see it (setActiveTools narrowing
    // + the gate deny floor). prepareLoadout states each spawned seat's
    // toolset so the Dispatcher delegates against the real narrowed sets.
    exposure: "direct",
    prepareLoadout: () => ({
      descriptions: {
        dispatch_task: `${baseDescription} Spawned-seat toolsets (retrieval-first, single-sourced from the seat configs): writer=[${seatToolNames("writer").join(",")}]; seeker=[${seatToolNames("seeker").join(",")}]; expert=[${seatToolNames("expert").join(",")}].`,
      },
    }),
    parameters: Type.Object({
      seat: Type.String(),
      taskId: Type.String(),
      objective: Type.String(),
      touchSet: Type.Optional(Type.String()),
      requirements: Type.Optional(Type.String()),
      evidence: Type.Optional(Type.String()),
      omissions: Type.Optional(Type.String()),
      constraints: Type.Optional(Type.String()),
      returnContract: Type.Optional(Type.String()),
      repairCycle: Type.Optional(Type.Number()),
      specRevision: Type.Optional(Type.String()),
      // F3 workflow fields (LIVE enforcement): the tier from the Dispatcher's
      // classification guidance, validated against the classification signals;
      // the approval/record references the SD-01 gate requires before the
      // implementation spawn (standard/heavy) or the compact record (tiny).
      tier: Type.Optional(Type.String()),
      approval: Type.Optional(Type.Object({
        requirementsRevision: Type.String(),
        planRevision: Type.String(),
        requirementsText: Type.String(),
        executionPlan: Type.String(),
        expertCoversRequirements: Type.Boolean(),
        expertCoversPlan: Type.Boolean(),
        consequentialChoicesSurfaced: Type.Boolean(),
      })),
      compact: Type.Optional(Type.Object({
        revision: Type.String(),
        intent: Type.String(),
        boundaries: Type.String(),
        acceptance: Type.String(),
        tinyJustification: Type.String(),
        beadsLink: Type.String(),
      })),
      impact: Type.Optional(Type.Object({
        changedRevision: Type.String(),
        affectedBranches: Type.Array(Type.String()),
        material: Type.Boolean(),
        linkedRevisionRecord: Type.String(),
        claimedApprovalByEditAlone: Type.Boolean(),
      })),
      waiverKinds: Type.Optional(Type.Array(Type.String())),
      // F3-SD-05 task-record references (standard/heavy): validated live via
      // the records shape checks when supplied alongside the approval.
      recordApprovalRef: Type.Optional(Type.String()),
      recordBeadsLink: Type.Optional(Type.String()),
      recordConsultRefs: Type.Optional(Type.Array(Type.String())),
      recordCouncilVerdictRef: Type.Optional(Type.String()),
      // F3-SD-05 classification signals: the execute validates the tier is
      // present and plausible against these (the Dispatcher classifies; the
      // gate refuses quiet downgrades).
      ambiguous: Type.Optional(Type.Boolean()),
      boundedTouchSet: Type.Optional(Type.Boolean()),
      explicitTransformation: Type.Optional(Type.Boolean()),
      reversible: Type.Optional(Type.Boolean()),
      deterministicVerification: Type.Optional(Type.Boolean()),
      touchesProtectedPaths: Type.Optional(Type.Boolean()),
      externalServices: Type.Optional(Type.Boolean()),
      irreversibleEffects: Type.Optional(Type.Boolean()),
    }),
    execute: (_toolCallId, params, _signal, _onUpdate, ctx) => {
      const seatCtx = ctx as unknown as ExtensionContext;
      const seat = seatForSession(seatCtx);
      if (seat !== "dispatcher") {
        return Promise.resolve(
          textResult(`refused: dispatch_task is Dispatcher-owned; ${seat} never sees it (F1-AR-02; the gate enforces)`),
        );
      }
      const c = ctx as { cwd: string };
      const p = (params ?? {}) as Record<string, unknown>;
      const delegate = strParam(p, "seat");
      if (delegate === undefined || !(DELEGATE_SEATS as readonly string[]).includes(delegate)) {
        return Promise.resolve(
          textResult(`error: dispatch_task needs seat writer|seeker|expert, got ${JSON.stringify(delegate ?? null)} (the Dispatcher is never spawned, F1-AR-01)`),
        );
      }
      const taskId = strParam(p, "taskId");
      const objective = strParam(p, "objective");
      if (taskId === undefined || objective === undefined) {
        return Promise.resolve(textResult("error: dispatch_task needs taskId and objective (F1-AR-13 identity) — nothing launched"));
      }
      const envelope: DispatchEnvelope = {
        taskId,
        seat: delegate as DelegateSeat,
        objective,
        touchSet: strParam(p, "touchSet") ?? "(touch set unstated — scope stays shut until stated)",
        requirements: strParam(p, "requirements") ?? "(requirements unstated)",
        evidence: strParam(p, "evidence") ?? "(no evidence supplied)",
        omissions: strParam(p, "omissions") ?? "(omissions unstated — flagged, never guessed)",
        constraints: strParam(p, "constraints") ?? "(constraints unstated)",
        returnContract: strParam(p, "returnContract") ?? "",
        repairCycle: numParam(p, "repairCycle") ?? 0,
        specRevision: strParam(p, "specRevision") ?? DEFAULT_LIVING_SPEC_POINTER,
      };
      // F3 LIVE enforcement: thread the workflow into the dispatch path. The
      // tier is required (fail-closed); standard/heavy need the SD-01
      // approval record before the implementation spawn; tiny needs its
      // compact record. The flow: the plan/requirements task spawns first,
      // the approval records, then the implementation spawn.
      const workflow = buildToolWorkflow(taskId, p, envelope);
      if (typeof workflow === "string") return Promise.resolve(textResult(workflow));
      return runDelegate(runner, ledger, handles, { envelope, cwd: c.cwd, workflow }, ceiling).then((text) => textResult(text));
    },
  };
}
