// dispatch-sk9 STAGE B: the staging slot + the activation swap + the startup
// check wiring (F6-PD-04 staging-and-swap, F6-PD-05 safety gates).
//
// Authority: docs/features/platform-distribution.md (F6-PD-04/05) via
// .tgo/dispatch-sk9/digest.md; src/v2/self-update.ts (the kernel — pure
// logic, never re-decided here); src/v2/install-record.ts (the Stage A
// record module + BUMP_WIRING_POINT); src/v2/git-tag.ts (the GitRunner
// seam). The kernel stays pure; this module owns the file I/O (the Stage A
// pattern — node:fs here, spawnSync git in git-tag.ts, npm in
// scripts/stage-update.mjs). Pi-era src/ is untouched.
//
// Recorded Stage-B choices (detail in .tgo/dispatch-sk9/progress.md Stage B):
// - Staging slot: <root>/deps-staging/ (mirrors the deps/ targets:
//   dispatch-dist/, the closure root-4 + seats + bootstrap + eyes/, skills/).
// - Kept-prior slot: <root>/deps-prior/ (ring-of-1: activation supersedes it
//   with disclosure; explicit deletion beyond it is Q6-gated).
// - Activation lock: <root>/data/update.lock (concurrent refused; stale =
//   older than STALE_LOCK_MS or the owner pid dead → break + disclose).
// - Kill-switch file: <root>/data/update-disabled (presence = check skipped;
//   the BQ8 auto-park target).
// - Scheduler: config-data updateCheckIntervalMs; absent = startup-only; the
//   scheduled check reports drift only, staging stays user-commanded.
// - Triggers: staging = user-commanded scripts/stage-update.mjs (fetch +
//   build + stage; the activation waits for the next restart); revert =
//   user-commanded scripts/revert-update.mjs. No scheduler staging in v1.
// - Swap: per-target renames (same-filesystem fast); failure mid-swap rolls
//   back (failure-keeps-current). The deps/v2 symlink needs no action (it
//   names dispatch-dist, unchanged by the swap).
// - Order: the pin advances at stage time (bumpPin, user-approved); the
//   activation reconciles installed to the pin. The staged-due predicate
//   lives here; runStartupCheck owns the gates + the drift disclosure.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  activateStaged,
  bumpPin,
  checkDrift,
  compareVersions,
  healthGate,
  pruneBeyondKeptPrior,
  runStartupCheck,
  SELF_UPDATE_SWITCH,
  stageUpdate,
  STARTUP_NO_RECORD_REASON,
  userRevert,
  verifySha,
  type InstallRecord,
  type StagedCandidate,
  type UpdateOutcome,
} from "./self-update.js";
import {
  fromFileRecord,
  INSTALL_RECORD_DIRNAME,
  readInstallRecordFile,
  resolveInstallRecordPath,
  toFileRecord,
  writeInstallRecordFile,
  type InstallRecordFile,
} from "./install-record.js";
import { MANUAL_DEPLOY_ONLY_REASON, resolveGitTag, type UpdateSource } from "./git-tag.js";

/** Staging slot dir name under the live root (mirrors the deps/ targets). */
export const STAGING_DIRNAME = "deps-staging" as const;

/** Kept-prior slot dir name under the live root (ONE kept prior, PD-05). */
export const KEPT_PRIOR_DIRNAME = "deps-prior" as const;

/** Live deps dir name under the live root. */
export const DEPS_DIRNAME = "deps" as const;

/** Activation lock file name inside the live root's data dir. */
export const UPDATE_LOCK_FILENAME = "update.lock" as const;

/** Kill-switch file name inside the live root's data dir. */
export const UPDATE_DISABLED_FILENAME = "update-disabled" as const;

/** Staged-manifest file name inside the staging slot. */
export const STAGED_MANIFEST_FILENAME = "staged.json" as const;

/** Scratch dir name inside the live root's data dir (swap + revert helper). */
export const UPDATE_SCRATCH_DIRNAME = "update-scratch" as const;

/**
 * Stale-lock age bound: a lock older than this is treated as a crashed swap
 * left-over (break + disclose + recover). Recorded Stage-B value.
 */
export const STALE_LOCK_MS = 10 * 60 * 1000;

/**
 * Deps targets mirrored across deps/, deps-staging/, deps-prior/ (the
 * LIVE-INSTALL.md three targets: Target 1 the V2 bundle, Target 2 the
 * dist-root closure, Target 3 the skills bodies). The plugin scope is the
 * artifact only — bd is never touched (F6-PD-04 plugin-only; P6-09).
 */
export const STAGE_TARGETS: readonly string[] = [
  "dispatch-dist",
  "pi-bootstrap.js",
  "prompt.js",
  "seat-models.js",
  "tool-surface.js",
  "seats",
  "bootstrap",
  "eyes",
  "skills",
];

/** Resolved live-root paths for one update operation (pure: no fs). */
export interface UpdatePaths {
  root: string;
  depsDir: string;
  stagingDir: string;
  priorDir: string;
  scratchDir: string;
  recordPath: string;
  lockPath: string;
  disabledPath: string;
}

/** Resolve the update paths: the explicit record path wins for the record only. */
export function resolveUpdatePaths(root: string, recordOverride?: string): UpdatePaths {
  const dataDir = join(root, INSTALL_RECORD_DIRNAME);
  return {
    root,
    depsDir: join(root, DEPS_DIRNAME),
    stagingDir: join(root, STAGING_DIRNAME),
    priorDir: join(root, KEPT_PRIOR_DIRNAME),
    scratchDir: join(dataDir, UPDATE_SCRATCH_DIRNAME),
    recordPath: resolveInstallRecordPath(root, recordOverride),
    lockPath: join(dataDir, UPDATE_LOCK_FILENAME),
    disabledPath: join(dataDir, UPDATE_DISABLED_FILENAME),
  };
}

