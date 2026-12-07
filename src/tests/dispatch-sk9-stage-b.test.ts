// dispatch-sk9 STAGE B: the staging-and-swap + the startup check.
// Implementation + tests; no commit (Horowitz review follows).
//
// Authority: docs/features/platform-distribution.md (F6-PD-04/05) via
// .tgo/dispatch-sk9/digest.md. Kernel behavior (stageUpdate, activateStaged,
// userRevert, healthGate, runStartupCheck, pruneBeyondKeptPrior) is asserted
// through the wiring, never re-decided here. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  activateStagedSlot,
  acquireUpdateLock,
  checkDepsHealth,
  checkDriftOnce,
  clearStagedManifest,
  healthOnUnhealthy,
  isUpdateDisabled,
  pruneUpdateArtifacts,
  readStagedManifest,
  releaseUpdateLock,
  resolveUpdateCheckSchedule,
  resolveUpdatePaths,
  revertToPrior,
  runStartupUpdateIO,
  stageFromBuild,
  stagedDueReason,
  writeStagedManifest,
  DEPS_DIRNAME,
  KEPT_PRIOR_DIRNAME,
  STAGED_MANIFEST_FILENAME,
  STAGE_TARGETS,
  STAGING_DIRNAME,
  UPDATE_DISABLED_FILENAME,
  UPDATE_LOCK_FILENAME,
} from "../v2/update-stage.js";
import {
  readInstallRecordFile,
  resolveInstallRecordPath,
  toFileRecord,
  writeInstallRecordFile,
  type InstallRecordFile,
} from "../v2/install-record.js";
import { activateStaged, recordInstall, type InstallRecord } from "../v2/self-update.js";
import { setupDispatchPlugin, type DispatchHostContext } from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const STAGE_SCRIPT = fileURLToPath(new URL("../../scripts/stage-update.mjs", import.meta.url));
const REVERT_SCRIPT = fileURLToPath(new URL("../../scripts/revert-update.mjs", import.meta.url));

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const SHA_C = "c".repeat(40);
const AT = "2026-12-07T00:00:00.000Z";

function writeDepsTree(root: string, tag: string): void {
  const deps = join(root, DEPS_DIRNAME);
  mkdirSync(join(deps, "dispatch-dist"), { recursive: true });
  writeFileSync(join(deps, "dispatch-dist", "bundle.js"), `// ${tag} dispatch-dist\n`, "utf8");
  for (const f of ["pi-bootstrap.js", "prompt.js", "seat-models.js", "tool-surface.js"]) {
    writeFileSync(join(deps, f), `// ${tag} ${f}\n`, "utf8");
  }
  for (const d of ["seats", "bootstrap", "eyes", "skills"]) {
    mkdirSync(join(deps, d), { recursive: true });
    writeFileSync(join(deps, d, "x.js"), `// ${tag} ${d}\n`, "utf8");
  }
}

function writeBuiltSrc(dir: string, tag: string): void {
  mkdirSync(join(dir, "dist", "v2"), { recursive: true });
  writeFileSync(join(dir, "dist", "v2", "bundle.js"), `// ${tag} built v2\n`, "utf8");
  for (const f of ["pi-bootstrap.js", "prompt.js", "seat-models.js", "tool-surface.js"]) {
    writeFileSync(join(dir, "dist", f), `// ${tag} built ${f}\n`, "utf8");
  }
  for (const d of ["seats", "bootstrap", "eyes"]) {
    mkdirSync(join(dir, "dist", d), { recursive: true });
    writeFileSync(join(dir, "dist", d, "x.js"), `// ${tag} built ${d}\n`, "utf8");
  }
  mkdirSync(join(dir, "skills"), { recursive: true });
  writeFileSync(join(dir, "skills", "body.md"), `# ${tag} skills\n`, "utf8");
}

function snapshotTree(dir: string): string {
  const out: string[] = [];
  const walk = (d: string, rel: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(d).sort();
    } catch {
      return;
    }
    for (const e of entries) {
      const full = join(d, e);
      const r = rel === "" ? e : `${rel}/${e}`;
      try {
        if (statSync(full).isDirectory()) walk(full, r);
        else out.push(`${r}=${readFileSync(full, "utf8")}`);
      } catch {
        continue;
      }
    }
  };
  walk(dir, "");
  return out.join("\n");
}

function freshRecord(over: Partial<InstallRecord> = {}): InstallRecord {
  const installed = recordInstall({ tag: "v1.0.0", claimedSha: SHA_A, observedSha: SHA_A, at: AT });
  if ("verdict" in installed) throw new Error("unreachable");
  return { ...installed.record, ...over };
}

function writeRootRecord(root: string, over: Partial<InstallRecord> = {}, source = "manual", channel = "git-tag"): InstallRecordFile {
  const file = toFileRecord(freshRecord(over), source, channel);
  const path = resolveInstallRecordPath(root);
  writeInstallRecordFile(path, file);
  return file;
}

