// Phase-4 build-binding slice 2: the remaining services (memory/context,
// retrieval, skills/style, vision/tracker) route through the plugin's
// production caller (tool.execute.before) with durable decision-log effects.
//
// Authority: PLAN section 8, Phase-3 exit clause + dispatch-4mw.19
// build-binding slice 2. Pi-era src/ is untouched; the port is additive.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  setupDispatchPlugin,
  type HostSessionEvent,
  type HostSessionInfo,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";

interface Harness {
  tool: (event: ToolExecuteEvent) => void;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
}

async function harness(): Promise<Harness> {
  const lines: string[] = [];
  const tools: Array<(event: ToolExecuteEvent) => void> = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const sessions = new Map<string, HostSessionInfo>([
    ["ses-1", { sessionID: "ses-1", directory: ROOT, projectDirectory: ROOT }],
  ]);
  // Deterministic posture evidence: an absent fixture base, so the setup
  // assertion never depends on the machine's ~/.config state (F12-WC-01).
  const absentBase = join(mkdtempSync(join(tmpdir(), "dispatch-slice2-")), "magic-context");
  await setupDispatchPlugin(
    {
      appVersion: "test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(listener): void {
        tools.push(listener);
      },
      onHostEvent(_types, listener): void {
        hosts.push(listener);
      },
      getSession(query: { readonly sessionID: string }): HostSessionInfo | undefined {
        return sessions.get(query.sessionID);
      },
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    },
    new MemoryGrantRegistry(),
    ROOT,
    { magicConfig: { configBase: absentBase } },
  );
  await hosts[0]?.({ type: "session.created", data: { sessionID: "ses-1" } });
  const tool = tools[0] as (event: ToolExecuteEvent) => void;
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    tool,
    kinds: () => parsed().map((p) => p.kind),
    data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
  };
}

function call(tool: (e: ToolExecuteEvent) => void, input: Record<string, unknown>): void {
  tool({ tool: "test-tool", input, sessionID: "ses-1" });
}

describe("Phase-4 BINDING slice2 memory/context: admission + recall + posture + gates", () => {
  it("staged entry with source link and scope stamp admits", async () => {
    const h = await harness();
    call(h.tool, {
      vaultStage: { content: "x", sourceLink: "s", scopeStamp: "t", status: "UNVERIFIED" },
    });
    assert.equal(h.data("memory.admission")[0]?.["admitted"], true);
  });

  it("link-less staging is refused by tag, never thrown", async () => {
    const h = await harness();
    call(h.tool, {
      vaultStage: { content: "x", sourceLink: null, scopeStamp: null, status: "UNVERIFIED" },
    });
    assert.equal(h.data("memory.admission")[0]?.["admitted"], false);
  });

  it("recall searches injected entries and logs ids", async () => {
    const h = await harness();
    call(h.tool, {
      vaultRecall: {
        entries: [{ id: "m1", content: "alpha recall note", sources: ["s1"] }],
        query: "alpha",
      },
    });
    assert.deepEqual(h.data("memory.recall")[0]?.["ids"], ["m1"]);
  });

  it("unverified posture resolves to the native-owned fallback with disclosure", async () => {
    const h = await harness();
    call(h.tool, { contextPosture: { magicAvailable: false } });
    // [0] is the setup assertion (absent fixture → fail-safe); [1] is the
    // ROUTED line under test — a route regression must fail here, not hide
    // behind the setup line.
    const lines = h.data("context.posture");
    assert.equal(lines.length, 2);
    assert.equal(lines[0]?.["posture"], "native-owned");
    assert.equal(lines[1]?.["posture"], "native-owned");
    assert.ok(typeof lines[1]?.["disclosure"] === "string");
  });

  it("automatic archive promotion is refused by tag; headless sidecars refused", async () => {
    const h = await harness();
    call(h.tool, { archivePromotion: { path: "automatic" } });
    assert.equal(h.data("context.promotion.refused").length, 1);
    assert.equal(h.data("context.promotion").length, 0);
    call(h.tool, { headlessSidecars: ["historian"] });
    assert.equal(h.data("context.sidecars.refused").length, 1);
    call(h.tool, { headlessSidecars: [] });
    assert.equal(h.data("context.sidecars")[0]?.["count"], 0);
  });
});

