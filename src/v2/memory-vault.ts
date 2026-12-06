// STAGE-A durable-memory vault service: the I/O layer around the pure kernel.
//
// Authority: F11-DM-01/04/05/07/10 + the requirements digest at
// .tgo/dispatch-f11/digest.md (dual-vault SSOT, staged admission, supersede,
// deletion policy, recall citations) + the I/O-surface verdict at
// .tgo/dispatch-f11/io-surface.md (no fs/file domain on the plugin ctx;
// direct in-process node:fs + child_process git only, outside ctx).
// The pure kernel src/v2/memory-context.ts performs no I/O and never invents
// vault entries; every write below consumes its guards FIRST (contract gate,
// one-home rule, authority matrix, citation map).
//
// Filesystem + git precedent: src/v2/session-bootstrap.ts:26-28 imports
// node:child_process spawnSync + node:fs existsSync/mkdirSync/readFileSync/
// readdirSync/writeFileSync for AGENTS.md/.beads writes, and :89-92 runs
// spawnSync("git", ["init"], cwd) with no commit path. This module follows
// that exact pattern: node:fs for vault files, spawnSync git for the machine
// vault only, never through ctx. No plugin wiring here (Stage B owns the
// tool surface); all functions take explicit {projectDir, machineDir?} paths
// so they test without the plugin.
//
// DESIGN DECISIONS (mine — recorded for Stages B/C):
// 1. Paths: project vault <projectDir>/.dispatch/memory (inside the
//    project's git repo — "knowledge history travels with the code").
//    FILE-ONLY: this service never runs git in the project vault; the
//    project's own git flow commits (DECISIONS.md:844-846 machine
//    auto-commits / project file-only). Machine vault defaults to
//    $XDG_DATA_HOME/dispatch/memory-vault (XDG_DATA_HOME honored), else
//    ~/.local/share/dispatch/memory-vault (XDG_DATA_HOME-aligned).
// 2. Layout: raw/ wiki/ index/ log/ (the kernel VAULT_LAYOUT const).
// 3. Revision mechanism: raw/<id>.json is written ONCE at stage and NEVER
//    rewritten — the immutable content snapshot (its status field is frozen
//    at birth: "staged", or "promoted" for user-direct births). The
//    AUTHORITATIVE status lives in index/<id>.json (the mutable status
//    pointer) + the append-only log/transitions.jsonl. Promote/supersede
//    touch index + log only. Hard-delete removes raw + index; tombstone
//    removes raw but keeps the index pointer with its forever reason.
// 4. Machine auto-commit: spawnSync git add -A + commit after each write.
//    Commit failure discloses memory.vault.commit-failed but NEVER rolls back
//    the file write (the file is the record; the commit is durability).
// 5. Staging window: VAULT_STAGING_WINDOW_MS (7 days, downstream-tunable —
//    the DM-05 window shape is downstream). Never renews: stagedAt is fixed
//    at stage and never touched again; unparseable timestamps fail closed
//    (out-of-window, so the verifier cannot delete).
// 6. Scope stamps arrive as caller-supplied strings (auto-stamp binding is
//    Stage B — the caller supplies admitting context); this service
//    validates presence via the kernel contract and never invents stamps.
// 7. No auto-deletion anywhere: pressure handling is disclose + park for the
//    user (kernel handleVaultPressure shape); this service exposes no
//    pressure-delete path at all.

import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  checkAdmissionContract,
  hardDelete,
  recallWithSources,
  refuseDatabaseAsRecord,
  resolveRecord,
  searchRecall,
  supersede as supersedeOneHome,
  userDirectWrite,
  VAULT_LAYOUT,
  type DeleteActor,
  type RecalledMemory,
  type VaultKind,
} from "./memory-context.js";

// ------------------------------------------------------------------ paths --

/** Project vault subdir inside the project's git repo (FILE-ONLY). */
export const PROJECT_VAULT_SUBDIR = ".dispatch/memory" as const;

/** Concrete never-renewing staging window for the verifier in-window delete
 * (DM-05 window shape is downstream-tunable; stagedAt never renews). */
export const VAULT_STAGING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Explicit vault roots; machineDir overrides the XDG-derived default. */
export interface VaultPaths {
  readonly projectDir: string;
  readonly machineDir?: string;
}

/** Commit outcome: the git error detail rides along for the
 * memory.vault.commit-failed disclosure (Stage-B Gap 4). */