/** The kill-switch file: presence means the check is skipped (F6-PD-05). */
export function isUpdateDisabled(disabledPath: string): boolean {
  return existsSync(disabledPath);
}

/** Deps health probe: every mirrored target resolves under deps/. */
export function checkDepsHealth(depsDir: string): boolean {
  for (const target of STAGE_TARGETS) {
    if (!existsSync(join(depsDir, target))) return false;
  }
  return true;
}

// --- Staged manifest (the pending staged candidate's local evidence) ---

/** Staged candidate evidence: the tag + the FULL COMMIT SHA + the build stamp. */
export interface StagedManifest {
  tag: string;
  sha: string;
  buildCommit: string;
  stagedAt: string;
  trigger: string;
}

const FULL_SHA_RE = /^[0-9a-f]{40}$/;

function isStagedManifest(value: unknown): value is StagedManifest {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  for (const key of ["tag", "stagedAt", "trigger"]) {
    if (typeof v[key] !== "string" || (v[key] as string).length === 0) return false;
  }
  // Value-tight (Stage-A gap 1 closes here at the F6-B load path): the SHAs
  // must be FULL COMMIT SHAs, never loose strings.
  if (typeof v["sha"] !== "string" || !FULL_SHA_RE.test(v["sha"] as string)) return false;
  if (typeof v["buildCommit"] !== "string" || !FULL_SHA_RE.test(v["buildCommit"] as string)) return false;
  return true;
}

export type StagedManifestRead =
  | { status: "ok"; manifest: StagedManifest }
  | { status: "missing"; stagingDir: string }
  | { status: "malformed"; reason: string; disclosure: string };

/** Read + schema-validate the staged manifest: malformed refuses, never parsed loosely. */
export function readStagedManifest(stagingDir: string): StagedManifestRead {
  const path = join(stagingDir, STAGED_MANIFEST_FILENAME);
  if (!existsSync(path)) return { status: "missing", stagingDir };
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    const reason = `staged manifest malformed: ${path} is not valid JSON (F6-PD-04)`;
    return { status: "malformed", reason, disclosure: reason };
  }
  if (!isStagedManifest(parsed)) {
    const reason = `staged manifest malformed: ${path} fails schema validation (F6-PD-04)`;
    return { status: "malformed", reason, disclosure: reason };
  }
  return { status: "ok", manifest: parsed };
}

