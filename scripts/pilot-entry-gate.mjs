#!/usr/bin/env node
// Pilot entry gate (F13-VH-04 + VH-02 + VH-11) — dispatch-47k Stage B.
// ONE checkpoint, five legs; any missing leg BLOCKS (the never-silent rule:
// BLOCK names every missing leg). Spec: docs/features/validation-harness.md.
//
// Legs (recorded choices):
// (i)   coverage: checkCoverage over the Stage-A built map (VH-02 wired — a
//       missing mapping BLOCKS). Source: <root>/dist/harness (built map), or
//       --coverage-entries <json> for fixtures (the verdict names the source).
// (ii)  s-suite: `node --test dist/tests/s-suite.test.js` (executable halves;
//       the live halves are PENDING-LIVE skips inside the suite, NOT gated
//       here — they gate the LIVE pilot entry, recorded per the runbook).
// (iii) strings: the full-294 STRINGS.md match (VH-11 — a mismatch BLOCKS).
// (iv)  lane: the local `npm test` green as the v1 lane-green stand-in
//       (RECORDED: the macOS CI green is the production form; the local run
//       is the stand-in until CI runs it).
// (v)   sign-off: the entry sign-off record's presence + verbatim form +
//       filled Signed-off-by/Date (default docs/v2-migration/
//       pilot-entry-signoff.md — absent until the USER signs; absence BLOCKS).
//
// Every leg accepts an override (flags below, PILOT_* env) so fixtures and
// tests drive the script without touching the real data. Overrides are
// reported in the per-check detail, never silent.
// Prerequisite: `npm run build` first (`npm test` does it).
// Exit: 0 PASS, 2 BLOCK, 1 usage/error.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, "..");

const HELP = `pilot-entry-gate (F13-VH-04): ONE checkpoint, five legs, any missing leg BLOCKS.
usage: node scripts/pilot-entry-gate.mjs [--root <dir>] [--signoff <path>]
       [--strings <path>] [--src <dir>] [--harness-dir <dir>]
       [--coverage-entries <json>] [--s-suite-cmd <cmd>] [--lane-cmd <cmd>] [--json] [--help]
defaults: --root ${DEFAULT_ROOT}
  --signoff <root>/docs/v2-migration/pilot-entry-signoff.md (PILOT_SIGNOFF)
  --strings <root>/docs/v2-migration/STRINGS.md (PILOT_STRINGS_MD)
  --src <root>/src (PILOT_SRC_ROOT)
  --harness-dir <root>/dist/harness (PILOT_HARNESS_DIR)
  --s-suite-cmd 'node --test dist/tests/s-suite.test.js' (PILOT_S_SUITE_CMD, cwd=root)
  --lane-cmd 'npm test' (PILOT_LANE_CMD, cwd=root; the local stand-in, CI green is production form)
exit: 0 PASS, 2 BLOCK, 1 usage/error.`;

function argsOf(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--json") out.json = true;
    else if (a.startsWith("--") && i + 1 < argv.length) { out[a.slice(2)] = argv[i + 1]; i += 1; }
    else { out.bad = a; }
  }
  return out;
}

const ENTRY_KNOWN_FLAGS = new Set([
  "root", "signoff", "strings", "src", "harness-dir", "coverage-entries",
  "s-suite-cmd", "lane-cmd", "json", "help",
]);

function runCmd(cmd, cwd) {
  const r = spawnSync(cmd, { cwd, shell: true, encoding: "utf8", timeout: 20 * 60 * 1000 });
  const tail = ((r.stdout ?? "") + (r.stderr ?? "")).trim().split("\n").slice(-3).join(" | ").slice(0, 300);
  return { pass: r.status === 0, detail: (r.status === 0 ? "exit 0" : "exit " + r.status) + (tail ? " :: " + tail : "") };
}

const a = argsOf(process.argv.slice(2));
if (a.bad !== undefined) { console.error("unknown arg: " + a.bad + "\n" + HELP); process.exit(1); }
// Never-silent flags: a typo'd --lane-cmd must ERROR, never fall through to
// the default lane command with the user's intent dropped (F13-VH-04).
for (const k of Object.keys(a)) {
  if (!ENTRY_KNOWN_FLAGS.has(k)) { console.error("unknown flag: --" + k + "\n" + HELP); process.exit(1); }
}
if (a.help === true) { console.log(HELP); process.exit(0); }

const root = resolve(a.root ?? process.env.PILOT_ROOT ?? DEFAULT_ROOT);
const harnessDir = resolve(a["harness-dir"] ?? process.env.PILOT_HARNESS_DIR ?? join(root, "dist", "harness"));
const signoffPath = resolve(a.signoff ?? process.env.PILOT_SIGNOFF ?? join(root, "docs", "v2-migration", "pilot-entry-signoff.md"));
const stringsPath = resolve(a.strings ?? process.env.PILOT_STRINGS_MD ?? join(root, "docs", "v2-migration", "STRINGS.md"));
const srcDir = resolve(a.src ?? process.env.PILOT_SRC_ROOT ?? join(root, "src"));
const coverageEntriesPath = a["coverage-entries"] ?? process.env.PILOT_COVERAGE_ENTRIES ?? null;

const harness = await import(pathToFileURL(join(harnessDir, "index.js")).href);
const coverageMap = await import(pathToFileURL(join(harnessDir, "coverage-map.js")).href);

