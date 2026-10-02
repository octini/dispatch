// F1 delegation layer tests (tgo-88fa work item 5): envelope, budgets,
// report contract, spawn seam, cancel. Fake runner only; no pi subprocess.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import {
  buildDispatchTaskTool,
  buildEnvelopePrompt,
  buildSubagentSystemPrompt,
  cancelDelegate,
  checkDelegateBudget,
  createDelegateLedger,
  type BudgetVerdict,
  isCancelled,
  parseDelegateReport,
  recordSpawn,
  runDelegate,
  settleSpawn,
  DELEGATE_GLOBAL_CEILING,
  DELEGATE_SEAT_CEILINGS,
  MAX_REPAIR_CYCLES,
  type DelegateLedger,
  type DispatchEnvelope,
  type SpawnHandle,
  type SpawnRunner,
} from "../pi-delegate.js";
import { validateReuse } from "../sessions/index.js";

function envelope(over: Partial<DispatchEnvelope> = {}): DispatchEnvelope {
  return {
    taskId: "t1",
    seat: "seeker",
    objective: "read the named file and report",
    touchSet: "named.txt",
    requirements: "bounded snippet",
    evidence: "file bytes",
    omissions: "none",
    constraints: "read-only",
    returnContract: "",
    repairCycle: 0,
    specRevision: "dispatch-spec rev pending",
    ...over,
  };
}

function fakeRunner(handler: (cmd: string, args: string[], opts: { cwd: string; env: Record<string, string | undefined> }) => {
  code: number | null; out: string; err: string;
}): SpawnRunner & { calls: Array<{ cmd: string; args: string[]; env: Record<string, string | undefined> }>; kills: number } {
  const calls: Array<{ cmd: string; args: string[]; env: Record<string, string | undefined> }> = [];
  let kills = 0;
  const runner: SpawnRunner = {
    start(cmd, args, opts) {
      calls.push({ cmd, args, env: opts.env });
      let killed = false;
      return {
        pid: 99999,
        get killed() {
          return killed;
        },
        wait() {
          const r = handler(cmd, args, opts);
          return Promise.resolve(r);
        },
        kill() {
          killed = true;
          kills += 1;
        },
      };
    },
  };
  return { ...runner, calls, get kills() { return kills; } };
}

const REPORT = "STATUS: done\nCHANGES: none\nVERIFIED: file bytes\nGAPS: none";

function dispatcherCtx(cwd = "/tmp"): ExtensionContext {
  return {
    mode: "tui", cwd, hasUI: false,
    sessionManager: { getSessionFile: () => "/home/u/.pi/agent/sessions/x.jsonl" },
  } as unknown as ExtensionContext;
}

function parkedText(v: BudgetVerdict): string {
  assert.ok("parked" in v, "expected a parked verdict");
  return v.parked;
}

async function runTool(tool: ToolDefinition, params: unknown, ctx: ExtensionContext): Promise<string> {
  const exec = tool.execute as (...a: unknown[]) => Promise<{ content: Array<{ text: string }> }>;
  const res = await exec("t", params, undefined, undefined, ctx);
  return res.content[0]?.text ?? "";
}

function writerCtx(cwd = "/tmp"): ExtensionContext {
  return {
    mode: "tui", cwd, hasUI: false,
    sessionManager: { getSessionFile: () => undefined },
  } as unknown as ExtensionContext;
}

describe("F1 envelope: sole channel with every field", () => {
  it("carries identity, objective, evidence-with-omissions, constraints, return contract, repair accounting", () => {
    const text = buildEnvelopePrompt(envelope(), "/repo");
    for (const needle of ["task=t1", "seat=seeker", "Objective:", "Touch set:", "Requirements:", "Evidence (with omissions):", "Omissions:", "Constraints:", "Return contract:", "STATUS / CHANGES / VERIFIED / GAPS", "cycle=0 of max 2", "sole channel"]) {
      assert.ok(text.includes(needle), `envelope misses ${needle}`);
    }
  });

  it("system prompt builds the seat core per delegatable seat", () => {
    for (const seat of ["writer", "seeker", "expert"] as const) {
      const { prompt } = buildSubagentSystemPrompt(seat, "dispatch-spec rev pending");
      assert.ok(prompt.includes(`Seat ${seat}`), `${seat} core missing`);
    }
  });
});

