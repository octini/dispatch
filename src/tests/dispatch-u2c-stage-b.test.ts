// dispatch-u2c STAGE B (F12 remaining obligations, posture-A): the WC-03
// V2-path per-request context-hook re-injection (kernel + setup wiring), the
// posture-A path-b disposition (no compaction hook), and the V2-side
// verification of the WC-02/05/06/09 kernels per the P12 verify scenarios.
// Pi-era src/ untouched (Pi modules are imported here only as the
// cross-layer equality oracle — tests may read across layers).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ARCHIVER_TIER,
  ACTIVE_POSTURE,
  assembleContextReinjection,
  assertZeroSidecars,
  archiveScope,
  compactionHookDisposition,
  combinedSeatHardRules,
  contextReinjectionCosts,
  estimateContextTokens_UNVERIFIED,
  purgeArchives,
  REINJECTION_ALWAYS_ON,
  SEAT_HARD_RULE_SUMMARIES,
  taskArchive,
  atomicArchivePass,
} from "../v2/memory-context.js";
import {
  setupDispatchPlugin,
  type DispatchHostContext,
  type SessionContextEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { seatSystemPrompt } from "../v2/agents.js";
import { THIN_ALWAYS_ON_LAYER, buildReinjectionSet as buildPiReinjectionSet } from "../prompt.js";
import { hardRuleSummary as dispatcherRules } from "../seats/dispatcher.js";
import { hardRuleSummary as writerRules } from "../seats/writer.js";
import { hardRuleSummary as seekerRules } from "../seats/seeker.js";
import { hardRuleSummary as expertRules } from "../seats/expert.js";
import type { SeatId } from "../config.js";

const SEATS: SeatId[] = ["dispatcher", "writer", "seeker", "expert"];
const POINTER = "dispatch-spec rev pending";

const STANDING_JSONC = `{
  "compaction": { "enabled": false },
  "historian": { "disable": true }
}`;

function fixtureBase(): string {
  return join(mkdtempSync(join(tmpdir(), "dispatch-u2c-b-")), "magic-context");
}

function writeStanding(base: string): void {
  mkdirSync(base.slice(0, -"magic-context".length), { recursive: true });
  writeFileSync(`${base}.jsonc`, STANDING_JSONC, "utf8");
}

interface Captured {
  lines: Array<{ kind: string; data: Record<string, unknown> }>;
  contextListeners: Array<(event: SessionContextEvent) => void>;
}

async function setupStageB(
  configBase: string | undefined,
  livingSpecPointer: string | undefined,
  withHook: boolean,
): Promise<Captured> {
  const out: Captured = { lines: [], contextListeners: [] };
  const ctx: DispatchHostContext = {
    appVersion: "stage-b-test",
    onShellCreateBefore(): void {},
    onPermissionEvaluate(): void {},
    onToolExecuteBefore(): void {},
    appendDecisionLog(line: string): void {
      out.lines.push(JSON.parse(line) as { kind: string; data: Record<string, unknown> });
    },
    ...(withHook
      ? {
          onSessionContext(listener: (event: SessionContextEvent) => void): void {
            out.contextListeners.push(listener);
          },
        }
      : {}),
  };
  await setupDispatchPlugin(
    ctx,
    new MemoryGrantRegistry(),
    "/workspace",
    {
      ...(configBase === undefined ? {} : { magicConfig: { configBase } }),
      ...(livingSpecPointer === undefined ? {} : { reinjection: { livingSpecPointer } }),
    },
  );
  return out;
}

function kinds(out: Captured, kind: string): Array<Record<string, unknown>> {
  return out.lines.filter((l) => l.kind === kind).map((l) => l.data);
}

describe("STAGE B WC-03 V2 kernel: the same three spec-defined items as the Pi-era store", () => {
  it("V2 sources equal the Pi-era store verbatim (same store, not a second one)", () => {
    assert.equal(REINJECTION_ALWAYS_ON, THIN_ALWAYS_ON_LAYER);
    assert.equal(SEAT_HARD_RULE_SUMMARIES.dispatcher, dispatcherRules);
    assert.equal(SEAT_HARD_RULE_SUMMARIES.writer, writerRules);
    assert.equal(SEAT_HARD_RULE_SUMMARIES.seeker, seekerRules);
    assert.equal(SEAT_HARD_RULE_SUMMARIES.expert, expertRules);
  });

  it("the Pi assembly wraps the V2 items (labels are display; content is shared)", () => {
    const asm = assembleContextReinjection({ livingSpecPointer: POINTER });
    const pi = buildPiReinjectionSet("dispatcher", POINTER);
    assert.equal(pi[0], `Always-on layer: ${asm.items[0]}`);
    assert.equal(pi[1], `Seat hard rules: ${asm.items[1]}`);
    assert.equal(pi[2], `Living spec: ${asm.items[2]}`);
    assert.equal(asm.items[1], combinedSeatHardRules());
    assert.equal(asm.items[2], POINTER);
  });

  it("the standing set costs [18, 57, 3] = 78, within the 500 target (P12-08)", () => {
    const asm = assembleContextReinjection({ livingSpecPointer: POINTER });
    assert.equal(asm.items.length, 3);
    assert.deepEqual([...asm.costs], [18, 57, 3]);
    assert.equal(asm.totalTokens, 78);
    assert.equal(asm.status, "within-target");
    assert.equal(asm.disclosure, null);
  });

  it("every static seat prompt plus the static set fits the prompt-core target (P12-22)", () => {
    const asm = assembleContextReinjection({ livingSpecPointer: POINTER });
    const cores: Record<string, number> = {};
    for (const seat of SEATS) {
      cores[seat] = estimateContextTokens_UNVERIFIED(seatSystemPrompt(seat)) + asm.totalTokens;
    }
    assert.deepEqual(cores, { dispatcher: 320, writer: 285, seeker: 378, expert: 276 });
    for (const seat of SEATS) assert.ok(cores[seat]! <= 500, `${seat} core fits the target`);
  });
});

describe("STAGE B WC-03 V2 kernel: three-item cap, never-trim, budget gate (P12-09/30)", () => {
  it("an empty pointer refuses at the kernel (no empty third item, never silent)", () => {
    assert.throws(() => assembleContextReinjection({ livingSpecPointer: "" }), /re-injection refused/);
  });

  it("an over-target set still assembles with disclosure (inside the hard cap)", () => {
    const asm = assembleContextReinjection({ livingSpecPointer: `spec ${"word ".repeat(500)}` });
    assert.equal(asm.items.length, 3);
    assert.equal(asm.status, "over-target");
    assert.match(asm.disclosure ?? "", /target/);
    assert.equal(asm.costs.length, 3);
  });

  it("an over-hard-cap set refuses but still attributes per-item costs (P12-30 on refuse)", () => {
    const asm = assembleContextReinjection({ livingSpecPointer: `spec ${"padding ".repeat(1000)}` });
    assert.equal(asm.status, "refused");
    assert.match(asm.disclosure ?? "", /hard cap/);
    assert.equal(asm.costs.length, 3);
    assert.ok(asm.totalTokens > 1000);
    const [a, b, c] = asm.costs;
    assert.equal(asm.totalTokens, a! + b! + c!);
  });

  it("cost attribution pads short inputs, never throws", () => {
    assert.deepEqual([...contextReinjectionCosts([])], [0, 0, 0]);
    assert.deepEqual([...contextReinjectionCosts(["one two"])], [2, 0, 0]);
  });
});

describe("STAGE B WC-03 V2 wiring: setup registers the context hook; the handler injects per request", () => {
  it("registers once with the attributed set; the handler pushes exactly the three items per request", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, POINTER, true);
    assert.equal(out.contextListeners.length, 1);
    const reg = kinds(out, "context.reinjection.registered");
    assert.equal(reg.length, 1);
    assert.deepEqual(
      {
        items: reg[0]?.["items"],
        costs: reg[0]?.["costs"],
        totalTokens: reg[0]?.["totalTokens"],
        status: reg[0]?.["status"],
        seatGate: reg[0]?.["seatGate"],
        livingSpecPointer: reg[0]?.["livingSpecPointer"],
      },
      {
        items: 3,
        costs: [18, 57, 3],
        totalTokens: 78,
        status: "within-target",
        seatGate: "dispatch-seats-only",
        livingSpecPointer: POINTER,
      },
    );
    assert.deepEqual(reg[0]?.["seatCoreEstimate"], { dispatcher: 320, writer: 285, seeker: 378, expert: 276 });
    assert.ok(!("overBudgetSeats" in (reg[0] ?? {})), "no over-budget seat at registration");

    const asm = assembleContextReinjection({ livingSpecPointer: POINTER });
    const listener = out.contextListeners[0]!;
    for (const seat of SEATS) {
      const system: Array<{ type: string; text: string }> = [];
      listener({ sessionID: "ses_test", agent: seat, system });
      assert.equal(system.length, 3, `${seat} turn carries exactly three items`);
      assert.deepEqual(
        system.map((p) => p.text),
        [...asm.items],
      );
      assert.ok(system.every((p) => p.type === "text"));
    }
  });

  it("per-request success is log-free: zero decision-log lines after K successful injections", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, POINTER, true);
    const listener = out.contextListeners[0]!;
    const before = out.lines.length;
    for (let i = 0; i < 3; i++) {
      const system: Array<{ type: string; text: string }> = [];
      listener({ sessionID: "ses_logfree", agent: "writer", system });
      assert.equal(system.length, 3);
    }
    assert.equal(out.lines.length, before, "successful per-request injections log nothing");
  });

  it("a target-level seat-core overage discloses at registration and still injects (F8-PS-02)", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const overTargetPointer = `spec ${"word ".repeat(500)}`;
    const out = await setupStageB(base, overTargetPointer, true);
    assert.equal(out.contextListeners.length, 1);
    const reg = kinds(out, "context.reinjection.registered");
    assert.equal(reg.length, 1);
    assert.equal(reg[0]?.["status"], "over-target");
    const overTarget = reg[0]?.["overTargetSeats"] as string[] | undefined;
    assert.ok(Array.isArray(overTarget) && overTarget.length === 4, "all four seat cores over target");
    assert.match(String(reg[0]?.["targetDisclosure"] ?? ""), /target/);
    assert.ok(!("overBudgetSeats" in (reg[0] ?? {})), "no hard-cap seat overage");
    const listener = out.contextListeners[0]!;
    const system: Array<{ type: string; text: string }> = [];
    listener({ sessionID: "ses_over_target", agent: "dispatcher", system });
    assert.equal(system.length, 3);
  });

  it("non-Dispatch agents and missing agents get no injection (seat gate, disclosed at registration)", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, POINTER, true);
    const listener = out.contextListeners[0]!;
    const foreign: Array<{ type: string; text: string }> = [];
    listener({ sessionID: "ses_x", agent: "build", system: foreign });
    assert.equal(foreign.length, 0);
    const missing: Array<{ type: string; text: string }> = [];
    listener({ sessionID: "ses_x", agent: undefined, system: missing });
    assert.equal(missing.length, 0);
  });

  it("a malformed event refuses with disclosure and never throws", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, POINTER, true);
    const listener = out.contextListeners[0]!;
    listener({ sessionID: "ses_x", agent: "writer", system: undefined });
    const refused = kinds(out, "context.reinjection.refused");
    assert.equal(refused.length, 1);
    assert.match(String(refused[0]?.["reason"] ?? ""), /NO-SYSTEM/);
  });

  it("absent host capability skips with disclosure (never a silent gap)", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, POINTER, false);
    assert.equal(out.contextListeners.length, 0);
    assert.equal(kinds(out, "host.capability.missing").filter((d) => d["capability"] === "onSessionContext").length, 1);
    const skipped = kinds(out, "context.reinjection.skipped");
    assert.equal(skipped.length, 1);
    assert.match(String(skipped[0]?.["reason"] ?? ""), /NO-HOOK/);
  });

  it("an absent pointer skips registration with disclosure (never an invented revision)", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, undefined, true);
    assert.equal(out.contextListeners.length, 0);
    const skipped = kinds(out, "context.reinjection.skipped");
    assert.equal(skipped.length, 1);
    assert.match(String(skipped[0]?.["reason"] ?? ""), /NO-POINTER/);
  });

  it("a refused set never registers (no over-budget injection, P12-09)", async () => {
    const base = fixtureBase();
    writeStanding(base);
    const out = await setupStageB(base, `spec ${"padding ".repeat(1000)}`, true);
    assert.equal(out.contextListeners.length, 0);
    const refused = kinds(out, "context.reinjection.refused");
    assert.equal(refused.length, 1);
    assert.match(String(refused[0]?.["disclosure"] ?? ""), /hard cap/);
  });

  it("posture mismatch does not block re-injection (independent obligations)", async () => {
    const base = fixtureBase();
    mkdirSync(base.slice(0, -"magic-context".length), { recursive: true });
    writeFileSync(`${base}.jsonc`, `{"compaction": {"enabled": true}, "historian": {"disable": false}}`, "utf8");
    const out = await setupStageB(base, POINTER, true);
    assert.equal(out.contextListeners.length, 1);
    assert.equal(kinds(out, "context.posture.mismatch").length, 1);
    assert.equal(kinds(out, "context.reinjection.registered").length, 1);
  });
});

