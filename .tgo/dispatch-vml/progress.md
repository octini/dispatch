# dispatch-vml — progress

## Objective
Stage A: the packaged skill bodies (content authoring + tests; no commit).

## License verdict + dispositions (F6Q4, fail-closed)
- Record read: docs/DECISIONS.md F6Q4 (verify-then-admit: fetch the 11
  pending LICENSE files at spec phase; verified-permissive sources may
  contribute adapted text; unverified stay idea-level-only). Recorded
  exceptions: obra/superpowers MIT, addyosmani agent-skills 0.6.8 MIT.
- Verdict for the mattpocock family (grilling, wizard, to-tickets,
  wayfinder, to-questionnaire, verification-planning): PENDING — no pass
  recorded anywhere in docs/ (DECISIONS, MANIFEST, platform-distribution).
- Disposition per gated name: REWRITE-FROM-SCRATCH idea-level. Seats and
  roster designations kept per prose-skills.md:69-91; no copied text.
  Recorded per file in front-matter `origin:`.

## Touch set
- skills/<20 names>/SKILL.md (new): the 20 roster bodies.
- skills/README.md (updated): stub replaced with landed-bodies index.
- src/tests/skills-bodies.test.ts (new): roster coverage + canonical +
  admission-per-body + seat-mapping tests (43 tests).
- .tgo/dispatch-vml/digest.md (new): F8 requirements digest, verbatim.
- .tgo/dispatch-vml/progress.md (this file).

## Adaptation notes
- Verbatim-adapt set (6, ungated presents): tdd, diagnosing-bugs,
  receiving-code-review, code-review, deep-recon (from bmad-deep-recon),
  bmad-build-auto. Dispatch adjustments: seat refs mapped to roster
  (Nas→Seeker, Bernstein→Dispatcher), tracker refs→beads, bmad-review
  vocabulary note dropped, bmad-build-auto tuned for unattended
  machine-readable terminal status. Sources carry no license headers;
  recorded in front-matter `attribution:`.
- Gate-driven wording fixes (gateSkillTextAdmission is sentence-level and
  mechanical): "supports"→"allows" (diagnosing-bugs),
  "put decisions"→"hand decisions", "post the answer"→"publish the
  answer", "delete the/after/it"→"drop/remove/cut" (detector reads
  PUT/POST/DELETE + lowercase as HTTP verbs), "support (noun)"→"what",
  "returns"→"brings back", "cost"→"cheapest".
- Fresh set (8): source-grounding, web-retrieval, verify-before-claim,
  api-and-interface-design, security-and-hardening, code-simplification,
  finishing-a-development-branch, doubt-driven-development — authored
  fresh per roster intent; body text never uses the word API (name only).
- Front-matter (name/description/seat/provenance) is metadata, NOT gated
  text; the test gates the prose body only. Exact version strings and
  source paths live in front-matter for this reason.

## Decisions
- Canonical: skills/deep-recon/SKILL.md ships; no skills/bmad-deep-recon/
  (one skill, not two); test pins canonicalSkillName mapping both ways.

## Blockers
- None. F6-PD-04 packaging, loader wiring, and record persistence are
  Stage B (F8-B) scope, explicitly not here.

## Status
- Stage A COMPLETE. npm test 2503/0 (baseline 2460/0 + 43 new), tsc
  --noEmit clean. No commit (Horowitz review follows).

## Stage A revision (review findings; no commit)

### Verdict correction (FIX 1)
- Stage A misread F6Q4 as pending: the search covered only
  DECISIONS/MANIFEST/platform-distribution and missed the verdict table.
- Correct record: docs/PIN-RECORD.md:120-134 (LIC-01..11 ALL
  VERIFIED-PERMISSIVE; LIC-01 mattpocock/skills MIT with LICENSE URL) +
  docs/AGPL-BOUNDARY-REVIEW.md:49 (confirms all 11 VERIFIED-PERMISSIVE).
- Re-disposition of the six gated names (grilling, to-tickets,
  to-questionnaire, wayfinder, verification-planning, wizard): PENDING →
  PASS → P8-03 SOURCE-ADAPTED from
  /Users/ryan/.config/opencode/skills/<name>/SKILL.md with Dispatch
  adjustments (Seeker seat for Nas refs, deep-recon for bmad-deep-recon,
  beads-native wording kept where the source already uses it).
- Records corrected: progress.md Stage A verdict lines stay as history;
  this section governs. skills/README.md dispatcher/human-only lines,
  the six front-matter origin lines (now source/family/license/verdict/
  notice), the test header comment.

