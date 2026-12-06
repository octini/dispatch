# Skills (Stage A bodies landed)

The v1 seat skill roster per `docs/features/prose-skills.md` F8-PS-01 —
20 bodies under `skills/<name>/SKILL.md`, one per roster name:

- Dispatcher (5): grilling, to-tickets, to-questionnaire, wayfinder,
  verification-planning — source-adapted from mattpocock/skills (MIT,
  LIC-01 VERIFIED-PERMISSIVE; P8-03 path).
- Writer (8): tdd, diagnosing-bugs, receiving-code-review,
  api-and-interface-design, security-and-hardening, code-simplification,
  finishing-a-development-branch, bmad-build-auto (unattended adaptation).
- Seeker (3): source-grounding, deep-recon, web-retrieval.
- Expert (2): code-review, doubt-driven-development.
- Any seat (1): verify-before-claim.
- Human-only (1): wizard — source-adapted from mattpocock/skills (MIT,
  LIC-01 VERIFIED-PERMISSIVE; P8-03 path).

`deep-recon` is the canonical roster name; `bmad-deep-recon` is the
source-family label for the same skill — one skill, not two.

Front-matter carries name, description, seat, and provenance metadata.
The prose body of each file passes `gateSkillTextAdmission`
(`src/v2/skills.ts`, F8-PS-13).

Stage B pipeline (F8-PS-01/04/05/07/08/09): `loadSkillBody`
(`src/prompt.ts`) reads these files from the artifact's `skills/` tree
(resolved from the artifact root, enforced inside it, exposure-counted at
load); the license verdicts resolve from `LICENSE_VERDICT_TABLE`
(`src/v2/skills.ts`, PIN-RECORD section 2) with the `skillLicenseVerdicts`
plugin override; the required schema rides `SKILL_INDEX.required`
(all false — the spec declares none); user skills admit via
`admitUserSkillDir` (absent dir = DISABLED). Deploy copies this tree to
`deps/skills/` (LIVE-INSTALL Deploy, Target 3, F6-PD-04 whole-artifact
parity) — no separate skill channel.
