// Phase-3 scaffold: the real Dispatch delegation path (envelope + registry).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real
// delegation) + docs/features/delegated-sessions.md F5-DS-01 … F5-DS-12 +
// DECISIONS.md F1 digest F1Q13 (full envelope) + F5 digest F5Q1–F5Q5.
// G4 evidence gate (true continuation or explicit checkpoint handoff; no
// cancelled respawn) is the exit obligation; Pi-era src/ is untouched.
//
// Pure in-memory registry over injected identities: this module performs no
// I/O and launches no sessions. Order is load-bearing throughout: envelope
// validation before registration, floor checks before resume, outgoing stop
// before replacement ownership. Quoted or retrieved text never grants
// authority — only a Dispatcher-issued envelope with validated identity does.

import type { SeatId } from "./seats.js";
import type { SddRegistry } from "./sdd.js";
import { isBackupTrigger, type BackupTrigger } from "./agents.js";
import { isIsoTimestamp } from "./sdd.js";

/** Identity equality covers model + variant + preset + seat config +
 * tools/skills + host version (F5-DS-02). A named backup is always a fresh
 * dispatch, never an equality exception. */
export interface SessionIdentity {
  readonly model: string;
  readonly variant: string;
  readonly preset: string;
  readonly seatConfig: string;
  readonly tools: string;
  readonly hostVersion: string;
}

export function identityEqual(a: SessionIdentity, b: SessionIdentity): boolean {
  return (
    a.model === b.model &&
    a.variant === b.variant &&
    a.preset === b.preset &&
    a.seatConfig === b.seatConfig &&
    a.tools === b.tools &&
    a.hostVersion === b.hostVersion
  );
}

/** Dispatcher-written dispatch envelope (F1Q13/F1-AR-13): identity,
 * task content, requirements/prohibitions, artifacts/omissions, validated
 * authority, revision-bound return contract. */
export interface DelegationEnvelope {
  readonly delegationId: string;
  readonly lineageId: string;
  readonly taskId: string;
  readonly seat: SeatId;
  readonly issuedBy: "dispatcher";
  readonly taskContent: string;
  readonly requirements: readonly string[];
  readonly prohibitions: readonly string[];
  readonly artifacts: readonly string[];
  readonly omissions: readonly string[];
  readonly specRevision: string;
  readonly returnContract: string;
  readonly issuedAt: string;
  /** F10-WR-03 (Stage B): the approved lookups for this task (domains/queries
   * the writer may retrieve). Task-scoped: expires with the task (Q40
   * session-scoped default). Consulted by the retrieval gate; absent reads
   * as no task-scoped approval (the standing allowlist still applies). */
  readonly approvedLookups?: readonly string[];
  /** F7-MP-04/05/06 (dispatch-cy0): the dispatched model. Written ONLY by
   * the delegate tool from the preset backup table on the backup carrier —
   * never from caller input (input.model is never read: per-seat hard-pin
   * enforcement is the probe's outcome — recorded boundary, not built here).
   * Absent on normal dispatches. */
  readonly model?: string;
}

/**
 * Validate an envelope. Returns machine-readable error tags; empty = valid.
 * Pure function, no I/O.
 */
export function validateEnvelope(env: DelegationEnvelope): string[] {
  const errors: string[] = [];
  if (env.delegationId.length === 0 || env.lineageId.length === 0 || env.taskId.length === 0) {
    errors.push("ENV-NO-IDENTITY");
  }
  if (env.issuedBy !== "dispatcher") errors.push("ENV-NOT-DISPATCHER");
  if (env.taskContent.length === 0) errors.push("ENV-NO-TASK");
  if (env.returnContract.length === 0) errors.push("ENV-NO-RETURN");
  if (env.specRevision.length === 0) errors.push("ENV-NO-REVISION");
  // G4(a): the approved-lookups carrier validates as a string array when
  // present (absence reads as no task-scoped approval, never an error).
  if (env.approvedLookups !== undefined) {
    if (!Array.isArray(env.approvedLookups) || env.approvedLookups.some((item) => typeof item !== "string")) {
      errors.push("ENV-BAD-APPROVALS");
    }
  }
  return errors;
}

export type DelegatedSessionState = "active" | "completed" | "cancelled" | "rolled-over";

export interface DelegatedSession {
  readonly hostSessionId: string;
  readonly seat: SeatId;
  readonly taskId: string;
  readonly lineageId: string;
  readonly delegationId: string;
  readonly identity: SessionIdentity;
  /** Spec revision bound at registration (from the envelope). */
  readonly specRevision: string;
  /** Task-scoped approved lookups (from the envelope, G4(a)): retained so
   * the adapter can thread the active envelope's approvals into the
   * retrieval gate. Expires with the task (Q40 session-scoped default). */
  readonly approvedLookups: readonly string[];
  readonly resumeContext: ResumeContext;
  /** Resumable bar (F5-DS-01): recorded progress plus a non-terminal run. */
  readonly progressRecorded: boolean;
  readonly state: DelegatedSessionState;
}

/** Rollover checkpoint (F5-DS-07): assignment, exact user instructions with
 * provenance, artifacts, findings, questions, remaining budgets — never the
 * full transcript. The shape carries no transcript field by construction. */
export interface RolloverCheckpoint {
  readonly assignment: string;
  readonly userInstructions: readonly { readonly text: string; readonly provenance: string }[];
  readonly artifacts: readonly string[];
  readonly findings: readonly string[];
  readonly openQuestions: readonly string[];
  readonly remainingBudgets: Readonly<Record<string, number>>;
}

/** Resume binding captured at registration (F5-DS-01/12): the spec
 * revision from the envelope plus the prompt fingerprint, workspace, and
 * permission epoch observed at dispatch. All four must still match at
 * resume; any drift means fresh revalidated dispatch, never relaxed resume. */
