// dispatch-jkl: the closure gate derives (not just lists) and resolve-checks.
// The gate script derives the dist-root closure from emitted imports (every
// `../` import in dist/v2/*.js walked transitively), cross-checks it against
// the hardcoded list, then simulates the two-target deps layout in a temp
// dir and resolves every relative import. These rows drive the gate as a
// subprocess: a synthetic added-import fixture must fail loudly, the
// fractured (no-v2-link) layout must fail, and the current build must pass.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const GATE = fileURLToPath(new URL("../../scripts/check-dist-closure.mjs", import.meta.url));
const REPO = fileURLToPath(new URL("../..", import.meta.url));

function runGate(args: string[]): { status: number | null; out: string } {
  const proc = spawnSync(process.execPath, [GATE, ...args], { cwd: REPO, encoding: "utf8" });
  return { status: proc.status, out: `${proc.stdout}${proc.stderr}` };
}

/** Minimal fixture dist: v2/<name>.js importing a new `../` target. */
function fixtureDist(v2Name: string, v2Source: string, rootFiles: Record<string, string>): string {
  const dist = mkdtempSync(join(tmpdir(), "dispatch-jkl-"));
  mkdirSync(join(dist, "v2"), { recursive: true });
  writeFileSync(join(dist, "v2", v2Name), v2Source);
  for (const [rel, source] of Object.entries(rootFiles)) {
    writeFileSync(join(dist, rel), source);
  }
  return dist;
}

describe("dispatch-jkl derived closure cross-check", () => {
  it("synthetic added-import fails loudly: derived file the list does not know", () => {
    const dist = fixtureDist(
      "alpha.js",
      `import "../newdep.js";\nconsole.log("alpha");\n`,
      { "newdep.js": `export const x = 1;\n` },
    );
    const result = runGate(["--dist", dist]);
    assert.equal(result.status, 1);
    assert.match(result.out, /DIVERGENCE/);
    assert.match(result.out, /newdep\.js/);
    assert.match(result.out, /derived but not listed/);
  });

  it("reverse divergence fails too: listed files the derivation never reaches", () => {
    const dist = fixtureDist(
      "only.js",
      `import "../pi-bootstrap.js";\nconsole.log("only");\n`,
      { "pi-bootstrap.js": `export const y = 2;\n` },
    );
    const result = runGate(["--dist", dist]);
    assert.equal(result.status, 1);
    assert.match(result.out, /DIVERGENCE/);
    assert.match(result.out, /listed but not derived/);
  });
});

describe("dispatch-jkl deployed resolve-check", () => {
  it("fractured layout (no deps/v2 link) fails: prompt.js -> missing v2/skills.js", () => {
    const result = runGate(["--dist", join(REPO, "dist"), "--no-v2-link"]);
    assert.equal(result.status, 1);
    assert.match(result.out, /does not resolve/);
    assert.match(result.out, /prompt\.js/);
    assert.match(result.out, /v2\/skills\.js/);
  });

  it("current build passes both: derived closure equals the list, deployed layout resolves", () => {
    const result = runGate(["--dist", join(REPO, "dist")]);
    assert.equal(result.status, 0);
    assert.match(result.out, /dist closure complete \(10 files\)/);
    assert.match(result.out, /deployed layout resolves/);
  });
});
