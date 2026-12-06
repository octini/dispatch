// STAGE-A vault service battery: the I/O layer around the pure kernel.
//
// Authority: F11-DM-01/04/05/07/10 + .tgo/dispatch-f11/digest.md.
// Temp-dir fixture: the project vault in a temp git repo, the machine vault
// in a temp dir (machineDir passed explicitly — never the real home dir).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createRecallMirror,
  dbRecordRefusal,
  defaultMachineDir,
  deleteEntry,
  ensureVaultLayout,
  listEntries,
  projectVaultRoot,
  promoteEntry,
  readEntry,
  readLog,
  recallEntries,
  recallIndexRead,
  recallIndexWrite,
  recordFile,
  resolveVaultRoot,
  stageEntry,
  supersedeEntry,
  userDirectWriteEntry,
  type VaultDeps,
  type VaultGit,
  type VaultPaths,
} from "../v2/memory-vault.js";

const STAMP = "project=acme scope=work seat=seeker task=bd-1 status=staged";

function hasGit(): boolean {
  try {
    return spawnSync("git", ["--version"], { encoding: "utf-8", timeout: 10000 }).status === 0;
  } catch {
    return false;
  }
}

function fixture(): { base: string; paths: VaultPaths } {
  const base = mkdtempSync(join(tmpdir(), "dispatch-vault-"));
  const projectDir = join(base, "proj");
  const machineDir = join(base, "machine");
  try {
    spawnSync("git", ["init"], { cwd: base, encoding: "utf-8", timeout: 15000 });
  } catch {
    // Best-effort: the project vault is file-only either way.
  }
  return { base, paths: { projectDir, machineDir } };
}

/** Deterministic git seam (records calls; never touches the real git). */
function fakeGit(commits: Array<{ root: string; message: string }>, inits: string[]): VaultGit {
  return {
    init(root: string): boolean {
      inits.push(root);
      mkdirSync(join(root, ".git"), { recursive: true });
      return true;
    },
    commit(root: string, message: string): { committed: boolean } {
      commits.push({ root, message });
      return { committed: true };
    },
  };
}

function depsWithFakeGit(extra: Partial<VaultDeps> = {}): { deps: VaultDeps; disclosed: string[]; commits: Array<{ root: string; message: string }>; inits: string[] } {
  const disclosed: string[] = [];
  const commits: Array<{ root: string; message: string }> = [];
  const inits: string[] = [];
  const deps: VaultDeps = {
    disclose: (line: string): void => void disclosed.push(line),
    git: fakeGit(commits, inits),
    now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString(),
    ...extra,
  };
  return { deps, disclosed, commits, inits };
}

/** Plant a contract-failing staged entry directly (simulates a legacy or
 * corrupted staged record the verifier may delete in-window). */
function plantFailingStaged(root: string, id: string, now: string): void {
  ensureVaultLayout(root);
  writeFileSync(
    join(root, "raw", `${id}.json`),
    `${JSON.stringify({ id, content: "failing entry", sourceLink: "", scopeStamp: "", status: "staged", stagedAt: now })}\n`,
    "utf-8",
  );
  writeFileSync(
    join(root, "index", `${id}.json`),
    `${JSON.stringify({ id, vault: "project", status: "staged", sourceLink: "", scopeStamp: "", stagedAt: now, updatedAt: now })}\n`,
    "utf-8",
  );
}

