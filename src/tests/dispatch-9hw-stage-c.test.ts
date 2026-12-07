// dispatch-9hw STAGE C: the vision dispute surface + the record registry +
// the draft-artifact binding check + the dispatch_vision tool.
//
// Authority: docs/features/vision-lane.md F17-VL-11 (revisable best
// reading, never ground truth; anyone may flag DISPUTED → a budgeted
// re-read; the original preserved) + src/v2/vision-flags.ts-style
// registry pattern (snapshot/restore like the delegation registry).
// No image reads, no model calls: records, disputes, re-reads,
// bindings, and the tool surface only.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkVisionBinding,
  completeVisionConsult,
  buildVisionConsultBrief,
  isVisionConsultIntent,
  visionBindingDisclosure,
  visionReviewPosture,
  VISION_CONSULT_RETURN_CONTRACT,
} from "../v2/vision-flow.js";
import { DESCRIPTION_STANDING } from "../v2/vision.js";
import { VisionRegistry } from "../v2/vision-registry.js";
import {
  dispatchToolId,
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolExecuteContext,
} from "../v2/tools.js";
import { resolveVisionModelFlags } from "../v2/vision-flags.js";
import type { VisionConsultGate } from "../v2/vision-flow.js";
import { DelegationRegistry } from "../v2/delegation.js";
import { SddRegistry } from "../v2/sdd.js";
import {
  setupDispatchPlugin,
  type DispatchServiceBindings,
  type ToolExecuteEvent,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const WHEN = "2026-10-14T00:00:00Z";

function block(description = "a login form", image = "shot.png"): string {
  return JSON.stringify({
    description,
    imageRefs: [image],
    provenance: { images: [image], seat: "seeker", when: "t0" },
  });
}

function stamped(consultId = "c1", when = WHEN, report = block()) {
  return completeVisionConsult(report, { consultId, when, model: "glm-5.3-flash" });
}

function recorded(
  registry: VisionRegistry,
  recordId = "vision-desc-c1",
  overrides: Partial<{ consultId: string; taskId: string; report: string }> = {},
): void {
  const done = registry.recordConsult({
    recordId,
    consultId: overrides.consultId ?? "c1",
    taskId: overrides.taskId ?? "task-9",
    model: "glm-5.3-flash",
    stamped: stamped(overrides.consultId ?? "c1", WHEN, overrides.report ?? block()),
    at: WHEN,
  });
  assert.equal(done.recorded, true, `setup record ${recordId} must land`);
}

describe("dispatch-9hw STAGE C: the registry — record, resolve, snapshot", () => {
  it("the consult flow records: the record resolves by id with standing + provenance", () => {
    const registry = new VisionRegistry();
    recorded(registry);
    const found = registry.getRecord("vision-desc-c1");
    assert.ok(found !== undefined);
    assert.equal(found.stamped.description, "a login form");
    assert.equal(found.standing, DESCRIPTION_STANDING);
    assert.match(found.standing, /never ground truth/);
    assert.equal(found.status, "current");
    assert.deepEqual([...found.rereads], []);
    assert.deepEqual([...found.unboundRefs], []);
  });

  it("a repeat record refuses as a duplicate; the original stands", () => {
    const registry = new VisionRegistry();
    recorded(registry);
    const again = registry.recordConsult({
      recordId: "vision-desc-c1",
      consultId: "c1",
      taskId: "task-9",
      model: "other-model",
      stamped: stamped("c1"),
      at: WHEN,
    });
    assert.equal(again.recorded, false);
    assert.equal(again.reason, "VISION-DUPLICATE");
    assert.equal(registry.getRecord("vision-desc-c1")?.model, "glm-5.3-flash");
  });

  it("a malformed record refuses (empty refs, empty description)", () => {
    const registry = new VisionRegistry();
    // Raw shapes (the validating helpers would throw first): the
    // registry validates, never stores.
    for (const bad of [
      { description: "", imageRefs: ["a"], provenance: { images: ["a"], seat: "seeker", when: "t" } },
      { description: "x", imageRefs: [], provenance: { images: ["a"], seat: "seeker", when: "t" } },
    ]) {
      assert.equal(
        registry.recordConsult({
          recordId: "vision-desc-bad",
          consultId: "c",
          taskId: "t",
          model: "m",
          stamped: bad as never,
          at: WHEN,
        }).reason,
        "VISION-BAD-RECORD",
      );
    }
    assert.equal(registry.getRecord("vision-desc-bad"), undefined);
  });

  it("an unknown record id resolves to undefined", () => {
    assert.equal(new VisionRegistry().getRecord("vision-desc-ghost"), undefined);
  });

  it("snapshot/restore round-trips records with disputes, re-reads, and links", () => {
    const registry = new VisionRegistry();
    recorded(registry, "vision-desc-c1");
    recorded(registry, "vision-desc-c2", { consultId: "c2" });
    registry.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
    registry.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
    registry.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN);
    const restored = new VisionRegistry();
    restored.restore(registry.snapshot());
    const old = restored.getRecord("vision-desc-c1");
    assert.equal(old?.status, "superseded");
    assert.equal(old?.supersededBy, "vision-desc-c2");
    assert.equal(old?.dispute?.by, "seeker");
    assert.equal(old?.rereads.length, 1);
    assert.equal(restored.getRecord("vision-desc-c2")?.status, "current");
  });

  it("restore throws on a malformed snapshot (bad version, bad record)", () => {
    const registry = new VisionRegistry();
    assert.throws(() => registry.restore({ version: 2, records: [] } as never), /malformed vision snapshot/);
    assert.throws(
      () => registry.restore({ version: 1, records: [{ recordId: "" }] } as never),
      /malformed vision snapshot/,
    );
  });

  it("restore refuses inconsistent lifecycle shapes (links, dispute, attestation, current rereads)", () => {
    function snapOf(build: (registry: VisionRegistry) => void): { version: 1; records: Array<Record<string, unknown>> } {
      const registry = new VisionRegistry();
      build(registry);
      return JSON.parse(JSON.stringify(registry.snapshot())) as {
        version: 1;
        records: Array<Record<string, unknown>>;
      };
    }
    function recById(snap: { records: Array<Record<string, unknown>> }, id: string): Record<string, unknown> {
      const found = snap.records.find((rec) => rec["recordId"] === id);
      assert.ok(found !== undefined, `snapshot carries ${id}`);
      return found;
    }
    // Superseded without its links refuses.
    {
      const snap = snapOf((r) => {
        recorded(r, "vision-desc-c1");
        recorded(r, "vision-desc-c2", { consultId: "c2" });
        r.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
        r.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
        r.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN);
      });
      const old = recById(snap, "vision-desc-c1");
      delete old["supersededBy"];
      delete old["supersededAt"];
      assert.throws(() => new VisionRegistry().restore(snap as never), /malformed vision snapshot/);
    }
    // Disputed without the dispute object refuses.
    {
      const snap = snapOf((r) => {
        recorded(r, "vision-desc-c1");
        r.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
      });
      const rec = recById(snap, "vision-desc-c1");
      delete rec["dispute"];
      assert.throws(() => new VisionRegistry().restore(snap as never), /malformed vision snapshot/);
    }
    // A reread entry without budgetAttested === true refuses.
    {
      const snap = snapOf((r) => {
        recorded(r, "vision-desc-c1");
        r.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
        r.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
      });
      const rec = recById(snap, "vision-desc-c1");
      ((rec["rereads"] as Array<Record<string, unknown>>)[0] as Record<string, unknown>)["budgetAttested"] = false;
      assert.throws(() => new VisionRegistry().restore(snap as never), /malformed vision snapshot/);
    }
    // Current with non-empty rereads refuses (rereads accrue only on a disputed record).
    {
      const snap = snapOf((r) => {
        recorded(r, "vision-desc-c1");
        r.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
        r.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
      });
      const rec = recById(snap, "vision-desc-c1");
      rec["status"] = "current";
      delete rec["dispute"];
      assert.throws(() => new VisionRegistry().restore(snap as never), /malformed vision snapshot/);
    }
  });
});

