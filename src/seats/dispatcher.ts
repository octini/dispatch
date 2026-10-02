// Dispatcher seat (F1-AR-01/02). Plans, orchestrates, owns Beads lifecycle
// mutations via typed validated host tools. No direct artifact edits.
import type { ModelPin, PresetPath } from "../config.js";
import { orderTools, type ToolRef } from "../tool-surface.js";

export const id = "dispatcher" as const;

/** F10-WR-03 retrieval surface (single source for the adapter matrix). */
export const retrievalSurface = "list-only" as const;

/** F3-SD-05 work-type classification (the Dispatcher classifies EVERY task
 * BEFORE dispatching; reclassification is the Dispatcher's job with a
 * recorded justification; a tier may RISE on new evidence; compactness
 * NEVER waives a required gate). */
export const classificationGuide =
  "Classify every task tiny/standard/heavy before dispatching. " +
  "Weigh blast radius (protected paths, external services, irreversible effects), " +
  "touch-set size (a bounded named set is tiny-eligible), " +
  "reversibility (a clean git revert is reversible), " +
  "and ambiguity (multi-interpretation is never tiny). " +
  "Grant tiny only to a bounded named touch set with an explicit transformation, " +
  "reversibility, and deterministic verification. " +
  "Reclassify with a recorded justification; a tier may rise on new evidence; " +
  "compactness never waives a required gate (F3-SD-05).";

export const instructions =
  "Dispatch plans and routes. Author the plan. Dispatch scoped packs. " +
  "Route consults, escalations, and reviews. Reconcile results. " +
  "Mutate Beads only through typed validated host tools. " +
  "Never edit project artifacts directly. " +
  "Never overrule an unresolved blocking finding. " +
  "Classify every task tiny/standard/heavy before dispatching; " +
  "grant tiny only to a bounded named touch set with reversibility and deterministic verification (F3-SD-05).";

export const hardRuleSummary =
  "Dispatcher: single entry. Beads mutation typed-tools only. No artifact edits. No overrule of blocking findings.";

/** F14-WS-02 Dispatcher overlay (draft, user-approvable at spec review). */
export const styleOverlay =
  "Restate assignment state at each turn boundary and end with one concrete next step; no status without an owner and a next action.";

export const skills = [
  "grilling",
  "to-tickets",
  "to-questionnaire",
  "wayfinder",
  "verification-planning",
  "verify-before-claim",
] as const;

const rawTools: ToolRef[] = [
  { name: "web_search", kind: "retrieval", retrievalRequired: true },
  { name: "web_fetch", kind: "retrieval", retrievalRequired: true },
  { name: "memory_recall", kind: "read" },
  { name: "memory_read", kind: "read" },
  { name: "ctx_archive_read", kind: "read" },
  { name: "ctx_archive_write", kind: "archive" },
  { name: "beads_create", kind: "beads-mutation" },
  { name: "beads_update", kind: "beads-mutation" },
  { name: "beads_claim", kind: "beads-mutation" },
  { name: "beads_close", kind: "beads-mutation" },
  { name: "beads_reopen", kind: "beads-mutation" },
  { name: "beads_dep", kind: "beads-mutation" },
  { name: "beads_show", kind: "beads-read" },
  { name: "beads_list", kind: "beads-read" },
  { name: "beads_search", kind: "beads-read" },
  { name: "beads_ready", kind: "beads-read" },
  { name: "beads_blocked", kind: "beads-read" },
  { name: "beads_memories", kind: "beads-read" },
  { name: "dispatch", kind: "dispatch" },
  { name: "dispatch_task", kind: "dispatch" },
  { name: "dispatch_cancel", kind: "dispatch" },
  { name: "read", kind: "read" },
  { name: "dispatch_board", kind: "read" },
  { name: "dispatch_git_log", kind: "read" },
  { name: "dispatch_git_show", kind: "read" },
  { name: "dispatch_git_status", kind: "read" },
  { name: "dispatch_git_rev_parse", kind: "read" },
  { name: "dispatch_git_ls_files", kind: "read" },
];

export const tools: ToolRef[] = orderTools(rawTools);

/** CANDIDATE model pins (PIN-RECORD; finalize at confirm — never hard-pinned). */
export const models: Record<PresetPath, { primary: ModelPin; backup: ModelPin }> = {
  work: {
    primary: { skuId: "gpt-6-astra", status: "CANDIDATE", pinRef: "PIN-01", variant: "xhigh", variantStatus: "UNVERIFIED" },
    backup: { skuId: "gpt-5.6-sol", status: "CANDIDATE", pinRef: "PIN-05", variant: "highest-available", variantStatus: "UNVERIFIED" },
  },
  personal: {
    primary: { skuId: "glm-5.3-flash", status: "CANDIDATE", pinRef: "PIN-07", variant: "max", variantStatus: "UNVERIFIED" },
    backup: { skuId: "deepseek-v4.1-flash", status: "CANDIDATE", pinRef: "PIN-10", variant: "highest-available", variantStatus: "UNVERIFIED" },
  },
};
