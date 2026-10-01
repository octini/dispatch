// F16 council sink for the F3 tier-review wiring (F3-SD-05; F16-RC-04/06).
// This module owns the route into the council, never the council mechanics
// (run.ts owns those). Lens invocation uses the CANDIDATE pins (the seat
// model pins stay CANDIDATE per PIN-RECORD, never silent): the disclosure
// names that state on every convene. Headless runs cannot invoke the lens
// models, so the sink records the CANDIDATE fallback with disclosure and
// the run escalates — the council never approves either way.
import type { CouncilSink } from "../claims/review-gate.js";
import { models } from "../seats/dispatcher.js";

function candidatePins(): string {
  const pins = [models.work.primary, models.work.backup, models.personal.primary, models.personal.backup]
    .map((p) => `${p.skuId}/${p.pinRef}=${p.status}`)
    .join(", ");
  return `lens invocation uses the CANDIDATE pins (${pins}); never silent, never hard-pinned`;
}

export const COUNCIL_SINK_DISCLOSURE =
  "council sink (F3 heavy tier): designated review convenes the three-lens band; " +
  "the council never approves, never waives, never bypasses gates (requiresUserApproval).";

export interface CouncilSinkWithDisclosure extends CouncilSink {
  lastDisclosure(): string | null;
}

/** Build the council sink injected into the review gate. An optional live
 * invoker runs the lenses; absent, the CANDIDATE fallback records with
 * disclosure and the run escalates to the user. */
export function buildCouncilSink(invoke?: (report: { caseId: string; findings: unknown[] }) => { convened: boolean; caseId: string }): CouncilSinkWithDisclosure {
  let last: string | null = null;
  return {
    lastDisclosure() {
      return last;
    },
    conveneDesignated(report) {
      if (invoke === undefined) {
        last = `${COUNCIL_SINK_DISCLOSURE} CANDIDATE fallback: headless lens invocation unavailable — ${candidatePins()}; recorded with disclosure, escalates to the user`;
        return { convened: false, caseId: report.caseId };
      }
      const out = invoke(report);
      last = `${COUNCIL_SINK_DISCLOSURE} ${candidatePins()}`;
      return out;
    },
  };
}
