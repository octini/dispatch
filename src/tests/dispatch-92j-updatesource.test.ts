// dispatch-92j: updateSource threading (F6 Stage A config-data, completed).
//
// The adapter reads the live config's plugin-options updateSource into the
// services; the kernel's checkDriftOnce consumes it (startup drift detection
// via the kernel instead of the manual-deploy no-op). Absent stays the
// manual-deploy no-op. Plus the stage script's no-op fallthrough message
// (the kernel's F6-Q2 empty disclosure never reaches the operator bare).
//
// Authority: F6-PD-01/03/04 via .tgo/dispatch-92j. Kernel behavior is
// asserted through the wiring, never re-decided here.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  activateStagedSlot,
  checkDriftOnce,
  DEPS_DIRNAME,
  stageFromBuild,
} from "../v2/update-stage.js";
import {
  readInstallRecordFile,
  resolveInstallRecordPath,
  toFileRecord,
  writeInstallRecordFile,
  type InstallRecordFile,
} from "../v2/install-record.js";
import { recordInstall, type InstallRecord } from "../v2/self-update.js";
import { setupDispatchPlugin, type DispatchHostContext } from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const ADAPTER_URL = new URL("../../adapter/index.js", import.meta.url);
const STAGE_SCRIPT = fileURLToPath(new URL("../../scripts/stage-update.mjs", import.meta.url));

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const AT = "2026-12-07T00:00:00.000Z";

function freshRecord(over: Partial<InstallRecord> = {}): InstallRecord {
  const installed = recordInstall({ tag: "v1.0.0", claimedSha: SHA_A, observedSha: SHA_A, at: AT });
  if ("verdict" in installed) throw new Error("unreachable");
  return { ...installed.record, ...over };
}

function writeRootRecord(root: string, over: Partial<InstallRecord> = {}): InstallRecordFile {
  const file = toFileRecord(freshRecord(over), "manual", "git-tag");
  writeInstallRecordFile(resolveInstallRecordPath(root), file);
  return file;
}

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

function makeLiveRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "dispatch-92j-"));
  writeDepsTree(root, "v1.0.0");
  writeRootRecord(root);
  return root;
}

function git(dir: string, args: string[]): string {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, String(r.stderr));
  return String(r.stdout ?? "").trim();
}

/** Temp git repo fixture: one commit + the tag (offline ls-remote resolution). */
function fixtureRepo(tag: string): { dir: string; commit: string } {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-92j-repo-"));
  git(dir, ["init"]);
  git(dir, ["config", "user.email", "92j@test"]);
  git(dir, ["config", "user.name", "92j"]);
  writeFileSync(join(dir, "file.txt"), "92j\n", "utf8");
  git(dir, ["add", "."]);
  git(dir, ["commit", "-m", "one"]);
  git(dir, ["tag", tag]);
  return { dir, commit: git(dir, ["rev-parse", "HEAD"]) };
}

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

describe("dispatch-92j: the adapter threads updateSource into the services", () => {
  it("reads opts.updateSource into the services (shape only in the log)", () => {
    const text = readFileSync(ADAPTER_URL, "utf8");
    assert.ok(text.includes("opts.updateSource"), "adapter reads the config's updateSource");
    assert.ok(
      text.includes("...(updateSource === undefined ? {} : { updateSource })"),
      "services carry updateSource when bound",
    );
    assert.ok(
      text.includes('log("update.source.bound", { tagBound: typeof updateSource.tag === "string" })'),
      "the binding logs the shape only, never values",
    );
  });
});

