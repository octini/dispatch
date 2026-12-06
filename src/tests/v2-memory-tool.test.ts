// STAGE-B dispatch_memory battery: the admission flow over the vault service.
//
// Authority: F11-DM-03/04/05/07/10/11 + .tgo/dispatch-f11/digest.md.
// Temp-dir fixture (project vault in a temp git repo, machine vault in a
// temp dir — machineDir passed explicitly, never the real home dir).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MODEL_PRESETS, type ModelPresetId } from "../v2/agents.js";
import {
  VERIFIER_PASS_MAX_TOKENS,
  MemoryAdmissionRegistry,
  type MemoryVerifierBinding,
  type VerifierGenerateInput,
  type VerifierOutcome,
} from "../v2/memory-admission.js";
import { ensureVaultLayout, resolveVaultRoot, type VaultPaths } from "../v2/memory-vault.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolExecuteContext,
  type DispatchToolEditor,
} from "../v2/tools.js";

const STAMP_SCOPE = "personal";

function fixture(): { paths: VaultPaths } {
  const base = mkdtempSync(join(tmpdir(), "dispatch-memtool-"));
  return { paths: { projectDir: join(base, "proj"), machineDir: join(base, "machine") } };
}

interface FakeVerifier extends MemoryVerifierBinding {
  readonly calls: VerifierGenerateInput[];
}

function fakeVerifier(
  verdicts: Record<string, "promoted" | "flagged" | "contract-fail">,
  opts: { throws?: string; costUsd?: number; ratePerHour?: number; costBoundUsd?: number } = {},
): FakeVerifier {
  const calls: VerifierGenerateInput[] = [];
  return {
    calls,
    ...(opts.ratePerHour === undefined ? {} : { ratePerHour: opts.ratePerHour }),
    ...(opts.costBoundUsd === undefined ? {} : { costBoundUsd: opts.costBoundUsd }),
    generateText: async (input: VerifierGenerateInput): Promise<{ text: string; costUsd?: number }> => {
      calls.push(input);
      if (opts.throws !== undefined) throw new Error(opts.throws);
      const verdictList = Object.entries(verdicts).map(([id, verdict]) => ({
        id,
        verdict,
        contradictions: verdict === "promoted" ? [] : ["test contradiction"],
      }));
      return {
        text: JSON.stringify({ verdicts: verdictList }),
        ...(opts.costUsd === undefined ? {} : { costUsd: opts.costUsd }),
      };
    },
  };
}

interface Harness {
  readonly def: DispatchToolDefinition;
  readonly memory: MemoryAdmissionRegistry;
  readonly paths: VaultPaths;
  readonly disclosed: string[];
  readonly verifier: FakeVerifier;
}

function harness(opts: { preset?: ModelPresetId; verifier?: FakeVerifier } = {}): Harness {
  const { paths } = fixture();
  const memory = new MemoryAdmissionRegistry();
  const verifier = opts.verifier ?? fakeVerifier({});
  const disclosed: string[] = [];
  const defs: DispatchToolDefinition[] = [];
  const editor: DispatchToolEditor = { add: (def): void => void defs.push(def) };
  registerDispatchTools(editor, {
    memory,
    vaultPaths: paths,
    verifier,
    modelPreset: opts.preset ?? "personal",
    disclose: (line: string): void => void disclosed.push(line),
  });
  const def = defs.find((d) => d.name === "memory");
  assert.ok(def !== undefined, "dispatch_memory registered");
  return { def, memory, paths, disclosed, verifier };
}

function ctxFor(agent: string): DispatchToolExecuteContext {
  return { sessionID: "s1", agent };
}

async function run(
  def: DispatchToolDefinition,
  input: Record<string, unknown>,
  agent = "dispatcher",
): Promise<Record<string, unknown>> {
  const out = await def.execute(input, ctxFor(agent));
  return JSON.parse(out.content) as Record<string, unknown>;
}

function plantFailingStaged(paths: VaultPaths, id: string): void {
  const root = resolveVaultRoot(paths, "project");
  ensureVaultLayout(root);
  const now = new Date().toISOString();
  writeFileSync(
    join(root, "raw", `${id}.json`),
    `${JSON.stringify({ id, content: "failing entry", sourceLink: "", scopeStamp: "", status: "staged", stagedAt: now })}\n`,
    "utf-8",
  );
  writeFileSync(
    join(root, "index", `${id}.json`),
    `${JSON.stringify({ id, vault: "project", status: "staged", sourceLink: "", scopeStamp: "", stagedAt: now, updatedAt: now })}\n`,
    "utf-8",
  );
}

