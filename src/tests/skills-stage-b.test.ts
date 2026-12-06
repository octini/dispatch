// Stage B battery: the skill admission pipeline (F8-PS-01/04/05/07/08/09).
//
// Authority: docs/features/prose-skills.md F8-PS-01 (verdict fetch),
// F8-PS-04 (required schema), F8-PS-05 (lazy real-body load), F8-PS-07
// (user dir), F8-PS-08 (inside-artifact lifecycle), F8-PS-09 (exposure
// accounting; NO tooling chosen — the whitespace estimate stays).
// Decisions recorded in .tgo/dispatch-vml/progress.md (Stage B section):
// verdict table as code constant + skillLicenseVerdicts override; deploy-time
// skills/ → deps/skills/ copy (no build change); required schema all-false
// (the spec declares none); user-dir mirrors the roster layout, absent =
// DISABLED; unknown license family refuses fail-closed; user skills skip the
// roster license gate (user-licensed).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_EXPOSURE_BOUND,
  SKILL_INDEX,
  admitUserSkillDir,
  buildPromptCore,
  discoverArtifactRoot,
  estimateTokens_UNVERIFIED,
  loadRequiredSkillBodies,
  loadSkillBody,
  requiredSkillsFor,
} from "../prompt.js";
import {
  LICENSE_GATED_FAMILY,
  LICENSE_VERDICT_TABLE,
  RESERVED_ROSTER_NAMES,
  admitRosterSkill,
  admitRosterSkillByFamily,
  assertNoAutoFetch,
  assertPathInsideArtifact,
  assertPermissionsInvariant,
  assertRequiredLoaded,
  checkRequiredSuperset,
  isUserSkillsEnabled,
  licenseVerdictForFamily,
  normalizeLicenseFamily,
  parseSkillFrontMatter,
  requiredSkillsIn,
  resolveSkillBodyPath,
  trimToCap,
  userSkillsForSeat,
} from "../v2/skills.js";

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "dispatch-stage-b-"));
}

function writeSkill(root: string, name: string, frontMatter: string, body: string): void {
  const dir = join(root, "skills", name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), `---\n${frontMatter}\n---\n\n${body}\n`, "utf-8");
}

function writeUserSkill(root: string, name: string, frontMatter: string, body: string): void {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "SKILL.md"), `---\n${frontMatter}\n---\n\n${body}\n`, "utf-8");
}

const PASS_BODY = "Do the review in passes. First read the diff. Then note questions. Then publish the verdict.";
const CLAIM_BODY = "The service returns responses in 50ms.";

