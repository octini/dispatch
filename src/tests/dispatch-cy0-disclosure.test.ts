// dispatch-cy0 piece 3: the F7 disclosure surface (F7-MP-07/08) + the three
// piece-2 review riders. Never fabricate; absence disclosed; no auto-switch.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  setupDispatchPlugin,
  type DispatchServiceBindings,
  type HostSessionEvent,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import {
  buildBoard,
  buildStatusline,
  checkCostCeiling,
  evaluateQuotaWarning,
  formatUsageLine,
  type SessionUsage,
} from "../v2/tracker.js";
import {
  isModelPresetId,
  resolveModelPreset,
  type BackupNotice,
} from "../v2/agents.js";
import { resolveCostCeilingUsd, resolveUsageWarnPercent } from "../v2/plugin.js";
import { DelegationRegistry } from "../v2/delegation.js";
import { SddRegistry } from "../v2/sdd.js";
import { MemoryBackupNoticeLog } from "../v2/agents.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { BeadOperationLedger } from "../v2/beads.js";
import { CouncilRegistry } from "../v2/review.js";
import type { DispatchToolDefinition } from "../v2/tools.js";

const TOKENS = { input: 100, output: 50, reasoning: 10, cache: { read: 1000, write: 200 } };
const TOKEN_LINE = "tokens in:100 out:50 reasoning:10 cache:1000/200";

function withCost(cost: number): SessionUsage {
  return { tokens: TOKENS, cost, costAvailable: true };
}

describe("dispatch-cy0 disclosure: usage line rendering (F7-MP-07a)", () => {
  it("renders tokens + cost when the provider emits a cost signal", () => {
    assert.equal(formatUsageLine(withCost(1.23)), `${TOKEN_LINE} cost:$1.23`);
  });

  it("renders a present zero cost as the provider signal (not unavailable)", () => {
    assert.equal(formatUsageLine(withCost(0)), `${TOKEN_LINE} cost:$0`);
  });

  it("renders tokens-only when the provider emits no cost signal", () => {
    assert.equal(formatUsageLine({ tokens: TOKENS, costAvailable: false }), `${TOKEN_LINE} (cost unavailable)`);
  });

  it("discloses the absence when no usage is tracked (never an estimate)", () => {
    assert.equal(formatUsageLine(undefined), "usage unavailable");
    assert.equal(formatUsageLine(null), "usage unavailable");
  });
});

describe("dispatch-cy0 disclosure: tracker builders carry the disclosure", () => {
  it("statusline renders with and without the usage param", () => {
    const bare = buildStatusline([], "t0");
    assert.equal(bare.usage, null);
    assert.equal(bare.usageLine, "usage unavailable");
    assert.equal(bare.openCount, 0);
    const withUsage = buildStatusline([], "t0", withCost(2));
    assert.deepEqual(withUsage.usage, withCost(2));
    assert.equal(withUsage.usageLine, `${TOKEN_LINE} cost:$2`);
  });

  it("board renders the disclosed absence on every disclosure field", () => {
    const board = buildBoard([], null, null, "t1");
    assert.equal(board.usage, null);
    assert.equal(board.usageLine, "usage unavailable");
    assert.equal(board.quotaWarning, null);
    assert.equal(board.ceilingBreach, null);
  });

  it("board carries usage, warning, and breach when disclosed", () => {
    const board = buildBoard([], null, null, "t1", {
      usage: withCost(3),
      quotaWarning: { percent: 87, threshold: 80 },
      ceilingBreach: { cost: 3, ceiling: 2 },
    });
    assert.equal(board.usageLine, `${TOKEN_LINE} cost:$3`);
    assert.deepEqual(board.quotaWarning, { percent: 87, threshold: 80 });
    assert.deepEqual(board.ceilingBreach, { cost: 3, ceiling: 2 });
  });
});

describe("dispatch-cy0 disclosure: threshold warnings (F7-MP-07b/c)", () => {
  it("fires when the provider percent meets the configured threshold", () => {
    assert.deepEqual(evaluateQuotaWarning(87, 80), { percent: 87, threshold: 80 });
    assert.deepEqual(evaluateQuotaWarning(80, 80), { percent: 80, threshold: 80 });
  });

  it("stays silent below the threshold, without limits data, or without a threshold", () => {
    assert.equal(evaluateQuotaWarning(79, 80), null);
    assert.equal(evaluateQuotaWarning(undefined, 80), null);
    assert.equal(evaluateQuotaWarning(87, undefined), null);
    assert.equal(evaluateQuotaWarning(undefined, undefined), null);
    assert.equal(evaluateQuotaWarning(NaN, 80), null);
  });

  it("threshold config resolves: finite non-negative only, never a default", () => {
    assert.equal(resolveUsageWarnPercent(80), 80);
    assert.equal(resolveUsageWarnPercent(0), 0);
    assert.equal(resolveUsageWarnPercent(undefined), undefined);
    assert.equal(resolveUsageWarnPercent(-1), undefined);
    assert.equal(resolveUsageWarnPercent(NaN), undefined);
    assert.equal(resolveUsageWarnPercent("80"), undefined);
  });
});