export interface VaultGitCommit {
  readonly committed: boolean;
  readonly detail?: string;
}

/** Test/plugin seams: disclose lines, git runner, clock. */
export interface VaultGit {
  init(root: string): boolean;
  commit(root: string, message: string): VaultGitCommit;
}

export interface VaultDeps {
  readonly disclose?: (line: string) => void;
  readonly git?: VaultGit;
  readonly now?: () => string;
}

export function projectVaultRoot(projectDir: string): string {
  return join(projectDir, ".dispatch", "memory");
}

/** Machine vault default: $XDG_DATA_HOME honored, else ~/.local/share. */
export function defaultMachineDir(env: NodeJS.ProcessEnv = process.env): string {
  const xdg = env["XDG_DATA_HOME"];
  if (typeof xdg === "string" && xdg.length > 0) return join(xdg, "dispatch", "memory-vault");
  return join(homedir(), ".local", "share", "dispatch", "memory-vault");
}

export function resolveVaultRoot(paths: VaultPaths, kind: VaultKind): string {
  return kind === "project" ? projectVaultRoot(paths.projectDir) : (paths.machineDir ?? defaultMachineDir());
}

/** Create raw/ wiki/ index/ log/ under root (idempotent). */
export function ensureVaultLayout(root: string): { root: string; created: boolean } {
  let created = false;
  mkdirSync(root, { recursive: true });
  for (const dir of VAULT_LAYOUT) {
    const full = join(root, dir);
    if (!existsSync(full)) {
      mkdirSync(full, { recursive: true });
      created = true;
    }
  }
  return { root, created };
}

interface GitOutcome {
  readonly ok: boolean;
  readonly detail: string;
}

/** Stage-B Gap 4: stderr is captured (first line, capped) so the
 * commit-failed disclosure below carries the git error detail. */
function runGit(args: string[], cwd: string): GitOutcome {
  try {
    const r = spawnSync("git", args, { cwd, encoding: "utf-8", timeout: 15000 });
    if (r.status === 0) return { ok: true, detail: "" };
    const raw = typeof r.stderr === "string" ? r.stderr.trim().split("\n")[0] ?? "" : "";
    const detail = raw.length > 0 ? raw.slice(0, 300) : `exit ${String(r.status)}`;
    return { ok: false, detail };
  } catch {
    return { ok: false, detail: "spawn failed" };
  }
}

/** Real git runner (the session-bootstrap spawnSync precedent). Commits set
 * a local -c identity so fresh temp repos commit hermetically. */
export function realVaultGit(): VaultGit {
  return {
    init(root: string): boolean {
      return runGit(["init"], root).ok;
    },
    commit(root: string, message: string): VaultGitCommit {
      const add = runGit(["add", "-A"], root);
      if (!add.ok) return { committed: false, detail: add.detail };
      const done = runGit(
        ["-c", "user.name=dispatch-vault", "-c", "user.email=dispatch-vault@local", "commit", "-m", message],
        root,
      );
      return done.ok ? { committed: true } : { committed: false, detail: done.detail };
    },
  };
}

/** Process-local disclosed-init flags (Stage-B Gap 3):
 * memory.vault.initialized fires ONCE per process per vault path — a git-less
 * host no longer re-discloses on every write. The never-silent rule holds
 * for the first init. Deliberately NOT persisted: the adapter snapshot
 * excludes them (a fresh process re-announces its own first init). */
const disclosedInitPaths = new Set<string>();

/** Test-only reset for the process-local disclosed-init flags. */
export function resetDisclosedInitPathsForTests(): void {
  disclosedInitPaths.clear();
}

/** Machine lazy-init with disclosure, never silent (kernel machineVault shape). */
export function ensureMachineRepo(root: string, deps: VaultDeps = {}): { root: string; disclosure: string | null } {
  ensureVaultLayout(root);
  if (existsSync(join(root, ".git")) || disclosedInitPaths.has(root)) return { root, disclosure: null };
  const git = deps.git ?? realVaultGit();
  try {
    void git.init(root);
  } catch {
    // Best-effort: the layout is the repo; commit-path failures disclose
    // per write below. The initialized line still fires — never silent.
  }
  disclosedInitPaths.add(root);
  const disclosure = `memory.vault.initialized ${root}`;
  deps.disclose?.(disclosure);
  return { root, disclosure };
}

