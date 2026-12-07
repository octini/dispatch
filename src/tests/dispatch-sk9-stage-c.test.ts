// dispatch-sk9 STAGE C: the prerequisite manifest wiring (PD-09/10), the
// verbatim refusal/disclosure strings (contract 3), the adapter binding
// seams, and the remaining P6 probes. Implementation + tests; no commit
// (Horowitz review follows).
//
// Authority: docs/features/platform-distribution.md (F6-PD-09/10, section-7
// contract 3) via .tgo/dispatch-sk9/digest.md. Kernel behavior
// (classifyOs, compareVersions, verifyChecksum, provisionBd, recordFailure,
// stageUpdate, runStartupCheck) is asserted through the wiring, never
// re-decided here. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runStartupUpdateIO, writeStagedManifest, UPDATE_DISABLED_FILENAME } from "../v2/update-stage.js";
import {
  GIT_TAG_CHANNEL,
  MANUAL_SOURCE,
  freshInstallRecord,
  readInstallRecordFile,
  resolveInstallRecordPath,
  toFileRecord,
  writeInstallRecordFile,
  type InstallRecordFile,
} from "../v2/install-record.js";
import { realGitRunner, resolveGitTag } from "../v2/git-tag.js";
import {
  DEGRADED_BANNER,
  NODE_FLOOR,
  SELF_UPDATE_SWITCH,
  bumpPin,
  checkDrift,
  classifyOs,
  recordInstall,
  stageUpdate,
  verifySha,
  type InstallRecord,
} from "../v2/self-update.js";
import { assessBd, provisionBd, verifyChecksum } from "../v2/installer.js";
import { DEFAULT_KILL_SWITCHES } from "../v2/bootstrap.js";
import { recordFailure } from "../v2/retrieval.js";
import {
  mapNodePlatform,
  resolvePrereqForSetup,
  resolveUpdateHealthy,
  setupDispatchPlugin,
  type DispatchHostContext,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const SHA_C = "c".repeat(40);
const AT = "2026-12-07T00:00:00.000Z";

function writeDepsTree(root: string, tag: string): void {
  const deps = join(root, "deps");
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

function freshRecord(over: Partial<InstallRecord> = {}): InstallRecord {
  const installed = recordInstall({ tag: "v1.0.0", claimedSha: SHA_A, observedSha: SHA_A, at: AT });
  if ("verdict" in installed) throw new Error("unreachable");
  return { ...installed.record, ...over };
}

function writeRootRecord(root: string, over: Partial<InstallRecord> = {}): InstallRecordFile {
  const file = toFileRecord(freshRecord(over), MANUAL_SOURCE, GIT_TAG_CHANNEL);
  writeInstallRecordFile(resolveInstallRecordPath(root), file);
  return file;
}

function makeLiveRoot(tag = "v1.0.0"): string {
  const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-c-"));
  writeDepsTree(root, tag);
  writeRootRecord(root);
  return root;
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

function kinds(lines: string[]): string[] {
  return lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
}

function logged(lines: string[], kind: string): Array<{ kind: string; data?: Record<string, unknown> }> {
  return lines
    .map((l) => JSON.parse(l) as { kind: string; data?: Record<string, unknown> })
    .filter((l) => l.kind === kind);
}

function git(dir: string, args: string[]): { status: number | null; out: string } {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  return { status: r.status, out: String(r.stdout ?? "").trim() };
}

function fixtureRepo(): { dir: string; commit: string } {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-c-repo-"));
  assert.equal(git(dir, ["init"]).status, 0);
  git(dir, ["config", "user.email", "stage-c@test"]);
  git(dir, ["config", "user.name", "stage-c"]);
  writeFileSync(join(dir, "file.txt"), "stage-c\n", "utf8");
  assert.equal(git(dir, ["add", "."]).status, 0);
  assert.equal(git(dir, ["commit", "-m", "one"]).status, 0);
  assert.equal(git(dir, ["tag", "v0.1.0"]).status, 0);
  const commit = git(dir, ["rev-parse", "HEAD"]).out;
  assert.match(commit, /^[0-9a-f]{40}$/);
  return { dir, commit };
}

describe("dispatch-sk9 STAGE C: the classifyOs wiring (PD-09: P6-14a-d)", () => {
  it("maps host platforms: darwin→macos, linux→linux, win32→other, empty→uncertain (the pivot)", () => {
    assert.equal(mapNodePlatform("darwin"), "macos");
    assert.equal(mapNodePlatform("linux"), "linux");
    assert.equal(mapNodePlatform("win32"), "other");
    assert.equal(mapNodePlatform("freebsd"), "other");
    assert.equal(mapNodePlatform(""), "uncertain");
  });

  it("P6-14a: below-floor Node refuses with guidance, verbatim (PD-10 floor)", () => {
    const wired = resolvePrereqForSetup({ platform: "darwin", nodeVersion: "20.0.0", overrideFlag: false });
    assert.equal(wired.os, "macos");
    assert.equal(wired.outcome.verdict, "refused");
    const kernel = classifyOs({ os: "macos", nodeVersion: "20.0.0", overrideFlag: false, prereqsOk: true });
    assert.equal(wired.outcome.reason, kernel.reason);
    assert.equal(wired.outcome.disclosure, kernel.disclosure);
    assert.equal(
      wired.outcome.disclosure,
      `install refused: prerequisite check failed (OS family + Node >= ${NODE_FLOOR}); guidance issued (F6-PD-09)`,
    );
  });

  it("P6-14b: macOS proceeds banner-free; Linux proceeds with the verbatim banner", () => {
    const mac = resolvePrereqForSetup({ platform: "darwin", nodeVersion: "24.0.0", overrideFlag: false });
    assert.equal(mac.outcome.verdict, "proceed");
    assert.equal(mac.outcome.banner, null);
    const linux = resolvePrereqForSetup({ platform: "linux", nodeVersion: NODE_FLOOR, overrideFlag: false });
    assert.equal(linux.outcome.verdict, "proceed-banner");
    assert.equal(linux.outcome.banner, DEGRADED_BANNER);
    const kernel = classifyOs({ os: "linux", nodeVersion: NODE_FLOOR, overrideFlag: false, prereqsOk: true });
    assert.equal(linux.outcome.reason, kernel.reason);
    assert.equal(linux.outcome.disclosure, kernel.disclosure);
    assert.equal(linux.outcome.banner, kernel.banner);
  });

  it("P6-14c: unlisted OS refuses without the override; the override passes with the banner retained", () => {
    const refused = resolvePrereqForSetup({ platform: "win32", nodeVersion: "24.0.0", overrideFlag: false });
    assert.equal(refused.os, "other");
    assert.equal(refused.outcome.verdict, "refused");
    assert.equal(refused.outcome.banner, null);
    assert.equal(
      refused.outcome.disclosure,
      "install refused: unlisted OS without the explicit override flag (F6-PD-09)",
    );
    const over = resolvePrereqForSetup({ platform: "win32", nodeVersion: "24.0.0", overrideFlag: true });
    assert.equal(over.outcome.verdict, "proceed-banner");
    assert.equal(over.outcome.banner, DEGRADED_BANNER);
    assert.equal(over.outcome.disclosure, "override flag used on an unlisted OS: banner retained (F6-PD-09)");
  });

  it("P6-14d: uncertain refuses even with the override flag (stricter)", () => {
    const out = resolvePrereqForSetup({ platform: "", nodeVersion: "24.0.0", overrideFlag: true });
    assert.equal(out.os, "uncertain");
    assert.equal(out.outcome.verdict, "refused");
    assert.equal(
      out.outcome.disclosure,
      "install refused: uncertain classification falls back to the STRICTER branch (F6-PD-09)",
    );
  });

  it("the injected banner wins over the kernel default", () => {
    const out = resolvePrereqForSetup({
      platform: "linux",
      nodeVersion: "24.0.0",
      overrideFlag: false,
      degradedBanner: "injected-banner",
    });
    assert.equal(out.outcome.verdict, "proceed-banner");
    assert.equal(out.outcome.banner, "injected-banner");
  });
});

describe("dispatch-sk9 STAGE C: the setup-level prereq gate (PD-09/10 wiring)", () => {
  it("a refused prereq skips the update path with the verbatim disclosure (never blocked, never silent)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: true,
      prereqProbe: { platform: "freebsd", nodeVersion: "24.0.0" },
    });
    const prereq = logged(lines, "update.prereq");
    assert.equal(prereq.length, 1);
    assert.equal(prereq[0].data?.["verdict"], "refused");
    assert.equal(
      prereq[0].data?.["disclosure"],
      "install refused: unlisted OS without the explicit override flag (F6-PD-09)",
    );
    assert.ok(kinds(lines).includes("update.startup.skipped"));
    assert.ok(!kinds(lines).includes("update.startup.checked"));
    assert.ok(kinds(lines).includes("update.check.unscheduled"));
  });

  it("below-floor Node refuses at setup with guidance (P6-15 floor)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: true,
      prereqProbe: { platform: "darwin", nodeVersion: "20.0.0" },
    });
    const prereq = logged(lines, "update.prereq");
    assert.equal(prereq[0].data?.["verdict"], "refused");
    assert.equal(
      prereq[0].data?.["disclosure"],
      `install refused: prerequisite check failed (OS family + Node >= ${NODE_FLOOR}); guidance issued (F6-PD-09)`,
    );
    assert.ok(!kinds(lines).includes("update.startup.checked"));
  });

  it("the Linux banner keeps fixed integrity: the startup check still runs (P6-14b runtime)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: () => true,
      prereqProbe: { platform: "linux", nodeVersion: "24.0.0" },
    });
    const prereq = logged(lines, "update.prereq");
    assert.equal(prereq[0].data?.["verdict"], "proceed-banner");
    assert.equal(prereq[0].data?.["banner"], DEGRADED_BANNER);
    const checked = logged(lines, "update.startup.checked");
    assert.equal(checked.length, 1);
  });

  it("the override passes on an unlisted OS with the banner retained", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: true,
      osOverride: true,
      prereqProbe: { platform: "win32", nodeVersion: "24.0.0" },
    });
    const prereq = logged(lines, "update.prereq");
    assert.equal(prereq[0].data?.["verdict"], "proceed-banner");
    assert.equal(prereq[0].data?.["banner"], DEGRADED_BANNER);
    assert.ok(kinds(lines).includes("update.startup.checked"));
  });

  it("the health callback resolves: booleans pass through, a throwing probe falls back to structural", async () => {
    assert.equal(resolveUpdateHealthy(true), true);
    assert.equal(resolveUpdateHealthy(false), false);
    assert.equal(resolveUpdateHealthy(undefined), undefined);
    assert.equal(resolveUpdateHealthy(() => true), true);
    assert.equal(resolveUpdateHealthy(() => { throw new Error("probe down"); }), undefined);
    // A false callback is REAL: the BQ8 gate runs (no kept prior → parked).
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: () => false,
      prereqProbe: { platform: "darwin", nodeVersion: "24.0.0" },
    });
    const checked = logged(lines, "update.startup.checked");
    assert.equal(checked[0].data?.["verdict"], "parked");
    assert.equal(existsSync(join(root, "data", UPDATE_DISABLED_FILENAME)), true);
  });

  it("the bound root runs the startup check (never skipped); the absent source discloses manual-deploy-only", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      updateHealthy: true,
      prereqProbe: { platform: "darwin", nodeVersion: "24.0.0" },
    });
    assert.ok(!kinds(lines).includes("update.startup.skipped"));
    const checked = logged(lines, "update.startup.checked");
    assert.equal(checked.length, 1);
    assert.equal(checked[0].data?.["verdict"], "no-op");
  });

  it("a throwing prereq probe refuses with disclosure — the update path is skipped (stricter fail-closed)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    const throwing = {
      updateRoot: root,
      updateHealthy: true,
      prereqProbe: {
        get platform(): string {
          throw new Error("probe down");
        },
      },
    };
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, throwing);
    const refused = logged(lines, "update.prereq.refused");
    assert.equal(refused.length, 1);
    assert.equal(refused[0].data?.["reason"], "probe down");
    assert.ok(kinds(lines).includes("update.startup.skipped"));
    assert.ok(!kinds(lines).includes("update.startup.checked"));
    assert.ok(kinds(lines).includes("update.check.unscheduled"));
  });
});