describe("Phase-4 BINDING slice2 retrieval: matrix + stamps + fallback", () => {
  it("seat matrix: seeker allows fetch, writer fetch is approved-only", async () => {
    const h = await harness();
    call(h.tool, { retrievalAccess: { seat: "seeker", op: "fetch" } });
    call(h.tool, { retrievalAccess: { seat: "writer", op: "fetch" } });
    assert.equal(h.data("retrieval.access")[0]?.["access"], "allow");
    assert.equal(h.data("retrieval.access")[1]?.["access"], "approved-only");
  });

  it("evidence stamp binds sha256; empty URL refused by tag", async () => {
    const h = await harness();
    call(h.tool, {
      evidenceStamp: { url: "https://x.test", retrievedAt: "t", content: "abc" },
    });
    assert.equal(typeof h.data("retrieval.stamp")[0]?.["sha256"], "string");
    call(h.tool, { evidenceStamp: { url: " ", retrievedAt: "t", content: "abc" } });
    assert.equal(h.data("retrieval.stamp.refused").length, 1);
  });

  it("failure falls down-chain verbatim; exhaustion parks critical", async () => {
    const h = await harness();
    call(h.tool, { retrievalFailure: { tier: "native-websearch", status: "429", lane: "search" } });
    assert.equal(h.data("retrieval.fallback")[0]?.["next"], "donsetch-search");
    call(h.tool, { retrievalFailure: { tier: "exa-mcp", status: "429" } });
    assert.equal(h.data("retrieval.fallback")[1]?.["next"], null);
    call(h.tool, { exhaustion: "critical" });
    assert.equal(h.data("retrieval.exhaustion")[0]?.["outcome"], "stop-branch");
    call(h.tool, { paidRoute: { explicitAuthorization: false } });
    assert.equal(h.data("retrieval.paid")[0]?.["route"], "off");
  });
});

describe("Phase-4 BINDING slice2 skills/style: roster + budgets + sandwich", () => {
  it("roster carries seat names plus the any-seat skill; over-cap budget discloses", async () => {
    const h = await harness();
    call(h.tool, { skillRoster: "writer" });
    const roster = h.data("skills.roster")[0]?.["skills"] as string[];
    assert.ok(roster.includes("tdd") && roster.includes("verify-before-claim"));
    call(h.tool, { promptBudget: { tokens: 1200 } });
    assert.equal(h.data("skills.budget")[0]?.["status"], "refused");
  });

  it("style sandwich pins the 159-word core verbatim top and bottom", async () => {
    const h = await harness();
    call(h.tool, { styleSandwich: "body" });
    assert.equal(h.data("style.sandwich")[0]?.["coreWords"], 159);
    assert.equal(h.data("style.sandwich")[0]?.["pinnedWords"], 159);
    call(h.tool, {
      styleLint: { spans: [{ text: "Short line.", carvedOut: false }] },
    });
    assert.equal(h.data("style.lint")[0]?.["count"], 0);
  });
});

describe("Phase-4 BINDING slice2 vision/tracker: consult + stamp + board", () => {
  it("bounded seeker consult routes; empty consult refused by tag", async () => {
    const h = await harness();
    // Stage B (dispatch-9hw): the vision-blind Dispatcher routes the
    // bounded Seeker consult (the personal preset's Dispatcher is
    // vision-capable, so blindness is explicit here).
    call(h.tool, { visionConsult: { images: ["img1"], brief: "observe X", dispatcherMultimodal: false } });
    assert.equal(h.data("vision.consult")[0]?.["images"], 1);
    call(h.tool, { visionConsult: { images: [], brief: "observe X" } });
    assert.equal(h.data("vision.consult.refused").length, 1);
  });

  it("stamped description carries the eyes seat; tracker board matches statusline", async () => {
    const h = await harness();
    call(h.tool, {
      visionStamp: {
        description: "a chart",
        imageRefs: ["img1"],
        provenance: { images: ["img1"], seat: "seeker", when: "t" },
      },
    });
    assert.equal(h.data("vision.stamp")[0]?.["seat"], "seeker");
    call(h.tool, {
      trackerBoard: {
        issues: [
          { id: "b1", title: "t", status: "ready", assignee: "d", priority: 1, readyRank: 0 },
          { id: "b2", title: "t", status: "blocked", assignee: "d", priority: 2 },
        ],
        currentId: null,
        progressFile: null,
        lastRefreshed: "t",
      },
    });
    const board = h.data("tracker.board")[0];
    assert.equal(board?.["ready"], 1);
    assert.equal(board?.["openCount"], 2);
    assert.equal(board?.["nextReady"], "b1");
  });

  it("scope throw still preempts slice-2 routing", async () => {
    const h = await harness();
    assert.throws(
      () =>
        call(h.tool, {
          path: "/etc/passwd",
          vaultRecall: { entries: [], query: "x" },
        }),
      /G3-SCOPE-BLOCK/,
    );
    assert.equal(h.data("memory.recall").length, 0);
  });
});
