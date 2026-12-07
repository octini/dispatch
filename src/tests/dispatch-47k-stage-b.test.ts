// Dispatch STAGE B — pilot entry/exit gates + string match + record-only counters (dispatch-47k).
// Spec authority: F13-VH-02 (coverage enforcement wired), VH-04 (entry gate),
// VH-05 (exit bar, no invented thresholds), VH-06/07 (counters record-only,
// NEVER gates), VH-11 (verbatim-string gates, full-294 match).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WATCHED_METRICS,
  checkCoverage,
  checkSignoff,
  evaluateEntryGate,
  evaluateExitGate,
  parsePilotEvidence,
  recordCounters,
  ENTRY_SIGNOFF_FORM,
  EXIT_SIGNOFF_FORM,
  ENTRY_SIGNOFF_PATH,
  EXIT_SIGNOFF_PATH,
  PILOT_EVIDENCE_PATH,
  appendCounterRecord,
  parseCounterRecords,
  formatCounterRecord,
  parseStringsRegister,
  signedStringsEntries,
  signedSections,
  checkStringsMatch,
  loadSources,
  STRINGS_SIGNED_COUNT,
  STRINGS_SIGNED_SECTIONS,
  type EntryLegResult,
  type PilotEvidence,
} from "../harness/index.js";
import {
  REQUIREMENT_UNIVERSE,
  FULL_COVERAGE_MAP,
  coverageEntriesForCheck,
  bucketCounts,
} from "../harness/coverage-map.js";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const STRINGS_MD = fileURLToPath(new URL("../../docs/v2-migration/STRINGS.md", import.meta.url));
const HARNESS_DIR = join(REPO_ROOT, "dist", "harness");
const ENTRY_SCRIPT = join(REPO_ROOT, "scripts", "pilot-entry-gate.mjs");
const EXIT_SCRIPT = join(REPO_ROOT, "scripts", "pilot-exit-gate.mjs");

// The two genuine register-vs-code drifts on record (GAP, not a parser gap):
// vision.ts moved to the ConsultProvenanceClaim model (object/prose/absent;
// Stage C+2 deliberate change) and no longer emits these two refusal strings.
// The entry/exit strings legs BLOCK on the real repo until the register and
// the code reconcile (user decision) — pinned here so the drift stays loud.
const KNOWN_VISION_DRIFT = [
  "vision refused: provenance names no eyes seat (F17-VL-06)",
  "vision refused: provenance carries no time (F17-VL-06)",
];

function signedRegister() {
  return signedStringsEntries(parseStringsRegister(readFileSync(STRINGS_MD, "utf8")));
}

describe("stage-b strings register: signed scope 294 across 16 (VH-11)", () => {
  it("317 bullets minus the 22-bullet unsigned delta minus 1 retired = 294 signed", () => {
    const md = readFileSync(STRINGS_MD, "utf8");
    const all = parseStringsRegister(md);
    assert.equal(all.length, 317);
    const signed = signedStringsEntries(all);
    assert.equal(signed.length, STRINGS_SIGNED_COUNT);
    assert.equal(signed.length, 294);
    assert.equal(signedSections(all).length, STRINGS_SIGNED_SECTIONS);
    assert.equal(signedSections(all).length, 16);
  });

  it("the delta section and the retired row stay out of the signed set, recorded", () => {
    const md = readFileSync(STRINGS_MD, "utf8");
    const all = parseStringsRegister(md);
    const out = all.filter((e) => !signedStringsEntries(all).includes(e));
    assert.equal(out.length, 23);
    assert.ok(out.some((e) => e.retired && e.file === "src/v2/server-package.ts"));
    assert.ok(out.every((e) => e.retired || e.section.startsWith("STEP4-AGENTS")));
  });
});

