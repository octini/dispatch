// SURFACES PASS tests (tgo-dakp): the four live surfaces — F10 retrieval
// tools, F11 recall tools, F12 archive store, F15/F16 review routing.
// Every new surface: registrations, F2-PE-13 mappings, seat matrix, store
// wiring, routing. No invented values: caps stay probe-pinned;
// RECALL_BACKEND stays UNSELECTED (the floor selection is labeled as such).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import * as FS from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import registerDispatchExtension from "../pi-entry.js";
import { PermissionGate, USER_PRIMARY_TOOLS } from "../permission-gate.js";
import {
  DEFAULT_SNIPPET_BOUND,
  projectListOnly,
  revokeApproval,
  runRetrievalTestOnly,
  surfaceFor,
  writerLookupAllowed,
} from "../adapter/donsetch-adapter.js";
import {
  RECALL_BACKEND,
  RECALL_BACKEND_SELECTION,
  loadFileIndexEntries,
  searchRecall,
} from "../memory/recall.js";
import { buildMemoryTools } from "../memory/tools.js";
import {
  PATH_A_DISCLOSURE,
  appendArchive,
  buildArchiveTools,
  createArchiveStore,
  listArchives,
  purgeTaskArchive,
  readArchive,
  resolveArchiveRoot,
} from "../context/store.js";
import { taskArchive } from "../context/working.js";
import {
  buildRetrievalTools,
  checkRetrievalTarget,
  retrievalOperationFor,
} from "../retrieval/tools.js";
import { routeTierReview } from "../workflow/routing.js";
import { buildCouncilSink } from "../council/sink.js";
import { runReviewGate } from "../claims/review-gate.js";

const POLICY = { revision: "surfaces-test", protectedPaths: [], scopedExceptions: [] };

function gate() {
  return new PermissionGate(POLICY);
}

function allowGate() {
  const g = gate();
  return { gate: g, now: () => "2026-09-30T00:00:00.000Z" };
}

describe("F10 live retrieval registrations (tgo-dakp)", () => {
  it("builds web_search/web_fetch/web_crawl with direct exposure", () => {
    const tools = buildRetrievalTools(() => gate());
    assert.deepEqual(tools.map((t) => t.name).sort(), ["web_crawl", "web_fetch", "web_search"]);
  });

  it("registers all seven surface tools on the host with direct exposure", () => {
    const handlers = new Map<string, (e: unknown, c: unknown) => unknown>();
    const tools: Array<{ name: string; exposure?: string }> = [];
    const pi = {
      on: (e: string, h: (ev: unknown, c: unknown) => unknown) => { handlers.set(e, h); },
      registerTool: (t: { name: string; exposure?: string }) => { tools.push(t); },
      getAllTools: () => tools.map((t) => ({ name: t.name, exposure: "direct" as const })),
      getActiveTools: () => tools.map((t) => t.name),
      setActiveTools: (_: string[]) => undefined,
    };
    registerDispatchExtension(pi as never);
    for (const name of ["web_search", "web_fetch", "web_crawl", "memory_recall", "memory_read", "ctx_archive_read", "ctx_archive_write"]) {
      const found = tools.find((t) => t.name === name);
      assert.ok(found !== undefined, `${name} registered`);
      assert.equal(found?.exposure, "direct");
    }
  });
});