describe("STAGE B WC-01 path-b disposition: no compaction hook under posture-A (P12-02/03)", () => {
  it("posture-A leaves the compaction hook unregistered (probe-gated fallback only)", () => {
    const d = compactionHookDisposition(ACTIVE_POSTURE);
    assert.equal(d.register, false);
    assert.match(d.reason, /probe-gated fallback/);
  });

  it("any other posture still registers nothing before the user-gated probe", () => {
    const d = compactionHookDisposition("magic-managed");
    assert.equal(d.register, false);
    assert.match(d.reason, /user-gated probe/);
  });
});

describe("STAGE B WC-02 V2 (P12-06/23): seeker tier; breach discards cleanly and parks", () => {
  it("tier composed; bound breach discards with no partial entry and parks for bounded retry", () => {
    assert.equal(ARCHIVER_TIER, "seeker-tier");
    assert.deepEqual(atomicArchivePass(true), { persisted: false, parked: true });
    assert.deepEqual(atomicArchivePass(false), { persisted: true, parked: false });
  });
});

describe("STAGE B WC-05 V2 (P12-13/14/15/24): per-seat surfaces; writer archive follows the task ID", () => {
  it("Seeker full; Writer task-scoped; Dispatcher/Expert list-only", () => {
    assert.equal(archiveScope("seeker"), "seeker-full");
    assert.equal(archiveScope("writer"), "writer-task-scoped");
    assert.equal(archiveScope("dispatcher"), "list-only");
    assert.equal(archiveScope("expert"), "list-only");
  });

  it("the writer key follows the task ID across rollover/reuse (never the session ID)", () => {
    assert.equal(taskArchive("tgo-1").key, "task-archive:tgo-1");
    assert.equal(taskArchive("tgo-1").key, taskArchive("tgo-1").key);
    assert.notEqual(taskArchive("tgo-1").key, taskArchive("tgo-2").key);
    assert.equal(taskArchive("tgo-1").scope, "writer-task-scoped");
  });
});

describe("STAGE B WC-06 V2 (P12-16/17): zero sidecars in any non-interactive invocation", () => {
  it("empty sidecars pass; any sidecar refuses", () => {
    assertZeroSidecars([]);
    assert.throws(() => assertZeroSidecars(["historian-write"]), /zero sidecars/);
    assert.throws(() => assertZeroSidecars(["archive-write", "retrieval-sidecar"]), /zero sidecars/);
  });
});

describe("STAGE B WC-09 V2 (P12-29): user-only purge; close and roll never purge", () => {
  it("non-user dispositions refuse; only the explicit user disposition purges", () => {
    assert.throws(() => purgeArchives({ userDirected: false }), /user-only disposition/);
    assert.deepEqual(purgeArchives({ userDirected: true }), { purged: true });
  });
});
