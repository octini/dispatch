// Dispatch STAGE B — pilot entry/exit gate verdicts + record-only counters (dispatch-47k).
// Spec authority: docs/features/validation-harness.md F13-VH-04 (entry: ONE
// checkpoint, all-green + approval + verbatim sign-off), F13-VH-05 (exit:
// sign-off + objective floor, NO invented numeric thresholds), F13-VH-06/07
// (counters record-only, NEVER gates), F13-VH-02 (coverage enforcement wired:
// the missing mapping BLOCKS), F13-VH-11 (verbatim-string gates).
//
// Recorded locations: the sign-off records live at
// docs/v2-migration/pilot-entry-signoff.md (entry) and
// docs/v2-migration/pilot-exit-signoff.md (exit). Neither file ships here —
// absence BLOCKS honestly; the USER signs by creating the record with the
// verbatim form below. The gate verifies presence + verbatim form + a filled
// Signed-off-by/Date. The pilot evidence (metrics + rollback log) is a JSON
// document the exit script reads (default docs/v2-migration/pilot-evidence.json);
// the counters append to the pilot decision log (runbook section 8.6:
// <pilot-root>/tmp/dispatch-pilot.jsonl) via appendCounterRecord.

import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { WATCHED_METRICS, type FalsifierCounters } from "./index.js";

/** Default sign-off record locations (repo-relative). Overridable per run. */
export const ENTRY_SIGNOFF_PATH = "docs/v2-migration/pilot-entry-signoff.md";
export const EXIT_SIGNOFF_PATH = "docs/v2-migration/pilot-exit-signoff.md";
/** Default pilot-evidence location (repo-relative). Absence BLOCKS honestly. */
export const PILOT_EVIDENCE_PATH = "docs/v2-migration/pilot-evidence.json";

/** Verbatim entry-gate sign-off form (VH-04 + VH-11). */
export const ENTRY_SIGNOFF_FORM: readonly string[] = [
  "# Pilot entry sign-off (F13-VH-04 + F13-VH-11)",
  "Entry condition: macOS-matrix all-green (coverage-rule executable items + S-suite) + explicit user approval + verbatim string sign-off at ONE checkpoint.",
  "Strings condition: docs/v2-migration/STRINGS.md (312 entries, 16 categories) matches the runtime text; the STEP4-AGENTS delta stays unsigned until its own sign-off.",
];

/** Verbatim exit-gate sign-off form (VH-05). */
export const EXIT_SIGNOFF_FORM: readonly string[] = [
  "# Pilot exit sign-off (F13-VH-05)",
  "Exit condition: user sign-off over the pilot evidence plus the objective floor — watched metrics recorded, zero unexplained rollbacks, strings as signed-off. No numeric thresholds.",
];

export interface SignoffCheck {
  pass: boolean;
  reason: string;
}

/** Presence is checked by the caller (missing file = BLOCK); this checks form + signature. */
export function checkSignoff(text: string, form: readonly string[]): SignoffCheck {
  for (const line of form) {
    if (!text.includes(line)) {
      return { pass: false, reason: "sign-off BLOCKED: expected form line missing verbatim: " + JSON.stringify(line) };
    }
  }
  // Space/tab spans only: a \s class would cross the newline and swallow the Date line as the signer.
  const signer = /^Signed-off-by:[ \t]*(.+?)[ \t]*$/m.exec(text);
  if (signer === null || /^(TBD|TODO|XXX|<[^>]*>|\s*)$/i.test((signer[1] ?? "").trim())) {
    return { pass: false, reason: "sign-off BLOCKED: Signed-off-by missing or placeholder (the user signs by filling it)" };
  }
  const date = /^Date:[ \t]*(.+?)[ \t]*$/m.exec(text);
  if (date === null || !/\d{4}-\d{2}-\d{2}/.test((date[1] ?? "").trim())) {
    return { pass: false, reason: "sign-off BLOCKED: Date missing or not YYYY-MM-DD" };
  }
  return { pass: true, reason: "sign-off present, verbatim, signed by " + (signer[1] ?? "").trim() };
}

// --- Entry gate (VH-04: ONE checkpoint, every missing leg BLOCKS) ---

export type EntryLeg = "coverage" | "s-suite" | "strings" | "lane" | "signoff";

export interface EntryLegResult {
  leg: EntryLeg;
  pass: boolean;
  detail: string;
}

export interface EntryVerdict {
  verdict: "PASS" | "BLOCK";
  checks: EntryLegResult[];
  missingLegs: EntryLeg[];
  reason: string;
}

/** Pure verdict: PASS only when every leg passes; BLOCK names every missing leg (never silent). */
export function evaluateEntryGate(checks: EntryLegResult[]): EntryVerdict {
  const missing = checks.filter((c) => !c.pass).map((c) => c.leg);
  if (missing.length === 0) {
    return {
      verdict: "PASS",
      checks,
      missingLegs: [],
      reason: "pilot entry PASS: macOS-matrix all-green + S-suite green + strings match + lane green + sign-off at ONE checkpoint (F13-VH-04)",
    };
  }
  return {
    verdict: "BLOCK",
    checks,
    missingLegs: missing,
    reason: "pilot entry BLOCKED — missing leg(s): " + missing.join(", ") + " (F13-VH-04)",
  };
}

// --- Exit gate (VH-05: sign-off + objective floor, recorded not thresholded) ---

export interface RollbackRecord {
  id: string;
  explanation: string | null;
}

export interface PilotEvidence {
  metricsRecorded: Record<string, boolean>;
  rollbacks: RollbackRecord[];
}

export type ExitLeg = "signoff" | "metrics" | "rollbacks" | "strings";

export interface ExitLegResult {
  leg: ExitLeg;
  pass: boolean;
  detail: string;
}

