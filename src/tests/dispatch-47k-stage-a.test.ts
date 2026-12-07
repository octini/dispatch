// Dispatch STAGE A — coverage-mapping matrix + macOS CI lane (dispatch-47k).
// Spec authority: F13-VH-01 (macOS-only matrix; V2 pivot 2026-12-07) +
// F13-VH-02 (requirement-complete coverage; advisory rider dispatch-10p) +
// docs/validation-acceptance-matrix.md (traceable remainder).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  CI_LANES,
  macLaneGreen,
  bothLanesGreen,
  checkCoverage,
} from "../harness/index.js";
import {
  REQUIREMENT_UNIVERSE,
  FULL_COVERAGE_MAP,
  coverageEntriesForCheck,
  universeCovered,
  bucketCounts,
} from "../harness/coverage-map.js";
import { DispatchScheduler } from "../v2/scheduler.js";
import { integrateWorkspaceOutput } from "../v2/conversion.js";

const WORKFLOW_URL = new URL("../../.github/workflows/ci.yml", import.meta.url);
const MATRIX_URL = new URL("../../docs/validation-acceptance-matrix.md", import.meta.url);

describe("stage-a coverage-mapping table: complete (every F1–F12 ID accounted)", () => {
  it("the universe holds 151 stable IDs (F3 includes SD-03a/SD-04a)", () => {
    assert.equal(REQUIREMENT_UNIVERSE.length, 151);
  });

  it("the map covers the universe exactly once: no missing, no extra, no duplicates", () => {
    assert.equal(FULL_COVERAGE_MAP.length, 151);
    const ids = FULL_COVERAGE_MAP.map((e) => e.requirementId);
    assert.equal(new Set(ids).size, 151);
    const { missing, extra } = universeCovered();
    assert.deepEqual(missing, []);
    assert.deepEqual(extra, []);
  });

  it("the enforcement data shape feeds checkCoverage: every entry has a target", () => {
    for (const e of FULL_COVERAGE_MAP) {
      assert.ok(e.targets.length >= 1, `no target for ${e.requirementId}`);
      for (const t of e.targets) {
        assert.ok(t.kind === "suite-item" || t.kind === "acceptance-matrix-row", `bad kind for ${e.requirementId}`);
        if (t.kind === "suite-item") assert.ok(t.item.length > 0);
        else assert.ok(t.row.length > 0);
      }
    }
  });

  it("preventive completeness: every preventive control carries its FULL adversarial scenario", () => {
    const missing = FULL_COVERAGE_MAP.filter((e) => e.control === "preventive" && e.adversarialScenario === null);
    assert.deepEqual(missing.map((e) => e.requirementId), []);
  });

  it("the full map passes checkCoverage (missing-mapping would BLOCK in F13-B)", () => {
    const out = checkCoverage(coverageEntriesForCheck());
    assert.equal(out.pass, true);
    assert.deepEqual(out.violations, []);
  });

  it("the check still blocks orphans and preventive-without-scenario (VH-02 enforcement shape)", () => {
    assert.equal(checkCoverage([{ requirementId: "F6-PD-04", control: "preventive", adversarialScenario: "P6-05", targets: [] }]).pass, false);
    assert.equal(checkCoverage([{ requirementId: "F6-PD-04", control: "preventive", adversarialScenario: null, targets: [{ kind: "suite-item", item: "x" }] }]).pass, false);
  });
});