describe("dispatch-9hw STAGE C: dispute — any seat flags, the original preserved", () => {
  it("any seat flags DISPUTED: writer, seeker, expert, dispatcher", () => {
    for (const seat of ["writer", "seeker", "expert", "dispatcher"] as const) {
      const registry = new VisionRegistry();
      recorded(registry, `vision-desc-${seat}`, { consultId: seat });
      const verdict = registry.disputeRecord(`vision-desc-${seat}`, { by: seat, reason: "second look", at: WHEN });
      assert.equal(verdict.disputed, true, `${seat} may flag`);
      assert.equal(verdict.reason, "VISION-DISPUTED");
      const record = registry.getRecord(`vision-desc-${seat}`);
      assert.equal(record?.status, "disputed");
      assert.equal(record?.dispute?.by, seat);
      assert.equal(record?.stamped.description, "a login form", "the stamped original is preserved");
    }
  });

  it("an unknown record refuses; an empty reason refuses", () => {
    const registry = new VisionRegistry();
    assert.equal(registry.disputeRecord("vision-desc-ghost", { by: "seeker", reason: "x", at: WHEN }).reason, "VISION-NO-RECORD");
    recorded(registry);
    assert.equal(registry.disputeRecord("vision-desc-c1", { by: "seeker", reason: "  ", at: WHEN }).reason, "VISION-BAD-REQUEST");
  });

  it("a disputed reading refuses a second flag; a superseded reading refuses dispute", () => {
    const registry = new VisionRegistry();
    recorded(registry);
    registry.disputeRecord("vision-desc-c1", { by: "seeker", reason: "first", at: WHEN });
    assert.equal(registry.disputeRecord("vision-desc-c1", { by: "writer", reason: "second", at: WHEN }).reason, "VISION-ALREADY-DISPUTED");
    assert.equal(registry.getRecord("vision-desc-c1")?.dispute?.reason, "first", "the first dispute stands");
    recorded(registry, "vision-desc-c2", { consultId: "c2" });
    registry.rereadRecord("vision-desc-c1", { path: "user-eyes", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
    registry.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN);
    assert.equal(registry.disputeRecord("vision-desc-c1", { by: "writer", reason: "late", at: WHEN }).reason, "VISION-SUPERSEDED");
  });
});

describe("dispatch-9hw STAGE C: re-read — dispatcher-only, budget required, never silent", () => {
  function disputed(): VisionRegistry {
    const registry = new VisionRegistry();
    recorded(registry);
    registry.disputeRecord("vision-desc-c1", { by: "seeker", reason: "looks off", at: WHEN });
    return registry;
  }

  it("the dispatcher authorizes the budgeted re-read; the original stays disputed", () => {
    const registry = disputed();
    const verdict = registry.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
    assert.equal(verdict.authorized, true);
    assert.equal(verdict.reason, "VISION-REREAD-RECORDED");
    assert.equal(verdict.path, "fresh-consult");
    const record = registry.getRecord("vision-desc-c1");
    assert.equal(record?.status, "disputed", "the original stays until the fresh record links back");
    assert.equal(record?.stamped.description, "a login form");
    assert.equal(record?.rereads.length, 1);
    assert.equal(record?.rereads[0]?.budgetAttested, true);
  });

  it("the budget required: false refuses per never-silent-accept (the kernel's refusal)", () => {
    const registry = disputed();
    const verdict = registry.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: false, at: WHEN });
    assert.equal(verdict.authorized, false);
    assert.equal(verdict.reason, "VISION-NO-BUDGET");
    assert.equal(registry.getRecord("vision-desc-c1")?.rereads.length, 0);
  });

  it("a current reading refuses re-read; a bad path refuses; a non-dispatcher refuses", () => {
    const registry = new VisionRegistry();
    recorded(registry);
    assert.equal(registry.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN }).reason, "VISION-NOT-DISPUTED");
    const d = disputed();
    assert.equal(d.rereadRecord("vision-desc-c1", { path: "stale-cache" as never, requestedBy: "dispatcher", budgetAvailable: true, at: WHEN }).reason, "VISION-BAD-REQUEST");
    assert.equal(d.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "writer", budgetAvailable: true, at: WHEN }).reason, "VISION-NOT-DISPATCHER");
    assert.equal(d.rereadRecord("vision-desc-ghost", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN }).reason, "VISION-NO-RECORD");
  });
});