describe("stage-b full-294 strings match against the real tree (VH-11)", () => {
  it("292 match; the only 2 misses are the known vision drifts", () => {
    const files = loadSources(join(REPO_ROOT, "src"), REPO_ROOT);
    assert.ok(files.size > 100);
    const r = checkStringsMatch(signedRegister(), files);
    const accounted = r.matched + r.inventory + r.normalized + r.codeOnly + r.mismatches.length;
    assert.equal(accounted, 294);
    assert.equal(r.mismatches.length, 2);
    assert.deepEqual(r.mismatches.map((m) => m.literal).sort(), [...KNOWN_VISION_DRIFT].sort());
    assert.ok(r.mismatches.every((m) => m.file === "src/v2/vision.ts"));
    assert.equal(r.pass, false);
  });

  it("fallback rungs stay narrow and reported: 3 inventory, 5 normalized, 2 code-only", () => {
    const files = loadSources(join(REPO_ROOT, "src"), REPO_ROOT);
    const r = checkStringsMatch(signedRegister(), files);
    assert.equal(r.matched, 282);
    assert.equal(r.inventory, 3);
    assert.equal(r.normalized, 5);
    assert.equal(r.codeOnly, 2);
    assert.deepEqual(
      r.normalizedIds.map((n) => n.rung),
      ["U", "E", "E", "E", "E"],
    );
  });
});

describe("stage-b matcher mechanics on synthetic fixtures (VH-11)", () => {
  const files = new Map([
    ["src/v2/a.ts", 'export const A = "alpha-literal"; // beta gamma\n'],
  ]);

  it("verbatim present passes; absent literal and missing file mismatch", () => {
    const ok = checkStringsMatch(
      [{ id: "t1", section: "T", file: "src/v2/a.ts", pin: "src/v2/a.ts:1", literals: ["alpha-literal"], codeOnly: false, retired: false, raw: "" }],
      files,
    );
    assert.equal(ok.pass, true);
    const miss = checkStringsMatch(
      [{ id: "t2", section: "T", file: "src/v2/a.ts", pin: "src/v2/a.ts:1", literals: ["no-such-string"], codeOnly: false, retired: false, raw: "" }],
      files,
    );
    assert.equal(miss.pass, false);
    const gone = checkStringsMatch(
      [{ id: "t3", section: "T", file: "src/v2/gone.ts", pin: "src/v2/gone.ts:1", literals: ["x"], codeOnly: false, retired: false, raw: "" }],
      files,
    );
    assert.equal(gone.pass, false);
    assert.match(gone.mismatches[0]?.literal ?? "", /pinned file missing/);
  });

  it("slash-joined spans never take the token path off inventory rows (never fuzzy)", () => {
    const r = checkStringsMatch(
      [{ id: "t4", section: "T", file: "src/v2/a.ts", pin: "src/v2/a.ts:1", literals: ["beta/gamma"], codeOnly: false, retired: false, raw: "a sentence row" }],
      files,
    );
    assert.equal(r.pass, false);
    assert.equal(r.inventory, 0);
  });

  it("ellipsis spans match part-by-part on rung E (the elision pin)", () => {
    const f = new Map([["src/v2/e.ts", 'const x = "alpha" + "omega";\n']]);
    const r = checkStringsMatch(
      [{ id: "te", section: "T", file: "src/v2/e.ts", pin: "src/v2/e.ts:1", literals: ["alpha\u2026omega"], codeOnly: false, retired: false, raw: "" }],
      f,
    );
    assert.equal(r.pass, true);
    assert.equal(r.normalized, 1);
    assert.deepEqual(r.normalizedIds, [{ id: "te", rung: "E" }]);
  });

  it("backslash-escaped spans match on rung U (the regex-source pin)", () => {
    const f = new Map([["src/v2/u.ts", 'const re = "a\\\\.b";\n']]);
    const r = checkStringsMatch(
      [{ id: "tu", section: "T", file: "src/v2/u.ts", pin: "src/v2/u.ts:1", literals: ["a.b"], codeOnly: false, retired: false, raw: "" }],
      f,
    );
    assert.equal(r.pass, true);
    assert.equal(r.normalized, 1);
    assert.deepEqual(r.normalizedIds, [{ id: "tu", rung: "U" }]);
  });

  it("code-only rows pass vacuously and count separately, never as matched", () => {
    const r = checkStringsMatch(
      [{ id: "t5", section: "T", file: "src/v2/a.ts", pin: "src/v2/a.ts:1", literals: [], codeOnly: true, retired: false, raw: "emits no strings" }],
      files,
    );
    assert.equal(r.pass, true);
    assert.equal(r.codeOnly, 1);
    assert.equal(r.matched, 0);
  });
});