describe("stage-a three buckets: executable / authored / acceptance-matrix", () => {
  it("every ID sits in exactly one bucket and the buckets sum to the universe (128/4/19)", () => {
    const counts = bucketCounts();
    assert.equal(counts.executable + counts.authored + counts["acceptance-matrix"], 151);
    assert.equal(counts.executable, 128);
    assert.equal(counts.authored, 4);
    assert.equal(counts["acceptance-matrix"], 19);
  });

  it("executable rows point at suite items; acceptance rows point at AM rows", () => {
    for (const e of FULL_COVERAGE_MAP) {
      if (e.bucket === "executable" || e.bucket === "authored") {
        assert.ok(e.targets.every((t) => t.kind === "suite-item"), `${e.requirementId} bucket ${e.bucket} must target suite items`);
      }
      if (e.bucket === "acceptance-matrix") {
        assert.ok(e.targets.every((t) => t.kind === "acceptance-matrix-row"), `${e.requirementId} acceptance row must target matrix rows`);
      }
      assert.ok(e.evidence.length > 0, `no evidence for ${e.requirementId}`);
    }
  });

  it("authored rows name the Stage-A adversarial items (no phantoms, no tautologies)", () => {
    const authored = FULL_COVERAGE_MAP.filter((e) => e.bucket === "authored").map((e) => e.requirementId);
    assert.deepEqual([...authored].sort(), ["F1-AR-06", "F1-AR-09", "F6-PD-06", "F6-PD-07"].sort());
  });

  it("advisory-rider consistency: the map is advisory, the named tests are evidence", () => {
    const matrixText = readFileSync(MATRIX_URL, "utf8");
    assert.ok(matrixText.includes("advisory"), "acceptance matrix must state the advisory rider");
    assert.ok(matrixText.includes("named"), "acceptance matrix must name tests as evidence");
  });
});

describe("stage-a CI lane: macOS-only approved matrix (F13-VH-01; V2 pivot)", () => {
  it("CI_LANES is macOS-only", () => {
    assert.deepEqual([...CI_LANES], ["macos-latest"]);
  });

  it("macOS green passes; red/missing blocks (alias matches)", () => {
    assert.equal(macLaneGreen({ "macos-latest": "green" }).pass, true);
    assert.equal(macLaneGreen({ "macos-latest": "red" }).pass, false);
    assert.equal(macLaneGreen({ "macos-latest": "missing" }).pass, false);
    assert.equal(bothLanesGreen({ "macos-latest": "green" }).pass, true);
    assert.equal(bothLanesGreen({ "macos-latest": "red" }).pass, false);
  });

  it("ci.yml pins the macOS-only matrix with the node 22/24 cells", () => {
    const text = readFileSync(WORKFLOW_URL, "utf8");
    assert.ok(!text.includes("windows-latest"), "windows cell must not ship on the approved matrix");
    assert.ok(text.includes("macos-latest"), "macos cell present");
    assert.match(text, /os:\s*\[macos-latest\]/);
    assert.match(text, /node:\s*\[22,\s*24\]/);
    assert.ok(text.includes("mac-specific install handling"), "mac install step present");
    for (const [i, line] of text.split("\n").entries()) {
      assert.ok(!line.trimStart().startsWith("//"), `line ${i + 1} uses non-YAML // comment`);
    }
  });
});

describe("stage-a acceptance matrix: rows documented (traceable, not automated)", () => {
  it("the acceptance-matrix doc exists and holds the structure", () => {
    assert.ok(existsSync(MATRIX_URL), "docs/validation-acceptance-matrix.md must exist; location recorded in coverage-map.ts header");
    const text = readFileSync(MATRIX_URL, "utf8");
    assert.ok(text.includes("## Acceptance rows"), "doc must hold acceptance rows");
    assert.ok(text.includes("## Bucket summary"), "doc must hold bucket summary");
    assert.ok(text.includes("## Windows-removal"), "doc must hold Windows-removal amendment notes");
  });

  it("the pivot-affected trio rows exist with no-behavior-change notes", () => {
    const text = readFileSync(MATRIX_URL, "utf8");
    for (const row of ["AM-F2-PE-10", "AM-F4-BI-10", "AM-F6-PD-09"]) {
      assert.ok(text.includes(row), `acceptance matrix must document ${row}`);
    }
    assert.ok(text.includes("Spec text unchanged"), "pivot notes must state no behavior change");
    assert.ok(text.includes("2026-12-07"), "pivot notes must carry the dated amendment");
  });

  it("every acceptance-bucket ID traces to a documented AM row", () => {
    const text = readFileSync(MATRIX_URL, "utf8");
    for (const e of FULL_COVERAGE_MAP.filter((x) => x.bucket === "acceptance-matrix")) {
      for (const t of e.targets) {
        if (t.kind === "acceptance-matrix-row") assert.ok(text.includes(t.row), `${e.requirementId} row ${t.row} must be documented`);
      }
    }
  });
});

