// dispatch-9hw STAGE A: the vision pins + the per-seat capability derivation.
//
// Authority: docs/PIN-RECORD.md 10.3 (F17-VL-03 image_input) via
// .tgo/dispatch-9hw/digest.md; F17-VL-03 (the ≥1 pin) + the section-7
// dispositions. No image reads, no model calls: table, derivation,
// pin wiring, and recorded dispositions only.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MODEL_PRESETS,
  type ModelPresetId,
} from "../v2/agents.js";
import {
  VISION_MODEL_FLAGS,
  modelSkuOf,
  resolveVisionModelFlags,
  visionCapableForAssignment,
  visionCapableForSku,
} from "../v2/vision-flags.js";
import { seatVisionCapable, type SeatId } from "../v2/seats.js";
import {
  assertConsultReturn,
  assertVisionPin,
  visionPinDisclosure,
} from "../v2/vision.js";
import {
  setupDispatchPlugin,
  type DispatchServiceBindings,
} from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

describe("dispatch-9hw STAGE A: the SKU flags table (PIN-RECORD 10.3)", () => {
  it("carries the seven PIN-RECORD models as vision-capable", () => {
    for (const model of [
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
      "muse-spark-1.3-contributor",
      "mimo-v2.6-pro",
      "mimo-v2.6-flash",
      "glm-5.3-flash",
    ]) {
      assert.equal(visionCapableForSku(model), true, `${model} reads vision-capable`);
    }
  });

  it("records the verification statuses: sol + glm verified, the rest assertions", () => {
    assert.equal(VISION_MODEL_FLAGS["gpt-5.6-sol"]?.verified, true);
    assert.equal(VISION_MODEL_FLAGS["glm-5.3-flash"]?.verified, true);
    for (const model of [
      "gpt-5.6-terra",
      "gpt-5.6-luna",
      "muse-spark-1.3-contributor",
      "mimo-v2.6-pro",
      "mimo-v2.6-flash",
    ]) {
      assert.equal(VISION_MODEL_FLAGS[model]?.verified, false, `${model} stays unverified`);
    }
  });

  it("fails closed: the unknown model (deepseek-v4.1-flash) is NOT vision-capable", () => {
    assert.equal(visionCapableForSku("deepseek-v4.1-flash"), false);
    assert.equal(visionCapableForSku(""), false);
    assert.equal(visionCapableForAssignment("opencode-go/deepseek-v4.1-flash#max"), false);
  });

  it("normalizes assignments: provider prefix, #variant, and work-path qualifiers strip", () => {
    assert.equal(modelSkuOf("opencode-go/glm-5.3-flash#max"), "glm-5.3-flash");
    assert.equal(modelSkuOf("opencode-go/muse-spark-1.3-contributor#xhigh"), "muse-spark-1.3-contributor");
    assert.equal(modelSkuOf("Astra (xhigh)"), "astra");
    assert.equal(modelSkuOf("Luna (max)"), "luna");
    assert.equal(visionCapableForAssignment("opencode-go/glm-5.3-flash#max"), true);
    assert.equal(visionCapableForAssignment("Astra (xhigh)"), false);
  });

  it("RIDER 1: override keys normalize to lowercase — a case-mismatched key HITS", () => {
    const mixed = resolveVisionModelFlags({ "GPT-5.6-Sol": { visionCapable: false } });
    assert.equal(mixed["gpt-5.6-sol"]?.visionCapable, false, "the lowercased key hits the table row");
    assert.equal("GPT-5.6-Sol" in mixed, false, "no dead mixed-case entry merges");
    assert.equal(visionCapableForSku("gpt-5.6-sol", mixed), false);
    assert.equal(
      visionCapableForAssignment("opencode-go/GPT-5.6-Sol#max", mixed),
      false,
      "the lookup path (modelSkuOf lowercases) lands on the honored override",
    );
    const luna = resolveVisionModelFlags({ Luna: { visionCapable: true, verified: true } });
    assert.equal(luna["luna"]?.visionCapable, true, "the Luna key lands on the lookup sku");
    assert.equal("Luna" in luna, false, "no dead capitalised entry merges");
    assert.equal(
      visionCapableForAssignment("Luna (max)", luna),
      true,
      "the work-path display name resolves onto the honored override",
    );
  });

  it("RIDER 2 (merge): a malformed entry value is skipped — the table stands, never a throw", () => {
    const malformed = { "glm-5.3-flash": null } as unknown as Record<string, { visionCapable: boolean }>;
    let flags: ReturnType<typeof resolveVisionModelFlags> | undefined;
    assert.doesNotThrow(() => {
      flags = resolveVisionModelFlags(malformed);
    });
    assert.equal(flags?.["glm-5.3-flash"]?.visionCapable, true, "the table stands for the skipped entry");
    assert.equal(flags?.["glm-5.3-flash"]?.verified, true);
  });

  it("the user override wins per-field; absent the table stands; unknown models add entries", () => {
    const base = resolveVisionModelFlags();
    assert.equal(base["glm-5.3-flash"]?.visionCapable, true);
    const flipped = resolveVisionModelFlags({ "glm-5.3-flash": { visionCapable: false } });
    assert.equal(flipped["glm-5.3-flash"]?.visionCapable, false);
    assert.equal(flipped["glm-5.3-flash"]?.verified, true, "unspecified fields carry over");
    const added = resolveVisionModelFlags({ "deepseek-v4.1-flash": { visionCapable: true, verified: true } });
    assert.equal(added["deepseek-v4.1-flash"]?.visionCapable, true);
    assert.equal(VISION_MODEL_FLAGS["glm-5.3-flash"]?.visionCapable, true, "the base table never mutates");
    assert.equal("deepseek-v4.1-flash" in VISION_MODEL_FLAGS, false);
  });
});