/** Write the staged manifest (staging slot owner: the user-commanded stage step). */
export function writeStagedManifest(stagingDir: string, manifest: StagedManifest): void {
  mkdirSync(stagingDir, { recursive: true });
  writeFileSync(join(stagingDir, STAGED_MANIFEST_FILENAME), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

/** Clear the staged manifest after activation (best-effort: absent stays absent). */
export function clearStagedManifest(stagingDir: string): void {
  rmSync(join(stagingDir, STAGED_MANIFEST_FILENAME), { force: true });
}

// --- Activation lock (concurrent activation refused, stale recovered) ---

/** Lock payload: the owner pid + the start time (stale detection). */
export interface UpdateLock {
  pid: number;
  startedAt: string;
}

export type LockAcquire =
  | { status: "acquired" }
  | { status: "held"; reason: string; disclosure: string }
  | { status: "stale-broken"; reason: string; disclosure: string };

function lockReason(path: string, detail: string): { reason: string; disclosure: string } {
  const reason = `activation lock ${path}: ${detail}`;
  return { reason, disclosure: `${reason} (F6-PD-04 activation lock)` };
}

/**
 * Acquire the activation lock (O_EXCL create). A held lock refuses the
 * concurrent activation; a stale lock (older than staleMs, or the owner pid
 * dead, or unparseable) is broken with disclosure and the acquire proceeds.
 * Seams: now/pid/alive/staleMs are injectable for tests; production reads
 * the clock + process liveness.
 */
export function acquireUpdateLock(
  lockPath: string,
  opts: {
    pid?: number | undefined;
    at?: string | undefined;
    now?: number | undefined;
    staleMs?: number | undefined;
    alive?: ((pid: number) => boolean) | undefined;
  } = {},
): LockAcquire {
  const pid = opts.pid ?? process.pid;
  const at = opts.at ?? new Date().toISOString();
  const staleMs = opts.staleMs ?? STALE_LOCK_MS;
  const now = opts.now ?? Date.now();
  const alive =
    opts.alive ??
    ((p: number): boolean => {
      try {
        process.kill(p, 0);
        return true;
      } catch {
        return false;
      }
    });
  mkdirSync(join(lockPath, ".."), { recursive: true });
  try {
    writeFileSync(lockPath, `${JSON.stringify({ pid, startedAt: at })}\n`, { flag: "wx", encoding: "utf8" });
    return { status: "acquired" };
  } catch {
    // Held: decide stale vs concurrent.
  }
  let held: { pid: number; startedAt: string } | null = null;
  try {
    held = JSON.parse(readFileSync(lockPath, "utf8")) as { pid: number; startedAt: string };
    if (typeof held.pid !== "number" || typeof held.startedAt !== "string") held = null;
  } catch {
    held = null;
  }
  if (held === null) {
    rmSync(lockPath, { force: true });
    const { reason, disclosure } = lockReason(lockPath, "unparseable lock broken (crashed swap left-over)");
    return { status: "stale-broken", reason, disclosure };
  }
  const age = now - Date.parse(held.startedAt);
  if (!Number.isNaN(age) && age > staleMs) {
    rmSync(lockPath, { force: true });
    const { reason, disclosure } = lockReason(lockPath, `stale lock (age ${age}ms over ${staleMs}ms) broken`);
    return { status: "stale-broken", reason, disclosure };
  }
  if (!alive(held.pid)) {
    rmSync(lockPath, { force: true });
    const { reason, disclosure } = lockReason(lockPath, `stale lock (owner pid ${held.pid} dead) broken`);
    return { status: "stale-broken", reason, disclosure };
  }
  const { reason, disclosure } = lockReason(lockPath, `held by pid ${held.pid} since ${held.startedAt}; concurrent activation refused`);
  return { status: "held", reason, disclosure };
}

/** Release the activation lock (best-effort: absent stays absent). */
export function releaseUpdateLock(lockPath: string): void {
  rmSync(lockPath, { force: true });
}

// --- Scheduler config (config-data interval; absent = startup-only) ---

export type UpdateCheckSchedule = { mode: "startup-only" } | { mode: "scheduled"; intervalMs: number };

/**
 * Resolve the check schedule: a positive interval schedules the drift-only
 * check; anything else reads as startup-only (RECORDED: no invented default).
 */
export function resolveUpdateCheckSchedule(intervalMs?: number): UpdateCheckSchedule {
  if (typeof intervalMs === "number" && Number.isFinite(intervalMs) && intervalMs > 0) {
    return { mode: "scheduled", intervalMs };
  }
  return { mode: "startup-only" };
}

// --- Drift-only check (the scheduled path: reports, never stages) ---

export type TagResolver = typeof resolveGitTag;

export interface DriftCheckInput {
  root: string;
  recordPath?: string;
  updateSource?: UpdateSource;
  at: string;
  resolveTag?: TagResolver;
}

export interface DriftCheck {
  record: InstallRecordFile | null;
  outcome: UpdateOutcome;
  drift: UpdateOutcome | null;
}

/**
 * Drift-only check: the record + the live tag resolution through the kernel
 * runStartupCheck with no staged candidate (nothing stages here — staging
 * stays user-commanded, F6-PD-04). Used by the scheduled path and by the
 * no-manifest branch of the startup path.
 */
export function checkDriftOnce(input: DriftCheckInput): DriftCheck {
  const paths = resolveUpdatePaths(input.root, input.recordPath);
  if (isUpdateDisabled(paths.disabledPath)) {
    const reason = `no check or download runs: kill-switch file ${UPDATE_DISABLED_FILENAME} present (F6-PD-05)`;
    return { record: null, outcome: { verdict: "refused", reason, disclosure: reason }, drift: null };
  }
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "missing") {
    return {
      record: null,
      outcome: { verdict: "no-op", reason: STARTUP_NO_RECORD_REASON, disclosure: STARTUP_NO_RECORD_REASON },
      drift: null,
    };
  }
  if (read.status === "malformed") {
    return { record: null, outcome: { verdict: "warned", reason: read.reason, disclosure: read.disclosure }, drift: null };
  }
  const file = read.record;
  if (file.parked) {
    const reason = "drift check held: parked for the user after consecutive failures (BQ8); no automatic action";
    return { record: file, outcome: { verdict: "parked", reason, disclosure: reason }, drift: null };
  }
  if (!file.selfUpdateEnabled) {
    const reason = `no check or download runs: kill-switch ${SELF_UPDATE_SWITCH} off (F6-PD-05)`;
    return { record: file, outcome: { verdict: "refused", reason, disclosure: reason }, drift: null };
  }
  if (input.updateSource === undefined) {
    const reason = MANUAL_DEPLOY_ONLY_REASON;
    return { record: file, outcome: { verdict: "no-op", reason, disclosure: reason }, drift: null };
  }
  const resolveTag = input.resolveTag ?? resolveGitTag;
  const resolved = resolveTag(input.updateSource, input.updateSource.tag ?? file.tag);
  if (resolved.status === "manual-deploy-only") {
    return { record: file, outcome: { verdict: "no-op", reason: resolved.reason, disclosure: resolved.reason }, drift: null };
  }
  if (resolved.status === "refused") {
    const reason = `${resolved.disclosure}; current state kept, warned; never a partial install (F6 §7.7)`;
    return { record: file, outcome: { verdict: "warned", reason, disclosure: reason }, drift: null };
  }
  const checked = runStartupCheck({
    record: fromFileRecord(file),
    liveTag: resolved.resolution.tag,
    liveSha: resolved.resolution.sha,
    staged: null,
    channelReachable: true,
    midSession: true,
    trigger: "scheduled-check",
    at: input.at,
  });
  return { record: file, outcome: checked.outcome, drift: checked.drift };
}

// --- User-commanded staging (fetch + build + stage; activation waits) ---

export interface StageFromBuildInput {
  root: string;
  recordPath?: string;
  resolution: { tag: string; sha: string };
  /** The staged build's stamp (the fetched source's commit SHA, F6-PD-03). */
  buildCommit: string;
  /** Fetched-source checkout root (carries dist/ + skills/). */
  builtSrcRoot: string;
  trigger: string;
  at: string;
}

export type StageFromBuildResult =
  | { status: "staged"; reason: string; disclosure: string; record: InstallRecordFile; manifest: StagedManifest }
  | { status: "refused" | "warned"; reason: string; disclosure: string; record: InstallRecordFile | null };

/** Built-checkout layout for one mirrored target (source → staging slot). */
function builtTargetSources(builtSrcRoot: string): Array<[src: string, rel: string]> {
  const dist = join(builtSrcRoot, "dist");
  const copies: Array<[string, string]> = [[join(dist, "v2"), "dispatch-dist"]];
  for (const file of ["pi-bootstrap.js", "prompt.js", "seat-models.js", "tool-surface.js"]) {
    copies.push([join(dist, file), file]);
  }
  for (const dir of ["seats", "bootstrap", "eyes"]) {
    copies.push([join(dist, dir), dir]);
  }
  copies.push([join(builtSrcRoot, "skills"), "skills"]);
  return copies;
}

/**
 * Stage the fetched + built update (USER-COMMANDED only — the setup never
 * calls this): the pre-stage SHA verify (buildCommit vs the resolution),
 * the bumpPin pin advance (user-approved), the stageUpdate gate
 * (downgrade/SHA/mid-session), then the staging-slot copy + the manifest
 * write + the record write. Any failure keeps the current state: the record
 * file is written only after every gate passes, and a copy failure cleans
 * the staging slot (deps/ is never touched here).
 */
export function stageFromBuild(input: StageFromBuildInput): StageFromBuildResult {
  const paths = resolveUpdatePaths(input.root, input.recordPath);
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "missing") {
    const reason = `staging refused: no install record on file at ${paths.recordPath} — fresh-install first (F6-PD-03 record schema)`;
    return { status: "refused", reason, disclosure: reason, record: null };
  }
  if (read.status === "malformed") {
    return { status: "refused", reason: read.reason, disclosure: read.disclosure, record: null };
  }
  const file = read.record;
  // Pre-stage SHA verify: the staged BUILD-COMMIT must equal the resolution
  // SHA (the fetched commit) before the pin moves (F6-PD-04 pre-swap verify,
  // first of two — the activation re-verifies).
  if (!verifySha(input.buildCommit, input.resolution.sha)) {
    const reason = `staging refused: staged BUILD-COMMIT does not match the resolved SHA for ${input.resolution.tag} (F6-PD-04 pre-swap verify)`;
    return { status: "refused", reason, disclosure: reason, record: file };
  }
  // Stage the bytes BEFORE the record moves: a copy failure keeps the
  // current state with no record mutation (failure-keeps-current, F6-PD-05).
  const copies = builtTargetSources(input.builtSrcRoot);
  const missing = copies.filter(([src]) => !existsSync(src)).map(([src]) => src);
  if (missing.length > 0) {
    const reason = `staging refused: built source incomplete — missing ${missing.length} target(s) (F6-PD-05 failure-keeps-current)`;
    return { status: "refused", reason, disclosure: `${reason}: ${missing.join(", ")}`, record: file };
  }
  return stageWithBump(file, paths, copies, input);
}