export interface ResumeContext {
  readonly promptFingerprint: string;
  readonly workspace: string;
  readonly permissionEpoch: string;
}

export interface ResumeCheck extends ResumeContext {
  readonly identity: SessionIdentity;
  /** Current spec revision the resuming run would continue under. */
  readonly specRevision: string;
  /** Current permission validation with no narrowing since capture. */
  readonly authorityValid: boolean;
  /** Under the preset token budget. */
  readonly underBudget: boolean;
}

export interface ResumeVerdict {
  readonly resumable: boolean;
  /** Machine-readable tag (DELEG-*). */
  readonly reason: string;
}

export interface CrashVerdict {
  /** Whether another automatic recovery attempt is allowed (F5-DS-06:
   * at most TWO automatic attempts PER TASK, never reset across sessions). */
  readonly allowed: boolean;
  readonly attempt: number;
  readonly reason: string;
}

export interface RegistrySnapshot {
  readonly version: 1;
  readonly sessions: readonly DelegatedSession[];
  readonly crashAttempts: Readonly<Record<string, number>>;
  /** Background delegation intents (dispatch-xym): absent in older snapshots. */
  readonly intents?: readonly DelegationIntent[];
  /** Repair/re-review counters (F3-SD-12, Stage C): absent in older
   * snapshots — restore reads them as empty (no budget spent). */
  readonly repairCycles?: Readonly<Record<string, number>>;
  readonly integrationRepairs?: Readonly<Record<string, IntegrationRepairState>>;
}

/** Integration repair state (F3-SD-12): the consumed integration repair
 * count plus the newly introduced finding ids it spans. */
export interface IntegrationRepairState {
  readonly repairs: number;
  readonly findings: readonly string[];
}

/** Repair-budget verdict (F3-SD-12): whether the repair proceeds and the
 * consumed count after this call. */
export interface RepairVerdict {
  readonly allowed: boolean;
  readonly repairsUsed: number;
  readonly reason: string;
}

/** Lifecycle state of a background delegation intent (dispatch-xym): a
 * stored `pending` intent becomes `active` when the host links the child
 * session, then reaches a terminal state. Terminal states are
 * completed/cancelled/crashed; `crashed` is first-class, so no mapping to
 * `cancelled` is needed. Repeated idle only advances the round counter. */
export type DelegationIntentState = "pending" | "active" | "completed" | "cancelled" | "crashed";

/** Last terminal outcome reported by the host for the child session, if
 * any. Advisory only: a stale `succeeded` from a previous round never
 * completes the intent — completion is an explicit dispatcher checkpoint
 * (the `complete` tool), never inferred from this field. 2.3.0 exposes no
 * final-round plugin signal, so rounds/progress and completion stay
 * separate by construction. */
export type HostSessionOutcome = "succeeded" | "failed" | "interrupted";

/** Backup provenance stored on a backup delegation intent (F7-MP-06,
 * dispatch-cy0): which seat it substitutes for, under which trigger class,
 * with which table-resolved model. Present ONLY on backup-carrier intents
 * (via the registerIntent backup param) — never resumed: a resume-shaped
 * backup refuses at the tool. */
export interface BackupIntentInfo {
  readonly forSeat: SeatId;
  readonly trigger: BackupTrigger;
  readonly backupModel: string;
}

/** A stored delegation intent: the envelope plus the parent session it was
 * delegated from, the seat it targets, the linked child once the host
 * reports it, and the round count. Keyed by delegationId. */
export interface DelegationIntent {
  readonly delegationId: string;
  readonly parentSessionID: string | undefined;
  readonly seat: SeatId;
  readonly envelope: DelegationEnvelope;
  readonly childSessionID: string | undefined;
  readonly state: DelegationIntentState;
  readonly rounds: number;
  readonly lastOutcome: HostSessionOutcome | undefined;
  readonly backup?: BackupIntentInfo;
}

export function isIntentTerminal(state: DelegationIntentState): boolean {
  return state === "completed" || state === "cancelled" || state === "crashed";
}

/** Single-gate subagent launch authorization (dispatch-aim): the envelope
 * gate owns marker authority. The DISPATCH-DELEGATION token arrives as a
 * fast-fail pre-check input with no independent authority — this gate
 * re-validates the stored envelope on every launch, then seat, terminal
 * state, and parent binding, in that order. */
export interface SubagentLaunchRequest {
  /** Extracted DISPATCH-DELEGATION token; undefined = marker absent. */
  readonly token: string | undefined;
  readonly agent: string;
  readonly parentSessionID?: string;
}

export interface SubagentLaunchVerdict {
  readonly allowed: boolean;
  readonly reason:
    | "DELEG-LAUNCH-OK"
    | "DELEG-NO-IDENTITY"
    | "DELEG-BAD-ENVELOPE"
    | "DELEG-TERMINAL"
    | "DELEG-PARENT-MISMATCH";
  /** Intent seat when the token resolved to a stored intent (refusal disclosure). */
  readonly seat?: SeatId | undefined;
  /** Intent state when the token resolved to a stored intent (refusal disclosure). */
  readonly state?: DelegationIntentState | undefined;
  /** Stored-envelope validation errors, present only on DELEG-BAD-ENVELOPE. */
  readonly errors?: readonly string[] | undefined;
  /** Parent-link outcome, present only on allowed launches with a parent session. */
  readonly parentLink?: { readonly linked: boolean; readonly reason: string } | undefined;
}

/** Dispatch-owned delegation registry: host session handles bound to
 * seat/task/envelope/lineage before any mutating tool can run. Completed,
 * cancelled, and rolled-over sessions are preserved as evidence but never
 * reused (F5-DS-03). */