describe("LOADER F8-PS-05/08: real bodies from the artifact tree", () => {
  it("default discovery loads the real tdd prose body with exposure accounting", () => {
    const loaded = loadSkillBody("tdd");
    assert.equal(loaded.name, "tdd");
    assert.equal(loaded.budget, "exposure");
    assert.ok(loaded.body.length > 100, "expected the real body, not a stub");
    assert.ok(!loaded.body.includes("lazy body"), "the stub text is gone");
    assert.ok(!loaded.body.startsWith("---"), "front-matter is stripped: the body is prompt-ready");
    assert.equal(loaded.tokens, estimateTokens_UNVERIFIED(loaded.body));
    assert.equal(loaded.family, "obra/superpowers");
    assert.match(loaded.disclosure, /F8-PS-01/);
  });

  it("unknown roster names still refuse", () => {
    assert.throws(() => loadSkillBody("no-such-skill"), /unknown skill/);
  });

  it("separate-channel delivery refuses at load", () => {
    assert.throws(() => loadSkillBody("tdd", { channel: "separate-channel" }), /no separate skill channel/);
  });

  it("temp-dir artifact resolves artifact-relative (deployed-layout simulation)", () => {
    const root = tempDir();
    try {
      writeSkill(root, "tdd", "name: tdd\nfamily: obra/superpowers", "Follow the loop. Red, then green.");
      writeFileSync(join(root, "skills", "README.md"), "# skills\n", "utf-8");
      const loaded = loadSkillBody("tdd", { artifactRoot: root });
      assert.ok(loaded.body.includes("Red, then green"));
      // The dist dir is never the resolution base: a dispatch-dist-shaped
      // module dir with no skills/ sibling cannot serve bodies.
      const nested = join(root, "deps", "dispatch-dist", "v2");
      mkdirSync(nested, { recursive: true });
      const probe = join(nested, "probe.js");
      writeFileSync(probe, "export {};\n", "utf-8");
      assert.equal(discoverArtifactRoot(pathToFileURL(probe).href), root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("escaping paths refuse (inside-artifact enforcement live)", () => {
    const root = tempDir();
    try {
      assert.throws(
        () => assertPathInsideArtifact(root, join(root, "..", "evil", "SKILL.md")),
        /escapes the plugin artifact root/,
      );
      assert.throws(() => resolveSkillBodyPath(root, "../evil"), /not a safe path segment/);
      assert.throws(() => resolveSkillBodyPath(root, "a/b"), /not a safe path segment/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("loaded bodies charge the exposure ledger at load", () => {
    const loaded = loadSkillBody("tdd");
    const base = buildPromptCore({ seat: "writer", livingSpecPointer: "dispatch-spec rev stage-b" });
    assert.equal(base.refused, false);
    const withBody = buildPromptCore({
      seat: "writer",
      livingSpecPointer: "dispatch-spec rev stage-b",
      exposureBodies: [loaded.body],
      exposureBoundForTest: 100000,
    });
    assert.equal(withBody.refused, false);
    assert.equal(withBody.exposureTokens, base.exposureTokens + loaded.tokens);
  });

  it("bare skills/ dirs do not qualify; the README-marked tree does", () => {
    const root = tempDir();
    try {
      // Bare skills/ dir (no README.md): the sentinel does not adopt it.
      writeSkill(root, "tdd", "name: tdd\nfamily: obra/superpowers", "Follow the loop. Red, then green.");
      const nested = join(root, "deps", "dispatch-dist", "v2");
      mkdirSync(nested, { recursive: true });
      const probe = join(nested, "probe.js");
      writeFileSync(probe, "export {};\n", "utf-8");
      assert.throws(
        () => discoverArtifactRoot(pathToFileURL(probe).href),
        /skill artifact root not found/,
      );
      // Marking the tree identifiable adopts it.
      writeFileSync(join(root, "skills", "README.md"), "# skills\n", "utf-8");
      assert.equal(discoverArtifactRoot(pathToFileURL(probe).href), root);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("canonical skill names resolve (bmad-deep-recon → deep-recon)", () => {
    const loaded = loadSkillBody("bmad-deep-recon");
    assert.equal(loaded.name, "deep-recon");
    assert.ok(loaded.body.length > 50);
    assert.equal(loaded.tokens, estimateTokens_UNVERIFIED(loaded.body));
  });
});

describe("VERDICT F8-PS-01: the table fetch, the override, the fail-closed", () => {
  it("the table carries the four LIC families, all VERIFIED-PERMISSIVE", () => {
    for (const family of ["mattpocock/skills", "obra/superpowers", "BMAD-METHOD", "addyosmani/agent-skills"]) {
      assert.equal(LICENSE_VERDICT_TABLE[family]?.verdict, "VERIFIED-PERMISSIVE");
      assert.ok((LICENSE_VERDICT_TABLE[family]?.notice ?? "").length > 0);
    }
    assert.match(LICENSE_VERDICT_TABLE["mattpocock/skills"]?.notice ?? "", /LIC-01/);
    assert.match(LICENSE_VERDICT_TABLE["BMAD-METHOD"]?.notice ?? "", /LIC-02/);
  });

  it("family labels normalize past the parenthetical source suffix", () => {
    assert.equal(normalizeLicenseFamily("BMAD-METHOD (bmad-code-org/BMAD-METHOD)"), "BMAD-METHOD");
    assert.equal(licenseVerdictForFamily("BMAD-METHOD (bmad-code-org/BMAD-METHOD)"), "pass");
    assert.equal(licenseVerdictForFamily("mattpocock/skills"), "pass");
  });

  it("the config override resolves before the table (pending/fail take the rewrite path)", () => {
    const overrides = { "mattpocock/skills": "pending" as const };
    assert.equal(licenseVerdictForFamily("mattpocock/skills", overrides), "pending");
    const decision = admitRosterSkillByFamily("grilling", "mattpocock/skills", overrides);
    assert.equal(decision.admitted, true);
    assert.equal(decision.mode, "rewrite");
    // Absent the override the table stands.
    assert.equal(admitRosterSkillByFamily("grilling", "mattpocock/skills").mode, "original");
    assert.equal(admitRosterSkill("grilling", "pass").mode, "original");
  });

  it("gated family + pass ships source-adapted (P8-03); every gated name resolves", () => {
    for (const name of LICENSE_GATED_FAMILY) {
      // The verdict fetch admits every gated name…
      const decision = admitRosterSkillByFamily(name, "mattpocock/skills");
      assert.equal(decision.mode, "original");
      // …while seat-index bodies load real. wizard is human-only: never a
      // seat skill, so it stays out of the index (like the loader).
      if (name === "wizard") {
        assert.ok(!SKILL_INDEX.some((row) => row.name === "wizard"));
        assert.ok(existsSync(resolveSkillBodyPath(discoverArtifactRoot(), "wizard")));
      } else {
        const loaded = loadSkillBody(name);
        assert.equal(loaded.budget, "exposure");
        assert.ok(loaded.body.length > 50, `${name} body is real`);
      }
    }
  });

  it("unknown family refuses fail-closed (no silent admission)", () => {
    assert.equal(licenseVerdictForFamily("some-unknown-family"), null);
    assert.throws(
      () => admitRosterSkillByFamily("grilling", "some-unknown-family"),
      /fail-closed/,
    );
  });

  it("Dispatch-fresh bodies (no family field) admit without a gate", () => {
    const decision = admitRosterSkillByFamily("source-grounding", null);
    assert.equal(decision.admitted, true);
    assert.equal(decision.mode, "original");
    assert.match(decision.disclosure, /no license gate applies/);
    const loaded = loadSkillBody("source-grounding");
    assert.equal(loaded.family, null);
  });
});

describe("REQUIRED F8-PS-04: schema, deterministic load, never-drop, trim-exempt", () => {
  it("the schema exists on every row; the spec declares none required", () => {
    assert.equal(SKILL_INDEX.length, 19);
    for (const row of SKILL_INDEX) {
      assert.equal(typeof row.required, "boolean", `${row.name} misses the required declaration`);
    }
    assert.deepEqual(requiredSkillsIn(SKILL_INDEX), []);
    assert.deepEqual(requiredSkillsFor("dispatcher"), []);
    assert.deepEqual(requiredSkillsFor("writer"), []);
  });

  it("required rows load deterministically (never lazy)", () => {
    assert.deepEqual(loadRequiredSkillBodies("writer"), []);
    assert.deepEqual(loadRequiredSkillBodies("dispatcher"), []);
  });

  it("Dispatcher may add, never drops (superset enforcement)", () => {
    assert.deepEqual(checkRequiredSuperset(["tdd"], ["tdd", "grilling"]), []);
    assert.deepEqual(checkRequiredSuperset(["tdd"], ["grilling"]), ["tdd"]);
    assert.throws(() => assertRequiredLoaded(["tdd"], ["grilling"]), /refused to drop/);
    assert.doesNotThrow(() => assertRequiredLoaded(["tdd"], ["tdd", "grilling"]));
  });

  it("required bodies are trim-exempt (non-required trims first)", () => {
    const items = [
      { id: "req", kind: "required-body" as const, tokens: 100 },
      { id: "opt-a", kind: "non-required-body" as const, tokens: 600 },
      { id: "opt-b", kind: "non-required-body" as const, tokens: 600 },
    ];
    const trimmed = trimToCap(0, items);
    assert.ok(trimmed.kept.some((i) => i.id === "req"), "required body survives the trim");
    assert.ok(trimmed.trimmed.length > 0, "non-required bodies trim under pressure");
    assert.match(trimmed.disclosure, /required exempt/);
  });
});

describe("USER-DIR F8-PS-07: admission checks, disabled-absent", () => {
  it("absent dir disables user skills (no invented default)", () => {
    for (const dir of [undefined, "", "   "]) {
      const result = admitUserSkillDir(dir);
      assert.equal(result.enabled, false);
      assert.deepEqual(result.admitted, []);
      assert.match(result.disclosures.join(" "), /DISABLED/);
    }
    assert.equal(isUserSkillsEnabled(undefined), false);
    assert.equal(isUserSkillsEnabled({}), false);
    assert.equal(isUserSkillsEnabled({ userSkillsDir: "/tmp/skills" }), true);
  });

  it("roster-name collision refuses with disclosure", () => {
    const root = tempDir();
    try {
      const userDir = join(root, "user-skills");
      writeUserSkill(userDir, "tdd", "name: tdd\nseat: writer", PASS_BODY);
      const result = admitUserSkillDir(userDir);
      assert.equal(result.enabled, true);
      assert.deepEqual(result.admitted, []);
      assert.equal(result.refused.length, 1);
      assert.match(result.refused[0]?.reason ?? "", /reserved/);
      assert.ok((RESERVED_ROSTER_NAMES as readonly string[]).includes("tdd"));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("procedure-only user skill admits with exposure accounting + seat filtering", () => {
    const root = tempDir();
    try {
      const userDir = join(root, "user-skills");
      writeUserSkill(userDir, "my-review", "name: my-review\nseat: writer", PASS_BODY);
      writeUserSkill(userDir, "my-check", "name: my-check\nseat: any", PASS_BODY);
      const result = admitUserSkillDir(userDir);
      assert.equal(result.admitted.length, 2);
      assert.deepEqual(result.refused, []);
      for (const skill of result.admitted) {
        assert.equal(skill.tokens, estimateTokens_UNVERIFIED(skill.body));
        assert.match(skill.disclosure, /F8-PS-07/);
        assert.ok(!("grants" in skill) && !("permissions" in skill), "the record carries no authority surface");
      }
      const writer = admitUserSkillDir(userDir, { seat: "writer" });
      assert.equal(writer.admitted.length, 2);
      const seeker = admitUserSkillDir(userDir, { seat: "seeker" });
      assert.deepEqual(
        seeker.admitted.map((s) => s.name),
        ["my-check"],
      );
      assert.deepEqual(
        userSkillsForSeat("writer", result.admitted).map((s) => s.name).sort(),
        ["my-check", "my-review"],
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("unsourced-claim, bad-seat, and over-bound bodies refuse", () => {
    const root = tempDir();
    try {
      const userDir = join(root, "user-skills");
      writeUserSkill(userDir, "claimed", "name: claimed\nseat: writer", CLAIM_BODY);
      writeUserSkill(userDir, "lost", "name: lost\nseat: nowhere", PASS_BODY);
      const result = admitUserSkillDir(userDir);
      assert.equal(result.admitted.length, 0);
      assert.equal(result.refused.length, 2);
      assert.ok(result.refused.some((r) => /unsourced/.test(r.reason)), "the claim gate is live");
      assert.ok(result.refused.some((r) => /unknown seat/.test(r.reason)), "no invented default seat");
      const tiny = admitUserSkillDir(userDir, { exposureBound: 1 });
      void tiny;
      writeUserSkill(userDir, "big", "name: big\nseat: writer", `${PASS_BODY} ${"padding ".repeat(50)}`);
      const capped = admitUserSkillDir(userDir, { exposureBound: 5 });
      assert.ok(
        capped.refused.some((r) => r.name === "big" && /exposure bound/.test(r.reason)),
        "caps apply at admission",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("never-grants, no-auto-fetch, and user-licensed hold live", () => {
    const root = tempDir();
    try {
      const userDir = join(root, "user-skills");
      // Unknown family on user text: admitted anyway — the roster license
      // gate never runs on user skills (user-licensed, F8-PS-07).
      writeUserSkill(userDir, "mine", "name: mine\nseat: writer\nfamily: some-unknown-family", PASS_BODY);
      const result = admitUserSkillDir(userDir);
      assert.equal(result.admitted.length, 1);
      assert.doesNotThrow(() => assertPermissionsInvariant({ grants: "none" }, { grants: "none" }));
      assert.throws(() => assertNoAutoFetch({ fetch: true, store: false }), /no auto-fetch/);
      assert.throws(() => assertNoAutoFetch({ fetch: false, store: true }), /no auto-fetch/);
      assert.doesNotThrow(() => assertNoAutoFetch({ fetch: false, store: false }));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("STAGING F8-PS-08: build output + deploy consistency", () => {
  it("the package ships skills/ at the artifact root (staged, not a channel)", () => {
    const root = discoverArtifactRoot();
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8")) as { files?: string[] };
    assert.ok((pkg.files ?? []).includes("skills"), "package.json files ships the bodies");
    assert.equal(resolveSkillBodyPath(root, "tdd"), join(root, "skills", "tdd", "SKILL.md"));
    assert.ok(existsSync(resolveSkillBodyPath(root, "deep-recon")));
  });

  it("front-matter parses to metadata + prompt-ready body", () => {
    const root = discoverArtifactRoot();
    const raw = readFileSync(resolveSkillBodyPath(root, "tdd"), "utf-8");
    const parsed = parseSkillFrontMatter(raw);
    assert.equal(parsed.meta["name"], "tdd");
    assert.equal(parsed.meta["seat"], "writer");
    assert.equal(parsed.meta["family"], "obra/superpowers");
    assert.ok(parsed.body.length > 100);
  });
});

describe("TOOLING F8-PS-09: no tooling chosen", () => {
  it("the whitespace estimate stays the unit for build check and runtime accounting", () => {
    assert.equal(estimateTokens_UNVERIFIED("a  b\nc"), 3);
    assert.equal(estimateTokens_UNVERIFIED(""), 0);
    const root = discoverArtifactRoot();
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf-8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const allDeps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ];
    for (const dep of allDeps) {
      assert.ok(!/token|tiktoken|o200k/i.test(dep), `no tokenizer dependency: ${dep}`);
    }
  });
});
