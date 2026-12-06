// STAGE-C wiki compile + chain lint + migration/export battery.
//
// Authority: F11-DM-04/06/09 + .tgo/dispatch-f11/digest.md. Temp-dir
// fixture; project vaults (file-only) unless a machine vault is named.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stampScope } from "../v2/memory-context.js";
import {
  WIKI_MAX_ENTRIES_PER_PAGE,
  WIKI_MAX_PAGES_PER_VAULT,
  applyMigration,
  detectVaultFormatVersion,
  ensureVaultVersion,
  exportVault,
  lintSupersedeChain,
  planMigration,
  readVaultVersion,
  requireVaultVersion,
  runWikiCompile,
  wikiPageKey,
} from "../v2/memory-compile.js";
import {
  deleteEntry,
  ensureVaultLayout,
  promoteEntry,
  readEntry,
  readLog,
  resolveVaultRoot,
  stageEntry,
  supersedeEntry,
  type VaultDeps,
  type VaultPaths,
} from "../v2/memory-vault.js";

const DEPS: VaultDeps = { now: (): string => new Date("2026-12-06T00:00:00.000Z").toISOString() };
const AT = "2026-12-06T00:00:00.000Z";

function fixture(): { paths: VaultPaths } {
  const base = mkdtempSync(join(tmpdir(), "dispatch-compile-"));
  return { paths: { projectDir: join(base, "proj"), machineDir: join(base, "machine") } };
}

function stamp(task: string): string {
  return stampScope({ project: "p", scope: "work", seat: "seeker", task, status: "staged" });
}

function stagePromoted(paths: VaultPaths, id: string, task = "t1", content = "content"): void {
  stageEntry(paths, "project", { id, content: `${content} ${id}`, sourceLink: "plan.md#x", scopeStamp: stamp(task) }, DEPS);
  promoteEntry(paths, "project", id, "user", DEPS);
}

describe("STAGE-C version gate", () => {
  it("ensureVaultVersion stamps v1 once; future versions refuse fail-closed", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    assert.equal(readVaultVersion(root), undefined);
    assert.equal(ensureVaultVersion(root, AT), 1);
    assert.equal(ensureVaultVersion(root, AT), 1);
    assert.equal(requireVaultVersion(root), 1);
    writeFileSync(join(root, "index", "version.json"), `${JSON.stringify({ version: 99 })}\n`, "utf-8");
    assert.throws(() => requireVaultVersion(root), /MEMORY-VAULT-FUTURE-VERSION/);
    assert.throws(() => ensureVaultVersion(root, AT), /MEMORY-VAULT-FUTURE-VERSION/);
  });

  it("malformed version files refuse fail-closed", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    writeFileSync(join(root, "index", "version.json"), "not-json", "utf-8");
    assert.throws(() => readVaultVersion(root), /MEMORY-VAULT-VERSION-MALFORMED/);
  });
});