describe("F2-PE-13 retrieval mappings (tgo-dakp)", () => {
  it("maps capability->operation per tool; docs flag selects docs; unknown reads call", () => {
    assert.equal(retrievalOperationFor("web_search", {}), "search");
    assert.equal(retrievalOperationFor("web_fetch", {}), "fetch");
    assert.equal(retrievalOperationFor("web_crawl", {}), "crawl");
    assert.equal(retrievalOperationFor("web_search", { docs: true }), "docs");
    assert.equal(retrievalOperationFor("nope", {}), "call");
  });

  it("validates resolved targets: http(s) only, no fetch beyond policy", () => {
    assert.equal(checkRetrievalTarget("web_fetch", { url: "https://example.com/x" }).host, "example.com");
    assert.throws(() => checkRetrievalTarget("web_fetch", { url: "file:///etc/passwd" }), /http\(s\) only/);
    assert.throws(() => checkRetrievalTarget("web_crawl", { url: "nota-url" }), /absolute http/);
    assert.throws(() => checkRetrievalTarget("web_search", { query: "" }), /non-empty/);
  });

  it("gate parks unknown tools and allows the mapped seeker call", () => {
    const g = gate();
    const parked = g.decide({ seat: "seeker", tool: "mystery_tool", operation: "call", args: {}, cwd: "/tmp", taskId: "t", scopePaths: [] });
    assert.equal(parked.outcome, "deny-log-and-park");
    const ok = g.decide({ seat: "seeker", tool: "web_search", operation: "search", args: { query: "pi coding agent" }, cwd: "/tmp", taskId: "t", scopePaths: [] });
    assert.equal(ok.outcome, "allow");
  });
});

describe("F10 seat matrix (tgo-dakp)", () => {
  it("seeker full; writer context7-approved; dispatcher/expert list-only", () => {
    assert.equal(surfaceFor("seeker"), "full");
    assert.equal(surfaceFor("writer"), "context7-approved");
    assert.equal(surfaceFor("dispatcher"), "list-only");
    assert.equal(surfaceFor("expert"), "list-only");
  });

  it("writer: Context7-direct only without approvals; approval-live otherwise (fail-closed)", () => {
    const { gate: g, now } = allowGate();
    const base = { seat: "writer" as const, capability: "web_search", args: {}, cwd: "/tmp", taskId: "t", scopePaths: [], paidTier: false as const };
    const docs = runRetrievalTestOnly({ ...base, operation: "docs", target: "pi docs" }, {
      gate: g, now, runner: () => ({ status: 0, stdout: "docs body", stderr: "" }),
    });
    assert.equal(docs.outcome, "served");
    const plain = runRetrievalTestOnly({ ...base, operation: "search", target: "https://example.com" }, {
      gate: g, now, runner: () => ({ status: 0, stdout: "x", stderr: "" }),
    });
    assert.equal(plain.outcome, "refused");
    assert.equal(writerLookupAllowed("https://example.com", undefined), false);
  });

  it("F10-Q7 revocation split: dispatcher drops task scope; standing is user-only", () => {
    const reg = { namedInPlan: ["https://a.example"], standingAllowlist: ["https://b.example"], taskId: "t", taskOpen: true };
    assert.ok("registry" in revokeApproval(reg, "https://a.example", "dispatcher"));
    const refused = revokeApproval(reg, "https://b.example", "dispatcher");
    assert.ok("refused" in refused);
    assert.ok("registry" in revokeApproval(reg, "https://b.example", "user"));
  });

  it("list-only projection bounds snippets at the pinned 280 with disclosure", () => {
    assert.equal(DEFAULT_SNIPPET_BOUND, 280);
    const { items, disclosedBound } = projectListOnly(JSON.stringify({ results: [{ title: "t", url: "u", snippet: "x".repeat(500) }] }), DEFAULT_SNIPPET_BOUND);
    assert.equal(disclosedBound, 280);
    assert.equal(items[0]?.snippet.length, 280);
  });

  it("evidence stamps carry url+time+source+seat:taskId+sha256+length; degraded never stamps clean", () => {
    const { gate: g, now } = allowGate();
    const served = runRetrievalTestOnly(
      { seat: "seeker", capability: "web_search", operation: "search", args: {}, cwd: "/tmp", taskId: "t1", scopePaths: [], target: "q" },
      { gate: g, now, runner: () => ({ status: 0, stdout: "clean body", stderr: "" }) },
    );
    assert.equal(served.outcome, "served");
    assert.equal(served.stamp?.url, "q");
    assert.equal(served.stamp?.retrievedAt, "2026-09-30T00:00:00.000Z");
    assert.equal(served.stamp?.sessionProvenance, "seeker:t1");
    assert.equal(served.stamp?.contentHash.length, 64);
    assert.ok((served.stamp?.contentLength ?? 0) > 0);
    const degraded = runRetrievalTestOnly(
      { seat: "seeker", capability: "web_search", operation: "search", args: {}, cwd: "/tmp", taskId: "t2", scopePaths: [], target: "q", acceptanceCritical: false },
      { gate: g, now, runner: () => ({ status: 0, stdout: "subscribe to continue reading", stderr: "" }) },
    );
    assert.equal(degraded.stamp, undefined);
    assert.ok(degraded.failureTrail.some((f) => f.status === "suspected-degraded"));
  });
});