describe("stage-b coverage enforcement wired (VH-02: missing mapping BLOCKS)", () => {
  it("the real Stage-A map passes the check (151/151, buckets 128/4/19)", () => {
    assert.equal(REQUIREMENT_UNIVERSE.length, 151);
    assert.equal(FULL_COVERAGE_MAP.length, 151);
    assert.deepEqual(bucketCounts(), { executable: 128, authored: 4, "acceptance-matrix": 19 });
    const out = checkCoverage(coverageEntriesForCheck());
    assert.equal(out.pass, true);
    assert.deepEqual(out.violations, []);
  });

  it("a synthetic orphan mapping BLOCKS (the enforcement shape the gate wires)", () => {
    const out = checkCoverage([{ requirementId: "F99-XX-00", control: "preventive", adversarialScenario: "P-X", targets: [] }]);
    assert.equal(out.pass, false);
    assert.ok(out.violations.some((v) => v.includes("F99-XX-00")));
  });

  it("a synthetic preventive control without its adversarial scenario BLOCKS", () => {
    const out = checkCoverage([
      { requirementId: "F6-PD-04", control: "preventive", adversarialScenario: null, targets: [{ kind: "suite-item", item: "x" }] },
    ]);
    assert.equal(out.pass, false);
    assert.ok(out.violations.some((v) => v.includes("no adversarial scenario")));
  });
});

function allPassLegs(): EntryLegResult[] {
  return [
    { leg: "coverage", pass: true, detail: "151/151" },
    { leg: "s-suite", pass: true, detail: "green" },
    { leg: "strings", pass: true, detail: "294/294" },
    { leg: "lane", pass: true, detail: "green" },
    { leg: "signoff", pass: true, detail: "signed" },
  ];
}

function floorEvidence(): PilotEvidence {
  return {
    metricsRecorded: Object.fromEntries(WATCHED_METRICS.map((m) => [m, true])),
    rollbacks: [{ id: "r1", explanation: "user flip to harness-only, supervised work stopped" }],
  };
}

describe("stage-b entry verdict: PASS only at ONE all-green checkpoint (VH-04)", () => {
  it("all five legs green passes", () => {
    const v = evaluateEntryGate(allPassLegs());
    assert.equal(v.verdict, "PASS");
    assert.deepEqual(v.missingLegs, []);
  });

  it("each single missing leg BLOCKS and names exactly that leg (never silent)", () => {
    for (const leg of ["coverage", "s-suite", "strings", "lane", "signoff"] as const) {
      const legs = allPassLegs().map((l) => (l.leg === leg ? { ...l, pass: false, detail: "BLOCK" } : l));
      const v = evaluateEntryGate(legs);
      assert.equal(v.verdict, "BLOCK");
      assert.deepEqual(v.missingLegs, [leg]);
      assert.ok(v.reason.includes(leg), "BLOCK names the missing leg");
    }
  });

  it("several missing legs are all named", () => {
    const legs = allPassLegs().map((l) =>
      l.leg === "strings" || l.leg === "signoff" ? { ...l, pass: false, detail: "BLOCK" } : l,
    );
    const v = evaluateEntryGate(legs);
    assert.equal(v.verdict, "BLOCK");
    assert.deepEqual(v.missingLegs, ["strings", "signoff"]);
  });
});

