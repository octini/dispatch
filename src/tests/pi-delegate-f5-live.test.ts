// F5 PRODUCTION-ACTIVE proofs (tgo-kyve Horowitz fixes): the machinery fires
// on the LIVE path — the session-map writer populates from real settles, the
// reuse consult runs on the next dispatch, dispatch_cancel works live, real
// crashes ride the recovery loop, the pre-launch escalate blocks, approvals
// compose with the task lineage, verdict codes are structural, and budgets
// persist across a simulated restart. Fake runner only; temp dirs for files.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import {
  buildDispatchCancelTool,
  buildDispatchTaskTool,
  cancelDelegate,
  createDelegateLedger,
  isCancelled,
  ledgerFilePath,
  loadDelegateLedger,
  mergeFileLedger,
  readSessionEntry,
  resolveReuseVerdict,
  runDelegate,
  saveDelegateLedger,
  type DelegateLedger,
  type DispatchEnvelope,
  type SpawnRunner,
} from "../pi-delegate.js";
import { validateReuse, type ReuseState } from "../sessions/index.js";
import type { CombinedApproval } from "../workflow/gates.js";
import { PermissionGate, seatToolNames } from "../permission-gate.js";
import { seatExposure } from "../pi-entry.js";

const REPORT = "STATUS: done\nCHANGES: none\nVERIFIED: file bytes\nGAPS: none";
const REV = "dispatch-spec rev pending";

const IDENT = {
  model: "m1", variant: "v1", preset: "work", seatConfig: "s1", toolsSkills: "t1", hostVersion: "h1",
};

function partial(over: Partial<ReuseState> = {}): ReuseState {
  return {
    hasProgress: true, runTerminal: false, overBudget: false,
    identity: { ...IDENT }, expectedIdentity: { ...IDENT },
    permissionNarrowed: false, status: "partial", seat: "seeker",
    ...over,
  };
}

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
    specRevision: REV,
    ...over,
  };
}

function tinyWorkflow(): { tier: "tiny"; approval: null; compact: { revision: string; intent: string; boundaries: string; acceptance: string; tinyJustification: string; beadsLink: string; tasksMdEntry: false }; impact: null; waiverKinds: string[] } {
  return {
    tier: "tiny", approval: null,
    compact: {
      revision: REV, intent: "read the named file and report", boundaries: "touches named.txt only",
      acceptance: "report carries STATUS/CHANGES/VERIFIED/GAPS", beadsLink: "bd-1",
      tinyJustification: "bounded-touch-set named file; explicit-transformation read; reversibility revert-clean; deterministic-verification report sections",
      tasksMdEntry: false,
    },
    impact: null, waiverKinds: [],
  };
}

function approval(over: Partial<CombinedApproval> = {}): CombinedApproval {
  return {
    taskId: "tA", specRevision: REV,
    requirementsRevision: "req-r2", planRevision: "plan-r1",
    requirementsText: "requirements", executionPlan: "plan",
    expertCoversRequirements: true, expertCoversPlan: true,
    consequentialChoices: [],
    ...over,
  };
}

function standardWorkflow(appr: CombinedApproval): { tier: "standard"; approval: CombinedApproval; compact: null; impact: null; waiverKinds: string[] } {
  return { tier: "standard", approval: appr, compact: null, impact: null, waiverKinds: [] };
}

function scripted(outcomes: Array<{ code: number | null; out: string; err: string }>): SpawnRunner & { calls: number } {
  let i = 0;
  let calls = 0;
  return {
    get calls() { return calls; },
    start() {
      calls += 1;
      return {
        pid: 99999,
        killed: false,
        wait() {
          const r = outcomes[Math.min(i, outcomes.length - 1)] ?? { code: 0, out: REPORT, err: "" };
          i += 1;
          return Promise.resolve(r);
        },
        kill() { /* scripted handle ignores kill */ },
      };
    },
  };
}

function dispatcherCtx(cwd: string): ExtensionContext {
  return {
    mode: "tui", cwd, hasUI: false,
    sessionManager: { getSessionFile: () => "/home/u/.pi/agent/sessions/x.jsonl" },
  } as unknown as ExtensionContext;
}