describe("dispatch-cy0 disclosure: cost ceiling (F7-MP-08/BQ3)", () => {
  it("breaches only above a configured ceiling with a cost signal", () => {
    assert.deepEqual(checkCostCeiling(1.5, true, 1), { cost: 1.5, ceiling: 1 });
    assert.equal(checkCostCeiling(1, true, 1), null);
    assert.equal(checkCostCeiling(0.5, true, 1), null);
  });

  it("no ceiling means no check; no cost signal means no breach", () => {
    assert.equal(checkCostCeiling(99, true, undefined), null);
    assert.equal(checkCostCeiling(undefined, false, 1), null);
    assert.equal(checkCostCeiling(99, false, 1), null);
  });

  it("ceiling config resolves: finite non-negative only, never a default", () => {
    assert.equal(resolveCostCeilingUsd(1), 1);
    assert.equal(resolveCostCeilingUsd(0), 0);
    assert.equal(resolveCostCeilingUsd(undefined), undefined);
    assert.equal(resolveCostCeilingUsd(-1), undefined);
    assert.equal(resolveCostCeilingUsd(NaN), undefined);
  });
});

describe("dispatch-cy0 disclosure: preset validator (rider b kernel)", () => {
  it("accepts the three table ids; everything else reads as personal", () => {
    assert.equal(isModelPresetId("personal"), true);
    assert.equal(isModelPresetId("work"), true);
    assert.equal(isModelPresetId("none"), true);
    assert.equal(isModelPresetId("ultra"), false);
    assert.equal(isModelPresetId(""), false);
    assert.equal(isModelPresetId(undefined), false);
    assert.equal(isModelPresetId(null), false);
    assert.equal(resolveModelPreset("work"), "work");
    assert.equal(resolveModelPreset("ultra"), "personal");
    assert.equal(resolveModelPreset(undefined), "personal");
  });
});

// --- Plugin-level harness: host events + tool-before hook + delegate tool. ---

interface Piece3Harness {
  emitHost: (event: HostSessionEvent) => Promise<void>;
  emitToolBefore: (event: ToolExecuteEvent) => void;
  kinds: () => string[];
  data: (kind: string) => Record<string, unknown>[];
  defs: DispatchToolDefinition[];
  delegation: DelegationRegistry;
  sdd: SddRegistry;
  notices: MemoryBackupNoticeLog;
}

function flushEvents(): Promise<void> {
  return new Promise((resolve) => setImmediate(() => setImmediate(() => resolve())));
}

async function harness(extraServices?: Partial<DispatchServiceBindings>): Promise<Piece3Harness> {
  const lines: string[] = [];
  const defs: DispatchToolDefinition[] = [];
  const hosts: Array<(event: HostSessionEvent) => void | Promise<void>> = [];
  const befores: Array<(event: ToolExecuteEvent) => void> = [];
  const delegation = new DelegationRegistry();
  const sdd = new SddRegistry();
  const notices = new MemoryBackupNoticeLog();
  await setupDispatchPlugin(
    {
      appVersion: "test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(listener): void {
        befores.push(listener);
      },
      onToolExecuteAfter(): void {},
      registerTools(register): void {
        register({ add: (def) => void defs.push(def) });
      },
      onHostEvent(_types, listener): void {
        hosts.push(listener);
      },
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    },
    new MemoryGrantRegistry(),
    "/workspace",
    {
      delegation,
      beads: new BeadOperationLedger(),
      council: new CouncilRegistry(),
      grants: new MemoryGrantRegistry(),
      sdd,
      backupNotices: notices,
      ...extraServices,
    },
  );
  const emitHost = hosts[0] as (event: HostSessionEvent) => void | Promise<void>;
  const emitToolBefore = befores[0] as (event: ToolExecuteEvent) => void;
  const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
    lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  return {
    emitHost: async (event) => {
      await emitHost(event);
      await flushEvents();
    },
    emitToolBefore: (event) => emitToolBefore(event),
    kinds: () => parsed().map((p) => p.kind),
    data: (kind) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
    defs,
    delegation,
    sdd,
    notices,
  };
}