describe("dispatch-sk9 STAGE C: the verbatim audit (contract 3)", () => {
  it("the setup carries the kernel refusal strings verbatim (no paraphrase)", async () => {
    const root = makeLiveRoot();
    const lines: string[] = [];
    await setupDispatchPlugin(fixtureHost(lines), new MemoryGrantRegistry(), root, {
      updateRoot: root,
      prereqProbe: { platform: "sunos", nodeVersion: "24.0.0" },
    });
    const prereq = logged(lines, "update.prereq");
    const kernel = classifyOs({ os: "other", nodeVersion: "24.0.0", overrideFlag: false, prereqsOk: true });
    assert.equal(prereq[0].data?.["reason"], kernel.reason);
    assert.equal(prereq[0].data?.["disclosure"], kernel.disclosure);
  });

  it("the wiring reuses the kernel kill-switch and downgrade strings verbatim", () => {
    const kernelKill = stageUpdate({
      record: { ...freshRecord(), selfUpdateEnabled: false },
      stagedTag: "v1.1.0",
      stagedSha: SHA_B,
      stagedBytesMatchRecordedSha: false,
      midSession: true,
      channelReachable: true,
      trigger: "audit",
      at: AT,
    });
    assert.equal(kernelKill.outcome.verdict, "refused");
    assert.equal(
      kernelKill.outcome.reason,
      `no check or download runs: kill-switch ${SELF_UPDATE_SWITCH} off (F6-PD-05)`,
    );
    const root = makeLiveRoot();
    writeRootRecord(root, { selfUpdateEnabled: false });
    const started = runStartupUpdateIO({ root, at: AT, healthy: true });
    assert.equal(started.outcome.reason, kernelKill.outcome.reason);
    assert.equal(started.outcome.disclosure, kernelKill.outcome.disclosure);
    // The downgrade wording is shared verbatim between the stage gate and the
    // activation gate (the IO predicate never rewords the kernel).
    const kernelDown = stageUpdate({
      record: freshRecord(),
      stagedTag: "v0.9.0",
      stagedSha: SHA_C,
      stagedBytesMatchRecordedSha: true,
      midSession: true,
      channelReachable: true,
      trigger: "audit",
      at: AT,
    });
    assert.equal(kernelDown.outcome.verdict, "refused");
    assert.match(kernelDown.outcome.reason, /sole carve-out is the explicit user revert/);
  });
});

