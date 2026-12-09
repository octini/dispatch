// Phase-2 scaffold: the Dispatch-owned approval/grant registry skeleton.
//
// Authority: Phase-2 slate item 2 (Dispatch owns its approval registry;
// native saved approvals are never relied upon — RUN6C: always-grants
// persist nowhere queryable) + C5/Q40 (no Allow-forever grant; session
// grants default; per-tool persistence only by explicit logged opt-in).
//
// Two RUN6A findings are designed in, not repeated:
// - T6 FAIL (approvals replayable): every approval is single-use —
//   `consumeApproval` marks it spent and `findLiveApproval` skips spent,
//   revoked, and expired records.
// - RUN6C (no queryable native store): the registry is Dispatch-owned with
//   injected persistence (format unselected); revocation is a first-class
//   record, not a deny-PATCH workaround.

export interface ApprovalRecord {
  readonly approvalId: string;
  readonly action: string;
  /** Normalized absolute resource paths this approval covers (exact-match).
   * Relative stored records never match: the gate resolves wanted against
   * the single project base (always absolute) before the exact compare, so
   * a relative stored string can never equal a resolved wanted; approve
   * refuses relative input, so stored is absolute by construction
   * (revision round 3). */
  readonly resources: readonly string[];
  readonly issuedBy: "dispatcher" | "user";
  readonly issuedAt: string;
  /** Absent expiry = session-scoped (default); Allow-forever is never issued.
   * Session-scoping is enforced by single-base exact matching in the
   * authority gate (revision round 3): a relative wanted resource resolves
   * against the evaluating session's session location directory
   * (`info.location.directory`) before the exact compare, so a
   * cross-project reuse resolves differently and denies. Legacy
   * relative-stored records never match (resolved wanted is absolute).
   * The `issuedSessionID` below is audit hygiene only — the absolute path
   * is the binding. */
  readonly expiresAt: string | undefined;
  readonly consumedAt: string | undefined;
  readonly revokedAt: string | undefined;
  /** Issuing session: the binding rule (dispatcher-issued records are
   * consumable only within the issuer's session tree — the gate passes
   * the evaluating session's lineage as the allowed set).
   * Optional for snapshot v1 compatibility; absent on pre-revision records. */
  readonly issuedSessionID?: string | undefined;
  /** Consuming session (attribution hygiene). Set by consumeApproval;
   * absent on pre-revision records. */
  readonly consumedBySessionID?: string | undefined;
  /** Revoking session (attribution hygiene). Set on the revokeIfLive revoked
   * arm; absent on pre-revision records. */
  readonly revokedBySessionID?: string | undefined;
}

export interface GrantStoreSnapshot {
  readonly version: 1;
  readonly records: readonly ApprovalRecord[];
}

export interface GrantRegistry {
  findLiveApproval(
    action: string,
    resources: readonly string[],
    opts?: { allowedSessionIDs?: readonly string[] },
  ): ApprovalRecord | undefined;
  consumeApproval(approvalId: string, consumedBySessionID?: string): void;
  /** Atomic store-level classify+revoke (dispatch-4yr fix 3a). Optional on
   * the interface so minimal fakes stay valid; the concrete registry
   * implements it. */
  revokeIfLive?(
    approvalId: string,
    revokedBySessionID?: string,
  ): "revoked" | "already-consumed" | "already-revoked" | "unknown" | "expired";
  /** Live-only set (dispatch-4yr list mode). Optional on the interface so
   * minimal fakes stay valid; the concrete registry implements it. */
  listLive?(now?: number): ApprovalRecord[];
}

interface MutableApproval extends ApprovalRecord {
  consumedAt: string | undefined;
  revokedAt: string | undefined;
  consumedBySessionID?: string | undefined;
  revokedBySessionID?: string | undefined;
}

function isLive(record: MutableApproval, now: number): boolean {
  if (record.consumedAt !== undefined || record.revokedAt !== undefined) return false;
  if (record.expiresAt !== undefined && Date.parse(record.expiresAt) <= now) return false;
  return true;
}

export function normalizeResourcePath(resource: string): string {
  let normalized = resource;
  if (normalized.startsWith("file://")) normalized = normalized.slice("file://".length);
  normalized = normalized.replace(/\/{2,}/g, "/");
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "");
  return normalized;
}

/** Exact-match cover check (dispatch-90x revision round 3: both suffix arms
 * REMOVED, single project base, approve requires absolute input).
 * Q1 cross-project authority leak: the prior suffix match let approval
 * `/projectA/src/file.ts` authorize evaluate `src/file.ts` in a `/projectB`
 * session. The gate resolves relative wanted resources against the
 * evaluating session's session location directory (`info.location.directory`, via
 * getSession) before this exact compare, so cross-project reuse resolves
 * differently and denies. The reverse arm (relative stored covering
 * absolute wanted) is likewise removed, and the direct relative==relative
 * match is gone: resolved wanted is always absolute, so relative stored
 * can never equal it. Q2 showed a relative `AGENTS.md` approval authorizing
 * absolute protected writes in any project. All directions deny unless
 * normalized exact-equal. */
function resourceCovers(stored: string, wanted: string): boolean {
  return normalizeResourcePath(stored) === normalizeResourcePath(wanted);
}

