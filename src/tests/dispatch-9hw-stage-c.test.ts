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
  visionBindingDisclosure,
  visionReviewPosture,
  VISION_CONSULT_RETURN_CONTRACT,
} from "../v2/vision-flow.js";
import { DESCRIPTION_STANDING } from "../v2/vision.js";
import { VisionRegistry } from "../v2/vision-registry.js";
import {
  registerDispatchTools,
  type DispatchToolDefinition,
  type DispatchToolExecuteContext,
} from "../v2/tools.js";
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

  function call(h: Harness, input: Record<string, unknown>): void {
    h.before({ tool: "test-tool", input });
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
