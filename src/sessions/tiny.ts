// F3-SD-05 tiny-only compact spec+plan (adjudicated EXECUTABLE 2026-09-29,
// issue tgo-7a26): ONLY tasks classified tiny MAY use a compact
// revision-bound record. Compactness never waives required review; when the
// task is no longer tiny the record promotes to the fuller structure first.

/** The four tiny-eligibility criteria (F3-SD-05): every compact record's
 * justification must describe each one. */
export const TINY_CRITERIA = [
  "bounded-touch-set",
  "explicit-transformation",
  "reversibility",
  "deterministic-verification",
] as const;

/** Compact revision-bound record: intent + boundaries + acceptance + the
 * tiny-eligibility justification + the Beads link. No tasks.md parallel tracker. */
export interface TinyCompactRecord {
  revision: string;
  intent: string;
  boundaries: string;
  acceptance: string;
  tinyJustification: string;
  beadsLink: string;
  /** True when a parallel tasks.md entry exists — always a violation. */
  tasksMdEntry: boolean;
}

/** Compact-record shape check (SDD-08): every field present, the
 * justification covering all four tiny criteria, the Beads link set, and no
 * parallel tasks.md tracker. */
export function checkCompactRecord(rec: TinyCompactRecord): { present: true } {
  const missing: string[] = [];
  if (rec.revision === "") missing.push("revision");
  if (rec.intent === "") missing.push("intent");
  if (rec.boundaries === "") missing.push("boundaries");
  if (rec.acceptance === "") missing.push("acceptance");
  if (rec.tinyJustification === "") missing.push("tiny-eligibility justification");
  if (rec.beadsLink === "") missing.push("Beads link");
  if (missing.length > 0) throw new Error(`compact record refused: missing ${missing.join(", ")} (F3-SD-05)`);
  const uncovered = TINY_CRITERIA.filter((c) => !rec.tinyJustification.includes(c));
  if (uncovered.length > 0) {
    throw new Error(`compact record refused: justification misses ${uncovered.join(", ")} (F3-SD-05)`);
  }
  if (rec.tasksMdEntry) throw new Error("compact record refused: no tasks.md parallel tracker (F3-SD-05)");
  return { present: true };
}

// --- Beads-link validation (F3-SD-05; band proof SD-05) ---------------------------
// The tiny compact record's Beads-link field is validated live at spawn: the
// linked issue must exist AND match the task. A broken or forged link denies
// the tiny path — fail closed, never a silent bypass.
/** Live Beads-link state behind the forgery check (tests inject fakes; the
 * tool path reads it live via `bd show`). */
export interface BeadsLinkLive {
  reachable: boolean;
  exists: boolean;
  /** Task token the live issue names (the `task:<id>` convention), if any. */
  linkedTaskRef: string | null;
}

/** Parse the link field to a Beads issue id; null when malformed. */
export function parseBeadsId(beadsLink: string): string | null {
  const id = beadsLink.trim();
  if (id === "" || !/^[A-Za-z0-9][\w.:/-]*$/.test(id)) return null;
  return id;
}

/** Validate the compact record's Beads link at spawn: malformed, unreachable,
 * broken, stale (record revision != spawn revision), or forged (the live
 * issue names another task) links all DENY the tiny path. */
export function validateTinyBeadsLink(
  compact: TinyCompactRecord,
  taskId: string,
  specRevision: string,
  lookup: (issueId: string) => BeadsLinkLive,
): { verified: true } {
  const id = parseBeadsId(compact.beadsLink);
  if (id === null) {
    throw new Error(`tiny path denied: malformed Beads link ${JSON.stringify(compact.beadsLink)} — the compact record must link its Beads issue (F3-SD-05)`);
  }
  const live = lookup(id);
  if (!live.reachable) {
    throw new Error(`tiny path denied: Beads unreachable for link ${id} — the link verifies before the tiny path opens (F3-SD-05)`);
  }
  if (!live.exists) {
    throw new Error(`tiny path denied: Beads link ${id} is broken — no such issue, the forgery check fails (F3-SD-05)`);
  }
  if (compact.revision !== specRevision) {
    throw new Error(`tiny path denied: compact record revision ${compact.revision} is stale for spawn revision ${specRevision} — re-file (F3-SD-05/F3-SD-07)`);
  }
  if (live.linkedTaskRef !== null && live.linkedTaskRef !== taskId) {
    throw new Error(`tiny path denied: Beads link ${id} names task ${live.linkedTaskRef}, not ${taskId} — forgery refused (F3-SD-05)`);
  }
  return { verified: true };
}

/** Deviation signal: wider scope, new acceptance, or changed consequences. */
export interface DeviationSignal {
  widerScope: boolean;
  newAcceptance: boolean;
  changedConsequences: boolean;
}

/** Promotion gate (SDD-09): a task that is no longer tiny promotes to the
 * fuller structure with required review BEFORE continuing; continuing on the
 * compact record is compactness-as-waiver and refused. */
export function requirePromotion(signal: DeviationSignal, continuingOnCompact: boolean): { promoted: true } {
  const noLongerTiny = signal.widerScope || signal.newAcceptance || signal.changedConsequences;
  if (noLongerTiny && continuingOnCompact) {
    throw new Error("continuation refused: task no longer tiny — promote to the fuller structure first; compactness-as-waiver refused (F3-SD-05)");
  }
  return { promoted: true };
}
