// Postbuild closure check (dispatch-8zr, hardened by dispatch-jkl):
// dist/v2/session-bootstrap.js imports ../pi-bootstrap.js, whose transitive
// closure (pi-bootstrap -> bootstrap/index + prompt -> seat-models +
// seats/* -> tool-surface) tsc emits at the dist root. The live deploy
// copies dist/v2 to deps/dispatch-dist, so the closure must be present at
// the dist root for the deploy to be complete.
//
// dispatch-jkl hardening (Horowitz 8zr review + the 3yd deploy finding):
// the old gate checked exactly today's hardcoded 9-file list for presence
// only — a future transitive import emitting a new dist-root file the list
// does not know would pass the gate and strand the deploy, and presence
// never proved post-deploy resolvability (the deps/v2 symlink fracture
// passed the gate while the live layout was broken). This gate now:
// (a) DERIVES the closure from emitted imports — every `../` import in
// dist/v2/*.js walked transitively through dist-root relative imports —
// and cross-checks the derived set against the hardcoded list below (kept
// as intent + scanner-blind-spot insurance; a divergence in EITHER
// direction fails loudly); (b) RESOLVE-CHECKS the deployed layout —
// simulates the two-target deps copy plus the deps/v2 -> dispatch-dist
// symlink in a temp dir and resolves every relative import of every
// deployed file (the fractured deps/prompt.js -> missing deps/v2/skills.js
// shape FAILS this check).
//
// Usage: node scripts/check-dist-closure.mjs [--dist <dir>] [--no-v2-link]
// --dist points the gate at a fixture dist (tests); --no-v2-link models the
// pre-fix live layout WITHOUT the deps/v2 symlink (regression mode: the
// current build MUST fail it, proving the checker catches the 3yd fracture
// class). Default (no flags) models the documented layout and must pass.
//
// A direct `tsc` invocation bypasses this postbuild gate (inherent to
// postbuild hooks); the `npm test` path runs it — accepted posture.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST = join(HERE, "..", "dist");

// Transitive import closure of ../pi-bootstrap.js from dist/v2/ (see
// src/v2/session-bootstrap.ts + src/pi-bootstrap.ts + src/prompt.ts).
// CROSS-CHECK (dispatch-jkl): the derived set must equal this list exactly.
// The list pins intent and catches scanner blind spots; derivation proves
// completeness going forward. Update BOTH together when the closure moves.
export const CLOSURE = [
  "pi-bootstrap.js",
  "prompt.js",
  "seat-models.js",
  "tool-surface.js",
  join("seats", "dispatcher.js"),
  join("seats", "writer.js"),
  join("seats", "seeker.js"),
  join("seats", "expert.js"),
  join("bootstrap", "index.js"),
  // dispatch-9hw Stage B: src/v2/vision-flow.ts composes the V2 kernel over
  // the eyes routing/charges (../eyes/consult.js) — the derived closure
  // gains the eyes consult module (updated together with the derivation).
  join("eyes", "consult.js"),
];

const FROM_RE = /\bfrom\s*['"](\.[^'"]+)['"]/g;
const SIDE_EFFECT_RE = /^\s*import\s*['"](\.[^'"]+)['"]/gm;
const DYNAMIC_RE = /\bimport\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;

/** Relative import specifiers in a module source (comments stripped). */
export function relativeImports(source) {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");
  const specs = [];
  for (const re of [FROM_RE, SIDE_EFFECT_RE, DYNAMIC_RE]) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(stripped)) !== null) specs.push(match[1]);
  }
  return specs;
}

/** Resolve an absolute candidate to an existing dist file (exact, +.js, /index.js). */
function resolveDistTarget(abs) {
  if (existsSync(abs) && statSync(abs).isFile()) return abs;
  if (extname(abs) === "" && existsSync(abs + ".js")) return abs + ".js";
  const index = join(abs, "index.js");
  if (existsSync(index)) return index;
  return null;
}

/**
 * Derive the dist-root closure: every `../` import in dist/v2/*.js, walked
 * transitively through dist-root relative imports. dist-root -> v2/ edges
 * (today prompt.js -> ./v2/skills.js) are v2-internal (ship with target 1),
 * not closure members — the resolve-check covers them.
 */
export function deriveClosure(dist) {
  const distDir = resolve(dist);
  const v2dir = join(distDir, "v2");
  const seen = new Set();
  const queue = [];
  const seed = (rel) => {
    if (!seen.has(rel)) {
      seen.add(rel);
      queue.push(rel);
    }
  };
  for (const file of readdirSync(v2dir).filter((f) => f.endsWith(".js"))) {
    const source = readFileSync(join(v2dir, file), "utf8");
    for (const spec of relativeImports(source)) {
      if (!spec.startsWith("../")) continue;
      const target = resolveDistTarget(resolve(v2dir, spec));
      if (target === null) {
        throw new Error(`closure derivation: dist/v2/${file} imports "${spec}" — no such dist file`);
      }
      const rel = relative(distDir, target);
      if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
        throw new Error(`closure derivation: dist/v2/${file} imports "${spec}" escaping dist/`);
      }
      if (rel.startsWith(`v2${sep}`)) continue;
      seed(rel);
    }
  }
  while (queue.length > 0) {
    const rel = queue.pop();
    const abs = join(distDir, rel);
    const source = readFileSync(abs, "utf8");
    for (const spec of relativeImports(source)) {
      if (!spec.startsWith(".")) continue;
      const target = resolveDistTarget(resolve(dirname(abs), spec));
      if (target === null) {
        throw new Error(`closure derivation: dist/${rel} imports "${spec}" — no such dist file`);
      }
      const next = relative(distDir, target);
      if (next === "" || next.startsWith("..") || isAbsolute(next)) {
        throw new Error(`closure derivation: dist/${rel} imports "${spec}" escaping dist/`);
      }
      if (next.startsWith(`v2${sep}`)) continue;
      seed(next);
    }
  }
  return [...seen].sort();
}