describe("F11 recall live (tgo-dakp)", () => {
  it("RECALL_BACKEND stays UNSELECTED; the live selection is the labeled file-index floor", () => {
    assert.match(RECALL_BACKEND, /UNSELECTED/);
    assert.match(RECALL_BACKEND_SELECTION, /file-index/);
    assert.match(RECALL_BACKEND_SELECTION, /probe pending/);
  });

  it("file-index loads vault raw/*.md with sources; missing vault reads empty", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-recall-"));
    mkdirSync(join(dir, "raw"), { recursive: true });
    writeFileSync(join(dir, "raw", "e1.md"), "pi runs seats, see https://example.com/seats", "utf8");
    const { readdirSync, readFileSync } = FS;
    const entries = loadFileIndexEntries(dir, {
      readdirSync: (d) => readdirSync(d),
      readFileSync: (f, e) => readFileSync(f, e as BufferEncoding),
      extractLinks: (t) => t.match(/https?:\/\/[^\s)]+/g) ?? [],
    });
    assert.deepEqual(entries.map((e) => e.id), ["e1.md"]);
    assert.deepEqual(entries[0]?.sources, ["https://example.com/seats"]);
    assert.deepEqual(loadFileIndexEntries(join(dir, "missing"), {
      readdirSync: () => { throw new Error("nope"); },
      readFileSync: () => "",
      extractLinks: (t: string) => [t],
    }), []);
  });

  it("recall queries return sourced results; read returns content+sources", async () => {
    const entries = [
      { id: "e1.md", content: "pi runs seats", sources: ["https://example.com/seats"] },
      { id: "e2.md", content: "unrelated note", sources: [] as string[] },
    ];
    assert.deepEqual(searchRecall(entries, "seats").map((h) => h.id), ["e1.md"]);
    assert.deepEqual(searchRecall(entries, "seats")[0]?.sources, ["https://example.com/seats"]);
    const [recall, read] = buildMemoryTools(() => entries);
    const out = await recall?.execute("c1", { query: "seats" }, undefined, undefined, { cwd: "/tmp" } as never) as { content: Array<{ text: string }> };
    assert.match(out.content[0]?.text ?? "", /e1\.md/);
    assert.match(out.content[0]?.text ?? "", /https:\/\/example\.com\/seats/);
    const one = await read?.execute("c2", { id: "e1.md" }, undefined, undefined, { cwd: "/tmp" } as never) as { content: Array<{ text: string }> };
    assert.match(one.content[0]?.text ?? "", /pi runs seats/);
    const missing = await read?.execute("c3", { id: "nope.md" }, undefined, undefined, { cwd: "/tmp" } as never) as { content: Array<{ text: string }> };
    assert.match(missing.content[0]?.text ?? "", /no entry/);
  });

  it("user-primary reaches recall through the gate", () => {
    const g = gate();
    assert.ok((USER_PRIMARY_TOOLS as readonly string[]).includes("memory_recall"));
    const d = g.decide({ seat: "user-primary", tool: "memory_recall", operation: "recall", args: { query: "x" }, cwd: "/tmp", taskId: "t", scopePaths: [] });
    assert.equal(d.outcome, "allow");
  });
});

