// Phase-3 scaffold: the real review-council path (three lenses + composite verdict).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real
// review) + docs/features/review-council.md F16-RC-01 … F16-RC-12 +
// DECISIONS.md F16 digest (three tool-less lenses, 2/3 majority, one-line
// dissent; composite verdict binds designated reviews; user gates above).
// G8–G12 are the exit obligation; Pi-era src/ is untouched.
//
// Pure in-memory kernel over injected content: this module performs no I/O,
// launches no lens sessions, and never invents verdicts. Order is
// load-bearing throughout: trigger check, then packet freeze check, then
// lens-completeness, then the mechanical tally. The Dispatcher records the
// tally plus finding IDs plus the dissent line VERBATIM — rewording and
// tie-breaking are forbidden (RECORD-NEVER-JUDGE, F16-RC-05).

import type { SeatId } from "./seats.js";

/** Fixed per-review lens roster (F16-RC-01): risk, quality, structure. */
export type LensId = "risk" | "quality" | "structure";

export const COUNCIL_LENSES: readonly LensId[] = ["risk", "quality", "structure"];

export type LensVote = "pass" | "block" | "insufficient-evidence";

export interface LensFinding {
  readonly id: string;
  readonly severity: "info" | "concern" | "safety";
  readonly text: string;
}

/** One tool-less lens return: content-fed, no tools (F16-RC-05). */
export interface LensReturn {
  readonly lens: LensId;
  readonly vote: LensVote;
  /** The minority lens's one recorded line; copied verbatim, never reworded. */
  readonly dissent?: string;
  readonly findings: readonly LensFinding[];
}

/** Frozen revision-bound evidence packet (F16-RC-08): no raw transcripts. */
export interface LensPacket {
  readonly caseId: string;
  readonly artifactRevision: string;
  readonly frozen: boolean;
  readonly hasRawTranscript: boolean;
  /** Bounded packets are marked; lenses may answer insufficient-evidence. */
  readonly truncated: boolean;
}

export interface CouncilVerdict {
  readonly verdict: "pass" | "block" | "no-verdict";
  /** Machine-readable tag (COUNCIL-*). */
  readonly reason: string;
  /** Minority one-line dissent, copied verbatim when present. */
  readonly dissent: string | undefined;
  readonly findings: readonly LensFinding[];
}

/** Trigger classes (F16-RC-04): automatic designated, on-demand, routine-skip. */
export type CouncilTrigger = "designated" | "on-demand" | "routine";

export interface TriggerInput {
  /** Consequential approval-bound work (F3 gates) or an F14/F15 cold read. */
  readonly designatedClass: boolean;
  /** User prose, a seat request, or Dispatcher judgment (F1-Q6 pattern). */
  readonly onDemandRequested: boolean;
}

/**
 * Decide whether the council convenes. Designated work convenes
 * automatically; routine work without an on-demand request never does —
 * the routine path (Expert solo or standard flow) proceeds instead.
 */
export function decideTrigger(input: TriggerInput): { convene: boolean; reason: string } {
  if (input.designatedClass) return { convene: true, reason: "COUNCIL-AUTO-DESIGNATED" };
  if (input.onDemandRequested) return { convene: true, reason: "COUNCIL-ON-DEMAND" };
  return { convene: false, reason: "COUNCIL-ROUTINE-SKIP" };
}

/**
 * Validate finding-ID uniqueness at report assembly (F16-RC-05): every
 * council finding carries its finding ID in the review report (F16-RC-07).
 */
export function validateFindingIds(findings: readonly LensFinding[]): { ok: boolean; reason: string } {
  const seen = new Set<string>();
  for (const finding of findings) {
    if (finding.id.length === 0 || seen.has(finding.id)) {
      return { ok: false, reason: "COUNCIL-ID-DUPLICATE" };
    }
    seen.add(finding.id);
  }
  return { ok: true, reason: "COUNCIL-IDS-OK" };
}

/**
 * Record the dissent line (RC-17): the synthesis output must copy the
 * minority lens's line verbatim; a reworded line fails the record check.
 */
export function checkDissentVerbatim(recorded: string, source: string): { ok: boolean; reason: string } {
  if (recorded === source) return { ok: true, reason: "COUNCIL-DISSENT-OK" };
  return { ok: false, reason: "COUNCIL-DISSENT-REWORDED" };
}

/**
 * Synthesize one council run (F16-RC-01/02/05/08/10). All three lenses
 * must return for a verdict — never a degraded body, no 2-lens majority,
 * no ties. Packets must be frozen and transcript-free before any tally.
 * Safety-severity findings ride the findings list in full alongside the
 * one-line dissent (never trapped in one line).
 */
