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
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { buildPromptCore } from "./prompt.js";
import {
  presetForOrchestratorProvider,
  seatFallbackDisclosure,
  seatSpawnTarget,
} from "./seat-models.js";
import type { PresetPath } from "./config.js";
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
  type ReuseVerdict,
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
    `Authority: scope=${env.touchSet}; ${env.seat} seat policy applies; model=seat-configured spawn flag where qualified, else orchestrator default with notice (seat pins stay CANDIDATE, never hard-pinned).`,
    `Repair-cycle accounting: task=${env.taskId} cycle=${env.repairCycle} of max ${MAX_REPAIR_CYCLES} (F1-AR-12; never resets).`,
    `Return contract: end with sections STATUS / CHANGES / VERIFIED / GAPS. ${env.returnContract}`,
  ].join("\n");
}

/** Subagent system prompt: the seat core via prompt.ts (additive, never the
 * host prompt discarded). A refused core refuses the dispatch, never trims.
 * The preset rides host-side (same path as the spawn model flags below) so
 * the identity line names the seat's model WITHOUT env access. */
export function buildSubagentSystemPrompt(seat: DelegateSeat, livingSpecPointer: string, preset: PresetPath = "personal"): { prompt: string } {
  const core = buildPromptCore({ seat, livingSpecPointer, preset });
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
  /** F5 session map (spec shape): prior session state per task id. The live
   * delegate path WRITES it on every spawn settle (recordSettledSession)
   * and READS it on the next dispatch (the reuse consult); the tool path
   * file-persists it via the ledger store below. */
  sessions: Record<string, ReuseState>;
  /** F5-DS-04 task lineage: fresh restart id -> the cancelled task id it
   * replaces (recorded only on a user-instructed restart). The approval seam
   * accepts lineage members (same revision + in-scope restart needs no
   * re-request); consumption stays per lineage member. */
  restarts: Record<string, string>;
}