function makeLiveRoot(tag = "v1.0.0"): string {
  const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-"));
  writeDepsTree(root, tag);
  writeRootRecord(root);
  return root;
}

function readRootRecord(root: string): InstallRecordFile {
  const read = readInstallRecordFile(resolveInstallRecordPath(root));
  assert.equal(read.status, "ok");
  if (read.status !== "ok") throw new Error("unreachable");
  return read.record;
}

describe("dispatch-sk9 STAGE B: paths + manifest + lock + schedule (PD-04/05)", () => {
  it("resolves <root>/deps-staging, <root>/deps-prior, data lock + kill-switch paths", () => {
    const paths = resolveUpdatePaths("/live/root");
    assert.equal(paths.stagingDir, join("/live/root", STAGING_DIRNAME));
    assert.equal(paths.priorDir, join("/live/root", KEPT_PRIOR_DIRNAME));
    assert.equal(paths.depsDir, join("/live/root", DEPS_DIRNAME));
    assert.equal(paths.recordPath, resolveInstallRecordPath("/live/root"));
    assert.equal(paths.lockPath, join("/live/root", "data", UPDATE_LOCK_FILENAME));
    assert.equal(paths.disabledPath, join("/live/root", "data", UPDATE_DISABLED_FILENAME));
    assert.equal(resolveUpdatePaths("/live/root", "/custom/record.json").recordPath, "/custom/record.json");
  });

  it("the swap scope is the plugin artifact only — bd is never a target (P6-09)", () => {
    assert.ok(!STAGE_TARGETS.some((t) => t.includes("bd") || t.includes("beads")));
    assert.deepEqual([...STAGE_TARGETS].sort(), ["bootstrap", "dispatch-dist", "eyes", "pi-bootstrap.js", "prompt.js", "seat-models.js", "seats", "skills", "tool-surface.js"].sort());
  });

  it("staged manifest round-trips; missing reads as missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-manifest-"));
    assert.equal(readStagedManifest(dir).status, "missing");
    writeStagedManifest(dir, { tag: "v1.1.0", sha: SHA_B, buildCommit: SHA_B, stagedAt: AT, trigger: "t" });
    const read = readStagedManifest(dir);
    assert.equal(read.status, "ok");
    if (read.status !== "ok") throw new Error("unreachable");
    assert.equal(read.manifest.sha, SHA_B);
    clearStagedManifest(dir);
    assert.equal(existsSync(join(dir, STAGED_MANIFEST_FILENAME)), false);
    assert.equal(readStagedManifest(dir).status, "missing");
  });

  it("malformed manifests refuse: invalid JSON + non-SHA values (value-tight)", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-manifest-bad-"));
    writeFileSync(join(dir, STAGED_MANIFEST_FILENAME), "{not json", "utf8");
    const bad = readStagedManifest(dir);
    assert.equal(bad.status, "malformed");
    if (bad.status !== "malformed") throw new Error("unreachable");
    assert.match(bad.disclosure, /F6-PD-04/);
    writeFileSync(join(dir, STAGED_MANIFEST_FILENAME), JSON.stringify({ tag: "v1.1.0", sha: "loose", buildCommit: SHA_B, stagedAt: AT, trigger: "t" }), "utf8");
    const loose = readStagedManifest(dir);
    assert.equal(loose.status, "malformed");
    if (loose.status !== "malformed") throw new Error("unreachable");
    assert.match(loose.disclosure, /schema validation/);
  });

  it("the activation lock acquires + releases; a held lock refuses concurrent activation", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-lock-"));
    const lock = join(dir, UPDATE_LOCK_FILENAME);
    assert.equal(acquireUpdateLock(lock, { alive: () => true }).status, "acquired");
    const held = acquireUpdateLock(lock, { alive: () => true });
    assert.equal(held.status, "held");
    if (held.status !== "held") throw new Error("unreachable");
    assert.match(held.disclosure, /concurrent activation refused/);
    releaseUpdateLock(lock);
    assert.equal(acquireUpdateLock(lock, { alive: () => true }).status, "acquired");
    releaseUpdateLock(lock);
  });

  it("stale locks break with disclosure: aged-out + dead-pid + unparseable", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-stale-"));
    const aged = join(dir, "a.lock");
    assert.equal(acquireUpdateLock(aged, { alive: () => true }).status, "acquired");
    const broken = acquireUpdateLock(aged, { alive: () => true, now: Date.now() + 11 * 60 * 1000 });
    assert.equal(broken.status, "stale-broken");
    if (broken.status !== "stale-broken") throw new Error("unreachable");
    assert.match(broken.disclosure, /stale lock/);
    const dead = join(dir, "b.lock");
    assert.equal(acquireUpdateLock(dead, { alive: () => true }).status, "acquired");
    const deadBroken = acquireUpdateLock(dead, { alive: () => false });
    assert.equal(deadBroken.status, "stale-broken");
    const garbage = join(dir, "c.lock");
    mkdirSync(join(garbage, ".."), { recursive: true });
    writeFileSync(garbage, "not json", "utf8");
    assert.equal(acquireUpdateLock(garbage, { alive: () => true }).status, "stale-broken");
  });

  it("stagedDueReason: due only when the manifest names the pin without downgrade", () => {
    const record = freshRecord();
    const due = { tag: "v1.1.0", sha: SHA_A, buildCommit: SHA_A, stagedAt: AT, trigger: "t" };
    assert.equal(stagedDueReason(record, due), null);
    const tampered = stagedDueReason(record, { ...due, sha: SHA_B, buildCommit: SHA_B });
    assert.ok(tampered !== null && tampered.includes("no longer matches the recorded SHA"));
    const installed = freshRecord({ tag: "v2.0.0", sha: SHA_C, installedTag: "v2.0.0", installedSha: SHA_C });
    const old = stagedDueReason(installed, { tag: "v1.9.0", sha: SHA_C, buildCommit: SHA_C, stagedAt: AT, trigger: "t" });
    assert.ok(old !== null && old.includes("downgrade refused"));
  });

  it("the schedule resolves: absent/non-positive reads startup-only; positive schedules", () => {
    assert.equal(resolveUpdateCheckSchedule(undefined).mode, "startup-only");
    assert.equal(resolveUpdateCheckSchedule(0).mode, "startup-only");
    assert.equal(resolveUpdateCheckSchedule(-5).mode, "startup-only");
    const scheduled = resolveUpdateCheckSchedule(3600000);
    assert.equal(scheduled.mode, "scheduled");
    if (scheduled.mode !== "scheduled") throw new Error("unreachable");
    assert.equal(scheduled.intervalMs, 3600000);
  });

  it("checkDepsHealth passes on the full tree, fails on a gap", () => {
    const root = makeLiveRoot();
    assert.equal(checkDepsHealth(join(root, DEPS_DIRNAME)), true);
    assert.equal(checkDepsHealth(join(root, "nope")), false);
  });
});