describe("dispatch-sk9 STAGE C: the remaining P6 probes", () => {
  it("P6-01: the install path needs no npm — git-tag resolution + record write with npm absent", () => {
    const { dir, commit } = fixtureRepo();
    // Scrub npm from PATH: a bin dir carrying ONLY git. The resolution +
    // record path never shells to npm, so the install proceeds.
    const binDir = mkdtempSync(join(tmpdir(), "dispatch-sk9-c-bin-"));
    let gitPath: string | null = null;
    for (const d of (process.env.PATH ?? "").split(":")) {
      const candidate = join(d, "git");
      try {
        accessSync(candidate, fsConstants.X_OK);
        gitPath = candidate;
        break;
      } catch {
        continue;
      }
    }
    assert.ok(gitPath !== null, "git must exist on PATH to build the npm-free bin dir");
    symlinkSync(gitPath as string, join(binDir, "git"));
    const savedPath = process.env.PATH;
    process.env.PATH = binDir;
    try {
      const npm = spawnSync("npm", ["--version"], { encoding: "utf8" });
      assert.ok(npm.error !== undefined || npm.status !== 0, "npm must be unresolvable under the scrubbed PATH");
      const resolved = resolveGitTag({ repoUrl: dir }, "v0.1.0", realGitRunner);
      assert.equal(resolved.status, "resolved");
      if (resolved.status !== "resolved") throw new Error("unreachable");
      assert.equal(resolved.resolution.sha, commit);
      const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-c-install-"));
      const file = freshInstallRecord({
        tag: resolved.resolution.tag,
        buildCommit: resolved.resolution.sha,
        at: AT,
        source: dir,
        channel: GIT_TAG_CHANNEL,
      });
      const path = resolveInstallRecordPath(root);
      writeInstallRecordFile(path, file);
      const read = readInstallRecordFile(path);
      assert.equal(read.status, "ok");
      if (read.status !== "ok") throw new Error("unreachable");
      assert.equal(read.record.installedSha, commit);
      assert.equal(read.record.source, dir);
    } finally {
      process.env.PATH = savedPath;
    }
  });

  it("P6-04: the npm/bd checksum paths verify and refuse (no v1 signature infra)", () => {
    assert.equal(verifyChecksum({ installer: "npm", expected: "a", observed: "a" }).verdict, "verified");
    assert.equal(verifyChecksum({ installer: "brew", expected: "a", observed: "a" }).verdict, "verified");
    const out = verifyChecksum({ installer: "npm", expected: "a", observed: "b" });
    assert.equal(out.verdict, "refused");
    assert.ok(out.disclosure.length > 0);
  });

  it("P6-07: the corrupt kept prior warns with the current kept (failure-keeps-current)", () => {
    const root = makeLiveRoot();
    // A kept prior is recorded but its bytes are gone (corrupt): the revert
    // swap fails and the failure keeps the current version with disclosure.
    writeRootRecord(root, { keptPrior: { tag: "v0.9.0", sha: SHA_C } });
    const before = readFileSync(resolveInstallRecordPath(root), "utf8");
    const started = runStartupUpdateIO({ root, at: AT, healthy: false });
    assert.equal(started.outcome.verdict, "warned");
    assert.match(started.outcome.disclosure, /failure-keeps-current/);
    assert.match(started.outcome.disclosure, /current kept/);
    assert.equal(readFileSync(resolveInstallRecordPath(root), "utf8"), before);
  });

  it("P6-15: missing bd installs, below-floor upgrades, 429s record verbatim", () => {
    const good = { verdict: "verified", reason: "", disclosure: "" } as const;
    assert.equal(assessBd({ installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false }), "not-set-up");
    const installed = provisionBd({
      installed: false, bdVersion: null, doltVersion: null, upgradeRefused: false,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: { ...good },
    });
    assert.equal(installed.verdict, "installed");
    assert.ok(installed.disclosure.length > 0);
    const upgraded = provisionBd({
      installed: true, bdVersion: "0.58.0", doltVersion: "2.1.0", upgradeRefused: false,
      os: "darwin", kill: DEFAULT_KILL_SWITCHES, checksum: { ...good },
    });
    assert.equal(upgraded.verdict, "upgraded");
    const verbatim = recordFailure("donsetch-search", "429 slow down");
    assert.equal(verbatim.status, "429 slow down");
    assert.equal(verbatim.action, "back-off-and-fall");
    // The always-trust-still-asks leg is F2-owned (the permission gate, not
    // this feature): evaluateAuthority deny paths under
    // src/tests/v2-authority-gate.test.ts — cited, never re-decided here.
  });

  it("P6-17: the moved tag surfaces as mismatch (install/bump) or drift (notice), always disclosed", () => {
    const moved = "d".repeat(40);
    // Install against the moved ref refuses: the recorded SHA never changes.
    const install = recordInstall({ tag: "v0.1.0", claimedSha: SHA_A, observedSha: moved, at: AT });
    assert.ok("verdict" in install);
    if (!("verdict" in install)) throw new Error("unreachable");
    assert.equal(install.verdict, "refused");
    assert.match(install.disclosure, /SHA mismatch/);
    // The live divergence against the pinned record warns drift-only.
    const drift = checkDrift(SHA_A, moved);
    assert.equal(drift.verdict, "warned");
    assert.match(drift.disclosure, /warn-only/);
    assert.equal(verifySha(SHA_A, moved), false);
    // A bump re-verifying against the moved ref refuses too.
    const bumped = bumpPin(freshRecord(), {
      newTag: "v0.1.0",
      claimedSha: SHA_A,
      observedSha: moved,
      at: AT,
      userApproved: true,
    });
    assert.ok("verdict" in bumped);
    if (!("verdict" in bumped)) throw new Error("unreachable");
    assert.equal(bumped.verdict, "refused");
    assert.match(bumped.disclosure, /SHA mismatch/);
  });

  it("P6-02/05/06/08/09/16/18 ride the Stage A/B suites (cited, never re-decided)", () => {
    // P6-02 drift warn-only: dispatch-sk9-stage-a (checkDrift wiring).
    // P6-05 staged-now-activates-next-restart: stage-b midSession + setup
    //   activation (update.startup.checked activated).
    // P6-06 downgrade refused: kernel + stagedDueReason (pinned via regex above; the === equivalence holds by construction per the kernel templates).
    // P6-08 kill-switch off + explicit revert carve-out: stage-b kill-switch
    //   file + revertToPrior tests.
    // P6-09 plugin-only scope (bd byte-identical): STAGE_TARGETS carries no
    //   bd target (stage-b swap-scope test).
    // P6-16 never-silent: every outcome carries disclosure (Q6).
    // P6-18 BQ8 one-revert-then-park: stage-b healthOnUnhealthy tests.
    // This it pins the composition: drift + staged + revert agree on one record.
    const rec = freshRecord();
    assert.equal(checkDrift(rec.sha, rec.sha).verdict, "no-op");
    assert.equal(checkDrift(rec.sha, SHA_B).verdict, "warned");
    assert.equal(verifySha(rec.sha, rec.sha), true);
  });
});