describe("VAULT STAGE-A: layout creation + machine lazy-init disclosure", () => {
  it("init creates raw/wiki/index/log under the project vault root", () => {
    const { paths } = fixture();
    const root = projectVaultRoot(paths.projectDir);
    const { created } = ensureVaultLayout(root);
    assert.equal(created, true);
    for (const dir of ["raw", "wiki", "index", "log"]) {
      assert.equal(existsSync(join(root, dir)), true, `missing ${dir}`);
    }
    assert.equal(ensureVaultLayout(root).created, false);
  });

  it("machine first write lazy-inits with disclosure; second write stays silent", () => {
    const { paths } = fixture();
    const { deps, disclosed, inits } = depsWithFakeGit();
    const first = stageEntry(paths, "machine", { id: "m1", content: "machine note", sourceLink: "plan.md#m", scopeStamp: STAMP }, deps);
    assert.match(first.disclosure ?? "", /memory\.vault\.initialized/);
    assert.ok(disclosed.some((l) => l.includes("memory.vault.initialized")));
    assert.equal(inits.length, 1);
    const before = disclosed.length;
    stageEntry(paths, "machine", { id: "m2", content: "second note", sourceLink: "plan.md#m", scopeStamp: STAMP }, deps);
    assert.equal(disclosed.length, before);
    assert.equal(inits.length, 1);
  });

  it("XDG_DATA_HOME is honored for the machine default", () => {
    assert.equal(defaultMachineDir({ XDG_DATA_HOME: "/xdg" }), join("/xdg", "dispatch", "memory-vault"));
    assert.match(defaultMachineDir({}), /dispatch\/memory-vault$/);
  });
});

describe("VAULT STAGE-A: stage round-trip (contract pass + refusal)", () => {
  it("contract pass writes raw + index + log with status staged", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    const out = stageEntry(paths, "project", { id: "e1", content: "luna pins the exa primary", sourceLink: "plan.md#r", scopeStamp: STAMP }, deps);
    assert.equal(out.status, "staged");
    assert.equal(out.file, recordFile(paths, "project", "e1"));
    const { raw, index } = readEntry(paths, "project", "e1");
    assert.equal(raw.content, "luna pins the exa primary");
    assert.equal(raw.sourceLink, "plan.md#r");
    assert.equal(raw.scopeStamp, STAMP);
    assert.equal(index.status, "staged");
    assert.ok(readLog(resolveVaultRoot(paths, "project")).some((l) => l.op === "stage" && l.id === "e1"));
  });

  it("contract fail refuses with admission-blocked and writes nothing", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    assert.throws(
      () => stageEntry(paths, "project", { id: "bad", content: "no link", sourceLink: null, scopeStamp: STAMP }, deps),
      /admission blocked: .*no link, no staging/,
    );
    assert.throws(
      () => stageEntry(paths, "project", { id: "bad2", content: "no stamp", sourceLink: "plan.md#x", scopeStamp: "" }, deps),
      /admission blocked: .*scope stamp required/,
    );
    assert.equal(existsSync(recordFile(paths, "project", "bad")), false);
    assert.equal(existsSync(recordFile(paths, "project", "bad2")), false);
    assert.equal(existsSync(resolveVaultRoot(paths, "project")), false);
  });

  it("path-traversal ids refused before any write", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    assert.throws(
      () => stageEntry(paths, "project", { id: "../evil", content: "x", sourceLink: "s", scopeStamp: STAMP }, deps),
      /invalid entry id/,
    );
  });
});

