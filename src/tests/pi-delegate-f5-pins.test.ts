// F5 BAND-PIN proofs (tgo-kyve council band): merge classes, lineage
// authority + cap, ledger durability + sweep, count coherence, consumption
// anchors, and the missed-cheap set. Fake runner only; temp dirs for files.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cancelDelegate,
  chargeRecovery,
  checkDelegateBudget,
  consumptionEventId,
  createDelegateLedger,
  isApprovalConsumed,
  isCancelled,
  lineageChain,
  lineageRecoveryAttempts,
  lineageRoot,
  recordSpawn,
  loadDelegateLedger,
  loadDelegateLedgerWithSweep,
  mergeFileLedger,
  recordRestartLinkage,
  resolveSessionReuseForTask,
  runDelegate,
  saveDelegateLedger,
  saveDelegateLedgerMerged,
  sweepDisclosure,
  sweepLedger,
  LEDGER_SWEEP_TTL_MS,
  MAX_LINEAGE_LENGTH,
  POISONED_CLEAR_PATH,
  type DelegateLedger,
  type DispatchEnvelope,
  type SpawnRunner,
} from "../pi-delegate.js";
import type { ReuseState } from "../sessions/index.js";
import type { CombinedApproval } from "../workflow/gates.js";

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

function cleanSignals(): { repeatedNonProgress: boolean; uncertainExternalEffects: boolean; ownershipConflict: boolean } {
  return { repeatedNonProgress: false, uncertainExternalEffects: false, ownershipConflict: false };
}

describe("F-1 merge classes: consumption events union, budgets max", () => {
  it("two independent consumption events BOTH record; the same event re-merged stays put", () => {
    const appr = approval();
    const live = createDelegateLedger();
    live.consumedApprovals.push(consumptionEventId("tA", appr));
    live.recoveryUsed["t1"] = 1;
    live.completed = 1;
    const filed = createDelegateLedger();
    filed.consumedApprovals.push(consumptionEventId("tA", appr));
    filed.recoveryUsed["t1"] = 2;
    filed.completed = 3;
    filed.cancelled.push("t9");
    assert.notEqual(live.consumedApprovals[0], filed.consumedApprovals[0], "independent events carry distinct ids");
    mergeFileLedger(live, filed);
    assert.equal(live.consumedApprovals.length, 2, "two independent events BOTH record (distinct ids)");
    assert.ok(isApprovalConsumed(live, "tA", appr), "the replay deny fires on event-set membership");
    assert.deepEqual(live.recoveryUsed, { t1: 2 }, "budget counters take the max");
    assert.equal(live.completed, 3);
    assert.deepEqual(live.cancelled, ["t9"]);
    mergeFileLedger(live, filed);
    assert.equal(live.consumedApprovals.length, 2, "re-merging the same events adds no copies");
  });

  it("two sessions consuming the same approval independently deny on replay", async () => {
    const ledger = createDelegateLedger();
    const first = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tA", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
    });
    assert.match(first, /returned report/);
    const second = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tA", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
    });
    assert.match(second, /approval already consumed/, "the event set fires the replay deny");
    assert.equal(ledger.consumedApprovals.length, 1);
    const filed = createDelegateLedger();
    filed.consumedApprovals.push(...ledger.consumedApprovals);
    mergeFileLedger(ledger, filed);
    assert.equal(ledger.consumedApprovals.length, 1, "re-merging the same event adds no copies");
  })

  it("the ledger file stays bounded across 30+ merge/save cycles (no multiplicative growth)", () => {
    const file = join(mkdtempSync(join(tmpdir(), "dispatch-pins-")), "delegate-ledger.json");
    const ledger = createDelegateLedger();
    ledger.consumedApprovals.push(consumptionEventId("tA", approval()));
    saveDelegateLedger(ledger, file);
    for (let i = 0; i < 30; i += 1) {
      const loaded = loadDelegateLedger(file);
      mergeFileLedger(ledger, loaded);
      saveDelegateLedgerMerged(ledger, file);
    }
    assert.equal(ledger.consumedApprovals.length, 1, "one distinct event stays one entry after 30 cycles");
    const reloaded = loadDelegateLedger(file);
    assert.equal(reloaded.consumedApprovals.length, 1, "the file stays bounded too");
  });
});

