// dispatch-u2c STAGE A (F12 posture enforcement WC-01/02/03): the standing
// Magic config + the setup assertion, the WC-02 structural gates, the WC-03
// three-item re-injection with per-item cost attribution. Pi-era src/ untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ACTIVE_POSTURE,
  HOST_COMPACTION,
  MAGIC_COMPACTION,
  assertPostureA,
  gateArchivePromotion,
  gateMagicMemoryWrite,
} from "../v2/memory-context.js";
import {
  loadMagicUserConfig,
  postureEvidenceFromConfig,
  resolveMagicUserConfigBase,
} from "../v2/magic-config.js";
import { setupDispatchPlugin } from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  buildPromptCore,
  buildReinjectionSet,
  reinjectionItemCosts,
  PROMPT_CORE_HARD_CAP,
} from "../prompt.js";
import type { SeatId } from "../config.js";

const SEATS: SeatId[] = ["dispatcher", "writer", "seeker", "expert"];
const POINTER = "dispatch-spec rev stage-a-1";

function fixtureBase(): string {
  return join(mkdtempSync(join(tmpdir(), "dispatch-u2c-a-")), "magic-context");
}

function writeFixture(base: string, name: "magic-context.jsonc" | "magic-context.json", content: string): void {
  mkdirSync(base.slice(0, -"magic-context".length), { recursive: true });
  writeFileSync(`${base}.${name.split(".")[1]}`, content, "utf8");
}

async function setupWithBase(configBase: string | undefined): Promise<Array<{ kind: string; data: Record<string, unknown> }>> {
  const lines: string[] = [];
  await setupDispatchPlugin(
    {
      appVersion: "stage-a-test",
      onShellCreateBefore(): void {},
      onPermissionEvaluate(): void {},
      onToolExecuteBefore(): void {},
      appendDecisionLog(line: string): void {
        lines.push(line);
      },
    },
    new MemoryGrantRegistry(),
    "/workspace",
    configBase === undefined ? undefined : { magicConfig: { configBase } },
  );
  return lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
}

const STANDING_JSONC = `{
  // posture-A pin (dispatch-u2c Stage A, user-approved 2026-12-06):
  // native compaction owns the working set; Magic is knowledge/archive only.
  "compaction": { "enabled": false },
  "historian": { "disable": true }
}`;

describe("STAGE A WC-01: assertPostureA confirms only on compaction-off + historian-disabled", () => {
  it("standing evidence confirms posture-A with the exact decision-log shape", () => {
    const a = assertPostureA({ compactionEnabled: false, historianDisabled: true });
    assert.equal(a.posture, ACTIVE_POSTURE);
    assert.equal(a.posture, "native-owned");
    assert.equal(a.hostCompaction, HOST_COMPACTION);
    assert.equal(a.hostCompaction, "on");
    assert.equal(a.magicCompaction, MAGIC_COMPACTION);
    assert.equal(a.magicCompaction, "off");
    assert.equal(a.verified, true);
    assert.equal(a.disclosure, null);
  });

  it("compaction-on mismatches: posture-A still asserted, never silently accepted", () => {
    const a = assertPostureA({ compactionEnabled: true, historianDisabled: true });
    assert.equal(a.posture, "native-owned");
    assert.equal(a.verified, false);
    assert.equal(a.magicCompaction, "on");
    assert.match(a.disclosure ?? "", /MISMATCH disclosed/);
    assert.match(a.disclosure ?? "", /compaction\.enabled=true/);
  });

  it("historian-on mismatches even when compaction is off", () => {
    const a = assertPostureA({ compactionEnabled: false, historianDisabled: false });
    assert.equal(a.posture, "native-owned");
    assert.equal(a.verified, false);
    assert.match(a.disclosure ?? "", /MISMATCH disclosed/);
    assert.match(a.disclosure ?? "", /historian\.disable=false/);
  });

  it("unreadable config fails safe to posture-A with disclosure", () => {
    const a = assertPostureA(null);
    assert.equal(a.posture, "native-owned");
    assert.equal(a.verified, false);
    assert.equal(a.observed, null);
    assert.match(a.disclosure ?? "", /fail-safe ASSERTED/);
  });

  it("disclosure distinguishes absent vs unparseable (operator tells why)", () => {
    const absent = assertPostureA(null, { status: "absent", searched: ["/x/magic-context.jsonc"] });
    assert.match(absent.disclosure ?? "", /absent/);
    assert.match(absent.disclosure ?? "", /\/x\/magic-context\.jsonc/);
    assert.doesNotMatch(absent.disclosure ?? "", /unparseable/);
    const unparseable = assertPostureA(null, { status: "unparseable", reason: "trailing comma at line 3" });
    assert.match(unparseable.disclosure ?? "", /unparseable/);
    assert.match(unparseable.disclosure ?? "", /trailing comma at line 3/);
    assert.doesNotMatch(unparseable.disclosure ?? "", /absent/);
  });
});