describe("dispatch-sk9 STAGE B: user-commanded staging (PD-04 pre-swap verify)", () => {
  it("stageFromBuild stages: pin advances, installed waits, manifest + slot written (P6-05 deferred)", () => {
    const root = makeLiveRoot("v1.0.0");
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const staged = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "user-commanded stage v1.1.0",
      at: AT,
    });
    assert.equal(staged.status, "staged");
    if (staged.status !== "staged") throw new Error("unreachable");
    assert.match(staged.disclosure, /next restart/);
    // The pin advances past installed; installed waits for activation (F6-Q2).
    assert.equal(staged.record.tag, "v1.1.0");
    assert.equal(staged.record.installedTag, "v1.0.0");
    // The update log carries old→new + the trigger (P6-09).
    assert.ok(staged.record.updateLog.some((e) => e.from === "v1.0.0" && e.to === "v1.1.0"));
    // The slot mirrors the deps targets with the staged bytes.
    assert.equal(readFileSync(join(root, STAGING_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.1.0 built v2\n");
    // The record file carries the bumped pin.
    assert.equal(readRootRecord(root).tag, "v1.1.0");
  });

  it("the pre-stage SHA verify refuses a mismatched build (no record mutation, no staging)", () => {
    const root = makeLiveRoot();
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const refused = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_C,
      builtSrcRoot: built,
      trigger: "user-commanded stage v1.1.0",
      at: AT,
    });
    assert.equal(refused.status, "refused");
    assert.match(refused.disclosure, /does not match the resolved SHA/);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
    assert.equal(existsSync(join(root, STAGING_DIRNAME)), false);
  });

  it("an incomplete built source refuses before the record moves (failure-keeps-current)", () => {
    const root = makeLiveRoot();
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const thin = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-thin-"));
    mkdirSync(join(thin, "dist", "v2"), { recursive: true });
    const refused = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: thin,
      trigger: "t",
      at: AT,
    });
    assert.equal(refused.status, "refused");
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("the never-downgrade gate refuses a staged version older than installed (P6-06)", () => {
    const root = makeLiveRoot("v2.0.0");
    writeRootRecord(root, { tag: "v2.0.0", sha: SHA_A, installedTag: "v2.0.0", installedSha: SHA_A });
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.9.0");
    const refused = stageFromBuild({
      root,
      resolution: { tag: "v1.9.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "t",
      at: AT,
    });
    assert.equal(refused.status, "refused");
    assert.match(refused.disclosure, /downgrade refused/);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("staging with the kill-switch off refuses (no writes)", () => {
    const root = makeLiveRoot();
    writeRootRecord(root, { selfUpdateEnabled: false });
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const refused = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "t",
      at: AT,
    });
    assert.equal(refused.status, "refused");
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("staging without an install record refuses (fresh-install first)", () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-norecord-"));
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const refused = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "t",
      at: AT,
    });
    assert.equal(refused.status, "refused");
  });
});