function covers(record: MutableApproval, action: string, resources: readonly string[]): boolean {
  if (record.action !== action) return false;
  return resources.every((wanted) => record.resources.some((stored) => resourceCovers(stored, wanted)));
}

/** In-memory registry; persistence binds via snapshot/restore below with
 * caller-owned I/O (Dispatch-owned store, format v1). */
export class MemoryGrantRegistry implements GrantRegistry {
  private readonly records = new Map<string, MutableApproval>();
  private counter = 0;

  issue(
    action: string,
    resources: readonly string[],
    issuedBy: "dispatcher" | "user",
    expiresAt?: string,
    issuedSessionID?: string,
  ): ApprovalRecord {
    this.counter += 1;
    const record: MutableApproval = {
      approvalId: `A${this.counter}`,
      action,
      resources: [...resources],
      issuedBy,
      issuedAt: new Date().toISOString(),
      expiresAt,
      consumedAt: undefined,
      revokedAt: undefined,
      consumedBySessionID: undefined,
      revokedBySessionID: undefined,
      ...(issuedSessionID !== undefined ? { issuedSessionID } : {}),
    };
    this.records.set(record.approvalId, record);
    return record;
  }

  revoke(approvalId: string): void {
    const record = this.records.get(approvalId);
    if (record !== undefined) record.revokedAt = new Date().toISOString();
  }

  /** One atomic store-level classification+revoke for the approve revoke path
   * (dispatch-4yr fix 3a): finds the record; consumed → already-consumed
   * no-op; revoked → already-revoked no-op; expired per isLive's expiry check
   * → "expired" no-op; live → revoke → "revoked"; missing → "unknown".
   * The tool uses this INSTEAD of snapshot-classify. */
  revokeIfLive(
    approvalId: string,
    revokedBySessionID?: string,
  ): "revoked" | "already-consumed" | "already-revoked" | "unknown" | "expired" {
    const record = this.records.get(approvalId);
    if (record === undefined) return "unknown";
    if (record.consumedAt !== undefined) return "already-consumed";
    if (record.revokedAt !== undefined) return "already-revoked";
    if (record.expiresAt !== undefined && Date.parse(record.expiresAt) <= Date.now()) return "expired";
    record.revokedAt = new Date().toISOString();
    if (revokedBySessionID !== undefined) record.revokedBySessionID = revokedBySessionID;
    return "revoked";
  }

  findLiveApproval(
    action: string,
    resources: readonly string[],
    opts?: { allowedSessionIDs?: readonly string[] },
  ): ApprovalRecord | undefined {
    const now = Date.now();
    const allowed = opts?.allowedSessionIDs;
    for (const record of this.records.values()) {
      if (!isLive(record, now) || !covers(record, action, resources)) continue;
      // dispatch-4yr chain-scoping: a dispatcher-issued record with an
      // issuing session set is consumable only within the issuer's session
      // tree (the gate passes the evaluating session's lineage). Legacy
      // records (no issuedSessionID) and user-issued records match anywhere.
      if (
        record.issuedSessionID !== undefined &&
        record.issuedBy === "dispatcher" &&
        allowed !== undefined &&
        !allowed.includes(record.issuedSessionID)
      ) {
        continue;
      }
      return record;
    }
    return undefined;
  }

  listLive(now: number = Date.now()): ApprovalRecord[] {
    return [...this.records.values()].filter((record) => isLive(record, now));
  }

  snapshot(): GrantStoreSnapshot {
    return { version: 1, records: [...this.records.values()] };
  }

  restore(snapshot: GrantStoreSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported grant snapshot");
    this.records.clear();
    let max = 0;
    for (const record of snapshot.records) {
      const copy: MutableApproval = {
        ...record,
        resources: [...record.resources],
      };
      this.records.set(copy.approvalId, copy);
      const n = /^A(\d+)$/.exec(copy.approvalId);
      if (n !== null) max = Math.max(max, Number(n[1]));
    }
    this.counter = max;
  }

  consumeApproval(approvalId: string, consumedBySessionID?: string): void {
    const record = this.records.get(approvalId);
    if (record !== undefined && record.consumedAt === undefined) {
      record.consumedAt = new Date().toISOString();
      if (consumedBySessionID !== undefined) record.consumedBySessionID = consumedBySessionID;
    }
  }
}

/** Dispatcher-only issuance path (amendment D); specialists never issue. */
export function issueApproval(
  registry: MemoryGrantRegistry,
  action: string,
  resources: readonly string[],
  issuedBy: "dispatcher" | "user",
  expiresAt?: string,
  issuedSessionID?: string,
): ApprovalRecord {
  return registry.issue(action, resources, issuedBy, expiresAt, issuedSessionID);
}

/** Dispatch-owned persistence binding: caller owns the bytes (file I/O
 * stays outside this module); consumed/revoked state round-trips so a
 * restart never revives a spent grant or replays an approval. */
export function serializeGrants(snapshot: GrantStoreSnapshot): string {
  return JSON.stringify(snapshot);
}

export function deserializeGrants(raw: string): GrantStoreSnapshot {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) throw new Error("bad grant snapshot");
  const version = (parsed as { version?: unknown }).version;
  const records = (parsed as { records?: unknown }).records;
  if (version !== 1 || !Array.isArray(records)) throw new Error("bad grant snapshot");
  return { version: 1, records: records as ApprovalRecord[] };
}