describe("F-2 lineage authority: system writes, caller claims ignored, cap enforced", () => {
  it("a forged self-declared lineage claim grants nothing: the unrelated replay still denies", async () => {
    const ledger = createDelegateLedger();
    const first = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tA", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
    });
    assert.match(first, /returned report/);
    cancelDelegate(ledger, new Map(), "tA");
    const forged = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tC", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
      claimedLineage: "tA",
    });
    assert.match(forged, /stale approval/, "the caller claim is ignored; no system record, no inheritance");
  });

  it("linkage past the cap drops the oldest member", () => {
    assert.equal(MAX_LINEAGE_LENGTH, 4, "conservative default: the original + up to 3 replacements");
    const ledger = createDelegateLedger();
    cancelDelegate(ledger, new Map(), "tA");
    recordRestartLinkage(ledger, "tB", "tA", true);
    cancelDelegate(ledger, new Map(), "tB");
    recordRestartLinkage(ledger, "tC", "tB", true);
    cancelDelegate(ledger, new Map(), "tC");
    recordRestartLinkage(ledger, "tD", "tC", true);
    cancelDelegate(ledger, new Map(), "tD");
    recordRestartLinkage(ledger, "tE", "tD", true);
    assert.deepEqual(lineageChain(ledger, "tE"), ["tE", "tD", "tC", "tB"], "the oldest member fell off");
    assert.equal(lineageRoot(ledger, "tE"), "tB");
    assert.equal(ledger.restarts["tB"], undefined, "the severed oldest link is gone");
  });

  it("the sole writer refuses without instruction, on self-link, and off cancelled", () => {
    const ledger = createDelegateLedger();
    assert.throws(() => recordRestartLinkage(ledger, "tB", "tA", false), /user instruction plus fresh session required/);
    assert.throws(() => recordRestartLinkage(ledger, "tA", "tA", true), /fresh task id/);
    assert.throws(() => recordRestartLinkage(ledger, "tB", "tLive", true), /not a cancelled task/);
    assert.deepEqual(ledger.restarts, {}, "refusals write nothing");
  });
});

describe("F-3 durability: atomic save, sweep with disclosure, poisoned-entry bound", () => {
  function tempFile(): string {
    return join(mkdtempSync(join(tmpdir(), "dispatch-pins-")), "delegate-ledger.json");
  }

  it("the save is atomic: no tmp leftovers, the file always parses", () => {
    const file = tempFile();
    const ledger = createDelegateLedger();
    ledger.completed = 2;
    ledger.sessions["t1"] = partial({ sessionId: "t1", updatedAt: new Date().toISOString(), model: "unpinned-default" });
    saveDelegateLedger(ledger, file);
    saveDelegateLedgerMerged(ledger, file);
    const dirFiles = readdirSync(join(file.split("/").slice(0, -1).join("/")));
    assert.ok(dirFiles.every((f) => !f.includes(".tmp.")), "no torn-write residue stands beside the ledger");
    assert.equal(loadDelegateLedger(file).completed, 2, "the target always parses whole");
  });

  it("a torn write never corrupts: truncated bytes load fresh, the next save reseeds", () => {
    const file = tempFile();
    writeFileSync(file, "{\"completed\": 3, \"sessions\": {\"t1\":", "utf-8");
    assert.deepEqual(loadDelegateLedger(file), createDelegateLedger(), "torn bytes load fresh, never throw");
    const ledger = createDelegateLedger();
    ledger.completed = 1;
    saveDelegateLedgerMerged(ledger, file);
    assert.equal(loadDelegateLedger(file).completed, 1, "the merged save reseeds whole");
  });

  it("the sweep prunes aged sessions with disclosure; bars and budgets survive", () => {
    assert.equal(LEDGER_SWEEP_TTL_MS, 7 * 24 * 3600 * 1000, "conservative 7-day default BUILD PIN");
    const file = tempFile();
    const aged = new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString();
    const fresh = new Date().toISOString();
    const ledger = createDelegateLedger();
    ledger.sessions["tOld"] = partial({ sessionId: "tOld", updatedAt: aged, model: "unpinned-default" });
    ledger.sessions["tNew"] = partial({ sessionId: "tNew", updatedAt: fresh, model: "unpinned-default" });
    ledger.cancelled.push("tOld");
    ledger.recoveryUsed["tOld"] = 2;
    saveDelegateLedger(ledger, file);
    const { ledger: reloaded, swept } = loadDelegateLedgerWithSweep(file);
    assert.deepEqual(swept, ["tOld"], "the aged entry prunes with its id disclosed");
    assert.equal(reloaded.sessions["tOld"], undefined);
    assert.notEqual(reloaded.sessions["tNew"], undefined, "the young entry stays");
    assert.deepEqual(reloaded.cancelled, ["tOld"], "bars survive the sweep — only the user clears them");
    assert.deepEqual(reloaded.recoveryUsed, { tOld: 2 }, "budgets survive the sweep");
    const line = sweepDisclosure(swept);
    assert.match(line, /tOld/, "the disclosure names the pruned");
    assert.match(line, /bars\/budgets\/consumption\/lineage retained/);
    assert.equal(sweepDisclosure([]), "", "nothing swept, nothing said");
  });

  it("a blocked launch discloses the block reason plus the user-clear path", async () => {
    assert.match(POISONED_CLEAR_PATH, /the user clears/);
    const ledger = createDelegateLedger();
    ledger.recoveryUsed["t1"] = 2;
    const spent = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(spent, /^escalate:/, "the spent budget blocks the launch");
    assert.match(spent, /clear path/, "the block discloses the user-clear path");
    const murky = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), createDelegateLedger(), new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: { ...cleanSignals(), uncertainExternalEffects: true }, confirmedActions: [], replayRequested: [] },
    });
    assert.match(murky, /^escalate:/);
    assert.match(murky, /clear path/);
  })

  it("the in-loop terminal escalate carries the user-clear path too", async () => {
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
    assert.match(text, /^escalate: dispatch_task t1 crash/, "the third crash escalates terminally");
    assert.match(text, /clear path/, "the terminal escalate discloses the user-clear path");
    assert.equal(runner.calls, 3, "never a fourth automatic attempt");
  });
});

