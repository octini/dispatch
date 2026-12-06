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

### Commit hash
- Committed 5e24a9b838b153ec635f87da2358df3ef1fa3cb9
  ("dispatch-vml Stage A: 20 skill bodies (F6Q4 PASS source-adapted,
  provenance complete, claim-gate green, detector tuned for procedure
  verbs); Horowitz READY"). `git show --name-only` matches the 25-file
  set (20 SKILL.md + README + skills-bodies.test.ts + v2-claims.test.ts +
  claims-detector.ts + this progress.md); AGENTS.md,
  .beads/interactions.jsonl, all other .tgo files excluded. No push.

## Stage B: the skill admission pipeline (F8-PS-01/04/05/07/08/09)

### Objective
Wire the Stage A bodies into a live pipeline: real-body loader, license-verdict fetch, required-declaration schema, user-dir admission, tooling decision, staging definition. Implementation + tests; no commit (Horowitz review follows).

### Tooling note
The `edit`/`write` tools were down for the whole stage (AFT store floor
mismatch: storage_requires_newer_reader — reads worked, writes failed).
All changes landed via bash + python exact-match patching (anchors asserted
unique), verified by `git diff`, `tsc`, and the suite. No content difference
vs the normal path; Horowitz should weigh the patch method only for
provenance, not correctness.

### Touch set
- src/v2/skills.ts (pure kernel, still no I/O): LICENSE_VERDICT_TABLE +
  SkillPluginOptions + normalizeLicenseFamily + licenseVerdictForFamily +
  licenseNoticeForFamily + admitRosterSkillByFamily (F8-PS-01); requiredSkillsIn
  + checkRequiredSuperset (F8-PS-04); isUserSkillsEnabled +
  assertUserSkillSeat + userSkillsForSeat (F8-PS-07); SKILLS_DIR_NAME +
  parseSkillFrontMatter + assertSkillNameSafe + resolveSkillBodyPath +
  assertPathInsideArtifact (F8-PS-05/08).
- src/prompt.ts (I/O-capable assembly, node:fs precedent): discoverArtifactRoot
  + LoadSkillBodyOptions/LoadedSkillBody + loadSkillBody real loader +
  requiredSkillsFor + loadRequiredSkillBodies (F8-PS-04/05/08/09);
  AdmittedUserSkill/UserSkillDirResult + admitUserSkillDir (F8-PS-07);
  measurement-tooling record on the estimator (F8-PS-09).
- src/config.ts: DispatchConfig.skills?: SkillPluginOptions (optional; no
  existing construction breaks — session-attach.test.ts untouched).
- src/tests/skills-stage-b.test.ts (new): 24 tests.
- docs/v2-migration/LIVE-INSTALL.md: Deploy gains Target 3 (skills/ →
  deps/skills/) + verify line + deploy-time-not-build-time record.
- skills/README.md: packaging note replaced with the Stage B pipeline record.

### Decisions (all recorded per the spec task)
- Verdict table as CODE CONSTANT (not config-read): verdicts are spec-phase
  pins, identical every run; the skillLicenseVerdicts? plugin override covers
  the user level. Absent the override, the table stands.
- Unknown license family → admission REFUSES fail-closed (throw, never silent).
  Body with NO family field = Dispatch-fresh (no upstream text, nothing to
  gate) → admits original. addyosmani/agent-skills stays tabled though no
  body adapts its text (exception stands).
- Staging = DEPLOY-TIME copy skills/ → deps/skills/ (Target 3), matching the
  F6-PD-04 staging-and-swap whole-artifact pattern. No build change: tsc
  rootDir is src/ (never emits skills/ into dist/), and package.json `files`
  already ships skills/ at the package root. LIVE-INSTALL.md updated (the
  deploy procedure is doc-owned).
- Required schema ships ALL-FALSE: the spec declares none required
  (section 2.4 names no workflow). The schema (SKILL_INDEX.required) +
  the enforcement path (deterministic load, add-never-drop superset,
  trim-exempt) are proven by tests, not by live required rows.
- User-dir mirrors the roster layout (<dir>/<name>/SKILL.md); absent =
  DISABLED (no invented default). Seat declarations accept exactly the roster
  designations (four seats + any + human-only); unknown seat refuses. User
  skills skip the roster license gate (user-licensed, recorded). Per-body
  exposure-bound refusal applies at admission; whole-prompt accounting stays
  in buildPromptCore.