describe("F5 minimal budget surface: repair cycles + ceilings", () => {
  it("pins hold: global-8, per-seat 3/3/2, repair max 2", () => {
    assert.equal(DELEGATE_GLOBAL_CEILING, 8);
    assert.deepEqual(DELEGATE_SEAT_CEILINGS, { writer: 3, seeker: 3, expert: 2 });
    assert.equal(MAX_REPAIR_CYCLES, 2);
  });

  it("seat ceiling parks the 4th writer; the global ceiling binds when configured", () => {
    const ledger = createDelegateLedger();
    for (let i = 0; i < 3; i++) recordSpawn(ledger, "writer", `w${i}`, 0);
    assert.match(parkedText(checkDelegateBudget(ledger, "writer", "w3", 0)), /ceiling 3 binds/);
    // Seat maxima sum to 8 (3+3+2), so at the default the seat ceilings bind
    // first; the machine-wide ceiling governs when configured lower.
    const mixed = createDelegateLedger();
    recordSpawn(mixed, "writer", "m0", 0);
    recordSpawn(mixed, "seeker", "m1", 0);
    assert.match(parkedText(checkDelegateBudget(mixed, "expert", "e2", 0, 2)), /global-2 ceiling binds/);
  });

  it("repair-cycle accounting refuses past initial + 2", () => {
    const ledger = createDelegateLedger();
    assert.ok("spawn" in checkDelegateBudget(ledger, "writer", "t", 2));
    assert.match(parkedText(checkDelegateBudget(ledger, "writer", "t", 3)), /initial \+ at most two/);
  });

  it("cancelled tasks park; counters increment on spawn and release on settle", () => {
    const ledger = createDelegateLedger();
    recordSpawn(ledger, "seeker", "t1", 1);
    assert.equal(ledger.active.length, 1);
    assert.equal(ledger.repairUsed["t1"], 1);
    settleSpawn(ledger, "t1");
    assert.equal(ledger.active.length, 0);
    assert.equal(ledger.completed, 1);
    assert.equal(ledger.repairUsed["t1"], 1, "repair marks persist past settle");
  });
});

describe("report contract: STATUS/CHANGES/VERIFIED/GAPS or park", () => {
  it("full report parses; missing sections name themselves", () => {
    assert.deepEqual(parseDelegateReport(REPORT), { ok: true, missing: [] });
    const bad = parseDelegateReport("STATUS: x\nCHANGES: y");
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.missing, ["VERIFIED", "GAPS"]);
  });
});

describe("runDelegate: budget → spawn → report, every outcome has text", () => {
  // F3 live enforcement: direct runDelegate callers carry the workflow
  // context (tiny plan-task with its compact record here); absent workflow
  // refuses fail-closed before budget/spawn (covered in workflow.test.ts).
  function tinyWorkflow(): { tier: "tiny"; approval: null; compact: { revision: string; intent: string; boundaries: string; acceptance: string; tinyJustification: string; beadsLink: string; tasksMdEntry: false }; impact: null; waiverKinds: string[] } {
    return {
      tier: "tiny", approval: null,
      compact: {
        revision: "spec-r1", intent: "read the named file and report", boundaries: "touches named.txt only",
        acceptance: "report carries STATUS/CHANGES/VERIFIED/GAPS", beadsLink: "bd-1",
        tinyJustification: "bounded-touch-set named file; explicit-transformation read; reversibility revert-clean; deterministic-verification report sections",
        tasksMdEntry: false,
      },
      impact: null, waiverKinds: [],
    };
  }
  it("happy path spawns pi --no-session with DISPATCH_SEAT and returns the report", async () => {
    const runner = fakeRunner(() => ({ code: 0, out: REPORT, err: "" }));
    const ledger = createDelegateLedger();
    const text = await runDelegate(runner, ledger, new Map(), { envelope: envelope(), cwd: "/repo", workflow: tinyWorkflow() });
    assert.match(text, /^ok: dispatch_task t1 \(seeker\) returned report:/);
    assert.ok(text.includes("STATUS: done"));
    assert.equal(runner.calls.length, 1);
    assert.equal(runner.calls[0]?.cmd, "pi");
    assert.ok(runner.calls[0]?.args.includes("--no-session"), "sole headless channel flag");
    assert.equal(runner.calls[0]?.env["DISPATCH_SEAT"], "seeker", "seat identity reaches the spawn");
    assert.equal(ledger.active.length, 0, "slot releases on settle");
    assert.equal(ledger.completed, 1, "budget counter increments");
  });

  it("non-zero exit errors with reason; section-less output parks", async () => {
    const failing = fakeRunner(() => ({ code: 1, out: "", err: "boom" }));
    const t1 = await runDelegate(failing, createDelegateLedger(), new Map(), { envelope: envelope(), cwd: "/repo", workflow: tinyWorkflow() });
    assert.match(t1, /^error: dispatch_task t1.*exited 1/);
    const thin = fakeRunner(() => ({ code: 0, out: "did the thing", err: "" }));
    const t2 = await runDelegate(thin, createDelegateLedger(), new Map(), { envelope: envelope(), cwd: "/repo", workflow: tinyWorkflow() });
    assert.match(t2, /^park:.*misses STATUS,CHANGES,VERIFIED,GAPS/);
  });

  it("ceiling-bound work never spawns", async () => {
    const runner = fakeRunner(() => ({ code: 0, out: REPORT, err: "" }));
    const ledger = createDelegateLedger();
    recordSpawn(ledger, "seeker", "m0", 0);
    const text = await runDelegate(runner, ledger, new Map(), { envelope: envelope(), cwd: "/repo", workflow: tinyWorkflow() }, 1);
    assert.match(text, /^park:.*global-1 ceiling binds/);
    assert.equal(runner.calls.length, 0, "bound work launches nothing");
  });
});