async function runTool(tool: ToolDefinition, params: unknown, ctx: ExtensionContext): Promise<string> {
  const exec = tool.execute as (...a: unknown[]) => Promise<{ content: Array<{ text: string }> }>;
  const res = await exec("t", params, undefined, undefined, ctx);
  return res.content[0]?.text ?? "";
}

function stdParams(taskId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    seat: "writer", taskId, objective: "implement", touchSet: "src/a.ts",
    requirements: "r", evidence: "e", tier: "standard", specRevision: REV,
    approval: {
      requirementsRevision: "req-r2", planRevision: "plan-r1",
      requirementsText: "requirements", executionPlan: "plan",
      expertCoversRequirements: true, expertCoversPlan: true,
      consequentialChoicesSurfaced: true,
    },
    ...extra,
  };
}

describe("PRODUCTION writer: real settles populate the session map (no manual record)", () => {
  it("a crash with captured output records partial; the next dispatch consults and reuses", async () => {
    const ledger = createDelegateLedger();
    const crashing = scripted([{ code: 1, out: "STATUS: half\nCHANGES: x", err: "boom" }]);
    const first = await runDelegate(crashing, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(first, /^error: dispatch_task t1/);
    const entry = readSessionEntry(ledger, "t1");
    assert.notEqual(entry, null, "the live settle wrote the map");
    assert.equal(entry?.status, "partial");
    assert.equal(entry?.hasProgress, true);
    assert.equal(entry?.sessionId, "t1");
    assert.ok(typeof entry?.updatedAt === "string" && entry.updatedAt.length > 0, "timestamp recorded");
    assert.ok(typeof entry?.model === "string" && entry.model.length > 0, "model recorded");
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const second = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(second, /^ok: dispatch_task t1/);
    assert.match(second, /reuse: continuing prior session/, "the consult ran on the next dispatch");
    assert.equal(runner.calls, 1);
  });

  it("a clean success records completed; the same id never reuses after", async () => {
    const ledger = createDelegateLedger();
    const first = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(first, /^ok:/);
    assert.equal(readSessionEntry(ledger, "t1")?.status, "completed");
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const second = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(second, /^refuse: dispatch_task t1 not launched/);
    assert.match(second, /never reused/);
    assert.equal(runner.calls, 0, "completed work launches nothing again");
  });
});

describe("PRODUCTION recovery: dispatch_task crashes ride the loop live", () => {
  it("two crashes then success returns ok with the ledger charged", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom-1" },
      { code: 1, out: "", err: "boom-2" },
      { code: 0, out: REPORT, err: "" },
    ]);
    const tool = buildDispatchTaskTool({ runner, ledger, handles: new Map(), ledgerFile: null });
    const text = await runTool(tool, stdParams("tR"), dispatcherCtx("/tmp"));
    assert.match(text, /^ok: dispatch_task tR/);
    assert.match(text, /recovery attempt 2 of max 2/);
    assert.equal(runner.calls, 3, "initial + two automatic recoveries on the tool path");
    assert.equal(ledger.recoveryUsed["tR"], 2);
  });

  it("three crashes escalate from dispatch_task with the state record", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom-1" },
      { code: 1, out: "", err: "boom-2" },
      { code: 1, out: "", err: "boom-3" },
    ]);
    const tool = buildDispatchTaskTool({ runner, ledger, handles: new Map(), ledgerFile: null });
    const text = await runTool(tool, stdParams("tR"), dispatcherCtx("/tmp"));
    assert.match(text, /^escalate: dispatch_task tR crash/);
    assert.match(text, /clear path/, "the terminal escalate discloses the user-clear path");
    assert.equal(runner.calls, 3, "never a fourth automatic attempt");
  });
});