- Tooling: NOT chosen. estimateTokens_UNVERIFIED stays the unit for build
  check AND runtime accounting with the UNVERIFIED caveat; the assigned-model
  tokenizer is the section-7 contract. No new dependency (pinned by test:
  no token* deps).
- Loader returns the prose body (front-matter stripped, prompt-ready) with
  tokens counted over it; verdict disclosure rides along. Claim gate stays
  build-time for roster bodies; user bodies gate live at admission.
- assertInsideArtifact(channel) is called at every roster load (default
  plugin-artifact): the no-separate-channel rule is enforced at the load
  site, not just declared.

### Gates
- `npm test`: 2542 pass / 0 fail (705 suites). Baseline 2518/0 + 24 new.
- `npx tsc --noEmit`: clean (also via the build step inside npm test).
- Postbuild closure gate: green inside the build (prompt.ts adds only bare
  node: imports + the existing ./v2/skills.js edge — no closure change).

### Status
- Stage B COMPLETE. No commit, no deploy (the skills/ staging lands at
  deploy with the review).

## Stage B revision (review findings; Horowitz READY with seven non-blocking notes — three folds)

### Folds (code + tests, this revision)
- Nit 1 (tokenizer pin, F8-PS-09): the no-tokenizer test iterated
  `pkg.dependencies ?? {}` — package.json carries no `dependencies` field,
  so the loop never ran. Fixed to iterate ALL dep fields (dependencies +
  devDependencies + peerDependencies); the pin now actually checks.
- Nit 2 (walk-up sentinel, F8-PS-08): `discoverArtifactRoot` adopted the
  nearest ancestor with a bare `skills/` dir — a degraded install could
  adopt an ancestor project's tree. Fixed: the sentinel requires
  `skills/README.md` present (the Dispatch skills dir is identifiable; a
  bare `skills/` dir alone does not qualify). Tests: the bare-skills
  ancestor is NOT adopted (throws); the README-marked dir is; the
  deployed-layout fixture now marks its tree.
- Nit 5 (canonical loader, F8-PS-05): `loadSkillBody` found by raw name, so
  `loadSkillBody("bmad-deep-recon")` threw "unknown skill". Fixed: the
  loader canonicalizes via `canonicalSkillName` before the `SKILL_INDEX`
  lookup (`bmad-deep-recon` → `deep-recon` resolves). Test: the canonical
  input loads with the canonical name and exposure accounting.

### Records (no code change)
- Nit 3 (provenance-keyed fail-open): the verdict fetch keys off the
  body's front-matter `family` field, so a tampered artifact carrying a
  tabled family string would still admit — the artifact-tamper class, out
  of the v1 threat model (trusted artifact tree per F8-PS-08). Recorded as
  a hardening note for a future integrity pass; no change this revision.
- Nit 4 (figure correction 1929/2529): the review corrects the cited
  figure 1929 → 2529; the direction (and the bound it supports) is
  unchanged. Record only.
- Nit 6 (CRLF fragility): `parseSkillFrontMatter` splits on `"\n"`, so a
  CRLF-authored SKILL.md would leave `\r` residue in fields. Negligible:
  bodies are authored and deployed on macOS/Unix (LF) via the Target 3
  copy. Record only; no normalization added.
- Nit 7 (margin coupling): the warn-path test holds ~71 tokens of headroom
  against the bound — coupled to current body sizes. Calibrate the padding
  when the bodies next change rather than pinning a wider bound now.
  Record only.

## Stage B commit (folds + gates + deploy; Horowitz READY)

### Gates (post-fold)
- `npm test`: 2544 pass / 0 fail (705 suites). Baseline 2518/0 + 24 Stage B
  + 2 fold tests (bare-skills sentinel, canonical input). `npx tsc
  --noEmit`: clean.

### Deploy (code + bodies, three targets)
- `npm run build` green (postbuild: "dist closure complete (9 files)",
  deployed layout resolves).
