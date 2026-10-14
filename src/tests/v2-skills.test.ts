// Phase-3 battery: the skills layer (F8 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: skills) +
// docs/features/prose-skills.md F8-PS-01 … F8-PS-13. Pi-era src/ is
// untouched. No I/O, no license fetch, no skill bodies: roster names,
// gates, budgets, and records only.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ANY_SEAT_SKILLS,
  DISPATCHER_SKILLS,
  EXPERT_SKILLS,
  HUMAN_ONLY_STEPS,
  LICENSE_EXCEPTIONS,
  LICENSE_GATED_FAMILY,
  PROMPT_HARD_CAP_TOKENS,
  PROMPT_TARGET_TOKENS,
  RESERVED_ROSTER_NAMES,
  SEEKER_SKILLS,
  WRITER_SKILLS,
  admitRosterSkill,
  admitUserSkill,
  assertInsideArtifact,
  assertNoAutoFetch,
  assertPermissionsInvariant,
  assertPromptCoreBudget,
  assertRequiredLoaded,
  canonicalSkillName,
  checkPromptCoreBudget,
  checkSkillClaims,
  permissionsAfterSkillLoad,
  resolveProseInvocation,
  resolveStillOver,
  rosterFor,
  seatSkillMetadata,
  trimToCap,
} from "../v2/skills.js";

describe("ROSTER F8-PS-01: per-seat names only, canonical equivalence", () => {
  it("dispatcher carries exactly its five roster names", () => {
    assert.deepEqual([...DISPATCHER_SKILLS], [
      "grilling",
      "to-tickets",
      "to-questionnaire",
      "wayfinder",
      "verification-planning",
    ]);
    assert.deepEqual([...rosterFor("dispatcher")], [...DISPATCHER_SKILLS]);
  });

  it("writer carries exactly its eight roster names", () => {
    assert.equal(WRITER_SKILLS.length, 8);
    assert.ok(WRITER_SKILLS.includes("tdd"));
    assert.ok(WRITER_SKILLS.includes("bmad-build-auto"));
    assert.deepEqual([...rosterFor("writer")], [...WRITER_SKILLS]);
  });

  it("seeker and expert carry their roster names", () => {
    assert.deepEqual([...SEEKER_SKILLS], ["source-grounding", "deep-recon", "web-retrieval"]);
    assert.deepEqual([...EXPERT_SKILLS], ["code-review", "doubt-driven-development"]);
  });

  it("verify-before-claim rides any seat; wizard stays human-only", () => {
    assert.deepEqual([...ANY_SEAT_SKILLS], ["verify-before-claim"]);
    assert.deepEqual([...HUMAN_ONLY_STEPS], ["wizard"]);
    assert.ok(!rosterFor("dispatcher").includes("wizard"));
  });

  it("deep-recon is canonical; bmad-deep-recon is the same skill", () => {
    assert.equal(canonicalSkillName("bmad-deep-recon"), "deep-recon");
    assert.equal(canonicalSkillName("deep-recon"), "deep-recon");
  });
});

describe("LICENSE F8-PS-01: gated family, rewrites, exceptions", () => {
  it("pass ships the sourced text with the verdict recorded", () => {
    const decision = admitRosterSkill("grilling", "pass");
    assert.equal(decision.mode, "original");
    assert.match(decision.disclosure, /F6Q4/);
  });

  it("fail and pending ship only as rewrites from scratch", () => {
    for (const verdict of ["fail", "pending"] as const) {
      const decision = admitRosterSkill("wayfinder", verdict);
      assert.equal(decision.mode, "rewrite");
      assert.match(decision.disclosure, /no copied text/);
    }
  });

  it("non-gated skills admit outside the family gate", () => {
    assert.equal(admitRosterSkill("tdd", "pending").mode, "original");
  });

  it("unconditional MIT exceptions stand on record", () => {
    assert.ok(LICENSE_EXCEPTIONS.includes("obra/superpowers"));
    assert.ok(LICENSE_EXCEPTIONS.includes("addyosmani/agent-skills@0.6.8"));
    assert.equal(LICENSE_GATED_FAMILY.length, 6);
  });
});

describe("BUDGET F8-PS-02/09: 500 target, 1000 hard cap on the core only", () => {
  it("pins the 500-target / 1000-hard-cap pair", () => {
    assert.equal(PROMPT_TARGET_TOKENS, 500);
    assert.equal(PROMPT_HARD_CAP_TOKENS, 1000);
  });

  it("within target passes silent; over target discloses; over cap refuses", () => {
    assert.equal(checkPromptCoreBudget(400).status, "within-target");
    assert.equal(checkPromptCoreBudget(400).disclosure, null);
    const over = checkPromptCoreBudget(700);
    assert.equal(over.status, "over-target");
    assert.match(over.disclosure as string, /target/);
    assert.equal(checkPromptCoreBudget(1200).status, "refused");
  });

  it("build never assembles an over-cap core", () => {
    assert.doesNotThrow(() => assertPromptCoreBudget(1000));
    assert.throws(() => assertPromptCoreBudget(1001), /never assemble/);
  });
});