describe("PRODUCTION cancel: dispatch_cancel works on the live path", () => {
  it("registers as dispatch_cancel and is Dispatcher-owned", () => {
    assert.equal(buildDispatchCancelTool().name, "dispatch_cancel");
  });

  it("named cancel kills, bars, and blocks the next dispatch of the id", async () => {
    const ledger = createDelegateLedger();
    let killed = false;
    const handles = new Map([["tC", {
      pid: 1, killed: false,
      wait: () => Promise.resolve({ code: null, out: "", err: "" }),
      kill() { killed = true; },
    }]]);
    const cancel = buildDispatchCancelTool({ ledger, handles, ledgerFile: null });
    const out = await runTool(cancel, { taskId: "tC" }, dispatcherCtx("/tmp"));
    assert.match(out, /^ok: dispatch_cancel tC stopped/);
    assert.match(out, /artifacts and evidence preserved/);
    assert.match(out, /no rollback promised/);
    assert.equal(killed, true);
    assert.equal(isCancelled(ledger, "tC"), true);
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const tool = buildDispatchTaskTool({ runner, ledger, handles: new Map(), ledgerFile: null });
    const again = await runTool(tool, stdParams("tC"), dispatcherCtx("/tmp"));
    assert.match(again, /cancelled task tC restarts only on user instruction as a fresh task id/);
    assert.equal(runner.calls, 0, "the cancelled id never relaunches");
  });

  it("dispatch_cancel is reachable through gate+exposure on the dispatcher path; other seats deny at the gate", async () => {
    // Exposure: the dispatcher toolset declares it; no other seat does, so
    // the model sees it only in dispatcher sessions even when registered.
    assert.ok(seatToolNames("dispatcher").includes("dispatch_cancel"));
    const exposed = seatExposure("dispatcher", [...seatToolNames("dispatcher")]);
    assert.ok(exposed.active.includes("dispatch_cancel"));
    for (const seat of ["writer", "seeker", "expert"] as const) {
      assert.ok(!seatToolNames(seat).includes("dispatch_cancel"));
      const hidden = seatExposure(seat, [...seatToolNames(seat), "dispatch_cancel"]);
      assert.ok(!hidden.active.includes("dispatch_cancel"), `${seat} leaks dispatch_cancel`);
    }
    // Gate: the live spawned shape (taskId-only args, empty scope) allows
    // for the dispatcher and user-primary (dispatcher grants + bash) and
    // denies for writer/seeker/expert.
    const gate = new PermissionGate({ revision: "reachability", protectedPaths: [], scopedExceptions: [] });
    const allow = gate.decide({
      seat: "dispatcher", tool: "dispatch_cancel", operation: "call",
      args: { taskId: "tC" }, cwd: "/tmp", taskId: "t", scopePaths: [],
    });
    assert.equal(allow.outcome, "allow");
    const upAllow = gate.decide({
      seat: "user-primary", tool: "dispatch_cancel", operation: "call",
      args: { taskId: "tC" }, cwd: "/tmp", taskId: "t", scopePaths: [],
    });
    assert.equal(upAllow.outcome, "allow");
    for (const seat of ["writer", "seeker", "expert"] as const) {
      const denied = gate.decide({
        seat, tool: "dispatch_cancel", operation: "call",
        args: { taskId: "tC" }, cwd: "/tmp", taskId: "t", scopePaths: [],
      });
      assert.equal(denied.outcome, "deny-and-log", `${seat} must deny at the gate`);
    }
    // Executes: the dispatcher call runs; a non-dispatcher call refuses.
    const ledger = createDelegateLedger();
    const cancel = buildDispatchCancelTool({ ledger, handles: new Map(), ledgerFile: null });
    const out = await runTool(cancel, { taskId: "tC" }, dispatcherCtx("/tmp"));
    assert.match(out, /^ok: dispatch_cancel tC stopped/);
    assert.equal(isCancelled(ledger, "tC"), true);
  });

  it("an in-flight dispatch_cancel stops the recovery loop: no respawn, state cancelled", async () => {
    const ledger = createDelegateLedger();
    const handles = new Map();
    let calls = 0;
    const runner: SpawnRunner = {
      start() {
        calls += 1;
        return {
          pid: 1,
          killed: false,
          wait() {
            // Deterministic mid-flight cancel: the tool-path cancel lands
            // while the spawn is underway — bars the id, kills the handle.
            cancelDelegate(ledger, handles, "tX");
            return Promise.resolve({ code: 1, out: "", err: "killed" });
          },
          kill() { /* killed via the shared handles map above */ },
        };
      },
    };
    const text = await runDelegate(runner, ledger, handles, {
      envelope: envelope({ taskId: "tX", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp",
      workflow: tinyWorkflow(),
      recovery: {
        signals: { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false },
        confirmedActions: [],
        replayRequested: [],
      },
    });
    assert.match(text, /^cancelled: dispatch_task tX/);
    assert.match(text, /no respawn/);
    assert.equal(calls, 1, "the cancelled task never respawns");
    assert.equal(isCancelled(ledger, "tX"), true, "the ledger records the cancel");
    assert.equal(readSessionEntry(ledger, "tX")?.status, "cancelled", "the state is cancelled");
  });

  it("non-dispatcher sessions are refused; whole-run without an explicit ask throws", async () => {
    const ledger = createDelegateLedger();
    const cancel = buildDispatchCancelTool({ ledger, handles: new Map(), ledgerFile: null });
    const sechCtx = {
      mode: "tui", cwd: "/tmp", hasUI: false,
      sessionManager: { getSessionFile: () => undefined },
    } as unknown as ExtensionContext;
    const refused = await runTool(cancel, { taskId: "tC" }, sechCtx);
    assert.match(refused, /Dispatcher-owned/);
    const whole = await runTool(cancel, { taskId: "tC", wholeRun: true }, dispatcherCtx("/tmp"));
    assert.match(whole, /stopped nothing/);
    assert.match(whole, /explicit ask/);
    assert.equal(isCancelled(ledger, "tC"), false, "a refused whole-run cancel bars nothing");
  });
});

describe("PRODUCTION lineage: the approval scope is the revision plus the task lineage", () => {
  async function dispatchStandard(
    ledger: DelegateLedger, runner: SpawnRunner, taskId: string,
    appr: CombinedApproval, extra: Record<string, unknown> = {},
  ): Promise<string> {
    return runDelegate(runner, ledger, new Map(), {
      envelope: envelope({ taskId, seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(appr), ...extra,
    });
  }

  it("restart-on-fresh-id with the same revision SPAWNS (no re-request)", async () => {
    const ledger = createDelegateLedger();
    const first = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tA", approval());
    assert.match(first, /returned report/);
    cancelDelegate(ledger, new Map(), "tA");
    const second = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tB", approval(), {
      restartOf: "tA", restart: { userInstruction: true },
    });
    assert.match(second, /returned report/, "the lineage member inherits the in-scope approval");
    assert.match(second, /lineage: tB restarts cancelled tA on user instruction/);
  });

  it("an unrelated task replaying the approval DENIES as stale", async () => {
    const ledger = createDelegateLedger();
    const first = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tA", approval());
    assert.match(first, /returned report/);
    cancelDelegate(ledger, new Map(), "tA");
    const forged = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tC", approval());
    assert.match(forged, /not launched/);
    assert.match(forged, /stale approval/);
  });

  it("linkage without a user instruction, and to a live task, both DENY", async () => {
    const ledger = createDelegateLedger();
    const first = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tA", approval());
    assert.match(first, /returned report/);
    cancelDelegate(ledger, new Map(), "tA");
    const noInstruction = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tB", approval(), {
      restartOf: "tA", restart: { userInstruction: false },
    });
    assert.match(noInstruction, /user instruction plus fresh session required/);
    const liveLink = await dispatchStandard(ledger, scripted([{ code: 0, out: REPORT, err: "" }]), "tD", approval({ taskId: "tD" }), {
      restartOf: "tD",
      restart: { userInstruction: true },
    } as unknown as Record<string, unknown>);
    assert.match(liveLink, /not launched/);
  });

  it("the restart lineage threads through dispatch_task (tool path)", async () => {
    const ledger = createDelegateLedger();
    const tool = buildDispatchTaskTool({ runner: scripted([{ code: 0, out: REPORT, err: "" }]), ledger, handles: new Map(), ledgerFile: null });
    const first = await runTool(tool, stdParams("tA"), dispatcherCtx("/tmp"));
    assert.match(first, /returned report/);
    const cancel = buildDispatchCancelTool({ ledger, handles: new Map(), ledgerFile: null });
    await runTool(cancel, { taskId: "tA" }, dispatcherCtx("/tmp"));
    const tool2 = buildDispatchTaskTool({ runner: scripted([{ code: 0, out: REPORT, err: "" }]), ledger, handles: new Map(), ledgerFile: null });
    const second = await runTool(tool2, stdParams("tB", { restartOf: "tA", restartUserInstruction: true }), dispatcherCtx("/tmp"));
    assert.match(second, /returned report/, "the tool path accepts the lineage restart");
  });
});

