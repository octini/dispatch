// dispatch-sk9 STAGE A: the deploy's install-record step.
//
// The deploy verifies the targets (LIVE-INSTALL.md) then writes the
// record: fresh root → write; existing root → the deployed BUILD-COMMIT
// must equal the record's installedSha (mismatch REFUSES, F6-PD-03 sole
// authority — the update path is the F6-B bumpPin flow, never a silent
// record rewrite; moved/retagged refs never mutate the record).
//
// Usage: node scripts/write-install-record.mjs --root <live-root> --tag <tag>
//   [--source <repo-url>] [--channel <name>] [--record-path <override>]
//   [--build-commit <sha>] [--dist <dir>]
// --build-commit is the test seam; otherwise the SHA reads from
// <dist>/BUILD-COMMIT (stamped at build). --source defaults to "manual"
// (the manual cp deploy); --channel defaults to "git-tag".
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_DIST = join(HERE, "..", "dist");

function usage(message) {
  if (message) console.error(message);
  console.error(
    "usage: node scripts/write-install-record.mjs --root <live-root> --tag <tag> " +
      "[--source <repo-url>] [--channel <name>] [--record-path <override>] [--build-commit <sha>] [--dist <dir>]",
  );
}

function parseArgs(argv) {
  const out = { source: null, channel: null, recordPath: null, buildCommit: null, dist: DEFAULT_DIST, root: null, tag: null };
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
    else if (flag === "--source") out.source = take("--source");
    else if (flag === "--channel") out.channel = take("--channel");
    else if (flag === "--record-path") out.recordPath = resolve(take("--record-path"));
    else if (flag === "--build-commit") out.buildCommit = take("--build-commit");
    else if (flag === "--dist") out.dist = resolve(take("--dist"));
    else {
      usage(`unknown arg: ${flag}`);
      process.exit(1);
    }
  }
  return out;
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.root === null || opts.tag === null) {
    usage("missing required --root <live-root> and --tag <tag>");
    process.exit(1);
  }
  let kernel;
  try {
    kernel = await import(pathToFileURL(join(opts.dist, "v2", "install-record.js")).href);
  } catch (error) {
    console.error(
      `write-install-record: cannot load the built kernel at ${join(opts.dist, "v2", "install-record.js")} — run npm run build first (F6-PD-03): ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
  let buildCommit = opts.buildCommit;
  if (buildCommit === null) {
    try {
      buildCommit = readFileSync(join(opts.dist, "BUILD-COMMIT"), "utf8").trim();
    } catch {
      console.error(`write-install-record: no BUILD-COMMIT at ${join(opts.dist, "BUILD-COMMIT")} — run npm run build first (F6-PD-03)`);
      process.exit(1);
    }
  }
  if (!/^[0-9a-f]{40}$/.test(buildCommit)) {
    console.error("write-install-record: refusing a non-SHA build commit (F6-PD-03 sole authority)");
    process.exit(1);
  }
  const recordPath =
    opts.recordPath ?? kernel.resolveInstallRecordPath(opts.root, undefined);
  const source = opts.source ?? kernel.MANUAL_SOURCE;
  const channel = opts.channel ?? kernel.GIT_TAG_CHANNEL;
  const read = kernel.readInstallRecordFile(recordPath);
  if (read.status === "malformed") {
    console.error(`write-install-record: ${read.disclosure}`);
    process.exit(1);
  }
  if (read.status === "missing") {
    const record = kernel.freshInstallRecord({
      tag: opts.tag,
      buildCommit,
      at: new Date().toISOString(),
      source,
      channel,
    });
    kernel.writeInstallRecordFile(recordPath, record);
    console.log(`install.record.wrote ${recordPath} tag=${opts.tag} sha=${buildCommit} source=${source} channel=${channel}`);
    process.exit(0);
  }
  const check = kernel.verifyDeploySha(read.record.installedSha, buildCommit);
  if (check.verdict === "refused") {
    console.error(`write-install-record: ${check.disclosure}; recorded tag=${read.record.installedTag} sha=${read.record.installedSha} — the update path is the F6-B bumpPin flow, never a record rewrite`);
    process.exit(1);
  }
  console.log(`install.record.verified ${recordPath} tag=${read.record.installedTag} sha=${read.record.installedSha} (byte-identical, no rewrite)`);
}