describe("F-4 count coherence: one entry, reconcile-first, lineage-scoped budget", () => {
  it("work already landed skips the wasted retry: no charge, one call", async () => {
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 1, out: REPORT, err: "exit-1-but-report-complete" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^ok: dispatch_task t1/, "the landed report reconciles to success");
    assert.match(text, /reconciled/, "the reconcile step is named");
    assert.equal(runner.calls, 1, "no wasted retry spawned");
    assert.equal(ledger.recoveryUsed["t1"] ?? 0, 0, "no recovery charged for landed work");
    assert.equal(ledger.sessions["t1"]?.status, "completed", "ONE entry per settle");
  });

  it("a fresh-id restart never resets the lineage crash budget", async () => {
    const ledger = createDelegateLedger();
    ledger.recoveryUsed["tA"] = 2;
    cancelDelegate(ledger, new Map(), "tA");
    assert.equal(lineageRecoveryAttempts(ledger, "tB"), 0, "unlinked ids scope to themselves");
    recordRestartLinkage(ledger, "tB", "tA", true);
    assert.equal(lineageRecoveryAttempts(ledger, "tB"), 2, "the fresh id inherits the spent lineage count");
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope({ taskId: "tB", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
      restartOf: "tA", restart: { userInstruction: true },
      recovery: { signals: cleanSignals(), confirmedActions: [], replayRequested: [] },
    });
    assert.match(text, /^escalate:/, "the pre-launch probe blocks on the lineage count");
    assert.match(text, /clear path/);
    assert.equal(runner.calls, 0, "nothing launches past the spent lineage budget");
  });

  it("chargeRecovery scopes to the lineage, not the bare key", () => {
    const ledger = createDelegateLedger();
    ledger.recoveryUsed["tA"] = 1;
    cancelDelegate(ledger, new Map(), "tA");
    recordRestartLinkage(ledger, "tB", "tA", true);
    const second = chargeRecovery(ledger, "tB", cleanSignals(), [], []);
    assert.deepEqual(second, { attempt: true, attempts: 2 }, "the fresh id continues the lineage count");
  });
});