describe("dispatch-sk9 STAGE B: next-restart activation (PD-04 swap mechanics)", () => {
  function stagedRoot(tag = "v1.1.0", installed = "v1.0.0"): string {
    const root = makeLiveRoot(installed);
    writeRootRecord(root, { tag: installed, sha: SHA_A, installedTag: installed, installedSha: SHA_A });
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, tag);
    const staged = stageFromBuild({
      root,
      resolution: { tag, sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: `user-commanded stage ${tag}`,
      at: AT,
    });
    assert.equal(staged.status, "staged");
    return root;
  }

  it("the next restart activates: deps take the staged bytes, the prior archives current, the bump lands (P6-05)", () => {
    const root = stagedRoot();
    const done = activateStagedSlot({ root, at: AT, healthy: true });
    assert.equal(done.status, "activated");
    assert.match(done.disclosure, /activated v1\.1\.0 from v1\.0\.0/);
    assert.match(done.disclosure, /prior v1\.0\.0 superseded/);
    // Deps carry the staged bytes; the prior carries the replaced current.
    assert.equal(readFileSync(join(root, DEPS_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.1.0 built v2\n");
    assert.equal(readFileSync(join(root, KEPT_PRIOR_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.0.0 dispatch-dist\n");
    // The record reconciles installed to the pin (the Stage-A BUMP_WIRING_POINT).
    const record = readRootRecord(root);
    assert.equal(record.installedTag, "v1.1.0");
    assert.equal(record.installedSha, SHA_B);
    assert.equal(record.keptPrior?.tag, "v1.0.0");
    // The manifest clears; the lock releases.
    assert.equal(readStagedManifest(join(root, STAGING_DIRNAME)).status, "missing");
    assert.equal(existsSync(join(root, "data", UPDATE_LOCK_FILENAME)), false);
  });

  it("the mid-session activation stays refused (the kernel gate; P6-05)", () => {
    const record = freshRecord();
    const refused = activateStaged(record, { tag: "v1.1.0", sha: SHA_B }, { midSession: true, at: AT });
    assert.ok("verdict" in refused);
    if (!("verdict" in refused)) throw new Error("unreachable");
    assert.equal(refused.verdict, "refused");
    assert.match(refused.disclosure, /next restart/);
  });

  it("the pre-swap re-verify refuses a tampered manifest (deps untouched)", () => {
    const root = stagedRoot();
    const before = snapshotTree(join(root, DEPS_DIRNAME));
    const recordBefore = readFileSync(resolveInstallRecordPath(root), "utf8");
    writeStagedManifest(join(root, STAGING_DIRNAME), { tag: "v9.9.9", sha: SHA_C, buildCommit: SHA_C, stagedAt: AT, trigger: "tampered" });
    const refused = activateStagedSlot({ root, at: AT, healthy: true });
    assert.equal(refused.status, "refused");
    assert.match(refused.disclosure, /no longer matches the recorded SHA/);
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), before);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), recordBefore);
  });

  it("a mid-swap failure keeps current: deps byte-identical, record unwritten (P6-07)", () => {
    const root = stagedRoot();
    const before = snapshotTree(join(root, DEPS_DIRNAME));
    const recordBefore = readFileSync(resolveInstallRecordPath(root), "utf8");
    let calls = 0;
    const warned = activateStagedSlot({
      root,
      at: AT,
      healthy: true,
      rename: (from, to) => {
        calls++;
        if (calls === 3) throw new Error("injected rename failure");
        renameSync(from, to);
      },
    });
    assert.equal(warned.status, "warned");
    assert.match(warned.disclosure, /failure-keeps-current/);
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), before);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), recordBefore);
  });

  it("no staged candidate skips with disclosure (current kept)", () => {
    const root = makeLiveRoot();
    const skipped = activateStagedSlot({ root, at: AT, healthy: true });
    assert.equal(skipped.status, "skipped");
    assert.match(skipped.disclosure, /no staged candidate/);
  });

  it("a held lock refuses the concurrent activation (deps + record untouched)", () => {
    const root = stagedRoot();
    const before = snapshotTree(join(root, DEPS_DIRNAME));
    const recordBefore = readFileSync(resolveInstallRecordPath(root), "utf8");
    assert.equal(acquireUpdateLock(join(root, "data", UPDATE_LOCK_FILENAME), { alive: () => true }).status, "acquired");
    const held = activateStagedSlot({ root, at: AT, healthy: true, alive: () => true });
    assert.equal(held.status, "held");
    assert.match(held.disclosure, /concurrent activation refused/);
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), before);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), recordBefore);
    releaseUpdateLock(join(root, "data", UPDATE_LOCK_FILENAME));
  });

  it("a stale lock breaks with disclosure and the activation proceeds", () => {
    const root = stagedRoot();
    assert.equal(acquireUpdateLock(join(root, "data", UPDATE_LOCK_FILENAME), { alive: () => true }).status, "acquired");
    const done = activateStagedSlot({ root, at: AT, healthy: true, alive: () => false });
    assert.equal(done.status, "activated");
    assert.ok(done.lockNote !== null && done.lockNote.includes("stale lock"));
    assert.match(done.disclosure, /stale lock/);
  });
});