describe("dispatch-9hw STAGE C: linkSuperseded — the re-read completes, the original preserved", () => {
  function ready(): VisionRegistry {
    const registry = new VisionRegistry();
    recorded(registry, "vision-desc-c1");
    recorded(registry, "vision-desc-c2", { consultId: "c2", report: block("a settings page", "shot.png") });
    registry.disputeRecord("vision-desc-c1", { by: "expert", reason: "the form moved", at: WHEN });
    registry.rereadRecord("vision-desc-c1", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
    return registry;
  }

  it("the landed fresh record supersedes the disputed original (never rewritten)", () => {
    const registry = ready();
    const linked = registry.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN);
    assert.equal(linked.linked, true);
    assert.equal(linked.reason, "VISION-SUPERSEDED");
    const old = registry.getRecord("vision-desc-c1");
    assert.equal(old?.status, "superseded");
    assert.equal(old?.supersededBy, "vision-desc-c2");
    assert.equal(old?.stamped.description, "a login form", "the original reading is preserved");
    assert.equal(registry.getRecord("vision-desc-c2")?.status, "current");
  });

  it("a self-link refuses; a non-current new record refuses; the refused link changes nothing", () => {
    const registry = ready();
    assert.equal(registry.linkSuperseded("vision-desc-c1", "vision-desc-c1", WHEN).reason, "VISION-BAD-REQUEST");
    recorded(registry, "vision-desc-c3", { consultId: "c3" });
    registry.disputeRecord("vision-desc-c3", { by: "writer", reason: "other reading", at: WHEN });
    const refused = registry.linkSuperseded("vision-desc-c1", "vision-desc-c3", WHEN);
    assert.equal(refused.linked, false);
    assert.equal(refused.reason, "VISION-BAD-REQUEST");
    assert.equal(registry.getRecord("vision-desc-c1")?.status, "disputed", "the refused link changes nothing");
    assert.equal(registry.getRecord("vision-desc-c1")?.supersededBy, undefined);
  });

  it("unknown records refuse; a current (undisputed) original refuses; a double link refuses", () => {
    const registry = ready();
    assert.equal(registry.linkSuperseded("vision-desc-ghost", "vision-desc-c2", WHEN).reason, "VISION-NO-RECORD");
    assert.equal(registry.linkSuperseded("vision-desc-c1", "vision-desc-ghost", WHEN).reason, "VISION-NO-RECORD");
    assert.equal(registry.linkSuperseded("vision-desc-c2", "vision-desc-c1", WHEN).reason, "VISION-NOT-DISPUTED");
    assert.equal(registry.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN).linked, true);
    assert.equal(registry.linkSuperseded("vision-desc-c1", "vision-desc-c2", WHEN).reason, "VISION-ALREADY-SUPERSEDED");
  });
});

describe("dispatch-9hw STAGE C: the binding check — refs bound to the draft, else disclosed", () => {
  it("returned refs inside the draft bind clean", () => {
    const checked = checkVisionBinding(["a.png"], ["a.png"], ["a.png", "b.png"]);
    assert.equal(checked.bound, true);
    assert.deepEqual([...checked.unboundRefs], []);
  });

  it("a returned ref outside the draft discloses (provenance-noted), never refuses", () => {
    const checked = checkVisionBinding(["a.png", "b.png"], ["a.png", "b.png"], ["a.png"]);
    assert.equal(checked.bound, false);
    assert.deepEqual([...checked.unboundRefs], ["b.png"]);
    assert.match(visionBindingDisclosure(checked.unboundRefs), /b\.png/);
    assert.match(visionBindingDisclosure(checked.unboundRefs), /authority unchanged \(evidence-only\)/);
  });

  it("provenance images outside the draft are caught too (union, deduped)", () => {
    const checked = checkVisionBinding(["a.png"], ["a.png", "c.png", "c.png"], ["a.png"]);
    assert.equal(checked.bound, false);
    assert.deepEqual([...checked.unboundRefs], ["c.png"]);
  });
});