describe("F-5 anchors: per-lineage-once consumption", () => {
  it("each lineage member consumes once; the same member never consumes twice", async () => {
    const ledger = createDelegateLedger();
    const first = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tA", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
    });
    assert.match(first, /returned report/, "the original consumes its own key");
    cancelDelegate(ledger, new Map(), "tA");
    const member = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tB", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
      restartOf: "tA", restart: { userInstruction: true },
    });
    assert.match(member, /returned report/, "the lineage member inherits: one entry for its key");
    const replay = await runDelegate(scripted([{ code: 0, out: REPORT, err: "" }]), ledger, new Map(), {
      envelope: envelope({ taskId: "tB", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: standardWorkflow(approval()),
    });
    assert.match(replay, /approval already consumed/, "the same member never consumes twice");
  });
});

describe("missed-cheap: atomic concurrency, cancel orphan, fixation, cardinality", () => {
  function tempFile(): string {
    return join(mkdtempSync(join(tmpdir(), "dispatch-pins-")), "delegate-ledger.json");
  }

  it("concurrent dispatches on one file lose no update (load-merge-save)", () => {
    const file = tempFile();
    const ledgerA = createDelegateLedger();
    ledgerA.completed = 1;
    ledgerA.recoveryUsed["tA"] = 1;
    ledgerA.sessions["tA"] = partial({ sessionId: "tA", updatedAt: new Date().toISOString(), model: "unpinned-default" });
    const ledgerB = createDelegateLedger();
    ledgerB.completed = 1;
    ledgerB.recoveryUsed["tB"] = 1;
    ledgerB.sessions["tB"] = partial({ sessionId: "tB", updatedAt: new Date().toISOString(), model: "unpinned-default" });
    saveDelegateLedgerMerged(ledgerA, file);
    saveDelegateLedgerMerged(ledgerB, file);
    const reloaded = loadDelegateLedger(file);
    assert.notEqual(reloaded.sessions["tA"], undefined, "the first dispatch survives the second save");
    assert.notEqual(reloaded.sessions["tB"], undefined);
    assert.deepEqual(reloaded.recoveryUsed, { tA: 1, tB: 1 }, "counters union by max");
  });

  it("the cancel orphan is killed and recorded (in-flight handle + session entry)", async () => {
    const ledger = createDelegateLedger();
    recordSpawn(ledger, "writer", "tO", 0);
    let killed = false;
    const handles = new Map([["tO", {
      pid: 7, killed: false,
      wait: () => Promise.resolve({ code: null as number | null, out: "", err: "" }),
      kill() { killed = true; },
    }]]);
    const outcome = cancelDelegate(ledger, handles, "tO");
    assert.equal(killed, true, "the in-flight child is killed");
    assert.equal(outcome.inFlightKilled, true);
    assert.equal(isCancelled(ledger, "tO"), true, "the bar is laid");
    assert.equal(ledger.sessions["tO"]?.status, "cancelled", "the orphan is recorded at cancel");
  });

  it("a foreign session reuse DENIES (fixation, F5Q4)", async () => {
    const hit = resolveSessionReuseForTask("t1", partial({ sessionId: "foreign-task" }));
    assert.equal(hit.kind, "refused");
    assert.match((hit as { reason: string }).reason, /fixation/);
    const ledger = createDelegateLedger();
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope(), cwd: "/tmp", workflow: tinyWorkflow(),
      priorSession: partial({ sessionId: "foreign-task" }),
    });
    assert.match(text, /^refuse:/, "the foreign hit never launches");
    assert.match(text, /fixation/);
    assert.equal(runner.calls, 0);
  });

  it("one lineage = one active session: the second live member parks", async () => {
    const ledger = createDelegateLedger();
    recordSpawn(ledger, "writer", "tA", 0);
    ledger.restarts["tB"] = "tA";
    const parked = checkDelegateBudget(ledger, "writer", "tB", 0);
    assert.ok(!("spawn" in parked), "the lineage-busy member parks");
    assert.match((parked as { parked: string }).parked, /lineage busy/);
    const runner = scripted([{ code: 0, out: REPORT, err: "" }]);
    const text = await runDelegate(runner, ledger, new Map(), {
      envelope: envelope({ taskId: "tB", seat: "writer", touchSet: "src/a.ts", objective: "implement" }),
      cwd: "/tmp", workflow: tinyWorkflow(),
    });
    assert.match(text, /^park:/);
    assert.match(text, /lineage busy/);
    assert.equal(runner.calls, 0);
  });
});