function stageWithBump(
  file: InstallRecordFile,
  paths: UpdatePaths,
  copies: Array<[src: string, rel: string]>,
  input: StageFromBuildInput,
): StageFromBuildResult {
  // The pin advances at stage time (user-approved): installed stays put
  // until the next-restart activation reconciles it (F6-Q2). bumpPin
  // re-verifies claimed vs observed (F6-PD-03); the pre-stage verify above
  // already matched them, so a refusal here is unexpected — still honored.
  const kernel = fromFileRecord(file);
  const bumped = bumpPin(kernel, {
    newTag: input.resolution.tag,
    claimedSha: input.resolution.sha,
    observedSha: input.buildCommit,
    at: input.at,
    userApproved: true,
  });
  if ("verdict" in bumped) {
    return { status: "refused", reason: bumped.reason, disclosure: bumped.disclosure, record: file };
  }
  // stageUpdate owns the downgrade + SHA + kill-switch gates (midSession
  // true: the activation defers to the next restart, P6-05).
  const staged = stageUpdate({
    record: bumped.record,
    stagedTag: input.resolution.tag,
    stagedSha: input.buildCommit,
    stagedBytesMatchRecordedSha: verifySha(input.buildCommit, bumped.record.sha),
    midSession: true,
    channelReachable: true,
    trigger: input.trigger,
    at: input.at,
  });
  if (staged.outcome.verdict !== "staged") {
    const status = staged.outcome.verdict === "warned" ? "warned" : "refused";
    return { status, reason: staged.outcome.reason, disclosure: staged.outcome.disclosure, record: file };
  }
  try {
    rmSync(paths.stagingDir, { recursive: true, force: true });
    mkdirSync(paths.stagingDir, { recursive: true });
    for (const [src, rel] of copies) {
      cpSync(src, join(paths.stagingDir, rel), { recursive: true });
    }
  } catch (err) {
    rmSync(paths.stagingDir, { recursive: true, force: true });
    const reason = `staging failed: copy to ${paths.stagingDir} threw — current kept (F6-PD-05 failure-keeps-current): ${err instanceof Error ? err.message : String(err)}`;
    return { status: "warned", reason, disclosure: reason, record: file };
  }
  const manifest: StagedManifest = {
    tag: input.resolution.tag,
    sha: input.resolution.sha,
    buildCommit: input.buildCommit,
    stagedAt: input.at,
    trigger: input.trigger,
  };
  const record: InstallRecordFile = toFileRecord(staged.record, file.source, file.channel);
  writeInstallRecordFile(paths.recordPath, record);
  writeStagedManifest(paths.stagingDir, manifest);
  return { status: "staged", reason: staged.outcome.reason, disclosure: staged.outcome.disclosure, record, manifest };
}

// --- Activation (next-restart-only; the startup path owns it) ---

export interface ActivateInput {
  root: string;
  recordPath?: string;
  at: string;
  /** Health probe override (tests); absent probes deps/ (checkDepsHealth). */
  healthy?: boolean;
  /** Rename seam (tests inject mid-swap failures); defaults to node:fs. */
  rename?: (from: string, to: string) => void;
  now?: number;
  staleMs?: number;
  alive?: (pid: number) => boolean;
}

export interface SwapSummary {
  status: "activated" | "reverted" | "skipped" | "refused" | "warned" | "held" | "parked";
  reason: string;
  disclosure: string;
  /** Targets renamed deps→prior then staging→deps (in order). */
  moved: string[];
  /** Stale-lock break note when the activation proceeded past one. */
  lockNote: string | null;
}

/**
 * Staged-due predicate (the activation gate): the manifest names the pin
 * (sha + buildCommit both equal record.sha — the pre-swap re-verify,
 * F6-PD-04) and the staged version is not a downgrade of installed
 * (F6-PD-05; the sole carve-out is the explicit user revert). Returns the
 * refusal reason or null when due.
 */