describe("dispatch-9hw STAGE C: the dispatch_vision tool — dispute, re-read, status", () => {
  function ctxFor(agent: string): DispatchToolExecuteContext {
    return { sessionID: "parent-1", agent };
  }

  async function vision(
    defs: DispatchToolDefinition[],
    input: Record<string, unknown>,
    agent: string,
  ): Promise<Record<string, unknown>> {
    const found = defs.find((d) => d.name === "vision");
    assert.ok(found !== undefined, "vision tool registered");
    const out = await found.execute(input, ctxFor(agent));
    return JSON.parse(out.content) as Record<string, unknown>;
  }

  function harness(): { defs: DispatchToolDefinition[]; vision: VisionRegistry } {
    const defs: DispatchToolDefinition[] = [];
    const vision = new VisionRegistry();
    registerDispatchTools({ add: (d) => void defs.push(d) }, { vision });
    recorded(vision);
    return { defs, vision };
  }

  it("dispute: any seat flags; a non-seat caller is refused", async () => {
    const { defs } = harness();
    const done = await vision(defs, { dispute: { recordId: "vision-desc-c1", reason: "looks off" } }, "writer");
    assert.equal(done["disputed"], true);
    assert.equal(done["reason"], "VISION-DISPUTED");
    const denied = await vision(defs, { dispute: { recordId: "vision-desc-c1", reason: "x" } }, "host");
    assert.equal(denied["disputed"], false);
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
  });

  it("reread: dispatcher-only with the budget attested; writer refused; budget false refused", async () => {
    const { defs } = harness();
    await vision(defs, { dispute: { recordId: "vision-desc-c1", reason: "looks off" } }, "seeker");
    const denied = await vision(
      defs,
      { reread: { recordId: "vision-desc-c1", path: "fresh-consult", budgetAvailable: true } },
      "writer",
    );
    assert.equal(denied["refused"], true);
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
    const noBudget = await vision(
      defs,
      { reread: { recordId: "vision-desc-c1", path: "fresh-consult", budgetAvailable: false } },
      "dispatcher",
    );
    assert.equal(noBudget["authorized"], false);
    assert.equal(noBudget["reason"], "VISION-NO-BUDGET");
    const ok = await vision(
      defs,
      { reread: { recordId: "vision-desc-c1", path: "user-eyes", budgetAvailable: true } },
      "dispatcher",
    );
    assert.equal(ok["authorized"], true);
    assert.equal(ok["path"], "user-eyes");
  });

  it("status: any seat reads; unknown records refuse", async () => {
    const { defs } = harness();
    const found = await vision(defs, { status: { recordId: "vision-desc-c1" } }, "expert");
    assert.equal(found["found"], true);
    assert.equal((found["record"] as { status: string })?.status, "current");
    const missing = await vision(defs, { status: { recordId: "vision-desc-ghost" } }, "expert");
    assert.equal(missing["found"], false);
    assert.equal(missing["reason"], "VISION-NO-RECORD");
    const denied = await vision(defs, { status: { recordId: "vision-desc-c1" } }, "host");
    assert.equal(denied["reason"], "DISPATCH-CALLER-DENIED");
  });

  it("one op per call: multi-op and malformed carriers refuse; unbound refuses", async () => {
    const { defs } = harness();
    const multi = await vision(
      defs,
      { status: { recordId: "vision-desc-c1" }, dispute: { recordId: "vision-desc-c1", reason: "x" } },
      "dispatcher",
    );
    assert.equal(multi["reason"], "VISION-BAD-REQUEST");
    const malformed = await vision(defs, { dispute: "yes" }, "dispatcher");
    assert.equal(malformed["reason"], "VISION-BAD-REQUEST");
    const empty: DispatchToolDefinition[] = [];
    registerDispatchTools({ add: (d) => void empty.push(d) }, {});
    const unbound = await vision(empty, { status: { recordId: "vision-desc-c1" } }, "dispatcher");
    assert.equal(unbound["reason"], "VISION-UNBOUND");
  });
});

