// Stage A battery: packaged skill bodies (F8-PS-01 roster + F8-PS-13 admission).
//
// Authority: docs/features/prose-skills.md F8-PS-01 (roster NAMES per seat)
// + F8-PS-13 (claim discipline) + docs/DECISIONS.md F6Q4 + docs/PIN-RECORD.md
// section 2 (LIC-01..11 ALL VERIFIED-PERMISSIVE; LIC-01 mattpocock/skills
// MIT). The six gated names ship SOURCE-ADAPTED (P8-03 path) with upstream
// attribution; the six ungated ship adapted under the recorded MIT
// exceptions/families; eight are authored fresh. Reads the packaged bodies
// under skills/<name>/SKILL.md. Front-matter is metadata (name,
// description, seat, provenance) and is NOT gated text; the gated text is
// the prose body after the front-matter.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ANY_SEAT_SKILLS,
  HUMAN_ONLY_STEPS,
  RESERVED_ROSTER_NAMES,
  canonicalSkillName,
  gateSkillTextAdmission,
  rosterFor,
} from "../v2/skills.js";

const SKILLS_DIR = fileURLToPath(new URL("../../skills/", import.meta.url));

// Derived from the roster kernel, not a hardcoded copy: the four seats via
// rosterFor plus the any-seat and human-only designations.
const EXPECTED_SEAT: Record<string, string> = {};
for (const name of [...rosterFor("dispatcher")]) EXPECTED_SEAT[name] = "dispatcher";
for (const name of [...rosterFor("writer")]) EXPECTED_SEAT[name] = "writer";
for (const name of [...rosterFor("seeker")]) EXPECTED_SEAT[name] = "seeker";
for (const name of [...rosterFor("expert")]) EXPECTED_SEAT[name] = "expert";
for (const name of [...ANY_SEAT_SKILLS]) EXPECTED_SEAT[name] = "any";
for (const name of [...HUMAN_ONLY_STEPS]) EXPECTED_SEAT[name] = "human-only";

const ROSTER = Object.keys(EXPECTED_SEAT);

const ADAPTED = [
  "grilling",
  "to-tickets",
  "to-questionnaire",
  "wayfinder",
  "verification-planning",
  "wizard",
  "tdd",
  "diagnosing-bugs",
  "receiving-code-review",
  "code-review",
  "deep-recon",
  "bmad-build-auto",
];

function readSkill(name: string): string {
  return readFileSync(`${SKILLS_DIR}${name}/SKILL.md`, "utf8");
}

function splitFrontMatter(text: string): { meta: string[]; body: string } {
  const lines = text.split("\n");
  assert.equal(lines[0], "---", "SKILL.md opens with front-matter");
  const end = lines.indexOf("---", 1);
  assert.ok(end > 0, "SKILL.md closes front-matter");
  return { meta: lines.slice(1, end), body: lines.slice(end + 1).join("\n") };
}

function frontMatterField(meta: string[], field: string): string {
  for (const line of meta) {
    const match = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
    if (match && match[1] === field) return (match[2] as string).trim();
  }
  return "";
}

describe("BODIES F8-PS-01: the 20 roster names ship in skills/", () => {
  it("all roster names present with SKILL.md", () => {
    assert.equal(ROSTER.length, 20);
    for (const name of ROSTER) {
      assert.ok(
        existsSync(`${SKILLS_DIR}${name}/SKILL.md`),
        `missing body: skills/${name}/SKILL.md`,
      );
    }
  });

  it("every roster name stays reserved against user-skill collision", () => {
    for (const name of ROSTER) {
      assert.ok(
        (RESERVED_ROSTER_NAMES as readonly string[]).includes(name),
        `${name} missing from RESERVED_ROSTER_NAMES`,
      );
    }
  });

  it("deep-recon is canonical: one skill, family label maps to it", () => {
    assert.equal(canonicalSkillName("bmad-deep-recon"), "deep-recon");
    assert.equal(canonicalSkillName("deep-recon"), "deep-recon");
    assert.ok(existsSync(`${SKILLS_DIR}deep-recon/SKILL.md`));
    assert.ok(!existsSync(`${SKILLS_DIR}bmad-deep-recon/SKILL.md`));
  });
});

describe("BODIES F8-PS-13: every body passes the claim gate", () => {
  for (const name of ROSTER) {
    it(`${name} admits under gateSkillTextAdmission`, () => {
      const { body } = splitFrontMatter(readSkill(name));
      assert.ok(body.trim().length > 0, `${name} body is empty`);
      const verdict = gateSkillTextAdmission(body);
      assert.equal(
        verdict.admitted,
        true,
        `${name} refused: ${verdict.violations.join(" | ")}`,
      );
      assert.deepEqual([...verdict.violations], []);
    });
  }
});

describe("BODIES F8-PS-01: front-matter seat matches the roster table", () => {
  for (const name of ROSTER) {
    it(`${name} designates seat ${EXPECTED_SEAT[name] as string}`, () => {
      const { meta } = splitFrontMatter(readSkill(name));
      assert.equal(frontMatterField(meta, "name"), name);
      assert.equal(frontMatterField(meta, "seat"), EXPECTED_SEAT[name] as string);
    });
  }
});

describe("BODIES F8-PS-01: provenance traces to the license record", () => {
  for (const name of ADAPTED) {
    it(`${name} carries repo-relative provenance + upstream family + verified license`, () => {
      const raw = readSkill(name);
      const { meta } = splitFrontMatter(raw);
      const source = frontMatterField(meta, "source");
      const family = frontMatterField(meta, "family");
      const license = frontMatterField(meta, "license");
      const verdict = frontMatterField(meta, "verdict");
      const notice = frontMatterField(meta, "notice");
      assert.equal(source, "", `${name}: machine-local source: line must stay dropped (dispatch-92j review); provenance is repo-relative`);
      assert.ok(!raw.includes("/Users/"), `${name}: carries a machine-local path`);
      assert.ok(
        /mattpocock\/skills|obra\/superpowers|BMAD-METHOD/.test(family),
        `${name}: family must name the upstream (${family})`,
      );
      assert.match(license, /MIT/, `${name}: license must record MIT`);
      assert.match(verdict, /VERIFIED-PERMISSIVE|verified-MIT/, `${name}: verdict must cite the license record`);
      assert.ok(notice.length > 0, `${name}: missing notice:`);
    });
  }
});