describe("dispatch-9hw STAGE A: the per-seat derivation (config-driven)", () => {
  it("derives the current personal assignments: dispatcher/writer/seeker YES, expert NO", () => {
    const assignments = MODEL_PRESETS.personal.assignment;
    assert.equal(seatVisionCapable("dispatcher", assignments), true);
    assert.equal(seatVisionCapable("writer", assignments), true);
    assert.equal(seatVisionCapable("seeker", assignments), true);
    assert.equal(seatVisionCapable("expert", assignments), false);
  });

  it("re-derives when a seat's model changes (the hmq fields own the capability)", () => {
    const assignments = { ...MODEL_PRESETS.personal.assignment };
    assert.equal(seatVisionCapable("seeker", assignments), true);
    const changed: Record<SeatId, string> = {
      ...assignments,
      seeker: "opencode-go/deepseek-v4.1-flash#max",
    };
    assert.equal(seatVisionCapable("seeker", changed), false);
    const overridden = resolveVisionModelFlags({ "deepseek-v4.1-flash": { visionCapable: true } });
    assert.equal(seatVisionCapable("seeker", changed, overridden), true);
  });

  it("fails closed on absent or empty assignments", () => {
    const assignments = { ...MODEL_PRESETS.personal.assignment, writer: "" };
    assert.equal(seatVisionCapable("writer", assignments), false);
    const missing = { ...MODEL_PRESETS.personal.assignment } as Record<SeatId, string>;
    delete (missing as Partial<Record<SeatId, string>>).writer;
    assert.equal(seatVisionCapable("writer", missing as Record<SeatId, string>), false);
  });

  it("records the Stage-A posture: the expert's model lacks a flag; the VL-03 pin holds via dispatcher + seeker", () => {
    const assignments = MODEL_PRESETS.personal.assignment;
    assert.equal("deepseek-v4.1-flash" in VISION_MODEL_FLAGS, false);
    assert.doesNotThrow(() =>
      assertVisionPin(
        seatVisionCapable("dispatcher", assignments),
        seatVisionCapable("seeker", assignments),
      ),
    );
  });
});

describe("dispatch-9hw STAGE A: the pin check (F17-VL-03 ≥1, both preferred)", () => {
  it("dispatcher OR seeker capable holds the pin", () => {
    assert.doesNotThrow(() => assertVisionPin(true, false));
    assert.doesNotThrow(() => assertVisionPin(false, true));
    assert.doesNotThrow(() => assertVisionPin(true, true));
  });

  it("neither-capable is the pin violation: the lane refuses", () => {
    assert.throws(() => assertVisionPin(false, false), /pin violation/);
  });

  it("exactly-one-capable discloses the both-preferred note; both and neither carry no note", () => {
    assert.equal(visionPinDisclosure(true, true), null);
    assert.equal(visionPinDisclosure(false, false), null);
    assert.match(visionPinDisclosure(true, false) ?? "", /Dispatcher only.*both.*preferred/);
    assert.match(visionPinDisclosure(false, true) ?? "", /Seeker only.*both.*preferred/);
  });
});

