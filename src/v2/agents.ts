// Phase-2/5 fix (dispatch-4mw.24 finding #1): Dispatch V2 host agent definitions.
//
// Authority: docs/v2-migration/PLAN.md section 4 ("Agent creation uses
// supported configuration/agent files unless a verified API supplies
// creation: documented `ctx.agent.transform` edits existing agents and has
// no `add` method") + section 6 ("Install/define agents through verified
// config rather than inventing `editor.add`") + section 10.1 settled
// primary-agent policy (Dispatcher default; native Plan separate read-only;
// native Build gated) + docs/features/agent-roles.md F1-AR-01/02/03
// + docs/features/permissions.md F2-PE-07 + docs/features/models-presets.md
// F7-MP-10 (exact SKUs pinned at build via live picker; Pi-era pins do not
// transfer) + src/v2/seats.ts (seat data) + src/v2/server-package.ts
// (agentProvisioning: "config-files").
//
// Mechanism: config-level `agents` + `default_agent` (V2 `/v2/docs/agents/`),
// generated from DISPATCH_SEATS — never hand-hacked, never a plugin
// `editor.add` (no such method on the verified API). The installer writes
// this output on setup (F9 step4-agents follow-up); the pilot applies it to
// its isolated config. Pi-era src/ is untouched; the port is additive.

import { DISPATCH_SEATS, type SeatId } from "./seats.js";
import { SEAT_OVERLAYS, STYLE_CORE } from "./style.js";

/** V2 agent mode (docs `/v2/docs/agents/`): primary, subagent, or all. */
export type DispatchAgentMode = "primary" | "subagent" | "all";

/** One V2 permission rule (ordered; last matching rule wins). */
export interface DispatchAgentPermission {
  readonly action: string;
  readonly resource: string;
  readonly effect: "allow" | "ask" | "deny";
}

/** Subset of the host `Config.AgentEncoded` shape this generator owns. */
export interface DispatchAgentDefinition {
  readonly description: string;
  readonly mode: DispatchAgentMode;
  /** Agent prompt (V2 `prompt`; replaces the provider base prompt). */
  readonly prompt: string;
  readonly permissions: readonly DispatchAgentPermission[];
  /** Model pin, present only when generated with a preset (F7 assignment
   * slice, user decision 2026-12-05). Absent under `none` (F7-MP-10:
   * re-pin at build stays the default). */
  readonly model?: string;
}

/** Model preset id: `personal` (OpenCode Go string form
 * `provider/model#variant`), `work` (Copilot Business names, data only),
 * or `none` (no pins - the default, current behavior). */
export type ModelPresetId = "personal" | "work" | "none";

/** Binding-boundary check for the adapter-owned model preset (dispatch-cy0
 * piece 3 rider b): the preset arrives as untrusted input — only the three
 * table ids hold. Anything else is malformed, never a new preset. */
export function isModelPresetId(value: unknown): value is ModelPresetId {
  return value === "personal" || value === "work" || value === "none";
}

/** Resolve the adapter-owned preset at the binding: a malformed value
 * reads as the `personal` default (pi-delegate precedent) — the caller
 * logs the downgrade warning, this function only resolves. */
export function resolveModelPreset(value: unknown): ModelPresetId {
  return isModelPresetId(value) ? value : "personal";
}

/** Per-seat model assignment plus one named backup per seat (F7-MP-01/02
 * + F7-MP-04/05). Backups are documented data only: the backup-dispatch
 * machinery is a follow-up, so backups are never applied to agents. */
export interface ModelPreset {
  readonly assignment: Readonly<Record<SeatId, string>>;
  readonly backups: Readonly<Record<SeatId, string>>;
}

/** Personal-path FIXED assignment (F7-MP-02, user decision 2026-12-05):
 * host-confirmed OpenCode Go string form `provider/model#variant`. The
 * only change vs the F7 September table is expert -> DeepSeek V4.1 Flash. */
export const PERSONAL_MODEL_PRESET: ModelPreset = {
  assignment: {
    dispatcher: "opencode-go/glm-5.3-flash#max",
    writer: "opencode-go/muse-spark-1.3-contributor#xhigh",
    seeker: "opencode-go/muse-spark-1.3-contributor#xhigh",
    expert: "opencode-go/deepseek-v4.1-flash#max",
  },
  backups: {
    dispatcher: "opencode-go/deepseek-v4.1-flash",
    writer: "opencode-go/mimo-v2.6-flash",
    seeker: "opencode-go/mimo-v2.6-flash",
    expert: "opencode-go/qwen3.8-flash",
  },
};

