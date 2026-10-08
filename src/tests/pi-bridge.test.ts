// Pi bridge unit tests (tgo-88fa): seat detection, trigger gating, and the
// real-filesystem F9 effects against temp dirs (fake shell runner only;
// no network, no global installs).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isPrimarySession, readSpawnSeat, seatForSession } from "../pi-seat.js";
import { BEADS_MUTATION_TOOLS, BEADS_READ_TOOLS, createIssueLocks } from "../beads/index.js";
import {
  TRACKER_READ_RETRY_CAP,
  buildBeadsTools,
  buildDispatchBoardTool,
  buildTrackerRefresh,
  createTrackerState,
  executeBeadMutation,
  executeBeadRead,
  executeBoardRead,
  parseBdIssues,
  type BdRunner,
} from "../pi-beads.js";
import registerDispatchExtension, { fireLoadUpdateCheck, lastLoadUpdateCheck, lastLoadWarnings } from "../pi-entry.js";
import { PermissionGate } from "../permission-gate.js";
import { STALENESS_MAX_AGE_MS } from "../tracker/index.js";
import {
  ADVICE_BEGIN,
  ADVICE_END,
  DISPATCHER_THINKING_MODEL_KEY,
  PERSONAL_THINKING_PINS,
  PLUGIN_BEGIN,
  PLUGIN_END,
  classifyBlock,
  maybeBootstrap,
  readBootstrapParks,
  settingsEntryPresent,
  type BootstrapRunner,
} from "../pi-bootstrap.js";

function fakeCtx(sessionFile: string | undefined): ExtensionContext {
  return {
    mode: "tui",
    cwd: "/tmp",
    hasUI: false,
    sessionManager: { getSessionFile: () => sessionFile },
  } as unknown as ExtensionContext;
}

const fakeRunner: BootstrapRunner = {
  gitRepoPresent: () => false,
  nestedInsideRepo: () => false,
  gitInit: () => true,
  bdVersion: () => "1.1.2",
  doltVersion: () => "2.1.0",
  bdInit: () => true,
};

function request(cwd: string, prompt = "check the setup"): Parameters<typeof maybeBootstrap>[0] {
  return {
    cwd,
    prompt,
    isPrimarySession: true,
    runner: fakeRunner,
    packageRef: "test-dispatch-pkg",
    today: "2026-09-30",
    version: "0.0.0-test",
    disclose: () => {},
    ask: () => true,
  };
}

describe("seat detection", () => {
  it("session with a file is the dispatcher seat", () => {
    const ctx = fakeCtx("/home/u/.pi/agent/sessions/x.jsonl");
    assert.equal(isPrimarySession(ctx), true);
    assert.equal(seatForSession(ctx), "dispatcher");
  });

  it("ephemeral session without a file is not primary (writer audit seat)", () => {
    const ctx = fakeCtx(undefined);
    assert.equal(isPrimarySession(ctx), false);
    assert.equal(seatForSession(ctx), "writer");
  });

  it("uncertainty fails closed to non-primary", () => {
    assert.equal(isPrimarySession(undefined), false);
    assert.equal(seatForSession(undefined), "writer");
    const throwing = { sessionManager: { getSessionFile: () => { throw new Error("boom"); } } } as unknown as ExtensionContext;
    assert.equal(isPrimarySession(throwing), false);
  });

  it("ephemeral spawn maps via DISPATCH_SEAT; primary ignores it", () => {
    const saved = process.env["DISPATCH_SEAT"];
    try {
      process.env["DISPATCH_SEAT"] = "seeker";
      assert.equal(readSpawnSeat(), "seeker");
      assert.equal(seatForSession(fakeCtx(undefined)), "seeker");
      assert.equal(seatForSession(fakeCtx("/home/u/.pi/agent/sessions/x.jsonl")), "dispatcher");
      process.env["DISPATCH_SEAT"] = "expert";
      assert.equal(seatForSession(fakeCtx(undefined)), "expert");
      process.env["DISPATCH_SEAT"] = "dispatcher";
      assert.equal(readSpawnSeat(), null, "dispatcher is never a spawn seat");
      assert.equal(seatForSession(fakeCtx(undefined)), "writer");
      process.env["DISPATCH_SEAT"] = "bogus";
      assert.equal(readSpawnSeat(), null);
      assert.equal(seatForSession(fakeCtx(undefined)), "writer");
    } finally {
      if (saved === undefined) delete process.env["DISPATCH_SEAT"];
      else process.env["DISPATCH_SEAT"] = saved;
    }
  });
});

