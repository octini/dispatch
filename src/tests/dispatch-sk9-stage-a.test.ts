// dispatch-sk9 STAGE A: the install record, the SHA authority, and the
// git-tag resolution. Implementation + tests; no commit (Horowitz review
// follows).
//
// Authority: docs/features/platform-distribution.md (F6-PD-01/02/03) via
// .tgo/dispatch-sk9/digest.md. Kernel behavior (recordInstall, verifySha,
// checkDrift, bumpPin) is asserted through the wiring, never re-decided
// here. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BUMP_WIRING_POINT,
  GIT_TAG_CHANNEL,
  MANUAL_SOURCE,
  freshInstallRecord,
  fromFileRecord,
  readInstallRecordFile,
  resolveInstallRecordPath,
  toFileRecord,
  verifyDeploySha,
  writeInstallRecordFile,
} from "../v2/install-record.js";
import { MANUAL_DEPLOY_ONLY_REASON, parseLsRemoteTag, realGitRunner, resolveGitTag, type GitRunner } from "../v2/git-tag.js";
import { bumpPin, checkDrift, recordInstall, verifySha } from "../v2/self-update.js";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const STAMP = fileURLToPath(new URL("../../scripts/stamp-build-commit.mjs", import.meta.url));
const WRITER = fileURLToPath(new URL("../../scripts/write-install-record.mjs", import.meta.url));

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const AT = "2026-12-07T00:00:00.000Z";

function git(dir: string, args: string[]): { status: number | null; out: string } {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  return { status: r.status, out: String(r.stdout ?? "").trim() };
}

/** Temp git repo fixture: one commit + a lightweight tag + an annotated tag. */
function fixtureRepo(): { dir: string; commit: string } {
  const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-"));
  assert.equal(git(dir, ["init"]).status, 0);
  git(dir, ["config", "user.email", "stage-a@test"]);
  git(dir, ["config", "user.name", "stage-a"]);
  writeFileSync(join(dir, "file.txt"), "stage-a\n", "utf8");
  assert.equal(git(dir, ["add", "."]).status, 0);
  assert.equal(git(dir, ["commit", "-m", "one"]).status, 0);
  assert.equal(git(dir, ["tag", "v0.1.0"]).status, 0);
  assert.equal(git(dir, ["tag", "-a", "v0.2.0", "-m", "annotated"]).status, 0);
  const commit = git(dir, ["rev-parse", "HEAD"]).out;
  assert.match(commit, /^[0-9a-f]{40}$/);
  return { dir, commit };
}

describe("dispatch-sk9 STAGE A: the install-record schema + the file location", () => {
  it("resolves <root>/data/dispatch-install.json; the plugin option wins", () => {
    assert.equal(resolveInstallRecordPath("/live/root"), join("/live/root", "data", "dispatch-install.json"));
    assert.equal(resolveInstallRecordPath("/live/root", "/custom/record.json"), "/custom/record.json");
  });

  it("write/read round-trips the kernel shape + source/channel", () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-record-"));
    const path = resolveInstallRecordPath(root);
    const installed = recordInstall({ tag: "v0.1.0", claimedSha: SHA_A, observedSha: SHA_A, at: AT });
    assert.ok(!("verdict" in installed));
    if ("verdict" in installed) throw new Error("unreachable");
    const file = toFileRecord(installed.record, "https://example.test/dispatch.git", GIT_TAG_CHANNEL);
    writeInstallRecordFile(path, file);
    const read = readInstallRecordFile(path);
    assert.equal(read.status, "ok");
    if (read.status !== "ok") throw new Error("unreachable");
    assert.deepEqual(read.record, file);
    assert.equal(read.record.installedTag, "v0.1.0");
    assert.equal(read.record.installedSha, SHA_A);
    assert.equal(read.record.installedAt, AT);
    // The kernel shape survives the metadata strip.
    assert.deepEqual(fromFileRecord(read.record), installed.record);
  });

  it("missing file reads as missing (the startup-check absent-record posture)", () => {
    const read = readInstallRecordFile(join(mkdtempSync(join(tmpdir(), "dispatch-sk9-")), "nope.json"));
    assert.equal(read.status, "missing");
  });

  it("malformed records refuse: invalid JSON + schema violations", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-sk9-malformed-"));
    const badJson = join(dir, "bad.json");
    writeFileSync(badJson, "{not json", "utf8");
    const r1 = readInstallRecordFile(badJson);
    assert.equal(r1.status, "malformed");
    if (r1.status !== "malformed") throw new Error("unreachable");
    assert.match(r1.disclosure, /F6-PD-03/);

    const badShape = join(dir, "shape.json");
    writeFileSync(badShape, JSON.stringify({ tag: "v0.1.0" }), "utf8");
    const r2 = readInstallRecordFile(badShape);
    assert.equal(r2.status, "malformed");
    if (r2.status !== "malformed") throw new Error("unreachable");
    assert.match(r2.disclosure, /schema validation/);
  });

  it("freshInstallRecord stamps the build commit as the sole authority", () => {
    const file = freshInstallRecord({ tag: "v0.1.0", buildCommit: SHA_A, at: AT, source: MANUAL_SOURCE, channel: GIT_TAG_CHANNEL });
    assert.equal(file.installedSha, SHA_A);
    assert.equal(file.sha, SHA_A);
    assert.equal(file.source, MANUAL_SOURCE);
  });
});