describe("dispatch-9hw STAGE A: the setup wiring (derive + assert, never throw)", () => {
  async function setupKinds(
    preset?: ModelPresetId,
    visionModelFlags?: DispatchServiceBindings["visionModelFlags"],
  ): Promise<Array<{ kind: string; data: Record<string, unknown> }>> {
    const lines: string[] = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      preset === undefined && visionModelFlags === undefined
        ? undefined
        : {
            ...(preset === undefined ? {} : { modelPreset: preset }),
            ...(visionModelFlags === undefined ? {} : { visionModelFlags }),
          },
    );
    return lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  }

  function data(
    parsed: Array<{ kind: string; data: Record<string, unknown> }>,
    kind: string,
  ): Record<string, unknown>[] {
    return parsed.filter((p) => p.kind === kind).map((p) => p.data);
  }

  it("default setup (personal) derives dispatcher + seeker capable and logs vision.pin.ok", async () => {
    const parsed = await setupKinds();
    const ok = data(parsed, "vision.pin.ok");
    assert.equal(ok.length, 1);
    assert.equal(ok[0]?.["preset"], "personal");
    assert.equal(ok[0]?.["dispatcherCapable"], true);
    assert.equal(ok[0]?.["seekerCapable"], true);
    assert.equal(data(parsed, "vision.pin.single").length, 0, "both capable carries no note");
    assert.equal(data(parsed, "vision.pin.refused").length, 0);
  });

  it("an override flipping the dispatcher logs ok plus the Seeker-only note", async () => {
    const parsed = await setupKinds("personal", { "glm-5.3-flash": { visionCapable: false } });
    const ok = data(parsed, "vision.pin.ok");
    assert.equal(ok.length, 1);
    assert.equal(ok[0]?.["dispatcherCapable"], false);
    assert.equal(ok[0]?.["seekerCapable"], true);
    const single = data(parsed, "vision.pin.single");
    assert.equal(single.length, 1);
    assert.match(String(single[0]?.["disclosure"] ?? ""), /Seeker only.*both.*preferred/);
  });

  it("neither-capable (both flipped) logs vision.pin.refused with the pin-violation reason", async () => {
    const parsed = await setupKinds("personal", {
      "glm-5.3-flash": { visionCapable: false },
      "muse-spark-1.3-contributor": { visionCapable: false },
    });
    assert.equal(data(parsed, "vision.pin.ok").length, 0);
    const refused = data(parsed, "vision.pin.refused");
    assert.equal(refused.length, 1);
    assert.match(String(refused[0]?.["reason"] ?? ""), /pin violation/);
  });

  it("RIDER 2 (setup): a malformed override entry discloses override-invalid; the pin asserts from the table", async () => {
    const malformed = { "glm-5.3-flash": null } as unknown as DispatchServiceBindings["visionModelFlags"];
    const parsed = await setupKinds("personal", malformed);
    const invalid = data(parsed, "vision.pin.override-invalid");
    assert.equal(invalid.length, 1);
    assert.equal(invalid[0]?.["key"], "glm-5.3-flash");
    assert.match(String(invalid[0]?.["reason"] ?? ""), /table stands/);
    assert.doesNotMatch(String(invalid[0]?.["reason"] ?? ""), /Cannot read|TypeError/);
    const ok = data(parsed, "vision.pin.ok");
    assert.equal(ok.length, 1, "the pin still asserts from the table");
    assert.equal(ok[0]?.["dispatcherCapable"], true);
    assert.equal(ok[0]?.["seekerCapable"], true);
    assert.equal(data(parsed, "vision.pin.refused").length, 0);
  });

  it("the work preset (unpinned Copilot names) fails closed: refused with disclosure, never a throw", async () => {
    const parsed = await setupKinds("work");
    const refused = data(parsed, "vision.pin.refused");
    assert.equal(refused.length, 1);
    assert.equal(refused[0]?.["dispatcherCapable"], false);
    assert.equal(refused[0]?.["seekerCapable"], false);
  });

  it("the `none` preset skips the pin as unverified, never asserts", async () => {
    const parsed = await setupKinds("none");
    assert.equal(data(parsed, "vision.pin.skipped").length, 1);
    assert.equal(data(parsed, "vision.pin.ok").length, 0);
    assert.equal(data(parsed, "vision.pin.refused").length, 0);
  });
});

describe("dispatch-9hw STAGE A: the section-7 pin dispositions (recorded)", () => {
  it("the description field shape = the kernel ConsultReturn shape (description + imageRefs + provenance)", () => {
    assert.doesNotThrow(() =>
      assertConsultReturn({
        description: "a login form",
        imageRefs: ["shot.png"],
        provenance: { images: ["shot.png"], seat: "seeker", when: "t" },
      }),
    );
    assert.throws(
      () => assertConsultReturn({ description: "x", imageRefs: [], provenance: { images: ["a"], seat: "seeker", when: "t" } }),
      /no image references/,
    );
  });

  it("the flags table invents no bounds: entries carry exactly { visionCapable, verified }", () => {
    for (const flag of Object.values(VISION_MODEL_FLAGS)) {
      assert.deepEqual(Object.keys(flag).sort(), ["verified", "visionCapable"]);
    }
  });
});