describe("VAULT STAGE-A: promote / supersede / user-direct round-trips", () => {
  it("promote transitions index + log, records the compile trigger, never rewrites raw", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "e1", content: "promote me", sourceLink: "plan.md#p", scopeStamp: STAMP }, deps);
    const before = readFileSync(recordFile(paths, "project", "e1"), "utf-8");
    const out = promoteEntry(paths, "project", "e1", "verifier", deps);
    assert.deepEqual(out, { id: "e1", vault: "project", status: "promoted", compileTrigger: "promotion" });
    assert.equal(readEntry(paths, "project", "e1").index.status, "promoted");
    assert.equal(readFileSync(recordFile(paths, "project", "e1"), "utf-8"), before);
    const log = readLog(resolveVaultRoot(paths, "project"));
    assert.ok(log.some((l) => l.op === "promote" && /compile trigger: promotion/.test(l.detail ?? "")));
  });

  it("supersede stages the new entry, links the old chain, keeps the old raw", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "old", content: "old claim", sourceLink: "plan.md#o", scopeStamp: STAMP }, deps);
    const oldRaw = readFileSync(recordFile(paths, "project", "old"), "utf-8");
    const out = supersedeEntry(
      paths,
      { oldKind: "project", oldId: "old", newKind: "project", entry: { id: "new", content: "corrected claim", sourceLink: "plan.md#n", scopeStamp: STAMP } },
      deps,
    );
    assert.deepEqual(out, { oldId: "old", newId: "new", vault: "project", compileTrigger: "supersede" });
    const oldIndex = readEntry(paths, "project", "old").index;
    assert.equal(oldIndex.status, "superseded");
    assert.equal(oldIndex.supersededBy, "new");
    assert.equal(readFileSync(recordFile(paths, "project", "old"), "utf-8"), oldRaw);
    const fresh = readEntry(paths, "project", "new");
    assert.equal(fresh.index.status, "staged");
    assert.equal(fresh.index.supersedes, "old");
    const log = readLog(resolveVaultRoot(paths, "project"));
    assert.ok(log.some((l) => l.op === "supersede" && l.id === "old" && /superseded by new/.test(l.detail ?? "")));
  });

  it("user direct write promotes with no gate (links optional)", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    const out = userDirectWriteEntry(paths, "project", { id: "u1", content: "user note", sourceLink: null, scopeStamp: null }, deps);
    assert.deepEqual(out, { id: "u1", vault: "project", status: "promoted", compileTrigger: "user-request" });
    assert.equal(readEntry(paths, "project", "u1").index.status, "promoted");
  });

  it("worthless entries tombstone: raw gone, tombstone in index + log", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "junk", content: "junk junk", sourceLink: "plan.md#j", scopeStamp: STAMP }, deps);
    const out = deleteEntry(paths, "project", "junk", "user", { worthless: true, reason: "duplicate junk" }, deps);
    assert.equal(out.deleted, true);
    assert.equal(existsSync(recordFile(paths, "project", "junk")), false);
    assert.throws(() => readEntry(paths, "project", "junk"), /no vault file/);
    const log = readLog(resolveVaultRoot(paths, "project"));
    assert.ok(log.some((l) => l.op === "tombstone" && l.id === "junk" && /duplicate junk/.test(l.detail ?? "")));
  });
});

describe("VAULT STAGE-A: deletion authority matrix (F11-DM-05)", () => {
  it("user hard-deletes a promoted entry", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "e1", content: "c", sourceLink: "s", scopeStamp: STAMP }, deps);
    promoteEntry(paths, "project", "e1", "user", deps);
    assert.deepEqual(deleteEntry(paths, "project", "e1", "user", {}, deps), { deleted: true, tombstone: false });
    assert.equal(existsSync(recordFile(paths, "project", "e1")), false);
  });

  it("verifier hard-delete of a promoted entry refused; files intact", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "e1", content: "c", sourceLink: "s", scopeStamp: STAMP }, deps);
    promoteEntry(paths, "project", "e1", "user", deps);
    const out = deleteEntry(paths, "project", "e1", "verifier", {}, deps);
    assert.equal(out.deleted, false);
    assert.match("refused" in out ? out.refused : "", /verifier supersedes or flags/);
    assert.equal(readEntry(paths, "project", "e1").index.status, "promoted");
  });

  it("verifier deletes a contract-failing staged entry in-window", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    const root = resolveVaultRoot(paths, "project");
    plantFailingStaged(root, "failing", new Date("2026-12-06T00:00:00.000Z").toISOString());
    assert.deepEqual(deleteEntry(paths, "project", "failing", "verifier", {}, deps), { deleted: true, tombstone: false });
    assert.equal(existsSync(join(root, "raw", "failing.json")), false);
  });

  it("verifier delete of a contract-passing staged entry refused", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "e1", content: "c", sourceLink: "s", scopeStamp: STAMP }, deps);
    const out = deleteEntry(paths, "project", "e1", "verifier", {}, deps);
    assert.equal(out.deleted, false);
    assert.match("refused" in out ? out.refused : "", /never-renewing/);
    assert.equal(readEntry(paths, "project", "e1").index.status, "staged");
  });

  it("worthless tombstones with reason under either actor", () => {
    for (const actor of ["user", "verifier"] as const) {
      const { paths } = fixture();
      const { deps } = depsWithFakeGit();
      stageEntry(paths, "project", { id: "w", content: "malware-shaped", sourceLink: "s", scopeStamp: STAMP }, deps);
      const out = deleteEntry(paths, "project", "w", actor, { worthless: true, reason: "malware-shaped" }, deps);
      assert.equal(out.deleted, true);
      assert.equal("tombstone" in out && out.tombstone, true);
      assert.equal(existsSync(recordFile(paths, "project", "w")), false);
      assert.match(readLog(resolveVaultRoot(paths, "project")).find((l) => l.op === "tombstone")?.detail ?? "", /malware-shaped/);
    }
  });

  it("tombstone without a reason refused before any write", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "w", content: "junk", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.throws(() => deleteEntry(paths, "project", "w", "user", { worthless: true }, deps), /tombstone reason required/);
    assert.equal(readEntry(paths, "project", "w").index.status, "staged");
  });
});