export class DelegationRegistry {
  private readonly sessions = new Map<string, DelegatedSession>();
  private readonly crashAttempts = new Map<string, number>();
  /** Repair/re-review counters (F3-SD-12): per-task repair cycles and
   * per-task integration repair state. SEPARATE from the crash budget
   * above — crash recovery and repair budgets never share a counter. */
  private readonly repairCycles = new Map<string, number>();
  private readonly integrationRepairs = new Map<string, { repairs: number; findings: string[] }>();

  /** Register the child session. Refuses duplicates and invalid envelopes;
   * refusal is a tag, never a throw for identity collisions. */
  register(
    hostSessionId: string,
    envelope: DelegationEnvelope,
    identity: SessionIdentity,
    resumeContext: ResumeContext,
  ): { registered: boolean; reason: string } {
    if (this.sessions.has(hostSessionId)) return { registered: false, reason: "DELEG-DUPLICATE" };
    if (validateEnvelope(envelope).length > 0) return { registered: false, reason: "DELEG-BAD-ENVELOPE" };
    if (
      resumeContext.promptFingerprint.length === 0 ||
      resumeContext.workspace.length === 0 ||
      resumeContext.permissionEpoch.length === 0
    ) {
      return { registered: false, reason: "DELEG-BAD-ENVELOPE" };
    }
    this.sessions.set(hostSessionId, {
      hostSessionId,
      seat: envelope.seat,
      taskId: envelope.taskId,
      lineageId: envelope.lineageId,
      delegationId: envelope.delegationId,
      identity: { ...identity },
      specRevision: envelope.specRevision,
      approvedLookups: [...(envelope.approvedLookups ?? [])],
      resumeContext: { ...resumeContext },
      progressRecorded: false,
      state: "active",
    });
    return { registered: true, reason: "DELEG-REGISTERED" };
  }

  recordProgress(hostSessionId: string): void {
    const record = this.sessions.get(hostSessionId);
    if (record !== undefined && record.state === "active") {
      this.sessions.set(hostSessionId, { ...record, progressRecorded: true });
    }
  }

  /** Resume gate (F5-DS-01/02/08/12): recorded progress, non-terminal
   * state, equal identity, unchanged spec revision, prompt fingerprint,
   * workspace, and permission epoch, plus current authority and budget
   * room — all must hold. Any failure parks; a failed check means fresh
   * revalidated dispatch, never a relaxed resume. Order is load-bearing:
   * floor checks first, identity before binding, binding before authority. */
  canResume(hostSessionId: string, check: ResumeCheck, sdd?: SddRegistry): ResumeVerdict {
    const record = this.sessions.get(hostSessionId);
    if (record === undefined) return { resumable: false, reason: "DELEG-NO-RECORD" };
    if (record.state !== "active") return { resumable: false, reason: "DELEG-TERMINAL" };
    // Park gate (F3-SD-04, Stage B): a parked branch refuses resume;
    // independent work proceeds. A floor check — before progress,
    // identity, and binding — so the runtime path (which never records
    // progress) still observes it.
    const branch = `${record.seat}/${record.taskId}`;
    if (sdd !== undefined && sdd.isBranchParked(branch)) {
      return { resumable: false, reason: "DELEG-BRANCH-PARKED" };
    }
    if (!record.progressRecorded) return { resumable: false, reason: "DELEG-NO-PROGRESS" };
    if (!identityEqual(record.identity, check.identity)) {
      return { resumable: false, reason: "DELEG-IDENTITY-MISMATCH" };
    }
    if (record.specRevision !== check.specRevision) {
      // Impact-check gate (F3-SD-07, Stage B): the mismatch refuses
      // UNLESS a recorded impact check covers the affected branch at the
      // new revision — the gate is satisfied per its items. Without the
      // registry bound, the legacy refusal stands.
      if (
        sdd !== undefined &&
        sdd.impactCoversRevision(check.specRevision, branch).covered
      ) {
        // Satisfied per items: fall through to the remaining floor checks.
      } else {
        return { resumable: false, reason: "DELEG-SPEC-MISMATCH" };
      }
    }
    if (record.resumeContext.promptFingerprint !== check.promptFingerprint) {
      return { resumable: false, reason: "DELEG-PROMPT-MISMATCH" };
    }
    if (record.resumeContext.workspace !== check.workspace) {
      return { resumable: false, reason: "DELEG-WORKSPACE-MISMATCH" };
    }
    if (record.resumeContext.permissionEpoch !== check.permissionEpoch) {
      return { resumable: false, reason: "DELEG-PERMISSION-MISMATCH" };
    }
    if (!check.authorityValid) return { resumable: false, reason: "DELEG-AUTHORITY-REVOKED" };
    if (!check.underBudget) return { resumable: false, reason: "DELEG-BUDGET-EXCEEDED" };
    return { resumable: true, reason: "DELEG-RESUME-OK" };
  }

  /** Cancellation targets the NAMED task (F5-DS-04): stops new affected
   * actions, preserves records as evidence, parks the branch. Independent
   * work continues. Promises no rollback. Returns affected session ids. */
  cancelTask(taskId: string): string[] {
    const affected: string[] = [];
    for (const [id, record] of this.sessions) {
      if (record.taskId === taskId && record.state === "active") {
        this.sessions.set(id, { ...record, state: "cancelled" });
        affected.push(id);
      }
    }
    return affected;
  }

  complete(hostSessionId: string): void {
    const record = this.sessions.get(hostSessionId);
    if (record !== undefined && record.state === "active") {
      this.sessions.set(hostSessionId, { ...record, state: "completed" });
    }
  }