describe("BREACH F8-PS-03/04: trim order, required exempt, park-or-escalate", () => {
  it("trims non-required bodies first, then evidence, never silent", () => {
    const result = trimToCap(900, [
      { id: "extra-body", kind: "non-required-body", tokens: 200 },
      { id: "evidence", kind: "optional-evidence", tokens: 50 },
      { id: "required-body", kind: "required-body", tokens: 40 },
    ]);
    assert.ok(result.trimmed.map((i) => i.id).includes("extra-body"));
    assert.ok(result.kept.map((i) => i.id).includes("required-body"));
    assert.match(result.disclosure, /priority order/);
  });

  it("required bodies are exempt from trim", () => {
    const result = trimToCap(960, [{ id: "req", kind: "required-body", tokens: 30 }]);
    assert.equal(result.trimmed.length, 0);
    assert.equal(result.kept.length, 1);
  });

  it("still-over escalates when attended, parks under F3-SD-04a when not", () => {
    assert.equal(resolveStillOver(true).action, "escalate");
    const parked = resolveStillOver(false);
    assert.equal(parked.action, "park-f3-sd-04a");
    assert.match(parked.disclosure, /F3-SD-04a/);
  });

  it("required workflows load deterministically; extras allowed, drops refused", () => {
    assert.doesNotThrow(() => assertRequiredLoaded(["tdd"], ["tdd", "diagnosing-bugs"]));
    assert.throws(() => assertRequiredLoaded(["tdd"], ["diagnosing-bugs"]), /never dropped/);
  });
});

describe("LAZY F8-PS-05/06: filtered metadata, on-demand bodies, prose invocation", () => {
  it("metadata filters per seat plus the any-seat skill", () => {
    const names = seatSkillMetadata("seeker").map((m) => m.name);
    assert.ok(names.includes("deep-recon"));
    assert.ok(names.includes("verify-before-claim"));
    assert.ok(!names.includes("tdd"));
  });

  it("loading or skipping a skill never changes permissions", () => {
    const before = { allow: ["read"] };
    const after = permissionsAfterSkillLoad(before, true);
    assert.doesNotThrow(() => assertPermissionsInvariant(before, after));
    assert.throws(() => assertPermissionsInvariant(before, { allow: ["write"] }), /never changes permissions/);
  });

  it("single prose match selects; ambiguity asks, never a silent pick", () => {
    assert.deepEqual(resolveProseInvocation(["tdd"]), { selected: "tdd", askUser: false });
    const ambiguous = resolveProseInvocation(["tdd", "code-review"]);
    assert.equal(ambiguous.selected, null);
    assert.equal(ambiguous.askUser, true);
  });
});

describe("USER F8-PS-07/08: reserved names, no store, inside-artifact lifecycle", () => {
  it("colliding user skills refuse with disclosure; others admit user-managed", () => {
    assert.throws(() => admitUserSkill("tdd"), /roster names reserved/);
    assert.throws(() => admitUserSkill("bmad-deep-recon"), /roster names reserved/);
    const admitted = admitUserSkill("my-notes");
    assert.equal(admitted.admitted, true);
    assert.ok(RESERVED_ROSTER_NAMES.includes("wizard"));
  });

  it("auto-fetch and skill-store pulls refuse in v1", () => {
    assert.doesNotThrow(() => assertNoAutoFetch({ fetch: false, store: false }));
    assert.throws(() => assertNoAutoFetch({ fetch: true, store: false }), /no auto-fetch/);
    assert.throws(() => assertNoAutoFetch({ fetch: false, store: true }), /no auto-fetch|no skill store/);
  });

  it("skills ship inside the artifact; no separate channel", () => {
    assert.doesNotThrow(() => assertInsideArtifact("plugin-artifact"));
    assert.throws(() => assertInsideArtifact("separate-channel"), /INSIDE the plugin artifact/);
  });
});

describe("CLAIMS F8-PS-13: sourced facts pass, unsourced flag, procedure passes", () => {
  it("claim-bearing text without sources flags", () => {
    const flagged = checkSkillClaims({ assertsExternalFact: true, sourceLinks: [] });
    assert.equal(flagged.passed, false);
    assert.match(flagged.disclosure as string, /unsourced/);
  });

  it("sourced claims and procedure-only text pass", () => {
    assert.equal(checkSkillClaims({ assertsExternalFact: true, sourceLinks: ["https://example.com"] }).passed, true);
    assert.equal(checkSkillClaims({ assertsExternalFact: false, sourceLinks: [] }).passed, true);
  });
});
