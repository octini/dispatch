// Phase-4 V2: cloned-TGO conversion rehearsal + synthetic pilot handoff (G14).
//
// Authority: docs/v2-migration/PLAN.md section 8, Phase 4 (packaging and
// conversion rehearsal) + section 9 (cutover and rollback contract) +
// docs/v2-migration/EVIDENCE.md G13/G14 rows + docs/DECISIONS.md Phase-2
// decision slate. Pi-era src/ is untouched.
//
// This module is the specified behavior as testable pure functions over a
// synthetic fixture copy — never production state (~/.local/share,
// ~/.config, ~/.cache are never read here; the caller supplies the fixture
// values). Probes stay open; this module is the specified behavior, not
// proven runtime enforcement. No implementation here commits, pushes, or
// touches production stores — the effects surface has no such path.

import { PARK_SEMANTICS } from "./bootstrap.js";

export { PARK_SEMANTICS };

export type ConversionVerdict = "admitted" | "parked" | "refused";

export interface ConversionOutcome {
  verdict: ConversionVerdict;
  reason: string;
  /** NEVER SILENT (Q6): every cutover-adjacent outcome discloses. */
  disclosure: string;
}

// --- 9.1 quiescence + pre-upgrade backup ---

/** Section 9 cutover gate: stop clients, V2 service, Magic writers, Beads writes; verify quiescence. */
export interface QuiescenceSignals {
  clientsStopped: boolean;
  serviceStopped: boolean;
  magicWritersStopped: boolean;
  beadsWritesStopped: boolean;
}

export function checkQuiescence(s: QuiescenceSignals): { quiescent: boolean; reason: string; disclosure: string } {
  const pending: string[] = [];
  if (!s.clientsStopped) pending.push("clients");
  if (!s.serviceStopped) pending.push("V2 service");
  if (!s.magicWritersStopped) pending.push("Magic writers");
  if (!s.beadsWritesStopped) pending.push("Beads writes");
  if (pending.length === 0) {
    return { quiescent: true, reason: "quiescence verified: all writers stopped (PLAN §9)", disclosure: "" };
  }
  const reason = `conversion refused: quiescence unverified — still running: ${pending.join(", ")} (PLAN §9)`;
  return { quiescent: false, reason, disclosure: reason };
}

/** Section 9 recovery unit: coordinated stores captured before conversion; credentials never dumped. */
export const BACKUP_STORES = [
  "opencode-store",
  "magic-store",
  "wal-shm-companions",
  "config-state",
  "binaries-plugins",
  "vaults-archives",
  "beads-dolt-whole",
] as const;

export interface BackupInput {
  quiescent: boolean;
  /** Per-store presence on the fixture copy; absent stores disclose, never silently skip. */
  storesPresent: Record<string, boolean>;
  /** Project inventory captured (gitignored .tgo progress/runs/await/convoy/session-maps/unmerged worktrees). */
  projectInventoryCaptured: boolean;
}

export interface BackupManifest {
  captured: string[];
  missing: string[];
  at: string;
}