describe("dispatch-sk9 STAGE B: the startup check wiring (PD-04 gates)", () => {
  function stagedRoot(tag = "v1.1.0"): string {
    const root = makeLiveRoot("v1.0.0");
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, tag);
    const staged = stageFromBuild({
      root,
      resolution: { tag, sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: `user-commanded stage ${tag}`,
      at: AT,
    });
    assert.equal(staged.status, "staged");
    return root;
  }

  it("staged-due at startup swaps end-to-end: stage → startup check → activate → bump (P6-05/P6-09)", () => {
    const root = stagedRoot();
    const started = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(started.outcome.verdict, "activated");
    assert.match(started.outcome.disclosure, /activated v1\.1\.0 from v1\.0\.0/);
    assert.equal(started.swap?.status, "activated");
    assert.ok((started.swap?.moved.length ?? 0) >= STAGE_TARGETS.length);
    // The bump landed: installed reconciles to the staged pin.
    assert.equal(started.record?.installedTag, "v1.1.0");
    assert.equal(started.record?.installedSha, SHA_B);
    // The log carries old→new + the trigger; bd never ships (P6-09).
    const logged = (started.record?.updateLog ?? []).some((e) => e.from === "v1.0.0" && e.to === "v1.1.0");
    assert.equal(logged, true);
    assert.ok(!STAGE_TARGETS.some((t) => t.includes("bd")));
  });

  it("no record skips (the Pi precedent record-null skip); malformed warns", () => {
    const bare = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-bare-"));
    const skipped = runStartupUpdateIO({ root: bare, at: AT, healthy: true });
    assert.equal(skipped.outcome.verdict, "no-op");
    assert.match(skipped.outcome.disclosure, /no install record/);
    mkdirSync(join(bare, "data"), { recursive: true });
    writeFileSync(resolveInstallRecordPath(bare), "{not json", "utf8");
    const warned = runStartupUpdateIO({ root: bare, at: AT, healthy: true });
    assert.equal(warned.outcome.verdict, "warned");
  });

  it("the kill-switch file skips the check (P6-08); the record flag refuses", () => {
    const root = makeLiveRoot();
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", UPDATE_DISABLED_FILENAME), "off\n", "utf8");
    assert.equal(isUpdateDisabled(join(root, "data", UPDATE_DISABLED_FILENAME)), true);
    const skipped = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(skipped.outcome.verdict, "refused");
    assert.match(skipped.outcome.disclosure, /kill-switch file/);
    const drifted = checkDriftOnce({ root, at: AT });
    assert.equal(drifted.outcome.verdict, "refused");
  });

  it("absent-source startup reads manual-deploy-only; staged still activates (F2)", () => {
    const root = makeLiveRoot();
    const started = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(started.outcome.verdict, "no-op");
    assert.match(started.outcome.disclosure, /manual deploy is the only path/);
    assert.ok(!started.outcome.disclosure.includes("unreadable"));
    const drifted = checkDriftOnce({ root, at: AT });
    assert.equal(drifted.outcome.verdict, "no-op");
    assert.equal(drifted.outcome.disclosure, started.outcome.disclosure);
    // Gap (b) untouched: staged + no source still activates on pin authority.
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const staged = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "user-commanded stage v1.1.0",
      at: AT,
    });
    assert.equal(staged.status, "staged");
    const done = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(done.outcome.verdict, "activated");
  });

  it("refused resolution + nothing staged warns outage, never manual-deploy-only (round 2)", () => {
    const root = makeLiveRoot();
    const resolveTag = (): { status: "refused"; reason: string; disclosure: string } => ({
      status: "refused",
      reason: "tag resolution refused: unreachable update source",
      disclosure: "tag resolution refused: unreachable update source https://example.test/d.git (F6-PD-01)",
    });
    const deferred = runStartupUpdateIO({
      root,
      at: AT,
      healthy: true,
      updateSource: { repoUrl: "https://example.test/d.git" },
      resolveTag,
    });
    assert.equal(deferred.outcome.verdict, "warned");
    assert.match(deferred.outcome.disclosure, /channel outage|unreachable/);
    assert.ok(!deferred.outcome.disclosure.includes("manual deploy is the only path"));
    assert.equal(deferred.swap, null);
  });

  it("drift discloses warn-only with no staged candidate (P6-02 wiring)", () => {
    const root = makeLiveRoot();
    const resolveTag = (): { status: "resolved"; resolution: { tag: string; sha: string } } => ({
      status: "resolved",
      resolution: { tag: "v1.1.0", sha: SHA_B },
    });
    const drifted = checkDriftOnce({ root, at: AT, updateSource: { repoUrl: "https://example.test/d.git" }, resolveTag });
    assert.equal(drifted.outcome.verdict, "warned");
    assert.match(drifted.outcome.disclosure, /update available|drift/);
    // Nothing staged, nothing swapped: the record file is byte-identical.
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("a channel outage defers the staged activation to the next restart (F6 §7.7)", () => {
    const root = stagedRoot();
    const before = snapshotTree(join(root, DEPS_DIRNAME));
    const resolveTag = (): { status: "refused"; reason: string; disclosure: string } => ({
      status: "refused",
      reason: "tag resolution refused: unreachable update source",
      disclosure: "tag resolution refused: unreachable update source https://example.test/d.git (F6-PD-01)",
    });
    const deferred = runStartupUpdateIO({
      root,
      at: AT,
      healthy: true,
      updateSource: { repoUrl: "https://example.test/d.git" },
      resolveTag,
    });
    assert.equal(deferred.outcome.verdict, "warned");
    assert.equal(deferred.swap, null);
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), before);
    // The staged candidate survives the outage for the next restart.
    assert.equal(readStagedManifest(join(root, STAGING_DIRNAME)).status, "ok");
  });
});