// (i) coverage — VH-02 wired: the missing mapping BLOCKS. checkCoverage
// enforces per-entry shape only ([] passes it silently), so the leg composes
// the universe gap to fail closed: the fixture path checks the fixture's own
// accounting (universeGapFor), the built-map path verifies the construction
// (universeCovered — universe-complete by design).
let coverage;
try {
  const fromFixture = coverageEntriesPath !== null;
  const entries = fromFixture
    ? JSON.parse(readFileSync(resolve(coverageEntriesPath), "utf8"))
    : coverageMap.coverageEntriesForCheck();
  const source = fromFixture ? "fixture " + coverageEntriesPath : "built map";
  let gap;
  let extra = [];
  if (fromFixture) {
    gap = Array.isArray(entries) ? coverageMap.universeGapFor(entries) : [];
    extra = Array.isArray(entries) ? coverageMap.universeExtraFor(entries) : [];
  } else {
    const built = coverageMap.universeCovered();
    gap = built.missing;
    extra = built.extra;
  }
  const shapeOut = Array.isArray(entries) ? harness.checkCoverage(entries) : { pass: false, violations: ["coverage entries are not an array"] };
  if (!Array.isArray(entries) || entries.length === 0) {
    coverage = { leg: "coverage", pass: false, detail: "BLOCK: coverage map absent (" + source + " produced no entries) — a missing mapping BLOCKS (F13-VH-02)" };
  } else if (gap.length > 0) {
    coverage = { leg: "coverage", pass: false, detail: "BLOCK: universe-incomplete (" + source + "): missing ID(s): " + gap.slice(0, 5).join(", ") + (gap.length > 5 ? " (+" + (gap.length - 5) + " more)" : "") + " (F13-VH-02)" };
  } else if (extra.length > 0) {
    coverage = { leg: "coverage", pass: false, detail: "BLOCK: coverage map carries unknown ID(s) outside the universe (" + source + "): " + extra.slice(0, 5).join(", ") + " (F13-VH-02)" };
  } else if (!shapeOut.pass) {
    coverage = { leg: "coverage", pass: false, detail: "BLOCK: " + shapeOut.violations.length + " violation(s): " + shapeOut.violations.slice(0, 5).join("; ") };
  } else {
    coverage = { leg: "coverage", pass: true, detail: entries.length + "/151 entries mapped, universe-complete, preventive scenarios present (" + source + ")" };
  }
} catch (e) {
  coverage = { leg: "coverage", pass: false, detail: "BLOCK: coverage check errored: " + String((e && e.message) || e) };
}

// (ii) S-suite green (executable halves; PENDING-LIVE skips ride inside the suite, not gated here).
const sSuiteCmd = a["s-suite-cmd"] ?? process.env.PILOT_S_SUITE_CMD ?? "node --test dist/tests/s-suite.test.js";
const sSuiteRun = runCmd(sSuiteCmd, root);
const sSuite = sSuiteRun.pass
  ? { leg: "s-suite", pass: true, detail: "green (" + sSuiteCmd + ")" }
  : { leg: "s-suite", pass: false, detail: "BLOCK: S-suite red: " + sSuiteRun.detail };

// (iii) full-294 strings match (VH-11 — mismatch BLOCKS).
let strings;
try {
  const md = readFileSync(stringsPath, "utf8");
  const signed = harness.signedStringsEntries(harness.parseStringsRegister(md));
  const r = harness.checkStringsMatch(signed, harness.loadSources(srcDir, root));
  const total = r.matched + r.inventory + r.normalized + r.codeOnly;
  strings = r.pass
    ? { leg: "strings", pass: true, detail: total + "/" + signed.length + " register entries match (verbatim " + r.matched + ", inventory " + r.inventory + ", normalized " + r.normalized + ", code-only " + r.codeOnly + ")" }
    : { leg: "strings", pass: false, detail: "BLOCK: " + r.mismatches.length + " string mismatch(s): " + r.mismatches.slice(0, 5).map((m) => m.id + " :: " + m.literal.slice(0, 80)).join(" | ") };
} catch (e) {
  strings = { leg: "strings", pass: false, detail: "BLOCK: strings check errored: " + String((e && e.message) || e) };
}

// (iv) lane green — the local npm-test stand-in (CI green is the production form).
const laneCmd = a["lane-cmd"] ?? process.env.PILOT_LANE_CMD ?? "npm test";
const laneRun = runCmd(laneCmd, root);
const lane = laneRun.pass
  ? { leg: "lane", pass: true, detail: "green (" + laneCmd + "; local stand-in, production form is macOS CI green)" }
  : { leg: "lane", pass: false, detail: "BLOCK: lane red: " + laneRun.detail };

// (v) sign-off presence + verbatim form + filled signature.
let signoff;
if (!existsSync(signoffPath)) {
  signoff = { leg: "signoff", pass: false, detail: "BLOCK: no sign-off record at " + signoffPath + " (the user signs by creating it)" };
} else {
  const check = harness.checkSignoff(readFileSync(signoffPath, "utf8"), harness.ENTRY_SIGNOFF_FORM);
  signoff = check.pass
    ? { leg: "signoff", pass: true, detail: check.reason }
    : { leg: "signoff", pass: false, detail: "BLOCK: " + check.reason };
}

const verdict = harness.evaluateEntryGate([coverage, sSuite, strings, lane, signoff]);
if (a.json === true) {
  console.log(JSON.stringify({ gate: "pilot-entry", ...verdict, root, signoffPath, stringsPath }, null, 2));
} else {
  console.log("pilot-entry-gate (F13-VH-04): " + verdict.verdict);
  for (const c of verdict.checks) console.log("  [" + (c.pass ? "PASS" : "BLOCK") + "] " + c.leg + ": " + c.detail);
  console.log(verdict.verdict === "PASS" ? verdict.reason : "missing legs: " + verdict.missingLegs.join(", "));
}
process.exit(verdict.verdict === "PASS" ? 0 : 2);