describe("dispatch-9hw STAGE C: the plugin wiring — registry write, binding, supersede", () => {
  interface Harness {
    before: (event: ToolExecuteEvent) => void;
    kinds: () => string[];
    data: (kind: string) => Record<string, unknown>[];
    delegation: DelegationRegistry;
    sdd: SddRegistry;
    vision: VisionRegistry;
  }

  async function harness(): Promise<Harness> {
    const lines: string[] = [];
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    const delegation = new DelegationRegistry();
    const sdd = new SddRegistry();
    const vision = new VisionRegistry();
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      { delegation, sdd, vision },
    );
    const before = befores[0] as (event: ToolExecuteEvent) => void;
    const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
      lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
    return {
      before,
      kinds: () => parsed().map((p) => p.kind),
      data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
      delegation,
      sdd,
      vision,
    };
  }

  function call(h: Harness, input: Record<string, unknown>, tool = "test-tool"): void {
    // Dispatcher callers: dispatch_complete is dispatcher-only at the
    // before-hook (like the live dispatcher completing its consult).
    h.before({ tool, input, agent: "dispatcher" });
  }

  function consultIntent(h: Harness, delegationId: string, taskId: string, brief = buildVisionConsultBrief("the layout")): void {
    h.delegation.registerIntent(
      {
        delegationId,
        lineageId: "l1",
        taskId,
        seat: "seeker",
        issuedBy: "dispatcher",
        taskContent: brief,
        requirements: [],
        prohibitions: [],
        artifacts: ["shot.png"],
        omissions: [],
        specRevision: "r1",
        returnContract: VISION_CONSULT_RETURN_CONTRACT,
        issuedAt: WHEN,
      },
      "parent-1",
    );
  }

  it("the consult return writes the registry: the record resolves with standing + provenance", async () => {
    const h = await harness();
    consultIntent(h, "vis-1", "task-9");
    call(h, { visionConsultReturn: { delegationId: "vis-1", report: block(), consultId: "c1", when: WHEN, model: "glm-5.3-flash" } });
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.deepEqual(returned[0]?.["unboundRefs"], []);
    const record = h.vision.getRecord("vision-desc-c1");
    assert.ok(record !== undefined);
    assert.equal(record.stamped.description, "a login form");
    assert.equal(record.standing, DESCRIPTION_STANDING);
    assert.equal(record.status, "current");
    assert.equal(record.taskId, "task-9");
    assert.ok(h.data("vision.snapshot").length >= 1);
  });

  it("Stage C+1 end-to-end: the upgraded brief with the example → an images-only return validates and records", async () => {
    const h = await harness();
    consultIntent(h, "vis-ex", "task-ex");
    call(h, {
      visionConsultReturn: {
        delegationId: "vis-ex",
        report: JSON.stringify({
          description: "a red square",
          imageRefs: ["shot.png"],
          provenance: { images: ["shot.png"] },
        }),
        consultId: "c-ex",
        when: WHEN,
      },
    });
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.equal(returned[0]?.["recordId"], "vision-desc-c-ex");
    assert.deepEqual(returned[0]?.["unboundRefs"], []);
    const record = h.vision.getRecord("vision-desc-c-ex");
    assert.ok(record !== undefined);
    assert.equal(record.status, "current");
    assert.equal(record.stamped.provenance.seat, "seeker");
  });

  it("Stage C+2: the string provenance derives from imageRefs with disclosure; the record keeps the note", async () => {
    const h = await harness();
    consultIntent(h, "vis-str", "task-str");
    const note = "seeker visual read of shot.png";
    call(h, {
      visionConsultReturn: {
        delegationId: "vis-str",
        report: JSON.stringify({ description: "a red square", imageRefs: ["shot.png"], provenance: note }),
        consultId: "c-str",
        when: WHEN,
      },
    });
    const derived = h.data("vision.provenance.derived");
    assert.equal(derived.length, 1);
    assert.equal(derived[0]?.["source"], "imageRefs");
    assert.equal(derived[0]?.["noteLength"], note.length);
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.equal(returned[0]?.["recordId"], "vision-desc-c-str");
    assert.ok(h.data("vision.snapshot").length >= 1);
    const record = h.vision.getRecord("vision-desc-c-str");
    assert.deepEqual([...(record?.unboundRefs ?? [])], []);
    assert.deepEqual([...(record?.stamped.provenance.images ?? [])], ["shot.png"]);
    assert.equal(record?.stamped.provenance.note, note);
  });

  it("Stage C+2: an absent provenance derives without a note", async () => {
    const h = await harness();
    consultIntent(h, "vis-abs", "task-abs");
    call(h, {
      visionConsultReturn: {
        delegationId: "vis-abs",
        report: JSON.stringify({ description: "a red square", imageRefs: ["shot.png"] }),
        consultId: "c-abs",
        when: WHEN,
      },
    });
    const derived = h.data("vision.provenance.derived");
    assert.equal(derived.length, 1);
    assert.equal(derived[0]?.["noteLength"], 0);
    assert.equal(h.data("vision.consult.return").length, 1);
  });

  it("the return log carries the resolved serving model when the envelope names none", async () => {
    const h = await harness();
    consultIntent(h, "vis-serve", "task-serve");
    call(h, {
      visionConsultReturn: {
        delegationId: "vis-serve",
        report: block(),
        consultId: "c-serve",
        when: WHEN,
      },
    });
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.equal(
      returned[0]?.["model"],
      "opencode-go/muse-spark-1.3-contributor#xhigh",
      "the serving seeker model, not unknown (the envelope carries none on normal dispatches)",
    );
  });

  it("a ref outside the draft discloses (provenance-noted) and records; authority unchanged", async () => {
    const h = await harness();
    consultIntent(h, "vis-2", "task-9");
    call(h, {
      visionConsultReturn: {
        delegationId: "vis-2",
        report: JSON.stringify({
          description: "a login form",
          imageRefs: ["shot.png", "extra.png"],
          provenance: { images: ["shot.png", "extra.png"], seat: "seeker", when: "t0" },
        }),
        consultId: "c2",
        when: WHEN,
      },
    });
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.deepEqual(returned[0]?.["unboundRefs"], ["extra.png"]);
    assert.match(String(returned[0]?.["bindingDisclosure"] ?? ""), /extra\.png/);
    assert.equal(returned[0]?.["verdictWeight"], 0, "authority unchanged (evidence-only)");
    assert.deepEqual([...(h.vision.getRecord("vision-desc-c2")?.unboundRefs ?? [])], ["extra.png"]);
  });

  it("the landed re-read links back: the disputed original supersedes, never rewritten", async () => {
    const h = await harness();
    consultIntent(h, "vis-old", "task-9");
    call(h, { visionConsultReturn: { delegationId: "vis-old", report: block(), consultId: "c-old", when: WHEN } });
    assert.equal(h.vision.getRecord("vision-desc-c-old")?.status, "current");
    h.vision.disputeRecord("vision-desc-c-old", { by: "expert", reason: "the form moved", at: WHEN });
    h.vision.rereadRecord("vision-desc-c-old", { path: "fresh-consult", requestedBy: "dispatcher", budgetAvailable: true, at: WHEN });
    consultIntent(h, "vis-new", "task-9");
    call(h, {
      visionConsultReturn: { delegationId: "vis-new", report: block("a settings page"), consultId: "c-new", when: WHEN, supersedes: "vision-desc-c-old" },
    });
    const linked = h.data("vision.supersede");
    assert.equal(linked.length, 1);
    assert.equal(linked[0]?.["linked"], true);
    const old = h.vision.getRecord("vision-desc-c-old");
    assert.equal(old?.status, "superseded");
    assert.equal(old?.supersededBy, "vision-desc-c-new");
    assert.equal(old?.stamped.description, "a login form", "the original preserved");
  });

  it("a repeat completion discloses as a duplicate; the record stands, never re-stamped", async () => {
    const h = await harness();
    consultIntent(h, "vis-1", "task-9");
    const payload = { visionConsultReturn: { delegationId: "vis-1", report: block(), consultId: "c1", when: WHEN } };
    call(h, payload);
    call(h, payload);
    assert.equal(h.data("vision.consult.return").length, 1);
    const dupes = h.data("vision.return.duplicate");
    assert.equal(dupes.length, 1);
    assert.equal(dupes[0]?.["recordId"], "vision-desc-c1");
    assert.equal(h.vision.getRecord("vision-desc-c1")?.stamped.description, "a login form");
  });

  it("the live trigger: dispatch_complete carrying the report validates, stamps, and records", async () => {
    const h = await harness();
    consultIntent(h, "vis-live", "task-live");
    call(h, { delegationId: "vis-live", report: block("a red square") }, "dispatch_complete");
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.equal(returned[0]?.["recordId"], "vision-desc-vis-live", "consultId defaults to the delegation id");
    assert.equal(returned[0]?.["description"], "a red square");
    assert.deepEqual(returned[0]?.["unboundRefs"], []);
    assert.ok(h.data("vision.snapshot").length >= 1);
    const record = h.vision.getRecord("vision-desc-vis-live");
    assert.ok(record !== undefined);
    assert.equal(record.status, "current");
  });

  it("a non-consult completion ignores its report (plain delegations unchanged)", async () => {
    const h = await harness();
    h.delegation.registerIntent(
      {
        delegationId: "plain-live",
        lineageId: "l1",
        taskId: "task-live",
        seat: "writer",
        issuedBy: "dispatcher",
        taskContent: "do it",
        requirements: [],
        prohibitions: [],
        artifacts: [],
        omissions: [],
        specRevision: "r1",
        returnContract: "return",
        issuedAt: WHEN,
      },
      "parent-1",
    );
    call(h, { delegationId: "plain-live", report: block() }, "dispatch_complete");
    assert.equal(h.data("vision.consult.return").length, 0);
    assert.equal(h.data("vision.return.refused").length, 0);
    assert.equal(h.data("vision.return.ignored").length, 0, "the complete path only speaks for consults");
    assert.equal(h.data("vision.return.missing-report").length, 0);
    assert.equal(h.vision.getRecord("vision-desc-plain-live"), undefined);
  });

  it("a consult completed without its report discloses missing-report; the record is not written", async () => {
    const h = await harness();
    consultIntent(h, "vis-noreport", "task-live");
    call(h, { delegationId: "vis-noreport" }, "dispatch_complete");
    const missing = h.data("vision.return.missing-report");
    assert.equal(missing.length, 1);
    assert.equal(missing[0]?.["delegationId"], "vis-noreport");
    assert.equal(h.data("vision.consult.return").length, 0);
    assert.equal(h.data("vision.retry").length, 0, "no F5 charge for a missing report");
    assert.equal(h.data("vision.park").length, 0);
    assert.equal(h.vision.getRecord("vision-desc-vis-noreport"), undefined);
  });

  it("a malformed live report discloses and charges the shared retry flow (never fabricated)", async () => {
    const h = await harness();
    consultIntent(h, "vis-badlive", "task-live");
    call(h, { delegationId: "vis-badlive", report: "the seeker saw nothing" }, "dispatch_complete");
    assert.equal(h.data("vision.consult.return").length, 0);
    assert.equal(h.data("vision.return.refused").length, 1);
    assert.equal(h.data("vision.retry").length, 1, "the live path shares the bounded retry");
    assert.equal(h.vision.getRecord("vision-desc-vis-badlive"), undefined);
  });

  it("the binding check fires on the live path too", async () => {
    const h = await harness();
    consultIntent(h, "vis-bindlive", "task-live");
    call(h, {
      delegationId: "vis-bindlive",
      report: JSON.stringify({
        description: "a login form",
        imageRefs: ["shot.png", "extra.png"],
        provenance: { images: ["shot.png", "extra.png"], seat: "seeker", when: "t0" },
      }),
    }, "dispatch_complete");
    const returned = h.data("vision.consult.return");
    assert.equal(returned.length, 1);
    assert.deepEqual(returned[0]?.["unboundRefs"], ["extra.png"]);
    assert.match(String(returned[0]?.["bindingDisclosure"] ?? ""), /extra\.png/);
  });

  it("the review evidence log composes the kernel-derived posture (no literals)", async () => {
    const h = await harness();
    call(h, { visionReview: { needsVisualEvidence: true, eyesAvailable: true } });
    const evidence = h.data("vision.review.evidence");
    assert.equal(evidence.length, 1);
    const posture = visionReviewPosture();
    assert.equal(evidence[0]?.["verdictWeight"], posture.verdictWeight);
    assert.equal(evidence[0]?.["standing"], posture.standing);
    assert.equal(evidence[0]?.["grantsAuthority"], posture.grantsAuthority);
  });
});