describe("STAGE-C wiki compile", () => {
  it("log triggers compile without a queued request; second run has nothing to do", () => {
    const { paths } = fixture();
    stagePromoted(paths, "a1");
    stagePromoted(paths, "a2");
    const first = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [] });
    assert.equal(first.result.compiled, true);
    assert.deepEqual(first.result.triggers, ["promotion"]);
    assert.equal(first.result.standingSeat, false);
    const page = join(resolveVaultRoot(paths, "project"), "wiki", "scope-work--task-t1.md");
    assert.equal(existsSync(page), true);
    const text = readFileSync(page, "utf-8");
    assert.match(text, /## a1 — promoted/);
    assert.match(text, /## a2 — promoted/);
    assert.match(text, /sources: plan\.md#x/);
    const mapping = JSON.parse(
      readFileSync(join(resolveVaultRoot(paths, "project"), "index", "wiki-pages.json"), "utf-8"),
    ) as { pages: Record<string, string[]>; entries: Record<string, string> };
    assert.deepEqual(mapping.entries["a1"], "scope-work--task-t1.md");
    assert.deepEqual(mapping.pages["scope-work--task-t1.md"], ["a1", "a2"]);
    assert.ok(readLog(resolveVaultRoot(paths, "project")).some((l) => l.op === "compile"));
    const bytes = readFileSync(page, "utf-8");
    const second = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [] });
    assert.equal(second.result.compiled, false);
    assert.equal(second.result.nothingToDo, true);
    assert.equal(readFileSync(page, "utf-8"), bytes);
  });

  it("queued requests for other kinds are unconsumed; manual triggers compile", () => {
    const { paths } = fixture();
    const queued = [{ trigger: "promotion" as const, vault: "machine" as const, at: AT, by: "dispatcher" }];
    const scoped = runWikiCompile({ paths, kinds: ["project"], at: AT, queued });
    assert.equal(scoped.result.compiled, false);
    assert.deepEqual(scoped.unconsumed, queued);
    stagePromoted(paths, "b1");
    const manual = runWikiCompile({
      paths,
      kinds: ["project"],
      at: AT,
      queued: [{ trigger: "user-request", entryId: "b1", at: AT, by: "dispatcher" }],
    });
    assert.equal(manual.result.compiled, true);
    assert.deepEqual(manual.unconsumed, []);
  });

  it("over-cap pages park to overflow with disclosure, never silent truncation", () => {
    const { paths } = fixture();
    const disclosed: string[] = [];
    for (let n = 0; n < WIKI_MAX_ENTRIES_PER_PAGE + 1; n += 1) {
      stagePromoted(paths, `e${String(n).padStart(3, "0")}`, "big");
    }
    const out = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [], disclose: (l) => void disclosed.push(l) });
    assert.equal(out.result.compiled, true);
    assert.equal(out.result.entries, WIKI_MAX_ENTRIES_PER_PAGE + 1);
    assert.equal(out.result.parked.length, 1);
    assert.equal(out.result.parked[0]?.count, 1);
    const root = resolveVaultRoot(paths, "project");
    assert.equal(existsSync(join(root, "wiki", "scope-work--task-big.md")), true);
    assert.equal(existsSync(join(root, "wiki", "_overflow-scope-work--task-big-1.md")), true);
    assert.ok(disclosed.some((l) => l.includes("memory.compile.parked") && l.includes("nothing dropped")));
  });

  it("page-cap overflow parks whole pages with disclosure", () => {
    const { paths } = fixture();
    const disclosed: string[] = [];
    for (let n = 0; n < WIKI_MAX_PAGES_PER_VAULT + 1; n += 1) {
      stagePromoted(paths, `p${n}`, `task-${n}`);
    }
    const out = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [], disclose: (l) => void disclosed.push(l) });
    assert.equal(out.result.entries, WIKI_MAX_PAGES_PER_VAULT + 1);
    assert.ok(out.result.parked.length >= 1);
    assert.ok(disclosed.some((l) => l.includes("memory.compile.parked") && l.includes(`cap ${WIKI_MAX_PAGES_PER_VAULT}`)));
  });

  it("broken chains are excluded from the wiki with disclosure", () => {
    const { paths } = fixture();
    const disclosed: string[] = [];
    stageEntry(
      paths,
      "project",
      { id: "dangling", content: "d", sourceLink: "s", scopeStamp: stamp("t1"), supersedes: "ghost" },
      DEPS,
    );
    promoteEntry(paths, "project", "dangling", "user", DEPS);
    stagePromoted(paths, "fine");
    const out = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [], disclose: (l) => void disclosed.push(l) });
    assert.equal(out.result.compiled, true);
    assert.ok(out.result.excluded.some((e) => e.id === "dangling" && /dangling/.test(e.reason)));
    assert.ok(!out.result.pages.some((p) => readFileSync(join(resolveVaultRoot(paths, "project"), "wiki", p.split(":")[1] ?? ""), "utf-8").includes("## dangling ")));
    assert.ok(disclosed.some((l) => l.includes("memory.chain.broken") && l.includes("dangling")));
  });

  it("future-version vaults refuse the compile", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    writeFileSync(join(root, "index", "version.json"), `${JSON.stringify({ version: 9 })}\n`, "utf-8");
    assert.throws(() => runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [] }), /MEMORY-VAULT-FUTURE-VERSION/);
  });

  it("page keys derive from scope+task; legacy stamps share unstamped", () => {
    assert.equal(wikiPageKey(stamp("bd-9")), "scope-work--task-bd-9");
    assert.equal(wikiPageKey(""), "unstamped");
    assert.equal(wikiPageKey(undefined), "unstamped");
    assert.equal(wikiPageKey("garbage without tags"), "unstamped");
  });
});