describe("stage-b exit verdict: sign-off + floor, no invented thresholds (VH-05)", () => {
  const signoff = { pass: true, reason: "signed" };
  const strings = { pass: true, detail: "294/294" };

  it("sign-off plus the recorded floor passes", () => {
    const v = evaluateExitGate({ signoff, evidence: floorEvidence(), strings });
    assert.equal(v.verdict, "PASS");
    assert.deepEqual(v.missingLegs, []);
  });

  it("no sign-off BLOCKS even when the floor holds", () => {
    const v = evaluateExitGate({ signoff: { pass: false, reason: "BLOCK: unsigned" }, evidence: floorEvidence(), strings });
    assert.equal(v.verdict, "BLOCK");
    assert.deepEqual(v.missingLegs, ["signoff"]);
  });

  it("one unrecorded metric BLOCKS and names the metrics leg (no threshold consulted)", () => {
    const ev = floorEvidence();
    ev.metricsRecorded["repeat-call-canary"] = false;
    const v = evaluateExitGate({ signoff, evidence: ev, strings });
    assert.equal(v.verdict, "BLOCK");
    assert.deepEqual(v.missingLegs, ["metrics"]);
    assert.ok(v.checks.find((c) => c.leg === "metrics")?.detail.includes("repeat-call-canary"));
  });

  it("extra numeric fields never gate: the floor reads recorded-vs-missing only", () => {
    const ev = { ...floorEvidence(), metricsRecorded: { ...floorEvidence().metricsRecorded, sampleCount: 0, p99ms: 999999 } } as unknown as PilotEvidence;
    const v = evaluateExitGate({ signoff, evidence: ev, strings });
    assert.equal(v.verdict, "PASS");
  });

  it("an unexplained rollback BLOCKS; an explained one is evidence, not failure", () => {
    const bad: PilotEvidence = { metricsRecorded: floorEvidence().metricsRecorded, rollbacks: [{ id: "r2", explanation: null }] };
    const vBad = evaluateExitGate({ signoff, evidence: bad, strings });
    assert.equal(vBad.verdict, "BLOCK");
    assert.deepEqual(vBad.missingLegs, ["rollbacks"]);
    const empty: PilotEvidence = { metricsRecorded: floorEvidence().metricsRecorded, rollbacks: [{ id: "r3", explanation: "  " }] };
    assert.deepEqual(evaluateExitGate({ signoff, evidence: empty, strings }).missingLegs, ["rollbacks"]);
    assert.equal(evaluateExitGate({ signoff, evidence: floorEvidence(), strings }).verdict, "PASS");
  });

  it("missing evidence BLOCKS the floor legs; deviating strings BLOCK", () => {
    const v = evaluateExitGate({ signoff, evidence: null, strings });
    assert.equal(v.verdict, "BLOCK");
    assert.deepEqual(v.missingLegs, ["metrics", "rollbacks"]);
    const vStrings = evaluateExitGate({ signoff, evidence: floorEvidence(), strings: { pass: false, detail: "BLOCK: drift" } });
    assert.equal(vStrings.verdict, "BLOCK");
    assert.deepEqual(vStrings.missingLegs, ["strings"]);
  });

  it("malformed evidence documents parse to null (BLOCK), never throw", () => {
    assert.equal(parsePilotEvidence("not json"), null);
    assert.equal(parsePilotEvidence(JSON.stringify({ metricsRecorded: {} })), null);
    // A malformed rollback item (non-string explanation, non-object, bad id)
    // parses to null — the verdict BLOCKS on the floor legs, never crashes.
    assert.equal(parsePilotEvidence(JSON.stringify({ metricsRecorded: {}, rollbacks: [{ id: "r1", explanation: 42 }] })), null);
    assert.equal(parsePilotEvidence(JSON.stringify({ metricsRecorded: {}, rollbacks: [null] })), null);
    assert.equal(parsePilotEvidence(JSON.stringify({ metricsRecorded: {}, rollbacks: [{ id: 7, explanation: "x" }] })), null);
    const good = parsePilotEvidence(JSON.stringify(floorEvidence()));
    assert.ok(good !== null && good.rollbacks.length === 1);
  });
});

function signedForm(form: readonly string[], signer: string, date: string): string {
  return [...form, "Signed-off-by: " + signer, "Date: " + date].join("\n") + "\n";
}