export function stagedDueReason(record: InstallRecord, manifest: StagedManifest): string | null {
  if (!verifySha(manifest.sha, record.sha) || !verifySha(manifest.buildCommit, record.sha)) {
    return `activation refused: staged SHA no longer matches the recorded SHA (F6-PD-04 pre-swap re-verify)`;
  }
  if (compareVersions(manifest.tag, record.installedTag) < 0) {
    return `downgrade refused: staged ${manifest.tag} older than current ${record.installedTag} (F6-PD-05; sole carve-out is the explicit user revert)`;
  }
  return null;
}

/**
 * Three-phase per-target swap with rollback: prior→scratch (preserve),
 * deps→prior (archive current), staging→deps (activate staged). A failure
 * in phase 2/3 rolls every completed target back; nothing is deleted until
 * the swap succeeds (the scratch clears after), so the failure keeps the
 * current version (F6-PD-05). Returns the moved target list.
 */
function swapActivationTargets(
  paths: UpdatePaths,
  rename: (from: string, to: string) => void,
): { moved: string[] } {
  const moved: string[] = [];
  const rollback: Array<() => void> = [];
  const phase = (fn: () => void, undo: () => void): void => {
    fn();
    rollback.unshift(undo);
  };
  try {
    mkdirSync(paths.scratchDir, { recursive: true });
    mkdirSync(paths.priorDir, { recursive: true });
    for (const target of STAGE_TARGETS) {
      const prior = join(paths.priorDir, target);
      const live = join(paths.depsDir, target);
      const staged = join(paths.stagingDir, target);
      const kept = join(paths.scratchDir, target);
      if (!existsSync(staged)) {
        throw new Error(`staged target missing: ${staged} (F6-PD-05 failure-keeps-current)`);
      }
      if (!existsSync(live)) {
        throw new Error(`live target missing: ${live} (F6-PD-05 failure-keeps-current)`);
      }
      if (existsSync(prior)) {
        rmSync(kept, { recursive: true, force: true });
        phase(
          () => rename(prior, kept),
          () => rename(kept, prior),
        );
      }
      phase(
        () => rename(live, prior),
        () => rename(prior, live),
      );
      phase(
        () => rename(staged, live),
        () => rename(live, staged),
      );
      moved.push(target);
    }
    // Post-swap verification: every target resolves under deps/ (never a
    // partial install). A gap rolls back below.
    for (const target of STAGE_TARGETS) {
      if (!existsSync(join(paths.depsDir, target))) {
        throw new Error(`post-swap target missing: ${target} (F6-PD-05 failure-keeps-current)`);
      }
    }
    rmSync(paths.scratchDir, { recursive: true, force: true });
    return { moved };
  } catch (err) {
    for (const undo of rollback) {
      try {
        undo();
      } catch {
        // Rollback is best-effort; the failure disclosure names the cause.
      }
    }
    throw err;
  }
}

/** Deps↔prior swap for the explicit user revert (staging untouched). */
function swapRevertTargets(paths: UpdatePaths, rename: (from: string, to: string) => void): string[] {
  const moved: string[] = [];
  const rollback: Array<() => void> = [];
  try {
    mkdirSync(paths.scratchDir, { recursive: true });
    mkdirSync(paths.priorDir, { recursive: true });
    for (const target of STAGE_TARGETS) {
      const prior = join(paths.priorDir, target);
      const live = join(paths.depsDir, target);
      const kept = join(paths.scratchDir, target);
      if (!existsSync(prior)) {
        throw new Error(`kept-prior target missing: ${prior} (F6-PD-05 revert needs the kept prior)`);
      }
      if (!existsSync(live)) {
        throw new Error(`live target missing: ${live} (F6-PD-05 failure-keeps-current)`);
      }
      // Pre-clear the scratch slot (activation parity, F3): a crashed
      // swap/revert may leave data/update-scratch/<target> behind, and the
      // rename onto a non-empty dir throws — disclosed, but the next revert
      // must proceed, not strand on the Q6 prune.
      rmSync(kept, { recursive: true, force: true });
      rename(live, kept);
      rollback.unshift(() => rename(kept, live));
      rename(prior, live);
      rollback.unshift(() => rename(live, prior));
      rename(kept, prior);
      rollback.unshift(() => rename(prior, kept));
      moved.push(target);
    }
    for (const target of STAGE_TARGETS) {
      if (!existsSync(join(paths.depsDir, target))) {
        throw new Error(`post-revert target missing: ${target} (F6-PD-05 failure-keeps-current)`);
      }
    }
    rmSync(paths.scratchDir, { recursive: true, force: true });
    return moved;
  } catch (err) {
    for (const undo of rollback) {
      try {
        undo();
      } catch {
        // Best-effort; the disclosure names the cause.
      }
    }
    throw err;
  }
}

/** Core activation with loaded state (gates passed, predicate due). */
function activateCore(
  paths: UpdatePaths,
  file: InstallRecordFile,
  manifest: StagedManifest,
  at: string,
  rename: (from: string, to: string) => void,
  lockNote: string | null,
): SwapSummary {
  const record = fromFileRecord(file);
  // Kernel pre-swap re-verify (pure): staged SHA vs the pin, mid-session
  // refused (the caller is the startup path, so midSession is false).
  const gated = activateStaged(record, { tag: manifest.tag, sha: manifest.sha }, { midSession: false, at });
  if ("verdict" in gated) {
    return { status: "refused", reason: gated.reason, disclosure: gated.disclosure, moved: [], lockNote };
  }
  let moved: string[];
  try {
    moved = swapActivationTargets(paths, rename).moved;
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    const reason = `activation failed: ${cause} — current kept, warned; install never bricked (F6-PD-05 failure-keeps-current)`;
    return { status: "warned", reason, disclosure: reason, moved: [], lockNote };
  }
  const activated: InstallRecordFile = toFileRecord(gated.record, file.source, file.channel);
  writeInstallRecordFile(paths.recordPath, activated);
  clearStagedManifest(paths.stagingDir);
  const reason =
    `activated ${manifest.tag} from ${record.installedTag} via ${manifest.trigger}; ` +
    `prior ${record.installedTag} superseded to ${KEPT_PRIOR_DIRNAME} (F6-PD-04/05)`;
  return { status: "activated", reason, disclosure: lockNote === null ? reason : `${reason}; ${lockNote}`, moved, lockNote };
}

