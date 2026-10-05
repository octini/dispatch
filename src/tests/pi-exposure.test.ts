// Per-seat tool exposure tests (tgo-88fa; Pi 0.99.x exposure/setActiveTools/prepareLoadout).
//
// seatExposure is optimization only: the tool_call gate REMAINS the
// enforcement. These tests pin the narrowed active sets per seat against the
// live-observed 0.99.2 registered inventory (headless probe 2026-09-30:
// builtins read/bash/powershell/edit/write/grep/find/ls + codemode/tool_search
// model-only; no web_search/fetch/crawl, no shell_* builtins).
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import registerDispatchExtension, { lastLoadWarnings, seatExposure } from "../pi-entry.js";
import { buildDispatchTaskTool } from "../pi-delegate.js";
import { PermissionGate, seatToolNames } from "../permission-gate.js";

/** Live-observed 0.99.2 registered names (headless --no-session probe). */
const LIVE_REGISTERED = [
  "read", "bash", "powershell", "edit", "write", "grep", "find", "ls",
  "beads_show", "beads_list", "beads_ready", "beads_blocked", "beads_search", "beads_memories",
  "beads_create", "beads_update", "beads_claim", "beads_close", "beads_reopen", "beads_dep",
  "dispatch_task", "dispatch_status", "codemode", "tool_search",
];

/** Post-load inventory: Dispatch-registered tools join the host set at load
 * (immediate-refresh), so per-seat narrowing sees them. */
const POST_LOAD_REGISTERED = [
  ...LIVE_REGISTERED,
  "dispatch_git_log", "dispatch_git_show", "dispatch_git_status", "dispatch_git_rev_parse", "dispatch_git_ls_files",
];

interface CapturedTool {
  name: string;
  exposure?: string;
  prepareLoadout?: (loadout: unknown) => unknown;
}

function fakePi() {
  const handlers = new Map<string, (event: unknown, ctx: unknown) => unknown>();
  const tools: CapturedTool[] = [];
  let active: string[] = [...LIVE_REGISTERED];
  return {
    handlers,
    tools,
    on(event: string, handler: (event: unknown, ctx: unknown) => unknown) {
      handlers.set(event, handler);
    },
    registerTool(tool: CapturedTool) {
      tools.push(tool);
    },
    getAllTools() {
      // Faithful to the host: registration-time tools join the inventory
      // before session_start narrows (immediate-refresh, no /reload).
      const names = [...LIVE_REGISTERED];
      for (const t of tools) if (!names.includes(t.name)) names.push(t.name);
      return names.map((name) => ({ name, exposure: "direct" as const }));
    },
    getActiveTools() {
      return [...active];
    },
    setActiveTools(names: string[]) {
      active = [...names];
    },
    fire(event: string, e: unknown, ctx: unknown) {
      return handlers.get(event)?.(e, ctx);
    },
  };
}

function fakeCtx(sessionFile: string | undefined) {
  return {
    cwd: "/tmp/pi-probe",
    hasUI: false,
    mode: "headless",
    sessionManager: { getSessionFile: () => sessionFile },
    ui: { notify: () => undefined },
  };
}