function usageEvent(type: string, sessionID: string, extra?: Record<string, unknown>): HostSessionEvent {
  return {
    type,
    data: { sessionID, source: type === "session.usage.recorded" ? "recorded" : "title", ...extra },
  };
}

function fullUsage(cost?: number): Record<string, unknown> {
  return { tokens: TOKENS, ...(cost === undefined ? {} : { cost }) };
}

function boardCall(sessionID?: string): ToolExecuteEvent {
  return {
    tool: "dispatch_status",
    input: { trackerBoard: { issues: [], currentId: null, progressFile: null, lastRefreshed: "t" } },
    ...(sessionID === undefined ? {} : { sessionID }),
    agent: "dispatcher",
  };
}

function boardData(h: Piece3Harness): Record<string, unknown> {
  const found = h.data("tracker.board");
  assert.equal(found.length, 1, `expected one tracker.board log, saw ${found.length}`);
  return found[0] as Record<string, unknown>;
}

describe("dispatch-cy0 disclosure: usage tracking + board assembly", () => {
  it("records updated/recorded events and assembles the current session line", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", fullUsage(1.23)));
    h.emitToolBefore(boardCall("ses-1"));
    const logged = boardData(h);
    assert.equal(logged["usage"], `${TOKEN_LINE} cost:$1.23`);
    assert.equal(logged["quotaWarning"], null);
    assert.equal(logged["ceilingBreach"], null);
  });

  it("the newest event wins (recorded overwrites updated)", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", fullUsage(1)));
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(2)));
    h.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(h)["usage"], `${TOKEN_LINE} cost:$2`);
  });

  it("tracks sessions independently; untracked sessions disclose absence", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(5)));
    h.emitToolBefore(boardCall("ses-2"));
    assert.equal(boardData(h)["usage"], "usage unavailable");
  });

  it("absent cost renders tokens-only; absent usage renders unavailable", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage()));
    h.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(h)["usage"], `${TOKEN_LINE} (cost unavailable)`);
    h.emitToolBefore(boardCall("ses-unknown"));
    assert.equal(h.data("tracker.board")[1]?.["usage"], "usage unavailable");
  });

  it("malformed payloads are ignored, never zero-filled", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", { tokens: { input: 1 } }));
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", { cost: 9 }));
    await h.emitHost({ type: "session.usage.updated", data: { tokens: TOKENS } });
    assert.equal(h.data("usage.ignored").length, 3);
    h.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(h)["usage"], "usage unavailable");
  });
});

describe("dispatch-cy0 disclosure: threshold warnings at assembly", () => {
  it("the percent crossing fires when the limits are reachable", async () => {
    const h = await harness({
      usageLimits: () => ({ goMonthlyPercent: 87 }),
      usageWarnPercent: 80,
    });
    h.emitToolBefore(boardCall("ses-1"));
    assert.deepEqual(boardData(h)["quotaWarning"], { percent: 87, threshold: 80 });
  });

  it("no warning without limits data, without a threshold, or below it", async () => {
    const noLimits = await harness({ usageWarnPercent: 80 });
    noLimits.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(noLimits)["quotaWarning"], null);

    const noThreshold = await harness({ usageLimits: () => ({ goMonthlyPercent: 87 }) });
    noThreshold.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(noThreshold)["quotaWarning"], null);

    const below = await harness({ usageLimits: () => ({ goMonthlyPercent: 10 }), usageWarnPercent: 80 });
    below.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(below)["quotaWarning"], null);
  });

  it("a throwing limits capability degrades to no warning (logged, never fatal)", async () => {
    const h = await harness({
      usageLimits: () => {
        throw new Error("limits down");
      },
      usageWarnPercent: 80,
    });
    h.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(h)["quotaWarning"], null);
    assert.equal(h.data("usage.limits.unresolved").length, 1);
  });
});