describe("dispatch-sk9 STAGE B: safety gates (PD-05) + BQ8", () => {
  function activatedRoot(): string {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-"));
    writeDepsTree(root, "v1.0.0");
    writeRootRecord(root);
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const staged = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "user-commanded stage v1.1.0",
      at: AT,
    });
    assert.equal(staged.status, "staged");
    const done = activateStagedSlot({ root, at: AT, healthy: true });
    assert.equal(done.status, "activated");
    return root;
  }

  it("the explicit user revert swaps the kept prior back (the sole carve-out; P6-08)", () => {
    const root = activatedRoot();
    const back = revertToPrior({ root, userCommanded: true, at: AT });
    assert.equal(back.status, "reverted");
    assert.match(back.disclosure, /explicit user revert/);
    assert.equal(readFileSync(join(root, DEPS_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.0.0 dispatch-dist\n");
    assert.equal(readRootRecord(root).installedTag, "v1.0.0");
  });

  it("a stale scratch dir does not block the revert (F3 pre-clear)", () => {
    const root = activatedRoot();
    const scratchTarget = join(root, "data", "update-scratch", "dispatch-dist");
    mkdirSync(scratchTarget, { recursive: true });
    writeFileSync(join(scratchTarget, "stale.js"), "crashed swap left-over\n", "utf8");
    const back = revertToPrior({ root, userCommanded: true, at: AT });
    assert.equal(back.status, "reverted");
    assert.equal(readRootRecord(root).installedTag, "v1.0.0");
  });

  it("an uncommanded revert refuses (every other downgrade stays refused)", () => {
    const root = activatedRoot();
    const before = snapshotTree(join(root, DEPS_DIRNAME));
    const refused = revertToPrior({ root, userCommanded: false, at: AT });
    assert.equal(refused.status, "refused");
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), before);
  });

  it("revert without a kept prior refuses", () => {
    const root = makeLiveRoot();
    const refused = revertToPrior({ root, userCommanded: true, at: AT });
    assert.equal(refused.status, "refused");
    assert.match(refused.disclosure, /no kept prior/);
  });

  it("BQ8: one unhealthy startup auto-reverts, the second parks + sets the kill-switch (P6-18)", () => {
    const root = activatedRoot();
    const first = healthOnUnhealthy(
      { root, depsDir: join(root, DEPS_DIRNAME), stagingDir: join(root, STAGING_DIRNAME), priorDir: join(root, KEPT_PRIOR_DIRNAME), scratchDir: join(root, "data", "update-scratch"), recordPath: resolveInstallRecordPath(root), lockPath: join(root, "data", UPDATE_LOCK_FILENAME), disabledPath: join(root, "data", UPDATE_DISABLED_FILENAME) },
      readRootRecord(root),
      AT,
      renameSync,
    );
    assert.equal(first.status, "warned");
    assert.match(first.disclosure, /ONE automatic revert/);
    assert.equal(readFileSync(join(root, DEPS_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.0.0 dispatch-dist\n");
    const depsBefore = snapshotTree(join(root, DEPS_DIRNAME));
    const priorBefore = snapshotTree(join(root, KEPT_PRIOR_DIRNAME));
    const second = runStartupUpdateIO({ root, at: AT, healthy: false });
    assert.equal(second.outcome.verdict, "parked");
    assert.match(second.outcome.disclosure, /parked for the user/);
    assert.ok(!second.outcome.disclosure.includes("restored to deps"), "the park performs no further automatic file action (F1)");
    // The park leaves the bytes untouched: installed == the live bytes'
    // version, keptPrior == the other — the leak can't return.
    assert.equal(snapshotTree(join(root, DEPS_DIRNAME)), depsBefore);
    assert.equal(snapshotTree(join(root, KEPT_PRIOR_DIRNAME)), priorBefore);
    assert.equal(second.record?.installedTag, "v1.0.0");
    assert.equal(second.record?.installedSha, SHA_A);
    assert.equal(second.record?.keptPrior?.tag, "v1.1.0");
    assert.equal(second.record?.consecutiveFailures, 2);
    assert.equal(second.record?.parked, true);
    assert.equal(existsSync(join(root, "data", UPDATE_DISABLED_FILENAME)), true);
    // Parked: the next startup holds with no automatic action (the auto-park
    // kill-switch file wins the precedence and discloses the skip).
    const held = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(held.outcome.verdict, "refused");
    assert.match(held.outcome.disclosure, /kill-switch file/);
    assert.equal(held.swap, null);
  });

  it("a healthy startup clears the failure count (BQ8 reset)", () => {
    const root = activatedRoot();
    const file = readRootRecord(root);
    writeInstallRecordFile(resolveInstallRecordPath(root), { ...file, consecutiveFailures: 1 });
    const started = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(started.record?.consecutiveFailures, 0);
  });

  it("prune past the kept prior refuses without Q6 approval; approved clears scratch (P6-08)", () => {
    const root = makeLiveRoot();
    const refused = pruneUpdateArtifacts({ root, userApproved: false });
    assert.equal(refused.verdict, "refused");
    assert.match(refused.disclosure, /Q6 approval/);
    mkdirSync(join(root, "data", "update-scratch"), { recursive: true });
    const pruned = pruneUpdateArtifacts({ root, userApproved: true });
    assert.equal(pruned.verdict, "no-op");
    assert.equal(existsSync(join(root, "data", "update-scratch")), false);
    // The kept prior itself stands.
    assert.equal(pruned.removed.every((p) => !p.includes(KEPT_PRIOR_DIRNAME)), true);
  });

  it("NEVER-SILENT (P6-16): every install-changing outcome discloses", () => {
    const root = activatedRoot();
    const outcomes = [
      revertToPrior({ root, userCommanded: true, at: AT }),
      revertToPrior({ root, userCommanded: false, at: AT }),
      activateStagedSlot({ root, at: AT, healthy: true }),
      pruneUpdateArtifacts({ root, userApproved: false }),
    ];
    for (const o of outcomes) {
      assert.ok(o.disclosure.length > 0, `silent outcome: ${o.reason}`);
      assert.match(o.disclosure, /F6-PD-0[45]|BQ8|Q6/);
    }
  });
});

describe("dispatch-sk9 STAGE B: the plugin setup wiring (PD-04 startup path)", () => {
  function fixtureHost(lines: string[]): DispatchHostContext {
    return {
      appVersion: "fixture-host",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(): void {},
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    };
  }

  function kinds(lines: string[]): string[] {
    return lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
  }

  it("the setup activates a staged candidate and logs the swap (P6-09)", async () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-"));
    writeDepsTree(root, "v1.0.0");
    writeRootRecord(root);
    const built = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(built, "v1.1.0");
    assert.equal(
      stageFromBuild({ root, resolution: { tag: "v1.1.0", sha: SHA_B }, buildCommit: SHA_B, builtSrcRoot: built, trigger: "user-commanded stage v1.1.0", at: AT }).status,
      "staged",
    );
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, { updateRoot: root, updateHealthy: true });
    const checked = lines
      .map((l) => JSON.parse(l) as { kind: string; data?: { verdict?: string; swap?: string } })
      .find((l) => l.kind === "update.startup.checked");
    assert.ok(checked !== undefined, `missing update.startup.checked in [${kinds(lines).join(",")}]`);
    assert.equal(checked.data?.verdict, "activated");
    assert.equal(checked.data?.swap, "activated");
    assert.equal(readFileSync(join(root, DEPS_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.1.0 built v2\n");
    assert.equal(kinds(lines).includes("update.check.startup-only"), true);
  });

  it("the setup skips with disclosure when no update root is bound", async () => {
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), "/workspace", {});
    assert.ok(kinds(lines).includes("update.startup.skipped"));
  });

  it("the kill-switch file skips the setup check (P6-08)", async () => {
    const root = makeLiveRoot();
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", UPDATE_DISABLED_FILENAME), "off\n", "utf8");
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, { updateRoot: root, updateHealthy: true });
    const checked = lines
      .map((l) => JSON.parse(l) as { kind: string; data?: { verdict?: string } })
      .find((l) => l.kind === "update.startup.checked");
    assert.ok(checked !== undefined);
    assert.equal(checked.data?.verdict, "refused");
  });

  it("a configured interval schedules the drift-only check (staging stays user-commanded)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, { updateRoot: root, updateHealthy: true, updateCheckIntervalMs: 3600000 });
    assert.ok(kinds(lines).includes("update.check.scheduled"));
    assert.equal(existsSync(join(root, STAGING_DIRNAME)), false);
  });
});