describe("STAGE-C chain lint (structural only)", () => {
  it("intact chains pass", () => {
    const { paths } = fixture();
    stageEntry(paths, "project", { id: "old", content: "old", sourceLink: "s", scopeStamp: stamp("t1") }, DEPS);
    supersedeEntry(paths, { oldKind: "project", oldId: "old", newKind: "project", entry: { id: "new", content: "new", sourceLink: "s2", scopeStamp: stamp("t1") } }, DEPS);
    const lint = lintSupersedeChain(paths, ["project"]);
    assert.equal(lint.ok, true);
    assert.equal(lint.checked, 1);
    assert.deepEqual(lint.broken, []);
  });

  it("dangling links disclose", () => {
    const { paths } = fixture();
    stageEntry(paths, "project", { id: "d", content: "d", sourceLink: "s", scopeStamp: stamp("t1") }, DEPS);
    stageEntry(
      paths,
      "project",
      { id: "e", content: "e", sourceLink: "s", scopeStamp: stamp("t1"), supersedes: "ghost" },
      DEPS,
    );
    const lint = lintSupersedeChain(paths, ["project"]);
    assert.equal(lint.ok, false);
    assert.equal(lint.checked, 1);
    assert.equal(lint.broken.length, 1);
    assert.equal(lint.broken[0]?.id, "e");
    assert.equal(lint.broken[0]?.link, "ghost");
    assert.match(lint.broken[0]?.reason ?? "", /dangling/);
  });

  it("cross-vault links disclose as one-home violations", () => {
    const { paths } = fixture();
    stageEntry(paths, "machine", { id: "m1", content: "m", sourceLink: "s", scopeStamp: stamp("t1") }, DEPS);
    stageEntry(
      paths,
      "project",
      { id: "p1", content: "p", sourceLink: "s", scopeStamp: stamp("t1"), supersedes: "m1" },
      DEPS,
    );
    const lint = lintSupersedeChain(paths, ["project"]);
    assert.equal(lint.ok, false);
    assert.match(lint.broken[0]?.reason ?? "", /cross-vault/);
  });

  it("gap-9 state (link without the supersede log line) discloses", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    // Hand-built chain: new points at old, old unmarked, no log line.
    writeFileSync(
      join(root, "raw", "old.json"),
      `${JSON.stringify({ id: "old", content: "o", sourceLink: "s", scopeStamp: stamp("t1"), status: "staged", stagedAt: AT })}\n`,
      "utf-8",
    );
    writeFileSync(
      join(root, "index", "old.json"),
      `${JSON.stringify({ id: "old", vault: "project", status: "staged", sourceLink: "s", scopeStamp: stamp("t1"), stagedAt: AT, updatedAt: AT })}\n`,
      "utf-8",
    );
    writeFileSync(
      join(root, "raw", "new.json"),
      `${JSON.stringify({ id: "new", content: "n", sourceLink: "s", scopeStamp: stamp("t1"), status: "staged", stagedAt: AT, supersedes: "old" })}\n`,
      "utf-8",
    );
    writeFileSync(
      join(root, "index", "new.json"),
      `${JSON.stringify({ id: "new", vault: "project", status: "staged", sourceLink: "s", scopeStamp: stamp("t1"), stagedAt: AT, updatedAt: AT, supersedes: "old" })}\n`,
      "utf-8",
    );
    const lint = lintSupersedeChain(paths, ["project"]);
    assert.equal(lint.ok, false);
    const reasons = lint.broken.map((b) => b.reason).join(";");
    assert.match(reasons, /forward\/back mismatch/);
    assert.match(reasons, /supersede-log-missing/);
  });

  it("tombstoned targets disclose", () => {
    const { paths } = fixture();
    stageEntry(paths, "project", { id: "old", content: "o", sourceLink: "s", scopeStamp: stamp("t1") }, DEPS);
    supersedeEntry(
      paths,
      { oldKind: "project", oldId: "old", newKind: "project", entry: { id: "new", content: "n", sourceLink: "s", scopeStamp: stamp("t1") } },
      DEPS,
    );
    const tombstoned = deleteEntry(paths, "project", "old", "user", { worthless: true, reason: "junk" }, DEPS);
    assert.equal(tombstoned.deleted, true);
    const lint = lintSupersedeChain(paths, ["project"]);
    assert.equal(lint.ok, false);
    assert.match(lint.broken[0]?.reason ?? "", /tombstoned/);
  });
});