describe("dispatch-9hw STAGE C+1: the mimic upgrade end-to-end (tool + hooks)", () => {
  interface LiveHarness {
    before: (event: ToolExecuteEvent) => void;
    kinds: () => string[];
    data: (kind: string) => Record<string, unknown>[];
    defs: DispatchToolDefinition[];
    delegation: DelegationRegistry;
  }

  // VL-10 gate fixture: the real flags table + real assignment strings
  // (the personal preset's seeker is vision-capable; `work` (unlisted
  // names) and `none` (no assignments) carry no known eyes). The tools
  // and the plugin read the same preset, so the tool gate and the mirror
  // gate cannot disagree.
  function harnessGate(preset: "personal" | "work" | "none" = "personal"): VisionConsultGate {
    if (preset === "personal") {
      return {
        flags: resolveVisionModelFlags(),
        dispatcherCapable: true,
        seekerModel: "opencode-go/muse-spark-1.3-contributor#xhigh",
      };
    }
    // work (unlisted Copilot names) and none (no assignments) carry no
    // known-capable seat — the fail-closed shape FIX 1 protects.
    return { flags: resolveVisionModelFlags(), dispatcherCapable: false, seekerModel: "" };
  }
  async function liveHarness(preset: "personal" | "work" | "none" = "personal"): Promise<LiveHarness> {
    const lines: string[] = [];
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    const delegation = new DelegationRegistry();
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      { delegation, sdd: new SddRegistry(), vision: new VisionRegistry(), modelPreset: preset },
    );
    const defs: DispatchToolDefinition[] = [];
    registerDispatchTools(
      { add: (d) => void defs.push(d) },
      { delegation, visionConsultGate: harnessGate(preset) },
    );
    const parsed = (): Array<{ kind: string; data: Record<string, unknown> }> =>
      lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
    return {
      before: befores[0] as (event: ToolExecuteEvent) => void,
      kinds: () => parsed().map((p) => p.kind),
      data: (kind: string) => parsed().filter((p) => p.kind === kind).map((p) => p.data),
      defs,
      delegation,
    };
  }

  function byName(defs: DispatchToolDefinition[], name: string): DispatchToolDefinition {
    const found = defs.find((d) => d.name === name);
    assert.ok(found !== undefined, `tool ${name} registered`);
    return found;
  }

  const CTX = { sessionID: "parent-1", agent: "dispatcher" };
  const WHEN = "2026-10-14T00:00:00Z";

  function mimicInput(taskContent: string): Record<string, unknown> {
    return {
      delegationId: "del-mimic",
      lineageId: "l1",
      taskId: "task-m",
      seat: "seeker",
      issuedBy: "dispatcher",
      taskContent,
      requirements: [],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "r1",
      returnContract: "report back",
      issuedAt: WHEN,
    };
  }

  it("the upgraded delegation logs upgraded + consult (hook-only drive; registration covered in v2-tools)", async () => {
    const h = await liveHarness();
    const brief = "Vision consult: what color is /tmp/red.png? [VISION-CONSULT F17-VL-04]";
    // NOTE: no tool execute here — registering first would make this same
    // input a duplicate the hook correctly stays silent for (next test).
    h.before({ tool: dispatchToolId("delegate"), input: mimicInput(brief), agent: "dispatcher" });
    const upgraded = h.data("vision.consult.upgraded");
    assert.equal(upgraded.length, 1);
    assert.deepEqual(upgraded[0]?.["detectedPaths"], ["/tmp/red.png"]);
    assert.equal(upgraded[0]?.["askLength"], brief.length);
    const consult = h.data("vision.consult");
    assert.equal(consult.length, 1);
    assert.equal(consult[0]?.["charged"], "1/1/0");
    assert.deepEqual(consult[0]?.["artifacts"], ["/tmp/red.png"]);
    assert.equal(h.data("vision.consult.return").length, 0, "no return yet — nothing completed");
    // The R1a end-to-end: register the upgraded envelope through the tool,
    // then complete with a structured return — the gate passes (marker AND
    // contract), the return is NOT ignored.
    const out = await byName(h.defs, "delegate").execute(
      { ...mimicInput(brief), delegationId: "del-mimic-2", taskId: "task-m2" },
      CTX,
    );
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["registered"], true);
    assert.equal(
      isVisionConsultIntent(h.delegation.getIntent("del-mimic-2")?.envelope),
      true,
      "the upgraded envelope passes the R1a gate",
    );
    h.before({
      tool: "test-tool",
      input: {
        visionConsultReturn: {
          delegationId: "del-mimic-2",
          report: JSON.stringify({
            description: "red",
            imageRefs: ["/tmp/red.png"],
            provenance: { images: ["/tmp/red.png"], seat: "seeker", when: "t" },
          }),
          consultId: "c-mimic",
          when: WHEN,
        },
      },
    });
    const validated = h.data("vision.consult.return");
    assert.equal(validated.length, 1, "the upgraded return is NOT ignored");
    assert.equal(validated[0]?.["recordId"], "vision-desc-c-mimic");
    assert.equal(h.data("vision.return.ignored").length, 0);
  });

  it("no paths → the incomplete disclosure and no consult line (hook-only drive)", async () => {
    const h = await liveHarness();
    const brief = "Vision consult: what color is it? [VISION-CONSULT F17-VL-04]";
    // Hook-only: the tool's plain-proceed is covered in v2-tools.
    h.before({ tool: dispatchToolId("delegate"), input: mimicInput(brief), agent: "dispatcher" });
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    assert.equal(h.data("vision.consult").length, 0);
    const incomplete = h.data("vision.consult.upgrade-incomplete");
    assert.equal(incomplete.length, 1);
    assert.match(String(incomplete[0]?.["disclosure"] ?? ""), /never fabricated/);
    assert.equal(h.delegation.getIntent("del-mimic"), undefined, "the hook never registers");
  });

  it("a block-built consult logs the routing line with no upgrade line (hook-only drive)", async () => {
    const h = await liveHarness();
    const input = {
      ...mimicInput("ignored"),
      delegationId: "del-block",
      taskContent: "do research",
      consult: { imagePaths: ["shot.png"], ask: "the color" },
    };
    // Hook-only: the tool's registration is covered in v2-tools.
    h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    const consult = h.data("vision.consult");
    assert.equal(consult.length, 1);
    assert.equal(consult[0]?.["charged"], "1/1/0");
    assert.deepEqual(consult[0]?.["artifacts"], ["shot.png"]);
  });

  it("a malformed approvedLookups carrier logs nothing (the tool refuses it first)", async () => {
    const h = await liveHarness();
    const input = {
      ...mimicInput("Vision consult: what color is /tmp/x.png? [VISION-CONSULT F17-VL-04]"),
      approvedLookups: "not-an-array",
    };
    h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 0);
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    assert.equal(h.data("vision.consult.upgrade-incomplete").length, 0);
  });

  it("a present-but-non-object consult carrier logs nothing (never silently mimicked)", async () => {
    const h = await liveHarness();
    for (const consult of ["yes", ["shot.png"]]) {
      const input = {
        ...mimicInput("Vision consult: what color is /tmp/x.png? [VISION-CONSULT F17-VL-04]"),
        consult,
      };
      h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    }
    assert.equal(h.data("vision.consult").length, 0);
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    assert.equal(h.data("vision.consult.upgrade-incomplete").length, 0);
  });

  it("a refused delegation logs nothing (no false consult line)", async () => {
    const h = await liveHarness();
    const input = { ...mimicInput("see /tmp/x.png [VISION-CONSULT F17-VL-04]"), seat: "historian" };
    const out = await byName(h.defs, "delegate").execute(input, CTX);
    assert.equal((JSON.parse(out.content) as Record<string, unknown>)["registered"], false);
    h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 0);
    assert.equal(h.data("vision.consult.upgraded").length, 0);
  });

  it("a duplicate registration logs no second consult line", async () => {
    const h = await liveHarness();
    const brief = "Vision consult: what color is /tmp/dup.png? [VISION-CONSULT F17-VL-04]";
    // Fresh input logs once…
    h.before({ tool: dispatchToolId("delegate"), input: mimicInput(brief), agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 1);
    assert.equal(h.data("vision.consult.upgraded").length, 1);
    // …then the tool registers it…
    const first = await byName(h.defs, "delegate").execute(mimicInput(brief), CTX);
    assert.equal((JSON.parse(first.content) as Record<string, unknown>)["registered"], true);
    // …and the duplicate re-drive stays silent — no second routing line.
    const second = await byName(h.defs, "delegate").execute(mimicInput(brief), CTX);
    assert.equal((JSON.parse(second.content) as Record<string, unknown>)["registered"], false);
    h.before({ tool: dispatchToolId("delegate"), input: mimicInput(brief), agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 1);
    assert.equal(h.data("vision.consult.upgraded").length, 1);
  });

  it("FIX GAP 1: a no-eyes deployment logs park disclosure, never a charged consult (block)", async () => {
    const h = await liveHarness("none");
    const input = {
      ...mimicInput("Vision consult: what color is /tmp/x.png?"),
      delegationId: "del-blind",
      taskId: "task-blind",
      consult: { imagePaths: ["/tmp/x.png"], ask: "the color" },
    };
    h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 0, "no charged consult line");
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    const parks = h.data("vision.park");
    assert.equal(parks.length, 1);
    assert.equal(parks[0]?.["disclosure"], "no vision-capable seat available");
    assert.equal(parks[0]?.["branch"], "seeker/task-blind");
  });

  it("FIX GAP 1: a no-eyes deployment logs park disclosure, never a charged consult (mimic)", async () => {
    const h = await liveHarness("none");
    const brief = "Vision consult: what color is /tmp/x.png? [VISION-CONSULT F17-VL-04]";
    h.before({ tool: dispatchToolId("delegate"), input: mimicInput(brief), agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 0, "no charged consult line");
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    const parks = h.data("vision.park");
    assert.equal(parks.length, 1);
    assert.equal(parks[0]?.["disclosure"], "no vision-capable seat available");
  });

  it("FIX GAP 2: an empty lineageId logs nothing (the tool refuses BAD-ENVELOPE)", async () => {
    const h = await liveHarness();
    const input = {
      ...mimicInput("Vision consult: what color is /tmp/x.png? [VISION-CONSULT F17-VL-04]"),
      lineageId: "",
    };
    h.before({ tool: dispatchToolId("delegate"), input, agent: "dispatcher" });
    assert.equal(h.data("vision.consult").length, 0);
    assert.equal(h.data("vision.consult.upgraded").length, 0);
    assert.equal(h.data("vision.consult.upgrade-incomplete").length, 0);
  });
});