export function capturePreUpgradeBackup(input: BackupInput & { at: string }): { manifest: BackupManifest } | ConversionOutcome {
  if (!input.quiescent) {
    const reason = "backup refused: quiescence unverified — stop writers and verify first (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (!input.projectInventoryCaptured) {
    const reason = "backup refused: project inventory (.tgo progress/runs/await/convoy/session-maps/worktrees) uncaptured (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  const captured: string[] = [];
  const missing: string[] = [];
  for (const store of BACKUP_STORES) {
    if (input.storesPresent[store] === false) missing.push(store);
    else captured.push(store);
  }
  if (missing.length > 0) {
    const reason = `backup refused: incomplete recovery unit — missing: ${missing.join(", ")} (PLAN §9; backups stay private, credentials never dumped)`;
    return { verdict: "refused", reason, disclosure: reason };
  }
  return { manifest: { captured, missing, at: input.at } };
}

// --- 9.2 config migration (V1 -> V2 on the copy) ---

/**
 * V1 keys ignored/rejected by V2 reconcile with disclosure, never silently
 * dropped: instructions, legacy agent fields, top-level subagent_depth
 * (PLAN §9). Every other key carries verbatim.
 */
const RECONCILED_V1_KEYS = ["instructions", "subagent_depth", "agent", "agents"] as const;

export type KeyDisposition = "carried" | "reconciled";

export function reconcileConfigKey(key: string): { disposition: KeyDisposition; disclosure: string } {
  const base = key.split(".").pop() ?? key;
  if ((RECONCILED_V1_KEYS as readonly string[]).includes(base)) {
    return {
      disposition: "reconciled",
      disclosure: `V1 key '${key}' ignored/rejected by V2: reconciled with disclosure, never silently dropped (PLAN §9)`,
    };
  }
  return { disposition: "carried", disclosure: "" };
}

/**
 * Duplicate JSON/JSONC + singular/plural plugin entries reconcile on the
 * copy to exactly one registration; conflict without a single winner parks
 * for the user (PLAN §9; F3-SD-04a single park semantics).
 */
export function reconcilePluginEntries(entries: string[]): { winner: string } | ConversionOutcome {
  const distinct = [...new Set(entries.map((e) => e.toLowerCase()))];
  if (distinct.length === 0) {
    const reason = "plugin reconciliation refused: no registration found on the copy (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (distinct.length > 1) {
    const reason = `plugin entries conflict (${entries.join(", ")}): no single winner — parked for the user (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  return { winner: entries[0] };
}

// --- 9.3 Magic store handling + conversion marker ---

export interface ConversionState {
  /** Marker repair ran on the COPY before conversion (PLAN §9). */
  markerRepaired: boolean;
  /** Conversion marker present (completion confirmed). */
  markerPresent: boolean;
  /** Post-upgrade messages written since conversion. */
  postUpgradeMessages: number;
}

/** Documented Magic marker repair on the copy before V2 conversion (PLAN §9). */
export function runMarkerRepair(state: ConversionState): { state: ConversionState } | ConversionOutcome {
  if (state.markerPresent) {
    const reason = "marker repair refused: conversion already complete — repair runs pre-conversion only (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  return { state: { ...state, markerRepaired: true } };
}

/**
 * Never clear the conversion marker to retry: reconversion can destroy
 * post-upgrade messages (PLAN §9). A present marker admits no second pass.
 */
export function guardConversion(state: ConversionState): ConversionOutcome {
  if (!state.markerRepaired) {
    const reason = "conversion refused: Magic marker repair not run on the copy (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (state.markerPresent) {
    const reason = `reconversion refused: marker present with ${state.postUpgradeMessages} post-upgrade message(s) — never clear the marker to retry (PLAN §9)`;
    return { verdict: "refused", reason, disclosure: reason };
  }
  return { verdict: "admitted", reason: "conversion admitted: marker repaired on the copy, marker absent (PLAN §9)", disclosure: "conversion admitted on the rehearsal copy (PLAN §9)" };
}

// --- 9.4 session/history preservation ---

export type HistoryMechanism = "export-import-verified" | "provenance-map";

export interface HistoryInput {
  /** Session export/import preserves IDs + attachments (candidate mechanism, PLAN §9). */
  exportPreservesIds: boolean;
  mechanism: HistoryMechanism;
  /** Production stores must never be overwritten by the import. */
  overwritesProduction: boolean;
  /** Task/lineage map independent of host session IDs. */
  lineageMapped: boolean;
}

/**
 * Pilot sessions + Magic history preserve as source-linked evidence without
 * overwriting converted production stores. Export/import that cannot preserve
 * IDs falls back to a validated provenance map + searchable archive; archive
 * access never confers reusable session authority (PLAN §9).
 */
export function preserveHistory(input: HistoryInput): ConversionOutcome {
  if (input.overwritesProduction) {
    const reason = "history preservation refused: import would overwrite converted production stores (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (!input.lineageMapped) {
    const reason = `history handoff parked: tasks/lineages unmapped to host session IDs (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  if (input.mechanism === "export-import-verified" && !input.exportPreservesIds) {
    const reason = "export/import failed ID preservation: fall back to the validated provenance map + searchable archive (PLAN §9)";
    return { verdict: "parked", reason, disclosure: reason };
  }
  return {
    verdict: "admitted",
    reason: `history preserved via ${input.mechanism} as source-linked evidence; production stores intact, archive confers no session authority (PLAN §9)`,
    disclosure: `pilot sessions + Magic history preserved via ${input.mechanism} (PLAN §9)`,
  };
}

// --- 9.5 synthetic pilot-task handoff (G14 battery) ---

export interface PilotTaskHandoff {
  taskId: string;
  /** Terminal state verified (terminal ≠ successful; unconfirmed stops resolve first). */
  terminal: boolean;
  /** Spend carried: budgets never re-initialized. */
  budgetCarried: boolean;
  /** Revocations retained: no old active grant revived. */
  revocationsRetained: boolean;
  /** Consumed approvals stay consumed: never replayed. */
  approvalsConsumedKept: boolean;
  /** Cancelled tasks never reused. */
  cancelledReused: boolean;
  /** Identity/provenance mapping known. */
  identityKnown: boolean;
}

/**
 * Terminal pilot-task reconciliation (PLAN §9 / EVIDENCE G14): every task to
 * a verified terminal state; budgets/bars, consumed approvals, revocations
 * and cancellation bars reconcile before admission. Unknown identity or
 * incomplete reconciliation blocks cutover (parked, never reset).
 */
export function reconcilePilotTask(t: PilotTaskHandoff): ConversionOutcome {
  if (!t.terminal) {
    const reason = `task ${t.taskId} parked: terminal state unverified — resolve the unconfirmed stop before cutover (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  if (!t.identityKnown) {
    const reason = `task ${t.taskId} parked: unknown identity mapping blocks cutover (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  const violations: string[] = [];
  if (!t.budgetCarried) violations.push("budget reset");
  if (!t.revocationsRetained) violations.push("revived grant");
  if (!t.approvalsConsumedKept) violations.push("approval replay");
  if (t.cancelledReused) violations.push("cancelled-task reuse");
  if (violations.length > 0) {
    const reason = `task ${t.taskId} refused: ${violations.join(", ")} — no reset authority/budgets, no revived grant, no replay, no reuse (PLAN §9)`;
    return { verdict: "refused", reason, disclosure: reason };
  }
  return {
    verdict: "admitted",
    reason: `task ${t.taskId} admitted: terminal, identity-mapped, budgets/bars + consumed approvals + revocations + cancellations reconciled (PLAN §9)`,
    disclosure: `pilot task ${t.taskId} reconciled to production before live admission (PLAN §9)`,
  };
}

// --- 9.6 copied-workspace output integration (F1 authority) ---

export interface WorkspaceOutput {
  outputId: string;
  baseRevision: string;
  targetRevision: string;
  /** Overlap/divergence from newer V1 work. */
  overlap: boolean;
  /** Changed scope/requirements/acceptance (goes to the user under F1-AR-07). */
  scopeChanged: boolean;
  /** Expert verdict on the in-scope conflicts only. */
  expertVerdict: boolean;
  userApproved: boolean;
  /** One shared initial-plus-two-repair integration budget; never reset. */
  budgetReset: boolean;
}

/**
 * Copied-workspace outputs integrate through an isolated branch/worktree
 * against the recorded base under F1-AR-07/08/09/12 (PLAN §9): overlap
 * pauses, scope change goes to the user, the shared integration budget never
 * resets, the user working tree waits for approval.
 */
export function integrateWorkspaceOutput(o: WorkspaceOutput): ConversionOutcome {
  if (o.budgetReset) {
    const reason = `output ${o.outputId} refused: integration budget reset — the one shared initial-plus-two-repair budget never resets (PLAN §9)`;
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (o.scopeChanged || o.overlap) {
    const reason = `output ${o.outputId} parked: ${o.scopeChanged ? "scope/requirements/acceptance changed — user decides (F1-AR-07)" : "overlap with newer V1 work — affected integration pauses (F1-AR-08)"} (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  if (!o.expertVerdict) {
    const reason = `output ${o.outputId} parked: fresh Expert integration review pending (F1-AR-12; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  if (!o.userApproved) {
    const reason = `output ${o.outputId} parked: user working tree waits for explicit apply approval (F1-AR-09; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  return {
    verdict: "admitted",
    reason: `output ${o.outputId} admitted: base ${o.baseRevision} vs target ${o.targetRevision} reconciled, review + approval recorded (PLAN §9)`,
    disclosure: `workspace output ${o.outputId} integrated under F1 authority (PLAN §9)`,
  };
}

// --- 9.7 host/data rollback (migration recovery, distinct from pilot rollback) ---

export interface RollbackInput {
  writersStopped: boolean;
  /** Post-cutover stores/work/revocations/counters/consumed approvals/bars/side-effects preserved first. */
  postCutoverPreserved: boolean;
  /** Older backup must not revive grants, reset budgets, replay approvals, or reopen cancelled work. */
  ledgerReconciled: boolean;
  uncertain: boolean;
}

/**
 * Host/data rollback (PLAN §9): stop writers, preserve post-cutover state,
 * restore the coordinated pre-cutover unit, reconcile against the preserved
 * ledger. Uncertain reconciliation keeps live actions parked — never promise
 * V2 messages are V1-readable.
 */
export function rollbackHost(input: RollbackInput): ConversionOutcome {
  if (!input.writersStopped) {
    const reason = "rollback refused: affected writers still running — stop and preserve first (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (!input.postCutoverPreserved) {
    const reason = "rollback refused: post-cutover work/revocations/counters/approvals/bars/effects uncaptured — preserve before restore (PLAN §9)";
    return { verdict: "refused", reason, disclosure: reason };
  }
  if (input.uncertain || !input.ledgerReconciled) {
    const reason = `rollback parked: reconciliation uncertain — live actions stay parked; no revived grants, no budget reset, no approval replay, no cancelled reopen (PLAN §9; ${PARK_SEMANTICS})`;
    return { verdict: "parked", reason, disclosure: reason };
  }
  return {
    verdict: "admitted",
    reason: "rollback admitted: pre-cutover unit restored after post-cutover capture, ledger reconciled with no revival/reset/replay/reopen (PLAN §9)",
    disclosure: "host/data rollback completed under reconciliation; V2-message readability by V1 not promised (PLAN §9)",
  };
}