/**
 * Next-restart activation entry (the startup path calls this; the mid-session
 * activation stays refused — the kernel activateStaged refuses it and this
 * entry never runs mid-session): kill-switch → record → park/enabled →
 * health → manifest → lock → predicate → swap → bump write.
 */
export function activateStagedSlot(input: ActivateInput): SwapSummary & { record: InstallRecordFile | null } {
  const paths = resolveUpdatePaths(input.root, input.recordPath);
  const rename = input.rename ?? renameSync;
  if (isUpdateDisabled(paths.disabledPath)) {
    const reason = `no check or download runs: kill-switch file ${UPDATE_DISABLED_FILENAME} present (F6-PD-05)`;
    return { status: "skipped", reason, disclosure: reason, moved: [], lockNote: null, record: null };
  }
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "missing") {
    return { status: "skipped", reason: STARTUP_NO_RECORD_REASON, disclosure: STARTUP_NO_RECORD_REASON, moved: [], lockNote: null, record: null };
  }
  if (read.status === "malformed") {
    return { status: "warned", reason: read.reason, disclosure: read.disclosure, moved: [], lockNote: null, record: null };
  }
  const file = read.record;
  if (file.parked) {
    const reason = "activation held: parked for the user after consecutive failures (BQ8); no automatic action";
    return { status: "held", reason, disclosure: reason, moved: [], lockNote: null, record: file };
  }
  if (!file.selfUpdateEnabled) {
    const reason = `no check or download runs: kill-switch ${SELF_UPDATE_SWITCH} off (F6-PD-05)`;
    return { status: "refused", reason, disclosure: reason, moved: [], lockNote: null, record: file };
  }
  const healthy = input.healthy ?? checkDepsHealth(paths.depsDir);
  if (!healthy) {
    const healed = healthOnUnhealthy(paths, file, input.at, rename);
    return { ...healed, record: healed.record };
  }
  const staged = readStagedManifest(paths.stagingDir);
  if (staged.status === "missing") {
    const reason = "activation skipped: no staged candidate presented — current kept (F6-PD-04)";
    return { status: "skipped", reason, disclosure: reason, moved: [], lockNote: null, record: file };
  }
  if (staged.status === "malformed") {
    return { status: "warned", reason: staged.reason, disclosure: staged.disclosure, moved: [], lockNote: null, record: file };
  }
  const due = stagedDueReason(fromFileRecord(file), staged.manifest);
  if (due !== null) {
    return { status: "refused", reason: due, disclosure: due, moved: [], lockNote: null, record: file };
  }
  const lock = acquireUpdateLock(paths.lockPath, { now: input.now, staleMs: input.staleMs, alive: input.alive });
  if (lock.status === "held") {
    return { status: "held", reason: lock.reason, disclosure: lock.disclosure, moved: [], lockNote: null, record: file };
  }
  const lockNote = lock.status === "stale-broken" ? lock.disclosure : null;
  try {
    return { ...activateCore(paths, file, staged.manifest, input.at, rename, lockNote), record: readAfter(paths, file) };
  } finally {
    releaseUpdateLock(paths.lockPath);
  }
}

function readAfter(paths: UpdatePaths, fallback: InstallRecordFile): InstallRecordFile {
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "ok") return read.record;
  return fallback;
}

// --- BQ8 health path (one auto-revert, then park) ---

/**
 * BQ8 unhealthy-startup handling (F1: the file swap mirrors the kernel's
 * decision — it runs ONLY on the FIRST failure). consecutiveFailures === 0
 * with a kept prior → the revert swap + the kernel automatic revert; any
 * later consecutive failure (consecutiveFailures >= 1) → the kernel parks
 * with NO file action, so the bytes stay as-is and the record/bytes stay
 * consistent (the park discloses no further automatic action, BQ8/P6-18).
 * The park AND sets the kill-switch file (auto-park: update-disabled on +
 * disclosure). Healthy resets the failure count.
 */
export function healthOnUnhealthy(
  paths: UpdatePaths,
  file: InstallRecordFile,
  at: string,
  rename: (from: string, to: string) => void,
): SwapSummary & { record: InstallRecordFile } {
  const record = fromFileRecord(file);
  let fileNote: string | null = null;
  // First failure only: the kernel reverts exactly once (failures 0 → 1),
  // so the file swap runs exactly once. On later consecutive failures the
  // kernel parks without reverting — the bytes stay as-is (F1).
  if (record.consecutiveFailures === 0 && record.keptPrior !== null) {
    try {
      swapRevertTargets(paths, rename);
      fileNote = `kept prior ${record.keptPrior.tag} restored to ${DEPS_DIRNAME} (BQ8 automatic revert)`;
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      const reason = `health revert failed: ${cause} — current kept, warned; install never bricked (F6-PD-05 failure-keeps-current)`;
      return { status: "warned", reason, disclosure: reason, moved: [], lockNote: null, record: file };
    }
  }
  const gated = healthGate(record, { healthy: false, at });
  const next: InstallRecordFile = toFileRecord(gated.record, file.source, file.channel);
  writeInstallRecordFile(paths.recordPath, next);
  if (gated.parked) {
    mkdirSync(join(paths.disabledPath, ".."), { recursive: true });
    writeFileSync(paths.disabledPath, `auto-park ${at}: ${gated.disclosure} (BQ8)\n`, "utf8");
    const reason = `${gated.disclosure}; auto-park: kill-switch file ${UPDATE_DISABLED_FILENAME} set (BQ8)`;
    return { status: "parked", reason, disclosure: fileNote === null ? reason : `${fileNote}; ${reason}`, moved: [], lockNote: null, record: next };
  }
  const reason = fileNote === null ? gated.disclosure : `${fileNote}; ${gated.disclosure}`;
  return { status: "warned", reason, disclosure: reason, moved: [], lockNote: null, record: next };
}