describe("seatExposure derives the active set from the seat configs", () => {
  it("dispatcher keeps beads mutations + dispatch_task + reads direct", () => {
    const { active, ignored } = seatExposure("dispatcher", LIVE_REGISTERED);
    assert.ok(active.includes("dispatch_task"));
    assert.ok(active.includes("beads_create"));
    assert.ok(active.includes("beads_show"));
    assert.ok(active.includes("read"));
    assert.ok(!active.includes("edit"));
    assert.ok(!active.includes("bash"));
    // No registered counterpart on 0.99.2: retrieval builtins + bare "dispatch".
    assert.ok(ignored.includes("web_search"));
    assert.ok(ignored.includes("web_fetch"));
    assert.ok(ignored.includes("dispatch"));
    // Retrieval-first order where the API carries order.
    assert.ok(active.indexOf("beads_show") < active.indexOf("dispatch_task"));
  });

  it("writer keeps edit/write/read/beads-read + git wrappers + bash; mutations and dispatch hidden", () => {
    const { active } = seatExposure("writer", LIVE_REGISTERED);
    for (const t of ["edit", "write", "read", "dispatch_status", "beads_show", "beads_list", "bash"]) {
      assert.ok(active.includes(t), `writer missing ${t}`);
    }
    for (const t of ["beads_create", "beads_update", "dispatch_task"]) {
      assert.ok(!active.includes(t), `writer leaks ${t}`);
    }
  });

  it("seeker is read-only with no shell: edit/mutations/bash all out", () => {
    const { active, ignored } = seatExposure("seeker", POST_LOAD_REGISTERED);
    for (const t of ["read", "grep", "beads_show", "beads_list", "dispatch_git_log", "dispatch_git_show", "dispatch_git_status", "dispatch_git_rev_parse", "dispatch_git_ls_files"]) {
      assert.ok(active.includes(t), `seeker missing ${t}`);
    }
    for (const t of ["edit", "write", "beads_create", "dispatch_task", "bash"]) {
      assert.ok(!active.includes(t), `seeker leaks ${t}`);
    }
    // Bounded-shell logical tools have no 0.99.2 registered counterpart.
    assert.ok(ignored.includes("shell_git_show"));
    assert.ok(ignored.includes("shell_rg"));
  });

  it("expert is read/review only", () => {
    const { active } = seatExposure("expert", POST_LOAD_REGISTERED);
    for (const t of ["read", "grep", "beads_show", "dispatch_git_log", "dispatch_git_show", "dispatch_git_status", "dispatch_git_rev_parse", "dispatch_git_ls_files"]) {
      assert.ok(active.includes(t), `expert missing ${t}`);
    }
    for (const t of ["edit", "beads_create", "dispatch_task", "bash"]) {
      assert.ok(!active.includes(t), `expert leaks ${t}`);
    }
  });

  it("every exposed name is a registered name (setActiveTools never guesses)", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert", "user-primary"] as const) {
      const { active } = seatExposure(seat, LIVE_REGISTERED);
      for (const name of active) assert.ok(LIVE_REGISTERED.includes(name), `${seat} exposes unknown ${name}`);
      assert.deepEqual([...active].sort(), [...new Set(active)].sort(), `${seat} exposes duplicates`);
    }
  });

  it("dispatch_board stays ignored until the host registers it, then exposes per seat config (tgo-1y7u)", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert", "user-primary"] as const) {
      const pre = seatExposure(seat, LIVE_REGISTERED);
      assert.ok(pre.ignored.includes("dispatch_board"), `${seat} should ignore the unregistered board`);
      const post = seatExposure(seat, [...LIVE_REGISTERED, "dispatch_board"]);
      assert.ok(post.active.includes("dispatch_board"), `${seat} should expose the registered board`);
    }
  });

  it("exposure matches the seat configs exactly (single-source rule)", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert", "user-primary"] as const) {
      const { active, ignored } = seatExposure(seat, LIVE_REGISTERED);
      const configured = seatToolNames(seat);
      assert.deepEqual(
        [...active, ...ignored].sort(),
        [...configured].sort(),
        `${seat} exposure drifts from its seat config`,
      );
    }
  });
});