describe("dispatch-cy0 disclosure: ceiling breach discloses + escalates", () => {
  it("logs usage.ceiling-breached once on the crossing; the board carries the flag", async () => {
    const h = await harness({ costCeilingUsd: 1 });
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", fullUsage(0.5)));
    assert.equal(h.data("usage.ceiling-breached").length, 0);
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(1.5)));
    const breaches = h.data("usage.ceiling-breached");
    assert.equal(breaches.length, 1);
    assert.deepEqual(breaches[0], { sessionID: "ses-1", cost: 1.5, ceiling: 1 });
    // Still breached, not a new crossing: no second escalation line.
    await h.emitHost(usageEvent("session.usage.updated", "ses-1", fullUsage(2)));
    assert.equal(h.data("usage.ceiling-breached").length, 1);
    h.emitToolBefore(boardCall("ses-1"));
    assert.deepEqual(boardData(h)["ceilingBreach"], { cost: 2, ceiling: 1 });
  });

  it("no ceiling means no check; under the ceiling means no flag", async () => {
    const h = await harness();
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(99)));
    assert.equal(h.data("usage.ceiling-breached").length, 0);
    h.emitToolBefore(boardCall("ses-1"));
    assert.equal(boardData(h)["ceilingBreach"], null);

    const capped = await harness({ costCeilingUsd: 100 });
    await capped.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(99)));
    assert.equal(capped.data("usage.ceiling-breached").length, 0);
    capped.emitToolBefore(boardCall("ses-1"));
    assert.equal(capped.data("tracker.board")[0]?.["ceilingBreach"], null);
  });

  it("quota pressure never dispatches a backup (no auto-switch at the disclosure layer)", async () => {
    const h = await harness({
      usageLimits: () => ({ goMonthlyPercent: 99 }),
      usageWarnPercent: 80,
      costCeilingUsd: 1,
    });
    await h.emitHost(usageEvent("session.usage.recorded", "ses-1", fullUsage(50)));
    h.emitToolBefore(boardCall("ses-1"));
    assert.deepEqual(boardData(h)["quotaWarning"], { percent: 99, threshold: 80 });
    assert.deepEqual(boardData(h)["ceilingBreach"], { cost: 50, ceiling: 1 });
    // The disclosure surface created nothing: no intents, no crash marks.
    assert.deepEqual(h.delegation.snapshot().intents ?? [], []);
    assert.ok(!h.kinds().some((k) => k.startsWith("delegation.") || k === "model.unavailable"));
  });
});

describe("dispatch-cy0 piece 2 riders", () => {
  function envelope(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      delegationId: "del-1",
      lineageId: "lin-1",
      taskId: "task-1",
      seat: "writer",
      issuedBy: "dispatcher",
      taskContent: "do the thing",
      requirements: ["r1"],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "rev-1",
      returnContract: "report back",
      issuedAt: new Date().toISOString(),
      ...overrides,
    };
  }

  async function delegate(
    h: Piece3Harness,
    input: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const def = h.defs.find((d) => d.name === "delegate");
    assert.ok(def !== undefined);
    const out = await def.execute(input, { sessionID: "parent-1", agent: "dispatcher" });
    return JSON.parse(out.content) as Record<string, unknown>;
  }

  it("rider a: backup + malformed repair refuses DELEG-BAD-REQUEST (never a silent drop)", async () => {
    const h = await harness();
    const out = await delegate(h, {
      ...envelope(),
      backup: { forSeat: "writer", trigger: "unavailability" },
      repair: "junk",
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BAD-REQUEST");
    assert.equal(h.delegation.getIntent("del-1"), undefined);
    assert.equal(h.notices.entries().length, 0);
  });

  it("rider a: backup + well-formed repair still refuses the composition", async () => {
    const h = await harness();
    const out = await delegate(h, {
      ...envelope(),
      backup: { forSeat: "writer", trigger: "unavailability" },
      repair: { taskId: "task-1", kind: "task" },
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-BAD-REQUEST");
    assert.equal(h.delegation.getIntent("del-1"), undefined);
  });

  it("rider b: a malformed preset warns once and reads as personal", async () => {
    const h = await harness({ modelPreset: "ultra" as never });
    const warnings = h.data("model.preset.invalid");
    assert.equal(warnings.length, 1);
    assert.deepEqual(warnings[0], { received: "ultra", resolved: "personal" });
    const out = await delegate(h, {
      ...envelope(),
      backup: { forSeat: "writer", trigger: "unavailability" },
    });
    assert.equal(out["registered"], true, JSON.stringify(out));
    assert.equal((out["backup"] as Record<string, unknown>)["backupModel"], "opencode-go/mimo-v2.6-flash");
  });

  it("rider c: the NO-NOTICE refusal carries the log refusal reason in detail", async () => {
    const h = await harness();
    const notice: BackupNotice = {
      id: "dup-1",
      event: "backup.dispatched",
      priorSeat: "writer",
      backupModel: "opencode-go/mimo-v2.6-flash",
      trigger: "unavailability",
    };
    assert.equal(h.notices.record(notice).recorded, true);
    const out = await delegate(h, {
      ...envelope({ delegationId: "dup-1" }),
      backup: { forSeat: "writer", trigger: "unavailability" },
    });
    assert.equal(out["registered"], false);
    assert.equal(out["reason"], "DELEG-BACKUP-NO-NOTICE");
    assert.equal(out["detail"], "BACKUP-NOTICE-DUPLICATE");
    assert.equal(h.delegation.getIntent("dup-1"), undefined);
  });
});