// --- Explicit user revert (the sole sanctioned downgrade, F6-PD-05) ---

export interface RevertInput {
  root: string;
  recordPath?: string;
  userCommanded: boolean;
  at: string;
  rename?: (from: string, to: string) => void;
}

/**
 * Explicit user-commanded revert to the ONE kept prior (DOCUMENTED manual
 * procedure: scripts/revert-update.mjs — no tool op, no scheduler in v1).
 * The kernel userRevert owns the carve-out refusal; the file swap rides the
 * same rollback semantics as activation (failure-keeps-current).
 */
export function revertToPrior(input: RevertInput): SwapSummary & { record: InstallRecordFile | null } {
  const paths = resolveUpdatePaths(input.root, input.recordPath);
  const rename = input.rename ?? renameSync;
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "missing") {
    const reason = `revert refused: no install record on file at ${paths.recordPath} (F6-PD-05)`;
    return { status: "refused", reason, disclosure: reason, moved: [], lockNote: null, record: null };
  }
  if (read.status === "malformed") {
    return { status: "refused", reason: read.reason, disclosure: read.disclosure, moved: [], lockNote: null, record: null };
  }
  const file = read.record;
  const gated = userRevert(fromFileRecord(file), { userCommanded: input.userCommanded, at: input.at });
  if ("verdict" in gated) {
    return { status: "refused", reason: gated.reason, disclosure: gated.disclosure, moved: [], lockNote: null, record: file };
  }
  let moved: string[];
  try {
    moved = swapRevertTargets(paths, rename);
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    const reason = `revert failed: ${cause} — current kept, warned; install never bricked (F6-PD-05 failure-keeps-current)`;
    return { status: "warned", reason, disclosure: reason, moved: [], lockNote: null, record: file };
  }
  const record: InstallRecordFile = toFileRecord(gated.record, file.source, file.channel);
  writeInstallRecordFile(paths.recordPath, record);
  const reason = `reverted ${file.installedTag} to kept prior ${record.installedTag} via explicit user revert (F6-PD-05 sole carve-out)`;
  return { status: "reverted", reason, disclosure: reason, moved, lockNote: null, record };
}

// --- Prune (Q6-gated; manual in v1) ---

export interface PruneInput {
  root: string;
  userApproved: boolean;
}

/**
 * Prune past the one kept prior (DOCUMENTED manual/Q6-gated procedure in
 * v1): the kernel pruneBeyondKeptPrior owns the Q6 refusal; approved runs
 * clear the swap scratch + stale staging-source temps (never the kept
 * prior itself — the ring-of-1 stands).
 */
export function pruneUpdateArtifacts(input: PruneInput): UpdateOutcome & { removed: string[] } {
  const gate = pruneBeyondKeptPrior({ userApproved: input.userApproved });
  if (gate.verdict === "refused") return { ...gate, removed: [] };
  const removed: string[] = [];
  const paths = resolveUpdatePaths(input.root);
  for (const dir of [paths.scratchDir]) {
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
      removed.push(dir);
    }
  }
  try {
    const tmp = join(input.root, "tmp");
    if (existsSync(tmp)) {
      for (const entry of readdirSync(tmp)) {
        if (entry.startsWith("update-src-")) {
          const full = join(tmp, entry);
          rmSync(full, { recursive: true, force: true });
          removed.push(full);
        }
      }
    }
  } catch {
    // Best-effort temp sweep; the gate disclosure already stands.
  }
  return { ...gate, removed };
}

// --- Startup update check (the plugin-setup entry, F6-PD-04) ---

export interface StartupUpdateInput {
  root: string;
  recordPath?: string;
  updateSource?: UpdateSource;
  at: string;
  trigger?: string;
  healthy?: boolean;
  resolveTag?: TagResolver;
  rename?: (from: string, to: string) => void;
  now?: number;
  staleMs?: number;
  alive?: (pid: number) => boolean;
}

export interface StartupUpdate {
  record: InstallRecordFile | null;
  outcome: UpdateOutcome;
  drift: UpdateOutcome | null;
  swap: SwapSummary | null;
}

/**
 * The plugin-setup startup check (F6-PD-04): kill-switch file → record →
 * park/enabled gates → health probe → staged-manifest → live resolution →
 * kernel runStartupCheck (gates + drift disclosure) → staged-due swap
 * (lock → pre-swap re-verify → rename swap → bump write → manifest clear).
 * Warn-only, never blocking: every failure keeps the current state with
 * disclosure (F6 §7.7); the setup never stages (staging is user-commanded).
 */