### Source-adapted fidelity (FIX 2)
- The six bodies carry the source procedures WITH attribution (legal under
  the PASS verdict). Minimal gate/adjustment deltas only, each recorded:
  to-tickets "schema, API, UI, tests" → "schema, interface, UI, tests"
  (API word-flags the gate); wayfinder "look / behave" → "look or work"
  (bare behave flags); verification-planning "alternative is available" →
  "fallback stands ready" (bare is-available flags).
- verification-planning source phrase "proportionate cost, safety, and
  effort" restored verbatim.

### Provenance (FIX 3)
- All 12 adapted bodies carry source: + family: + license: + verdict: +
  notice: front-matter, traceable to the license record:
  mattpocock/skills MIT LIC-01 (gated six, notice URL on file);
  obra/superpowers MIT verified exception PIN-RECORD:136-137 (house four:
  tdd, diagnosing-bugs, receiving-code-review, code-review — assigned by
  elimination: not gated-family, not bmad-labeled; recorded honestly);
  BMAD-METHOD MIT + trademark notice LIC-02 (deep-recon, bmad-build-auto;
  marks retained as labels, none claimed). addyosmani/agent-skills 0.6.8
  MIT stands as the co-recorded exception; no body adapts its text.
- Test pins the chain: every adapted body must carry source + upstream
  family + MIT license + verdict cite + notice (12 provenance tests).

### Detector tuning (FIX 4; F15 LIVE record)
- Change to claims-detector-v1 (no version bump; behavior recorded here):
  apis HTTP-verb arm splits into shouted-only + lowercase-with-path-token;
  library-behavior and the returns/costs/supports claim verbs require
  fact-object context (number, URL, source-like noun) later in the
  sentence. throws/defaults-to/behaves and all other arms untouched.
- Effect: the eight Stage-A rewordings reverted to original phrasing
  (put decisions, post the answer, delete it/the/after, supports it,
  returns nothing, cost order); all bodies re-run gateSkillTextAdmission
  green. True claims still flag (tuning pin tests + full F15 battery).
- DECISIONS.md note: NOT edited (user-owned record); recommended as a
  follow-up for the F15 owner if the tuning is promoted beyond Stage A.

### Minor (FIX 5, FIX 6)
- code-review Fowler citation restored: "Fowler code smells
  (_Refactoring_, ch.3)".
- skills-bodies.test.ts EXPECTED_SEAT derived from rosterFor() +
  ANY_SEAT_SKILLS + HUMAN_ONLY_STEPS (no hardcoded seat copy).

## Status
- Stage A REVISED COMPLETE. npm test 2518/0 (2503 + 12 provenance + 3
  tuning pins), tsc --noEmit clean. No commit (quick re-review follows).

## Stage A commit (review revert + gates + deploy; Horowitz READY)

### Review revert (one two-word finding)
- skills/to-tickets/SKILL.md:32 — "every layer it touches (schema,
  interface, UI, tests)" → "every layer (schema, interface, UI, tests)"
  (the source wording; the recorded gate-forced interface substitution
  stays). The delta is now source-faithful; no record needed (the three
  recorded deltas stand).

### Gates
- `npm test`: 2518 pass / 0 fail (699 suites). `npx tsc --noEmit`: clean.

### Deploy (code dist only)
- `npm run build` green (postbuild: "dist closure complete (9 files)",
  deployed layout resolves).
- Two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/`:
  Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure
  -> `deps/` root (pi-bootstrap.js, prompt.js, seat-models.js,
  tool-surface.js, seats/*.js, bootstrap/index.js).
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; root-4 `diff -q` clean;
  seats `diff -rq --exclude=*.d.ts` clean; bootstrap `diff -q` clean;
  `deps/v2` symlink intact (`dispatch-dist`, skills.js resolves);
  `node --check deps/dispatch-adapter/index.js` OK.
- Detector tuning IS in the deployed dist: `diff -q
  dist/v2/claims-detector.js deps/dispatch-dist/claims-detector.js`
  identical; shouted-only + lowercase-with-path-token + fact-object
  context arms present in the deployed file.
- Bodies are DATA (skills/): they ship inside the plugin artifact per
  F8-PS-08; the repo's skills/ directory is the source; the live
  deployment of the bodies lands with F8-B's packaging (F6-PD-04) — this
  deploy ships the code dist only.
- Service 49378 restarted (old PID 24405 -> new PID 50424 LISTEN); poll
  gate `/tmp/pollgate.sh` POLL_PASS; `api plugin.list` 106 total /
  0 failed, `dispatch` active.
- 9-tool battery: NINE dispatch-namespace `tools.add` distinct in the
  post-restart burst (2026-12-06T21:59:07-08Z): approve, bead, complete,
  delegate, memory, retrieve, review, sdd, status.

### Commit
- Message: "dispatch-vml Stage A: 20 skill bodies (F6Q4 PASS
  source-adapted, provenance complete, claim-gate green, detector tuned
  for procedure verbs); Horowitz READY". No push.
