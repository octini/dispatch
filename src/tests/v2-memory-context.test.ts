// Phase-3 battery: the real vault/recall/context path (F11 + F12 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services:
// vault/recall/context) + F11-DM-01 … F11-DM-12 + F12-WC-01 … F12-WC-09 +
// DECISIONS.md Phase-2 decision slate. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVE_POSTURE,
  ARCHIVER_TIER,
  FALLBACK_POSTURE,
  HOST_COMPACTION,
  MAGIC_COMPACTION,
  MAGIC_MEMORY_ROLE,
  MEMPALACE_IDENTITY_PIN,
  RECALL_BACKEND_SELECTION,
  SCOPE_TAGS,
  STAGING_WINDOW,
  admitVaultBackend,
  archiveScope,
  assertSingleCompressor,
  assertZeroSidecars,
  atomicArchivePass,
  buildReinjectionSet,
  checkAdmissionContract,
  compileWiki,
  gateArchivePromotion,
  gateMagicMemoryWrite,
  handleVaultPressure,
  hardDelete,
  machineVault,
  migrationDryRun,
  projectVault,
  purgeArchives,
  recallWithSources,
  refuseDatabaseAsRecord,
  resolvePosture,
  resolveRecord,
  runVerifierPass,
  searchRecall,
  selectRecallBackend,
  stampScope,
  supersede,
  taskArchive,
  userDirectWrite,
  verifyMagicAutoCompaction,
  type MemoryEntry,
  type StagedEntry,
} from "../v2/memory-context.js";

const STAMPED: StagedEntry = {
  content: "luna pins the exa primary",
  sourceLink: "plan.md#retrieval",
  scopeStamp: "project=d scope=work seat=seeker task=bd-1 status=staged",
  status: "UNVERIFIED",
};

describe("VAULT F11-DM-01: dual-vault SSOT; databases recall-only", () => {
  it("project vault lives in-repo; machine vault lazy-inits disclosed", () => {
    assert.equal(projectVault("acme/app").repo, "acme/app");
    assert.match(machineVault("~/.dispatch/vault", false).disclosure ?? "", /lazily initialized/);
    assert.equal(machineVault("~/.dispatch/vault", true).disclosure, null);
  });

  it("record reads resolve to vault files; database writes never count", () => {
    assert.match(resolveRecord(projectVault("acme/app"), "raw/e1.md").file, /raw\/e1\.md/);
    assert.match(refuseDatabaseAsRecord().refused, /recall only/);
  });

  it("MemPalace pin admits; lookalike refused and never fetched", () => {
    assert.deepEqual(admitVaultBackend(MEMPALACE_IDENTITY_PIN), { admitted: true });
    assert.throws(() => admitVaultBackend("mempalace-tech-sync"), /lookalike backend refused/);
  });
});

describe("VAULT F11-DM-03/11: staged admission + layered verifier", () => {
  it("sourceless staging blocked: no link, no staging", () => {
    const result = checkAdmissionContract({ ...STAMPED, sourceLink: null });
    assert.equal(result.admitted, false);
    assert.match(result.reasons.join(";"), /no link, no staging/);
  });

  it("stamp-less staging blocked: scope stamp required", () => {
    const result = checkAdmissionContract({ ...STAMPED, scopeStamp: "" });
    assert.equal(result.admitted, false);
    assert.match(result.reasons.join(";"), /scope stamp required/);
  });

  it("linked + stamped stages UNVERIFIED; ephemeral pass promotes, lint surfaces", () => {
    assert.deepEqual(checkAdmissionContract(STAMPED), { admitted: true, reasons: [] });
    const pass = runVerifierPass(STAMPED, () => ["contradiction: exa vs donsetch primary"]);
    assert.deepEqual(pass, {
      promoted: true,
      contradictions: ["contradiction: exa vs donsetch primary"],
      standingSeat: false,
    });
  });

  it("contract-failing entry never reaches the verifier pass", () => {
    assert.throws(() => runVerifierPass({ ...STAMPED, sourceLink: null }, () => []), /admission blocked/);
  });

  it("user writes directly at any time with no gate", () => {
    assert.deepEqual(userDirectWrite("user note"), { written: true, status: "promoted" });
  });

  it("scope tags stamp automatically from the admitting context", () => {
    assert.deepEqual([...SCOPE_TAGS], ["project", "scope", "seat", "task", "status"]);
    assert.equal(
      stampScope({ project: "d", scope: "work", seat: "seeker", task: "bd-1", status: "staged" }),
      "project=d scope=work seat=seeker task=bd-1 status=staged",
    );
  });
});