describe("dispatch-92j: the threaded source drives the kernel drift check", () => {
  it("a tagged source resolves through the kernel: newer warns, record untouched", () => {
    const root = makeLiveRoot();
    const { dir } = fixtureRepo("v1.1.0");
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const drifted = checkDriftOnce({
      root,
      at: AT,
      updateSource: { repoUrl: dir, tag: "v1.1.0" },
    });
    assert.equal(drifted.outcome.verdict, "warned");
    assert.match(drifted.outcome.disclosure, /update available: v1\.1\.0 newer than pinned v1\.0\.0/);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("a tagless source falls back to the record tag: diverged sha warns drift", () => {
    const root = makeLiveRoot();
    const { dir } = fixtureRepo("v1.0.0");
    const drifted = checkDriftOnce({ root, at: AT, updateSource: { repoUrl: dir } });
    assert.equal(drifted.outcome.verdict, "warned");
    assert.match(drifted.outcome.disclosure, /drift: live source diverged/);
  });

  it("an aligned source is the no-op (tag sha == record sha)", () => {
    const root = makeLiveRoot();
    const { dir, commit } = fixtureRepo("v1.0.0");
    writeRootRecord(root, { sha: commit, installedSha: commit });
    const aligned = checkDriftOnce({ root, at: AT, updateSource: { repoUrl: dir } });
    assert.equal(aligned.outcome.verdict, "no-op");
  });

  it("absent stays the manual-deploy no-op (unchanged)", () => {
    const root = makeLiveRoot();
    const drifted = checkDriftOnce({ root, at: AT });
    assert.equal(drifted.outcome.verdict, "no-op");
    assert.match(drifted.outcome.disclosure, /manual deploy is the only path/);
  });

  it("the setup startup check consumes the threaded source (drift warns)", async () => {
    const root = makeLiveRoot();
    const { dir } = fixtureRepo("v1.1.0");
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: true,
      updateSource: { repoUrl: dir, tag: "v1.1.0" },
    });
    const checked = lines
      .map((l) => JSON.parse(l) as { kind: string; data?: { verdict?: string; drift?: string | null } })
      .find((l) => l.kind === "update.startup.checked");
    assert.ok(checked !== undefined, "missing update.startup.checked");
    assert.equal(checked.data?.verdict, "warned");
  });
});

describe("dispatch-92j: the stage script names the no-op (never the bare empty string)", () => {
  it("library: restaging the installed pin is the empty-disclosure no-op (F6-Q2 contract)", () => {
    const root = makeLiveRoot();
    const built = mkdtempSync(join(tmpdir(), "dispatch-92j-built-"));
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
    assert.equal(activateStagedSlot({ root, at: AT, healthy: true }).status, "activated");
    const again = stageFromBuild({
      root,
      resolution: { tag: "v1.1.0", sha: SHA_B },
      buildCommit: SHA_B,
      builtSrcRoot: built,
      trigger: "user-commanded stage v1.1.0",
      at: AT,
    });
    assert.notEqual(again.status, "staged");
    if (again.status === "staged") throw new Error("unreachable");
    assert.equal(again.disclosure, "");
  });

  it("script: the restage exits non-zero with the diagnosable message", () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-92j-"));
    writeDepsTree(root, "v1.1.0");
    const { dir, commit } = fixtureRepo("v1.1.0");
    writeRootRecord(root, { tag: "v1.1.0", sha: commit, installedTag: "v1.1.0", installedSha: commit });
    const built = mkdtempSync(join(tmpdir(), "dispatch-92j-built-"));
    writeBuiltSrc(built, "v1.1.0");
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const r = spawnSync(
      process.execPath,
      [
        STAGE_SCRIPT,
        "--root",
        root,
        "--tag",
        "v1.1.0",
        "--repo",
        dir,
        "--built-src",
        built,
        "--build-commit",
        commit,
        "--dist",
        join(REPO, "dist"),
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(r.status, 0);
    assert.match(`${r.stdout}${r.stderr}`, /already reconciled to the pin/);
    assert.ok(!`${r.stdout}${r.stderr}`.match(/stage-update: \n?$/), "never the bare empty disclosure");
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
    assert.equal(readInstallRecordFile(resolveInstallRecordPath(root)).status, "ok");
  });
});