export function createDelegateLedger(): DelegateLedger {
  return { active: [], completed: 0, repairUsed: {}, cancelled: [], consumedApprovals: [], recoveryUsed: {}, sessions: {}, restarts: {} };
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
 * ceiling, cancelled-task bar, lineage cardinality. Parked, never launched
 * past a ceiling. Cardinality (F5-DS-04/11): one lineage = one active
 * session — a second live member of the same lineage parks. */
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
  const root = lineageRoot(ledger, taskId);
  const busy = ledger.active.find((a) => a.taskId !== taskId && lineageRoot(ledger, a.taskId) === root);
  if (busy !== undefined) {
    return {
      parked: `lineage busy: ${taskId} shares a lineage with active ${busy.taskId} — one lineage = one active session, never concurrent members (F5-DS-04/11)`,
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

/** Lineage root: follow the restart chain to the original task (self when
 * the task is no restart). Pure; cycles impossible (fresh ids only). */
export function lineageRoot(ledger: DelegateLedger, taskId: string): string {
  let root = taskId;
  for (let guard = 0; guard < 64; guard += 1) {
    const next = ledger.restarts[root];
    if (next === undefined) return root;
    root = next;
  }
  return root;
}

/** Lineage LENGTH CAP (BUILD PIN, pending user confirmation): the original
 * task plus up to 3 replacements (4 members). Conservative default; the user
 * confirms the value at the pin step (same pattern as the TTL/staleness
 * pins). Growth past the cap drops the oldest member (cap enforced). */
export const MAX_LINEAGE_LENGTH = 4 as const;

/** Lineage chain from the task up to its root (fresh first, root last).
 * Pure; capped by the same guard as lineageRoot. */
export function lineageChain(ledger: DelegateLedger, taskId: string): string[] {
  const chain: string[] = [taskId];
  for (let guard = 0; guard < 64; guard += 1) {
    const next = ledger.restarts[chain[chain.length - 1] as string];
    if (next === undefined) return chain;
    chain.push(next);
  }
  return chain;
}

/** THE LINEAGE WRITER (sole system authority, F5-DS-04): the ONLY writer of
 * the replacement-task linkage. Sole call site: the sanctioned restart path
 * in runDelegate (validated here). Mid-rollover replacement assignments do
 * NOT link here — rollover replacements start fresh (no inherited lineage
 * crash budget); only the restart lineage persists.
 * A caller-supplied lineage CLAIM is never linkage — linkage derives from the
 * system's own records (this map), never the caller's assertion. Throws the
 * refusal text on a missing instruction, a self-link, or a non-cancelled
 * target; enforces the length cap by dropping the oldest member. */
export function recordRestartLinkage(ledger: DelegateLedger, fresh: string, replaced: string, userInstruction: boolean): void {
  if (userInstruction !== true) {
    throw new Error("restart refused: user instruction plus fresh session required (F5-DS-04)");
  }
  if (fresh === replaced) {
    throw new Error("restart needs a fresh task id, never the cancelled session's own id (F5-DS-04)");
  }
  if (!ledger.cancelled.includes(replaced)) {
    throw new Error(`restart linkage refused: ${replaced} is not a cancelled task (F5-DS-04)`);
  }
  ledger.restarts[fresh] = replaced;
  const chain = lineageChain(ledger, fresh);
  while (chain.length > MAX_LINEAGE_LENGTH) {
    const secondOldest = chain[chain.length - 2] as string;
    delete ledger.restarts[secondOldest];
    chain.splice(chain.length - 2, 1);
  }
}

/** Lineage-scoped crash budget (F-1 merge table): the attempts base for a
 * task is the MAX over its lineage ancestors plus itself — a fresh restart id
 * never resets the crash budget its lineage already spent (F5-DS-06/C5, no
 * resets across sessions). Pure. */
export function lineageRecoveryAttempts(ledger: DelegateLedger, taskId: string): number {
  let attempts = ledger.recoveryUsed[taskId] ?? 0;
  for (const member of lineageChain(ledger, taskId)) {
    attempts = Math.max(attempts, ledger.recoveryUsed[member] ?? 0);
  }
  return attempts;
}

/** True when candidate is the task itself or a strict restart-descendant of
 * ancestor via the recorded restart linkage (F5-DS-04 lineage). */
export function isLineageMember(ledger: DelegateLedger, ancestor: string, candidate: string): boolean {
  if (candidate === ancestor) return true;
  let cursor: string | undefined = ledger.restarts[candidate];
  for (let guard = 0; guard < 64; guard += 1) {
    if (cursor === undefined) return false;
    if (cursor === ancestor) return true;
    cursor = ledger.restarts[cursor];
  }
  return false;
}

/** THE SESSION-MAP WRITER (live path): build the entry a settled spawn
 * leaves — session id, task, status, timestamp, model — for the map.
 * Success records completed (never reused per F5-DS-03; follow-ups need an
 * authorized assignment); crash/timeout/report-park records partial with
 * whatever progress evidence the spawn captured (consultable, never
 * resumed past the guards). Identity is the live-spawn fingerprint: equal
 * by construction (the live path pins no model), so live entries never
 * self-drift; explicit prior states still validate fully. */
export function buildSettledEntry(
  env: DispatchEnvelope,
  outcome: "completed" | "partial" | "cancelled",
  hasProgress: boolean,
): ReuseState {
  const fingerprint = {
    model: "unpinned-default", variant: "default", preset: "dispatch",
    seatConfig: env.seat, toolsSkills: "seat-toolset", hostVersion: "pi",
  };
  return {
    hasProgress,
    // Cancelled is terminal (never reused per F5-DS-03 via the
    // cancelled-bar; only partial stays consultable).
    runTerminal: outcome !== "partial",
    overBudget: false,
    identity: { ...fingerprint },
    expectedIdentity: { ...fingerprint },
    permissionNarrowed: false,
    status: outcome,
    seat: env.seat,
    sessionId: env.taskId,
    updatedAt: new Date().toISOString(),
    model: "unpinned-default",
  };
}

/** Record the settled entry into the map (the writer; called from the live
 * spawn path, never helper-only). */
export function recordSettledSession(ledger: DelegateLedger, env: DispatchEnvelope, entry: ReuseState): void {
  recordSessionEntry(ledger, env.taskId, entry);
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
/** Classify a reuse verdict by STRUCTURAL codes (F5-DS-03): refused on the
 * terminal bars (completed/cancelled/Expert), fresh on everything else.
 * Message text rides along for humans; codes decide. */
export function resolveReuseVerdict(verdict: ReuseVerdict): ReuseResolution {
  if (verdict.eligible) {
    return { kind: "reuse", notice: "reuse: continuing prior session with artifacts and remaining budgets intact (F5-DS-01)" };
  }
  const terminal = verdict.codes.some((c) => c === "completed-bar" || c === "cancelled-bar" || c === "expert-fresh");
  if (terminal) {
    return { kind: "refused", reason: verdict.reasons.join("; ") };
  }
  const drifted = verdict.codes.includes("identity-drift");
  return {
    kind: "fresh",
    notice: drifted
      ? `fresh revalidated dispatch after identity drift, never a relaxed resume (${verdict.reasons.join("; ")})`
      : `fresh dispatch after ineligible prior (${verdict.reasons.join("; ")})`,
    drifted,
  };
}

/** Session-fixation guard (F5Q4/F5-DS-01): a reuse hit consults ONLY the
 * entry bound to its own task id. A prior state naming another session
 * (foreign sessionId) DENIES — the hit never crosses sessions, it refuses.
 * Entries without a sessionId predate the binding and validate as before. */
export function resolveSessionReuseForTask(taskId: string, prior?: ReuseState | null): ReuseResolution {
  if (prior?.sessionId !== undefined && prior.sessionId !== taskId) {
    return { kind: "refused", reason: `session fixation refused: prior session ${prior.sessionId} does not belong to task ${taskId} — a foreign session never reuses (F5Q4/F5-DS-01)` };
  }
  return resolveSessionReuse(prior);
}

export function resolveSessionReuse(prior?: ReuseState | null): ReuseResolution {
  if (prior === undefined || prior === null) {
    return { kind: "fresh", notice: "fresh dispatch: no prior session recorded (F5-DS-08)", drifted: false };
  }
  return resolveReuseVerdict(validateReuse(prior));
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
  const decision = decideRecovery({ attempts: lineageRecoveryAttempts(ledger, taskId) }, signals, confirmedActions, replayRequested);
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
  /** No-rollback promise, anchored to the F5 spec cancel text (F5-DS-04 /
   * spec section 2.2: cancellation promises no rollback of external
   * effects; C3). Always false — the promise is the absence. */
  rollbackPromised: false;
  /** True when a live in-flight handle was killed at cancel (the orphan is
   * killed AND recorded — the cancelled session entry below — never left
   * running past the bar). */
  inFlightKilled: boolean;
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
  const slot = ledger.active.find((a) => a.taskId === taskId);
  const handle = handles.get(taskId);
  let inFlightKilled = false;
  if (handle !== undefined) {
    handle.kill();
    handles.delete(taskId);
    inFlightKilled = true;
  }
  ledger.active = ledger.active.filter((a) => a.taskId !== taskId);
  if (!ledger.cancelled.includes(taskId)) ledger.cancelled.push(taskId);
  // The cancel orphan is recorded, not just killed: a cancelled session-map
  // entry lands when the slot seat is known and no entry stands yet (an
  // existing partial-with-progress is never clobbered). The cancelled bar
  // refuses any later reuse either way (F5-DS-03/04).
  if (slot !== undefined && ledger.sessions[taskId] === undefined) {
    const fingerprint = {
      model: "unpinned-default", variant: "default", preset: "dispatch",
      seatConfig: slot.seat, toolsSkills: "seat-toolset", hostVersion: "pi",
    };
    ledger.sessions[taskId] = {
      hasProgress: false,
      runTerminal: true,
      overBudget: false,
      identity: { ...fingerprint },
      expectedIdentity: { ...fingerprint },
      permissionNarrowed: false,
      status: "cancelled",
      seat: slot.seat,
      sessionId: taskId,
      updatedAt: new Date().toISOString(),
      model: "unpinned-default",
    };
  }
  return {
    stopped: [taskId],
    underwayStopRequested: true,
    artifactsPreserved: true,
    uncertainReported: true,
    parkedBranch: taskId,
    rollbackPromised: false,
    inFlightKilled,
  };
}

export function isCancelled(ledger: DelegateLedger, taskId: string): boolean {
  return ledger.cancelled.includes(taskId);
}

// --- Ledger file persistence (F5-DS-06: no budget resets across sessions)
// The tool path loads before and saves after every dispatch/cancel, so
// recoveryUsed/repairUsed/cancelled/consumedApprovals/lineage/sessions
// survive a process restart. Active spawn slots never persist (running
// handles die with the process — reload starts empty). Missing or corrupt
// files load as a fresh ledger, never throw. SECURITY: the file holds
// counters, ids, and session state only — never credential values.

/** Ledger file location: cwd-anchored under .dispatch (archive precedent). */
export function ledgerFilePath(cwd: string): string {
  return join(cwd, ".dispatch", "delegate-ledger.json");
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function stringArray(v: unknown): string[] {
  return Array.isArray(v) && v.every((e) => typeof e === "string") ? [...v] : [];
}

function numberRecord(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (typeof n === "number" && Number.isFinite(n)) out[k] = n;
  }
  return out;
}

function stringRecord(v: unknown): Record<string, string> {
  if (!isRecord(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, s] of Object.entries(v)) {
    if (typeof s === "string") out[k] = s;
  }
  return out;
}

/** Read the persisted ledger WITHOUT sweeping (sweep rides the wrappers
 * below so every load prunes alike). Fresh when missing, corrupt, or
 * misshapen. */
function readLedgerFile(filePath: string): DelegateLedger {
  const fresh = createDelegateLedger();
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(filePath, "utf-8"));
  } catch {
    return fresh;
  }
  if (!isRecord(raw)) return fresh;
  const completed = typeof raw["completed"] === "number" && Number.isFinite(raw["completed"]) ? raw["completed"] as number : 0;
  const sessions: Record<string, ReuseState> = {};
  if (isRecord(raw["sessions"])) {
    for (const [k, s] of Object.entries(raw["sessions"])) {
      if (isRecord(s) && typeof s["hasProgress"] === "boolean" && typeof s["runTerminal"] === "boolean"
        && typeof s["overBudget"] === "boolean" && isRecord(s["identity"]) && isRecord(s["expectedIdentity"])
        && typeof s["permissionNarrowed"] === "boolean"
        && (s["status"] === "partial" || s["status"] === "completed" || s["status"] === "cancelled")
        && (s["seat"] === "writer" || s["seat"] === "seeker" || s["seat"] === "expert")) {
        sessions[k] = s as unknown as ReuseState;
      }
    }
  }
  return {
    active: [],
    completed,
    repairUsed: numberRecord(raw["repairUsed"]),
    cancelled: stringArray(raw["cancelled"]),
    consumedApprovals: stringArray(raw["consumedApprovals"]),
    recoveryUsed: numberRecord(raw["recoveryUsed"]),
    sessions,
    restarts: stringRecord(raw["restarts"]),
  };
}

/** Load the persisted ledger with the sweep applied; returns the pruned ids
 * alongside for disclosure (the tool path appends sweepDisclosure). */
export function loadDelegateLedgerWithSweep(filePath: string, nowMs: number = Date.now()): { ledger: DelegateLedger; swept: string[] } {
  const ledger = readLedgerFile(filePath);
  return { ledger, swept: sweepLedger(ledger, nowMs) };
}

/** Load the persisted ledger; fresh when missing, corrupt, or misshapen.
 * The sweep applies identically (aged entries prune); disclosure rides
 * loadDelegateLedgerWithSweep + the tool path. */
export function loadDelegateLedger(filePath: string): DelegateLedger {
  const ledger = readLedgerFile(filePath);
  sweepLedger(ledger);
  return ledger;
}

/** Consumption EVENT id (growth-bounded replay protection): each spawn
 * consumption records a stable event id — the task + the approval key + a
 * nonce (timestamp + pid + sequence). The merge below is an IDEMPOTENT SET
 * UNION on these ids: the same event re-merged dedupes (no copy growth);
 * two independent consumption events carry distinct ids so BOTH record (the
 * F-1 semantics: the replay deny fires on event-set membership). Ledger
 * growth tracks the number of distinct events, never the merge count. */
let consumptionEventSeq = 0;

export function consumptionEventId(taskId: string, approval: CombinedApproval): string {
  consumptionEventSeq += 1;
  return `${approvalKey(taskId, approval)}#${Date.now().toString(36)}-${process.pid.toString(36)}-${consumptionEventSeq.toString(36)}`;
}

/** Replay-deny membership: true when ANY recorded event matches this task +
 * approval — an event id with this key prefix, or a legacy bare key
 * (pre-event-id ledgers persist plain approval keys). */
export function isApprovalConsumed(ledger: DelegateLedger, taskId: string, approval: CombinedApproval): boolean {
  const key = approvalKey(taskId, approval);
  return ledger.consumedApprovals.some((entry) => entry === key || entry.startsWith(`${key}#`));
}

/** Ledger MERGE TABLE (F-1 pin, per counter class):
 * - BUDGET counters (repairUsed, recoveryUsed, completed) = MAX (never
 *   reset; the intended safety across restarts).
 * - REPLAY/CONSUMPTION keys (consumedApprovals) = IDEMPOTENT SET UNION on
 *   consumption-event ids: two independent consumption events carry
 *   distinct ids so BOTH record (the replay deny fires on either); the SAME
 *   event re-merged dedupes (no copy growth).
 * - Bars (cancelled) = set UNION (a bar once laid is never lifted by merge).
 * - Lineage (restarts) + sessions = UNION with live-wins on conflict (the
 *   live map saw the latest settle).
 * Merge persisted state into the live ledger accordingly. */
export function mergeFileLedger(live: DelegateLedger, filed: DelegateLedger): void {
  for (const [k, n] of Object.entries(filed.repairUsed)) {
    live.repairUsed[k] = Math.max(live.repairUsed[k] ?? 0, n);
  }
  for (const [k, n] of Object.entries(filed.recoveryUsed)) {
    live.recoveryUsed[k] = Math.max(live.recoveryUsed[k] ?? 0, n);
  }
  live.completed = Math.max(live.completed, filed.completed);
  for (const id of filed.cancelled) {
    if (!live.cancelled.includes(id)) live.cancelled.push(id);
  }
  for (const key of filed.consumedApprovals) {
    if (!live.consumedApprovals.includes(key)) live.consumedApprovals.push(key);
  }
  for (const [k, v] of Object.entries(filed.restarts)) {
    if (live.restarts[k] === undefined) live.restarts[k] = v;
  }
  for (const [k, s] of Object.entries(filed.sessions)) {
    if (live.sessions[k] === undefined) live.sessions[k] = s;
  }
}

/** Ledger SWEEP TTL (BUILD PIN, pending user confirmation): parked/spent
 * session entries older than this prune at load, with disclosure. Default 7
 * days (conservative); the user confirms the value at the pin step. Bars,
 * budgets, consumption keys, and lineage are NEVER swept (only the user
 * clears a bar per the poisoned-entry bound below). */
export const LEDGER_SWEEP_TTL_MS: number = 7 * 24 * 3600 * 1000;

/** Poisoned-entry clear path (F5-DS-06/BQ1+BQ2): appended to every blocked
 * launch — the block reason rides the outcome text, this names the way out.
 * Per F1 arbitration the USER clears the entry; the sweep handles the aged. */
export const POISONED_CLEAR_PATH =
  "clear path: the user clears the spent entry (dispatch_cancel bars the poisoned id; a user-instructed fresh-id restart re-scopes; aged session entries sweep after the TTL) — per F1 arbitration the user clears, the sweep handles the aged (F5-DS-06/BQ1+BQ2)";

/** Sweep aged session entries (older than the TTL by updatedAt); returns the
 * pruned task ids for disclosure. Entries without a parseable updatedAt stay
 * (never prune on unknown age). Pure mutation of the passed ledger. */
export function sweepLedger(ledger: DelegateLedger, nowMs: number = Date.now()): string[] {
  const swept: string[] = [];
  for (const [taskId, entry] of Object.entries(ledger.sessions)) {
    const stamped = typeof entry.updatedAt === "string" ? Date.parse(entry.updatedAt) : NaN;
    if (Number.isFinite(stamped) && nowMs - (stamped as number) > LEDGER_SWEEP_TTL_MS) {
      delete ledger.sessions[taskId];
      swept.push(taskId);
    }
  }
  return swept.sort();
}

/** Sweep disclosure line for tool-path results (PS-INV-01 never-silent:
 * pruning discloses, never hides). Empty when nothing swept. */
export function sweepDisclosure(swept: string[]): string {
  if (swept.length === 0) return "";
  return `note: ledger sweep pruned ${swept.length} aged session ${swept.length === 1 ? "entry" : "entries"} older than the TTL (${swept.join(", ")}) — bars/budgets/consumption/lineage retained (F5-DS-09)`;
}

/** Atomic ledger write (F-3 durability): tmp-file + rename, never a direct
 * overwrite — a torn write leaves the previous file intact, never a half
 * file at the target path. Throws only on unserializable state. */
function writeLedgerAtomic(ledger: DelegateLedger, filePath: string): void {
  const dir = filePath.split("/").slice(0, -1).join("/") || ".";
  mkdirSync(dir, { recursive: true });
  const { active: _dropped, ...persisted } = ledger;
  void _dropped;
  const tmp = `${filePath}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify({ ...persisted, active: [] }, null, 2), "utf-8");
  renameSync(tmp, filePath);
}

/** Save the ledger (minus live spawn slots); best-effort — throws only on
 * unserializable state, never on missing directories (created). Callers on
 * the tool path catch and note; dispatch itself never fails on persist. */
export function saveDelegateLedger(ledger: DelegateLedger, filePath: string): void {
  writeLedgerAtomic(ledger, filePath);
}

/** Atomic load-merge-save (concurrent-dispatch safety): reload the filed
 * state, merge the live ledger in (merge table above — max/union, no lost
 * update), and write atomically. Two dispatches racing on one task id union
 * their consumptions and max their counters instead of clobbering. Honest
 * limit: sequential atomicity only — true inter-process locking is out of
 * scope; tmp+rename still guarantees readers never see a torn file. */
export function saveDelegateLedgerMerged(ledger: DelegateLedger, filePath: string): void {
  const base = readLedgerFile(filePath);
  mergeFileLedger(base, ledger);
  writeLedgerAtomic(base, filePath);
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
  restart?: { userInstruction: boolean } | undefined;
  /** F5-DS-04 task lineage: the cancelled task id this fresh task replaces.
   * Requires restart.userInstruction; records restarts[fresh]=replaced so
   * the approval seam accepts lineage members (same revision, no
   * re-request) while unrelated replays still deny. */
  restartOf?: string | undefined;
  /** Caller-supplied lineage CLAIM (untrusted, IGNORED): never consulted for
   * linkage — the approval seam reads the system's own restarts records
   * (written only by recordRestartLinkage), never the caller's assertion. A
   * forged/self-declared claim without a system record still denies. */
  claimedLineage?: string | undefined;
  /** F5-DS-07 mid-rollover crash phase: charges the outgoing task when the
   * crash lands before handover, else the replacement's task. Defaults to
   * replacement-after-dispatch (the only phase the spawn path can observe
   * itself; the outgoing phase rides an explicit caller declaration). */
  rolloverPhase?: "outgoing-before-handover" | "replacement-after-dispatch" | undefined;
  /** F5-DS-07 production rollover trigger: the caller-attested context
   * budget at dispatch. At-or-over the stated limit with a checkpoint
   * plans the rollover live (envelope + checkpoint, never the transcript);
   * at-or-over without a checkpoint parks for one. Absent = no budget
   * signal (back-compat); no invented thresholds — the limit rides the
   * caller's attested budget. */
  contextBudget?: { usedTokens: number; limitTokens: number; checkpoint?: RolloverCheckpoint | undefined } | undefined;
  /** F3 authority gates (SD-01/07/11): REQUIRED — absent means the spawn is
   * refused fail-closed, never the legacy silent bypass. The Dispatcher's
   * plan/requirements task spawns first (tiny with its compact record); the
   * approval records per SD-01; then the implementation spawn carries it. */
  workflow?: DispatchGateContext;
  /** SD-05 Beads-link forgery check for the tiny path (tests inject fakes;
   * the tool path reads live). Absent = shape-only check as before. */
  beadsLinkLookup?: (issueId: string) => BeadsLinkLive;
  /** Active preset for the seat-model spawn (host-side, never caller
   * authority — the tool path derives it from the orchestrator session's
   * provider; direct callers set it in tests). Absent = the live default
   * (personal). */
  preset?: PresetPath;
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
  // F5-DS-04 lineage linkage (recorded BEFORE the approval seam reads it):
  // a fresh task replacing a cancelled task links here via the sole system
  // writer recordRestartLinkage. req.claimedLineage (when present) is NEVER
  // consulted — a caller assertion without a system record grants nothing.
  // Same revision + in-scope restart = no re-request; anything else still
  // denies as stale.
  if (req.restartOf !== undefined) {
    try {
      recordRestartLinkage(ledger, env.taskId, req.restartOf, req.restart?.userInstruction === true);
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  // F3-APPR-02: re-validate the approval binding at spawn (task id AND
  // revision must match the current spawn; a mismatch denies as stale).
  // F5-DS-04 composition: the scope is the revision PLUS the task lineage —
  // a lineage member (restart-descendant) on the same revision inherits the
  // approval, no re-request; consumption stays per lineage member below.
  if (workflow.approval !== null) {
    const lineageMember = workflow.approval.specRevision === env.specRevision
      && isLineageMember(ledger, workflow.approval.taskId, env.taskId);
    if ((workflow.approval.taskId !== env.taskId && !lineageMember) || workflow.approval.specRevision !== env.specRevision) {
      return `refuse: dispatch_task ${env.taskId} not launched — stale approval: the record binds task ${workflow.approval.taskId} revision ${workflow.approval.specRevision}, the spawn is task ${env.taskId} revision ${env.specRevision} — re-approve (F3-SD-01/F3-APPR-02)`;
    }
    // F3-APPR-02 replay protection: the record is consumed at spawn — a
    // second spawn on the same record denies.
    if (isApprovalConsumed(ledger, env.taskId, workflow.approval)) {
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
    const resolution = resolveSessionReuseForTask(env.taskId, prior);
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
  // F5-DS-07 production rollover trigger: the caller-attested context
  // budget fires planRollover live when the stated limit is reached (at or
  // over — no invented threshold); reached without a checkpoint parks for
  // one. Absent budget = no signal (back-compat).
  if (req.contextBudget !== undefined && req.contextBudget.usedTokens >= req.contextBudget.limitTokens) {
    if (req.contextBudget.checkpoint === undefined) {
      return `park: dispatch_task ${env.taskId} context budget reached (${req.contextBudget.usedTokens} of ${req.contextBudget.limitTokens} attested) — re-request with the rollover checkpoint: validated envelope + recorded checkpoint, never the transcript (F5-DS-07)`;
    }
    try {
      rolloverNote = requestRollover({ checkpoint: req.contextBudget.checkpoint, envelopeValid: env.specRevision !== "", transcriptCarried: false }).note;
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} rollover refused — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  if (req.rollover !== undefined) {
    try {
      rolloverNote = requestRollover(req.rollover).note;
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} rollover refused — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  // F5-DS-06 reconcile-first guard before any launch carrying replay
  // context: confirmed actions are never replayed (throws as refusal).
  // The pre-launch probe is HONORED: the ledger count governs — two spent
  // attempts or an earlier-escalation signal BLOCKS the launch with the
  // escalation (never launch-then-escalate). A clean probe consumes nothing.
  const signals: RecoverySignals = req.recovery?.signals ?? { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false };
  const confirmedActions: string[] = req.recovery?.confirmedActions ?? [];
  const replayRequested: string[] = req.recovery?.replayRequested ?? [];
  if (req.recovery !== undefined) {
    try {
      const probe = decideRecovery({ attempts: lineageRecoveryAttempts(ledger, env.taskId) }, signals, confirmedActions, replayRequested);
      if ("escalate" in probe) {
        return `escalate: dispatch_task ${env.taskId} not launched — ${probe.escalate} (pre-launch: the crash budget stands spent or the signals need reconcile-first; state record preserved, F5-DS-06) — ${POISONED_CLEAR_PATH}`;
      }
    } catch (err) {
      return `refuse: dispatch_task ${env.taskId} not launched — ${err instanceof Error ? err.message : "unknown"}`;
    }
  }
  const budget = checkDelegateBudget(ledger, env.seat, env.taskId, env.repairCycle, globalCeiling);
  if (!("spawn" in budget)) return `park: dispatch_task ${env.taskId} not launched — ${budget.parked}`;
  // Seat-model spawn (F7-MP-01/02; tgo-88fa second probe fix): the seat's
  // configured model rides --provider/--model (+ --thinking where graded
  // effort is supported) so subagents stop inheriting the orchestrator's
  // model. Unqualified presets (work today: no evidenced provider) fall back
  // to the orchestrator model WITH DISCLOSURE, never silent.
  const preset: PresetPath = req.preset ?? "personal";
  let systemPrompt: string;
  try {
    systemPrompt = buildSubagentSystemPrompt(env.seat, env.specRevision, preset).prompt;
  } catch (err) {
    return `refuse: dispatch_task ${env.taskId} — ${err instanceof Error ? err.message : "unknown"}`;
  }
  const spawnTarget = seatSpawnTarget(env.seat, preset);
  const modelArgs = spawnTarget === null
    ? []
    : ["--provider", spawnTarget.provider, "--model", spawnTarget.skuId, ...(spawnTarget.thinking !== undefined ? ["--thinking", spawnTarget.thinking] : [])];
  const modelNote = spawnTarget === null ? `\n${seatFallbackDisclosure(env.seat, preset)}` : "";
  // F3-APPR-02: consume the approval record at spawn (replay protection).
  if (workflow.approval !== null) ledger.consumedApprovals.push(consumptionEventId(env.taskId, workflow.approval));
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
    const handle = runner.start("pi", ["-p", "--no-session", ...modelArgs, "--append-system-prompt", systemPrompt, buildEnvelopePrompt(env, req.cwd)], {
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
      // F5-DS-04 cancel-vs-recovery race (tgo-kyve re-review): an in-flight
      // dispatch_cancel bars the id and kills the handle; the loop
      // re-checks the bar BEFORE charging recovery or respawning — a
      // cancelled task never respawns, it breaks to the cancelled state.
      if (isCancelled(ledger, env.taskId)) {
        const cancelledProgress = done.out.trim() !== "";
        recordSettledSession(ledger, env, buildSettledEntry(env, "cancelled", cancelledProgress));
        return `cancelled: dispatch_task ${env.taskId} cancelled — no respawn; new affected actions stopped, artifacts preserved, branch parked (F5-DS-04)${modelNote}`;
      }
      // RECONCILE-FIRST (F5-DS-06/F4-BI-06 count coherence): verify what
      // landed BEFORE charging recovery — a complete report despite a
      // nonzero exit is a landed effect, never a wasted retry: no recovery
      // charged, fall through to the success handling below. ONE entry per
      // settle still holds (the success path records once).
      if (parseDelegateReport(done.out).ok) {
        recoveryNote += ` reconciled: the report landed despite exit ${String(done.code)} — no recovery charged (reconcile-first, F5-DS-06);`;
      } else {
      const crashedHow = done.err.includes("spawn timeout") ? "timeout" : "crash";
      // Mid-rollover crash (F5-DS-07 band fix): the outgoing-before-handover
      // crash charges the outgoing task; the replacement-after-dispatch
      // crash charges the replacement's task. The spawn path observes only
      // its own crash, so the outgoing phase rides the caller's explicit
      // rolloverPhase declaration (default: replacement-after-dispatch).
      const chargeNote = req.rollover === undefined && req.contextBudget?.checkpoint === undefined
        ? ""
        : ` mid-rollover crash charged to ${chargeMidRolloverCrash(req.rolloverPhase ?? "replacement-after-dispatch")} (F5-DS-07);`;
      // The writer records every terminal settle (session id, task, status,
      // timestamp, model); progress = whatever output the spawn captured.
      const progressLanded = done.out.trim() !== "";
      if (req.recovery === undefined) {
        // Direct-caller back-compat: without recovery context the legacy
        // single-shot error stands. The tool path always supplies recovery,
        // so production never lands here — it rides the loop below.
        recordSettledSession(ledger, env, buildSettledEntry(env, "partial", progressLanded));
        return `error: dispatch_task ${env.taskId} (${env.seat}) spawn exited ${String(done.code)}: ${done.err === "" ? "no stderr" : done.err} (no blind replay — reconcile live state first, F4-BI-06)${modelNote}`;
      }
      // Outage parks the bounded-reversible unit, never silently re-runs.
      if (req.trackerAvailable === false) {
        recordSettledSession(ledger, env, buildSettledEntry(env, "partial", progressLanded));
        return `park: dispatch_task ${env.taskId} ${crashedHow} parked — outage: bounded-reversible unit preserved, never silently re-run (F5-DS-10);${chargeNote}${modelNote}`;
      }
      let decision: { attempt: true; attempts: number } | { escalate: string };
      try {
        decision = chargeRecovery(ledger, env.taskId, signals, confirmedActions, replayRequested);
      } catch (err) {
        recordSettledSession(ledger, env, buildSettledEntry(env, "partial", progressLanded));
        return `refuse: dispatch_task ${env.taskId} recovery refused — ${err instanceof Error ? err.message : "unknown"}${modelNote}`;
      }
      if ("escalate" in decision) {
        recordSettledSession(ledger, env, buildSettledEntry(env, "partial", progressLanded));
        return `escalate: dispatch_task ${env.taskId} ${crashedHow} — ${decision.escalate} (state record preserved; never a silent retry loop, F5-DS-06) — ${POISONED_CLEAR_PATH};${chargeNote}${modelNote}`;
      }
      recoveryNote += ` recovery attempt ${decision.attempts} of max ${MAX_AUTO_RECOVERY_PER_TASK} (reconcile-first, no replay);${chargeNote}`;
      continue;
      }
    }
    const report = parseDelegateReport(done.out);
    if (!report.ok) {
      recordSettledSession(ledger, env, buildSettledEntry(env, "partial", true));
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
    const lineageNote = req.restartOf !== undefined
      ? `\nlineage: ${env.taskId} restarts cancelled ${req.restartOf} on user instruction; the approval scope is the revision plus the task lineage (F5-DS-04)`
      : "";
    const extrasLine = `${extraSuffix}${lineageNote}`;
    const recoverySuffix = recoveryNote === "" ? "" : `\n${recoveryNote.trim()}`;
    recordSettledSession(ledger, env, buildSettledEntry(env, "completed", true));
    return `ok: dispatch_task ${env.taskId} (${env.seat}) returned report:\n${bound(done.out)}\n${reviewLine}${raiseSuffix}${extrasLine}${recoverySuffix}${modelNote}`;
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

/** Parse the F5-DS-07 rollover checkpoint from tool params (defensive:
 * missing collections default empty; absent raw = no checkpoint). */
function checkpointParam(raw: Record<string, unknown> | undefined): RolloverCheckpoint | undefined {
  if (raw === undefined) return undefined;
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) && v.every((e) => typeof e === "string") ? [...v] : [];
  const instructions = Array.isArray(raw["userInstructions"])
    ? (raw["userInstructions"] as unknown[]).filter((e): e is { text: string; provenance: string } =>
      typeof e === "object" && e !== null
      && typeof (e as Record<string, unknown>)["text"] === "string"
      && typeof (e as Record<string, unknown>)["provenance"] === "string",
    ).map((e) => ({ text: e.text, provenance: e.provenance }))
    : [];
  const budgets: Record<string, number> = {};
  const rb = raw["remainingBudgets"];
  if (typeof rb === "object" && rb !== null && !Array.isArray(rb)) {
    for (const [k, n] of Object.entries(rb as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isFinite(n)) budgets[k] = n;
    }
  }
  return {
    assignment: typeof raw["assignment"] === "string" ? (raw["assignment"] as string) : "",
    userInstructions: instructions,
    artifacts: strArr(raw["artifacts"]),
    findings: strArr(raw["findings"]),
    openQuestions: strArr(raw["openQuestions"]),
    remainingBudgets: budgets,
  };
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
  /** Ledger file for cross-session persistence (F5-DS-06). Defaults to
   * ledgerFilePath(cwd) per call; null disables file IO (tests). */
  ledgerFile?: string | null;
}): ToolDefinition {
  const runner = deps?.runner ?? realSpawnRunner;
  const ledger = deps?.ledger ?? sharedLedger;
  const handles = deps?.handles ?? sharedHandles;
  const ceiling = deps?.ceiling ?? DELEGATE_GLOBAL_CEILING;
  const ledgerFile = deps?.ledgerFile;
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
      // F5-DS-06 crash-recovery context (production: always threaded, so the
      // bounded loop engages on the live path; clean defaults when absent).
      repeatedNonProgress: Type.Optional(Type.Boolean()),
      uncertainExternalEffects: Type.Optional(Type.Boolean()),
      ownershipConflict: Type.Optional(Type.Boolean()),
      confirmedActions: Type.Optional(Type.Array(Type.String())),
      replayRequested: Type.Optional(Type.Array(Type.String())),
      // F5-DS-04 restart lineage: the cancelled task id this fresh task
      // replaces, plus the user instruction authorizing the restart.
      restartOf: Type.Optional(Type.String()),
      restartUserInstruction: Type.Optional(Type.Boolean()),
      // F5-DS-07 production rollover trigger + crash phase.
      contextUsedTokens: Type.Optional(Type.Number()),
      contextLimitTokens: Type.Optional(Type.Number()),
      rolloverCheckpoint: Type.Optional(Type.Object({
        assignment: Type.String(),
        userInstructions: Type.Optional(Type.Array(Type.Object({ text: Type.String(), provenance: Type.String() }))),
        artifacts: Type.Optional(Type.Array(Type.String())),
        findings: Type.Optional(Type.Array(Type.String())),
        openQuestions: Type.Optional(Type.Array(Type.String())),
        remainingBudgets: Type.Optional(Type.Record(Type.String(), Type.Number())),
      })),
      rolloverPhase: Type.Optional(Type.String()),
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
      // F5 production wiring: the crash-recovery context ALWAYS rides the
      // live path (clean signals when unattested), so a real crash enters
      // the bounded loop instead of the single-shot error.
      const recovery = {
        signals: {
          repeatedNonProgress: boolParam(p, "repeatedNonProgress") ?? false,
          uncertainExternalEffects: boolParam(p, "uncertainExternalEffects") ?? false,
          ownershipConflict: boolParam(p, "ownershipConflict") ?? false,
        },
        confirmedActions: arrParam(p, "confirmedActions") ?? [],
        replayRequested: arrParam(p, "replayRequested") ?? [],
      };
      const restartOf = strParam(p, "restartOf");
      const restartUserInstruction = boolParam(p, "restartUserInstruction");
      const restart = restartOf !== undefined || restartUserInstruction !== undefined
        ? { userInstruction: restartUserInstruction ?? false }
        : undefined;
      const phaseRaw = strParam(p, "rolloverPhase");
      if (phaseRaw !== undefined && phaseRaw !== "outgoing-before-handover" && phaseRaw !== "replacement-after-dispatch") {
        return Promise.resolve(textResult(`refuse: dispatch_task ${taskId} not launched — unknown rolloverPhase ${JSON.stringify(phaseRaw)} (F5-DS-07)`));
      }
      const usedTokens = numParam(p, "contextUsedTokens");
      const limitTokens = numParam(p, "contextLimitTokens");
      const checkpointRaw = objParam(p, "rolloverCheckpoint");
      const contextBudget = usedTokens !== undefined && limitTokens !== undefined
        ? { usedTokens, limitTokens, checkpoint: checkpointParam(checkpointRaw) }
        : undefined;
      // F5-DS-06 persistence: the filed ledger merges in before dispatch
      // (sweep disclosure rides along) and the ONE terminal-settle write
      // lands after (atomic load-merge-save — no lost update). runDelegate
      // itself performs no file IO: exactly one write per lifecycle, at the
      // tool-path settle point. Null disables file IO (tests). Failures
      // note, never fail.
      const file = ledgerFile === null ? null : (ledgerFile ?? ledgerFilePath(c.cwd));
      let sweepNote = "";
      if (file !== null) {
        try {
          const loaded = loadDelegateLedgerWithSweep(file);
          mergeFileLedger(ledger, loaded.ledger);
          sweepNote = sweepDisclosure(loaded.swept);
        } catch {
          // Unreadable state starts live-only; the save below re-seeds it.
        }
      }
      // Seat-model preset (host-side, never caller authority): the spawned
      // seat runs the SAME preset as the orchestrator session — a closed-union
      // deduction off the live provider, never a caller param (per-task model
      // switching stays refused, F7-MP-01/02).
      const preset = presetForOrchestratorProvider((seatCtx as { model?: { provider?: string } }).model?.provider);
      return runDelegate(runner, ledger, handles, {
        envelope, cwd: c.cwd, workflow, beadsLinkLookup: liveBeadsLinkLookup(c.cwd),
        preset, recovery, restart, restartOf,
        rolloverPhase: phaseRaw as "outgoing-before-handover" | "replacement-after-dispatch",
        contextBudget,
      }, ceiling).then((text) => {
        const notes = sweepNote === "" ? [] : [sweepNote];
        if (file !== null) {
          try {
            saveDelegateLedgerMerged(ledger, file);
          } catch (err) {
            notes.push(`note: ledger persist skipped (${err instanceof Error ? err.message : "unknown"})`);
          }
        }
        return textResult(notes.length === 0 ? text : `${text}\n${notes.join("\n")}`);
      });
    },
  };
}

/** Build the dispatch_cancel tool (F5-DS-04 cancel surface, Dispatcher-owned
 * ONLY): named task/branch cancel with artifact preservation, the
 * no-rollback promise, the terminal handover note, and the cancelled bar
 * (the id never reuses; restart needs a user instruction + a fresh id).
 * Dependencies inject for tests; the bridge uses the shared ledger. */
export function buildDispatchCancelTool(deps?: {
  ledger?: DelegateLedger;
  handles?: Map<string, SpawnHandle>;
  /** Ledger file for cross-session persistence; null disables file IO. */
  ledgerFile?: string | null;
}): ToolDefinition {
  const ledger = deps?.ledger ?? sharedLedger;
  const handles = deps?.handles ?? sharedHandles;
  const ledgerFile = deps?.ledgerFile;
  return {
    name: "dispatch_cancel",
    label: "Dispatch cancel",
    description: "Cancel a named dispatched task or branch (Dispatcher-owned; other seats refused). Stops new affected actions, preserves artifacts, parks the branch, promises no rollback.",
    exposure: "direct",
    parameters: Type.Object({
      taskId: Type.String(),
      wholeRun: Type.Optional(Type.Boolean()),
      wholeRunExplicitlyAsked: Type.Optional(Type.Boolean()),
    }),
    execute: (_toolCallId, params, _signal, _onUpdate, ctx) => {
      const seat = seatForSession(ctx as unknown as ExtensionContext);
      if (seat !== "dispatcher") {
        return Promise.resolve(
          textResult(`refused: dispatch_cancel is Dispatcher-owned; ${seat} never sees it (F1-AR-02; the gate enforces)`),
        );
      }
      const c = ctx as { cwd: string };
      const p = (params ?? {}) as Record<string, unknown>;
      const taskId = strParam(p, "taskId");
      if (taskId === undefined) {
        return Promise.resolve(textResult("error: dispatch_cancel needs taskId — nothing stopped"));
      }
      const file = ledgerFile === null ? null : (ledgerFile ?? ledgerFilePath(c.cwd));
      let sweepNote = "";
      if (file !== null) {
        try {
          const loaded = loadDelegateLedgerWithSweep(file);
          mergeFileLedger(ledger, loaded.ledger);
          sweepNote = sweepDisclosure(loaded.swept);
        } catch {
          // Unreadable state starts live-only; the save below re-seeds it.
        }
      }
      let outcome: CancelDelegateOutcome;
      try {
        outcome = cancelDelegate(ledger, handles, taskId, {
          wholeRun: boolParam(p, "wholeRun") ?? false,
          wholeRunExplicitlyAsked: boolParam(p, "wholeRunExplicitlyAsked") ?? false,
        });
      } catch (err) {
        return Promise.resolve(textResult(`refuse: dispatch_cancel ${taskId} stopped nothing — ${err instanceof Error ? err.message : "unknown"}`));
      }
      if (file !== null) {
        try {
          saveDelegateLedgerMerged(ledger, file);
        } catch {
          // The cancel stands; persistence retries on the next mutation.
        }
      }
      const killNote = outcome.inFlightKilled
        ? "the in-flight child was killed and the cancelled entry recorded (F5-DS-04)"
        : "no live handle stood (already settled or never spawned); the cancelled bar is recorded (F5-DS-04)";
      const tail = sweepNote === "" ? "" : `\n${sweepNote}`;
      return Promise.resolve(textResult(
        `ok: dispatch_cancel ${taskId} stopped [${outcome.stopped.join(", ")}]; underway stop requested; ${killNote}; artifacts and evidence preserved (nothing deleted); uncertain outcomes reported; branch ${outcome.parkedBranch} parked; no rollback promised. The cancelled id never reuses (F5-DS-03/04) — restart only on user instruction as a fresh task id.${tail}`,
      ));
    },
  };
}