describe("VAULT F11-DM-04/05: supersede model + deletion policy", () => {
  it("corrections supersede in-home; cross-repo supersede forbidden", () => {
    const chain = supersede({ oldId: "e1", newId: "e2", vaultRepo: "acme/app" }, "acme/app");
    assert.equal(chain.oldId, "e1");
    assert.throws(() => supersede(chain, "other/repo"), /cross-repo supersede forbidden/);
  });

  it("nobody but the user hard-deletes a promoted entry", () => {
    assert.deepEqual(
      hardDelete({ actor: "verifier", status: "promoted", contractFailing: false, inWindow: false, worthless: false }),
      { refused: "blocked: verifier supersedes or flags instead (F11-DM-05)" },
    );
    assert.deepEqual(
      hardDelete({ actor: "user", status: "promoted", contractFailing: false, inWindow: false, worthless: false }),
      { deleted: true, tombstone: false },
    );
  });

  it("verifier deletes failing staged entries in-window; worthless entries tombstone", () => {
    assert.deepEqual(
      hardDelete({ actor: "verifier", status: "staged", contractFailing: true, inWindow: true, worthless: false }),
      { deleted: true, tombstone: false },
    );
    const outcome = hardDelete({ actor: "user", status: "staged", contractFailing: false, inWindow: false, worthless: true });
    assert.equal("deleted" in outcome && outcome.deleted, true);
    assert.equal("tombstone" in outcome && outcome.tombstone, true);
    assert.match(STAGING_WINDOW, /never renews/);
  });

  it("vault pressure discloses and parks; nothing auto-deletes", () => {
    assert.deepEqual(handleVaultPressure(), {
      deleted: false,
      disclosure: "vault pressure discloses and parks for the user; nothing auto-deletes (F11-DM-05)",
    });
  });
});

describe("VAULT F11-DM-06/09: wiki compile + migration dry-run", () => {
  it("promotion, supersede, and user request each recompile with no standing seat", () => {
    for (const trigger of ["promotion", "supersede", "user-request"] as const) {
      assert.deepEqual(compileWiki(trigger), { recompiled: true, standingSeat: false });
    }
  });

  it("migration applies only after the user sees the dry-run diff", () => {
    assert.deepEqual(migrationDryRun("rename raw/ -> entries/", false), { applied: false });
    assert.deepEqual(migrationDryRun("rename raw/ -> entries/", true), { applied: true });
  });
});

describe("RECALL F11-DM-02/10: file-index floor with sources; probe pending", () => {
  const ENTRIES: MemoryEntry[] = [
    { id: "e1.md", content: "exa is the zero-paid primary", sources: ["plan.md#retrieval"] },
    { id: "e2.md", content: "donsetch keeps crawl and pdf", sources: ["decisions.md#retrieval"] },
  ];

  it("file-index floor holds; nothing else pins before the pilot probe", () => {
    assert.match(RECALL_BACKEND_SELECTION, /file-index/);
    assert.match(RECALL_BACKEND_SELECTION, /comparative probe pending/);
  });

  it("a winner pins only on a recorded probe run; lookalike winners refused", () => {
    assert.throws(() => selectRecallBackend({ recorded: false, winner: "qmd-hybrid" }), /no recorded comparative probe/);
    assert.deepEqual(selectRecallBackend({ recorded: true, winner: "qmd-hybrid" }), { selected: "qmd-hybrid" });
    assert.throws(() => selectRecallBackend({ recorded: true, winner: "mempalace-net-mirror" }), /lookalike backend refused/);
  });

  it("recall carries source links at use time; search filters with sources intact", () => {
    assert.deepEqual(recallWithSources(ENTRIES[0]), {
      id: "e1.md",
      content: "exa is the zero-paid primary",
      sources: ["plan.md#retrieval"],
    });
    const hits = searchRecall(ENTRIES, "DONSETCH");
    assert.equal(hits.length, 1);
    assert.deepEqual(hits[0].sources, ["decisions.md#retrieval"]);
    assert.deepEqual(searchRecall(ENTRIES, "absent-query"), []);
  });
});