function ensureReady(
  paths: VaultPaths,
  kind: VaultKind,
  deps: VaultDeps,
): { root: string; disclosure: string | null } {
  const root = resolveVaultRoot(paths, kind);
  if (kind === "machine") return ensureMachineRepo(root, deps);
  // Project vault: FILE-ONLY — no git object is ever touched here.
  ensureVaultLayout(root);
  return { root, disclosure: null };
}

function defaultNow(): string {
  return new Date().toISOString();
}

// ----------------------------------------------------------------- entries --

export type VaultStatus = "staged" | "promoted" | "superseded";

export interface VaultStageInput {
  readonly id: string;
  readonly content: string;
  readonly sourceLink: string | null;
  readonly scopeStamp: string | null;
  readonly supersedes?: string;
}

/** Immutable content snapshot: written ONCE at stage, NEVER rewritten. */
export interface VaultRawEntry {
  readonly id: string;
  readonly content: string;
  readonly sourceLink: string;
  readonly scopeStamp: string;
  readonly status: VaultStatus;
  readonly stagedAt: string;
  readonly supersedes?: string;
  readonly promotedAt?: string;
}

/** Mutable status pointer: the AUTHORITATIVE status + tombstone record. */
export interface VaultIndexEntry {
  readonly id: string;
  readonly vault: VaultKind;
  readonly status: VaultStatus;
  readonly sourceLink: string;
  readonly scopeStamp: string;
  readonly stagedAt: string;
  readonly updatedAt: string;
  readonly supersedes?: string;
  readonly supersededBy?: string;
  readonly promotedAt?: string;
  readonly supersededAt?: string;
  readonly tombstone?: { readonly reason: string; readonly at: string };
}

export interface VaultLogLine {
  readonly at: string;
  readonly op:
    | "stage"
    | "promote"
    | "supersede"
    | "delete"
    | "tombstone"
    | "user-direct-write"
    | "compile"
    | "migrate";
  readonly id: string;
  readonly vault: VaultKind;
  readonly detail?: string;
}

export interface StageResult {
  readonly id: string;
  readonly vault: VaultKind;
  readonly file: string;
  readonly status: "staged";
  readonly disclosure: string | null;
}

export interface PromoteResult {
  readonly id: string;
  readonly vault: VaultKind;
  readonly status: "promoted";
  readonly compileTrigger: "promotion";
}

export interface SupersedeResult {
  readonly oldId: string;
  readonly newId: string;
  readonly vault: VaultKind;
  readonly compileTrigger: "supersede";
}

export interface UserDirectResult {
  readonly id: string;
  readonly vault: VaultKind;
  readonly status: "promoted";
  readonly compileTrigger: "user-request";
}

export type DeleteResult =
  | { readonly deleted: true; readonly tombstone: false }
  | { readonly deleted: true; readonly tombstone: true; readonly reason: string }
  | { readonly deleted: false; readonly refused: string };

const ENTRY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** Index meta files: never entries (the version stamp, the wiki page map).
 * Declared up here so assertEntryId can refuse the reserved names — an
 * entry id occupying one would brick the vault (maintenance throws on the
 * shadowed meta file) and phantom-skip the entry (listEntries skips metas). */
const INDEX_RESERVED_FILES: ReadonlySet<string> = new Set(["version.json", "wiki-pages.json"]);

export function assertEntryId(id: string): void {
  if (!ENTRY_ID_PATTERN.test(id)) {
    throw new Error(`invalid entry id "${id}" (alphanumeric + ._- only; path traversal refused)`);
  }
  // FIX 3 (review round 1): the id "version" stages index/version.json and
  // bricks every maintenance op — refuse reserved names outright.
  if (INDEX_RESERVED_FILES.has(id) || INDEX_RESERVED_FILES.has(`${id}.json`)) {
    throw new Error(`invalid entry id "${id}" (reserved index name — never an entry)`);
  }
}

function indexFile(root: string, id: string): string {
  return join(root, "index", `${id}.json`);
}

/** Canonical tombstone re-delete refusal (shared by the vault delete path
 * and the tool handler's pre-evidence tombstone check). */
export function tombstoneRefusal(id: string, reason: string): string {
  return `MEMORY-ENTRY-TOMBSTONED: entry "${id}" already tombstoned (${reason}) — supersede or re-stage, never re-delete (F11-DM-05)`;
}