describe("PRODUCTION rollover trigger: the context budget fires planRollover live", () => {
  function checkpoint() {
    return {
      assignment: "read the named file and report",
      userInstructions: [{ text: "read the named file and report", provenance: "dispatcher envelope" }],
      artifacts: ["named.txt bytes"],
      findings: [],
      openQuestions: [],
      remainingBudgets: { repair: 2 },
    };
  }

  it("at-or-over budget with a checkpoint rolls over live on dispatch_task", async () => {
    const tool = buildDispatchTaskTool({
      runner: scripted([{ code: 0, out: REPORT, err: "" }]),
      ledger: createDelegateLedger(), handles: new Map(), ledgerFile: null,
    });
    const text = await runTool(tool, stdParams("tG", {
      contextUsedTokens: 9000, contextLimitTokens: 8000,
      rolloverCheckpoint: checkpoint(),
    }), dispatcherCtx("/tmp"));
    assert.match(text, /^ok: dispatch_task tG/);
    assert.match(text, /rollover: fresh dispatch with validated envelope \+ recorded checkpoint/);
  });

  it("at-or-over budget without a checkpoint parks for one, never spawns past it", async () => {
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map(), ledgerFile: null });
    const text = await runTool(tool, stdParams("tG", {
      contextUsedTokens: 8000, contextLimitTokens: 8000,
    }), dispatcherCtx("/tmp"));
    assert.match(text, /^park: dispatch_task tG context budget reached/);
    assert.match(text, /re-request with the rollover checkpoint/);
    assert.equal(runner.calls, 0);
  });

  it("under budget dispatches normally with no rollover note", async () => {
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map(), ledgerFile: null });
    const text = await runTool(tool, stdParams("tG", {
      contextUsedTokens: 100, contextLimitTokens: 8000,
    }), dispatcherCtx("/tmp"));
    assert.match(text, /^ok: dispatch_task tG/);
    assert.doesNotMatch(text, /rollover: fresh dispatch/);
    assert.equal(runner.calls, 1);
  });

  it("the outgoing-before-handover phase charges the outgoing task live", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom" },
      { code: 0, out: REPORT, err: "" },
    ]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      rollover: { checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: false },
      rolloverPhase: "outgoing-before-handover",
      recovery: { signals: { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false }, confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^ok:/);
    assert.match(text, /mid-rollover crash charged to outgoing-task/);
  });

  it("an unknown rolloverPhase refuses before launch", async () => {
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const tool = buildDispatchTaskTool({ runner, ledger: createDelegateLedger(), handles: new Map(), ledgerFile: null });
    const text = await runTool(tool, stdParams("tG", { rolloverPhase: "sideways" }), dispatcherCtx("/tmp"));
    assert.match(text, /unknown rolloverPhase/);
    assert.equal(runner.calls, 0);
  });
});

