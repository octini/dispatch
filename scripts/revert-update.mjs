// dispatch-sk9 STAGE B: the explicit user revert (F6-PD-05 sole carve-out).
//
// DOCUMENTED manual procedure (no tool op, no scheduler in v1): the user
// runs this command; the ONE kept prior swaps back over deps/ and the
// record reverts. Every other downgrade stays refused (the kernel
// userRevert owns the carve-out refusal).
//
// Usage: node scripts/revert-update.mjs --root <live-root>
//   [--record-path <override>] [--at <iso>]
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DEFAULT_DIST = join(HERE, "..", "dist");

function usage(message) {
  if (message) console.error(message);
  console.error("usage: node scripts/revert-update.mjs --root <live-root> [--record-path <override>] [--at <iso>] [--dist <dir>]");
}

function parseArgs(argv) {
  const out = { root: null, recordPath: null, at: null, dist: DEFAULT_DIST };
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
    else if (flag === "--record-path") out.recordPath = resolve(take("--record-path"));
    else if (flag === "--at") out.at = take("--at");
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
  if (opts.root === null) {
    usage("missing required --root <live-root>");
    process.exit(1);
  }
  let kernel;
  try {
    kernel = await import(pathToFileURL(join(opts.dist, "v2", "update-stage.js")).href);
  } catch (error) {
    console.error(
      `revert-update: cannot load the built kernel at ${join(opts.dist, "v2", "update-stage.js")} — run npm run build first (F6-PD-05): ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
  const reverted = kernel.revertToPrior({
    root: opts.root,
    ...(opts.recordPath !== null ? { recordPath: opts.recordPath } : {}),
    userCommanded: true,
    at: opts.at ?? new Date().toISOString(),
  });
  if (reverted.status !== "reverted") {
    console.error(`revert-update: ${reverted.disclosure}`);
    process.exit(1);
  }
  console.log(`update.reverted ${reverted.disclosure}`);
}