/** No-throw index read for pre-checks (tombstone routing); undefined when
 * no index pointer exists. Never touches raw or the mirror. */
export function findIndexEntry(paths: VaultPaths, kind: VaultKind, id: string): VaultIndexEntry | undefined {
  const root = resolveVaultRoot(paths, kind);
  const file = indexFile(root, id);
  if (!existsSync(file)) return undefined;
  const index = JSON.parse(readFileSync(file, "utf-8")) as VaultIndexEntry;
  return index.vault === kind ? index : undefined;
}

function rawFile(root: string, id: string): string {
  return join(root, "raw", `${id}.json`);
}

function readIndex(root: string, id: string): VaultIndexEntry {
  const file = indexFile(root, id);
  if (!existsSync(file)) {
    throw new Error(`unknown entry "${id}" (no index pointer; record reads resolve to vault files)`);
  }
  return JSON.parse(readFileSync(file, "utf-8")) as VaultIndexEntry;
}

function readRaw(root: string, id: string): VaultRawEntry {
  const file = rawFile(root, id);
  if (!existsSync(file)) {
    throw new Error(`unknown entry "${id}" (no vault file; record reads resolve to vault files, never the KV mirror)`);
  }
  return JSON.parse(readFileSync(file, "utf-8")) as VaultRawEntry;
}

function isInWindow(stagedAt: string, nowIso: string): boolean {
  const start = Date.parse(stagedAt);
  const now = Date.parse(nowIso);
  if (Number.isNaN(start) || Number.isNaN(now)) return false;
  const elapsed = now - start;
  return elapsed >= 0 && elapsed <= VAULT_STAGING_WINDOW_MS;
}

function appendLog(root: string, line: VaultLogLine): void {
  appendFileSync(join(root, "log", "transitions.jsonl"), `${JSON.stringify(line)}\n`, "utf-8");
}

/** Read the append-only transition log (empty when no transitions yet). */
export function readLog(root: string): VaultLogLine[] {
  const file = join(root, "log", "transitions.jsonl");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf-8")
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as VaultLogLine);
}

/** Machine auto-commit on write. Failure discloses (never silent) but NEVER
 * rolls back the file write: the file is the record, the commit is durability.
 * The disclosure carries the git error detail (Stage-B Gap 4). */
/** Commit-on-write for maintenance jobs (Stage C): the compile job writes
 * wiki/index/log files, so a machine-vault compile auto-commits exactly like
 * the admission writes (file-only on project vaults — never touched here).
 * Failure discloses via the shared path and never rolls back. */
export function commitVaultWrite(root: string, message: string, deps: VaultDeps): { committed: boolean } {
  return autoCommitMachine(root, message, deps);
}

function autoCommitMachine(root: string, message: string, deps: VaultDeps): { committed: boolean } {
  const git = deps.git ?? realVaultGit();
  let committed = false;
  let detail = "";
  try {
    const outcome = git.commit(root, message);
    committed = outcome.committed;
    detail = outcome.detail ?? "";
  } catch {
    committed = false;
  }
  if (!committed) {
    const suffix = detail.length > 0 ? ` :: ${detail}` : "";
    deps.disclose?.(`memory.vault.commit-failed ${root} ${message}${suffix}`);
  }
  return { committed };
}

// ------------------------------------------------------------------ writes --

/** Stage an entry: the kernel contract runs FIRST — refusal writes nothing
 * (no layout, no raw, no index, no log). Status staged. */