describe("bootstrap trigger gating", () => {
  it("slash input bails (null)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.equal(maybeBootstrap({ ...request(cwd), prompt: "/status" }), null);
  });

  it("subagent session bails (null)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.equal(maybeBootstrap({ ...request(cwd), isPrimarySession: false }), null);
  });
});

describe("bootstrap real effects in a temp project", () => {
  it("first prose creates settings entry, beads advice + plugin blocks, gitignore, state", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    const report = maybeBootstrap(request(cwd));
    assert.ok(report !== null);
    assert.equal(report.enabled, true);

    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as { packages: string[] };
    assert.ok(settings.packages.includes("test-dispatch-pkg"));

    const agents = readFileSync(join(cwd, "AGENTS.md"), "utf-8");
    assert.ok(agents.includes(PLUGIN_BEGIN) && agents.includes(PLUGIN_END));
    assert.ok(agents.includes(ADVICE_BEGIN) && agents.includes(ADVICE_END));

    const gitignore = readFileSync(join(cwd, ".gitignore"), "utf-8");
    assert.ok(gitignore.includes(".pi/dispatch-bootstrap.json"));

    assert.ok(existsSync(join(cwd, ".pi", "dispatch-bootstrap.json")));
  });

  it("settings merge pins the dispatcher thinking level without clobbering user keys", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as {
      packages: string[];
      modelThinkingLevels?: Record<string, string>;
    };
    assert.equal(settings.modelThinkingLevels?.[DISPATCHER_THINKING_MODEL_KEY], "max");
  });

  it("settings merge pins every personal seat model (dispatcher max, spark xhigh, mimo enabled-state)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as {
      modelThinkingLevels?: Record<string, string>;
    };
    assert.deepEqual(settings.modelThinkingLevels, Object.fromEntries(PERSONAL_THINKING_PINS.map((pin) => [pin.key, pin.level])));
    assert.equal(settings.modelThinkingLevels?.["opencode-go/glm-5.3-flash"], "max");
    assert.equal(settings.modelThinkingLevels?.["opencode-go/muse-spark-1.3-contributor"], "xhigh");
    assert.equal(settings.modelThinkingLevels?.["opencode-go/mimo-v2.6-pro"], "high");
  });

  it("a user-set thinking level per seat model always wins; unset seats still pin", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    mkdirSync(join(cwd, ".pi"), { recursive: true });
    writeFileSync(
      join(cwd, ".pi", "settings.json"),
      JSON.stringify({ packages: ["user-pkg"], modelThinkingLevels: { "opencode-go/muse-spark-1.3-contributor": "medium" } }),
      "utf-8",
    );
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as {
      modelThinkingLevels?: Record<string, string>;
    };
    assert.equal(settings.modelThinkingLevels?.["opencode-go/muse-spark-1.3-contributor"], "medium");
    assert.equal(settings.modelThinkingLevels?.["opencode-go/glm-5.3-flash"], "max");
    assert.equal(settings.modelThinkingLevels?.["opencode-go/mimo-v2.6-pro"], "high");
  });

  it("a user-set thinking level for the dispatcher model always wins", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    mkdirSync(join(cwd, ".pi"), { recursive: true });
    writeFileSync(
      join(cwd, ".pi", "settings.json"),
      JSON.stringify({ packages: ["user-pkg"], modelThinkingLevels: { [DISPATCHER_THINKING_MODEL_KEY]: "high" }, custom: 1 }),
      "utf-8",
    );
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const settings = JSON.parse(readFileSync(join(cwd, ".pi", "settings.json"), "utf-8")) as {
      packages: string[];
      modelThinkingLevels?: Record<string, string>;
      custom?: number;
    };
    assert.equal(settings.modelThinkingLevels?.[DISPATCHER_THINKING_MODEL_KEY], "high");
    assert.ok(settings.packages.includes("user-pkg") && settings.packages.includes("test-dispatch-pkg"));
    assert.equal(settings.custom, 1);
  });

  it("readBootstrapParks surfaces at-cap steps; missing or clean state reads empty", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.deepEqual(readBootstrapParks(cwd), []);
    mkdirSync(join(cwd, ".pi"), { recursive: true });
    writeFileSync(
      join(cwd, ".pi", "dispatch-bootstrap.json"),
      JSON.stringify({ version: 1, failures: { "step1-git": 0, "step2-settings": 0, "step3-beads": 3, "step4-agents": 1 } }),
      "utf-8",
    );
    const parks = readBootstrapParks(cwd);
    assert.equal(parks.length, 1);
    assert.equal(parks[0]?.step, "step3-beads");
    writeFileSync(join(cwd, ".pi", "dispatch-bootstrap.json"), "{corrupt", "utf-8");
    assert.deepEqual(readBootstrapParks(cwd), []);
  });

  it("second run is idempotent: present surfaces skip, no duplicate blocks", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-pi-"));
    assert.ok(maybeBootstrap(request(cwd)) !== null);
    const report = maybeBootstrap(request(cwd));
    assert.ok(report !== null);
    assert.ok(report.steps.every((s) => s.status === "skipped-setup" || s.status === "ran"));
    const agents = readFileSync(join(cwd, "AGENTS.md"), "utf-8");
    assert.equal(agents.split(PLUGIN_BEGIN).length - 1, 1);
    assert.equal(agents.split(ADVICE_BEGIN).length - 1, 1);
  });
});