/** Work-path FIXED assignment (F7-MP-01) + named backups (F7-MP-04).
 * SKU strings are Copilot Business names verbatim from the F7 spec -
 * recorded as data, UNPINNED pending a Copilot catalog check (F7-MP-10).
 * Never applied by default; ships as data only. */
export const WORK_MODEL_PRESET: ModelPreset = {
  assignment: {
    dispatcher: "Astra (xhigh)",
    writer: "Luna (max)",
    seeker: "Luna (max)",
    expert: "Astra (xhigh)",
  },
  backups: {
    dispatcher: "Sol",
    writer: "Terra",
    seeker: "Terra",
    expert: "Sol",
  },
};

/** Preset tables by id (no `none`: `none` carries no table). */
export const MODEL_PRESETS: Readonly<Record<"personal" | "work", ModelPreset>> = {
  personal: PERSONAL_MODEL_PRESET,
  work: WORK_MODEL_PRESET,
};

// --- F7 backup-dispatch machinery (dispatch-cy0 piece 1: F7-MP-04/05/06). ---
//
// The trigger classes are PARAMETERS here: the Nas probe refines the
// DETECTION later, never this vocabulary. Unavailability means
// provider-reported missing/quota-exhausted/decommissioned, OR dispatch
// failure after the bounded retries, OR explicit user declaration — never
// performance/quality (those route to assignment-change per F7-MP-09) and
// never seat self-declaration alone (the backup carrier is dispatcher-only
// anyway — the delegate tool enforces it, so a seat cannot declare its own
// model unavailable).
//
// ENFORCEMENT BOUNDARY (recorded, not implemented): this section owns the
// substitution PATH (the one named backup per seat per path). Refusing
// off-assignment models on the delegate tool (the per-seat hard pin) is the
// hard-pin probe's outcome — the user decides, the session-flag ruling says
// the flag is user authority — so normal dispatches stay unenforced here.
// The preset backup tables are the ONLY writer of envelope.model.

/** Substitution trigger classes (F7-MP-06): the ONLY backup triggers. */
export type BackupTrigger = "unavailability" | "bounded-retry-failure" | "user-declaration";

/** Controlled trigger vocabulary: anything outside these three refuses. */
export const BACKUP_TRIGGERS: readonly BackupTrigger[] = [
  "unavailability",
  "bounded-retry-failure",
  "user-declaration",
];

/** Trigger-class check: performance/quality/anything-else is never a trigger. */
export function isBackupTrigger(value: unknown): value is BackupTrigger {
  return (
    value === "unavailability" ||
    value === "bounded-retry-failure" ||
    value === "user-declaration"
  );
}

/** Detected trigger class (dispatch-cy0 piece 2): the three backup triggers
 * plus `unclassified` for unknown error types. Unclassified NEVER feeds
 * noteBackupCrash (its whitelist refuses it) — an unknown signal never
 * auto-escalates; the dispatcher decides manually. */
export type DetectedTriggerClass = BackupTrigger | "unclassified";

/** Provider error types surfacing UNAVAILABILITY (Nas probe, verified
 * 2026-12-06): no-route covers missing/decommissioned/misconfigured models;
 * the quota classes cover quota-exhausted per F7-MP-06. */
export const UNAVAILABLE_ERROR_TYPES: readonly string[] = [
  "provider.no-route",
  "provider.quota",
  "provider.go-limit",
  "provider.budget-limit",
  "provider.model-budget-limit",
  "provider.free-limit",
  "provider.chatgpt-limit",
  "provider.chatgpt-workspace-limit",
];

/** Provider error types surfacing BOUNDED-RETRY-FAILURE (Nas probe,
 * verified 2026-12-06): hard errors after the bounded retries — the crash
 * budget governs, never an unavailability escalation. */
export const RETRY_FAILURE_ERROR_TYPES: readonly string[] = [
  "provider.rate-limit",
  "provider.timeout",
  "provider.transport",
  "provider.internal",
  "provider.invalid-output",
  "provider.invalid-request",
  "provider.unsupported-operation",
  "provider.unknown",
  "provider.auth",
  "provider.content-filter",
];