describe("VAULT STAGE-A: git split (machine auto-commit / project file-only)", () => {
  it("machine write auto-commits with the session-bootstrap spawnSync shape", () => {
    const { deps, commits } = depsWithFakeGit();
    const { paths } = fixture();
    stageEntry(paths, "machine", { id: "m1", content: "machine note", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.ok(commits.some((c) => c.message === "memory: stage m1"));
    promoteEntry(paths, "machine", "m1", "verifier", deps);
    assert.ok(commits.some((c) => c.message === "memory: promote m1"));
  });

  it("REAL git: the machine vault holds a commit after write", () => {
    if (!hasGit()) return;
    const { paths } = fixture();
    const disclosed: string[] = [];
    stageEntry(paths, "machine", { id: "git1", content: "durable note", sourceLink: "s", scopeStamp: STAMP }, { disclose: (l: string): void => void disclosed.push(l) });
    const root = resolveVaultRoot(paths, "machine");
    assert.equal(existsSync(join(root, ".git")), true);
    const log = spawnSync("git", ["-C", root, "log", "--format=%s"], { encoding: "utf-8", timeout: 15000 });
    assert.equal(log.status, 0);
    assert.match(String(log.stdout ?? ""), /memory: stage git1/);
    assert.ok(!disclosed.some((l) => l.includes("memory.vault.commit-failed")));
  });

  it("commit failure discloses memory.vault.commit-failed without rolling back", () => {
    const { paths } = fixture();
    const disclosed: string[] = [];
    const deps: VaultDeps = {
      disclose: (line: string): void => void disclosed.push(line),
      git: { init: (): boolean => true, commit: (): { committed: boolean } => ({ committed: false }) },
      now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString(),
    };
    const out = stageEntry(paths, "machine", { id: "m1", content: "kept note", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.equal(out.status, "staged");
    assert.ok(disclosed.some((l) => l.includes("memory.vault.commit-failed") && l.includes("memory: stage m1")));
    assert.equal(readEntry(paths, "machine", "m1").raw.content, "kept note");
  });

  it("project vault is file-only: no git op ever runs", () => {
    const { paths } = fixture();
    const throwing: VaultGit = {
      init: (): boolean => {
        throw new Error("project must be file-only (init called)");
      },
      commit: (): { committed: boolean } => {
        throw new Error("project must be file-only (commit called)");
      },
    };
    const deps: VaultDeps = { git: throwing, now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString() };
    stageEntry(paths, "project", { id: "p1", content: "project note", sourceLink: "s", scopeStamp: STAMP }, deps);
    promoteEntry(paths, "project", "p1", "user", deps);
    assert.equal(existsSync(join(resolveVaultRoot(paths, "project"), ".git")), false);
  });
});

describe("VAULT STAGE-A: DB-never-record (F11-DM-01)", () => {
  it("a KV mirror write never satisfies a record read", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    const mirror = createRecallMirror();
    recallIndexWrite(mirror, { id: "ghost", content: "mirror only", sources: ["s"] });
    assert.deepEqual(recallIndexRead(mirror, "ghost")?.content, "mirror only");
    assert.throws(() => readEntry(paths, "project", "ghost"), /no vault file/);
    assert.match(dbRecordRefusal().refused, /recall only/);
  });

  it("record reads resolve to the file even when the mirror diverges", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "e1", content: "file truth", sourceLink: "plan.md#t", scopeStamp: STAMP }, deps);
    const mirror = createRecallMirror();
    recallIndexWrite(mirror, { id: "e1", content: "mirror lie", sources: ["elsewhere"] });
    assert.equal(readEntry(paths, "project", "e1").raw.content, "file truth");
  });
});