describe("F12 archive store (tgo-dakp)", () => {
  it("taskArchive keys the store; append+read round-trips and persists", () => {
    assert.equal(taskArchive("t1").key, "task-archive:t1");
    const dir = mkdtempSync(join(tmpdir(), "dispatch-archive-"));
    const store = createArchiveStore(resolveArchiveRoot(dir));
    assert.match(store.disclosure, /path-\(a\)/);
    appendArchive(store, "t1", { title: "note", body: "session evidence", sources: ["https://example.com/e"] }, () => "2026-09-30T00:00:00.000Z");
    const full = readArchive(store, "t1", "seeker");
    assert.equal(full.scope, "seeker-full");
    assert.equal(full.entries[0]?.body, "session evidence");
    assert.deepEqual(listArchives(store), ["t1"]);
    // Persistence: reopen from disk.
    const reopened = createArchiveStore(resolveArchiveRoot(dir));
    assert.equal(readArchive(reopened, "t1", "writer").entries.length, 1);
  });

  it("dispatcher/expert read list-only with the pinned bound; writer reads full", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-archive-"));
    const store = createArchiveStore(dir);
    appendArchive(store, "t2", { title: "long", body: "y".repeat(600), sources: [] }, () => "2026-09-30T00:00:00.000Z");
    const listed = readArchive(store, "t2", "expert");
    assert.equal(listed.projected, true);
    assert.equal(listed.entries[0]?.body.length, 280);
    assert.match(listed.disclosure, /280/);
    assert.equal(readArchive(store, "t2", "writer").projected, false);
  });

  it("purge refuses without a user disposition; traversal task ids refuse; headless writes refuse", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-archive-"));
    const store = createArchiveStore(dir);
    assert.throws(() => purgeTaskArchive(store, "t", false), /user-only/);
    assert.throws(() => appendArchive(store, "../evil", { title: "x", body: "y", sources: [] }, () => "now"), /taskId/);
    const [read, write] = buildArchiveTools(() => store, { headless: () => true });
    void read;
    const out = await write?.execute("c", { taskId: "t", title: "x", body: "y" }, undefined, undefined, { cwd: dir } as never) as { content: Array<{ text: string }> };
    assert.match(out.content[0]?.text ?? "", /zero sidecars/);
  });

  it("gate denies expert archive writes; allows seeker task-scoped writes", () => {
    const g = gate();
    const denied = g.decide({ seat: "expert", tool: "ctx_archive_write", operation: "append", args: { taskId: "t" }, cwd: "/tmp", taskId: "t", scopePaths: [] });
    assert.equal(denied.outcome, "deny-and-log");
    const allowed = g.decide({ seat: "seeker", tool: "ctx_archive_write", operation: "append", args: { taskId: "t" }, cwd: "/tmp", taskId: "t", scopePaths: [] });
    assert.equal(allowed.outcome, "allow");
  });

  it("path-(a) disclosure records the pin; nothing beyond it applies", () => {
    assert.match(PATH_A_DISCLOSURE, /SCHED-05/);
    assert.match(PATH_A_DISCLOSURE, /no config writes beyond the pin/);
  });
});

describe("F15/F16 live review routing (tgo-dakp)", () => {
  it("heavy designated with the injected council sink convenes-or-escalates, never silently approves", () => {
    const out = routeTierReview(
      "heavy",
      { output: "The price is $4 per 1M.", caseId: "h-live", promotion: "proposed", kind: "designated" },
      buildCouncilSink(),
    );
    assert.equal(out.verification, "council");
    if (out.verification === "council") {
      assert.equal(out.gate.council?.convened, false);
      assert.match(out.disclosure, /CANDIDATE/);
      assert.ok(out.gate.findings.length > 0, "cold-read attribution rides the live path");
    }
  });

  it("routine reviews stay expert-solo; designated without a sink refuses", () => {
    const routine = routeTierReview("standard", { output: "I will check the file next.", caseId: "r", promotion: "proposed", kind: "routine" });
    assert.equal(routine.verification, "review-gate");
    assert.throws(() => runReviewGate({ kind: "designated", output: "x", caseId: "d", promotion: "proposed" }), /council sink/);
  });
});