describe("STAGE-C migration skeleton (v0→v1 proves the mechanism)", () => {
  function v0Fixture(): { paths: VaultPaths; root: string } {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    writeFileSync(
      join(root, "raw", "old.json"),
      `${JSON.stringify({ id: "old", content: "legacy knowledge", sourceLink: "plan.md#legacy" })}\n`,
      "utf-8",
    );
    writeFileSync(join(root, "index", "old.json"), `${JSON.stringify({ id: "old", status: "staged" })}\n`, "utf-8");
    return { paths, root };
  }

  it("detects v0, shows the diff, and applies only on approval", () => {
    const { paths, root } = v0Fixture();
    assert.equal(detectVaultFormatVersion(root), 0);
    const plan = planMigration(paths, "project", 1);
    assert.equal(plan.currentVersion, 0);
    assert.ok(plan.diff.length >= 3);
    assert.ok(plan.diff.some((d) => d.includes("scopeStamp")));
    const dry = applyMigration(paths, "project", plan, false);
    assert.equal(dry.applied, false);
    assert.equal(detectVaultFormatVersion(root), 0);
    const applied = applyMigration(paths, "project", plan, true, { defaultScopeStamp: stamp("imported"), at: AT });
    assert.equal(applied.applied, true);
    const { raw, index } = readEntry(paths, "project", "old");
    assert.equal(raw.content, "legacy knowledge");
    assert.equal(raw.scopeStamp, stamp("imported"));
    assert.equal(raw.sourceLink, "plan.md#legacy");
    assert.equal(index.status, "staged");
    assert.equal(detectVaultFormatVersion(root), 1);
    assert.ok(readLog(root).some((l) => l.op === "migrate"));
  });

  it("no-op plans apply idempotently; unknown targets and downgrades refuse", () => {
    const { paths } = fixture();
    stagePromoted(paths, "a1");
    const plan = planMigration(paths, "project", 1);
    assert.equal(plan.currentVersion, 1);
    assert.deepEqual(plan.diff, ["already v1: no-op"]);
    assert.deepEqual(applyMigration(paths, "project", plan, false), { applied: false });
    assert.deepEqual(applyMigration(paths, "project", plan, true, { at: AT }), { applied: true });
    assert.throws(() => planMigration(paths, "project", 2), /MEMORY-MIGRATION-UNKNOWN-TARGET/);
    const root = resolveVaultRoot(paths, "project");
    writeFileSync(join(root, "index", "version.json"), `${JSON.stringify({ version: 9 })}\n`, "utf-8");
    assert.throws(() => planMigration(paths, "project", 1), /MEMORY-MIGRATION-DOWNGRADE-REFUSED/);
  });

  it("v0 apply without the default stamp refuses", () => {
    const { paths } = v0Fixture();
    const plan = planMigration(paths, "project", 1);
    assert.throws(() => applyMigration(paths, "project", plan, true, { at: AT }), /MEMORY-BAD-REQUEST/);
  });
});

describe("STAGE-C export surface", () => {
  it("exports the vault as JSON with provenance intact", () => {
    const { paths } = fixture();
    stagePromoted(paths, "x1", "t1", "export me");
    const target = join(tmpdir(), `dispatch-export-${Date.now()}.json`);
    const out = exportVault(paths, "project", target, { at: AT });
    assert.equal(out.file, target);
    assert.equal(out.version, 1);
    assert.equal(out.entries, 1);
    const payload = JSON.parse(readFileSync(target, "utf-8")) as {
      version: number;
      vault: string;
      raw: Array<{ content: string; sourceLink: string }>;
      index: unknown[];
      log: unknown[];
    };
    assert.equal(payload.version, 1);
    assert.equal(payload.vault, "project");
    assert.equal(payload.raw[0]?.content, "export me x1");
    assert.equal(payload.raw[0]?.sourceLink, "plan.md#x");
    assert.ok(payload.index.length >= 1);
    assert.ok(payload.log.length >= 1);
  });

  it("relative targets refuse", () => {
    const { paths } = fixture();
    assert.throws(() => exportVault(paths, "project", "relative/path.json"), /MEMORY-BAD-REQUEST/);
  });

  it("future versions refuse the export", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    writeFileSync(join(root, "index", "version.json"), `${JSON.stringify({ version: 9 })}\n`, "utf-8");
    assert.throws(() => exportVault(paths, "project", join(tmpdir(), "x.json")), /MEMORY-VAULT-FUTURE-VERSION/);
  });
});