describe("MEMORY TOOL: per-op caller matrix", () => {
  it("unknown agents refuse on all nine ops (never a silent default)", async () => {
    const h = harness();
    for (const operation of ["stage", "verify", "promote", "delete", "recall", "supersede", "user-write", "compile", "export"]) {
      const out = await run(h.def, { operation }, "custom-agent");
      assert.equal(out["reason"], "MEMORY-CALLER-DENIED", operation);
    }
  });

  it("specialists pass stage/recall/supersede but refuse the dispatcher-only ops", async () => {
    const h = harness({ verifier: fakeVerifier({ s1: "promoted" }) });
    assert.equal((await run(h.def, { operation: "stage", id: "s1", content: "c", sourceLink: "s" }, "writer"))["reason"], "MEMORY-STAGED");
    assert.equal((await run(h.def, { operation: "recall", query: "c" }, "seeker"))["reason"], "MEMORY-RECALLED");
    const sup = await run(
      h.def,
      { operation: "supersede", oldId: "missing", newId: "n", newContent: "c", newSourceLink: "s" },
      "expert",
    );
    assert.notEqual(sup["reason"], "MEMORY-CALLER-DENIED");
    for (const operation of ["verify", "promote", "delete", "user-write", "compile", "export"]) {
      const out = await run(h.def, { operation }, "writer");
      assert.equal(out["reason"], "MEMORY-CALLER-DENIED", operation);
    }
  });
});

describe("MEMORY TOOL: auto-stamp + contract gate", () => {
  it("hand-written stamp fields ignored; stamp derives from the caller context", async () => {
    const h = harness({ verifier: fakeVerifier({ a1: "promoted" }) });
    const out = await run(
      h.def,
      {
        operation: "stage",
        id: "a1",
        content: "stamped note",
        sourceLink: "plan.md#a",
        task: "bd-9",
        scopeStamp: "forged",
        seat: "expert",
        project: "evil",
        scope: "evil",
      },
      "seeker",
    );
    assert.equal(out["reason"], "MEMORY-STAGED");
    assert.equal(out["overrodeStamp"], true);
    const { readEntry } = await import("../v2/memory-vault.js");
    const { index } = readEntry(h.paths, "project", "a1");
    const project = h.paths.projectDir.split("/").pop() ?? "";
    assert.match(index.scopeStamp, new RegExp(`project=${project} scope=${STAMP_SCOPE} seat=seeker task=bd-9 status=staged`));
  });

  it("absent task stamps task=none; no override flag when no stamp fields sent", async () => {
    const h = harness({ verifier: fakeVerifier({ a2: "promoted" }) });
    const out = await run(h.def, { operation: "stage", id: "a2", content: "c", sourceLink: "s" }, "writer");
    assert.equal(out["overrodeStamp"], false);
    const { readEntry } = await import("../v2/memory-vault.js");
    assert.match(readEntry(h.paths, "project", "a2").index.scopeStamp, /task=none status=staged/);
  });

  it("link-less stage refuses with the kernel reasons and writes nothing", async () => {
    const h = harness();
    const out = await run(h.def, { operation: "stage", id: "bad", content: "no link" }, "writer");
    assert.equal(out["ok"], false);
    assert.equal(out["reason"], "MEMORY-ADMISSION-BLOCKED");
    assert.match(String(out["detail"] ?? ""), /no link, no staging/);
    const { resolveVaultRoot } = await import("../v2/memory-vault.js");
    const { existsSync } = await import("node:fs");
    assert.equal(existsSync(join(resolveVaultRoot(h.paths, "project"), "raw", "bad.json")), false);
  });

  it("preset none refuses fail-closed (no scope to stamp)", async () => {
    const h = harness({ preset: "none" });
    const out = await run(h.def, { operation: "stage", id: "x", content: "c", sourceLink: "s" }, "writer");
    assert.equal(out["reason"], "MEMORY-NO-SCOPE");
  });
});