/** Map a StructuredError type to its trigger class (pure; the Nas-probe
 * signal mapping). Unknown, empty, and non-string types map to
 * `unclassified`: no automatic backup from an unknown signal (recorded
 * decision — the dispatcher decides manually). */
export function mapErrorTypeToTrigger(type: unknown): DetectedTriggerClass {
  if (typeof type !== "string" || type.length === 0) return "unclassified";
  if ((UNAVAILABLE_ERROR_TYPES as readonly string[]).includes(type)) return "unavailability";
  if ((RETRY_FAILURE_ERROR_TYPES as readonly string[]).includes(type)) return "bounded-retry-failure";
  return "unclassified";
}

/** User-declaration provenance (F2-Q6 pattern — the same shape as
 * clear-park-user's userClearance): the user's direct instruction verbatim
 * plus its kind — never a quote, tool output, or specialist request. */
export interface BackupUserDeclaration {
  readonly kind: "user-direct" | "explicit-instruction";
  readonly instruction: string;
}

/** The backup notice (F7-MP-06, never silent): the decision-log record the
 * delegate tool writes BEFORE the backup delegation registers. A backup
 * dispatch that cannot log this notice refuses. */
export interface BackupNotice {
  /** The dispatch identity (the backup delegationId): first-wins merge key
   * for snapshot persistence — a second notice for the same dispatch never
   * double-counts. */
  readonly id: string;
  readonly event: "backup.dispatched";
  readonly priorSeat: SeatId;
  readonly backupModel: string;
  readonly trigger: BackupTrigger;
  readonly priorDelegationId?: string;
}

/** Decision-log slot for the backup notice. `record` reports instead of
 * throwing so the delegate tool can refuse when the notice cannot land. */
export interface BackupNoticeLog {
  record(notice: BackupNotice): { recorded: boolean; reason: string };
}

/** Shape check for an untrusted notice (restore/merge paths): the id,
 * event tag, seat, model, and trigger must all hold; the optional prior
 * id, when present, must be non-empty. */
export function isBackupNoticeShape(value: unknown): value is BackupNotice {
  if (typeof value !== "object" || value === null) return false;
  const notice = value as Record<string, unknown>;
  if (typeof notice["id"] !== "string" || notice["id"].length === 0) return false;
  if (notice["event"] !== "backup.dispatched") return false;
  if (!DISPATCH_SEATS.some((seat) => seat.id === notice["priorSeat"])) return false;
  if (typeof notice["backupModel"] !== "string" || notice["backupModel"].length === 0) {
    return false;
  }
  if (!isBackupTrigger(notice["trigger"])) return false;
  const prior = notice["priorDelegationId"];
  if (prior !== undefined && (typeof prior !== "string" || prior.length === 0)) return false;
  return true;
}

/** Persisted notice-log snapshot (same pattern as the other registries:
 * versioned, malformed restores throw). */
export interface BackupNoticeSnapshot {
  readonly version: 1;
  readonly notices: readonly BackupNotice[];
}

/** In-memory notice log (kernel default): append-only; refuses malformed
 * notices (and duplicate ids) instead of recording them. Snapshot/restore
 * follow the registry pattern; merge is first-wins by id — existing
 * entries are never overwritten, new valid ids are gained, invalid
 * entries are skipped and counted (append-only needs no rank/upgrade). */
export class MemoryBackupNoticeLog implements BackupNoticeLog {
  private readonly notices: BackupNotice[] = [];

  record(notice: BackupNotice): { recorded: boolean; reason: string } {
    if (!isBackupNoticeShape(notice)) {
      return { recorded: false, reason: "BACKUP-NOTICE-INVALID" };
    }
    if (this.notices.some((entry) => entry.id === notice.id)) {
      return { recorded: false, reason: "BACKUP-NOTICE-DUPLICATE" };
    }
    this.notices.push(Object.freeze({ ...notice }));
    return { recorded: true, reason: "BACKUP-NOTICE-RECORDED" };
  }

  entries(): readonly BackupNotice[] {
    return [...this.notices];
  }

  snapshot(): BackupNoticeSnapshot {
    return { version: 1, notices: [...this.notices] };
  }