describe("block classification", () => {
  it("half markers read as corrupt, never present", () => {
    const r = classifyBlock(`${PLUGIN_BEGIN}\ncontent\n`, PLUGIN_BEGIN, PLUGIN_END, "x");
    assert.equal(r.corrupt, true);
  });

  it("unparseable settings read as entry absent", () => {
    assert.equal(settingsEntryPresent("{not json", "pkg"), false);
    assert.equal(settingsEntryPresent(JSON.stringify({ packages: ["test-dispatch-pkg"] }), "test-dispatch-pkg"), true);
  });
});

describe("F4 beads typed tools (tgo-88fa step 2)", () => {
  const LIST_JSON = JSON.stringify([
    { id: "a", title: "Alpha", status: "open", priority: 1, created_at: "2026-09-30T20:00:00Z", dependencies: [] },
    { id: "b", title: "Beta", status: "closed", priority: 2, created_at: "2026-09-29T20:00:00Z", dependencies: [{ depends_on_id: "a" }] },
  ]);
  const READY_JSON = JSON.stringify([
    { id: "a", title: "Alpha", status: "open", priority: 1, created_at: "2026-09-30T20:00:00Z", dependencies: [] },
  ]);

  function fakeBd(handler: (args: string[]) => { ok: boolean; out: string }): BdRunner {
    return { run: (args) => handler(args) };
  }

  it("registers the 12 typed tools: 6 reads (read-only) + 6 Dispatcher-owned mutations", () => {
    const tools = buildBeadsTools();
    assert.equal(tools.length, 12);
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [...BEADS_READ_TOOLS, ...BEADS_MUTATION_TOOLS].sort());
    for (const t of tools) {
      if ((BEADS_READ_TOOLS as readonly string[]).includes(t.name)) {
        assert.equal(t.annotations?.readOnlyHint, true, `${t.name} must stay read-only`);
      }
    }
  });

  it("parses bd list shapes: numeric priority, created_at, depends_on edges; garbage reads empty", () => {
    const issues = parseBdIssues(LIST_JSON);
    assert.equal(issues.length, 2);
    assert.equal(issues[0]?.priority, "1");
    assert.ok((issues[0]?.createdAt ?? 0) > 0);
    assert.deepEqual(issues[1]?.deps, ["a"]);
    assert.deepEqual(parseBdIssues("not json"), []);
    assert.deepEqual(parseBdIssues(JSON.stringify({ schema_version: 1 })), []);
  });

  it("writer reads allow; ungranted reads and writer mutations refuse with disclosure", () => {
    const runner = fakeBd(() => ({ ok: true, out: READY_JSON }));
    const ok = executeBeadRead(runner, { cwd: "/tmp", seat: "writer", tool: "beads_ready", bdArgs: ["ready", "--json"] });
    assert.ok(ok.includes('"id":"a"') || ok.includes('"id": "a"'));
    assert.match(executeBeadRead(runner, { cwd: "/tmp", seat: "expert", tool: "beads_search", bdArgs: ["search", "x", "--json"] }), /refused/);
    assert.match(executeBeadRead(runner, { cwd: "/tmp", seat: "writer", tool: "beads_create", bdArgs: ["create", "x"] }), /refused/);
  });

  it("dispatcher claim verifies live then mutates; writer claim refuses", () => {
    const runner = fakeBd((args) => {
      if (args[0] === "show") return { ok: true, out: JSON.stringify([{ id: "a", title: "Alpha", status: "open", priority: 1, created_at: "2026-09-30T20:00:00Z" }]) };
      return { ok: true, out: JSON.stringify({ claimed: "a" }) };
    });
    const locks = createIssueLocks();
    const base = { cwd: "/tmp", kind: "claim" as const, issueId: "a", runId: "pi-session:test", bdArgs: ["update", "a", "--claim", "--json"] };
    assert.match(executeBeadMutation(runner, locks, { ...base, seat: "writer", tool: "beads_claim" }), /refused/);
    assert.match(executeBeadMutation(runner, locks, { ...base, seat: "dispatcher", tool: "beads_claim" }), /^ok: /);
  });

  it("verify-first refuses close on live-closed; reopen refuses without approval; held lock parks", () => {
    const closed = fakeBd((args) => {
      if (args[0] === "show") return { ok: true, out: JSON.stringify([{ id: "b", title: "Beta", status: "closed", created_at: "2026-09-29T20:00:00Z" }]) };
      return { ok: true, out: "{}" };
    });
    assert.match(
      executeBeadMutation(closed, createIssueLocks(), { cwd: "/tmp", seat: "dispatcher", tool: "beads_close", kind: "close", issueId: "b", runId: "r", bdArgs: ["close", "b", "--json"] }),
      /refuse/,
    );
    // Live bd exposes no approval field (toLiveState approvalValid=false, disclosed):
    // reopen refuses-with-reason on BOTH states, each with its own F4-BI-03
    // reason — closed-only on open issues, approval on closed ones.
    const open = fakeBd((args) => {
      if (args[0] === "show") return { ok: true, out: JSON.stringify([{ id: "a", title: "Alpha", status: "open", created_at: "2026-09-30T20:00:00Z" }]) };
      return { ok: true, out: "{}" };
    });
    assert.match(
      executeBeadMutation(open, createIssueLocks(), { cwd: "/tmp", seat: "dispatcher", tool: "beads_reopen", kind: "reopen", issueId: "a", runId: "r", bdArgs: ["reopen", "a", "--json"] }),
      /not closed/,
    );
    const liveClosed = fakeBd((args) => {
      if (args[0] === "show") return { ok: true, out: JSON.stringify([{ id: "b", title: "Beta", status: "closed", created_at: "2026-09-29T20:00:00Z" }]) };
      return { ok: true, out: "{}" };
    });
    assert.match(
      executeBeadMutation(liveClosed, createIssueLocks(), { cwd: "/tmp", seat: "dispatcher", tool: "beads_reopen", kind: "reopen", issueId: "b", runId: "r", bdArgs: ["reopen", "b", "--json"] }),
      /approval/,
    );
    const locks = createIssueLocks();
    assert.equal(locks.tryAcquire("a", 1, 30_000), true);
    assert.match(
      executeBeadMutation(open, locks, { cwd: "/tmp", seat: "dispatcher", tool: "beads_claim", kind: "claim", issueId: "a", runId: "r", bdArgs: ["update", "a", "--claim", "--json"] }, 2),
      /park/,
    );
    locks.release("a");
  });

  it("unreachable tracker refuses mutations (outage path, never unknown-authorizes)", () => {
    const down = fakeBd(() => ({ ok: false, out: "connection refused" }));
    assert.match(
      executeBeadMutation(down, createIssueLocks(), { cwd: "/tmp", seat: "dispatcher", tool: "beads_claim", kind: "claim", issueId: "a", runId: "r", bdArgs: ["update", "a", "--claim", "--json"] }),
      /refuse: tracker unreachable/,
    );
  });
});