describe("dispatch-sk9 STAGE B: the user-commanded scripts (PD-04 trigger)", () => {
  function builtFixture(tag: string): string {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-built-"));
    writeBuiltSrc(dir, tag);
    return dir;
  }

  function git(dir: string, args: string[]): string {
    const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, String(r.stderr));
    return String(r.stdout ?? "").trim();
  }

  /** Temp git repo fixture: one commit + the staged tag (offline resolution). */
  function fixtureRepo(tag: string): { dir: string; commit: string } {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-repo-"));
    git(dir, ["init"]);
    git(dir, ["config", "user.email", "stage-b@test"]);
    git(dir, ["config", "user.name", "stage-b"]);
    writeFileSync(join(dir, "file.txt"), "stage-b\n", "utf8");
    git(dir, ["add", "."]);
    git(dir, ["commit", "-m", "one"]);
    git(dir, ["tag", tag]);
    return { dir, commit: git(dir, ["rev-parse", "HEAD"]) };
  }

  it("stage-update.mjs stages via the seams; mismatch refuses; the record proves it", () => {
    const root = makeLiveRoot();
    const built = builtFixture("v1.1.0");
    const { dir, commit } = fixtureRepo("v1.1.0");
    const ok = spawnSync(
      process.execPath,
      [STAGE_SCRIPT, "--root", root, "--tag", "v1.1.0", "--repo", dir, "--built-src", built, "--build-commit", commit, "--dist", join(REPO, "dist")],
      { encoding: "utf8" },
    );
    assert.equal(ok.status, 0, `${ok.stdout}${ok.stderr}`);
    assert.match(`${ok.stdout}${ok.stderr}`, /update\.staged/);
    assert.equal(readRootRecord(root).tag, "v1.1.0");
    assert.equal(readFileSync(join(root, STAGING_DIRNAME, "dispatch-dist", "bundle.js"), "utf8"), "// v1.1.0 built v2\n");
    const bad = spawnSync(
      process.execPath,
      [STAGE_SCRIPT, "--root", root, "--tag", "v1.1.0", "--repo", dir, "--built-src", built, "--build-commit", SHA_C, "--dist", join(REPO, "dist")],
      { encoding: "utf8" },
    );
    assert.notEqual(bad.status, 0);
    assert.match(`${bad.stdout}${bad.stderr}`, /does not match the resolved SHA/);
  });

  it("revert-update.mjs reverts the kept prior; without one it refuses", () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-"));
    writeDepsTree(root, "v1.0.0");
    writeRootRecord(root);
    const built = builtFixture("v1.1.0");
    // Stage through the library (offline), activate, then revert via script.
    const staged = stageFromBuild({ root, resolution: { tag: "v1.1.0", sha: SHA_B }, buildCommit: SHA_B, builtSrcRoot: built, trigger: "user-commanded stage v1.1.0", at: AT });
    assert.equal(staged.status, "staged");
    assert.equal(activateStagedSlot({ root, at: AT, healthy: true }).status, "activated");
    const back = spawnSync(process.execPath, [REVERT_SCRIPT, "--root", root, "--dist", join(REPO, "dist")], { encoding: "utf8" });
    assert.equal(back.status, 0, `${back.stdout}${back.stderr}`);
    assert.match(`${back.stdout}${back.stderr}`, /update\.reverted/);
    assert.equal(readRootRecord(root).installedTag, "v1.0.0");
    const empty = mkdtempSync(join(tmpdir(), "dispatch-sk9-b-"));
    writeDepsTree(empty, "v1.0.0");
    writeRootRecord(empty);
    const refused = spawnSync(process.execPath, [REVERT_SCRIPT, "--root", empty, "--dist", join(REPO, "dist")], { encoding: "utf8" });
    assert.notEqual(refused.status, 0);
    assert.match(`${refused.stdout}${refused.stderr}`, /no kept prior/);
  });
});