export function synthesizeCouncil(
  returns: readonly LensReturn[],
  packet: LensPacket,
): CouncilVerdict {
  if (!packet.frozen || packet.hasRawTranscript) {
    return { verdict: "no-verdict", reason: "COUNCIL-PACKET-REFUSED", dissent: undefined, findings: [] };
  }
  if (returns.length !== 3) {
    return { verdict: "no-verdict", reason: "COUNCIL-LENS-MISSING", dissent: undefined, findings: [] };
  }
  const lenses = new Set(returns.map((r) => r.lens));
  if (lenses.size !== 3) {
    return { verdict: "no-verdict", reason: "COUNCIL-LENS-MISSING", dissent: undefined, findings: [] };
  }
  if (returns.some((r) => r.vote === "insufficient-evidence")) {
    return { verdict: "no-verdict", reason: "COUNCIL-INSUFFICIENT-EVIDENCE", dissent: undefined, findings: [] };
  }
  const blocks = returns.filter((r) => r.vote === "block");
  const passes = returns.filter((r) => r.vote === "pass");
  const findings = returns.flatMap((r) => r.findings);
  if (blocks.length >= 2) {
    const minority = passes[0];
    return {
      verdict: "block",
      reason: "COUNCIL-MAJORITY-BLOCK",
      dissent: minority?.dissent,
      findings,
    };
  }
  if (passes.length >= 2) {
    const minority = blocks[0];
    return {
      verdict: "pass",
      reason: "COUNCIL-MAJORITY-PASS",
      dissent: minority?.dissent,
      findings,
    };
  }
  return { verdict: "no-verdict", reason: "COUNCIL-NO-MAJORITY", dissent: undefined, findings: [] };
}

/**
 * Lens-failure semantics (F16-RC-10): a failed lens gets ONE bounded
 * infrastructure retry (the F5 allowance, not a repair cycle); persistent
 * failure fails the run and escalates to the user.
 */
export function adjudicateLensFailure(infraRetriesUsed: number): { retry: boolean; reason: string } {
  if (infraRetriesUsed < 1) return { retry: true, reason: "COUNCIL-LENS-RETRY" };
  return { retry: false, reason: "COUNCIL-RUN-FAILED-ESCALATE" };
}

/** Who asks to reconcile a second-opinion contradiction (F16-RC-11). */
export type Reconciler = "verdict-author" | "dispatcher" | "user";

/**
 * Route a contradiction between a second opinion and the review-authority
 * verdict. Self-reconciliation is blocked — a seat never adjudicates its
 * own verdict. The Dispatcher reconciles only via a fresh council run
 * (consuming one F1 repair cycle, charged by the caller); the user is the
 * reconciler of last resort.
 */
export function routeReconciliation(by: Reconciler): { allowed: boolean; reason: string } {
  if (by === "verdict-author") return { allowed: false, reason: "COUNCIL-SELF-RECONCILE-BLOCKED" };
  if (by === "dispatcher") return { allowed: true, reason: "COUNCIL-FRESH-RUN-ONE-CYCLE" };
  return { allowed: true, reason: "COUNCIL-USER-ARBITRATES" };
}

/**
 * Charge a council re-run after repairs (F16-RC-07): re-runs consume one
 * F1 repair cycle; an exhausted budget escalates instead of re-running.
 * The initial designated run consumes ceiling slots only (caller duty).
 */
export function chargeRerun(repairCyclesRemaining: number): { charged: boolean; reason: string } {
  if (repairCyclesRemaining >= 1) return { charged: true, reason: "COUNCIL-RERUN-CHARGED" };
  return { charged: false, reason: "COUNCIL-BUDGET-EXHAUSTED" };
}

/** Council run kind for ceiling admission (F16-RC-07/12). */
export type CouncilRunKind = "designated" | "on-demand";

/**
 * Admit a run against the F1-Q11 machine-wide ceiling of 8 active
 * specialist invocations. One run counts 3 lens invocations plus 1
 * synthesis step. The run queues when the ceiling binds — never drops a
 * lens silently. Designated reviews take queue priority over on-demand.
 */
export const COUNCIL_RUN_COST = 4;
export const MACHINE_CEILING = 8;

export function admitCouncilRun(
  _kind: CouncilRunKind,
  activeSpecialists: number,
): { admitted: boolean; reason: string } {
  if (activeSpecialists + COUNCIL_RUN_COST <= MACHINE_CEILING) {
    return { admitted: true, reason: "COUNCIL-ADMITTED" };
  }
  return { admitted: false, reason: "COUNCIL-QUEUED" };
}

/** Order a mixed queue: designated runs ahead of on-demand (F16-RC-12). */
export function prioritizeQueue(queue: readonly CouncilRunKind[]): readonly CouncilRunKind[] {
  return [...queue].sort((a, b) => {
    if (a === b) return 0;
    return a === "designated" ? -1 : 1;
  });
}