describe("VAULT STAGE-A: recall with citations + one-home + both-vault (F11-DM-07/10)", () => {
  it("recall surfaces stored source links alongside content", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "r1", content: "exa is the zero-paid primary", sourceLink: "plan.md#retrieval", scopeStamp: STAMP }, deps);
    stageEntry(paths, "project", { id: "r2", content: "donsetch keeps crawl and pdf", sourceLink: "decisions.md#retrieval", scopeStamp: STAMP }, deps);
    const hits = recallEntries(paths, "EXA", "project");
    assert.equal(hits.length, 1);
    assert.equal(hits[0]?.id, "r1");
    assert.deepEqual(hits[0]?.sources, ["plan.md#retrieval"]);
    assert.deepEqual(recallEntries(paths, "absent-query", "project"), []);
  });

  it("both vaults recallable with one query; kind scopes each side", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "p1", content: "project recallable alpha", sourceLink: "s", scopeStamp: STAMP }, deps);
    stageEntry(paths, "machine", { id: "m1", content: "machine recallable beta", sourceLink: "s", scopeStamp: STAMP }, deps);
    const both = recallEntries(paths, "recallable");
    assert.deepEqual(both.map((h) => h.id).sort(), ["m1", "p1"]);
    assert.equal(recallEntries(paths, "recallable", "project").length, 1);
    assert.equal(recallEntries(paths, "recallable", "machine").length, 1);
  });

  it("tombstoned entries never recall (content gone)", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "gone", content: "recallable then junk", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.equal(recallEntries(paths, "recallable", "project").length, 1);
    deleteEntry(paths, "project", "gone", "user", { worthless: true, reason: "junk" }, deps);
    assert.deepEqual(recallEntries(paths, "recallable", "project"), []);
  });

  it("cross-repo supersede throws; both sides untouched", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "old", content: "old claim", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.throws(
      () =>
        supersedeEntry(
          paths,
          { oldKind: "project", oldId: "old", newKind: "machine", entry: { id: "new", content: "moved", sourceLink: "s", scopeStamp: STAMP } },
          deps,
        ),
      /cross-repo supersede forbidden/,
    );
    assert.equal(readEntry(paths, "project", "old").index.status, "staged");
    assert.equal(existsSync(join(resolveVaultRoot(paths, "machine"), "raw", "new.json")), false);
  });

  it("listEntries filters status and text in any combination", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "a", content: "alpha keeper", sourceLink: "s", scopeStamp: STAMP }, deps);
    stageEntry(paths, "project", { id: "b", content: "beta keeper", sourceLink: "s", scopeStamp: STAMP }, deps);
    promoteEntry(paths, "project", "a", "user", deps);
    assert.deepEqual(listEntries(paths, "project", { status: "promoted" }).map((e) => e.id), ["a"]);
    assert.deepEqual(listEntries(paths, "project", { textQuery: "beta" }).map((e) => e.id), ["b"]);
    assert.deepEqual(listEntries(paths, "project", { status: "staged", textQuery: "keeper" }).map((e) => e.id), ["b"]);
  });
});