  restore(snapshot: BackupNoticeSnapshot): void {
    if (snapshot === undefined || snapshot === null || snapshot.version !== 1) {
      throw new Error("unsupported backup notice snapshot");
    }
    if (!Array.isArray(snapshot.notices)) {
      throw new Error("malformed backup notice snapshot");
    }
    const seen = new Set<string>();
    for (const notice of snapshot.notices) {
      if (!isBackupNoticeShape(notice) || seen.has(notice.id)) {
        throw new Error("malformed backup notice snapshot");
      }
      seen.add(notice.id);
    }
    this.notices.length = 0;
    for (const notice of snapshot.notices) {
      this.notices.push(Object.freeze({ ...notice }));
    }
  }

  /**
   * Union a snapshot into the live log: first-wins by id (existing entries
   * never regress), new valid ids gained, invalid entries skipped. Returns
   * the counts; never throws on data (use restore for fail-closed loads).
   */
  merge(snapshot: BackupNoticeSnapshot): { gained: number; skipped: number; invalid: number } {
    let gained = 0;
    let skipped = 0;
    let invalid = 0;
    if (
      snapshot === undefined ||
      snapshot === null ||
      snapshot.version !== 1 ||
      !Array.isArray(snapshot.notices)
    ) {
      return { gained, skipped, invalid };
    }
    const seen = new Set(this.notices.map((entry) => entry.id));
    for (const notice of snapshot.notices) {
      if (!isBackupNoticeShape(notice)) {
        invalid += 1;
        continue;
      }
      if (seen.has(notice.id)) {
        skipped += 1;
        continue;
      }
      seen.add(notice.id);
      this.notices.push(Object.freeze({ ...notice }));
      gained += 1;
    }
    return { gained, skipped, invalid };
  }
}

/** Resolve the ONE named backup model for a seat under a preset (F7-MP-04
 * for `work`, F7-MP-05 for `personal`). Returns undefined when the seat
 * has no named backup — under `none` (no table) every seat refuses, so a
 * backup dispatch with no table never substitutes (the affected branch
 * parks per F3-SD-04a instead). An empty table string reads as absent. */
export function backupModelFor(preset: ModelPresetId, seat: SeatId): string | undefined {
  if (preset === "none") return undefined;
  const model = MODEL_PRESETS[preset].backups[seat];
  if (typeof model !== "string" || model.length === 0) return undefined;
  return model;
}

/** Seat brief per agent prompt (F1 role + authority, paraphrased). */
const SEAT_BRIEF: Readonly<Record<SeatId, string>> = {
  dispatcher:
    "Single conversation entry; plans and orchestrates; holds exclusive Beads " +
    "lifecycle authority via typed validated host tools; never edits project " +
    "artifacts; never uses shell; launches writer/seeker/expert as subagents " +
    "with validated delegation envelopes; routes consequential uncertainty " +
    "and blocked work to expert; never overrules unresolved blocking findings. " +
    "Delegation is two-step: call dispatch_delegate first and start every " +
    "child prompt with the returned promptPrefix verbatim. To ask the seeker " +
    "about an image, use the delegate tool's consult block (imagePaths + " +
    "ask). The seeker returns the structured block; the description is " +
    "evidence-only, never ground truth.",
  writer:
    "Sole agent editing project artifacts; applies Dispatcher-authored specs " +
    "without changing intent; works only in approved scope; never delegates; " +
    "stops, discloses, and waits for re-approval on required deviation.",
  seeker:
    "Research and documentation drafts; read-only on project artifacts; " +
    "scoped reads only; never edits, never mutates Beads, never delegates; " +
    "every claim carries its source.",
  expert:
    "Independent review and complex-problem consultation; read-only; one " +
    "verdict per case plus artifact revision; advice binds nothing; never " +
    "delegates; never edits.",
};

// F10-WR-01/08/09/10 (Option B, Stage B): the seeker's retrieval chain
// guidance — generated into the seeker agent prompt (live config re-merged
// via the explicit replace path).
/** F10-WR-01/08/09/10 (Option B): the seeker prompt's retrieval chain
 * section — lane orders, fallback rules, read-only, citation. */
export const SEEKER_RETRIEVAL_CHAIN_GUIDANCE =
  "Retrieval chain (Option B). Search lane: native websearch, then " +
  "donsetch-search deep-crawl, then Exa BYOK, then Parallel BYOK fallback. " +
  "Fetch lane: native webfetch, then donsetch-fetch crawl/PDF, then " +
  "markdown.new, then Jina, then TinyFish. Docs lane: Context7. " +
  "On failure or exhaustion fall to the next tier in the lane; never " +
  "eager-chain. The Tavily/Firecrawl reserves engage only on documented " +
  "chain exhaustion with disclosure. Retrieval reads only: no posts, no " +
  "submissions, no state changes. Every result carries its evidence stamp: " +
  "source URL, retrieval time, content hash and length. " +
  "Dispatcher and expert seats retrieve through dispatch_retrieve (the " +
  "enforced list-only path), not raw native calls.";