describe("structural verdict codes: wording drift cannot flip a verdict (F5-DS-03)", () => {
  it("every bar carries its code", () => {
    assert.deepEqual(validateReuse(partial()).codes, []);
    assert.deepEqual(validateReuse(partial({ status: "completed" })).codes, ["completed-bar"]);
    assert.deepEqual(validateReuse(partial({ status: "cancelled" })).codes, ["cancelled-bar"]);
    assert.deepEqual(validateReuse(partial({ seat: "expert" })).codes, ["expert-fresh"]);
    assert.deepEqual(validateReuse(partial({ identity: { ...IDENT, model: "m2" } })).codes, ["identity-drift"]);
    assert.deepEqual(validateReuse(partial({ hasProgress: false })).codes, ["no-progress"]);
    assert.deepEqual(validateReuse(partial({ runTerminal: true })).codes, ["terminal-record"]);
    assert.deepEqual(validateReuse(partial({ overBudget: true })).codes, ["over-budget"]);
    assert.deepEqual(validateReuse(partial({ permissionNarrowed: true })).codes, ["permission-narrowed"]);
  });

  it("refusal words in the message never force a refusal; drift words never force freshness", () => {
    const forgedRefusal = resolveReuseVerdict({
      eligible: false,
      reasons: ["MISMATCHED WORDING: never reused the leftovers, always fresh copy"],
      codes: ["no-progress"],
    });
    assert.equal(forgedRefusal.kind, "fresh", "codes decide, not substrings");
    const forgedDrift = resolveReuseVerdict({
      eligible: false,
      reasons: ["unrelated note with no drift wording at all"],
      codes: ["identity-drift"],
    });
    assert.equal(forgedDrift.kind, "fresh");
    assert.equal((forgedDrift as { drifted: boolean }).drifted, true);
    const terminal = resolveReuseVerdict({
      eligible: false,
      reasons: ["renamed bar text with no legacy keywords"],
      codes: ["cancelled-bar"],
    });
    assert.equal(terminal.kind, "refused");
  });
});