/** Cross-check the derived closure against the hardcoded list (both directions fail). */
export function checkClosure(dist) {
  const derived = deriveClosure(dist);
  const listed = new Set(CLOSURE);
  const derivedSet = new Set(derived);
  const extra = derived.filter((f) => !listed.has(f));
  const missing = CLOSURE.filter((f) => !derivedSet.has(f));
  if (extra.length > 0 || missing.length > 0) {
    const lines = ["dist closure DIVERGENCE: derived import closure != hardcoded cross-check list."];
    if (extra.length > 0) {
      lines.push(`  derived but not listed (new transitive import — update CLOSURE + the deploy copy list):\n${extra.map((f) => `    dist/${f}`).join("\n")}`);
    }
    if (missing.length > 0) {
      lines.push(`  listed but not derived (stale entry or scanner blind spot):\n${missing.map((f) => `    dist/${f}`).join("\n")}`);
    }
    throw new Error(lines.join("\n"));
  }
  return derived;
}

function copyTree(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
  }
}

/**
 * Resolve-check the deployed layout (dispatch-jkl): copy the two deploy
 * targets into a temp dir (dist/v2/* -> dispatch-dist/, the closure list ->
 * deps root) and resolve every relative import of every deployed file. The
 * deps/v2 -> dispatch-dist symlink is modeled as a path rule (equivalent to
 * the live `ln -s dispatch-dist deps/v2`; a rule, not a real symlink, so the
 * gate stays green on win32 CI without symlink privilege). Bare/node:
 * specifiers resolve via deps/node_modules — out of scope here.
 */
export function checkDeployedResolves(dist, opts = {}) {
  const withV2Link = opts.withV2Link ?? true;
  const distDir = resolve(dist);
  const tmp = mkdtempSync(join(tmpdir(), "dispatch-closure-"));
  try {
    copyTree(join(distDir, "v2"), join(tmp, "dispatch-dist"));
    for (const rel of CLOSURE) {
      const src = join(distDir, rel);
      if (!existsSync(src)) {
        throw new Error(`deployed layout: closure member dist/${rel} missing — run the closure check first`);
      }
      mkdirSync(dirname(join(tmp, rel)), { recursive: true });
      copyFileSync(src, join(tmp, rel));
    }
    const units = [];
    const walkV2 = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const file = join(dir, entry.name);
        if (entry.isDirectory()) walkV2(file);
        else if (entry.name.endsWith(".js")) {
          units.push({ src: file, deployed: join(tmp, "dispatch-dist", relative(join(distDir, "v2"), file)) });
        }
      }
    };
    walkV2(join(distDir, "v2"));
    for (const rel of CLOSURE) {
      units.push({ src: join(distDir, rel), deployed: join(tmp, rel) });
    }
    const failures = [];
    for (const { src, deployed } of units) {
      const source = readFileSync(src, "utf8");
      for (const spec of relativeImports(source)) {
        if (!spec.startsWith(".")) continue;
        let target = resolve(dirname(deployed), spec);
        if (withV2Link) target = remapV2Link(target, tmp);
        if (resolveDeployedTarget(target) === null) {
          failures.push(`  ${relative(tmp, deployed)} imports "${spec}" -> missing ${relative(tmp, resolve(dirname(deployed), spec))}`);
        }
      }
    }
    if (failures.length > 0) {
      throw new Error(
        `deployed layout does not resolve (${withV2Link ? "with" : "WITHOUT"} deps/v2 -> dispatch-dist link):\n${failures.join("\n")}\n(any dist-root file importing ./v2/* needs the deps/v2 symlink — see LIVE-INSTALL Deploy)`,
      );
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Model the deps/v2 -> dispatch-dist symlink: anything under <tmp>/v2/ reads from <tmp>/dispatch-dist/. */
function remapV2Link(target, tmp) {
  const v2prefix = join(tmp, "v2") + sep;
  if (target === join(tmp, "v2") || target.startsWith(v2prefix)) {
    return join(tmp, "dispatch-dist", relative(join(tmp, "v2"), target));
  }
  return target;
}

/** Existing-file probe for a deployed target (exact, +.js, /index.js). */
function resolveDeployedTarget(abs) {
  if (existsSync(abs) && statSync(abs).isFile()) return abs;
  if (extname(abs) === "" && existsSync(abs + ".js")) return abs + ".js";
  const index = join(abs, "index.js");
  if (existsSync(index)) return index;
  return null;
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  let distArg = DEFAULT_DIST;
  let link = true;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dist") {
      i++;
      if (i >= args.length) {
        console.error("usage: node scripts/check-dist-closure.mjs [--dist <dir>] [--no-v2-link]");
        process.exit(1);
      }
      distArg = resolve(args[i]);
    } else if (args[i] === "--no-v2-link") {
      link = false;
    } else {
      console.error(`unknown arg: ${args[i]}\nusage: node scripts/check-dist-closure.mjs [--dist <dir>] [--no-v2-link]`);
      process.exit(1);
    }
  }
  try {
    const derived = checkClosure(distArg);
    console.log(`dist closure complete (${derived.length} files)`);
    checkDeployedResolves(distArg, { withV2Link: link });
    console.log(`deployed layout resolves (deps/v2 link ${link ? "present" : "absent"})`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