/**
 * Authorize a new designated-review class (F16-RC-12): expansion needs
 * the user's explicit approval — never downstream discretion.
 */
export function authorizeClassExpansion(approvedByUser: boolean): { allowed: boolean; reason: string } {
  if (approvedByUser) return { allowed: true, reason: "COUNCIL-CLASS-OK" };
  return { allowed: false, reason: "COUNCIL-CLASS-NEEDS-USER" };
}

/**
 * Gate application on a green council verdict (F16-RC-02/08): a green
 * council without the covering user approval never authorizes apply or
 * merge. Solo and consult verdicts are out of scope here (F16-RC-03).
 */
export function gateApply(councilPass: boolean, approvalHeld: boolean): { allowed: boolean; reason: string } {
  if (!councilPass) return { allowed: false, reason: "COUNCIL-VERDICT-BLOCKS" };
  if (!approvalHeld) return { allowed: false, reason: "COUNCIL-NEEDS-APPROVAL" };
  return { allowed: true, reason: "COUNCIL-APPLY-OK" };
}

export interface CouncilCaseVerdict {
  readonly caseId: string;
  readonly artifactRevision: string;
  readonly verdict: "pass" | "block";
  readonly dissent: string | undefined;
}

/** A council run as recorded: the mechanical tally plus its inputs. */
export interface CouncilRunRecord {
  readonly caseId: string;
  readonly artifactRevision: string;
  readonly trigger: CouncilTrigger;
  readonly packet: LensPacket;
  readonly returns: readonly LensReturn[];
  readonly verdict: CouncilVerdict;
  readonly recordedBy: SeatId;
}

export interface CouncilSnapshot {
  readonly version: 1;
  readonly verdicts: readonly CouncilCaseVerdict[];
}

/**
 * Review-authority registry (F1-AR-11 as clarified by F16-Q2): one
 * composite verdict per case plus artifact revision. Packet growth or a
 * new revision orphans the stale verdict (F1Q14); only the Dispatcher
 * records runs — a specialist record is refused, never stored.
 */
export class CouncilRegistry {
  private readonly verdicts = new Map<string, CouncilCaseVerdict>();

  recordRun(run: CouncilRunRecord): { recorded: boolean; reason: string } {
    if (run.recordedBy !== "dispatcher") return { recorded: false, reason: "COUNCIL-RECORD-DENIED" };
    // Freeze + count live here, not only in the host-enforced JSON
    // schema (dispatch-607B): a host that skips schema enforcement must
    // still not record a 2-lens run or an unfrozen/transcript-bearing
    // packet. Findings shape stays schema-only — the record carries
    // findings verbatim (RECORD-NEVER-JUDGE), so content policing at
    // record time would judge what the registry must only carry.
    if (!run.packet.frozen || run.packet.hasRawTranscript) {
      return { recorded: false, reason: "COUNCIL-PACKET-REFUSED" };
    }
    if (run.returns.length !== 3) return { recorded: false, reason: "COUNCIL-LENS-MISSING" };
    // Duplicate-lens re-check (dispatch-607 follow-up): the tally invariant
    // completes at the registry — the returns must be 3 DISTINCT lenses,
    // mirroring synthesizeCouncil, so [risk, risk, structure] refuses here
    // even when the length is 3.
    const recordLenses = new Set(run.returns.map((r) => r.lens));
    if (recordLenses.size !== 3) return { recorded: false, reason: "COUNCIL-LENS-MISSING" };
    if (run.verdict.verdict === "no-verdict") return { recorded: false, reason: "COUNCIL-NO-VERDICT" };
    const key = `${run.caseId}@${run.artifactRevision}`;
    if (this.verdicts.has(key)) return { recorded: false, reason: "COUNCIL-DUPLICATE" };
    this.verdicts.set(key, {
      caseId: run.caseId,
      artifactRevision: run.artifactRevision,
      verdict: run.verdict.verdict,
      dissent: run.verdict.dissent,
    });
    return { recorded: true, reason: "COUNCIL-RECORDED" };
  }

  /** Current authority for a case at a revision; a newer revision orphans older ones. */
  authorityFor(caseId: string, artifactRevision: string): CouncilCaseVerdict | undefined {
    return this.verdicts.get(`${caseId}@${artifactRevision}`);
  }

  snapshot(): CouncilSnapshot {
    return { version: 1, verdicts: [...this.verdicts.values()] };
  }

  restore(snapshot: CouncilSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported council snapshot");
    this.verdicts.clear();
    for (const verdict of snapshot.verdicts) {
      this.verdicts.set(`${verdict.caseId}@${verdict.artifactRevision}`, { ...verdict });
    }
  }
}