describe("CONTEXT F12-WC-01: posture-A wiring TRIGGERED (RUN12A) + verification record", () => {
  it("posture A active with host compaction on; Magic compaction off; B only on verified", () => {
    assert.equal(ACTIVE_POSTURE, "native-owned");
    assert.equal(FALLBACK_POSTURE, "native-owned");
    assert.equal(HOST_COMPACTION, "on");
    assert.equal(MAGIC_COMPACTION, "off");
    assert.deepEqual(resolvePosture(true, { status: "verified" }), { posture: "magic-managed", disclosure: null });
    for (const check of [
      resolvePosture(true, { status: "failed" }),
      resolvePosture(true, { status: "pending" }),
      resolvePosture(true),
      resolvePosture(false, { status: "verified" }),
    ]) {
      assert.equal(check.posture, "native-owned");
      assert.match(check.disclosure ?? "", /posture-A fallback TRIGGERED/);
    }
  });

  it("dual compress refused: never both summarizing", () => {
    assertSingleCompressor(true, false);
    assertSingleCompressor(false, true);
    assert.throws(() => assertSingleCompressor(true, true), /dual compress refused/);
  });

  it("verification record: RUN12A closed the item as failed, not pending", () => {
    assert.deepEqual(verifyMagicAutoCompaction({ firedAtThreshold: false }), {
      status: "failed",
      reason: "V2-Magic auto-compaction NOT VERIFIED at threshold (RUN12A: 5K tuned threshold crossed at Magic-counted ~53k with no auto-fire; posture-A fallback TRIGGERED per the slate condition)",
    });
    const verified = verifyMagicAutoCompaction({ firedAtThreshold: true });
    assert.equal(verified.status, "verified");
    assert.match(verified.reason, /observed firing at threshold/);
  });

  it("Magic is knowledge/archive only; automatic promotion blocked", () => {
    assert.match(MAGIC_MEMORY_ROLE, /knowledge\/archive only/);
    assert.match(MAGIC_MEMORY_ROLE, /F11 staged admission/);
    assert.deepEqual(gateMagicMemoryWrite("f11-admission"), { allowed: true });
    assert.deepEqual(gateMagicMemoryWrite("user-direct"), { allowed: true });
    assert.throws(() => gateMagicMemoryWrite("automatic"), /automatic promotion requires separate approval/);
  });
});

describe("CONTEXT F12-WC-02/03/04/05/06/09: archive, re-injection, surfaces, retention", () => {
  it("archiver runs Seeker-tier; bound breach discards cleanly and parks", () => {
    assert.equal(ARCHIVER_TIER, "seeker-tier");
    assert.deepEqual(atomicArchivePass(false), { persisted: true, parked: false });
    assert.deepEqual(atomicArchivePass(true), { persisted: false, parked: true });
  });

  it("per-seat surfaces mirror F10; Writer archive follows the task ID", () => {
    assert.equal(archiveScope("seeker"), "seeker-full");
    assert.equal(archiveScope("writer"), "writer-task-scoped");
    assert.equal(archiveScope("dispatcher"), "list-only");
    assert.equal(archiveScope("expert"), "list-only");
    assert.deepEqual(taskArchive("bd-42"), { key: "task-archive:bd-42", scope: "writer-task-scoped" });
  });

  it("re-injection rides exactly three items; empty items refused", () => {
    const set = buildReinjectionSet("always-on", "seat rules", "spec@r7");
    assert.equal(set.length, 3);
    assert.deepEqual([...set], ["always-on", "seat rules", "spec@r7"]);
    assert.throws(() => buildReinjectionSet("", "seat rules", "spec@r7"), /empty always-on layer/);
    assert.throws(() => buildReinjectionSet("always-on", "seat rules", ""), /empty living-spec pointer/);
  });

  it("archives never auto-feed durable memory; user and F11 paths allowed", () => {
    assert.deepEqual(gateArchivePromotion("f11-admission"), { allowed: true });
    assert.deepEqual(gateArchivePromotion("user-direct"), { allowed: true });
    assert.throws(() => gateArchivePromotion("automatic"), /F11 staged admission is the gate/);
  });

  it("zero sidecars headless; purge user-only; close and roll never purge", () => {
    assertZeroSidecars([]);
    assert.throws(() => assertZeroSidecars(["archive-write"]), /zero sidecars, found 1/);
    assert.deepEqual(purgeArchives({ userDirected: true }), { purged: true });
    assert.throws(() => purgeArchives({ userDirected: false }), /user-only disposition/);
  });
});