export function stageEntry(
  paths: VaultPaths,
  kind: VaultKind,
  input: VaultStageInput,
  deps: VaultDeps = {},
): StageResult {
  // Stage-B Gap 1: the null-coercion feeds the kernel gate (which already
  // refuses null/empty links + stamps) — no second local re-check stands
  // after the gate.
  const sourceLink = input.sourceLink ?? "";
  const scopeStamp = input.scopeStamp ?? "";
  const contract = checkAdmissionContract({
    content: input.content,
    sourceLink,
    scopeStamp,
    status: "UNVERIFIED",
  });
  if (!contract.admitted) {
    throw new Error(`admission blocked: ${contract.reasons.join("; ")}`);
  }
  assertEntryId(input.id);
  const { root, disclosure } = ensureReady(paths, kind, deps);
  const file = rawFile(root, input.id);
  if (existsSync(file)) {
    throw new Error(`entry "${input.id}" already staged (raw immutable: stage once, supersede to correct)`);
  }
  const at = deps.now?.() ?? defaultNow();
  const raw: VaultRawEntry = {
    id: input.id,
    content: input.content,
    sourceLink,
    scopeStamp,
    status: "staged",
    stagedAt: at,
    ...(input.supersedes === undefined ? {} : { supersedes: input.supersedes }),
  };
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`, "utf-8");
  const index: VaultIndexEntry = {
    id: input.id,
    vault: kind,
    status: "staged",
    sourceLink,
    scopeStamp,
    stagedAt: at,
    updatedAt: at,
    ...(input.supersedes === undefined ? {} : { supersedes: input.supersedes }),
  };
  writeFileSync(indexFile(root, input.id), `${JSON.stringify(index, null, 2)}\n`, "utf-8");
  appendLog(root, { at, op: "stage", id: input.id, vault: kind, detail: `staged (scope ${scopeStamp})` });
  if (kind === "machine") autoCommitMachine(root, `memory: stage ${input.id}`, deps);
  return { id: input.id, vault: kind, file, status: "staged", disclosure };
}

/** Promote a staged entry: index + log transition; the wiki recompile trigger
 * is RECORDED here (Stage C owns the compile). Raw is NEVER rewritten. */
export function promoteEntry(
  paths: VaultPaths,
  kind: VaultKind,
  id: string,
  by: DeleteActor,
  deps: VaultDeps = {},
): PromoteResult {
  assertEntryId(id);
  const { root } = ensureReady(paths, kind, deps);
  const index = readIndex(root, id);
  if (index.vault !== kind) {
    throw new Error(`entry "${id}" lives in ${index.vault}, not ${kind} (one home per entry, F11-DM-01)`);
  }
  if (index.tombstone !== undefined) {
    throw new Error(`entry "${id}" is tombstoned (content gone; supersede or re-stage, never promote)`);
  }
  if (index.status !== "staged") {
    throw new Error(`entry "${id}" is ${index.status}: only staged entries promote`);
  }
  const at = deps.now?.() ?? defaultNow();
  const next: VaultIndexEntry = { ...index, status: "promoted", promotedAt: at, updatedAt: at };
  writeFileSync(indexFile(root, id), `${JSON.stringify(next, null, 2)}\n`, "utf-8");
  appendLog(root, {
    at,
    op: "promote",
    id,
    vault: kind,
    detail: `promoted by ${by} (wiki compile trigger: promotion; Stage C owns the compile)`,
  });
  if (kind === "machine") autoCommitMachine(root, `memory: promote ${id}`, deps);
  return { id, vault: kind, status: "promoted", compileTrigger: "promotion" };
}

export interface SupersedeArgs {
  readonly oldKind: VaultKind;
  readonly oldId: string;
  readonly newKind: VaultKind;
  readonly entry: VaultStageInput;
}

/** Supersede: the new entry stages (contract gate runs inside; the old chain
 * is untouched on refusal), then the old index links forward. Old raw stays
 * intact — supersession is never deletion (F11-DM-04). The wiki recompile
 * trigger is RECORDED (Stage C owns the compile).
 *
 * Stage-B Gap 9 (recorded, no code change): the partial-failure window —
 * stage-new succeeded, mark-old threw — throws, never silent. The new entry
 * stays staged pointing at an unmarked old; the Stage-C chain lint owns the
 * repair (the dangling supersedes link is detectable, never hidden). The
 * order (stage-new BEFORE mark-old) is the safer pole: a stage-new refusal
 * leaves the old chain untouched. */
export function supersedeEntry(paths: VaultPaths, args: SupersedeArgs, deps: VaultDeps = {}): SupersedeResult {
  const oldRoot = resolveVaultRoot(paths, args.oldKind);
  const newRoot = resolveVaultRoot(paths, args.newKind);
  // The kernel one-home guard throws the canonical refusal on cross-repo chains.
  supersedeOneHome({ oldId: args.oldId, newId: args.entry.id, vaultRepo: oldRoot }, newRoot);
  assertEntryId(args.oldId);
  const oldIndex = readIndex(oldRoot, args.oldId);
  if (oldIndex.tombstone !== undefined) {
    throw new Error(`entry "${args.oldId}" is tombstoned (content gone; cannot supersede)`);
  }
  stageEntry(paths, args.newKind, { ...args.entry, supersedes: args.oldId }, deps);
  const at = deps.now?.() ?? defaultNow();
  const marked: VaultIndexEntry = {
    ...oldIndex,
    status: "superseded",
    supersededBy: args.entry.id,
    supersededAt: at,
    updatedAt: at,
  };
  ensureVaultLayout(oldRoot);
  writeFileSync(indexFile(oldRoot, args.oldId), `${JSON.stringify(marked, null, 2)}\n`, "utf-8");
  appendLog(oldRoot, {
    at,
    op: "supersede",
    id: args.oldId,
    vault: args.oldKind,
    detail: `superseded by ${args.entry.id} (wiki compile trigger: supersede; Stage C owns the compile)`,
  });
  if (args.oldKind === "machine") {
    autoCommitMachine(oldRoot, `memory: supersede ${args.oldId} -> ${args.entry.id}`, deps);
  }
  return { oldId: args.oldId, newId: args.entry.id, vault: args.newKind, compileTrigger: "supersede" };
}

export interface DeleteOptions {
  readonly worthless?: boolean;
  readonly reason?: string;
}

/** Delete under the kernel hardDelete authority matrix (F11-DM-05):
 * user → deleted; verifier + contract-failing staged in-window → deleted;
 * worthless → TOMBSTONE + reason (raw GONE, tombstone in index + log);
 * promoted + non-user → refused. Refusal writes nothing.
 *
 * Stage-B Gap 8 (recorded, no code change): the matrix is worthless-first —
 * a worthless promoted entry tombstones under either actor (the kernel's
 * fixed order, already settled in the digest). */
export function deleteEntry(
  paths: VaultPaths,
  kind: VaultKind,
  id: string,
  actor: DeleteActor,
  opts: DeleteOptions = {},
  deps: VaultDeps = {},
): DeleteResult {
  assertEntryId(id);
  const root = resolveVaultRoot(paths, kind);
  // Stage-B Gap 5: the index leads, so a re-delete of a tombstoned entry is
  // a tombstone-aware refusal naming the reason — not "unknown entry".
  const index = readIndex(root, id);
  if (index.vault !== kind) {
    throw new Error(`entry "${id}" lives in ${index.vault}, not ${kind} (one home per entry, F11-DM-01)`);
  }
  if (index.tombstone !== undefined) {
    return { deleted: false, refused: tombstoneRefusal(id, index.tombstone.reason) };
  }
  const raw = readRaw(root, id);
  const worthless = opts.worthless ?? false;
  if (worthless && (opts.reason === undefined || opts.reason.length === 0)) {
    throw new Error("tombstone reason required (worthless entries record a forever reason, F11-DM-05)");
  }
  const contract = checkAdmissionContract({
    content: raw.content,
    sourceLink: raw.sourceLink,
    scopeStamp: raw.scopeStamp,
    status: "UNVERIFIED",
  });
  const at = deps.now?.() ?? defaultNow();
  const outcome = hardDelete({
    actor,
    status: index.status === "staged" ? "staged" : "promoted",
    contractFailing: !contract.admitted,
    inWindow: isInWindow(index.stagedAt, at),
    worthless,
  });
  if ("refused" in outcome) return { deleted: false, refused: outcome.refused };
  ensureVaultLayout(root);
  if (outcome.tombstone) {
    // The caller's forever reason is the tombstone reason (F11-DM-05); the
    // kernel classification rides along so the verdict stays canonical.
    const recordedReason =
      opts.reason !== undefined && opts.reason.length > 0 ? `${opts.reason} (${outcome.reason})` : outcome.reason;
    rmSync(rawFile(root, id), { force: true });
    const tombstoned: VaultIndexEntry = { ...index, tombstone: { reason: recordedReason, at }, updatedAt: at };
    writeFileSync(indexFile(root, id), `${JSON.stringify(tombstoned, null, 2)}\n`, "utf-8");
    appendLog(root, { at, op: "tombstone", id, vault: kind, detail: recordedReason });
    if (kind === "machine") autoCommitMachine(root, `memory: tombstone ${id}`, deps);
    return { deleted: true, tombstone: true, reason: recordedReason };
  }
  rmSync(rawFile(root, id), { force: true });
  rmSync(indexFile(root, id), { force: true });
  appendLog(root, { at, op: "delete", id, vault: kind, detail: `hard-deleted by ${actor}` });
  if (kind === "machine") autoCommitMachine(root, `memory: delete ${id}`, deps);
  return { deleted: true, tombstone: false };
}

/** User direct write: promoted with NO gate (kernel userDirectWrite bypass).
 * The wiki recompile trigger is RECORDED (Stage C owns the compile). */
export function userDirectWriteEntry(
  paths: VaultPaths,
  kind: VaultKind,
  input: VaultStageInput,
  deps: VaultDeps = {},
): UserDirectResult {
  userDirectWrite(input.content);
  assertEntryId(input.id);
  const { root } = ensureReady(paths, kind, deps);
  const file = rawFile(root, input.id);
  if (existsSync(file)) {
    throw new Error(`entry "${input.id}" already staged (raw immutable: stage once, supersede to correct)`);
  }
  const at = deps.now?.() ?? defaultNow();
  const sourceLink = input.sourceLink ?? "";
  const scopeStamp = input.scopeStamp ?? "";
  const raw: VaultRawEntry = {
    id: input.id,
    content: input.content,
    sourceLink,
    scopeStamp,
    status: "promoted",
    stagedAt: at,
    promotedAt: at,
    ...(input.supersedes === undefined ? {} : { supersedes: input.supersedes }),
  };
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`, "utf-8");
  const index: VaultIndexEntry = {
    id: input.id,
    vault: kind,
    status: "promoted",
    sourceLink,
    scopeStamp,
    stagedAt: at,
    promotedAt: at,
    updatedAt: at,
    ...(input.supersedes === undefined ? {} : { supersedes: input.supersedes }),
  };
  writeFileSync(indexFile(root, input.id), `${JSON.stringify(index, null, 2)}\n`, "utf-8");
  appendLog(root, {
    at,
    op: "user-direct-write",
    id: input.id,
    vault: kind,
    detail: "user direct write (wiki compile trigger: user-request; Stage C owns the compile)",
  });
  if (kind === "machine") autoCommitMachine(root, `memory: user-direct-write ${input.id}`, deps);
  return { id: input.id, vault: kind, status: "promoted", compileTrigger: "user-request" };
}