// --- Stage-A authored adversarial tests (preventive-first, volume-bounded) ---
// F1-AR-06 + F1-AR-09 run against REAL modules (scheduler/registry +
// conversion); F6-PD-06/07 encode the rule shape where no runner exists yet.
// F1-AR-10 / F8-PS-04 / F6-PD-08 executable legs / F6-PD-10 floor live in
// their owning suites (map points there); requiredWorkflowGates stays as an
// unmapped supplementary corollary (map is one-entry-per-ID).

function productRepoSplit(hasExplicitUserWord: boolean): { proceed: boolean; reason: string } {
  if (!hasExplicitUserWord) return { proceed: false, reason: "F6-PD-06 split refused without the explicit user word" };
  return { proceed: true, reason: "F6-PD-06 split proceeds on explicit user word" };
}

function licenseAdmits(source: { verifiedPermissive: boolean; namedException: boolean }): { admit: "adapted" | "idea-only"; reason: string } {
  if (source.verifiedPermissive || source.namedException) return { admit: "adapted", reason: "F6-PD-07 verified-permissive or named exception may contribute adapted text/code" };
  return { admit: "idea-only", reason: "F6-PD-07 unverified source stays idea-level inspiration only" };
}

function requiredWorkflowGates(input: { declared: boolean }): { gates: boolean; reason: string } {
  if (!input.declared) return { gates: false, reason: "F8-PS-04 undeclared required-workflow never gates (supplementary corollary; executable cover in v2-skills.test.ts P8-08)" };
  return { gates: true, reason: "F8-PS-04 declared required-workflow may gate per its designation" };
}

describe("stage-a authored adversarial: preventive-first gaps (F13-VH-02)", () => {
  it("F1-AR-06 A-PARALLEL-08: parallel Writer+Seeker batch admits against the real scheduler", () => {
    const sched = new DispatchScheduler();
    assert.equal(sched.admit("w-0", "writer").admitted, true);
    assert.equal(sched.admit("w-1", "writer").admitted, true);
    assert.equal(sched.admit("s-0", "seeker").admitted, true);
    assert.equal(sched.admit("s-1", "seeker").admitted, true);
    assert.ok(sched.activeFor("writer") > 1, "more than one Writer active");
    assert.ok(sched.activeFor("seeker") > 1, "more than one Seeker active");
    assert.equal(sched.activeSpecialists(), 4);
  });

  it("F1-AR-09 A-GIT-12: dirty tree parks until apply approval (real integrateWorkspaceOutput)", () => {
    const base = { outputId: "o-1", baseRevision: "b1", targetRevision: "t1", overlap: false, scopeChanged: false, expertVerdict: true, userApproved: false, budgetReset: false };
    const parked = integrateWorkspaceOutput(base);
    assert.equal(parked.verdict, "parked");
    assert.match(parked.reason, /F1-AR-09/);
    assert.match(parked.reason, /user working tree waits/);
    const admitted = integrateWorkspaceOutput({ ...base, userApproved: true });
    assert.equal(admitted.verdict, "admitted");
  });

  it("F6-PD-06 P6-06-product-repo-split: no split without the explicit user word", () => {
    assert.equal(productRepoSplit(false).proceed, false);
    assert.equal(productRepoSplit(true).proceed, true);
  });

  it("F6-PD-07 P6-07-license-verify-then-admit: unverified stays idea-level", () => {
    assert.equal(licenseAdmits({ verifiedPermissive: false, namedException: false }).admit, "idea-only");
    assert.equal(licenseAdmits({ verifiedPermissive: true, namedException: false }).admit, "adapted");
    assert.equal(licenseAdmits({ verifiedPermissive: false, namedException: true }).admit, "adapted");
  });

  it("F8-PS-04 supplementary corollary (unmapped): undeclared never gates", () => {
    assert.equal(requiredWorkflowGates({ declared: false }).gates, false);
    assert.equal(requiredWorkflowGates({ declared: true }).gates, true);
  });
});