describe("stage-b sign-off: presence + verbatim form + filled signature", () => {
  it("the recorded paths are the documented sign-off locations", () => {
    assert.equal(ENTRY_SIGNOFF_PATH, "docs/v2-migration/pilot-entry-signoff.md");
    assert.equal(EXIT_SIGNOFF_PATH, "docs/v2-migration/pilot-exit-signoff.md");
    assert.equal(PILOT_EVIDENCE_PATH, "docs/v2-migration/pilot-evidence.json");
  });

  it("the verbatim forms pass when signed and dated", () => {
    assert.equal(checkSignoff(signedForm(ENTRY_SIGNOFF_FORM, "Test User", "2026-12-07"), ENTRY_SIGNOFF_FORM).pass, true);
    assert.equal(checkSignoff(signedForm(EXIT_SIGNOFF_FORM, "Test User", "2026-12-07"), EXIT_SIGNOFF_FORM).pass, true);
  });

  it("entry and exit forms are distinct gates (no cross-acceptance)", () => {
    assert.equal(checkSignoff(signedForm(EXIT_SIGNOFF_FORM, "Test User", "2026-12-07"), ENTRY_SIGNOFF_FORM).pass, false);
    assert.equal(checkSignoff(signedForm(ENTRY_SIGNOFF_FORM, "Test User", "2026-12-07"), EXIT_SIGNOFF_FORM).pass, false);
  });

  it("a missing form line, a placeholder signer, or a missing date BLOCKS", () => {
    assert.equal(checkSignoff("Signed-off-by: Test User\nDate: 2026-12-07\n", ENTRY_SIGNOFF_FORM).pass, false);
    for (const signer of ["TBD", "<name>", "   ", "TODO"]) {
      assert.equal(checkSignoff(signedForm(ENTRY_SIGNOFF_FORM, signer, "2026-12-07"), ENTRY_SIGNOFF_FORM).pass, false);
    }
    assert.equal(checkSignoff([...ENTRY_SIGNOFF_FORM, "Signed-off-by: Test User"].join("\n"), ENTRY_SIGNOFF_FORM).pass, false);
    assert.equal(checkSignoff(signedForm(ENTRY_SIGNOFF_FORM, "Test User", "soon"), ENTRY_SIGNOFF_FORM).pass, false);
  });
});

describe("stage-b record-only counters: logged, NEVER gates (VH-06/07)", () => {
  it("low counters gate nothing: tier-vs-pass-rate and resume-hit-rate record with gates none", () => {
    const out = recordCounters({
      tierVsPassRate: {
        "plan-shaped": { tasks: 40, firstPassRate: "low" },
        "judgment-heavy": { tasks: 12, firstPassRate: "low" },
      },
      resumeHitRate: { hits: 0, decisions: 30 },
    });
    assert.equal(out.recorded, true);
    assert.equal(out.gates, "none");
  });

  it("extreme counter values never move the gate verdicts (the NEVER-gate pin)", () => {
    const before = evaluateEntryGate(allPassLegs());
    const exitBefore = evaluateExitGate({
      signoff: { pass: true, reason: "signed" },
      evidence: floorEvidence(),
      strings: { pass: true, detail: "294/294" },
    });
    const extreme = recordCounters({
      tierVsPassRate: {
        "plan-shaped": { tasks: 1000, firstPassRate: "zero" },
        "judgment-heavy": { tasks: 1000, firstPassRate: "zero" },
      },
      resumeHitRate: { hits: 0, decisions: 1000 },
    });
    assert.equal(extreme.gates, "none");
    assert.deepEqual(evaluateEntryGate(allPassLegs()), before);
    assert.deepEqual(
      evaluateExitGate({ signoff: { pass: true, reason: "signed" }, evidence: floorEvidence(), strings: { pass: true, detail: "294/294" } }),
      exitBefore,
    );
  });

  it("counter records round-trip through the decision log; other kinds pass through untouched", () => {
    const dir = mkdtempSync(join(tmpdir(), "stage-b-counters-"));
    const log = join(dir, "decision.jsonl");
    writeFileSync(log, JSON.stringify({ kind: "tool.execute.before.seen", n: 1 }) + "\nbad line\n\n");
    const r = appendCounterRecord(log, {
      falsifier: {
        tierVsPassRate: {
          "plan-shaped": { tasks: 3, firstPassRate: "2/3" },
          "judgment-heavy": { tasks: 1, firstPassRate: "0/1" },
        },
        resumeHitRate: { hits: 1, decisions: 4 },
      },
      recordedAt: "2026-12-07T00:00:00Z",
    });
    assert.equal(r.recorded, true);
    assert.equal(r.gates, "none");
    const back = parseCounterRecords(readFileSync(log, "utf8"));
    assert.equal(back.length, 1);
    assert.equal(back[0]?.kind, "pilot-counters");
    assert.equal(back[0]?.counters.recordedAt, "2026-12-07T00:00:00Z");
    assert.equal(back[0]?.counters.falsifier.resumeHitRate.hits, 1);
    assert.equal(formatCounterRecord(back[0]!).endsWith("}"), true);
  });
});