// ------------------------------------------------------------------- reads --

/** Record path for an entry (kernel resolveRecord join). */
export function recordFile(paths: VaultPaths, kind: VaultKind, id: string): string {
  assertEntryId(id);
  const root = resolveVaultRoot(paths, kind);
  return resolveRecord({ kind, repo: root, initialized: true }, `raw/${id}.json`).file;
}

/** Record read: ALWAYS resolves to raw/<id>.json + the index pointer. This
 * path takes no mirror and consults no mirror — DB-never-record (F11-DM-01)
 * holds structurally. Any readEntry path that would serve from the KV
 * refuses (see dbRecordRefusal, the standing refusal for Stage B's mirror). */
export function readEntry(
  paths: VaultPaths,
  kind: VaultKind,
  id: string,
): { raw: VaultRawEntry; index: VaultIndexEntry } {
  assertEntryId(id);
  const root = resolveVaultRoot(paths, kind);
  return { raw: readRaw(root, id), index: readIndex(root, id) };
}

export interface ListFilter {
  readonly status?: VaultStatus;
  readonly textQuery?: string;
}

/** Index scan with optional status + text filtering (any combination). */
export function listEntries(paths: VaultPaths, kind: VaultKind, filter: ListFilter = {}): VaultIndexEntry[] {
  const root = resolveVaultRoot(paths, kind);
  const dir = join(root, "index");
  if (!existsSync(dir)) return [];
  const out: VaultIndexEntry[] = [];
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json") || INDEX_RESERVED_FILES.has(file)) continue;
    const entry = JSON.parse(readFileSync(join(dir, file), "utf-8")) as VaultIndexEntry;
    if (filter.status !== undefined && entry.status !== filter.status) continue;
    if (filter.textQuery !== undefined) {
      const q = filter.textQuery.toLowerCase();
      let content = "";
      try {
        content = readRaw(root, entry.id).content.toLowerCase();
      } catch {
        content = "";
      }
      const hay = `${entry.id} ${entry.sourceLink} ${entry.scopeStamp} ${content}`;
      if (!hay.toLowerCase().includes(q)) continue;
    }
    out.push(entry);
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** File-index floor recall (F11-DM-02 floor): the index scan over one vault
 * (kind given) or BOTH vaults (kind omitted — one home per entry,
 * both-vault recall), ranked by the kernel floor filter with the
 * citation-preserving map (F11-DM-10: every hit carries its source links).
 * Tombstoned entries (content gone) never recall. */
export function recallEntries(paths: VaultPaths, query: string, kind?: VaultKind): RecalledMemory[] {
  const kinds: readonly VaultKind[] = kind === undefined ? (["project", "machine"] as const) : [kind];
  const candidates: Array<{ id: string; content: string; sources: readonly string[] }> = [];
  for (const k of kinds) {
    const root = resolveVaultRoot(paths, k);
    for (const entry of listEntries(paths, k)) {
      if (entry.tombstone !== undefined) continue;
      let raw: VaultRawEntry;
      try {
        raw = readRaw(root, entry.id);
      } catch {
        continue;
      }
      const sources =
        entry.supersedes === undefined ? [entry.sourceLink] : [entry.sourceLink, `supersedes:${entry.supersedes}`];
      candidates.push({ id: entry.id, content: raw.content, sources });
    }
  }
  return searchRecall(candidates, query);
}

export interface MirrorRecallHit {
  readonly id: string;
  readonly vault: VaultKind;
  readonly content: string;
  readonly sources: readonly string[];
}

export interface MirrorRecallResult {
  readonly hits: MirrorRecallHit[];
  /** Mirror keys with no live file behind them (stale derivation or
   * tombstoned content) — listed, never served. */
  readonly stale: string[];
}

/** Canonical mirror key: the vault rides in the key (`project:<id>`) so one
 * map spans both vaults without id collision (ids never contain `:`). */
export function mirrorEntryKey(vault: VaultKind, id: string): string {
  return `${vault}:${id}`;
}

function mirrorKeyVault(key: string): VaultKind | undefined {
  const cut = key.indexOf(":");
  if (cut < 0) return undefined;
  const head = key.slice(0, cut);
  return head === "project" || head === "machine" ? head : undefined;
}

/** Mirror-aware recall (Stage B): the KV mirror pre-filters candidates (the
 * fast path), but every hit's content AND citations resolve to the FILES —
 * mirror sources are never served. Stale keys (no live file, tombstoned
 * content) are listed, never served. Record reads still never consult the
 * mirror (readEntry takes none). */
export function recallFromMirror(
  paths: VaultPaths,
  mirror: RecallMirror,
  query: string,
  kind?: VaultKind,
): MirrorRecallResult {
  const q = query.toLowerCase();
  const hits: MirrorRecallHit[] = [];
  const stale: string[] = [];
  for (const [key, entry] of mirror) {
    const vault = mirrorKeyVault(key);
    if (vault === undefined) continue;
    if (kind !== undefined && vault !== kind) continue;
    if (!`${entry.id} ${entry.content}`.toLowerCase().includes(q)) continue;
    try {
      const { raw, index } = readEntry(paths, vault, entry.id);
      if (index.tombstone !== undefined) {
        stale.push(key);
        continue;
      }
      const sources =
        index.supersedes === undefined ? [index.sourceLink] : [index.sourceLink, `supersedes:${index.supersedes}`];
      const cited = recallWithSources({ id: entry.id, content: raw.content, sources });
      hits.push({ id: cited.id, vault, content: cited.content, sources: cited.sources });
    } catch {
      stale.push(key);
    }
  }
  hits.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { hits, stale: [...stale].sort() };
}

// ------------------------------------------------- recall mirror (Stage B) --

/** KV-mirror entry (recall aid only — NEVER the record). Stage B wires this
 * to ctx.storage; the RECORD reads above never consult it. */
export interface RecallMirrorEntry {
  readonly id: string;
  readonly content: string;
  readonly sources: readonly string[];
}

export type RecallMirror = Map<string, RecallMirrorEntry>;

export function createRecallMirror(): RecallMirror {
  return new Map();
}

/** Mirror write for the ctx.storage recall aid (Stage B wiring). */
export function recallIndexWrite(mirror: RecallMirror, entry: RecallMirrorEntry): void {
  mirror.set(entry.id, entry);
}

/** Mirror read for the recall aid (never satisfies a record read). */
export function recallIndexRead(mirror: RecallMirror, id: string): RecallMirrorEntry | undefined {
  return mirror.get(id);
}

/** Standing refusal for any record-read-from-KV attempt (kernel string). */
export function dbRecordRefusal(): { refused: string } {
  return refuseDatabaseAsRecord();
}