  /** Crash/timeout recovery budget (F5-DS-06): at most two automatic
   * attempts per task; reconcile-before-recovery and no-replay are caller
   * duties. Rollover never touches this counter. */
  noteCrash(taskId: string): CrashVerdict {
    const attempt = (this.crashAttempts.get(taskId) ?? 0) + 1;
    this.crashAttempts.set(taskId, attempt);
    if (attempt <= 2) return { allowed: true, attempt, reason: "CRASH-BUDGET-OK" };
    return { allowed: false, attempt, reason: "CRASH-BUDGET-EXHAUSTED" };
  }

  /**
   * Consumed task repair cycles for one task (F3-SD-12, round 1): the
   * delegate tool derives the next cycle as used+1 — the dispatcher never
   * supplies the cycle, so no reset can arrive through the tool path.
   */
  repairUsed(taskId: string): number {
    return this.repairCycles.get(taskId) ?? 0;
  }

  /**
   * Task repair budget (F1-AR-12/F3-SD-12): the initial attempt plus at
   * most TWO repair/re-review cycles. `cycle` names the claimed next
   * cycle (1 or 2) — the counter only advances to the immediate next
   * cycle, so a skip, replay, or reset attempt (by revision, context,
   * waiver, or deviation — no reset path exists) refuses with
   * REPAIR-NO-RESET. At the max the budget is exhausted: repairExhausted
   * reports the escalation state (no more repair; the task parks or
   * escalates per the park lifecycle, caller duty).
   */
  registerRepair(taskId: string, cycle: number): RepairVerdict {
    const used = this.repairCycles.get(taskId) ?? 0;
    if (taskId.length === 0 || (cycle !== 1 && cycle !== 2)) {
      return { allowed: false, repairsUsed: used, reason: "REPAIR-BAD-CYCLE" };
    }
    if (used >= 2) return { allowed: false, repairsUsed: used, reason: "REPAIR-BUDGET-EXHAUSTED" };
    if (cycle !== used + 1) return { allowed: false, repairsUsed: used, reason: "REPAIR-NO-RESET" };
    this.repairCycles.set(taskId, cycle);
    return { allowed: true, repairsUsed: cycle, reason: "REPAIR-BUDGET-OK" };
  }

  /**
   * Task repair exhaustion query (F3-SD-12): at the max the task is in
   * the escalation state — no more repair. Never resets.
   */
  repairExhausted(taskId: string): { exhausted: boolean; reason: string } {
    if ((this.repairCycles.get(taskId) ?? 0) >= 2) {
      return { exhausted: true, reason: "REPAIR-EXHAUSTED" };
    }
    return { exhausted: false, reason: "REPAIR-BUDGET-OPEN" };
  }

  /**
   * Integration repair budget (F3-SD-12): ONE separate initial-plus-max-2
   * per task across NEWLY INTRODUCED integration findings — never the
   * task's own budget, never a reset of it. The integration NEVER rescues
   * an exhausted task: a repair on an exhausted task refuses with
   * REPAIR-NO-RESCUE even when the integration budget is fresh. Each call
   * consumes one integration cycle; refiling a finding never refills.
   */
  registerIntegrationRepair(taskId: string, findingId: string): RepairVerdict {
    const state = this.integrationRepairs.get(taskId) ?? { repairs: 0, findings: [] };
    if (taskId.length === 0 || findingId.length === 0) {
      return { allowed: false, repairsUsed: state.repairs, reason: "REPAIR-BAD-FINDING" };
    }
    if ((this.repairCycles.get(taskId) ?? 0) >= 2) {
      return { allowed: false, repairsUsed: state.repairs, reason: "REPAIR-NO-RESCUE" };
    }
    if (state.repairs >= 2) {
      return { allowed: false, repairsUsed: state.repairs, reason: "REPAIR-INTEGRATION-EXHAUSTED" };
    }
    const next = {
      repairs: state.repairs + 1,
      findings: state.findings.includes(findingId) ? state.findings : [...state.findings, findingId],
    };
    this.integrationRepairs.set(taskId, next);
    return { allowed: true, repairsUsed: next.repairs, reason: "REPAIR-INTEGRATION-OK" };
  }

  /** Planned rollover (F5-DS-07): the outgoing session stops acting BEFORE
   * the replacement owns the work; budgets persist and history travels, so
   * the crash counter is untouched and the lineage is carried. The
   * replacement starts without recorded progress. */
  rollover(
    outgoingSessionId: string,
    replacementSessionId: string,
    replacementIdentity: SessionIdentity,
    _checkpoint: RolloverCheckpoint,
  ): { rolled: boolean; reason: string } {
    const outgoing = this.sessions.get(outgoingSessionId);
    if (outgoing === undefined) return { rolled: false, reason: "DELEG-NO-RECORD" };
    if (outgoing.state !== "active") return { rolled: false, reason: "DELEG-TERMINAL" };
    if (this.sessions.has(replacementSessionId)) return { rolled: false, reason: "DELEG-DUPLICATE" };
    this.sessions.set(outgoingSessionId, { ...outgoing, state: "rolled-over" });
    this.sessions.set(replacementSessionId, {
      hostSessionId: replacementSessionId,
      seat: outgoing.seat,
      taskId: outgoing.taskId,
      lineageId: outgoing.lineageId,
      delegationId: outgoing.delegationId,
      identity: { ...replacementIdentity },
      specRevision: outgoing.specRevision,
      approvedLookups: [...outgoing.approvedLookups],
      resumeContext: { ...outgoing.resumeContext },
      progressRecorded: false,
      state: "active",
    });
    return { rolled: true, reason: "DELEG-ROLLED" };
  }

  /** Intent store for the 2.3.0 background lifecycle (dispatch-xym).
   * Separate from `register` (the host-session binding above): intents are
   * keyed by delegationId and track parent seat/envelope before the host
   * links a child session. Refusals are tags, never throws. */
  private readonly intents = new Map<string, DelegationIntent>();