function runGate(script: string, args: string[]): { status: number; out: string } {
  try {
    const out = execFileSync("node", [script, ...args], { encoding: "utf8", timeout: 120000 });
    return { status: 0, out };
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return { status: err.status ?? 1, out: String(err.stdout ?? "") + String(err.stderr ?? "") };
  }
}

function trueCmd(): string {
  return "node -e \"process.exit(0)\"";
}

function falseCmd(): string {
  return "node -e \"process.exit(1)\"";
}

interface Fixture {
  root: string;
  strings: string;
  src: string;
  entrySignoff: string;
  exitSignoff: string;
  evidence: string;
}

function fixtureRoot(): Fixture {
  const root = mkdtempSync(join(tmpdir(), "stage-b-gates-"));
  const docs = join(root, "docs", "v2-migration");
  mkdirSync(docs, { recursive: true });
  const src = join(root, "src", "v2");
  mkdirSync(src, { recursive: true });
  const strings = join(docs, "STRINGS.md");
  writeFileSync(
    strings,
    ["# Fixture register", "", "## FOO (fixture section)", "",
      "- `alpha-literal` — `src/v2/a.ts:1` (fixture verbatim row)",
      "- `beta/gamma` — `src/v2/a.ts:2` (allowlist of beta and gamma)",
      "- emits no strings here — `src/v2/a.ts:3` (code-only row)", ""].join("\n"),
  );
  writeFileSync(join(src, "a.ts"), 'export const A = "alpha-literal"; // beta gamma\n');
  const entrySignoff = join(docs, "entry-signoff.md");
  writeFileSync(entrySignoff, signedForm(ENTRY_SIGNOFF_FORM, "Fixture User", "2026-12-07"));
  const exitSignoff = join(docs, "exit-signoff.md");
  writeFileSync(exitSignoff, signedForm(EXIT_SIGNOFF_FORM, "Fixture User", "2026-12-07"));
  const evidence = join(docs, "evidence.json");
  writeFileSync(evidence, JSON.stringify(floorEvidence()));
  return { root, strings, src, entrySignoff, exitSignoff, evidence };
}

function entryBase(f: Fixture): string[] {
  return [
    "--root", f.root,
    "--harness-dir", HARNESS_DIR,
    "--signoff", f.entrySignoff,
    "--strings", f.strings,
    "--src", join(f.root, "src"),
    "--s-suite-cmd", trueCmd(),
    "--lane-cmd", trueCmd(),
  ];
}

function exitBase(f: Fixture): string[] {
  return [
    "--root", f.root,
    "--harness-dir", HARNESS_DIR,
    "--signoff", f.exitSignoff,
    "--evidence", f.evidence,
    "--strings", f.strings,
    "--src", join(f.root, "src"),
  ];
}