describe("cancel: killable spawn, artifacts preserved, never reused", () => {
  it("kill stops the spawn, parks the branch, bars the task id", () => {
    const ledger = createDelegateLedger();
    recordSpawn(ledger, "writer", "t9", 0);
    let killed = false;
    const handle: SpawnHandle = { pid: 1, killed: false, wait: () => Promise.resolve({ code: null, out: "", err: "" }), kill() { killed = true; } };
    const handles = new Map([["t9", handle]]);
    const outcome = cancelDelegate(ledger, handles, "t9");
    assert.equal(killed, true);
    assert.equal(outcome.artifactsPreserved, true);
    assert.equal(outcome.rollbackPromised, false);
    assert.equal(outcome.parkedBranch, "t9");
    assert.equal(isCancelled(ledger, "t9"), true);
    assert.match(parkedText(checkDelegateBudget(ledger, "writer", "t9", 0)), /only on user instruction as a fresh task id/);
  });

  it("cancelled sessions are never reused (F5-DS-03 bar)", () => {
    const identity = { model: "m", variant: "v", preset: "p", seatConfig: "s", toolsSkills: "t", hostVersion: "h" };
    const v = validateReuse({
      hasProgress: true, runTerminal: false, overBudget: false,
      identity: { ...identity }, expectedIdentity: { ...identity },
      permissionNarrowed: false, status: "cancelled", seat: "writer",
    });
    assert.equal(v.eligible, false);
  });
});

describe("dispatch_task tool: Dispatcher-owned only", () => {
  it("registers as dispatch_task", () => {
    assert.equal(buildDispatchTaskTool().name, "dispatch_task");
  });

  it("non-dispatcher sessions are refused without launch", async () => {
    const saved = process.env["DISPATCH_SEAT"];
    try {
      delete process.env["DISPATCH_SEAT"];
      const runner = fakeRunner(() => ({ code: 0, out: REPORT, err: "" }));
      const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map() , ledgerFile: null });
      const res = await runTool(tool, { seat: "seeker", taskId: "t1", objective: "o" }, writerCtx());
      assert.match(res, /Dispatcher-owned/);
      assert.equal(runner.calls.length, 0, "refused work launches nothing");
    } finally {
      if (saved === undefined) delete process.env["DISPATCH_SEAT"];
      else process.env["DISPATCH_SEAT"] = saved;
    }
  });

  it("dispatcher validates seat and identity before launch", async () => {
    const runner = fakeRunner(() => ({ code: 0, out: REPORT, err: "" }));
    const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map() , ledgerFile: null });
    const bad = await runTool(tool, { seat: "dispatcher", taskId: "t1", objective: "o" }, dispatcherCtx());
    assert.match(bad, /writer\|seeker\|expert/);
    const thin = await runTool(tool, { seat: "seeker", objective: "o" }, dispatcherCtx());
    assert.match(thin, /needs taskId and objective/);
    assert.equal(runner.calls.length, 0);
  });
});