describe("dispatch-sk9 STAGE A: the SHA authority (PD-03 wiring)", () => {
  it("verifySha: match proceeds, mismatch refuses (the kernel)", () => {
    assert.equal(verifySha(SHA_A, SHA_A), true);
    assert.equal(verifySha(SHA_A, SHA_B), false);
  });

  it("recordInstall: mismatch REFUSES at install (the kernel)", () => {
    const refused = recordInstall({ tag: "v0.1.0", claimedSha: SHA_A, observedSha: SHA_B, at: AT });
    assert.ok("verdict" in refused);
    if (!("verdict" in refused)) throw new Error("unreachable");
    assert.equal(refused.verdict, "refused");
    assert.match(refused.disclosure, /F6-PD-03/);
  });

  it("verifyDeploySha: BUILD-COMMIT match proceeds, mismatch REFUSES", () => {
    const ok = verifyDeploySha(SHA_A, SHA_A);
    assert.equal(ok.verdict, "no-op");
    const refused = verifyDeploySha(SHA_A, SHA_B);
    assert.equal(refused.verdict, "refused");
    assert.match(refused.disclosure, /F6-PD-03/);
  });

  it("checkDrift: live divergence WARNS, never blocks (PD-02 wiring)", () => {
    assert.equal(checkDrift(SHA_A, SHA_A).verdict, "no-op");
    const drifted = checkDrift(SHA_A, SHA_B);
    assert.equal(drifted.verdict, "warned");
    assert.match(drifted.disclosure, /F6-PD-02/);
  });

  it("bumpPin re-verifies: mismatch refuses; match advances the pin past installed (F6-B wiring recorded)", () => {
    assert.ok(BUMP_WIRING_POINT.length > 0 && BUMP_WIRING_POINT.includes("bumpPin"));
    const installed = recordInstall({ tag: "v0.1.0", claimedSha: SHA_A, observedSha: SHA_A, at: AT });
    if ("verdict" in installed) throw new Error("unreachable");
    const refused = bumpPin(installed.record, { newTag: "v0.2.0", claimedSha: SHA_A, observedSha: SHA_B, at: AT, userApproved: true });
    assert.ok("verdict" in refused);
    if (!("verdict" in refused)) throw new Error("unreachable");
    assert.equal(refused.verdict, "refused");
    const advanced = bumpPin(installed.record, { newTag: "v0.2.0", claimedSha: SHA_B, observedSha: SHA_B, at: AT, userApproved: true });
    assert.ok(!("verdict" in advanced));
    if ("verdict" in advanced) throw new Error("unreachable");
    assert.equal(advanced.record.tag, "v0.2.0");
    assert.equal(advanced.record.installedTag, "v0.1.0");
  });
});

