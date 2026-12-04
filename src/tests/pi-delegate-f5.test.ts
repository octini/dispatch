// F5 lifecycle wiring tests (tgo-kyve): the F5 machinery called from the LIVE
// delegate path — reuse gates, rollover, recovery budget, cancel, drift,
// terminal escalation, outage/authority/envelope guards. Fake runner only.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import {
  authorizeRestartAfterCancel,
  buildDispatchTaskTool,
  cancelDelegate,
  chargeRecovery,
  createDelegateLedger,
  escalateTerminalStop,
  freshBackupDispatch,
  isCancelled,
  recordSessionEntry,
  readSessionEntry,
  requestRollover,
  resolveSessionReuse,
  runDelegate,
  scopeNamedCancel,
  type DelegateLedger,
  type DispatchEnvelope,
  type SpawnRunner,
} from "../pi-delegate.js";
import type { ReuseState } from "../sessions/index.js";

const REPORT = "STATUS: done\nCHANGES: none\nVERIFIED: file bytes\nGAPS: none";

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
    specRevision: "spec-r1",
    ...over,
  };
}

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

function cleanSignals() {
  return { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false };
}

describe("F5 reuse gates: session map + validateReuse before spawn", () => {
  it("second dispatch continues the first's session when valid (reuse hit)", async () => {
    const ledger = createDelegateLedger();
    const first = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(first, /^ok: dispatch_task t1/);
    recordSessionEntry(ledger, "t1", partial());
    assert.deepEqual(readSessionEntry(ledger, "t1"), partial());
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const second = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(second, /^ok: dispatch_task t1/);
    assert.match(second, /reuse: continuing prior session/);
    assert.equal(runner.calls, 1);
  });

  it("stale identity dispatches fresh with revalidation, never a relaxed resume", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      priorSession: partial({ identity: { ...IDENT, model: "m2" } }),
    });
    assert.match(text, /^ok: dispatch_task t1/);
    assert.match(text, /fresh revalidated dispatch after identity drift/);
    assert.equal(runner.calls, 1, "drift still dispatches fresh after revalidation");
  });

  it("over-budget prior falls to fresh, never resumes past the token guard", async () => {
    const resolution = resolveSessionReuse(partial({ overBudget: true }));
    assert.equal(resolution.kind, "fresh");
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      priorSession: partial({ overBudget: true }),
    });
    assert.match(text, /^ok:/);
    assert.match(text, /fresh dispatch after ineligible prior/);
    assert.equal(runner.calls, 1);
  });

  it("cancelled sessions never reuse: the full cancel semantics bar holds", async () => {
    assert.equal(resolveSessionReuse(partial({ status: "cancelled" })).kind, "refused");
    const ledger = createDelegateLedger();
    recordSessionEntry(ledger, "t9", partial({ status: "cancelled" }));
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope({ taskId: "t9" }), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(text, /^refuse: dispatch_task t9 not launched/);
    assert.match(text, /never reused/);
    assert.equal(runner.calls, 0, "barred work launches nothing");
  });
});

describe("F5 rollover: envelope + checkpoint, never transcript", () => {
  it("planned rollover spawns fresh with the checkpoint recorded", async () => {
    const planned = requestRollover({ checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: false });
    assert.equal(planned.planned, true);
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      rollover: { checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: false },
    });
    assert.match(text, /^ok:/);
    assert.match(text, /rollover: fresh dispatch with validated envelope \+ recorded checkpoint/);
    assert.equal(runner.calls, 1);
  });

  it("invalid envelope and transcript carry both refuse before spawn", async () => {
    assert.throws(() => requestRollover({ checkpoint: checkpoint(), envelopeValid: false, transcriptCarried: false }));
    assert.throws(() => requestRollover({ checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: true }));
    for (const rollover of [
      { checkpoint: checkpoint(), envelopeValid: false, transcriptCarried: false },
      { checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: true },
    ]) {
      const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
      const text = await runDelegate(scriptedRunner(runner), createDelegateLedger(), new Map(), {
        envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(), rollover,
      });
      assert.match(text, /^refuse: dispatch_task t1 rollover refused/);
      assert.equal(runner.calls, 0);
    }
    function scriptedRunner(r: SpawnRunner & { calls: number }): SpawnRunner { return r; }
  });

  it("mid-rollover crash charges the replacement task budget", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom" },
      { code: 0, out: REPORT, err: "" },
    ]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      rollover: { checkpoint: checkpoint(), envelopeValid: true, transcriptCarried: false },
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^ok:/);
    assert.match(text, /mid-rollover crash charged to replacement-task/);
    assert.equal(ledger.recoveryUsed["t1"], 1);
  });
});

