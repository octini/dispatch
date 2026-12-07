#!/usr/bin/env node
// Pilot exit gate (F13-VH-05 + VH-11) — dispatch-47k Stage B.
// Exit ONLY on user sign-off over the evidence PLUS the objective floor:
// the 7 watched metrics RECORDED (presence, never a numeric threshold —
// VH-05 forbids invented thresholds), zero UNEXPLAINED rollbacks (explained
// ones are evidence, not failure), strings as-signed-off. Any open leg
// BLOCKS (the never-silent rule: BLOCK names every open leg).
// Spec: docs/features/validation-harness.md.
//
// Inputs (recorded): --evidence <json> defaults to docs/v2-migration/
// pilot-evidence.json `{ metricsRecorded: {...7 booleans}, rollbacks:
// [{id, explanation|null}] }` — absent until pilot evidence exists;
// absence BLOCKS honestly. --signoff defaults to docs/v2-migration/
// pilot-exit-signoff.md — absent until the USER signs; absence BLOCKS.
// The counters (VH-06/07) NEVER gate exit — they ride the decision log, not
// this script (pinned by test).
// Prerequisite: `npm run build` first (`npm test` does it).
// Exit: 0 PASS, 2 BLOCK, 1 usage/error.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, "..");

const HELP = `pilot-exit-gate (F13-VH-05): sign-off + objective floor, any open leg BLOCKS.
usage: node scripts/pilot-exit-gate.mjs [--root <dir>] [--signoff <path>]
       [--evidence <json>] [--strings <path>] [--src <dir>]
       [--harness-dir <dir>] [--json] [--help]
defaults: --root ${DEFAULT_ROOT}
  --signoff <root>/docs/v2-migration/pilot-exit-signoff.md (PILOT_EXIT_SIGNOFF)
  --evidence <root>/docs/v2-migration/pilot-evidence.json (PILOT_EVIDENCE)
  --strings <root>/docs/v2-migration/STRINGS.md (PILOT_STRINGS_MD)
  --src <root>/src (PILOT_SRC_ROOT)
  --harness-dir <root>/dist/harness (PILOT_HARNESS_DIR)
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

const EXIT_KNOWN_FLAGS = new Set([
  "root", "signoff", "evidence", "strings", "src", "harness-dir", "json", "help",
]);

const a = argsOf(process.argv.slice(2));
if (a.bad !== undefined) { console.error("unknown arg: " + a.bad + "\n" + HELP); process.exit(1); }
// Never-silent flags: a typo'd --evidence must ERROR, never fall through to
// the default evidence path with the user's intent dropped (F13-VH-05).
for (const k of Object.keys(a)) {
  if (!EXIT_KNOWN_FLAGS.has(k)) { console.error("unknown flag: --" + k + "\n" + HELP); process.exit(1); }
}
if (a.help === true) { console.log(HELP); process.exit(0); }

const root = resolve(a.root ?? process.env.PILOT_ROOT ?? DEFAULT_ROOT);
const harnessDir = resolve(a["harness-dir"] ?? process.env.PILOT_HARNESS_DIR ?? join(root, "dist", "harness"));
const signoffPath = resolve(a.signoff ?? process.env.PILOT_EXIT_SIGNOFF ?? join(root, "docs", "v2-migration", "pilot-exit-signoff.md"));
const evidencePath = resolve(a.evidence ?? process.env.PILOT_EVIDENCE ?? join(root, "docs", "v2-migration", "pilot-evidence.json"));
const stringsPath = resolve(a.strings ?? process.env.PILOT_STRINGS_MD ?? join(root, "docs", "v2-migration", "STRINGS.md"));
const srcDir = resolve(a.src ?? process.env.PILOT_SRC_ROOT ?? join(root, "src"));

const harness = await import(pathToFileURL(join(harnessDir, "index.js")).href);

// Sign-off: presence + verbatim form + filled signature.
let signoff;
if (!existsSync(signoffPath)) {
  signoff = { pass: false, reason: "BLOCK: no exit sign-off record at " + signoffPath + " (the user signs by creating it)" };
} else {
  signoff = harness.checkSignoff(readFileSync(signoffPath, "utf8"), harness.EXIT_SIGNOFF_FORM);
  if (!signoff.pass) signoff = { pass: false, reason: "BLOCK: " + signoff.reason };
}

// Evidence: metrics presence + rollback audit (recorded-vs-missing, never thresholded).
let evidence = null;
let evidenceNote = "";
if (!existsSync(evidencePath)) {
  evidenceNote = "no pilot evidence record at " + evidencePath;
} else {
  evidence = harness.parsePilotEvidence(readFileSync(evidencePath, "utf8"));
  if (evidence === null) evidenceNote = evidencePath + " is not a valid pilot-evidence document";
}

// Strings as-signed-off (same full-register check as the entry gate).
let strings;
try {
  const md = readFileSync(stringsPath, "utf8");
  const signed = harness.signedStringsEntries(harness.parseStringsRegister(md));
  const r = harness.checkStringsMatch(signed, harness.loadSources(srcDir, root));
  const total = r.matched + r.inventory + r.normalized + r.codeOnly;
  strings = r.pass
    ? { pass: true, detail: total + "/" + signed.length + " register entries match as signed off (verbatim " + r.matched + ", inventory " + r.inventory + ", normalized " + r.normalized + ", code-only " + r.codeOnly + ")" }
    : { pass: false, detail: "BLOCK: " + r.mismatches.length + " string(s) deviating from signed-off text: " + r.mismatches.slice(0, 5).map((m) => m.id + " :: " + m.literal.slice(0, 80)).join(" | ") };
} catch (e) {
  strings = { pass: false, detail: "BLOCK: strings check errored: " + String((e && e.message) || e) };
}
const verdict = harness.evaluateExitGate({ signoff, evidence, strings });
if (a.json === true) {
  console.log(JSON.stringify({ gate: "pilot-exit", ...verdict, root, signoffPath, evidencePath, evidenceNote }, null, 2));
} else {
  console.log("pilot-exit-gate (F13-VH-05): " + verdict.verdict);
  for (const c of verdict.checks) console.log("  [" + (c.pass ? "PASS" : "BLOCK") + "] " + c.leg + ": " + c.detail);
  console.log(verdict.verdict === "PASS" ? verdict.reason : "open legs: " + verdict.missingLegs.join(", "));
}
process.exit(verdict.verdict === "PASS" ? 0 : 2);