export function runStartupUpdateIO(input: StartupUpdateInput): StartupUpdate {
  const paths = resolveUpdatePaths(input.root, input.recordPath);
  const rename = input.rename ?? renameSync;
  const trigger = input.trigger ?? "startup-check";
  if (isUpdateDisabled(paths.disabledPath)) {
    const reason = `no check or download runs: kill-switch file ${UPDATE_DISABLED_FILENAME} present (F6-PD-05)`;
    return { record: null, outcome: { verdict: "refused", reason, disclosure: reason }, drift: null, swap: null };
  }
  const read = readInstallRecordFile(paths.recordPath);
  if (read.status === "missing") {
    return {
      record: null,
      outcome: { verdict: "no-op", reason: STARTUP_NO_RECORD_REASON, disclosure: STARTUP_NO_RECORD_REASON },
      drift: null,
      swap: null,
    };
  }
  if (read.status === "malformed") {
    return { record: null, outcome: { verdict: "warned", reason: read.reason, disclosure: read.disclosure }, drift: null, swap: null };
  }
  const file = read.record;
  if (file.parked) {
    const reason = "startup check held: parked for the user after consecutive failures (BQ8); no automatic action";
    return { record: file, outcome: { verdict: "parked", reason, disclosure: reason }, drift: null, swap: null };
  }
  if (!file.selfUpdateEnabled) {
    const reason = `no check or download runs: kill-switch ${SELF_UPDATE_SWITCH} off (F6-PD-05)`;
    return { record: file, outcome: { verdict: "refused", reason, disclosure: reason }, drift: null, swap: null };
  }
  const healthy = input.healthy ?? checkDepsHealth(paths.depsDir);
  if (!healthy) {
    const healed = healthOnUnhealthy(paths, file, input.at, rename);
    const verdict = healed.status === "parked" ? "parked" : "warned";
    return { record: healed.record, outcome: { verdict, reason: healed.reason, disclosure: healed.disclosure }, drift: null, swap: healed };
  }
  // A healthy startup clears a prior failure count (the kernel healthGate
  // reset): the reset writes only when the count is non-zero.
  let current: InstallRecordFile = file;
  if (current.consecutiveFailures !== 0 && !current.parked) {
    const reset = healthGate(fromFileRecord(current), { healthy: true, at: input.at });
    current = toFileRecord(reset.record, current.source, current.channel);
    writeInstallRecordFile(paths.recordPath, current);
  }
  const staged = readStagedManifest(paths.stagingDir);
  if (staged.status === "malformed") {
    return { record: current, outcome: { verdict: "warned", reason: staged.reason, disclosure: staged.disclosure }, drift: null, swap: null };
  }
  // Live resolution (best-effort): absent source is the manual-deploy
  // posture (drift no-op when nothing is staged); a refused resolution warns
  // with its own disclosure and defers any swap (channel-outage
  // keeps-current, F6 §7.7).
  let liveTag: string | null = null;
  let liveSha: string | null = null;
  let channelReachable = true;
  let resolveNote: string | null = null;
  if (input.updateSource !== undefined) {
    const resolveTag = input.resolveTag ?? resolveGitTag;
    const resolved = resolveTag(input.updateSource, input.updateSource.tag ?? current.tag);
    if (resolved.status === "resolved") {
      liveTag = resolved.resolution.tag;
      liveSha = resolved.resolution.sha;
    } else if (resolved.status === "refused") {
      channelReachable = false;
      resolveNote = resolved.disclosure;
    }
  }
  const stagedCandidate: StagedCandidate | null =
    staged.status === "ok"
      ? { tag: staged.manifest.tag, sha: staged.manifest.sha, bytesMatch: verifySha(staged.manifest.buildCommit, staged.manifest.sha) }
      : null;
  // The manual-deploy posture (round 2: the source ABSENT, or a
  // manual-deploy-only seam — never a refused resolution) with nothing
  // staged is the same no-op as checkDriftOnce (F2), never the kernel's
  // live-unreadable outage warning. A refused resolution keeps the outage
  // posture (channelReachable false + resolveNote set) and falls through to
  // the kernel outage warn + composition below. A staged candidate still
  // proceeds below (local pin authority, gap (b) untouched).
  if (stagedCandidate === null && liveTag === null && channelReachable && resolveNote === null) {
    const reason = MANUAL_DEPLOY_ONLY_REASON;
    return { record: current, outcome: { verdict: "no-op", reason, disclosure: reason }, drift: null, swap: null };
  }
  const checked = runStartupCheck({
    record: fromFileRecord(current),
    liveTag,
    liveSha,
    staged: stagedCandidate,
    channelReachable,
    midSession: false,
    trigger,
    at: input.at,
  });
  if (checked.outcome.verdict === "parked" || checked.outcome.verdict === "refused") {
    const outcome =
      resolveNote === null
        ? checked.outcome
        : { ...checked.outcome, disclosure: `${checked.outcome.disclosure}; live resolution: ${resolveNote}` };
    return { record: current, outcome, drift: checked.drift, swap: null };
  }
  if (!channelReachable) {
    const reason = `${checked.outcome.disclosure}; live resolution: ${resolveNote ?? "unreachable"} — activation deferred to the next restart (F6 §7.7)`;
    return { record: current, outcome: { verdict: "warned", reason, disclosure: reason }, drift: checked.drift, swap: null };
  }
  if (staged.status !== "ok") {
    // No staged candidate: drift disclosure only (the scheduled path shares
    // this posture via checkDriftOnce; nothing stages here).
    return { record: current, outcome: checked.outcome, drift: checked.drift, swap: null };
  }
  // Staged-due predicate + kernel pre-swap re-verify (the activation gate):
  // the manifest must name the pin and must not downgrade installed.
  const due = stagedDueReason(fromFileRecord(current), staged.manifest);
  if (due !== null) {
    const drift = liveSha !== null ? checkDrift(current.sha, liveSha) : null;
    return { record: current, outcome: { verdict: "refused", reason: due, disclosure: due }, drift: drift ?? checked.drift, swap: null };
  }
  const lock = acquireUpdateLock(paths.lockPath, { now: input.now, staleMs: input.staleMs, alive: input.alive });
  if (lock.status === "held") {
    return { record: current, outcome: { verdict: "warned", reason: lock.reason, disclosure: lock.disclosure }, drift: checked.drift, swap: null };
  }
  const lockNote = lock.status === "stale-broken" ? lock.disclosure : null;
  try {
    const swap = activateCore(paths, current, staged.manifest, input.at, rename, lockNote);
    const record = readAfter(paths, current);
    const verdict = swap.status === "activated" ? "activated" : swap.status === "warned" ? "warned" : "refused";
    return {
      record,
      outcome: { verdict, reason: swap.reason, disclosure: swap.disclosure },
      drift: checked.drift,
      swap,
    };
  } finally {
    releaseUpdateLock(paths.lockPath);
  }
}