describe("STAGE-C index meta files", () => {
  it("version/wiki-pages files never phantom-scan as entries", async () => {
    const { paths } = fixture();
    const { listEntries } = await import("../v2/memory-vault.js");
    stagePromoted(paths, "solo");
    const first = runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [] });
    assert.equal(first.result.compiled, true);
    assert.deepEqual(first.result.excluded, []);
    assert.deepEqual(listEntries(paths, "project").map((e) => e.id), ["solo"]);
    const second = runWikiCompile({
      paths,
      kinds: ["project"],
      at: AT,
      queued: [{ trigger: "promotion", at: AT, by: "dispatcher" }],
    });
    assert.equal(second.result.compiled, true);
    assert.deepEqual(second.result.excluded, []);
  });
});

describe("STAGE-C review round 1", () => {
  it("FIX 1: v0-shaped vaults refuse maintenance with the migration direction; migration unlocks it", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    writeFileSync(
      join(root, "raw", "legacy.json"),
      `${JSON.stringify({ id: "legacy", content: "old", sourceLink: "s" })}\n`,
      "utf-8",
    );
    assert.throws(() => runWikiCompile({ paths, kinds: ["project"], at: AT, queued: [] }), /MEMORY-VAULT-NEEDS-MIGRATION/);
    assert.throws(() => exportVault(paths, "project", join(tmpdir(), "never.json"), { at: AT }), /MEMORY-VAULT-NEEDS-MIGRATION/);
    assert.equal(existsSync(join(root, "index", "version.json")), false);
    const plan = planMigration(paths, "project", 1);
    assert.equal(plan.currentVersion, 0);
    const applied = applyMigration(paths, "project", plan, true, { defaultScopeStamp: stamp("imported"), at: AT });
    assert.equal(applied.applied, true);
    const after = runWikiCompile({
      paths,
      kinds: ["project"],
      at: AT,
      queued: [{ trigger: "user-request", at: AT, by: "dispatcher" }],
    });
    assert.equal(after.result.compiled, true);
  });

  it("FIX 2: forged plans on future-version vaults refuse before any file write", () => {
    const { paths } = fixture();
    const root = resolveVaultRoot(paths, "project");
    ensureVaultLayout(root);
    const rawFile = join(root, "raw", "s.json");
    const before =
      `${JSON.stringify({ id: "s", content: "C", sourceLink: "L", scopeStamp: stamp("t1"), status: "staged", stagedAt: AT })}\n`;
    writeFileSync(rawFile, before, "utf-8");
    writeFileSync(join(root, "index", "version.json"), `${JSON.stringify({ version: 9 })}\n`, "utf-8");
    assert.throws(
      () => applyMigration(paths, "project", { currentVersion: 0, targetVersion: 1, diff: ["forged"] }, true, { at: AT }),
      /MEMORY-VAULT-FUTURE-VERSION/,
    );
    assert.equal(readFileSync(rawFile, "utf-8"), before);
  });

  it("FIX 4: the compile line carries the max consumed timestamp; no redundant re-fire", () => {
    const T0 = "2026-12-06T00:00:00.000Z";
    const T1 = "2026-12-06T00:00:01.000Z";
    const T2 = "2026-12-06T00:00:02.000Z";
    const { paths } = fixture();
    const late: VaultDeps = { now: (): string => T1 };
    // Production ordering: the handler `at` (T0) predates the vault stamps (T1).
    stageEntry(paths, "project", { id: "e1", content: "c", sourceLink: "s", scopeStamp: stamp("t1") }, late);
    promoteEntry(paths, "project", "e1", "user", late);
    const root = resolveVaultRoot(paths, "project");
    const first = runWikiCompile({
      paths,
      kinds: ["project"],
      at: T0,
      queued: [{ trigger: "promotion", vault: "project", entryId: "e1", at: T0, by: "dispatcher" }],
    });
    assert.equal(first.result.compiled, true);
    const compileLine = readLog(root).find((l) => l.op === "compile");
    assert.equal(compileLine?.at, T1);
    const second = runWikiCompile({ paths, kinds: ["project"], at: T2, queued: [] });
    assert.equal(second.result.compiled, false);
    assert.equal(second.result.nothingToDo, true);
  });
});
