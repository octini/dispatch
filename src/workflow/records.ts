// F3 SDD-workflow runtime: task records (F3-SD-05; F3Q3).
// Standard and heavy tasks use a fuller structure under the same gates;
// tiny tasks use the compact revision-bound record (sessions/tiny.ts).
// Beads is the sole tracker: every record links from Beads — there is no
// tasks.md parallel tracker.
export type { TinyCompactRecord } from "../sessions/tiny.js";
export { checkCompactRecord, requirePromotion, TINY_CRITERIA, validateTinyBeadsLink, parseBeadsId, type BeadsLinkLive } from "../sessions/tiny.js";

/** Standard task record: the fuller structure under the same gates. */
export interface StandardTaskRecord {
  revision: string;
  requirements: string;
  plan: string;
  approvalRef: string;
  consequentialChoices: string[];
  beadsLink: string;
  /** True when a parallel tasks.md entry exists — always a violation. */
  tasksMdEntry: boolean;
}

/** Heavy task record: the standard structure plus consult and council refs. */
export interface HeavyTaskRecord extends StandardTaskRecord {
  consultRefs: string[];
  councilVerdictRef: string;
}

function checkNoParallelTracker(tasksMdEntry: boolean): void {
  if (tasksMdEntry) throw new Error("record refused: no tasks.md parallel tracker (F3-SD-05)");
}

/** Standard-record shape check: every field present, the approval named,
 * the Beads link set, no parallel tracker. */
export function checkStandardRecord(rec: StandardTaskRecord): { present: true } {
  const missing: string[] = [];
  if (rec.revision === "") missing.push("revision");
  if (rec.requirements === "") missing.push("requirements");
  if (rec.plan === "") missing.push("plan");
  if (rec.approvalRef === "") missing.push("approvalRef");
  if (rec.beadsLink === "") missing.push("beads-link");
  if (missing.length > 0) throw new Error(`standard record refused: missing ${missing.join(", ")} (F3-SD-05)`);
  checkNoParallelTracker(rec.tasksMdEntry);
  return { present: true };
}

/** Heavy-record shape check: the standard shape plus consult refs and the
 * council verdict ref (the council is MANDATORY for heavy). */
export function checkHeavyRecord(rec: HeavyTaskRecord): { present: true } {
  checkStandardRecord(rec);
  const missing: string[] = [];
  if (rec.consultRefs.length === 0) missing.push("consultRefs");
  if (rec.councilVerdictRef === "") missing.push("councilVerdictRef");
  if (missing.length > 0) throw new Error(`heavy record refused: missing ${missing.join(", ")} (F3-SD-05)`);
  return { present: true };
}