  registerIntent(
    envelope: DelegationEnvelope,
    parentSessionID?: string,
    sdd?: SddRegistry,
    backup?: BackupIntentInfo,
  ): { registered: boolean; reason: string } {
    if (validateEnvelope(envelope).length > 0) return { registered: false, reason: "DELEG-BAD-ENVELOPE" };
    // F7-MP-06 (dispatch-cy0): backup provenance must name this intent's
    // own seat with a controlled trigger and a resolved model — anything
    // else refuses (never a silent misfile).
    if (backup !== undefined) {
      // The stored model must BE the named backup — a table-external
      // envelope model paired with valid-looking backup info refuses.
      if (
        backup.forSeat !== envelope.seat ||
        !isBackupTrigger(backup.trigger) ||
        typeof backup.backupModel !== "string" ||
        backup.backupModel.length === 0 ||
        envelope.model !== backup.backupModel
      ) {
        return { registered: false, reason: "DELEG-BACKUP-BAD-REQUEST" };
      }
    }
    // Park gate (F3-SD-04, Stage B): a parked branch refuses new
    // delegations; independent branches proceed. Branch identity is
    // seat/task — the same key the park record names.
    if (sdd !== undefined && sdd.isBranchParked(`${envelope.seat}/${envelope.taskId}`)) {
      return { registered: false, reason: "DELEG-BRANCH-PARKED" };
    }
    if (this.intents.has(envelope.delegationId)) return { registered: false, reason: "DELEG-DUPLICATE" };
    this.intents.set(envelope.delegationId, {
      delegationId: envelope.delegationId,
      parentSessionID,
      seat: envelope.seat,
      envelope: { ...envelope },
      childSessionID: undefined,
      state: "pending",
      rounds: 0,
      lastOutcome: undefined,
      ...(backup === undefined ? {} : { backup: { ...backup } }),
    });
    return { registered: true, reason: "DELEG-INTENT-REGISTERED" };
  }

  getIntent(delegationId: string): DelegationIntent | undefined {
    return this.intents.get(delegationId);
  }

  /** Child lookup with non-terminal preference (dispatch-fe2): duplicate
   * child claims are unreachable under unique per-launch child ids
   * (same-token redelivery is idempotent DELEG-CHILD-KNOWN), but if two
   * intents ever hold the same child, the first-inserted match may be
   * terminal — recordRound would then refuse (rounds silently lost) and
   * noteOutcomeByChild would overwrite the terminal intent's lastOutcome,
   * the one piece of terminal evidence the invariant promises to protect.
   * Prefer a non-terminal (pending/active) holder when one exists; when
   * all holders are terminal, return the first-inserted match (current
   * behavior preserved). No behavior change in reachable states: a
   * unique child still resolves to its sole holder. */
  getIntentByChild(childSessionID: string): DelegationIntent | undefined {
    let first: DelegationIntent | undefined;
    for (const intent of this.intents.values()) {
      if (intent.childSessionID === childSessionID) {
        if (first === undefined) first = intent;
        if (!isIntentTerminal(intent.state)) return intent;
      }
    }
    return first;
  }

  /** Task-scoped retrieval approvals for a calling session (deploy gap,
   * F10-WR-03): the ACTIVE envelope's approvedLookups. Exact child link
   * first (getIntentByChild — the jp2 exact-link work); then the
   * parent+seat match for calls arriving on the parent session. Only
   * non-terminal intents approve — a terminal intent's approvals expired
   * with its task (Q40). Empty when no active intent holds the session
   * (direct writer session: no per-delegation approval — the standing
   * allowlist and the static bindings list still apply).
   * Returns a fresh array (never the stored reference). */
  approvedLookupsForSession(sessionID: string | undefined, seat: SeatId): readonly string[] {
    if (sessionID === undefined || sessionID.length === 0) return [];
    const byChild = this.getIntentByChild(sessionID);
    if (byChild !== undefined && !isIntentTerminal(byChild.state)) {
      return [...(byChild.envelope.approvedLookups ?? [])];
    }
    for (const intent of this.intents.values()) {
      if (isIntentTerminal(intent.state)) continue;
      if (intent.parentSessionID === sessionID && intent.seat === seat) {
        return [...(intent.envelope.approvedLookups ?? [])];
      }
    }
    return [];
  }

  /** Oldest pending intent for a parent session plus seat (insertion
   * order): the session.created FIFO-fallback target (dispatch-jp2).
   * Exact after-links never consult this — already-linked children
   * short-circuit before the fallback runs. */
  findOldestPending(parentSessionID: string, seat: SeatId): DelegationIntent | undefined {
    for (const intent of this.intents.values()) {
      if (intent.state === "pending" && intent.parentSessionID === parentSessionID && intent.seat === seat) {
        return intent;
      }
    }
    return undefined;
  }