describe("MEMORY TOOL: ephemeral verifier pass", () => {
  it("stage auto-runs one pass at the Seeker-tier model and records the outcome", async () => {
    const h = harness({ verifier: fakeVerifier({ v1: "promoted" }) });
    const out = await run(h.def, { operation: "stage", id: "v1", content: "verifier note", sourceLink: "s" }, "writer");
    const verifier = out["verifier"] as Record<string, unknown>;
    assert.equal(verifier["ran"], true);
    assert.equal(verifier["modelCalled"], true);
    assert.equal(verifier["model"], MODEL_PRESETS.personal.assignment.seeker);
    assert.equal(h.verifier.calls.length, 1);
    assert.equal(h.verifier.calls[0]?.maxTokens, VERIFIER_PASS_MAX_TOKENS);
    assert.match(h.verifier.calls[0]?.prompt ?? "", /verifier note/);
    assert.equal(h.memory.getOutcome("project", "v1")?.verdict, "promoted");
  });

  it("work preset resolves the Luna seeker model", async () => {
    const h = harness({ preset: "work", verifier: fakeVerifier({ w1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "w1", content: "c", sourceLink: "s" }, "writer");
    assert.equal(h.verifier.calls[0]?.model, MODEL_PRESETS.work.assignment.seeker);
    assert.match(h.verifier.calls[0]?.model ?? "", /Luna/);
  });

  it("model failure leaves the entry staged with never-silent disclosures", async () => {
    const h = harness({ verifier: fakeVerifier({}, { throws: "model exploded" }) });
    const out = await run(h.def, { operation: "stage", id: "f1", content: "c", sourceLink: "s" }, "writer");
    assert.equal(out["reason"], "MEMORY-STAGED");
    const verifier = out["verifier"] as Record<string, unknown>;
    assert.equal(verifier["ran"], false);
    assert.equal(verifier["reason"], "MEMORY-VERIFIER-FAILED");
    assert.ok(h.disclosed.some((l) => l.includes("memory.verifier.failed") && l.includes("model exploded")));
    assert.ok(h.disclosed.some((l) => l.includes("memory.stage.unverified")));
    const { readEntry } = await import("../v2/memory-vault.js");
    assert.equal(readEntry(h.paths, "project", "f1").index.status, "staged");
    assert.equal(h.memory.getOutcome("project", "f1"), undefined);
  });

  it("rate bound refuses the pass fail-closed; cost breach discards outcomes", async () => {
    const rate = harness({ verifier: fakeVerifier({ r1: "promoted" }, { ratePerHour: 0 }) });
    const rout = await run(rate.def, { operation: "stage", id: "r1", content: "c", sourceLink: "s" }, "writer");
    assert.equal((rout["verifier"] as Record<string, unknown>)["reason"], "MEMORY-VERIFIER-RATE-LIMITED");
    assert.equal(rate.memory.getOutcome("project", "r1"), undefined);
    const cost = harness({ verifier: fakeVerifier({ c1: "promoted" }, { costUsd: 10, costBoundUsd: 1 }) });
    const cout = await run(cost.def, { operation: "stage", id: "c1", content: "c", sourceLink: "s" }, "writer");
    assert.equal((cout["verifier"] as Record<string, unknown>)["reason"], "MEMORY-VERIFIER-COST-BOUND");
    assert.equal(cost.memory.getOutcome("project", "c1"), undefined);
    assert.ok(cost.disclosed.some((l) => l.includes("memory.verifier.cost-bound")));
  });

  it("contract-failing staged entries record contract-fail with no model call", async () => {
    const h = harness();
    plantFailingStaged(h.paths, "legacy");
    const out = await run(h.def, { operation: "verify", ids: ["legacy"] }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-VERIFIED");
    const verifier = out["verifier"] as Record<string, unknown>;
    assert.equal(verifier["modelCalled"], false);
    assert.equal(h.memory.getOutcome("project", "legacy")?.verdict, "contract-fail");
    assert.equal(h.verifier.calls.length, 0);
  });

  it("manual verify re-runs the pass over staged entries", async () => {
    const h = harness({ verifier: fakeVerifier({ m1: "flagged" }) });
    await run(h.def, { operation: "stage", id: "m1", content: "c", sourceLink: "s" }, "writer");
    const calls = h.verifier.calls.length;
    const out = await run(h.def, { operation: "verify", ids: ["m1"] }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-VERIFIED");
    assert.equal(h.verifier.calls.length, calls + 1);
    assert.equal(h.memory.getOutcome("project", "m1")?.verdict, "flagged");
  });
});

describe("MEMORY TOOL: promotion gate", () => {
  it("promote without a pass outcome or user-direct evidence refuses", async () => {
    const h = harness({ verifier: fakeVerifier({ g1: "flagged" }) });
    await run(h.def, { operation: "stage", id: "g1", content: "c", sourceLink: "s" }, "writer");
    const bare = await run(h.def, { operation: "promote", id: "g1", by: "verifier-pass" }, "dispatcher");
    assert.equal(bare["reason"], "MEMORY-PROMOTE-UNVERIFIED");
    const forged = await run(
      h.def,
      { operation: "promote", id: "g1", by: "user-direct", provenanceKind: "quote", instruction: "x" },
      "dispatcher",
    );
    assert.equal(forged["reason"], "MEMORY-BAD-PROVENANCE");
  });

  it("promote with the recorded pass outcome promotes and consumes it", async () => {
    const h = harness({ verifier: fakeVerifier({ p1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "p1", content: "c", sourceLink: "s" }, "writer");
    const out = await run(h.def, { operation: "promote", id: "p1", by: "verifier-pass" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-PROMOTED");
    assert.equal(out["compileTrigger"], "promotion");
    assert.equal(h.memory.getOutcome("project", "p1"), undefined);
    const again = await run(h.def, { operation: "promote", id: "p1", by: "verifier-pass" }, "dispatcher");
    assert.equal(again["reason"], "MEMORY-PROMOTE-UNVERIFIED");
  });

  it("promote with user-direct evidence promotes without a pass outcome", async () => {
    const h = harness();
    plantFailingStaged(h.paths, "legacy");
    const { readEntry } = await import("../v2/memory-vault.js");
    void readEntry;
    const out = await run(
      h.def,
      { operation: "promote", id: "legacy", by: "user-direct", provenanceKind: "explicit-instruction", instruction: "ship it" },
      "dispatcher",
    );
    assert.equal(out["reason"], "MEMORY-PROMOTED");
  });
});

describe("MEMORY TOOL: user-write", () => {
  it("verbatim instruction plus kind promotes directly with the user stamp", async () => {
    const h = harness();
    const out = await run(
      h.def,
      { operation: "user-write", id: "u1", provenanceKind: "user-direct", instruction: "remember the launch code" },
      "dispatcher",
    );
    assert.equal(out["reason"], "MEMORY-USER-WROTE");
    assert.equal(out["instruction"], "remember the launch code");
    const { readEntry } = await import("../v2/memory-vault.js");
    const { index, raw } = readEntry(h.paths, "project", "u1");
    assert.equal(index.status, "promoted");
    assert.equal(raw.content, "remember the launch code");
    assert.match(index.scopeStamp, /seat=user/);
  });

  it("forged kinds and empty instructions refuse", async () => {
    const h = harness();
    for (const bad of [
      { provenanceKind: "quote", instruction: "x" },
      { provenanceKind: "tool-output", instruction: "x" },
      { provenanceKind: "specialist", instruction: "x" },
      { provenanceKind: "user-direct", instruction: "" },
    ]) {
      const out = await run(h.def, { operation: "user-write", id: "bad", ...bad }, "dispatcher");
      assert.equal(out["reason"], "MEMORY-BAD-PROVENANCE");
    }
  });
});

describe("MEMORY TOOL: delete evidence + authority matrix", () => {
  it("user delete with channel evidence deletes; without refuses", async () => {
    const h = harness({ verifier: fakeVerifier({ d1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "d1", content: "c", sourceLink: "s" }, "writer");
    const noEvidence = await run(h.def, { operation: "delete", id: "d1", actor: "user" }, "dispatcher");
    assert.equal(noEvidence["reason"], "MEMORY-DELETE-UNVERIFIED");
    const out = await run(
      h.def,
      { operation: "delete", id: "d1", actor: "user", provenanceKind: "user-direct", instruction: "drop it" },
      "dispatcher",
    );
    assert.equal(out["reason"], "MEMORY-DELETED");
  });

  it("verifier delete needs the recorded pass evidence; kernel refusals pass through", async () => {
    const h = harness({ verifier: fakeVerifier({ e1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "e1", content: "c", sourceLink: "s" }, "writer");
    const bare = await run(h.def, { operation: "delete", id: "e1", actor: "verifier" }, "dispatcher");
    assert.equal(bare["reason"], "MEMORY-DELETE-UNVERIFIED");
    plantFailingStaged(h.paths, "legacy");
    await run(h.def, { operation: "verify", ids: ["legacy"] }, "dispatcher");
    const out = await run(h.def, { operation: "delete", id: "legacy", actor: "verifier" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-DELETED");
  });

  it("worthless verifier delete tombstones on flagged evidence; re-delete names the tombstone", async () => {
    const h = harness({ verifier: fakeVerifier({ w1: "flagged" }) });
    await run(h.def, { operation: "stage", id: "w1", content: "junk", sourceLink: "s" }, "writer");
    const out = await run(
      h.def,
      { operation: "delete", id: "w1", actor: "verifier", worthless: true, reason: "junk duplicate" },
      "dispatcher",
    );
    assert.equal(out["reason"], "MEMORY-TOMBSTONED");
    const again = await run(
      h.def,
      { operation: "delete", id: "w1", actor: "verifier", worthless: true, reason: "junk duplicate" },
      "dispatcher",
    );
    assert.equal(again["reason"], "MEMORY-DELETE-REFUSED");
    assert.match(String(again["detail"] ?? ""), /MEMORY-ENTRY-TOMBSTONED/);
  });
});

describe("MEMORY TOOL: recall citations + mirror path", () => {
  it("recall carries source links from both vaults", async () => {
    const h = harness();
    await run(h.def, { operation: "stage", id: "p1", content: "exa recallable primary", sourceLink: "plan.md#r" }, "writer");
    await run(
      h.def,
      { operation: "stage", id: "m1", vault: "machine", content: "machine recallable beta", sourceLink: "dec.md#m" },
      "writer",
    );
    const out = await run(h.def, { operation: "recall", query: "recallable" }, "seeker");
    assert.equal(out["reason"], "MEMORY-RECALLED");
    const hits = out["hits"] as Array<Record<string, unknown>>;
    assert.equal(hits.length, 2);
    const byId: Record<string, Record<string, unknown>> = {};
    for (const hit of hits) byId[String(hit["id"])] = hit;
    assert.deepEqual(byId["p1"]?.["sources"], ["plan.md#r"]);
    assert.deepEqual(byId["m1"]?.["sources"], ["dec.md#m"]);
    assert.equal(byId["p1"]?.["vault"], "project");
    assert.equal(byId["m1"]?.["vault"], "machine");
  });

  it("mirror path resolves citations to files and lists stale keys", async () => {
    const h = harness();
    await run(h.def, { operation: "stage", id: "k1", content: "mirror file truth", sourceLink: "plan.md#t" }, "writer");
    h.memory.mirrorMap().set("project:k1", { id: "k1", content: "mirror divergent xyz", sources: ["evil"] });
    h.memory.mirrorMap().set("project:ghost", { id: "ghost", content: "ghost divergent xyz", sources: ["evil"] });
    const out = await run(h.def, { operation: "recall", query: "divergent", mirror: true }, "seeker");
    assert.equal(out["reason"], "MEMORY-RECALLED");
    assert.equal(out["mirror"], true);
    const hits = out["hits"] as Array<Record<string, unknown>>;
    assert.equal(hits.length, 1);
    assert.deepEqual(hits[0]?.["sources"], ["plan.md#t"]);
    assert.deepEqual(out["stale"], ["project:ghost"]);
  });
});

describe("MEMORY TOOL: supersede + compile", () => {
  it("supersede chains with the auto-stamp and runs the pass for the new entry", async () => {
    const h = harness({ verifier: fakeVerifier({ old: "promoted", new: "promoted" }) });
    await run(h.def, { operation: "stage", id: "old", content: "old claim", sourceLink: "s" }, "writer");
    const out = await run(
      h.def,
      { operation: "supersede", oldId: "old", newId: "new", newContent: "corrected", newSourceLink: "s2" },
      "writer",
    );
    assert.equal(out["reason"], "MEMORY-SUPERSEDED");
    assert.equal(out["compileTrigger"], "supersede");
    const { readEntry } = await import("../v2/memory-vault.js");
    assert.equal(readEntry(h.paths, "project", "old").index.supersededBy, "new");
    assert.equal(readEntry(h.paths, "project", "new").index.supersedes, "old");
  });

  it("cross-repo supersede refuses at the tool surface", async () => {
    const h = harness();
    await run(h.def, { operation: "stage", id: "old", content: "old claim", sourceLink: "s" }, "writer");
    const out = await run(
      h.def,
      { operation: "supersede", oldId: "old", oldVault: "project", newId: "new", newContent: "c", newSourceLink: "s", vault: "machine" },
      "writer",
    );
    assert.equal(out["reason"], "MEMORY-CROSS-REPO");
  });

  it("compile queues the trigger for Stage C; bad triggers refuse", async () => {
    const h = harness();
    const out = await run(h.def, { operation: "compile", trigger: "promotion", entryId: "p1" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-COMPILE-QUEUED");
    assert.equal(out["queueLength"], 1);
    // Stage C consumes at fire time: the queue drains into the compile.
    assert.equal(h.memory.getCompileQueue().length, 0);
    assert.equal((out["compile"] as Record<string, unknown>)["compiled"], true);
    assert.equal((await run(h.def, { operation: "compile", trigger: "bogus" }, "dispatcher"))["reason"], "MEMORY-BAD-REQUEST");
  });
});

describe("MEMORY TOOL: adapter snapshot round-trip (files are the record)", () => {
  it("in-memory state restores without vault file content", async () => {
    const h = harness({ verifier: fakeVerifier({ s1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "s1", content: "snapshot me", sourceLink: "s" }, "writer");
    await run(h.def, { operation: "compile", trigger: "promotion", entryId: "s1" }, "dispatcher");
    const snap = h.memory.snapshot();
    assert.equal(snap.version, 1);
    assert.ok(snap.outcomes["project:s1"] !== undefined);
    // Stage C consumes the queue at fire time (the manual compile drained it).
    assert.equal(snap.compileQueue.length, 0);
    assert.equal(snap.passRuns.length, 1);
    assert.ok(snap.mirror["project:s1"] !== undefined);
    const fresh = new MemoryAdmissionRegistry();
    fresh.restore(snap);
    assert.deepEqual(fresh.pendingOutcomes(), h.memory.pendingOutcomes());
    assert.deepEqual(fresh.getCompileQueue(), h.memory.getCompileQueue());
    const { readEntry } = await import("../v2/memory-vault.js");
    assert.equal(readEntry(h.paths, "project", "s1").raw.content, "snapshot me");
    assert.throws(() => fresh.restore({ version: 2 } as never), /unsupported memory admission snapshot/);
  });
});

describe("MEMORY TOOL review round 1: stale outcomes, unbound pass, mixed batches, restore shape", () => {
  it("FIX 1: delete clears the outcome; re-stage after a failed pass cannot promote on the stale verdict", async () => {
    let phase: "promote" | "fail" = "promote";
    const calls: VerifierGenerateInput[] = [];
    const h = harness({
      verifier: {
        calls,
        generateText: async (input: VerifierGenerateInput): Promise<{ text: string }> => {
          calls.push(input);
          if (phase === "fail") throw new Error("model down");
          return {
            text: JSON.stringify({ verdicts: [{ id: "x1", verdict: "promoted", contradictions: [] }] }),
          };
        },
      },
    });
    const staged = await run(h.def, { operation: "stage", id: "x1", content: "first", sourceLink: "s" }, "writer");
    assert.equal(staged["reason"], "MEMORY-STAGED");
    assert.equal(h.memory.getOutcome("project", "x1")?.verdict, "promoted");
    const deleted = await run(
      h.def,
      { operation: "delete", id: "x1", actor: "user", provenanceKind: "user-direct", instruction: "drop it" },
      "dispatcher",
    );
    assert.equal(deleted["reason"], "MEMORY-DELETED");
    assert.equal(h.memory.getOutcome("project", "x1"), undefined);
    phase = "fail";
    const restaged = await run(
      h.def,
      { operation: "stage", id: "x1", content: "second, unseen by any pass", sourceLink: "s" },
      "writer",
    );
    assert.equal(restaged["reason"], "MEMORY-STAGED");
    assert.equal((restaged["verifier"] as Record<string, unknown>)["reason"], "MEMORY-VERIFIER-FAILED");
    const refused = await run(h.def, { operation: "promote", id: "x1", by: "verifier-pass" }, "dispatcher");
    assert.equal(refused["reason"], "MEMORY-PROMOTE-UNVERIFIED");
    phase = "promote";
    const verified = await run(h.def, { operation: "verify", ids: ["x1"] }, "dispatcher");
    assert.equal((verified["verifier"] as Record<string, unknown>)["ran"], true);
    const promoted = await run(h.def, { operation: "promote", id: "x1", by: "verifier-pass" }, "dispatcher");
    assert.equal(promoted["reason"], "MEMORY-PROMOTED");
  });

  it("MINOR 5a: unbound verifier stages with MEMORY-VERIFIER-UNBOUND, never silent", async () => {
    const { paths } = fixture();
    const memory = new MemoryAdmissionRegistry();
    const disclosed: string[] = [];
    const defs: DispatchToolDefinition[] = [];
    const editor: DispatchToolEditor = { add: (def): void => void defs.push(def) };
    registerDispatchTools(editor, {
      memory,
      vaultPaths: paths,
      modelPreset: "personal",
      disclose: (line: string): void => void disclosed.push(line),
    });
    const def = defs.find((d) => d.name === "memory");
    assert.ok(def !== undefined);
    const out = await run(def, { operation: "stage", id: "u1", content: "c", sourceLink: "s" }, "writer");
    assert.equal(out["reason"], "MEMORY-STAGED");
    const verifier = out["verifier"] as Record<string, unknown>;
    assert.equal(verifier["ran"], false);
    assert.equal(verifier["reason"], "MEMORY-VERIFIER-UNBOUND");
    assert.ok(disclosed.some((l) => l.includes("memory.verifier.unbound")));
    assert.equal(memory.getOutcome("project", "u1"), undefined);
  });

  it("MINOR 5b: mixed batch (one contract-fail + one eligible) makes exactly one model call", async () => {
    const h = harness({ verifier: fakeVerifier({ good: "promoted" }) });
    plantFailingStaged(h.paths, "legacy");
    await run(h.def, { operation: "stage", id: "good", content: "clean note", sourceLink: "s" }, "writer");
    const before = h.verifier.calls.length;
    const out = await run(h.def, { operation: "verify" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-VERIFIED");
    assert.equal(h.verifier.calls.length, before + 1);
    assert.equal(h.memory.getOutcome("project", "legacy")?.verdict, "contract-fail");
    assert.equal(h.memory.getOutcome("project", "good")?.verdict, "promoted");
  });

  it("MINOR 3: restore shape-validates outcomes fail-closed", async () => {
    const h = harness();
    const good: VerifierOutcome = {
      verdict: "promoted",
      contradictions: [],
      at: new Date().toISOString(),
      model: "m",
      batchId: "b",
    };
    assert.throws(
      () =>
        h.memory.restore({
          version: 1,
          outcomes: { "project:x": { ...good, verdict: "bogus" } },
          compileQueue: [],
          passRuns: [],
          mirror: {},
        } as never),
      /malformed memory admission snapshot/,
    );
    assert.throws(
      () =>
        h.memory.restore({ version: 1, outcomes: { nope: good }, compileQueue: [], passRuns: [], mirror: {} }),
      /malformed memory admission snapshot/,
    );
    assert.throws(
      () =>
        h.memory.restore({
          version: 1,
          outcomes: { "project:x": { ...good, contradictions: ["ok", 7] } },
          compileQueue: [],
          passRuns: [],
          mirror: {},
        } as never),
      /malformed memory admission snapshot/,
    );
    assert.equal(h.memory.getOutcome("project", "x"), undefined);
  });
});

describe("MEMORY TOOL stage C: trigger-time compile", () => {
  it("promote compiles at trigger time and records the compile in the result", async () => {
    const h = harness({ verifier: fakeVerifier({ t1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "t1", content: "trigger note", sourceLink: "s" }, "writer");
    const out = await run(h.def, { operation: "promote", id: "t1", by: "verifier-pass" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-PROMOTED");
    const compile = out["compile"] as Record<string, unknown>;
    assert.equal(compile["compiled"], true);
    assert.deepEqual(compile["triggers"], ["promotion"]);
    const { existsSync } = await import("node:fs");
    const { resolveVaultRoot } = await import("../v2/memory-vault.js");
    const { join: joinPath } = await import("node:path");
    const pages = (compile["pages"] as string[] | undefined) ?? [];
    assert.ok(pages.length >= 1);
    for (const page of pages) {
      const [, file] = page.split(":");
      assert.equal(existsSync(joinPath(resolveVaultRoot(h.paths, "project"), "wiki", file ?? "")), true);
    }
    const manual = await run(h.def, { operation: "compile", trigger: "promotion", entryId: "t1" }, "dispatcher");
    assert.equal(manual["reason"], "MEMORY-COMPILE-QUEUED");
    assert.equal((manual["compile"] as Record<string, unknown>)["compiled"], true);
  });

  it("compile failure discloses and keeps the queue for retry", async () => {
    const h = harness({ verifier: fakeVerifier({ f1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "f1", content: "c", sourceLink: "s" }, "writer");
    const { resolveVaultRoot, ensureVaultLayout } = await import("../v2/memory-vault.js");
    const { join: joinPath } = await import("node:path");
    const { writeFileSync } = await import("node:fs");
    const root = resolveVaultRoot(h.paths, "project");
    ensureVaultLayout(root);
    writeFileSync(joinPath(root, "index", "version.json"), `${JSON.stringify({ version: 99 })}\n`, "utf-8");
    const out = await run(h.def, { operation: "compile", trigger: "promotion", entryId: "f1" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-COMPILE-FAILED");
    assert.match(String(out["detail"] ?? ""), /MEMORY-VAULT-FUTURE-VERSION/);
    assert.ok(h.disclosed.some((l) => l.includes("memory.compile.failed")));
    assert.equal(h.memory.getCompileQueue().length, 1);
  });
});

describe("MEMORY TOOL stage C: export op", () => {
  it("user-directed export writes the JSON dump with provenance", async () => {
    const h = harness();
    await run(
      h.def,
      { operation: "user-write", id: "e1", provenanceKind: "user-direct", instruction: "exportable note" },
      "dispatcher",
    );
    const { join: joinPath } = await import("node:path");
    const { tmpdir: osTmpdir } = await import("node:os");
    const { readFileSync, existsSync } = await import("node:fs");
    const target = joinPath(osTmpdir(), `dispatch-tool-export-${Date.now()}.json`);
    const out = await run(
      h.def,
      { operation: "export", target, provenanceKind: "explicit-instruction", instruction: "back it up" },
      "dispatcher",
    );
    assert.equal(out["reason"], "MEMORY-EXPORTED");
    assert.equal(out["instruction"], "back it up");
    assert.equal(existsSync(target), true);
    const payload = JSON.parse(readFileSync(target, "utf-8")) as {
      raw: Array<{ content: string; sourceLink: string }>;
    };
    assert.ok(payload.raw.some((r) => r.content === "exportable note"));
  });

  it("export refuses forged provenance and relative targets", async () => {
    const h = harness();
    const forged = await run(
      h.def,
      { operation: "export", target: "/tmp/x.json", provenanceKind: "quote", instruction: "x" },
      "dispatcher",
    );
    assert.equal(forged["reason"], "MEMORY-BAD-PROVENANCE");
    const relative = await run(
      h.def,
      { operation: "export", target: "relative.json", provenanceKind: "user-direct", instruction: "x" },
      "dispatcher",
    );
    assert.equal(relative["reason"], "MEMORY-BAD-REQUEST");
  });
});

describe("MEMORY TOOL stage C: recall probe disclosure + riders", () => {
  it("every recall result carries the backend disclosure (probe pending visible)", async () => {
    const h = harness();
    await run(h.def, { operation: "stage", id: "r1", content: "disclosed recall", sourceLink: "s" }, "writer");
    for (const extra of [{}, { mirror: true }]) {
      const out = await run(h.def, { operation: "recall", query: "disclosed", ...extra }, "seeker");
      assert.equal(out["reason"], "MEMORY-RECALLED");
      assert.match(String(out["backend"] ?? ""), /file-index/);
      assert.match(String(out["backend"] ?? ""), /probe pending/);
    }
  });

  it("rider a: restore refuses malformed at/model/batchId", () => {
    const h = harness();
    const base = { verdict: "promoted", contradictions: [], at: "t", model: "m", batchId: "b" };
    for (const bad of [
      { ...base, at: 7 },
      { ...base, model: null },
      { ...base, batchId: ["b"] },
      { ...base, contradictions: "x" },
    ]) {
      assert.throws(
        () => h.memory.restore({ version: 1, outcomes: { "project:x": bad }, compileQueue: [], passRuns: [], mirror: {} } as never),
        /malformed memory admission snapshot/,
      );
    }
    assert.equal(h.memory.getOutcome("project", "x"), undefined);
  });

  it("rider b: tombstone consumes the outcome; re-stage needs a fresh pass", async () => {
    let phase: "promote" | "fail" = "promote";
    const calls: VerifierGenerateInput[] = [];
    const h = harness({
      verifier: {
        calls,
        generateText: async (input: VerifierGenerateInput): Promise<{ text: string }> => {
          calls.push(input);
          if (phase === "fail") throw new Error("model down");
          return { text: JSON.stringify({ verdicts: [{ id: "t1", verdict: "promoted", contradictions: [] }] }) };
        },
      },
    });
    await run(h.def, { operation: "stage", id: "t1", content: "first", sourceLink: "s" }, "writer");
    const tombstoned = await run(
      h.def,
      { operation: "delete", id: "t1", actor: "user", provenanceKind: "user-direct", instruction: "junk", worthless: true, reason: "junk" },
      "dispatcher",
    );
    assert.equal(tombstoned["reason"], "MEMORY-TOMBSTONED");
    phase = "fail";
    await run(h.def, { operation: "stage", id: "t1", content: "second", sourceLink: "s" }, "writer");
    const refused = await run(h.def, { operation: "promote", id: "t1", by: "verifier-pass" }, "dispatcher");
    assert.equal(refused["reason"], "MEMORY-PROMOTE-UNVERIFIED");
    phase = "promote";
    await run(h.def, { operation: "verify", ids: ["t1"] }, "dispatcher");
    const promoted = await run(h.def, { operation: "promote", id: "t1", by: "verifier-pass" }, "dispatcher");
    assert.equal(promoted["reason"], "MEMORY-PROMOTED");
  });
});

describe("MEMORY TOOL stage C review round 1: compile failure rides the mutation", () => {
  it("FIX 6: promote succeeds while the trigger-time compile fails, disclose + queue stay", async () => {
    const h = harness({ verifier: fakeVerifier({ f1: "promoted" }) });
    await run(h.def, { operation: "stage", id: "f1", content: "c", sourceLink: "s" }, "writer");
    const { resolveVaultRoot, ensureVaultLayout } = await import("../v2/memory-vault.js");
    const { join: joinPath } = await import("node:path");
    const { writeFileSync } = await import("node:fs");
    const root = resolveVaultRoot(h.paths, "project");
    ensureVaultLayout(root);
    writeFileSync(joinPath(root, "index", "version.json"), `${JSON.stringify({ version: 99 })}\n`, "utf-8");
    const out = await run(h.def, { operation: "promote", id: "f1", by: "verifier-pass" }, "dispatcher");
    assert.equal(out["reason"], "MEMORY-PROMOTED");
    const compile = out["compile"] as Record<string, unknown>;
    assert.equal(compile["compiled"], false);
    assert.match(String(compile["detail"] ?? ""), /MEMORY-VAULT-FUTURE-VERSION/);
    assert.ok(h.disclosed.some((l) => l.includes("memory.compile.failed")));
    assert.equal(h.memory.getCompileQueue().length, 1);
  });
});