describe("VAULT STAGE-B gaps: tombstone re-delete, symmetric one-home, init-once, git detail, supersede window", () => {
  it("Gap 5: re-delete of a tombstoned entry names the tombstone, not unknown entry", async () => {
    const { resetDisclosedInitPathsForTests } = await import("../v2/memory-vault.js");
    resetDisclosedInitPathsForTests();
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "t", content: "junk", sourceLink: "s", scopeStamp: STAMP }, deps);
    const first = deleteEntry(paths, "project", "t", "user", { worthless: true, reason: "junk duplicate" }, deps);
    assert.equal(first.deleted, true);
    const second = deleteEntry(paths, "project", "t", "user", { worthless: true, reason: "junk duplicate" }, deps);
    assert.equal(second.deleted, false);
    assert.match("refused" in second ? second.refused : "", /MEMORY-ENTRY-TOMBSTONED/);
    assert.match("refused" in second ? second.refused : "", /junk duplicate/);
  });

  it("Gap 6: machine-to-project supersede throws; both sides untouched", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "machine", { id: "old", content: "old claim", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.throws(
      () =>
        supersedeEntry(
          paths,
          { oldKind: "machine", oldId: "old", newKind: "project", entry: { id: "new", content: "moved", sourceLink: "s", scopeStamp: STAMP } },
          deps,
        ),
      /cross-repo supersede forbidden/,
    );
    assert.equal(readEntry(paths, "machine", "old").index.status, "staged");
    assert.equal(existsSync(join(resolveVaultRoot(paths, "project"), "raw", "new.json")), false);
  });

  it("Gap 3: git-less host discloses initialized once per process per path", async () => {
    const { ensureMachineRepo, resetDisclosedInitPathsForTests } = await import("../v2/memory-vault.js");
    resetDisclosedInitPathsForTests();
    const { paths } = fixture();
    const disclosed: string[] = [];
    const gitless: VaultGit = {
      init: (): boolean => false,
      commit: (): { committed: boolean } => ({ committed: false }),
    };
    const noGit: VaultDeps = {
      disclose: (line: string): void => void disclosed.push(line),
      git: gitless,
      now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString(),
    };
    const root = resolveVaultRoot(paths, "machine");
    const first = ensureMachineRepo(root, noGit);
    assert.match(first.disclosure ?? "", /memory\.vault\.initialized/);
    const second = ensureMachineRepo(root, noGit);
    assert.equal(second.disclosure, null);
    assert.equal(disclosed.filter((l) => l.includes("memory.vault.initialized")).length, 1);
  });

  it("Gap 4: commit-failed disclosure carries the git error detail", () => {
    const { paths } = fixture();
    const disclosed: string[] = [];
    const deps: VaultDeps = {
      disclose: (line: string): void => void disclosed.push(line),
      git: { init: (): boolean => true, commit: (): { committed: boolean; detail?: string } => ({ committed: false, detail: "boom" }) },
      now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString(),
    };
    stageEntry(paths, "machine", { id: "m1", content: "kept note", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.ok(disclosed.some((l) => l.includes("memory.vault.commit-failed") && l.includes("boom")));
    assert.equal(readEntry(paths, "machine", "m1").raw.content, "kept note");
  });

  it("Gap 9: contract-failing new entry leaves the old chain untouched", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    stageEntry(paths, "project", { id: "old", content: "old claim", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.throws(
      () =>
        supersedeEntry(
          paths,
          { oldKind: "project", oldId: "old", newKind: "project", entry: { id: "new", content: "no link", sourceLink: null, scopeStamp: STAMP } },
          deps,
        ),
      /admission blocked/,
    );
    const oldIndex = readEntry(paths, "project", "old").index;
    assert.equal(oldIndex.status, "staged");
    assert.equal(oldIndex.supersededBy, undefined);
    assert.equal(existsSync(join(resolveVaultRoot(paths, "project"), "raw", "new.json")), false);
  });
});

describe("VAULT STAGE-C review round 1: reserved entry ids", () => {
  it("FIX 3: version / wiki-pages ids refuse (the bricked state is impossible)", () => {
    const { paths } = fixture();
    const { deps } = depsWithFakeGit();
    for (const reserved of ["version", "wiki-pages", "version.json", "wiki-pages.json"]) {
      assert.throws(
        () => stageEntry(paths, "project", { id: reserved, content: "c", sourceLink: "s", scopeStamp: STAMP }, deps),
        /reserved/,
      );
    }
    const ok = stageEntry(paths, "project", { id: "versions", content: "c", sourceLink: "s", scopeStamp: STAMP }, deps);
    assert.equal(ok.status, "staged");
  });
});
