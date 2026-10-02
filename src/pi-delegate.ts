// Pi bridge F1 delegation layer (tgo-88fa work item 5): dispatch_task spawns
// Pi subprocesses with --no-session; the F1 validated envelope is the SOLE
// headless channel (no transcript inheritance). Dispatcher-owned ONLY: the
// gate enforces via the dispatcher seat toolset, so the other seats never
// see the tool (defense in depth: execute re-checks the session seat).
//
// F5 lifecycle wiring (tgo-kyve): the session map (F5 spec shape) + guarded
// reuse, planned rollover, the two-attempt crash budget, named cancel with
// handover safety, drift-as-fresh, outage/authority/envelope pre-launch gates,
// and terminal escalation all run inside the live delegate path below
// (runDelegate consults them before spawning; cancelDelegate enforces the
// named scope). Repair-cycle + global-8 budget counters (increment on spawn,
// ceilings enforced), STATUS/CHANGES/VERIFIED/GAPS report collection (the tool
// returns the subagent's final message to the Dispatcher), and killable spawns
// (artifacts preserved; cancelled sessions never reused via the F5-DS-03 bar).
//
// Seat identity reaches the spawned process via DISPATCH_SEAT (read by
// pi-seat.ts at session_start), so the gate applies that seat's policy;
// the envelope task id rides DISPATCH_TASK alongside (the F12-WC-05
// own-task binding source for archive tools):
// Writer = edit/write/read/beads-read; Seeker = read-only + bounded shell;
// Expert = read + review. SECURITY: spawn env passes through untouched and
// is never logged — credential values never print.
import { spawn, spawnSync } from "node:child_process";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildPromptCore } from "./prompt.js";
import {
  approvalKey,
  authorizeDispatch,
  type CombinedApproval,
  type DispatchGateContext,
  type RevisionImpact,
} from "./workflow/gates.js";
import { classifyWork, WORK_TIERS, parseTouchEntries, recomputeEffectiveTier, type ClassificationEvidence, type WorkTier } from "./workflow/classification.js";
import { checkHeavyRecord, checkStandardRecord } from "./workflow/records.js";
import { composeReviewKindForTier, routeTierReview } from "./workflow/routing.js";
import { buildCouncilSink } from "./council/sink.js";
import { validateTinyBeadsLink, type BeadsLinkLive, type TinyCompactRecord } from "./sessions/tiny.js";
import {
  validateReuse,
  dispatchBackup,
  planRollover,
  chargeMidRolloverCrash,
  cancelTask,
  restartAfterCancel,
  releaseOwnership,
  decideRecovery,
  persistBudgets,
  guardTrackerAccess,
  requireRevisionEnvelope,
  validateLaunchAuthority,
  MAX_AUTO_RECOVERY_PER_TASK,
  type ReuseState,
  type RolloverCheckpoint,
  type RecoverySignals,
  type LaunchAuthority,
} from "./sessions/index.js";
import { BD_OUTPUT_BOUND, parseBdIssues, realBdRunner } from "./pi-beads.js";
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
  /** F3-APPR-02 replay protection: approval keys consumed at spawn. */
  consumedApprovals: string[];
  /** F5-DS-06 crash budget per task: automatic recovery attempts consumed.
   * Separate from repair/integration budgets; never resets across sessions. */
  recoveryUsed: Record<string, number>;
  /** F5 session map (spec shape): prior session state per task id, written
   * explicitly when real progress/identity evidence lands (store schemas stay
   * downstream per F5 section 7); the delegate path only READS it here. */
  sessions: Record<string, ReuseState>;
}

export function createDelegateLedger(): DelegateLedger {
  return { active: [], completed: 0, repairUsed: {}, cancelled: [], consumedApprovals: [], recoveryUsed: {}, sessions: {} };
}

/** Live git reversibility probe (F3-TIER-01): true = the touch entries are
 * tracked and unmodified (a clean tracked revert restores them); false = dirty
 * or untracked; null = unknown (not a repo, git missing — abstains, never
 * lowers, never blocks on its own). SECURITY: no output printed. */