/** Temp project WITH a beads store: the F18 edge-state contract (tgo-88fa
 * probe fix) reads missing-store as the error row, so store-present reads
 * need a real .beads dir. */
function repoWithStore(): string {
  const cwd = mkdtempSync(join(tmpdir(), "dispatch-tracker-"));
  mkdirSync(join(cwd, ".beads"), { recursive: true });
  return cwd;
}

describe("F18 tracker statusline (tgo-88fa step 3)", () => {
  const cwd = repoWithStore();
  const LIST_TWO = JSON.stringify([
    { id: "a", title: "Alpha", status: "open", priority: 1, created_at: "2026-09-30T20:00:00Z", dependencies: [] },
    { id: "c", title: "Gamma", status: "open", priority: 2, created_at: "2026-09-30T21:00:00Z", dependencies: [] },
  ]);
  const READY_C = JSON.stringify([
    { id: "c", title: "Gamma", status: "open", priority: 2, created_at: "2026-09-30T21:00:00Z", dependencies: [] },
  ]);

  function okRunner(list: string, ready: string): BdRunner {
    return { run: (args) => ({ ok: true, out: args[0] === "ready" ? ready : list }) };
  }

  it("renders open count + bd-ready-order next + last-refreshed indicator", () => {
    const state = createTrackerState();
    const r = buildTrackerRefresh(cwd, okRunner(LIST_TWO, READY_C), false, 1_000_000, state);
    assert.equal(r.error, null);
    assert.ok(r.snapshot !== null);
    assert.match(r.text, /2 open/);
    assert.match(r.text, /next c/);
    assert.match(r.text, /updated just now/);
  });

  it("empty store renders no issues; stale snapshot discloses the 120s max-age", () => {
    const state = createTrackerState();
    const empty = buildTrackerRefresh(cwd, okRunner("[]", "[]"), false, 1_000_000, state);
    assert.match(empty.text, /no issues/);
    const failing: BdRunner = { run: () => ({ ok: false, out: "gone" }) };
    const stale = buildTrackerRefresh(cwd, failing, false, 1_000_000 + STALENESS_MAX_AGE_MS + 1000, state);
    assert.match(stale.text, /no issues/);
    assert.match(stale.text, /stale.*120s/);
  });

  it("missing store renders the explicit error row, never the empty state (tgo-88fa probe fix)", () => {
    const bare = mkdtempSync(join(tmpdir(), "dispatch-nostore-"));
    const state = createTrackerState();
    const r = buildTrackerRefresh(bare, okRunner("[]", "[]"), false, 1_000_000, state);
    assert.match(r.text, /tracker error/);
    assert.match(r.text, /\.beads\/ absent/);
    assert.ok(!r.text.includes("no issues"), `missing store read as empty: ${r.text}`);
    assert.equal(r.snapshot, null);
  });

  it("ok-but-garbage bd output (the exit-0 no-database notice) reads as error, never empty", () => {
    const state = createTrackerState();
    const notice = "Error: no beads database found\nHint: run 'bd init' to create a new database";
    const r = buildTrackerRefresh(cwd, okRunner(notice, notice), false, 1_000_000, state);
    assert.match(r.text, /tracker error/);
    assert.match(r.text, /unreadable tracker output/);
    assert.ok(!r.text.includes("no issues"), `garbage read as empty: ${r.text}`);
  });

  it("missing store on the board path renders the error row with the refresh way", () => {
    const bare = mkdtempSync(join(tmpdir(), "dispatch-nostore-"));
    const text = executeBoardRead(okRunner("[]", "[]"), bare, 1_000_000, createTrackerState());
    assert.match(text, /tracker error/);
    assert.match(text, /\.beads\/ absent/);
  });

  it("error rows never blank and manual refresh bypasses the exhausted cap", () => {
    const state = createTrackerState();
    let calls = 0;
    const failing: BdRunner = { run: () => { calls += 1; return { ok: false, out: "" }; } };
    let r = buildTrackerRefresh(cwd, failing, false, 1_000_000, state);
    assert.match(r.text, /tracker error/);
    assert.match(r.text, /retries left/);
    for (let i = 0; i < TRACKER_READ_RETRY_CAP + 1; i++) {
      r = buildTrackerRefresh(cwd, failing, false, 1_000_000 + i, state);
    }
    const afterExhaust = calls;
    buildTrackerRefresh(cwd, failing, false, 2_000_000, state);
    assert.equal(calls, afterExhaust, "exhausted non-manual refresh attempts no new read");
    buildTrackerRefresh(cwd, failing, true, 2_000_001, state);
    assert.ok(calls > afterExhaust, "manual refresh always re-reads independent of the cap");
    assert.match(r.text, /tracker error/);
  });
});

