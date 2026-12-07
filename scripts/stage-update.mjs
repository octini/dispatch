// dispatch-sk9 STAGE B: the user-commanded staging step (F6-PD-04).
//
// The update command runs the fetch + build + stage; the activation waits
// for the next restart (the plugin setup's runStartupUpdateIO). NEVER
// automatic, NEVER scheduled — the setup only activates or discloses.
//
// Flow: resolve the tag (git-tag, FULL COMMIT SHA) → clone --depth 1
// --branch <tag> <repo> <staging-src> → npm ci + npm run build in the
// staging source → the staged BUILD-COMMIT (the fetched commit's stamp)
// must equal the resolution SHA (pre-stage verify, first of two) → bumpPin
// advances the pin (user-approved) → the staging-slot copy + manifest +
// record write (stageFromBuild; any failure keeps current).
//
// Usage: node scripts/stage-update.mjs --root <live-root> --tag <tag> --repo <repo-url>
//   [--record-path <override>] [--dist <dir>] [--trigger <text>]
//   [--staging-src <dir>] [--built-src <dir>] [--build-commit <sha>]
// --built-src skips the clone (the dir is the fetched-source checkout);
// --build-commit is the test seam for the staging build's stamp: it skips
// the build + the stamp read, and pairs with --built-src (without --built-src
// the script still clones, so the pairing is required). --staging-src keeps
// the clone dir; otherwise a temp dir is cloned and removed after staging.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_DIST = join(HERE, "..", "dist");

function usage(message) {
  if (message) console.error(message);
  console.error(
    "usage: node scripts/stage-update.mjs --root <live-root> --tag <tag> --repo <repo-url> " +
      "[--record-path <override>] [--dist <dir>] [--trigger <text>] [--staging-src <dir>] [--built-src <dir>] [--build-commit <sha>]",
  );
}

function parseArgs(argv) {
  const out = { root: null, tag: null, repo: null, recordPath: null, dist: DEFAULT_DIST, trigger: null, stagingSrc: null, builtSrc: null, buildCommit: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const take = (name) => {
      i++;
      if (i >= argv.length) {
        usage(`missing value for ${name}`);
        process.exit(1);
      }
      return argv[i];
    };
    if (flag === "--root") out.root = resolve(take("--root"));
    else if (flag === "--tag") out.tag = take("--tag");
    else if (flag === "--repo") out.repo = take("--repo");
    else if (flag === "--record-path") out.recordPath = resolve(take("--record-path"));
    else if (flag === "--dist") out.dist = resolve(take("--dist"));
    else if (flag === "--trigger") out.trigger = take("--trigger");
    else if (flag === "--staging-src") out.stagingSrc = resolve(take("--staging-src"));
    else if (flag === "--built-src") out.builtSrc = resolve(take("--built-src"));
    else if (flag === "--build-commit") out.buildCommit = take("--build-commit");
    else {
      usage(`unknown arg: ${flag}`);
      process.exit(1);
    }
  }
  return out;
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 600000 });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  if (r.status !== 0) {
    throw new Error(`stage-update: \`${cmd} ${args.join(" ")}\` failed in ${cwd} (F6-PD-05 failure-keeps-current): ${out.slice(0, 500)}`);
  }
  return out;
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.root === null || opts.tag === null || opts.repo === null) {
    usage("missing required --root <live-root>, --tag <tag>, --repo <repo-url>");
    process.exit(1);
  }
  let kernel;
  try {
    kernel = await import(pathToFileURL(join(opts.dist, "v2", "update-stage.js")).href);
  } catch (error) {
    console.error(
      `stage-update: cannot load the built kernel at ${join(opts.dist, "v2", "update-stage.js")} — run npm run build first (F6-PD-04): ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
  let gitTag;
  try {
    gitTag = await import(pathToFileURL(join(opts.dist, "v2", "git-tag.js")).href);
  } catch (error) {
    console.error(`stage-update: cannot load git-tag kernel (F6-PD-01): ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
  const resolved = gitTag.resolveGitTag({ repoUrl: opts.repo }, opts.tag);
  if (resolved.status !== "resolved") {
    const detail = resolved.status === "refused" ? resolved.disclosure : resolved.reason;
    console.error(`stage-update: ${detail}`);
    process.exit(1);
  }
  const { tag, sha } = resolved.resolution;
  let builtSrc = opts.builtSrc;
  let buildCommit = opts.buildCommit;
  let tempClone = null;
  try {
    if (builtSrc === null) {
      const cloneDir = opts.stagingSrc ?? mkdtempSync(join(tmpdir(), "dispatch-stage-"));
      if (opts.stagingSrc === null) tempClone = cloneDir;
      run("git", ["clone", "--depth", "1", "--branch", tag, opts.repo, cloneDir], tmpdir());
      builtSrc = cloneDir;
    }
    if (buildCommit === null) {
      if (opts.builtSrc !== null) {
        try {
          buildCommit = readFileSync(join(builtSrc, "dist", "BUILD-COMMIT"), "utf8").trim();
        } catch {
          console.error(`stage-update: no dist/BUILD-COMMIT under --built-src ${builtSrc} — pass --build-commit or build the source first (F6-PD-03)`);
          process.exit(1);
        }
      } else {
        run("npm", ["ci"], builtSrc);
        run("npm", ["run", "build"], builtSrc);
        buildCommit = readFileSync(join(builtSrc, "dist", "BUILD-COMMIT"), "utf8").trim();
      }
    }
    if (!/^[0-9a-f]{40}$/.test(buildCommit)) {
      console.error("stage-update: refusing a non-SHA build commit (F6-PD-03 sole authority)");
      process.exit(1);
    }
    const staged = kernel.stageFromBuild({
      root: opts.root,
      ...(opts.recordPath !== null ? { recordPath: opts.recordPath } : {}),
      resolution: { tag, sha },
      buildCommit,
      builtSrcRoot: builtSrc,
      trigger: opts.trigger ?? `user-commanded stage ${tag}`,
      at: new Date().toISOString(),
    });
    if (staged.status !== "staged") {
      // The no-op outcome carries an empty disclosure by kernel contract
      // (F6-Q2: already reconciled to the pin — never a silent empty string
      // on the operator's side). Fall through with the diagnosable message.
      const disclosure =
        typeof staged.disclosure === "string" && staged.disclosure.length > 0
          ? staged.disclosure
          : "already reconciled to the pin — nothing to stage; the record/tag alignment is the operator's to verify (F6-Q2 no-op)";
      console.error(`stage-update: ${disclosure}`);
      process.exit(1);
    }
    console.log(`update.staged tag=${tag} sha=${sha} trigger=${staged.manifest.trigger} (activates at next restart, F6-PD-04)`);
  } finally {
    if (tempClone !== null) rmSync(tempClone, { recursive: true, force: true });
  }
}