describe("STAGE A WC-01: Magic config resolution + evidence (dist predicates)", () => {
  it("base resolves under XDG_CONFIG_HOME like cortexKitUserConfigBasePath", () => {
    assert.equal(
      resolveMagicUserConfigBase({ XDG_CONFIG_HOME: "/live/config" }),
      join("/live/config", "cortexkit", "magic-context"),
    );
    assert.equal(
      resolveMagicUserConfigBase({ XDG_CONFIG_HOME: "", HOME: "/home/u" }),
      join("/home/u", ".config", "cortexkit", "magic-context"),
    );
  });

  it("absent config reads as absent (fail-safe downstream, never a throw)", () => {
    const base = join(mkdtempSync(join(tmpdir(), "dispatch-u2c-absent-")), "magic-context");
    const loaded = loadMagicUserConfig(base);
    assert.equal(loaded.status, "absent");
    if (loaded.status !== "absent") throw new Error("unreachable");
    assert.deepEqual([...loaded.searched], [`${base}.jsonc`, `${base}.json`]);
  });

  it(".json fallback reads when .jsonc is absent", () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.json", `{"compaction": {"enabled": false}, "historian": {"disable": true}}`);
    const loaded = loadMagicUserConfig(base);
    assert.equal(loaded.status, "parsed");
    if (loaded.status !== "parsed") throw new Error("unreachable");
    assert.equal(loaded.path, `${base}.json`);
    assert.deepEqual(postureEvidenceFromConfig(loaded.parsed), {
      compactionEnabled: false,
      historianDisabled: true,
    });
  });

  it("standing jsonc parses; evidence derives through the dist predicates", () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", STANDING_JSONC);
    const loaded = loadMagicUserConfig(base);
    assert.equal(loaded.status, "parsed");
    if (loaded.status !== "parsed") throw new Error("unreachable");
    assert.deepEqual(postureEvidenceFromConfig(loaded.parsed), {
      compactionEnabled: false,
      historianDisabled: true,
    });
    assert.deepEqual(assertPostureA(postureEvidenceFromConfig(loaded.parsed)).verified, true);
  });

  it("schema defaults apply: {} reads as compaction-ON + historian-runnable (mismatch)", () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", "{}");
    const loaded = loadMagicUserConfig(base);
    assert.equal(loaded.status, "parsed");
    if (loaded.status !== "parsed") throw new Error("unreachable");
    assert.deepEqual(postureEvidenceFromConfig(loaded.parsed), {
      compactionEnabled: true,
      historianDisabled: false,
    });
    assert.equal(assertPostureA(postureEvidenceFromConfig(loaded.parsed)).verified, false);
  });

  it("unparseable content discloses without touching user content", () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", "{ not json ");
    const loaded = loadMagicUserConfig(base);
    assert.equal(loaded.status, "unparseable");
    if (loaded.status !== "unparseable") throw new Error("unreachable");
    assert.match(loaded.reason, /never modified/);
  });
});