  /** Link the parent session that issued the delegation (the delegate
   * tool already stores it from the tool context; the subagent
   * before-hook confirms it). Set-if-unset: a different stored parent is
   * kept and reported, never silently overwritten. */
  linkParent(delegationId: string, parentSessionID: string): { linked: boolean; reason: string } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { linked: false, reason: "DELEG-NO-RECORD" };
    if (intent.parentSessionID === undefined) {
      this.intents.set(delegationId, { ...intent, parentSessionID });
      return { linked: true, reason: "DELEG-PARENT-LINKED" };
    }
    if (intent.parentSessionID === parentSessionID) return { linked: true, reason: "DELEG-PARENT-KNOWN" };
    return { linked: false, reason: "DELEG-PARENT-MISMATCH" };
  }

  /** Authorize one subagent launch through the envelope gate (dispatch-aim
   * single gate). Fail-closed throughout: a missing/unknown token, a
   * seat-mismatched token, a stored envelope that fails re-validation, a
   * terminal intent, or a parent-bound token from another parent all refuse
   * — only a pending/active intent for this seat (and parent) launches. The
   * marker parse stays outside as a no-authority extractor; every refusal
   * and the launch itself is decided here. */
  authorizeSubagentLaunch(request: SubagentLaunchRequest): SubagentLaunchVerdict {
    const token = request.token;
    if (token === undefined || token.length === 0) {
      return { allowed: false, reason: "DELEG-NO-IDENTITY" };
    }
    const intent = this.intents.get(token);
    if (intent === undefined) {
      return { allowed: false, reason: "DELEG-NO-IDENTITY" };
    }
    const errors = validateEnvelope(intent.envelope);
    if (errors.length > 0) {
      return {
        allowed: false,
        reason: "DELEG-BAD-ENVELOPE",
        seat: intent.seat,
        state: intent.state,
        errors,
      };
    }
    if (intent.seat !== request.agent) {
      return { allowed: false, reason: "DELEG-NO-IDENTITY", seat: intent.seat, state: intent.state };
    }
    if (isIntentTerminal(intent.state)) {
      return { allowed: false, reason: "DELEG-TERMINAL", seat: intent.seat, state: intent.state };
    }
    const parent = request.parentSessionID;
    if (typeof parent === "string" && parent.length > 0) {
      const linked = this.linkParent(token, parent);
      if (!linked.linked) {
        return {
          allowed: false,
          reason: "DELEG-PARENT-MISMATCH",
          seat: intent.seat,
          state: intent.state,
        };
      }
      return {
        allowed: true,
        reason: "DELEG-LAUNCH-OK",
        seat: intent.seat,
        state: intent.state,
        parentLink: { linked: linked.linked, reason: linked.reason },
      };
    }
    return { allowed: true, reason: "DELEG-LAUNCH-OK", seat: intent.seat, state: intent.state };
  }

  /** Exact post-launch correlation (dispatch-jp2, disclosure: dispatch-fe2): the subagent after-hook
   * carries the delegationId parsed from the launch token plus the child
   * sessionID returned by the tool call, so this links THAT pair directly
   * — never the oldest-pending FIFO guess. Takes precedence over FIFO in
   * both arrival orders: an after-hook that lands first pre-links the
   * intent (a later `session.created` for the same child is then a
   * known-idempotent no-op); an after-hook that lands after a wrong FIFO
   * bind corrects the target (`DELEG-CHILD-CORRECTED`) and releases a
   * competing non-terminal FIFO claim on the same child back to pending
   * (terminal evidence is never disturbed). Unknown ids and terminal
   * intents refuse exactly like `linkChild`. */
  linkChildExact(
    delegationId: string,
    childSessionID: string,
  ): {
    linked: boolean;
    reason: string;
    corrected: boolean;
    previousChildSessionID?: string | undefined;
    displacedDelegationId?: string | undefined;
    /** Terminal holder already bound to this child (dispatch-fe2): the
     * holder is preserved as terminal evidence and the duplicate is
     * disclosed to the caller for logging — reads still prefer the
     * non-terminal holder via getIntentByChild. Absent when no terminal
     * claimant exists. */
    preservedTerminalDelegationId?: string | undefined;
  } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { linked: false, reason: "DELEG-NO-RECORD", corrected: false };
    if (isIntentTerminal(intent.state)) return { linked: false, reason: "DELEG-TERMINAL", corrected: false };
    if (intent.childSessionID === childSessionID)
      return { linked: true, reason: "DELEG-CHILD-KNOWN", corrected: false };
    const previousChildSessionID = intent.childSessionID;
    let displacedDelegationId: string | undefined;
    let preservedTerminalDelegationId: string | undefined;
    for (const other of this.intents.values()) {
      if (other.delegationId === delegationId || other.childSessionID !== childSessionID) continue;
      if (!isIntentTerminal(other.state)) {
        displacedDelegationId = other.delegationId;
        this.intents.set(other.delegationId, {
          ...other,
          childSessionID: undefined,
          state: other.state === "active" ? "pending" : other.state,
        });
        break;
      }
      // Terminal claimant (dispatch-fe2): never disturbed — terminal
      // evidence is preserved. Remember the first one so the caller can
      // disclose the duplicate; keep scanning in case a non-terminal
      // claimant further along still needs displacement.
      if (preservedTerminalDelegationId === undefined) {
        preservedTerminalDelegationId = other.delegationId;
      }
    }
    this.intents.set(delegationId, { ...intent, childSessionID, state: "active" });
    const corrected = previousChildSessionID !== undefined || displacedDelegationId !== undefined;
    return {
      linked: true,
      reason: corrected ? "DELEG-CHILD-CORRECTED" : "DELEG-CHILD-LINKED",
      corrected,
      ...(previousChildSessionID !== undefined ? { previousChildSessionID } : {}),
      ...(displacedDelegationId !== undefined ? { displacedDelegationId } : {}),
      ...(preservedTerminalDelegationId !== undefined ? { preservedTerminalDelegationId } : {}),
    };
  }

  /** Link the host child session. Pending becomes active; the child map
   * is kept for later rounds even after terminal states. */
  linkChild(delegationId: string, childSessionID: string): { linked: boolean; reason: string } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { linked: false, reason: "DELEG-NO-RECORD" };
    if (isIntentTerminal(intent.state)) return { linked: false, reason: "DELEG-TERMINAL" };
    if (intent.childSessionID !== undefined) {
      if (intent.childSessionID === childSessionID) return { linked: true, reason: "DELEG-CHILD-KNOWN" };
      return { linked: false, reason: "DELEG-CHILD-MISMATCH" };
    }
    this.intents.set(delegationId, { ...intent, childSessionID, state: "active" });
    return { linked: true, reason: "DELEG-CHILD-LINKED" };
  }

  /** Record the host-reported outcome for a child as advisory evidence.
   * Never transitions state on its own: completion stays explicit. */
  noteOutcomeByChild(
    childSessionID: string,
    outcome: HostSessionOutcome,
  ): { noted: boolean; reason: string } {
    const intent = this.getIntentByChild(childSessionID);
    if (intent === undefined) return { noted: false, reason: "DELEG-NO-RECORD" };
    this.intents.set(intent.delegationId, { ...intent, lastOutcome: outcome });
    return { noted: true, reason: "DELEG-OUTCOME-NOTED" };
  }

  /** Explicit dispatcher checkpoint: pending/active becomes completed.
   * The only completion path for intents — never inferred from a host
   * outcome, which persists across rounds and goes stale. */
  completeIntent(delegationId: string): { completed: boolean; reason: string } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { completed: false, reason: "DELEG-NO-RECORD" };
    if (isIntentTerminal(intent.state)) return { completed: false, reason: "DELEG-TERMINAL" };
    if (intent.state !== "pending" && intent.state !== "active") {
      return { completed: false, reason: "DELEG-NOT-COMPLETABLE" };
    }
    this.intents.set(delegationId, { ...intent, state: "completed" });
    return { completed: true, reason: "DELEG-COMPLETED" };
  }

  /** One idle round with no terminal outcome: counter only, never completion. */
  recordRound(delegationId: string): { recorded: boolean; reason: string } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { recorded: false, reason: "DELEG-NO-RECORD" };
    if (isIntentTerminal(intent.state)) return { recorded: false, reason: "DELEG-TERMINAL" };
    if (intent.state !== "active") return { recorded: false, reason: "DELEG-NOT-ACTIVE" };
    this.intents.set(delegationId, { ...intent, rounds: intent.rounds + 1 });
    return { recorded: true, reason: "DELEG-ROUND" };
  }

  recordRoundByChild(childSessionID: string): { recorded: boolean; reason: string } {
    const intent = this.getIntentByChild(childSessionID);
    if (intent === undefined) return { recorded: false, reason: "DELEG-NO-RECORD" };
    return this.recordRound(intent.delegationId);
  }

  completeByChild(childSessionID: string): { completed: boolean; reason: string } {
    const intent = this.getIntentByChild(childSessionID);
    if (intent === undefined) return { completed: false, reason: "DELEG-NO-RECORD" };
    if (intent.state !== "active") return { completed: false, reason: "DELEG-TERMINAL" };
    this.intents.set(intent.delegationId, { ...intent, state: "completed" });
    return { completed: true, reason: "DELEG-COMPLETED" };
  }

  noteCrashByChild(childSessionID: string, _reason?: string): { crashed: boolean; reason: string } {
    const intent = this.getIntentByChild(childSessionID);
    if (intent === undefined) return { crashed: false, reason: "DELEG-NO-RECORD" };
    if (intent.state !== "active") return { crashed: false, reason: "DELEG-TERMINAL" };
    this.intents.set(intent.delegationId, { ...intent, state: "crashed" });
    return { crashed: true, reason: "DELEG-CRASHED" };
  }

  /**
   * Backup-delegation crash detector (F7-MP-06 dual-unavailable,
   * dispatch-cy0): the trigger class arrives as a PARAMETER (the Nas probe
   * refines the detection later, never this vocabulary). A non-backup intent
   * refuses (DELEG-NOT-BACKUP — ordinary crashes use the normal crash path);
   * a trigger outside the three refuses. The intent marks crashed in every
   * recorded case. Only the unavailability class escalates: the affected
   * branch parks (mechanical) then marks parked-escalated — the F3 terminal,
   * never a second chain. The crash never touches the crash budget (backup
   * DISPATCHES charge it per item 2); this method only reports it. `at`
   * stamps the escalation park (the kernel is clock-less); without sdd the
   * crash records but the escalation stays pending (fail-closed detail).
   */
  noteBackupCrash(
    delegationId: string,
    triggerClass: string,
    sdd?: SddRegistry,
    at?: string,
  ): {
    crashed: boolean;
    reason: string;
    escalated: boolean;
    parkId?: string;
    escalationReason?: string;
  } {
    const intent = this.intents.get(delegationId);
    if (intent === undefined) return { crashed: false, reason: "DELEG-NO-RECORD", escalated: false };
    if (intent.backup === undefined) {
      return { crashed: false, reason: "DELEG-NOT-BACKUP", escalated: false };
    }
    if (isIntentTerminal(intent.state)) {
      return { crashed: false, reason: "DELEG-TERMINAL", escalated: false };
    }
    if (!isBackupTrigger(triggerClass)) {
      return { crashed: false, reason: "DELEG-BACKUP-BAD-TRIGGER", escalated: false };
    }
    this.intents.set(delegationId, { ...intent, state: "crashed" });
    if (triggerClass !== "unavailability") {
      return { crashed: true, reason: "DELEG-BACKUP-CRASHED", escalated: false };
    }
    if (sdd === undefined) {
      return {
        crashed: true,
        reason: "DELEG-BACKUP-CRASHED",
        escalated: false,
        escalationReason: "DELEG-BACKUP-NO-SDD",
      };
    }
    if (typeof at !== "string" || at.length === 0) {
      return {
        crashed: true,
        reason: "DELEG-BACKUP-CRASHED",
        escalated: false,
        escalationReason: "DELEG-BACKUP-NO-TIME",
      };
    }
    // The escalation park stamps `at`: a malformed timestamp refuses BEFORE
    // anything parks — a mechanical park clearable by the dispatcher must
    // never sit on a branch whose only resolution is user action (P7-18).
    if (!isIsoTimestamp(at)) {
      return {
        crashed: true,
        reason: "DELEG-BACKUP-CRASHED",
        escalated: false,
        escalationReason: "DELEG-BACKUP-BAD-TIME",
      };
    }
    const branch = `${intent.seat}/${intent.envelope.taskId}`;
    const parkId = `backup-dual-${delegationId}`;
    const parked = sdd.parkBranch({
      id: parkId,
      affectedBranch: branch,
      parkPoint: "backup-dispatch",
      whatStaysFree: "independent branches proceed",
      perCaseMaterialityJustification: `backup delegation ${delegationId} crashed (${triggerClass}); the named backup is also unavailable — F7-MP-06 dual-unavailable terminal`,
      class: "mechanical",
      parkedAt: at,
    });
    if (!parked.parked) {
      return {
        crashed: true,
        reason: "DELEG-BACKUP-CRASHED",
        escalated: false,
        parkId,
        escalationReason: parked.reason,
      };
    }
    const escalated = sdd.markParkEscalated(parkId, at);
    if (!escalated.escalated) {
      return {
        crashed: true,
        reason: "DELEG-BACKUP-CRASHED",
        escalated: false,
        parkId,
        escalationReason: escalated.reason,
      };
    }
    return { crashed: true, reason: "DELEG-BACKUP-CRASHED", escalated: true, parkId };
  }

  cancelByChild(childSessionID: string): { cancelled: boolean; reason: string } {
    const intent = this.getIntentByChild(childSessionID);
    if (intent === undefined) return { cancelled: false, reason: "DELEG-NO-RECORD" };
    if (intent.state !== "active") return { cancelled: false, reason: "DELEG-TERMINAL" };
    this.intents.set(intent.delegationId, { ...intent, state: "cancelled" });
    return { cancelled: true, reason: "DELEG-CANCELLED" };
  }

  snapshot(): RegistrySnapshot {
    return {
      version: 1,
      sessions: [...this.sessions.values()],
      crashAttempts: Object.fromEntries(this.crashAttempts),
      intents: [...this.intents.values()],
      repairCycles: Object.fromEntries(this.repairCycles),
      integrationRepairs: Object.fromEntries(
        [...this.integrationRepairs.entries()].map(([task, state]) => [
          task,
          { repairs: state.repairs, findings: [...state.findings] },
        ]),
      ),
    };
  }

  restore(snapshot: RegistrySnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported delegation snapshot");
    this.sessions.clear();
    this.intents.clear();
    this.repairCycles.clear();
    this.integrationRepairs.clear();
    for (const record of snapshot.sessions) {
      if (
        typeof record.specRevision !== "string" ||
        record.resumeContext === undefined ||
        typeof record.resumeContext.promptFingerprint !== "string" ||
        typeof record.resumeContext.workspace !== "string" ||
        typeof record.resumeContext.permissionEpoch !== "string"
      ) {
        this.sessions.clear();
        this.crashAttempts.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.sessions.set(record.hostSessionId, {
        ...record,
        identity: { ...record.identity },
        resumeContext: { ...record.resumeContext },
      });
    }
    for (const intent of snapshot.intents ?? []) {
      if (
        typeof intent.delegationId !== "string" ||
        typeof intent.seat !== "string" ||
        intent.envelope === undefined ||
        typeof intent.rounds !== "number" ||
        !Number.isInteger(intent.rounds) ||
        intent.rounds < 0 ||
        (intent.lastOutcome !== undefined &&
          intent.lastOutcome !== "succeeded" &&
          intent.lastOutcome !== "failed" &&
          intent.lastOutcome !== "interrupted") ||
        (intent.state !== "pending" &&
          intent.state !== "active" &&
          intent.state !== "completed" &&
          intent.state !== "cancelled" &&
          intent.state !== "crashed")
      ) {
        this.sessions.clear();
        this.intents.clear();
        this.crashAttempts.clear();
        throw new Error("malformed delegation snapshot");
      }
      if (
        intent.backup !== undefined &&
        (intent.backup.forSeat !== intent.seat ||
          !isBackupTrigger(intent.backup.trigger) ||
          typeof intent.backup.backupModel !== "string" ||
          intent.backup.backupModel.length === 0)
      ) {
        this.sessions.clear();
        this.intents.clear();
        this.crashAttempts.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.intents.set(intent.delegationId, {
        ...intent,
        envelope: { ...intent.envelope },
        ...(intent.backup === undefined ? {} : { backup: { ...intent.backup } }),
      });
    }
    this.crashAttempts.clear();
    for (const [task, attempts] of Object.entries(snapshot.crashAttempts)) {
      if (typeof attempts !== "number" || !Number.isInteger(attempts) || attempts < 0) {
        this.sessions.clear();
        this.crashAttempts.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.crashAttempts.set(task, attempts);
    }
    for (const [task, repairs] of Object.entries(snapshot.repairCycles ?? {})) {
      if (typeof repairs !== "number" || !Number.isInteger(repairs) || repairs < 0) {
        this.sessions.clear();
        this.intents.clear();
        this.crashAttempts.clear();
        this.repairCycles.clear();
        this.integrationRepairs.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.repairCycles.set(task, repairs);
    }
    for (const [task, state] of Object.entries(snapshot.integrationRepairs ?? {})) {
      if (
        state === undefined ||
        state === null ||
        typeof state !== "object" ||
        typeof state.repairs !== "number" ||
        !Number.isInteger(state.repairs) ||
        state.repairs < 0 ||
        !Array.isArray(state.findings) ||
        state.findings.some((finding) => typeof finding !== "string" || finding.length === 0)
      ) {
        this.sessions.clear();
        this.intents.clear();
        this.crashAttempts.clear();
        this.repairCycles.clear();
        this.integrationRepairs.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.integrationRepairs.set(task, { repairs: state.repairs, findings: [...state.findings] });
    }
  }
}