describe("dispatch-sk9 STAGE A: the git-tag resolution (PD-01)", () => {
  it("absent source reads as the manual-deploy-only posture (recorded, never an error)", () => {
    const result = resolveGitTag(undefined, "v0.1.0");
    assert.equal(result.status, "manual-deploy-only");
    if (result.status !== "manual-deploy-only") throw new Error("unreachable");
    assert.equal(result.reason, MANUAL_DEPLOY_ONLY_REASON);
  });

  it("local fixture: the lightweight tag resolves to the commit SHA", () => {
    const { dir, commit } = fixtureRepo();
    const result = resolveGitTag({ repoUrl: dir }, "v0.1.0", realGitRunner);
    assert.equal(result.status, "resolved");
    if (result.status !== "resolved") throw new Error("unreachable");
    assert.deepEqual(result.resolution, { tag: "v0.1.0", sha: commit });
  });

  it("local fixture: the annotated tag resolves to the COMMIT SHA, never the tag-object SHA", () => {
    const { dir, commit } = fixtureRepo();
    const result = resolveGitTag({ repoUrl: dir }, "v0.2.0", realGitRunner);
    assert.equal(result.status, "resolved");
    if (result.status !== "resolved") throw new Error("unreachable");
    assert.equal(result.resolution.sha, commit);
    const tagObject = git(dir, ["rev-parse", "v0.2.0"]).out;
    assert.notEqual(result.resolution.sha, tagObject);
  });

  it("missing tag refuses with disclosure; unreachable source refuses", () => {
    const { dir } = fixtureRepo();
    const missing = resolveGitTag({ repoUrl: dir }, "v9.9.9", realGitRunner);
    assert.equal(missing.status, "refused");
    if (missing.status !== "refused") throw new Error("unreachable");
    assert.match(missing.disclosure, /not found/);
    const down = resolveGitTag({ repoUrl: join(dir, "does-not-exist") }, "v0.1.0", realGitRunner);
    assert.equal(down.status, "refused");
    if (down.status !== "refused") throw new Error("unreachable");
    assert.match(down.disclosure, /unreachable/);
  });

  it("the failing runner's stderr surfaces in the refusal disclosure (truncated)", () => {
    const failing: GitRunner = {
      lsRemote: () => ({ ok: false as const, out: "", detail: "fatal: could not read from remote repository" }),
    };
    const result = resolveGitTag({ repoUrl: "https://example.test/dispatch.git" }, "v0.1.0", failing);
    assert.equal(result.status, "refused");
    if (result.status !== "refused") throw new Error("unreachable");
    assert.match(result.disclosure, /could not read from remote repository/);
    const long: GitRunner = {
      lsRemote: () => ({ ok: false as const, out: "", detail: `xkele: ${"y".repeat(2000)}` }),
    };
    const capped = resolveGitTag({ repoUrl: "https://example.test/dispatch.git" }, "v0.1.0", long);
    assert.equal(capped.status, "refused");
    if (capped.status !== "refused") throw new Error("unreachable");
    assert.match(capped.disclosure, /xkele:/);
    assert.ok(capped.disclosure.length < 2000);
  });

  it("parseLsRemoteTag prefers the peeled commit line for annotated tags", () => {
    const out = `${"c".repeat(40)}\trefs/tags/v1\n${"d".repeat(40)}\trefs/tags/v1^{}\n`;
    assert.equal(parseLsRemoteTag(out, "v1"), "d".repeat(40));
    assert.equal(parseLsRemoteTag(`${"c".repeat(40)}\trefs/tags/v1\n`, "v1"), "c".repeat(40));
    assert.equal(parseLsRemoteTag("", "v1"), null);
  });
});

describe("dispatch-sk9 STAGE A: the BUILD-COMMIT stamp + the deploy record step", () => {
  it("the stamp script pins a SHA into a dist dir (the --commit seam)", () => {
    const dist = mkdtempSync(join(tmpdir(), "dispatch-sk9-stamp-"));
    const r = spawnSync(process.execPath, [STAMP, "--dist", dist, "--commit", SHA_A], { encoding: "utf8" });
    assert.equal(r.status, 0, String(r.stderr));
    assert.equal(readFileSync(join(dist, "BUILD-COMMIT"), "utf8").trim(), SHA_A);
  });

  it("the build stamps dist/BUILD-COMMIT with the checkout HEAD", () => {
    const stamped = join(REPO, "dist", "BUILD-COMMIT");
    assert.equal(existsSync(stamped), true, "npm run build must stamp dist/BUILD-COMMIT (dispatch-sk9 Stage A)");
    const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" });
    assert.equal(readFileSync(stamped, "utf8").trim(), String(head.stdout ?? "").trim());
  });

  it("the deploy step: fresh root writes, re-run verifies byte-identical, moved SHA REFUSES", () => {
    const root = mkdtempSync(join(tmpdir(), "dispatch-sk9-deploy-"));
    // The script loads the built kernel from the repo dist; the --build-commit
    // seam stands in for the deployed BUILD-COMMIT (stamped at build, covered above).
    const run = (sha: string): { status: number | null; out: string } => {
      const p = spawnSync(
        process.execPath,
        [WRITER, "--root", root, "--tag", "v0.1.0", "--dist", join(REPO, "dist"), "--build-commit", sha],
        { encoding: "utf8" },
      );
      return { status: p.status, out: `${p.stdout}${p.stderr}` };
    };
    const first = run(SHA_A);
    assert.equal(first.status, 0, first.out);
    assert.match(first.out, /install\.record\.wrote/);
    const recordPath = resolveInstallRecordPath(root);
    assert.equal(existsSync(recordPath), true);
    const before = readFileSync(recordPath, "utf8");
    const second = run(SHA_A);
    assert.equal(second.status, 0, second.out);
    assert.match(second.out, /install\.record\.verified/);
    assert.equal(readFileSync(recordPath, "utf8"), before);
    const moved = run(SHA_B);
    assert.equal(moved.status, 1);
    assert.match(moved.out, /does not match the recorded SHA/);
    assert.equal(readFileSync(recordPath, "utf8"), before);
  });
});