describe("STAGE A WC-01: setup wires the assertion into the decision log", () => {
  it("confirmed config logs context.posture verified:true with no mismatch", async () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", STANDING_JSONC);
    const kinds = await setupWithBase(base);
    const posture = kinds.filter((k) => k.kind === "context.posture");
    assert.equal(posture.length, 1);
    assert.deepEqual(
      { posture: posture[0]?.data["posture"], hostCompaction: posture[0]?.data["hostCompaction"], magicCompaction: posture[0]?.data["magicCompaction"], verified: posture[0]?.data["verified"] },
      { posture: "native-owned", hostCompaction: "on", magicCompaction: "off", verified: true },
    );
    assert.equal(posture[0]?.data["magicAvailable"], true);
    assert.equal(kinds.filter((k) => k.kind === "context.posture.mismatch").length, 0);
  });

  it("mismatched config still asserts posture-A and discloses the observed values", async () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", `{"compaction": {"enabled": true}, "historian": {"disable": false}}`);
    const kinds = await setupWithBase(base);
    const posture = kinds.filter((k) => k.kind === "context.posture");
    assert.equal(posture.length, 1);
    assert.equal(posture[0]?.data["posture"], "native-owned");
    assert.equal(posture[0]?.data["verified"], false);
    const mismatch = kinds.filter((k) => k.kind === "context.posture.mismatch");
    assert.equal(mismatch.length, 1);
    assert.deepEqual(mismatch[0]?.data["observed"], { compactionEnabled: true, historianDisabled: false });
  });

  it("unparseable config logs the reason and the disclosure names it", async () => {
    const base = fixtureBase();
    writeFixture(base, "magic-context.jsonc", "{ not json ");
    const kinds = await setupWithBase(base);
    const posture = kinds.filter((k) => k.kind === "context.posture");
    assert.equal(posture.length, 1);
    assert.equal(posture[0]?.data["verified"], false);
    assert.equal(posture[0]?.data["magicAvailable"], false);
    const mismatch = kinds.filter((k) => k.kind === "context.posture.mismatch");
    assert.equal(mismatch.length, 1);
    assert.equal(mismatch[0]?.data["configStatus"], "unparseable");
    assert.match(String(mismatch[0]?.data["reason"] ?? ""), /unparseable/);
    assert.match(String(mismatch[0]?.data["disclosure"] ?? ""), /unparseable/);
  });

  it("missing config fails safe: posture-A asserted + read failure disclosed", async () => {
    const base = join(mkdtempSync(join(tmpdir(), "dispatch-u2c-miss-")), "magic-context");
    const kinds = await setupWithBase(base);
    const posture = kinds.filter((k) => k.kind === "context.posture");
    assert.equal(posture.length, 1);
    assert.equal(posture[0]?.data["posture"], "native-owned");
    assert.equal(posture[0]?.data["verified"], false);
    assert.equal(posture[0]?.data["magicAvailable"], false);
    const mismatch = kinds.filter((k) => k.kind === "context.posture.mismatch");
    assert.equal(mismatch.length, 1);
    assert.equal(mismatch[0]?.data["configStatus"], "absent");
    assert.match(String(mismatch[0]?.data["disclosure"] ?? ""), /absent/);
  });
});

describe("STAGE A WC-02: the archive gate is structural (vault service sole writer)", () => {
  it("automatic promotion is blocked at both kernel gates; only the two structural paths admit", () => {
    assert.throws(() => gateArchivePromotion("automatic"), /F11 staged admission is the gate/);
    assert.throws(() => gateMagicMemoryWrite("automatic"), /separate approval/);
    for (const path of ["f11-admission", "user-direct"] as const) {
      assert.deepEqual(gateArchivePromotion(path), { allowed: true });
      assert.deepEqual(gateMagicMemoryWrite(path), { allowed: true });
    }
  });
});

describe("STAGE A WC-03: three-item re-injection inside the prompt budget (prompt assembly)", () => {
  it("every seat assembles exactly three items: always-on, seat rules, spec pointer", () => {
    for (const seat of SEATS) {
      const items = buildReinjectionSet(seat, POINTER);
      assert.equal(items.length, 3);
      assert.match(items[0] ?? "", /Always-on layer/);
      assert.match(items[1] ?? "", /Seat hard rules/);
      assert.ok((items[2] ?? "").includes(POINTER));
    }
  });

  it("per-item cost attribution is recorded in order and sums inside the core", () => {
    for (const seat of SEATS) {
      const result = buildPromptCore({ seat, livingSpecPointer: POINTER });
      assert.equal(result.refused, false);
      const items = buildReinjectionSet(seat, POINTER);
      assert.deepEqual([...result.reinjectionCosts], [...reinjectionItemCosts(items)]);
      assert.equal(result.reinjectionCosts.length, 3);
      assert.ok(result.reinjectionCosts.every((c) => c > 0));
      const attributed = result.reinjectionCosts[0]! + result.reinjectionCosts[1]! + result.reinjectionCosts[2]!;
      assert.ok(attributed <= result.coreTokens, "attributed items are part of the core");
      assert.ok(result.coreTokens <= PROMPT_CORE_HARD_CAP);
    }
  });

  it("refused builds still carry the attribution (attribution, not assembly)", () => {
    const huge = `spec ${"padding ".repeat(1200)}`;
    const result = buildPromptCore({ seat: "writer", livingSpecPointer: huge });
    assert.equal(result.refused, true);
    assert.equal(result.reinjectionCosts.length, 3);
    assert.deepEqual([...result.reinjectionCosts], [...reinjectionItemCosts(buildReinjectionSet("writer", huge))]);
  });
});
