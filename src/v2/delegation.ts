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
}

/** Dispatch-owned delegation registry: host session handles bound to
 * seat/task/envelope/lineage before any mutating tool can run. Completed,
 * cancelled, and rolled-over sessions are preserved as evidence but never
 * reused (F5-DS-03). */
export class DelegationRegistry {
  private readonly sessions = new Map<string, DelegatedSession>();
  private readonly crashAttempts = new Map<string, number>();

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
  canResume(hostSessionId: string, check: ResumeCheck): ResumeVerdict {
    const record = this.sessions.get(hostSessionId);
    if (record === undefined) return { resumable: false, reason: "DELEG-NO-RECORD" };
    if (record.state !== "active") return { resumable: false, reason: "DELEG-TERMINAL" };
    if (!record.progressRecorded) return { resumable: false, reason: "DELEG-NO-PROGRESS" };
    if (!identityEqual(record.identity, check.identity)) {
      return { resumable: false, reason: "DELEG-IDENTITY-MISMATCH" };
    }
    if (record.specRevision !== check.specRevision) {
      return { resumable: false, reason: "DELEG-SPEC-MISMATCH" };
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
      resumeContext: { ...outgoing.resumeContext },
      progressRecorded: false,
      state: "active",
    });
    return { rolled: true, reason: "DELEG-ROLLED" };
  }

  snapshot(): RegistrySnapshot {
    return {
      version: 1,
      sessions: [...this.sessions.values()],
      crashAttempts: Object.fromEntries(this.crashAttempts),
    };
  }

  restore(snapshot: RegistrySnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported delegation snapshot");
    this.sessions.clear();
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
    this.crashAttempts.clear();
    for (const [task, attempts] of Object.entries(snapshot.crashAttempts)) {
      if (typeof attempts !== "number" || !Number.isInteger(attempts) || attempts < 0) {
        this.sessions.clear();
        this.crashAttempts.clear();
        throw new Error("malformed delegation snapshot");
      }
      this.crashAttempts.set(task, attempts);
    }
  }
}
