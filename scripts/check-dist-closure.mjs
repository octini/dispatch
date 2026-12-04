// Postbuild closure check (dispatch-8zr): dist/v2/session-bootstrap.js imports
// ../pi-bootstrap.js, whose transitive closure (pi-bootstrap -> bootstrap/index
// + prompt -> seat-models + seats/* -> tool-surface) tsc emits at the dist
// root. The live deploy copies dist/v2 to deps/dispatch-dist, so the closure
// must be present at the dist root for the deploy to be complete. This check
// fails the build loudly if the closure ever stops being emitted (e.g. an
// import move strands it), instead of failing later at adapter load (97/1).
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");

// Transitive import closure of ../pi-bootstrap.js from dist/v2/ (see
// src/v2/session-bootstrap.ts + src/pi-bootstrap.ts + src/prompt.ts).
const CLOSURE = [
  "pi-bootstrap.js",
  "prompt.js",
  "seat-models.js",
  "tool-surface.js",
  join("seats", "dispatcher.js"),
  join("seats", "writer.js"),
  join("seats", "seeker.js"),
  join("seats", "expert.js"),
  join("bootstrap", "index.js"),
];

const missing = CLOSURE.filter((rel) => !existsSync(join(DIST, rel)));
if (missing.length > 0) {
  console.error(`dist closure incomplete — missing:\n${missing.map((m) => `  dist/${m}`).join("\n")}`);
  process.exit(1);
}
console.log(`dist closure complete (${CLOSURE.length} files)`);
