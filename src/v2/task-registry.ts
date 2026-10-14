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
  /** Workspace-relative resource paths this approval covers. */
  readonly resources: readonly string[];
  readonly issuedBy: "dispatcher" | "user";
  readonly issuedAt: string;
  /** Absent expiry = session-scoped (default); Allow-forever is never issued. */
  readonly expiresAt: string | undefined;
  readonly consumedAt: string | undefined;
  readonly revokedAt: string | undefined;
}

export interface GrantStoreSnapshot {
  readonly version: 1;
  readonly records: readonly ApprovalRecord[];
}

export interface GrantRegistry {
  findLiveApproval(action: string, resources: readonly string[]): ApprovalRecord | undefined;
  consumeApproval(approvalId: string): void;
}

interface MutableApproval extends ApprovalRecord {
  consumedAt: string | undefined;
  revokedAt: string | undefined;
}

function isLive(record: MutableApproval, now: number): boolean {
  if (record.consumedAt !== undefined || record.revokedAt !== undefined) return false;
  if (record.expiresAt !== undefined && Date.parse(record.expiresAt) <= now) return false;
  return true;
}

function covers(record: MutableApproval, action: string, resources: readonly string[]): boolean {
  if (record.action !== action) return false;
  return resources.every((r) => record.resources.includes(r));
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
    };
    this.records.set(record.approvalId, record);
    return record;
  }

  revoke(approvalId: string): void {
    const record = this.records.get(approvalId);
    if (record !== undefined) record.revokedAt = new Date().toISOString();
  }

  findLiveApproval(action: string, resources: readonly string[]): ApprovalRecord | undefined {
    const now = Date.now();
    for (const record of this.records.values()) {
      if (isLive(record, now) && covers(record, action, resources)) return record;
    }
    return undefined;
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

  consumeApproval(approvalId: string): void {
    const record = this.records.get(approvalId);
    if (record !== undefined && record.consumedAt === undefined) {
      record.consumedAt = new Date().toISOString();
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
): ApprovalRecord {
  return registry.issue(action, resources, issuedBy, expiresAt);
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
