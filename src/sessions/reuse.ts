// F5 guarded session reuse (F5-DS-01/02/03/08): partial Writer/Seeker sessions
// resume only on recorded progress + non-terminal run record + under-budget +
// equal identity + current permission validation with no narrowing since
// capture. Identity covers model + variant + preset + seat config + tools/skills
// + host version. Completed, cancelled, and Expert-review sessions are never
// reused; a named backup model is always a fresh dispatch with logged notice.

export interface SessionIdentity {
  model: string;
  variant: string;
  preset: string;
  seatConfig: string;
  toolsSkills: string;
  hostVersion: string;
}

export interface ReuseState {
  hasProgress: boolean;
  runTerminal: boolean;
  overBudget: boolean;
  identity: SessionIdentity;
  expectedIdentity: SessionIdentity;
  permissionNarrowed: boolean;
  status: "partial" | "completed" | "cancelled";
  seat: "writer" | "seeker" | "expert";
  /** Live session-map metadata (written by the delegate path on settle):
   * the spawned session id, the wall-clock timestamp, and the model the
   * spawn ran under ("unpinned-default" when the live path pins none).
   * Optional: hand-built states omit them; validation ignores them. */
  sessionId?: string;
  updatedAt?: string;
  model?: string;
}

/** Structural verdict codes (F5-DS-03): machine-readable classification of
 * each refusal bar. Gates match on codes, never on message substrings, so
 * wording drift cannot convert a refusal into a fresh dispatch. */
export type ReuseVerdictCode =
  | "completed-bar"
  | "cancelled-bar"
  | "expert-fresh"
  | "no-progress"
  | "terminal-record"
  | "over-budget"
  | "identity-drift"
  | "permission-narrowed";

export interface ReuseVerdict {
  eligible: boolean;
  reasons: string[];
  codes: ReuseVerdictCode[];
}

/** Guarded reuse validation + the gates (F5-Q1..Q5): refuse or fresh-dispatch. */
export function validateReuse(state: ReuseState): ReuseVerdict {
  const reasons: string[] = [];
  const codes: ReuseVerdictCode[] = [];
  const bar = (code: ReuseVerdictCode, reason: string): void => {
    codes.push(code);
    reasons.push(reason);
  };
  if (state.status === "completed") bar("completed-bar", "completed sessions are never reused (F5-DS-03)");
  if (state.status === "cancelled") bar("cancelled-bar", "cancelled sessions are never reused (F5-DS-03)");
  if (state.seat === "expert") bar("expert-fresh", "Expert review sessions are always fresh (F5-DS-03)");
  if (!state.hasProgress) bar("no-progress", "resume bar: no recorded progress (F5-DS-01)");
  if (state.runTerminal) bar("terminal-record", "resume bar: terminal run record (F5-DS-01)");
  if (state.overBudget) bar("over-budget", "resume bar: over preset token budget (F5-DS-01)");
  if (JSON.stringify(state.identity) !== JSON.stringify(state.expectedIdentity)) {
    bar("identity-drift", "identity drift: fresh revalidated dispatch, never relaxed resume (F5-DS-02)");
  }
  if (state.permissionNarrowed) bar("permission-narrowed", "narrowed permissions: fresh authorized dispatch only (F5-DS-01)");
  return { eligible: reasons.length === 0, reasons, codes };
}

/** Model/permission DRIFT: a named backup is a fresh dispatch with logged
 * notice, never an equality exception; revoked rights stay revoked. */
export function dispatchBackup(namedBackup: string, authorityRevoked: boolean): { fresh: true; notice: string } {
  if (authorityRevoked) throw new Error("backup dispatch parked: revoked authority never restored");
  return { fresh: true, notice: `fresh dispatch on backup ${namedBackup} with logged notice (F5-DS-02)` };
}
