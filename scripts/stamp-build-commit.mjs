// dispatch-sk9 STAGE A: stamp dist/BUILD-COMMIT with the build's commit SHA.
//
// The record carries the git COMMIT SHA the artifact was built from — NOT
// the artifact's file hash (F6-PD-03). The build step writes it; the deploy
// reads it into the install record's installedSha; the deploy verify
// compares the deployed BUILD-COMMIT against the record (mismatch REFUSES).
//
// Usage: node scripts/stamp-build-commit.mjs [--dist <dir>] [--commit <sha>]
// --commit is the test seam (a pinned value without git). Without it the
// SHA comes from `git rev-parse HEAD`, failing loudly when unavailable
// (never a silent UNKNOWN stamp).
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_DIST = join(HERE, "..", "dist");
const STAMP_FILE = "BUILD-COMMIT";
const FULL_SHA_RE = /^[0-9a-f]{40}$/;

/** The build's commit SHA from git (throws when unavailable — fail loudly). */
export function buildCommitOf(cwd) {
  const r = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8", timeout: 15000 });
  const sha = String(r.stdout ?? "").trim();
  if (r.status !== 0 || !FULL_SHA_RE.test(sha)) {
    throw new Error("stamp-build-commit: `git rev-parse HEAD` failed — no BUILD-COMMIT stamp without the commit SHA (F6-PD-03)");
  }
  return sha;
}

/** Write the BUILD-COMMIT stamp (refuses a non-SHA value, never stamps loosely). */
export function stampBuildCommit(dist, sha) {
  if (!FULL_SHA_RE.test(sha)) {
    throw new Error("stamp-build-commit: refusing to stamp a non-SHA value (F6-PD-03)");
  }
  mkdirSync(resolve(dist), { recursive: true });
  writeFileSync(join(resolve(dist), STAMP_FILE), `${sha}\n`, "utf8");
  return join(resolve(dist), STAMP_FILE);
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  let distArg = DEFAULT_DIST;
  let commitArg = null;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dist") {
      i++;
      if (i >= args.length) {
        console.error("usage: node scripts/stamp-build-commit.mjs [--dist <dir>] [--commit <sha>]");
        process.exit(1);
      }
      distArg = resolve(args[i]);
    } else if (args[i] === "--commit") {
      i++;
      if (i >= args.length) {
        console.error("usage: node scripts/stamp-build-commit.mjs [--dist <dir>] [--commit <sha>]");
        process.exit(1);
      }
      commitArg = args[i];
    } else {
      console.error(`unknown arg: ${args[i]}\nusage: node scripts/stamp-build-commit.mjs [--dist <dir>] [--commit <sha>]`);
      process.exit(1);
    }
  }
  try {
    const sha = commitArg ?? buildCommitOf(join(HERE, ".."));
    const stamped = stampBuildCommit(distArg, sha);
    console.log(`BUILD-COMMIT stamped: ${sha} -> ${stamped}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