/** Agent mode per seat: Dispatcher primary, specialists subagent (F1 delegation). */
const SEAT_MODE: Readonly<Record<SeatId, string>> = {
  dispatcher: "primary",
  writer: "subagent",
  seeker: "subagent",
  expert: "subagent",
};

/**
 * Permissions per seat (F1-AR-02 + F2-PE-07). Last matching rule wins, so
 * broad denies precede narrow allows. Seeker/Expert shell gaps are NOT
 * duplicated here: the read-only allowlist is enforced by the plugin
 * `permission.evaluate` gate (authority-gate.ts), and duplicating it in
 * config would drift; agent config denies edit + nested delegation only.
 *
 * Single source of truth (dispatch-npj Part 2): the edit deny derives from
 * seats.ts `editsProjectArtifacts` (Writer-only true) via `editDenyFor`
 * below — no hardcoded seat-name list. Enforcement lives here (host
 * agent-config deny floor) plus the plugin `permission.evaluate` gate
 * (authority-gate.ts shell policy reads the same seats.ts via
 * `shellPolicyForAgent`); seats.ts carries the descriptive flag, this table
 * and the gate carry the enforcement.
 */
function editDenyFor(seat: SeatId): readonly DispatchAgentPermission[] {
  const flag = DISPATCH_SEATS.find((s) => s.id === seat)?.editsProjectArtifacts;
  if (flag === true) return [];
  return [{ action: "edit", resource: "*", effect: "deny" }];
}

const SEAT_PERMISSIONS: Readonly<Record<SeatId, readonly DispatchAgentPermission[]>> = {
  dispatcher: [
    ...editDenyFor("dispatcher"),
    { action: "shell", resource: "*", effect: "deny" },
    { action: "subagent", resource: "*", effect: "deny" },
    { action: "subagent", resource: "writer", effect: "allow" },
    { action: "subagent", resource: "seeker", effect: "allow" },
    { action: "subagent", resource: "expert", effect: "allow" },
  ],
  writer: [...editDenyFor("writer"), { action: "subagent", resource: "*", effect: "deny" }],
  seeker: [
    ...editDenyFor("seeker"),
    { action: "subagent", resource: "*", effect: "deny" },
  ],
  expert: [
    ...editDenyFor("expert"),
    { action: "subagent", resource: "*", effect: "deny" },
  ],
};

/** Agent prompt for a seat: shared style core + per-seat overlay + brief. */
export function seatSystemPrompt(seat: SeatId): string {
  const brief = seat === "seeker" ? `${SEAT_BRIEF[seat]} ${SEEKER_RETRIEVAL_CHAIN_GUIDANCE}` : SEAT_BRIEF[seat];
  return `${STYLE_CORE} ${SEAT_OVERLAYS[seat]} ${brief}`;
}

/** Agent definition for one seat, generated from seats.ts + style.
 * `preset` attaches the preset `model` pin when `personal`/`work`;
 * `none` (default) generates no `model` key (current behavior). */
export function agentForSeat(seat: SeatId, preset: ModelPresetId = "none"): DispatchAgentDefinition {
  const found = DISPATCH_SEATS.find((s) => s.id === seat);
  if (found === undefined) throw new Error(`unknown seat: ${seat}`);
  const base: DispatchAgentDefinition = {
    description: found.role,
    mode: SEAT_MODE[seat] as DispatchAgentMode,
    prompt: seatSystemPrompt(seat),
    permissions: SEAT_PERMISSIONS[seat],
  };
  if (preset === "none") return base;
  return { ...base, model: MODEL_PRESETS[preset].assignment[seat] };
}

/** All four Dispatch agent definitions, keyed by seat id. */
export function dispatchAgents(preset: ModelPresetId = "none"): Record<SeatId, DispatchAgentDefinition> {
  return {
    dispatcher: agentForSeat("dispatcher", preset),
    writer: agentForSeat("writer", preset),
    seeker: agentForSeat("seeker", preset),
    expert: agentForSeat("expert", preset),
  };
}