describe("ledger persistence: budgets, bars, lineage, and the map survive restart (F5-DS-06)", () => {
  function tempFile(): string {
    return join(mkdtempSync(join(tmpdir(), "dispatch-ledger-")), "delegate-ledger.json");
  }

  it("counters, bars, lineage, approvals, and sessions round-trip", () => {
    const file = tempFile();
    const ledger = createDelegateLedger();
    ledger.recoveryUsed["t1"] = 2;
    ledger.repairUsed["t1"] = 1;
    ledger.completed = 3;
    ledger.cancelled.push("t9");
    ledger.consumedApprovals.push("approval:t1:r:req:plan");
    ledger.restarts["tB"] = "tA";
    ledger.sessions["t1"] = partial();
    saveDelegateLedger(ledger, file);
    const live = createDelegateLedger();
    live.recoveryUsed["t1"] = 1;
    live.cancelled.push("t0");
    const reloaded = loadDelegateLedger(file);
    mergeFileLedger(live, reloaded);
    assert.deepEqual(live.recoveryUsed, { t1: 2 }, "merge takes the max, never resets");
    assert.deepEqual(live.cancelled, ["t0", "t9"], "merge unions the bars");
    assert.deepEqual(reloaded.recoveryUsed, { t1: 2 }, "no budget resets across sessions");
    assert.deepEqual(reloaded.repairUsed, { t1: 1 });
    assert.deepEqual(reloaded.cancelled, ["t9"]);
    assert.deepEqual(reloaded.consumedApprovals, ["approval:t1:r:req:plan"]);
    assert.deepEqual(reloaded.restarts, { tB: "tA" });
    assert.deepEqual(reloaded.sessions["t1"], partial());
    assert.deepEqual(reloaded.active, [], "live spawn slots never persist");
    assert.equal(reloaded.completed, 3);
  });

  it("missing and corrupt files load fresh, never throw", () => {
    assert.deepEqual(loadDelegateLedger(join(tmpdir(), "dispatch-no-such-dir-xyz", "l.json")), createDelegateLedger());
    const file = tempFile();
    writeFileSync(file, "{not json", "utf-8");
    assert.deepEqual(loadDelegateLedger(file), createDelegateLedger());
    writeFileSync(file, "[1,2,3]", "utf-8");
    assert.deepEqual(loadDelegateLedger(file), createDelegateLedger());
  });

  it("a real dispatch_task persists the ledger to the cwd-anchored file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-cwd-"));
    const ledger = createDelegateLedger();
    const tool = buildDispatchTaskTool({
      runner: scripted([{ code: 0, out: REPORT, err: "" }]), ledger, handles: new Map(),
    });
    const text = await runTool(tool, stdParams("tP"), dispatcherCtx(dir));
    assert.match(text, /^ok: dispatch_task tP/);
    const reloaded = loadDelegateLedger(ledgerFilePath(dir));
    assert.equal(reloaded.sessions["tP"]?.status, "completed", "the session map is file-persisted");
    assert.equal(reloaded.completed, 1);
    assert.deepEqual(reloaded.consumedApprovals.length, 1, "replay protection survives restart");
  });

  it("cancel persists the bar: a fresh process still refuses the id", async () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-cwd-"));
    const ledger = createDelegateLedger();
    const cancel = buildDispatchCancelTool({ ledger, handles: new Map() });
    await runTool(cancel, { taskId: "tQ" }, dispatcherCtx(dir));
    const reloaded = loadDelegateLedger(ledgerFilePath(dir));
    assert.deepEqual(reloaded.cancelled, ["tQ"]);
  });
});