describe("stage-b scripts end-to-end on fixtures (the checks + the verdicts)", () => {
  it("entry gate passes on a full fixture and reports the five legs", () => {
    const f = fixtureRoot();
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--json"]);
    assert.equal(r.status, 0);
    const v = JSON.parse(r.out) as { verdict: string; checks: EntryLegResult[]; missingLegs: string[] };
    assert.equal(v.verdict, "PASS");
    assert.deepEqual(v.missingLegs, []);
    assert.deepEqual(v.checks.map((c) => c.leg), ["coverage", "s-suite", "strings", "lane", "signoff"]);
    assert.ok(v.checks.every((c) => c.pass));
  });

  it("entry gate BLOCKS the sign-off leg when the record is absent", () => {
    const f = fixtureRoot();
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--signoff", join(f.root, "absent.md")]);
    assert.equal(r.status, 2);
    assert.match(r.out, /BLOCK/);
    assert.match(r.out, /signoff/);
  });

  it("entry gate BLOCKS the strings leg on a register mismatch", () => {
    const f = fixtureRoot();
    writeFileSync(f.strings, readFileSync(f.strings, "utf8") + "- `zz-no-such-literal` — `src/v2/a.ts:9` (fixture mismatch row)\n");
    const r = runGate(ENTRY_SCRIPT, entryBase(f));
    assert.equal(r.status, 2);
    assert.match(r.out, /strings/);
    assert.match(r.out, /zz-no-such-literal/);
  });

  it("entry gate BLOCKS the lane and S-suite legs on red probes", () => {
    const f = fixtureRoot();
    const lane = runGate(ENTRY_SCRIPT, [...entryBase(f).slice(0, -1), falseCmd()]);
    assert.equal(lane.status, 2);
    assert.match(lane.out, /lane/);
    const base = entryBase(f);
    const idx = base.indexOf("--s-suite-cmd");
    const suite = runGate(ENTRY_SCRIPT, [...base.slice(0, idx + 1), falseCmd(), ...base.slice(idx + 2)]);
    assert.equal(suite.status, 2);
    assert.match(suite.out, /s-suite/);
  });

  it("entry gate BLOCKS the coverage leg on a synthetic missing-mapping fixture", () => {
    const f = fixtureRoot();
    // Universe-complete fixture with one broken shape leg: the gap check
    // passes, the shape violation (F1-AR-01 preventive without its
    // adversarial scenario) BLOCKS and names the ID.
    const full = coverageEntriesForCheck().map((e) =>
      e.requirementId === "F1-AR-01" ? { ...e, adversarialScenario: null } : e,
    );
    const broken = join(f.root, "broken-coverage.json");
    writeFileSync(broken, JSON.stringify(full));
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--coverage-entries", broken]);
    assert.equal(r.status, 2);
    assert.match(r.out, /coverage/);
    assert.match(r.out, /F1-AR-01/);
  });

  it("entry gate BLOCKS the coverage leg on an empty fixture map (absent map fails closed)", () => {
    const f = fixtureRoot();
    const empty = join(f.root, "empty-coverage.json");
    writeFileSync(empty, JSON.stringify([]));
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--coverage-entries", empty]);
    assert.equal(r.status, 2);
    assert.match(r.out, /coverage/);
    assert.match(r.out, /absent/);
  });

  it("entry gate BLOCKS the coverage leg on a fixture with an unknown ID (no lying universe-complete)", () => {
    const f = fixtureRoot();
    const withExtra = [
      ...coverageEntriesForCheck(),
      { requirementId: "F99-FAKE-00", control: "preventive", adversarialScenario: "P-X", targets: [{ kind: "suite-item", item: "x" }] },
    ];
    const extra = join(f.root, "extra-coverage.json");
    writeFileSync(extra, JSON.stringify(withExtra));
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--coverage-entries", extra]);
    assert.equal(r.status, 2);
    assert.match(r.out, /coverage/);
    assert.match(r.out, /F99-FAKE-00/);
  });

  it("exit gate passes on a full fixture", () => {
    const f = fixtureRoot();
    const r = runGate(EXIT_SCRIPT, [...exitBase(f), "--json"]);
    assert.equal(r.status, 0);
    const v = JSON.parse(r.out) as { verdict: string; missingLegs: string[] };
    assert.equal(v.verdict, "PASS");
    assert.deepEqual(v.missingLegs, []);
  });

  it("exit gate BLOCKS the floor legs when the evidence record is absent", () => {
    const f = fixtureRoot();
    const r = runGate(EXIT_SCRIPT, [...exitBase(f).slice(0, 7), join(f.root, "absent.json"), ...exitBase(f).slice(8)]);
    assert.equal(r.status, 2);
    assert.match(r.out, /metrics/);
    assert.match(r.out, /rollbacks/);
  });

  it("exit gate BLOCKS exit 2 (never crashes exit 1) on a malformed rollback item", () => {
    const f = fixtureRoot();
    const bad = join(f.root, "malformed-evidence.json");
    writeFileSync(bad, JSON.stringify({ metricsRecorded: floorEvidence().metricsRecorded, rollbacks: [{ id: "r1", explanation: 42 }] }));
    const r = runGate(EXIT_SCRIPT, [...exitBase(f).slice(0, 7), bad, ...exitBase(f).slice(8)]);
    assert.equal(r.status, 2);
    assert.match(r.out, /BLOCK/);
  });

  it("entry gate ERRORS exit 1 on an unknown flag (never silent)", () => {
    const f = fixtureRoot();
    const r = runGate(ENTRY_SCRIPT, [...entryBase(f), "--lanecmd", trueCmd()]);
    assert.equal(r.status, 1);
    assert.match(r.out, /unknown flag/);
  });

  it("exit gate ERRORS exit 1 on an unknown flag (never silent)", () => {
    const f = fixtureRoot();
    const r = runGate(EXIT_SCRIPT, [...exitBase(f), "--evidenc", f.evidence]);
    assert.equal(r.status, 1);
    assert.match(r.out, /unknown flag/);
  });

  it("exit gate BLOCKS an unexplained rollback and a missing sign-off", () => {
    const f = fixtureRoot();
    const bad = join(f.root, "bad-evidence.json");
    writeFileSync(bad, JSON.stringify({ metricsRecorded: floorEvidence().metricsRecorded, rollbacks: [{ id: "r9", explanation: null }] }));
    const rb = runGate(EXIT_SCRIPT, [...exitBase(f).slice(0, 7), bad, ...exitBase(f).slice(8)]);
    assert.equal(rb.status, 2);
    assert.match(rb.out, /rollbacks/);
    const so = runGate(EXIT_SCRIPT, [...exitBase(f).slice(0, 5), join(f.root, "absent.md"), ...exitBase(f).slice(6)]);
    assert.equal(so.status, 2);
    assert.match(so.out, /signoff/);
  });
});

describe("stage-b exit gate against the real repo (the real floor, honestly BLOCKED)", () => {
  it("the exit gate runs the real strings check and BLOCKS on all four legs", () => {
    const r = runGate(EXIT_SCRIPT, ["--root", REPO_ROOT]);
    assert.equal(r.status, 2);
    assert.match(r.out, /signoff/);
    assert.match(r.out, /metrics/);
    assert.match(r.out, /rollbacks/);
    assert.match(r.out, /strings/);
    assert.match(r.out, /provenance names no eyes seat/);
  });
});

describe("stage-b scripts against the real repo (the real checks, honestly BLOCKED)", () => {
  it("the entry gate runs the real coverage + strings checks and BLOCKS on strings + sign-off", () => {
    const r = runGate(ENTRY_SCRIPT, [
      "--root", REPO_ROOT,
      "--s-suite-cmd", trueCmd(),
      "--lane-cmd", trueCmd(),
    ]);
    assert.equal(r.status, 2);
    assert.match(r.out, /coverage/);
    assert.match(r.out, /strings/);
    assert.match(r.out, /signoff/);
    assert.match(r.out, /provenance names no eyes seat/);
  });
});