/**
 * Full config fragment to merge into `opencode.json`: `default_agent`
 * dispatcher (settled §10.1) + the four `agents` + the Build gate
 * (`build.disabled:true` — outside normal selection unless explicitly
 * enabled in a separately bounded mode). Native Plan is untouched
 * (separate read-only mode, no override).
 */
export interface DispatchAgentsConfig {
  readonly default_agent: string;
  readonly agents: Readonly<Record<string, DispatchAgentDefinition | { readonly disabled: true }>>;
}

export function dispatchAgentsConfig(preset: ModelPresetId = "none"): DispatchAgentsConfig {
  const agents = dispatchAgents(preset);
  return {
    default_agent: "dispatcher",
    agents: {
      dispatcher: agents.dispatcher,
      writer: agents.writer,
      seeker: agents.seeker,
      expert: agents.expert,
      build: { disabled: true },
    },
  };
}

// --- F9 step4-agents follow-up (dispatch-vis): no-clobber config merge. //
//
// Authority: docs/v2-migration/PILOT-FINDINGS.md finding #1 (V2 plugins
// cannot add agents — `ctx.agent.transform` has no `add`; the product
// install/bootstrap writes config-level `agents` + `default_agent`) +
// docs/features/bootstrap-init.md F9-BS-10 ("Modified surface (markers
// intact, content changed) → the user's edit WINS; disclose divergence
// from the shipped version. Never overwrite a user edit; never silently
// skip a missing layer.") + F9-BS-04 (first pass appends only-when-absent;
// idempotent rerun skips what is already set up — zero writes).
//
// The installer resolves the target `opencode.json` path (never a hardcoded
// pilot root); this module owns only the pure merge semantics both the
// installer effect and the step4 runner tests share. No I/O here.

/** Dispatch-owned `agents` keys: the four seats plus the Build gate. Native
 * `plan` is NEVER owned (separate read-only mode, no override) and every
 * other agent key belongs to its owner. */
export const DISPATCH_OWNED_AGENT_KEYS: readonly string[] = [
  "dispatcher",
  "writer",
  "seeker",
  "expert",
  "build",
];

/** Outcome of merging the generated Dispatch agents into a parsed config.
 * `merged` is the full config content (every existing top-level key and
 * every non-Dispatch agent preserved byte-for-value); `applied` names the
 * Dispatch keys written; `skipped` names conflicting user-owned keys kept
 * with divergence disclosed; `changed` is false on an idempotent re-merge. */
export interface AgentsMergeOutcome {
  readonly merged: Record<string, unknown>;
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
  readonly disclosures: readonly string[];
  readonly changed: boolean;
}

/** Order-insensitive JSON equality (parsed configs preserve file key order,
 * so `JSON.stringify` comparison would false-negative on reordered keys). */
function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => jsonEqual(item, (b as unknown[])[i]));
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const ka = Object.keys(ra);
  const kb = Object.keys(rb);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(rb, k) && jsonEqual(ra[k], rb[k]));
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Merge `dispatchAgentsConfig(preset)` into a parsed `opencode.json` value
 * with per-key no-clobber semantics (F9-BS-10): absent Dispatch keys are
 * added, matching keys are left alone, and conflicting user-owned keys are
 * disclosed and SKIPPED (user edit wins) — never overwritten. Every
 * existing top-level key and every non-Dispatch agent (including native
 * `plan`) passes through untouched. Under `none` (default) no model pins
 * are ever written (F7-MP-10: re-pin at build; the generator carries no
 * `model` key) — current behavior, unchanged. Under `personal`/`work` the
 * preset `model` field merges per agent: an absent `model` key on an
 * otherwise-matching agent is added; a pre-existing `model` key is
 * user-owned by construction (F7-MP-09) and is preserved with
 * skip-with-disclosure, never overwritten.
 *
 * `null`/`undefined` input reads as a missing file (merge onto `{}` — the
 * caller gates creation on setup authorization per the F9 step rules). A
 * non-object root cannot be merged without destroying user content, so it
 * is returned unchanged with a refusal disclosure.
 */