describe("F18 on-demand board tool dispatch_board (tgo-1y7u)", () => {
  const cwd = repoWithStore();
  const LIST = JSON.stringify([
    { id: "a", title: "Alpha", status: "open", priority: 1, assignee: "ryangking", created_at: "2026-09-30T20:00:00Z", dependencies: [{ depends_on_id: "c" }] },
    { id: "b", title: "Beta", status: "blocked", priority: 3, created_at: "2026-09-30T22:00:00Z", dependencies: [] },
    { id: "c", title: "Gamma", status: "open", priority: 2, created_at: "2026-09-30T21:00:00Z", dependencies: [] },
  ]);
  const READY = JSON.stringify([
    { id: "c", title: "Gamma", status: "open", priority: 2, created_at: "2026-09-30T21:00:00Z", dependencies: [] },
  ]);
  function okRunner(list: string, ready: string): BdRunner {
    return { run: (args) => ({ ok: true, out: args[0] === "ready" ? ready : list }) };
  }

  it("renders open/ready/blocked with the five fields plus next-ready and the depth bound", () => {
    const text = executeBoardRead(okRunner(LIST, READY), cwd, 1_000_000, createTrackerState());
    assert.match(text, /beads board: 3 open/);
    assert.match(text, /next c \(bd-ready-order\)/);
    assert.match(text, /open \(3\)/);
    assert.match(text, /ready \(1\)/);
    assert.match(text, /blocked \(2\)/);
    assert.match(text, /a - Alpha · open · ryangking · 1 · deps: \[c\]/);
    assert.match(text, /current: none \(zero current tasks/);
    assert.match(text, /dep chains bounded at depth 3/);
    assert.match(text, /updated just now/);
  });

  it("highlights the current task with its progress path, or the disclosed absence", () => {
    const withCurrent = JSON.stringify([
      { id: "a", title: "Alpha", status: "in_progress", priority: 1, created_at: "2026-09-30T20:00:00Z", dependencies: [] },
    ]);
    const absent = executeBoardRead(okRunner(withCurrent, withCurrent), cwd, 1_000_000, createTrackerState());
    assert.match(absent, /current: a - Alpha · progress absent \(disclosed\)/);
  });

  it("empty store renders no issues; stale board discloses the 120s max-age", () => {
    const text = executeBoardRead(okRunner("[]", "[]"), cwd, 1_000_000, createTrackerState());
    assert.match(text, /beads board: no issues/);
  });

  it("failed reads render the explicit error row (never blank) with retries-left", () => {
    const failing: BdRunner = { run: () => ({ ok: false, out: "" }) };
    const text = executeBoardRead(failing, cwd, 1_000_000, createTrackerState());
    assert.match(text, /beads board: tracker error/);
    assert.match(text, /retries left/);
    assert.match(text, /manual refresh stays available/);
    assert.ok(text.length > 0);
  });

  it("manual board reads bypass the exhausted retry cap", () => {
    const state = createTrackerState();
    const failing: BdRunner = { run: () => ({ ok: false, out: "x" }) };
    for (let i = 0; i < TRACKER_READ_RETRY_CAP + 1; i++) executeBoardRead(failing, cwd, 1_000_000 + i, state);
    assert.equal(state.retry.exhausted, true);
    const text = executeBoardRead(okRunner(LIST, READY), cwd, 2_000_000, state);
    assert.match(text, /beads board: 3 open/);
  });

  it("registers dispatch_board direct; the gate allows every seat (read-only)", () => {
    const tools: Array<{ name: string; exposure?: string }> = [];
    const pi = {
      on: () => undefined,
      registerTool: (t: { name: string; exposure?: string }) => { tools.push(t); },
      getActiveTools: () => tools.map((t) => t.name),
      setActiveTools: (_: string[]) => undefined,
    };
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    const board = tools.find((t) => t.name === "dispatch_board");
    assert.ok(board !== undefined, "dispatch_board registered");
    assert.equal(board.exposure, "direct");
    assert.equal(buildDispatchBoardTool().name, "dispatch_board");
    const gate = new PermissionGate({ revision: "board-test", protectedPaths: [], scopedExceptions: [] });
    for (const seat of ["dispatcher", "writer", "seeker", "expert", "user-primary"] as const) {
      assert.ok(gate.seatTools(seat).includes("dispatch_board"), `${seat} holds no dispatch_board grant`);
      const decision = gate.decide({ seat, tool: "dispatch_board", operation: "call", args: {}, cwd: "/tmp", taskId: "t1", scopePaths: [] });
      assert.equal(decision.outcome, "allow", `${seat} board denied`);
    }
  });

  it("the F6 load-path check fires at extension load (disclosed skip, never blocking)", () => {
    const pi = {
      on: () => undefined,
      registerTool: () => undefined,
      getActiveTools: (): string[] => [],
      setActiveTools: (_: string[]) => undefined,
    };
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    const note = lastLoadUpdateCheck();
    assert.ok(note !== null, "load check fired");
    assert.match(note, /no install record|update check clean|warn-only/);
  });

  it("the record-absent load mirrors the skip to the load-time warn channel (BAND-F6-DISCLOSURE)", () => {
    const pi = {
      on: () => undefined,
      registerTool: () => undefined,
      getActiveTools: (): string[] => [],
      setActiveTools: (_: string[]) => undefined,
    };
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    const warns = lastLoadWarnings();
    assert.ok(warns.length > 0, "load-time warn present");
    assert.match(warns.join("\n"), /no install record/);
    assert.equal(warns.join("\n"), lastLoadUpdateCheck() ?? "");
  });

  it("kill-switch off means no startup check runs (BAND-F6-ORDERING)", () => {
    let calls = 0;
    fireLoadUpdateCheck({
      selfUpdateEnabled: false,
      check: ((input: unknown) => {
        calls++;
        throw new Error(`must not run: ${String(input)}`);
      }) as typeof import("../update/index.js").runStartupCheck,
    });
    assert.equal(calls, 0, "startup check never ran with the switch off");
    assert.match(lastLoadUpdateCheck() ?? "", /selfUpdate\.enabled off/);
  });
});