export function probeGitReversible(cwd: string, touchEntries: string[]): boolean | null {
  if (touchEntries.length === 0) return null;
  try {
    const status = spawnSync("git", ["status", "--porcelain", "--", ...touchEntries], { cwd, encoding: "utf-8", timeout: 5000 });
    if (status.status !== 0) return null;
    const tracked = spawnSync("git", ["ls-files", "--", ...touchEntries], { cwd, encoding: "utf-8", timeout: 5000 });
    if (tracked.status !== 0) return null;
    const dirty = String(status.stdout ?? "").trim() !== "";
    const trackedSet = new Set(String(tracked.stdout ?? "").split("\n").map((s) => s.trim()).filter((s) => s.length > 0));
    const allTracked = touchEntries.every((e) => trackedSet.has(e) || trackedSet.has(e.replace(/^\.\//, "")));
    if (dirty || !allTracked) return false;
    return true;
  } catch {
    return null;
  }
}

/** Live Beads-link lookup for the tiny path (band proof SD-05): `bd show`
 * against the real runner; the linked issue must exist with the exact claimed
 * id. The task token follows the `task:<id>` title convention when present.
 * SECURITY: bd output is matched, never printed. */
export function liveBeadsLinkLookup(cwd: string): (issueId: string) => BeadsLinkLive {
  return (issueId: string) => {
    const r = realBdRunner.run(["show", issueId, "--json"], cwd);
    const found = parseBdIssues(r.out).find((i) => i.id === issueId) ?? null;
    if (found === null) {
      if (!r.ok) return { reachable: false, exists: false, linkedTaskRef: null };
      return { reachable: true, exists: false, linkedTaskRef: null };
    }
    const m = /task:([A-Za-z0-9][\w.-]*)/.exec(found.title);
    return { reachable: true, exists: true, linkedTaskRef: m?.[1] ?? null };
  };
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

// --- F5 lifecycle wiring (tgo-kyve: reuse gates, rollover, recovery budget,
// cancel scope, drift-as-fresh, terminal escalation; F5 spec governs, no
// invented values — budgets/counters ride the records' pins) ---

/** Write a session-map entry when real progress/identity evidence lands. */
export function recordSessionEntry(ledger: DelegateLedger, taskId: string, state: ReuseState): void {
  ledger.sessions[taskId] = state;
}

/** Read a session-map entry; null when no prior session is recorded. */
export function readSessionEntry(ledger: DelegateLedger, taskId: string): ReuseState | null {
  return ledger.sessions[taskId] ?? null;
}

export type ReuseResolution =
  | { kind: "reuse"; notice: string }
  | { kind: "fresh"; notice: string; drifted: boolean }
  | { kind: "refused"; reason: string };

/** Reuse gate (F5-DS-01/02/03/08): guarded prior state continues; completed/
 * cancelled/Expert never reuse; drift and other ineligibility fall to a
 * fresh revalidated dispatch, never a relaxed resume. Absent state is a
 * fresh dispatch with no prior to consult. */
export function resolveSessionReuse(prior?: ReuseState | null): ReuseResolution {
  if (prior === undefined || prior === null) {
    return { kind: "fresh", notice: "fresh dispatch: no prior session recorded (F5-DS-08)", drifted: false };
  }
  const verdict = validateReuse(prior);
  if (verdict.eligible) {
    return { kind: "reuse", notice: "reuse: continuing prior session with artifacts and remaining budgets intact (F5-DS-01)" };
  }
  const terminal = verdict.reasons.some((r) => r.includes("never reused") || r.includes("always fresh"));
  if (terminal) {
    return { kind: "refused", reason: verdict.reasons.join("; ") };
  }
  const drifted = verdict.reasons.some((r) => r.includes("identity drift"));
  return {
    kind: "fresh",
    notice: drifted
      ? `fresh revalidated dispatch after identity drift, never a relaxed resume (${verdict.reasons.join("; ")})`
      : `fresh dispatch after ineligible prior (${verdict.reasons.join("; ")})`,
    drifted,
  };
}

export interface RolloverRequest {
  checkpoint: RolloverCheckpoint;
  envelopeValid: boolean;
  transcriptCarried: boolean;
}

/** Planned rollover (F5-DS-07): validated envelope + recorded checkpoint,
 * never the transcript; budgets persist and history travels. Throws on an
 * invalid envelope or transcript carry — the delegate path renders the
 * refusal, never launches past it. */
export function requestRollover(req: RolloverRequest): { planned: true; note: string } {
  planRollover(req.checkpoint, req.envelopeValid, req.transcriptCarried);
  persistBudgets(req.checkpoint.remainingBudgets);
  return { planned: true, note: "rollover: fresh dispatch with validated envelope + recorded checkpoint, never the transcript (F5-DS-07)" };
}

/** Crash-budget charging (F5-DS-06): at most two automatic recoveries per
 * task on the delegate ledger; reconcile-first with no confirmed-effect
 * replay; earlier escalation on non-progress, murky effects, or conflict.
 * Throws on replay of a confirmed action; returns the escalate branch (never
 * a silent retry) at the cap or on earlier-escalation signals. */
export function chargeRecovery(
  ledger: DelegateLedger,
  taskId: string,
  signals: RecoverySignals,
  confirmedActions: string[],
  replayRequested: string[],
): { attempt: true; attempts: number } | { escalate: string } {
  const decision = decideRecovery({ attempts: ledger.recoveryUsed[taskId] ?? 0 }, signals, confirmedActions, replayRequested);
  if ("attempt" in decision) ledger.recoveryUsed[taskId] = decision.attempts;
  return decision;
}

/** Named cancel scope (F5-DS-04): the whole run cancels only when explicitly
 * asked; otherwise the refusal throws before anything stops. */
export function scopeNamedCancel(namedTask: string, wholeRun: boolean, wholeRunExplicitlyAsked: boolean): { scoped: true } {
  cancelTask({ namedTask, wholeRun, wholeRunExplicitlyAsked });
  return { scoped: true };
}

/** Restart-after-cancel authorization (F5-DS-04): a user instruction plus a
 * fresh session; without the instruction the refusal throws. Cancelled task
 * ids still never reuse — the fresh session carries a fresh task id. */
export function authorizeRestartAfterCancel(userInstruction: boolean): { fresh: true } {
  return restartAfterCancel(userInstruction);
}

/** Fresh-on-drift backup (F5-DS-02/Q4): a named backup is always a fresh
 * dispatch with logged notice, never an equality exception; revoked rights
 * stay revoked (the park throws). */
export function freshBackupDispatch(namedBackup: string, authorityRevoked: boolean): { fresh: true; notice: string } {
  return dispatchBackup(namedBackup, authorityRevoked);
}

/** Terminal escalation (F5-DS-05 band fix): the unconfirmable stop escalates
 * with the state record — the replacement does not act, never a silent
 * retry loop. */
export function escalateTerminalStop(): { escalate: string } {
  const outcome = releaseOwnership(false, true);
  if ("escalate" in outcome) return outcome;
  throw new Error("unreachable: unconfirmable stop always escalates (F5-DS-05)");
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
 * (F5-DS-03) refuses it forever; restart needs a user instruction plus a
 * fresh task id (F5-DS-04). The named scope guard runs first: a whole-run
 * cancel without an explicit ask throws before anything stops. */
export function cancelDelegate(
  ledger: DelegateLedger,
  handles: Map<string, SpawnHandle>,
  taskId: string,
  opts?: { wholeRun?: boolean; wholeRunExplicitlyAsked?: boolean },
): CancelDelegateOutcome {
  scopeNamedCancel(taskId, opts?.wholeRun ?? false, opts?.wholeRunExplicitlyAsked ?? false);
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
  /** F5 reuse gate: explicit prior session state (overrides the ledger
   * session-map entry when both hold). Absent + no map entry = fresh. */
  priorSession?: ReuseState;
  /** F5-DS-08 validate-before-launch authority. Absent = the workflow gates
   * alone decide (back-compat); present and parked = park, never launch. */
  authority?: LaunchAuthority;
  /** F5-DS-10 outage guard. Explicit false refuses new delegation and new
   * recovery; absent/true proceeds (back-compat). */
  trackerAvailable?: boolean;
  /** F5-DS-07 planned rollover: fresh dispatch with envelope + checkpoint. */
  rollover?: RolloverRequest;
  /** F5-DS-02 drift backup: named model for the fresh dispatch notice. */
  backupModel?: { name: string; authorityRevoked: boolean };
  /** F5-DS-06 crash recovery context: enables the bounded automatic-retry
   * loop (at most two per task, reconcile-first, no replay). Absent =
   * legacy single-shot error on crash (back-compat). */
  recovery?: { signals: RecoverySignals; confirmedActions: string[]; replayRequested: string[] };
  /** F5-DS-05 handover gate: stop/safe-isolation must confirm before the
   * replacement owns the work; unconfirmable stop escalates, never launches. */
  handover?: { oldStoppedOrIsolated: boolean; attemptsExhausted: boolean };
  /** F5-DS-04 restart intent after cancel: validated, but the cancelled task
   * id still never reuses — the fresh session needs a fresh task id. */
  restart?: { userInstruction: boolean };
  /** F3 authority gates (SD-01/07/11): REQUIRED — absent means the spawn is
   * refused fail-closed, never the legacy silent bypass. The Dispatcher's
   * plan/requirements task spawns first (tiny with its compact record); the
   * approval records per SD-01; then the implementation spawn carries it. */
  workflow?: DispatchGateContext;
  /** SD-05 Beads-link forgery check for the tiny path (tests inject fakes;
   * the tool path reads live). Absent = shape-only check as before. */
  beadsLinkLookup?: (issueId: string) => BeadsLinkLive;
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
  // F3-TIER-01: independently recompute the tier floor from the envelope
  // observables (touch-set size, protected-path overlap; unattested flags
  // abstain here — the tool path enforces those). The effective tier is the
  // MAX: a claimed tier can only be RAISED, never lowered.
  const recomputed = recomputeEffectiveTier(req.workflow.tier, {
    touchSetText: env.touchSet,
    envelopeText: [env.touchSet, env.objective, env.requirements, env.constraints].join("\n"),
    externalServices: false,
    irreversibleEffects: false,
    ambiguous: false,
    gitReversible: null,
  });
  const workflow: DispatchGateContext = recomputed.raised
    ? { ...req.workflow, tier: recomputed.tier, tierRaiseNote: `tier raised ${req.workflow.tier} to ${recomputed.tier} on recomputed signals (${recomputed.reasons.join("; ")}) (F3-TIER-01)` }
    : req.workflow;
  const raiseSuffix = workflow.tierRaiseNote !== undefined ? ` — ${workflow.tierRaiseNote}` : "";
  // F3-APPR-02: re-validate the approval binding at spawn (task id AND
  // revision must match the current spawn; a mismatch denies as stale).
  if (workflow.approval !== null) {
    if (workflow.approval.taskId !== env.taskId || workflow.approval.specRevision !== env.specRevision) {
      return `refuse: dispatch_task ${env.taskId} not launched — stale approval: the record binds task ${workflow.approval.taskId} revision ${workflow.approval.specRevision}, the spawn is task ${env.taskId} revision ${env.specRevision} — re-approve (F3-SD-01/F3-APPR-02)`;
    }
    // F3-APPR-02 replay protection: the record is consumed at spawn — a
    // second spawn on the same record denies.
    if (ledger.consumedApprovals.includes(approvalKey(env.taskId, workflow.approval))) {
      return `refuse: dispatch_task ${env.taskId} not launched — approval already consumed — re-approve (F3-SD-01/F3-APPR-02)`;
    }
  }
  // SD-05: the tiny compact record's Beads link validates live (existence +
  // task match); a broken or forged link denies the tiny path.
  if (workflow.tier === "tiny" && workflow.compact !== null && req.beadsLinkLookup !== undefined) {
    try {
      validateTinyBeadsLink(workflow.compact, env.taskId, env.specRevision, req.beadsLinkLookup);
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  try {
    authorizeDispatch(workflow);
  } catch (err) {
    return `park: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}${raiseSuffix}`;
  }
  // F5 pre-launch gates (validate before any launch; revoked/insufficient
  // authority parks, tracker outage refuses — F5-DS-08/10). Optional fields
  // only: absent keeps the workflow-gate behavior above (back-compat).
  if (req.trackerAvailable === false) {
    const gate = guardTrackerAccess(false);
    if ("refused" in gate) return `refuse: dispatch_task ${env.taskId} not launched — ${gate.refused}`;
  }
  if (req.authority !== undefined) {
    const verdict = validateLaunchAuthority(req.authority);
    if ("parked" in verdict) return `park: dispatch_task ${env.taskId} not launched — ${verdict.parked}`;
  }
  try {
    requireRevisionEnvelope(env.specRevision !== "");
  } catch (err) {
    return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
  }
  // F5-DS-05 handover gate: stop/safe-isolation confirms before the
  // replacement owns the work; the unconfirmable stop escalates (terminal
  // handover) and never launches.
  if (req.handover !== undefined) {
    try {
      const handover = releaseOwnership(req.handover.oldStoppedOrIsolated, req.handover.attemptsExhausted);
      if ("escalate" in handover) {
        return `escalate: dispatch_task ${env.taskId} not launched — ${handover.escalate} (terminal handover; the replacement does not act, F5-DS-05)`;
      }
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  // F5-DS-01/02/03/08 reuse gates: the session map (explicit prior state
  // wins over the ledger entry) is consulted BEFORE spawning.
  const mapped: ReuseState | undefined = ledger.sessions[env.taskId];
  const prior = req.priorSession ?? mapped;
  let sessionNote = "";
  if (prior !== undefined) {
    const resolution = resolveSessionReuse(prior);
    if (resolution.kind === "refused") {
      return `refuse: dispatch_task ${env.taskId} not launched — ${resolution.reason}`;
    }
    if (resolution.kind === "reuse") {
      sessionNote = resolution.notice;
    } else if (resolution.drifted && req.backupModel !== undefined) {
      // F5-DS-02/Q4 drift: a named backup is a FRESH dispatch with logged
      // notice, never an equality exception.
      try {
        const backup = freshBackupDispatch(req.backupModel.name, req.backupModel.authorityRevoked);
        sessionNote = `${resolution.notice} — ${backup.notice}`;
      } catch (err) {
        return `park: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
      }
    } else {
      sessionNote = resolution.notice;
    }
  }
  // F5-DS-04 restart intent: validated, but the cancelled task id still
  // never reuses — the budget bar below parks it; the fresh session needs
  // a fresh task id.
  if (req.restart !== undefined && ledger.cancelled.includes(env.taskId)) {
    try {
      authorizeRestartAfterCancel(req.restart.userInstruction);
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  // F5-DS-07 planned rollover: validated envelope + recorded checkpoint,
  // never the transcript. The refusal throws before anything spawns.
  let rolloverNote = "";
  if (req.rollover !== undefined) {
    try {
      rolloverNote = requestRollover(req.rollover).note;
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} rollover refused — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  // F5-DS-06 reconcile-first guard before any launch carrying replay
  // context: confirmed actions are never replayed (throws as refusal).
  const signals: RecoverySignals = req.recovery?.signals ?? { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false };
  const confirmedActions: string[] = req.recovery?.confirmedActions ?? [];
  const replayRequested: string[] = req.recovery?.replayRequested ?? [];
  if (req.recovery !== undefined) {
    try {
      decideRecovery({ attempts: 0 }, signals, confirmedActions, replayRequested);
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  const budget = checkDelegateBudget(ledger, env.seat, env.taskId, env.repairCycle, globalCeiling);
  if (!("spawn" in budget)) return `park: dispatch_task ${env.taskId} not launched — ${budget.parked}`;
  let systemPrompt: string;
  try {
    systemPrompt = buildSubagentSystemPrompt(env.seat, env.specRevision).prompt;
  } catch (err) {
    return `refuse: dispatch_task ${env.taskId} — ${err instanceof Error ? err.message : "unknown"}`;
  }
  // F3-APPR-02: consume the approval record at spawn (replay protection).
  if (workflow.approval !== null) ledger.consumedApprovals.push(approvalKey(env.taskId, workflow.approval));
  const extras = [sessionNote, rolloverNote].filter((s) => s !== "").join(" ");
  const extraSuffix = extras === "" ? "" : `\n${extras}`;
  // Spawn with the bounded crash-recovery loop (F5-DS-06): a crashed/timeout
  // spawn gets at most two automatic recoveries per task (the pin, never
  // invented), reconcile-first with no replay; the third refusal and the
  // earlier-escalation branch escalate with the state record, never a silent
  // retry loop. Without recovery context the legacy single-shot error stands.
  let recoveryNote = "";
  for (;;) {
    recordSpawn(ledger, env.seat, env.taskId, env.repairCycle);
    const handle = runner.start("pi", ["-p", "--no-session", "--append-system-prompt", systemPrompt, buildEnvelopePrompt(env, req.cwd)], {
      cwd: req.cwd,
      env: { ...process.env, DISPATCH_SEAT: env.seat, DISPATCH_TASK: env.taskId },
    });
    handles.set(env.taskId, handle);
    let done: { code: number | null; out: string; err: string };
    try {
      done = await handle.wait();
    } finally {
      handles.delete(env.taskId);
      settleSpawn(ledger, env.taskId);
    }
    if (done.code !== 0) {
      const crashedHow = done.err.includes("spawn timeout") ? "timeout" : "crash";
      // Mid-rollover crash (F5-DS-07 band fix): the replacement-after-dispatch
      // crash charges the replacement's task budget.
      const chargeNote = req.rollover === undefined
        ? ""
        : ` mid-rollover crash charged to ${chargeMidRolloverCrash("replacement-after-dispatch")} (F5-DS-07);`;
      if (req.recovery === undefined) {
        return `error: dispatch_task ${env.taskId} (${env.seat}) spawn exited ${String(done.code)}: ${done.err === "" ? "no stderr" : done.err} (no blind replay — reconcile live state first, F4-BI-06)`;
      }
      // Outage parks the bounded-reversible unit, never silently re-runs.
      if (req.trackerAvailable === false) {
        return `park: dispatch_task ${env.taskId} ${crashedHow} parked — outage: bounded-reversible unit preserved, never silently re-run (F5-DS-10);${chargeNote}`;
      }
      let decision: { attempt: true; attempts: number } | { escalate: string };
      try {
        decision = chargeRecovery(ledger, env.taskId, signals, confirmedActions, replayRequested);
      } catch (err) {
        return `refuse: dispatch_task ${env.taskId} recovery refused — ${err instanceof Error ? err.message : "unknown"}`;
      }
      if ("escalate" in decision) {
        return `escalate: dispatch_task ${env.taskId} ${crashedHow} — ${decision.escalate} (state record preserved; never a silent retry loop, F5-DS-06);${chargeNote}`;
      }
      recoveryNote += ` recovery attempt ${decision.attempts} of max ${MAX_AUTO_RECOVERY_PER_TASK} (reconcile-first, no replay);${chargeNote}`;
      continue;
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
    const kind = composeReviewKindForTier(workflow.tier);
    const review = routeTierReview(
      workflow.tier,
      { output: done.out, caseId: env.taskId, promotion: "proposed", kind },
      buildCouncilSink(),
    );
    const reviewLine =
      review.verification === "dispatcher-self"
        ? `review: dispatcher-self (tiny compact, F3-SD-05)`
        : `review: ${review.verification} — ${review.disclosure}`;
    const recoverySuffix = recoveryNote === "" ? "" : `\n${recoveryNote.trim()}`;
    return `ok: dispatch_task ${env.taskId} (${env.seat}) returned report:\n${bound(done.out)}\n${reviewLine}${raiseSuffix}${extraSuffix}${recoverySuffix}`;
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
 * validated live via the records shape checks. F3-TIER-01: the effective tier
 * recomputes from the envelope observables plus the supplied flags (raise-
 * only); F3-APPR-02: the approval binds the host-side task id and revision
 * (never caller-supplied). */
function buildToolWorkflow(
  taskId: string,
  p: Record<string, unknown>,
  envelope: DispatchEnvelope,
  opts?: { gitReversible?: boolean | null },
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
  // F3-TIER-01: recompute the effective tier from the envelope observables
  // plus the Dispatcher-attested flags. MAX-composition: the claimed tier can
  // only be RAISED, never lowered — a tiny claim over a wide touch set, blast
  // radius, ambiguity, or a non-revert-clean tree raises (fail closed).
  const recomputed = recomputeEffectiveTier(tier, {
    touchSetText: envelope.touchSet,
    envelopeText: [envelope.touchSet, envelope.objective, envelope.requirements, envelope.constraints].join("\n"),
    externalServices: boolParam(p, "externalServices") === true,
    irreversibleEffects: boolParam(p, "irreversibleEffects") === true,
    ambiguous: boolParam(p, "ambiguous") === true,
    gitReversible: opts?.gitReversible ?? null,
  });
  const effectiveTier = recomputed.tier;
  const tierRaiseNote = recomputed.raised
    ? `tier raised ${tier} to ${effectiveTier} on recomputed signals (${recomputed.reasons.join("; ")}) (F3-TIER-01)`
    : undefined;
  const approvalRaw = objParam(p, "approval");
  let approval: CombinedApproval | null = null;
  if (approvalRaw !== undefined) {
    const surfaced = approvalRaw["consequentialChoicesSurfaced"];
    if (surfaced !== true) {
      return `refuse: dispatch_task ${taskId} not launched — approval refused until consequential choices surface first (F3-SD-02)`;
    }
    // F3-APPR-02: the binding is host-side (the tool's own task id and the
    // envelope revision) — never caller-supplied, never forgeable.
    approval = {
      taskId,
      specRevision: envelope.specRevision,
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
      if (effectiveTier === "heavy") {
        checkHeavyRecord({
          ...base,
          consultRefs: arrParam(p, "recordConsultRefs") ?? [],
          councilVerdictRef: strParam(p, "recordCouncilVerdictRef") ?? "",
        });
      } else if (effectiveTier === "standard") {
        checkStandardRecord(base);
      }
    } catch (err) {
      return `refuse: dispatch_task ${taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  const waiverKinds = arrParam(p, "waiverKinds") ?? [];
  return { tier: effectiveTier, approval, compact, impact, waiverKinds, tierRaiseNote };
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
      // the approval records, then the implementation spawn. F3-TIER-01: the
      // git reversibility probe runs live here (host-side, abstains outside a
      // repo); SD-05: the tiny Beads link reads live (fail-closed).
      // SECURITY: probe/lookup outputs never print — only match, never log.
      const { entries } = parseTouchEntries(envelope.touchSet);
      const workflow = buildToolWorkflow(taskId, p, envelope, { gitReversible: probeGitReversible(c.cwd, entries) });
      if (typeof workflow === "string") return Promise.resolve(textResult(workflow));
      return runDelegate(runner, ledger, handles, { envelope, cwd: c.cwd, workflow, beadsLinkLookup: liveBeadsLinkLookup(c.cwd) }, ceiling).then((text) => textResult(text));
    },
  };
}