export function mergeAgentsIntoConfig(existing: unknown, preset: ModelPresetId = "none"): AgentsMergeOutcome {
  if (existing === null || existing === undefined) {
    const fresh = mergeAgentsIntoConfig({}, preset);
    return {
      merged: fresh.merged,
      applied: fresh.applied,
      skipped: [],
      disclosures: ["opencode.json missing: Dispatch agents created (setup-authorized create)"],
      changed: true,
    };
  }
  if (!isPlainRecord(existing)) {
    const disclosure =
      "opencode.json root is not an object: agents merge refused; user content never overwritten";
    return { merged: existing as Record<string, unknown>, applied: [], skipped: ["<config-root>"], disclosures: [disclosure], changed: false };
  }
  const generated = dispatchAgentsConfig(preset);
  const applied: string[] = [];
  const skipped: string[] = [];
  const disclosures: string[] = [];
  const merged: Record<string, unknown> = { ...existing };

  // `default_agent`: set only when absent; a divergent user value wins.
  if (!Object.prototype.hasOwnProperty.call(merged, "default_agent")) {
    merged["default_agent"] = generated.default_agent;
    applied.push("default_agent");
  } else if (merged["default_agent"] !== generated.default_agent) {
    skipped.push("default_agent");
    disclosures.push(
      `default_agent "${String(merged["default_agent"])}" is user-owned; kept (Dispatcher default not forced)`,
    );
  }

  // `agents` map: per-key merge; a non-object map is user content — refuse.
  const rawAgents = merged["agents"];
  if (rawAgents === undefined) {
    merged["agents"] = {};
  } else if (!isPlainRecord(rawAgents)) {
    skipped.push("agents");
    disclosures.push("agents map is not an object: agents merge refused for the map; user content never overwritten");
    return { merged, applied, skipped, disclosures, changed: applied.length > 0 };
  }
  const agentsMap: Record<string, unknown> = { ...(merged["agents"] as Record<string, unknown>) };
  const generatedAgents = generated.agents as Record<string, unknown>;
  for (const key of DISPATCH_OWNED_AGENT_KEYS) {
    const path = `agents.${key}`;
    if (!Object.prototype.hasOwnProperty.call(agentsMap, key)) {
      agentsMap[key] = generatedAgents[key];
      applied.push(path);
    } else if (!jsonEqual(agentsMap[key], generatedAgents[key])) {
      // Preset model-field pass (F7-MP-09): when the non-model content
      // matches, the `model` field merges independently — an absent key is
      // added, a present key is user-owned and preserved. Any other
      // divergence keeps the whole-key user-edit-wins skip below.
      if (preset !== "none" && key !== "build" && isPlainRecord(agentsMap[key])) {
        const { model: existingModel, ...existingRest } = agentsMap[key] as Record<string, unknown>;
        const { model: generatedModel, ...generatedRest } = generatedAgents[key] as Record<string, unknown>;
        if (jsonEqual(existingRest, generatedRest)) {
          const modelPath = `${path}.model`;
          if (!Object.prototype.hasOwnProperty.call(agentsMap[key] as Record<string, unknown>, "model")) {
            agentsMap[key] = { ...(agentsMap[key] as Record<string, unknown>), model: generatedModel };
            applied.push(modelPath);
          } else if (!jsonEqual(existingModel, generatedModel)) {
            skipped.push(modelPath);
            disclosures.push(`${modelPath} differs from the generated Dispatch definition; user edit wins, kept`);
          }
          continue;
        }
      }
      // Conflicting user-owned key (F9-BS-10): disclose and skip the key —
      // the user's edit wins; every other key still merges.
      skipped.push(path);
      disclosures.push(`${path} differs from the generated Dispatch definition; user edit wins, kept`);
    }
  }
  merged["agents"] = agentsMap;
  return { merged, applied, skipped, disclosures, changed: applied.length > 0 };
}

/**
 * Assess the Dispatch-agents merge state of a parsed config for step4 need
 * detection. `null`/`undefined` (missing file) reads as `absent` (create on
 * the setup-authorized pass, disclose-and-ask later — F9-BS-10); fully
 * merged reads as `present`; divergent Dispatch keys read as `modified`
 * (user-owned keys win per-key inside the merge, never a whole-surface
 * skip). Never `present` on a non-object root.
 */
export function assessAgentsEntry(
  existing: unknown,
  preset: ModelPresetId = "none",
): "absent" | "present" | "modified" | "deleted" {
  if (existing === null || existing === undefined) return "absent";
  if (!isPlainRecord(existing)) return "modified";
  const out = mergeAgentsIntoConfig(existing, preset);
  if (!out.changed && out.skipped.length === 0) return "present";
  if (out.skipped.length > 0) return "modified";
  return "absent";
}