describe("bridge registration carries explicit direct exposure", () => {
  it("every Dispatch tool registers direct with a prepareLoadout on the orchestrator", () => {
    const pi = fakePi();
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    assert.ok(pi.tools.length >= 19, `expected 12 beads + dispatch_task + dispatch_status + 5 git, got ${pi.tools.length}`);
    for (const tool of pi.tools) {
      assert.equal(tool.exposure, "direct", `${tool.name} lacks explicit direct exposure`);
    }
    const task = pi.tools.find((t) => t.name === "dispatch_task");
    assert.equal(typeof task?.prepareLoadout, "function");
  });

  it("dispatch_task prepareLoadout lists each spawned seat's toolset", () => {
    const tool = buildDispatchTaskTool();
    assert.equal(tool.exposure, "direct");
    const changes = (
      tool.prepareLoadout as (loadout: unknown) => { descriptions: Record<string, string> }
    )({ declared: [], callable: [], registered: [] });
    const text = changes.descriptions["dispatch_task"] ?? "";
    for (const seat of ["writer", "seeker", "expert"] as const) {
      assert.ok(text.includes(seat), `prepareLoadout omits ${seat}`);
      for (const name of seatToolNames(seat).slice(0, 3)) {
        assert.ok(text.includes(name), `prepareLoadout omits ${seat} tool ${name}`);
      }
    }
  });
});

describe("session_start narrows the live active set per seat", () => {
  const savedSeat = process.env["DISPATCH_SEAT"];
  beforeEach(() => {
    delete process.env["DISPATCH_SEAT"];
  });
  afterEach(() => {
    if (savedSeat === undefined) delete process.env["DISPATCH_SEAT"];
    else process.env["DISPATCH_SEAT"] = savedSeat;
  });

  it("primary session narrows to the user-primary set (dispatcher union bash)", () => {
    const pi = fakePi();
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    pi.fire("session_start", {}, fakeCtx("/tmp/pi-probe/sessions/x.json"));
    const active = pi.getActiveTools();
    assert.ok(active.includes("dispatch_task"));
    assert.ok(active.includes("beads_create"));
    assert.ok(active.includes("bash"));
    assert.ok(!active.includes("edit"));
    assert.ok(!active.includes("write"));
  });

  it("user-primary dispatch_task passes gate+exposure: the spawn proceeds", () => {
    const { active } = seatExposure("user-primary", LIVE_REGISTERED);
    assert.ok(active.includes("dispatch_task"));
    assert.ok(active.includes("bash"));
    const gate = new PermissionGate({ revision: "exposure-probe", protectedPaths: [], scopedExceptions: [] });
    const d = gate.decide({
      seat: "user-primary",
      tool: "dispatch_task",
      operation: "delegate",
      args: { seat: "writer" },
      cwd: "/tmp/pi-probe",
      taskId: "t-expo",
      scopePaths: [],
    });
    assert.equal(d.outcome, "allow");
  });

  it("session_start surfaces a persisted bootstrap park as a load-time warning (F9-BS-14 visibility)", () => {
    const cwd = mkdtempSync(join(tmpdir(), "dispatch-park-"));
    mkdirSync(join(cwd, ".pi"), { recursive: true });
    writeFileSync(
      join(cwd, ".pi", "dispatch-bootstrap.json"),
      JSON.stringify({ version: 1, failures: { "step1-git": 0, "step2-settings": 0, "step3-beads": 3, "step4-agents": 0 } }),
      "utf-8",
    );
    const pi = fakePi();
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    pi.fire("session_start", {}, { ...fakeCtx("/tmp/pi-probe/sessions/x.json"), cwd });
    assert.ok(
      lastLoadWarnings().some((w) => w.includes("step3-beads") && w.includes("parked")),
      `park invisible at load: ${JSON.stringify(lastLoadWarnings())}`,
    );
  });

  it("DISPATCH_SEAT=seeker spawn does NOT see edit/mutation tools", () => {
    process.env["DISPATCH_SEAT"] = "seeker";
    const pi = fakePi();
    registerDispatchExtension(pi as unknown as Parameters<typeof registerDispatchExtension>[0]);
    pi.fire("session_start", {}, fakeCtx(undefined));
    const active = pi.getActiveTools();
    assert.ok(active.includes("read"));
    assert.ok(active.includes("beads_show"));
    for (const t of ["edit", "write", "beads_create", "dispatch_task", "bash"]) {
      assert.ok(!active.includes(t), `seeker spawn sees ${t}`);
    }
  });
});
