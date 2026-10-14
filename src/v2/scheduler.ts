// Phase-2 scaffold: the Dispatch scheduler skeleton (admission + ceilings).
//
// Authority: DECISIONS.md F1 digest (F1Q9 per-project ceilings 3 Writers,
// 3 Seekers, 2 Experts; F1Q11 machine-wide cap 8 specialist invocations;
// ceilings limit rather than obligate) + PLAN section 8, Phase 2 (host
// foundation: scheduler) + G5 evidence gate (atomic admission; isolation;
// budgets never reset).
//
// Pure in-memory admission over injected identities: this module performs
// no I/O and owns no budgets. Single-threaded check-and-admit is the
// atomic unit; durable shared admission across processes arrives with the
// service layer. Release frees the slot only — it never rolls back work
// (F5-DS-01: cancellation is never rollback). Pi-era src/ is untouched.

import type { SeatId } from "./seats.js";

/** Per-seat active-invocation ceilings (F1Q9); Dispatcher is uncapped. */
export const SEAT_CEILINGS: Readonly<Record<SeatId, number>> = {
  dispatcher: Number.POSITIVE_INFINITY,
  writer: 3,
  seeker: 3,
  expert: 2,
};

/** Machine-wide cap on active specialist invocations (F1Q11). */
export const GLOBAL_SPECIALIST_CAP = 8;

function isSpecialist(seat: SeatId): boolean {
  return seat !== "dispatcher";
}

export interface AdmissionResult {
  readonly admitted: boolean;
  /** Machine-readable tag (SCHED-*). */
  readonly reason: string;
}

/** In-memory scheduler; durable shared admission arrives with the service. */
export class DispatchScheduler {
  private readonly active = new Map<string, SeatId>();

  activeFor(seat: SeatId): number {
    let count = 0;
    for (const s of this.active.values()) {
      if (s === seat) count += 1;
    }
    return count;
  }

  activeSpecialists(): number {
    let count = 0;
    for (const s of this.active.values()) {
      if (isSpecialist(s)) count += 1;
    }
    return count;
  }

  admit(invocationId: string, seat: SeatId): AdmissionResult {
    if (this.active.has(invocationId)) {
      return { admitted: false, reason: "SCHED-DUPLICATE" };
    }
    if (isSpecialist(seat) && this.activeSpecialists() >= GLOBAL_SPECIALIST_CAP) {
      return { admitted: false, reason: "SCHED-GLOBAL-CAP" };
    }
    if (this.activeFor(seat) >= SEAT_CEILINGS[seat]) {
      return { admitted: false, reason: "SCHED-SEAT-CEILING" };
    }
    this.active.set(invocationId, seat);
    return { admitted: true, reason: "SCHED-ADMITTED" };
  }

  /** Free the slot; preserves no record — bookkeeping only, never rollback. */
  release(invocationId: string): void {
    this.active.delete(invocationId);
  }
}