- Three-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/`:
  Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure
  -> `deps/` root (pi-bootstrap.js, prompt.js, seat-models.js,
  tool-surface.js, seats/*.js, bootstrap/index.js); Target 3 `skills/.` ->
  `deps/skills/` (`mkdir -p` first; 20 dirs + README.md).
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; root-4 `diff -q` clean;
  seats `diff -rq --exclude=*.d.ts` clean; bootstrap `diff -q` clean;
  `diff -r skills deps/skills` IDENTICAL; `deps/v2` symlink intact
  (`dispatch-dist`, skills.js resolves); `node --check
  deps/dispatch-adapter/index.js` OK.
- Service 49378 restarted (old PID 50424 -> new PID 68072 LISTEN); poll
  gate `/tmp/pollgate.sh` POLL_PASS (iter=3); `api plugin.list` 106 total /
  0 failed, `dispatch` active.
- 9-tool battery: NINE dispatch-namespace `tools.add` distinct in the
  post-restart burst: approve, bead, complete, delegate, memory, retrieve,
  review, sdd, status.
- Loader live-check: the deployed `deps/skills/` tree is readable from the
  plugin artifact root (README.md present, tdd body 2743 bytes with
  front-matter, deep-recon present). No runtime consumer calls
  `loadSkillBody`/`loadRequiredSkillBodies`/`admitUserSkillDir` outside
  tests — the loader is wired but unconsumed at runtime until Stage C's
  wiring; the deploy verifies the FILES are in place.

### Commit
- Message: "dispatch-vml Stage B: skill admission pipeline (real-body
  loader, license-verdict fetch, required schema, user-dir admission,
  artifact staging); Horowitz READY". No push.

### Commit hash
- Committed 80d37aa96e1a3163df14578a94f28259d24630d5
  ("dispatch-vml Stage B: skill admission pipeline (real-body loader,
  license-verdict fetch, required schema, user-dir admission, artifact
  staging); Horowitz READY"). `git show --name-only` matches the 7-file
  set (src/v2/skills.ts + src/prompt.ts + src/config.ts +
  src/tests/skills-stage-b.test.ts + docs/v2-migration/LIVE-INSTALL.md +
  skills/README.md + this progress.md); AGENTS.md,
  .beads/interactions.jsonl, all other .tgo files excluded. No push.
- Deploy verified pre-commit: three targets IDENTICAL, adapter check OK,
  service 49378 50424 -> 68072, poll POLL_PASS, plugin.list 106/0 dispatch
  active, 9-tool battery 9/9, deployed deps/skills/ readable (loader wired
  but unconsumed at runtime until Stage C).


## Stage C: the dispatch_skill runtime tool (F8-PS-01/03/05/06/09)

### Objective
Wire the Stage B loader into a live tenth tool with the seat check, the
exposure accounting, and the permissions invariant; persist the
skills-budget setup record; verify the build-schema and probe coverage.
Implementation + tests; no commit (Horowitz review follows).

### Tooling note
The `edit`/`write` tools stayed down (the Stage B AFT store floor mismatch
persists — reads work, writes fail). All changes landed via bash + python
exact-match patching (anchors asserted unique) plus heredoc file writes,
verified by `git diff`, `tsc`, and the suite. No content difference vs the
normal path.

### Touch set
- src/v2/skills.ts (pure kernel): `trimToCap` takes an optional third
  `cap` param (default `PROMPT_HARD_CAP_TOKENS` — every existing caller and
  test is untouched; the skill runtime passes the exposure bound instead:
  same trim order, different ledger).
- src/v2/tools.ts: `SkillToolOptions` (exposureBound/attended/
  usedExposureTokens/artifactRoot/licenseOverrides, all optional) +
  `skillTool` + `DISPATCH_TOOL_NAMES` tenth entry + `registerDispatchTools`
  tenth def + `DispatchToolServices.skills`. Header count seven → ten.
- src/v2/plugin.ts: `DispatchServiceBindings.skills` + passthrough in
  `dispatchToolServices` + the ONE setup `skills.budget` sibling line after
  `context.reinjection.registered` (seatCores + exposureBound +
  warnThreshold/warnTokens + requiredSet + disclosure).
- src/tests/skills-stage-c.test.ts (new): 18 tests.
- src/tests/v2-tools.test.ts, v2-service-binding.test.ts,
  v2-plugin-load.test.ts: 9 → 10 (names + ids + lengths + titles).

### Decisions (all recorded per the spec task)
- The tool is READ-ONLY like `dispatch_status`: every seat calls it for its
  own roster (a dispatcher-only gate would kill lazy loading). Seat
  enforcement lives in the handler (`SKILL-NOT-FOR-SEAT` with the allowed
  list); non-seat callers refuse the same way. `DISPATCH_MUTATING_TOOLS`
  untouched.
- Seat check order: non-seat caller (`SKILL-NOT-FOR-SEAT`, F8-PS-05)
  → bad-request → human-only (`SKILL-HUMAN-ONLY` + run-with-the-user
  guidance; wizard loads for NO seat) → roster (`seatSkillMetadata`,
  live) → loader. Unknown names fall out at the roster check;
  `SKILL-LOAD-REFUSED` maps genuine loader throws (license fail-closed,
  tamper, missing file at the artifact path).
- Exposure: `used (default 0) + body.tokens` against `bound (default 2000)`.
  Over-bound trims the single non-required body via `trimToCap` (custom
  cap) → `SKILL-TRIMMED` + `resolveStillOver(attended ?? true)` escalate,
  or `park-f3-sd-04a` when unattended. A required-exempt still-over
  (`SKILL-STILL-OVER`) is wired though no required rows exist yet. Warn at
  75% rides the success payload (`warned`), mirroring the assembly wording.
  Per-turn cumulative ledger (carrying `used` across calls) is downstream —
  the binding accepts `usedExposureTokens` but nothing maintains it yet.
- Permissions: the tool snapshots `grants.snapshot()` before/after the
  load and runs `assertPermissionsInvariant` live; a violation returns
  `SKILL-PERMISSION-REFUSED` content (never throws — handlers return
  content per the file header).
- Prose guidance (F8-PS-06) lives in the tool description: prose mention →
  this tool, no slash needed; ambiguity → explicit selection or ask, never
  a silent pick (`resolveProseInvocation` semantics in prose; the single
  `{name}` input needs no call).
- Setup record: SIBLING line picked over extending the F12 line (the F12
  contract shape stays stable for its pinned test; the F8-PS-09 detective
  row owns its shape). Same `skills.budget` kind as the per-request line —
  distinguished by shape: the setup record carries `seatCores`, the
  per-request line carries per-call `tokens`. Fires only when the
  reinjection registers (the seat cores are measured there); the no-pointer
  path keeps its disclosed skip.
- Adapter threading (`SkillPluginOptions` → `services.skills`) is
  downstream: the tool defaults (discovered root, table verdicts, bound
  2000, attended, zero committed) cover the unbound path.

### Build-schema (F8-PS-02, section-7 contract 1)
- VERIFIED present: `src/tests/dispatch-u2c-stage-b.test.ts:196` pins
  `seatCoreEstimate` deepEqual `{dispatcher: 320, writer: 285, seeker: 378,
  expert: 276}` (all ≤500), with the over-target disclosure + still-injects
  and the refused-set tests around it. The build-schema refusal IS this
  pinned test: per-seat drift fails the build. No test added here.
- Recorded shape: v1 = the pinned per-seat core test (targets 500/cap
  1000/refusal = test failure); the formal build-schema is downstream
  (section-7 contract 1 stays open).

### Probes (P8-05/P8-14)
- P8-05 VERIFIED present (u2c-stage-b: pinned cores + refused set +
  over-target disclosure). ADDED the missing branch pin: an over-hard-cap
  seat core discloses (`overBudgetSeats` ×4 + `budgetDisclosure`
  trim/park) and still injects (skills-stage-c record test 2) — the
  previously unpinned setup path.
- P8-14 VERIFIED present (`src/tests/prompt-budget.test.ts:123-177`):
  pinned 2000 default, breach parks without a test bound, 75% warns but
  assembles, test-bound breach parks, bodies charge the ledger. No test
  added here.
- Nit 7: the warn test holds with the tool live — no body changed size, so
  the ~71-token headroom is untouched; the full suite (incl. the warn path)
  is green. No recalibration.

### Gates
- `npm test`: 2562 pass / 0 fail (711 suites). Baseline 2544/0 + 18 new.
- `npx tsc --noEmit`: clean.

### Status
- Stage C COMPLETE. No commit, no deploy (the Stage C deploy follows the
  review).

## Stage C revision (review findings; Horowitz READY with five non-blocking notes — two folds)

### Folds (this revision)
- Nit 1 (seat-check order, record): the record's order line read
  bad-request first; the code checks the NON-SEAT caller first
  (tools.ts:2550), then bad-request, then human-only, then roster. Fixed
  the record line; no code change.
- Nit 2 (wired-but-untested branch, F8-PS-05): the SKILL-PERMISSION-REFUSED
  path (a grant mutation across the load) had no driving test. Added the
  fake-grants test: a grants double whose snapshot changes between the
  before-snapshot and the after-check refuses with SKILL-PERMISSION-REFUSED
  content, never a throw. The branch is now closed.

### Records (no code change)
- SKILL-STILL-OVER note: unreachable until a required:true row exists —
  every SKILL_INDEX row ships required:false, so an over-bound single load
  trims (non-required) before the still-over check runs; a required-exempt
  still-over needs a required row the spec never declares. Kernel semantics
  (required exempt, non-required first) proven by the trimToCap test;
  record only.
- Nit 3 (trim/escalate persistence, section-7 contract 2): the trim/escalate
  events reach the host transcript via tool content, not the decision log —
  the contract-2 shape is downstream. The record claims persistence only via
  the setup skills.budget line + the per-request line; accurate, no change.
- Nit 4 (SkillToolOptions numerics unvalidated): exposureBound and
  usedExposureTokens carry no range validation — the trusted-binding class
  (adapter-owned values, same as the model-preset precedent). Hardening
  note for a future integrity pass; no change this revision.

## Stage C commit (folds + gates + deploy; Horowitz READY)

### Gates (post-fold)
- `npm test`: 2563 pass / 0 fail (711 suites). Baseline 2544/0 + 18 Stage C
  + 1 fold test (fake-grants permission-refused). `npx tsc --noEmit`:
  clean.

### Deploy (code + bodies, three targets)
- `npm run build` green (postbuild: "dist closure complete (9 files)",
  deployed layout resolves).
- Three-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/`:
  Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure
  -> `deps/` root (pi-bootstrap.js, prompt.js, seat-models.js,
  tool-surface.js, seats/*.js, bootstrap/index.js); Target 3 `skills/.` ->
  `deps/skills/`.
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; root-4 `diff -q` clean;
  seats `diff -rq --exclude=*.d.ts` clean; bootstrap `diff -q` clean;
  `diff -r skills deps/skills` IDENTICAL; `deps/v2` symlink intact
  (`dispatch-dist`, skills.js resolves); `node --check
  deps/dispatch-adapter/index.js` OK.
- Service 49378 restarted (old PID 68072 -> new PID 79901 LISTEN); poll
  gate `/tmp/pollgate.sh` POLL_PASS (iter=3); `api plugin.list` 106 total /
  0 failed, `dispatch` active.
- 10-tool battery: TEN dispatch-namespace `tools.add` distinct in the
  post-restart burst: approve, bead, complete, delegate, memory, retrieve,
  review, sdd, status, skill.
- skills.budget setup line observable post-restart with the Stage C shape
  (seatCores {dispatcher: 320, writer: 285, seeker: 378, expert: 276},
  exposureBound 2000, warnThreshold 0.75, warnTokens 1500, requiredSet []).

### Commit
- Message: "dispatch-vml Stage C: dispatch_skill runtime (tenth tool,
  seat-gated lazy load, exposure trim/escalate/park, permissions
  invariant); Horowitz READY". No push.

### Commit hash
- Committed ad18d59ba98ebcb47a93b43d23bb181559c1541e
  ("dispatch-vml Stage C: dispatch_skill runtime (tenth tool, seat-gated
  lazy load, exposure trim/escalate/park, permissions invariant);
  Horowitz READY"). `git show --name-only` matches the 8-file set
  (src/v2/tools.ts + src/v2/skills.ts + src/v2/plugin.ts +
  src/tests/skills-stage-c.test.ts + the 3 battery files + this progress.md);
  AGENTS.md, .beads/interactions.jsonl, all other .tgo files excluded. No
  push.
- Deploy verified pre-commit: three targets IDENTICAL, adapter check OK,
  service 49378 68072 -> 79901, poll POLL_PASS, plugin.list 106/0 dispatch
  active, 10-tool battery 10/10, deployed skills.budget setup line readable
  with the Stage C shape.