describe("F5 recovery: two-attempt crash budget, reconcile-first, no replay", () => {
  it("two crashes then success: bounded retries ride the delegate ledger", async () => {
    const ledger: DelegateLedger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom-1" },
      { code: 1, out: "", err: "boom-2" },
      { code: 0, out: REPORT, err: "" },
    ]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^ok:/);
    assert.match(text, /recovery attempt 2 of max 2/);
    assert.equal(runner.calls, 3, "initial + two automatic recoveries");
    assert.equal(ledger.recoveryUsed["t1"], 2);
  });

  it("third recovery refuses and escalates with the state record", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([
      { code: 1, out: "", err: "boom-1" },
      { code: 1, out: "", err: "boom-2" },
      { code: 1, out: "", err: "boom-3" },
    ]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^escalate: dispatch_task t1 crash/);
    assert.match(text, /third automatic recovery refused/);
    assert.equal(runner.calls, 3, "never a fourth automatic attempt");
    assert.equal(ledger.recoveryUsed["t1"], 2, "budget caps at two");
  });

  it("confirmed actions never replay: the refusal lands before spawn", async () => {
    assert.throws(() => chargeRecovery(createDelegateLedger(), "t1", cleanSignals(), ["done-a"], ["done-a"]));
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: ["done-a"], replayRequested: ["done-a"] },
    });
    assert.match(text, /^refuse: dispatch_task t1 not launched/);
    assert.match(text, /never replayed/);
    assert.equal(runner.calls, 0);
  });

  it("earlier escalation BLOCKS the launch on murky effects (block-then-escalate)", async () => {
    const runner = scripted([{ code: 1, out: "", err: "boom" }]);
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: {
        signals: { repeatedNonProgress: false, uncertainExternalEffects: true, ownershipConflict: false },
        confirmedActions: [], replayRequested: [],
      },
    });
    assert.match(text, /^escalate: dispatch_task t1 not launched/);
    assert.match(text, /earlier escalation/);
    assert.equal(runner.calls, 0, "the pre-launch probe blocks: murky effects reconcile first, never launch-then-escalate");
  });

  it("a spent crash budget blocks the launch: recoveryUsed>=2 escalates pre-launch", async () => {
    const ledger = createDelegateLedger();
    ledger.recoveryUsed["t1"] = 2;
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^escalate: dispatch_task t1 not launched/);
    assert.match(text, /third automatic recovery refused/);
    assert.equal(runner.calls, 0, "a spent budget launches nothing new");
  });

  it("outage parks the crashed unit, never silently re-runs", async () => {
    const runner = scripted([{ code: 1, out: "", err: "boom" }]);
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(), trackerAvailable: false,
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^refuse: dispatch_task t1 not launched/);
    assert.match(text, /tracker is inaccessible/);
    assert.equal(runner.calls, 0, "outage launches nothing new");
  });
});

describe("F5 cancel: named scope, preserved artifacts, terminal handover", () => {
  it("named cancel kills, preserves, parks, and bars the task id", () => {
    const ledger = createDelegateLedger();
    let killed = false;
    const handles = new Map([["t9", {
      pid: 1, killed: false,
      wait: () => Promise.resolve({ code: null, out: "", err: "" }),
      kill() { killed = true; },
    }]]);
    const outcome = cancelDelegate(ledger, handles, "t9");
    assert.equal(killed, true);
    assert.equal(outcome.artifactsPreserved, true);
    assert.equal(outcome.rollbackPromised, false);
    assert.equal(outcome.parkedBranch, "t9");
    assert.equal(isCancelled(ledger, "t9"), true);
  });

  it("whole-run cancel without an explicit ask throws before anything stops", () => {
    assert.throws(() => scopeNamedCancel("t1", true, false));
    assert.deepEqual(scopeNamedCancel("t1", false, false), { scoped: true });
    assert.throws(() => cancelDelegate(createDelegateLedger(), new Map(), "t1", { wholeRun: true }));
    assert.deepEqual(
      cancelDelegate(createDelegateLedger(), new Map(), "t1", { wholeRun: true, wholeRunExplicitlyAsked: true }).rollbackPromised,
      false,
    );
  });

  it("restart needs a user instruction plus a fresh session id", () => {
    assert.deepEqual(authorizeRestartAfterCancel(true), { fresh: true });
    assert.throws(() => authorizeRestartAfterCancel(false));
    const ledger = createDelegateLedger();
    ledger.cancelled.push("t9");
    assert.deepEqual(readSessionEntry(ledger, "t9"), null);
  });

  it("unconfirmable stop escalates with the state record, never a silent loop", async () => {
    const terminal = escalateTerminalStop();
    assert.ok("escalate" in terminal);
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const escalated = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      handover: { oldStoppedOrIsolated: false, attemptsExhausted: true },
    });
    assert.match(escalated, /^escalate: dispatch_task t1 not launched/);
    assert.match(escalated, /terminal handover/);
    assert.equal(runner.calls, 0, "the replacement does not act");
    const blocked = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      handover: { oldStoppedOrIsolated: false, attemptsExhausted: false },
    });
    assert.match(blocked, /^refuse: dispatch_task t1 not launched/);
    assert.match(blocked, /still able to write/);
  });
});