export interface ExitVerdict {
  verdict: "PASS" | "BLOCK";
  checks: ExitLegResult[];
  missingLegs: ExitLeg[];
  reason: string;
}

/**
 * Pure verdict over the objective floor: the 7 watched metrics RECORDED
 * (presence, never a numeric threshold — VH-05 forbids invented thresholds),
 * zero UNEXPLAINED rollbacks (explained ones are evidence, not failure),
 * strings as-signed-off, plus the user sign-off. BLOCK names every open leg.
 */
export function evaluateExitGate(args: {
  signoff: SignoffCheck;
  evidence: PilotEvidence | null;
  strings: { pass: boolean; detail: string };
}): ExitVerdict {
  const checks: ExitLegResult[] = [];
  checks.push({
    leg: "signoff",
    pass: args.signoff.pass,
    detail: args.signoff.reason,
  });
  if (args.evidence === null) {
    checks.push({ leg: "metrics", pass: false, detail: "floor UNMET: no pilot evidence record (recorded-vs-missing, F13-VH-05)" });
    checks.push({ leg: "rollbacks", pass: false, detail: "floor UNMET: no rollback log to audit (F13-VH-05)" });
  } else {
    const unrecorded = (WATCHED_METRICS as readonly string[]).filter(
      (m) => args.evidence?.metricsRecorded[m] !== true,
    );
    checks.push(
      unrecorded.length > 0
        ? { leg: "metrics", pass: false, detail: "floor UNMET: unrecorded watched metric(s) " + unrecorded.join(", ") + " — no numeric threshold consulted (F13-VH-05)" }
        : { leg: "metrics", pass: true, detail: "all 7 watched metrics recorded over the window (F13-VH-05)" },
    );
    const unexplained = args.evidence.rollbacks.filter(
      (r) => r.explanation === null || r.explanation.trim() === "",
    );
    checks.push(
      unexplained.length > 0
        ? { leg: "rollbacks", pass: false, detail: "floor UNMET: unexplained rollback(s) " + unexplained.map((r) => r.id).join(", ") + " — floor needs zero unexplained (F13-VH-05)" }
        : { leg: "rollbacks", pass: true, detail: args.evidence.rollbacks.length + " rollback(s) recorded, all explained (F13-VH-05)" },
    );
  }
  checks.push({ leg: "strings", pass: args.strings.pass, detail: args.strings.detail });
  const missing = checks.filter((c) => !c.pass).map((c) => c.leg);
  if (missing.length === 0) {
    return {
      verdict: "PASS",
      checks,
      missingLegs: [],
      reason: "pilot exit PASS: user sign-off over evidence plus the objective floor (F13-VH-05)",
    };
  }
  return {
    verdict: "BLOCK",
    checks,
    missingLegs: missing,
    reason: "pilot exit BLOCKED — open leg(s): " + missing.join(", ") + " (F13-VH-05)",
  };
}

/**
 * Parse the pilot-evidence JSON the exit script reads (null = absent/invalid,
 * BLOCKS). Item shapes are validated here: a malformed rollback item (a
 * non-object, a non-string id, a non-string non-null explanation) parses to
 * null — the script BLOCKS exit 2 on the floor legs, never crashes exit 1
 * on `explanation.trim()` in the verdict (F13-VH-05).
 */
export function parsePilotEvidence(text: string): PilotEvidence | null {
  try {
    const v = JSON.parse(text) as Partial<PilotEvidence>;
    if (typeof v !== "object" || v === null) return null;
    const metricsRecorded = (v.metricsRecorded ?? {}) as Record<string, boolean>;
    if (typeof metricsRecorded !== "object" || metricsRecorded === null) return null;
    if (!Array.isArray(v.rollbacks)) return null;
    for (const item of v.rollbacks as unknown[]) {
      if (typeof item !== "object" || item === null) return null;
      const rec = item as Partial<RollbackRecord>;
      if (typeof rec.id !== "string") return null;
      if (rec.explanation !== null && typeof rec.explanation !== "string") return null;
    }
    return { metricsRecorded, rollbacks: v.rollbacks as RollbackRecord[] };
  } catch {
    return null;
  }
}

// --- Record-only counters (VH-06/07: logged, NEVER gates) ---

export interface PilotCounters {
  falsifier: FalsifierCounters;
  recordedAt: string;
}

export interface CounterRecord {
  ts: string;
  kind: "pilot-counters";
  counters: PilotCounters;
}

/** JSONL line for the pilot decision log (runbook section 8.6). Pure. */
export function formatCounterRecord(record: CounterRecord): string {
  return JSON.stringify(record);
}

/** Read back counter records (other decision-log kinds pass through untouched). */
export function parseCounterRecords(logText: string): CounterRecord[] {
  const out: CounterRecord[] = [];
  for (const line of logText.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const v = JSON.parse(line) as Partial<CounterRecord>;
      if (v.kind === "pilot-counters" && typeof v.ts === "string" && typeof v.counters === "object") {
        out.push(v as CounterRecord);
      }
    } catch {
      continue;
    }
  }
  return out;
}

/**
 * Append counters to the decision log. Record-only wiring: the counters land
 * in the log; the return carries gates: "none" next to the write so the
 * NEVER-gate semantics sit at the call site, not in a comment.
 */
export function appendCounterRecord(logPath: string, counters: PilotCounters): { recorded: true; gates: "none" } {
  mkdirSync(dirname(logPath), { recursive: true });
  const line = formatCounterRecord({ ts: counters.recordedAt, kind: "pilot-counters", counters }) + "\n";
  appendFileSync(logPath, line, "utf8");
  return { recorded: true, gates: "none" };
}

/** Read a text file or return null (missing file is evidence-absence, never a throw). */
export function readOptional(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}