describe("F5 drift: named backup is a fresh dispatch, never an exception", () => {
  it("drifted prior plus named backup dispatches fresh with logged notice", async () => {
    const backup = freshBackupDispatch("m-backup", false);
    assert.equal(backup.fresh, true);
    assert.match(backup.notice, /logged notice/);
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      priorSession: partial({ identity: { ...IDENT, model: "m2" } }),
      backupModel: { name: "m-backup", authorityRevoked: false },
    });
    assert.match(text, /^ok:/);
    assert.match(text, /fresh dispatch on backup m-backup with logged notice/);
  });

  it("revoked backup rights stay revoked: the drift parks, never restores", async () => {
    assert.throws(() => freshBackupDispatch("m-backup", true));
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      priorSession: partial({ identity: { ...IDENT, model: "m2" } }),
      backupModel: { name: "m-backup", authorityRevoked: true },
    });
    assert.match(text, /^park: dispatch_task t1 not launched/);
    assert.equal(runner.calls, 0);
  });
});

describe("F5 pre-launch guards: outage, authority, envelope", () => {
  it("revoked or insufficient authority parks, never launch-then-validate", async () => {
    for (const authority of [{ authorized: true, revoked: true }, { authorized: false, revoked: false }]) {
      const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
      const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
        envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(), authority,
      });
      assert.match(text, /^park: dispatch_task t1 not launched/);
      assert.equal(runner.calls, 0);
    }
  });

  it("empty revision refuses: runs need the F1 revision-bound envelope", async () => {
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, createDelegateLedger(), new Map(), {
      envelope: envelope({ specRevision: "" }), cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(text, /^refuse: dispatch_task t1 not launched/);
    assert.match(text, /revision-bound evidence/);
    assert.equal(runner.calls, 0);
  });
});

describe("dispatch_task tool: the live path enforces the SD-01 plan-gate before the session map", () => {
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

  it("a not-revert-clean touch set raises tiny to standard and parks for the combined approval (F3-SD-01)", async () => {
    const ledger = createDelegateLedger();
    recordSessionEntry(ledger, "t-live", partial());
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const tool = buildDispatchTaskTool({ runner, ledger, handles: new Map() , ledgerFile: null });
    // Fixture name stays untracked on purpose: the live git probe reads
    // not-revert-clean, so the F3-TIER-01 raise fires deterministically in
    // any tree state (a tracked touch set would flip with local edits).
    const res = await runTool(tool, {
      seat: "seeker", taskId: "t-live", objective: "read the named file and report",
      touchSet: "dispatch-f5-untracked-fixture.txt", requirements: "bounded snippet", evidence: "file bytes",
      tier: "tiny", specRevision: "spec-r1",
      compact: {
        revision: "spec-r1", intent: "read the named file and report", boundaries: "touches dispatch-f5-untracked-fixture.txt only",
        acceptance: "report carries STATUS/CHANGES/VERIFIED/GAPS",
        tinyJustification: "bounded-touch-set named file; explicit-transformation read; reversibility revert-clean; deterministic-verification report sections",
        beadsLink: "dispatch-10p",
      },
    }, dispatcherCtx("/Users/ryan/opencode/dispatch"));
    // The plan-gate fires before the session-map consult: the recorded
    // session never resumes, nothing spawns.
    assert.match(res, /^park: dispatch_task t-live not launched/);
    assert.match(res, /F3-SD-01/);
    assert.match(res, /tier raised tiny to standard/);
    assert.equal(runner.calls, 0);
  });
});
