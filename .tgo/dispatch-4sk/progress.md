# dispatch-4sk — progress

## Stage A (data layer only; lifecycle gates are Stage B, verdict/acceptance wiring is Stage C)

### Objective
Implement the SDD data layer from `.tgo/dispatch-f3/digest.md`: record schemas
(Deviation/Park/Conflict/ImpactCheck/Acceptance), the four-dimension
materiality classifier, contest routing, the hash-pointer store, and a
snapshot-ready SddRegistry — plus tests. No lifecycle gates, no adapter
wiring, no commit.

### Touch set
- `.tgo/dispatch-f3/digest.md` (new; requirements digest, persisted verbatim)
- `src/v2/sdd.ts` (new; ~700 lines: classifier + 5 record schemas + validators +
  contest routing + SpecPointer store + SddRegistry with persist/restore)
- `src/tests/dispatch-4sk-sdd-stage-a.test.ts` (new; 41 tests, 9 suites)

### Decisions
- Classifier signature takes ONLY the four dimensions — no filename/detail
  parameter exists, so no blanket safe class can apply (F3-SD-04).
- `recordDeviation` accepts only `nonmaterial | material-or-uncertain` at
  record time; routing-only statuses arise exclusively via contest methods.
- Refusals are `{ ok: false, reason }` tags, never throws (restore throws on
  malformed snapshots, matching DelegationRegistry/CouncilRegistry pattern).
- Records stored frozen (nested arrays/maps copied + frozen); getters return
  the frozen evidence.
- Conflict resolution is supersession XOR askHuman; impact editorial items
  must carry the linked applicability assessment; acceptance has no
  clean-pass variant by construction (no verdict field; empty risks or
  exceptions refuse).
- Adjudicator typed as SeatId; only `expert` adjudicates — dispatcher (or
  any other seat) is refused and the status is held.
- User arbitration runs only after a contested adjudication and is terminal.
- `restore` validates-then-loads (fail-closed; current state untouched on
  throw); snapshot is a plain object and survives a JSON round-trip.

### Blockers
- None. Note: the `write`/`edit` tools were unavailable this session
  (AFT persistence backend version mismatch), so all files were written via
  bash heredocs; content is identical to spec.

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 1978 pass / 0 fail
  (baseline 1937/0; +41 new). No commit, no deploy, no symlink swap.
  Ready for Horowitz review; Stages B/C read the digest from disk.

## Stage A revision (review round 1 — Horowitz F1–F4 + G1/G2)

### Objective
Close the four review findings on src/v2/sdd.ts with tests; no lifecycle
or adapter changes. Record the two Stage B advisories (G1/G2) verbatim.

### Touch set
- `src/v2/sdd.ts` (4 surgical hunks, no signature changes)
- `src/tests/dispatch-4sk-sdd-stage-a.test.ts` (+7 tests, one new describe)

### Decisions
- F1 (MEDIUM): validateImpactCheckRecord now enforces coverage BOTH ways —
  items ⊆ branches (existing SDD-IMPACT-UNKNOWN-BRANCH) AND every
  affectedBranch carries a per-item entry (new SDD-IMPACT-BRANCH-UNCOVERED,
  one entry per uncovered branch, matching the per-item loop style).
- F2 (MEDIUM-minor): registerSpecPointer AND restore store
  Object.freeze({...pointer}); lookupByRevision returns the frozen
  evidence, so lookup-side mutation cannot move registry state.
- F3 (minor): typeof askHuman !== "boolean" → SDD-CONFLICT-ASKHUMAN-TYPE,
  checked before the supersession XOR — closes both defeasance directions
  (undefined+no-supersession validating NEITHER, truthy-non-boolean with
  supersession validating BOTH).
- F4 (minor): Array.isArray guards in validateConflictRecord
  (originals/excerpts), validateImpactCheckRecord (affectedBranches/
  perItemNeed), validateAcceptanceRecord (residualRisks/exceptions) return
  the documented malformed tags; truncated restore input throws
  "malformed sdd snapshot", never a raw TypeError.
- Stage B advisories (NO code change this round):
  - G1 — Stage B must run classifyMateriality BEFORE recording a deviation
    status (no structural tie exists at this layer).
  - G2 — Stage B must bind adjudicator/flagger identity (the current label
    is forgeable — a caller passing "expert" defeats the
    dispatcher-refusal) and persist contest/adjudication provenance
    (who/when/why — currently validated then discarded).

### Blockers
- None. Note: the `write`/`edit` tools were still unavailable this session
  (AFT persistence backend version mismatch), so patches landed via
  bash/python with exact-string replacement; tsc + full suite verify them.

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 1985 pass / 0 fail
  (baseline 1978/0; +7 new). No commit, no deploy. Ready for re-review.

## Stage A commit + deploy (2026-12-05, Dylan mechanical)

- Gates: `npm test` 1985 pass / 0 fail (suites 537); `npx tsc --noEmit` clean (0 errors).
- Deploy: `npm run build` green (postbuild: dist closure complete 9 files,
  deployed layout resolves, deps/v2 link present); Target 1 `dist/v2/*` ->
  `deps/dispatch-dist/` (`diff -r` IDENTICAL, sdd.js/sdd.d.ts landed);
  Target 2 9-file closure -> `deps/` root (all `diff -q` clean);
  `node --check deps/dispatch-adapter/index.js` OK; v2 symlink intact.
- Service 49378 restarted (old PID 89925 -> new PID 95073); poll gate
  `plugin.list` 106 total / 106 active / 0 failed, id `dispatch` active.
- NOTE (expected, Stage B): the SddRegistry is NOT wired into the adapter —
  the deploy ships the module; nothing calls it at runtime yet.
- Commit: `b22a27f` (3 files: src/v2/sdd.ts, src/tests/dispatch-4sk-sdd-stage-a.test.ts, .tgo/dispatch-4sk/progress.md force-added; `git show --name-only` matches; no push).
- Deploy verified post-commit: both targets `diff -r` identical, adapter `node --check` clean, service PID 95073, gate 106/106 active / 0 failed, dispatch active.

## Stage B (lifecycle gates + tiny/promotion + ordering + tool + adapter)

### Objective
Implement the SDD lifecycle gates from `.tgo/dispatch-f3/digest.md`: the park
lifecycle (F3-SD-04a), continuation gates (park F3-SD-04, impact-check
F3-SD-07, deviation F3-SD-03/04), the tiny classifier + compact record +
promotion (F3-SD-05), ordering state (F3-SD-08), the `dispatch_sdd` tool
surface, live-adapter snapshot wiring, and the N1 re-review null guards —
plus tests. No commit, no deploy, no symlink swap.

### Touch set
- `src/v2/sdd.ts` (Stage B: classifierOutcome + verified-caller provenance
  on deviations; park lifecycle methods; tiny/compact/promotion;
  authorization ordering; snapshot v1 extended with compacts +
  authorizations; N1 null guards)
- `src/v2/delegation.ts` (optional SddRegistry gate on registerIntent +
  canResume: DELEG-BRANCH-PARKED; SPEC-MISMATCH satisfied per items by a
  covering impact check)
- `src/v2/tools.ts` (new `dispatch_sdd` tool, 12 operations; delegate
  consults the park gate; DISPATCH_TOOL_NAMES 7)
- `src/v2/plugin.ts` (DispatchServiceBindings.sdd; documents why
  dispatch_sdd stays out of DISPATCH_MUTATING_TOOLS)
- `src/tests/dispatch-4sk-sdd-stage-b.test.ts` (new; 33 tests, 12 suites)
- `src/tests/dispatch-4sk-sdd-stage-a.test.ts` (G1/G2 signature updates;
  all Stage A assertions preserved)
- `src/tests/v2-tools.test.ts`, `v2-plugin-load.test.ts`,
  `v2-service-binding.test.ts` (six/seven tool assertions + sdd)
- `/Users/ryan/opencode/dispatch-live-244/deps/dispatch-adapter/index.js`
  (live-owned: SddRegistry singleton + service + persist/restore/merge;
  `node --check` clean)

### Decisions
- G1 structural tie: `recordDeviation(record, materiality, autoPark?)`
  RUNS classifyMateriality first; the stored classifierOutcome must equal
  the output and the status must follow it (else
  SDD-DEVIATION-CLASS-MISMATCH); material/uncertain MUST carry the
  auto-park (else SDD-DEVIATION-NO-PARK) parked as `park-<deviation-id>`.
- G2 verified identity: contest/adjudicate/arbitrate take the VERIFIED
  caller (the tool binds the authenticated context agent; the tool input
  carries no seat/flagger label); who/when/why persists on the record.
  Forgeable kinds refuse at runtime (quote/tool-output/specialist).
- Staleness: derived at query time (parkAge/parkDisclosure); the limit is
  an OPTIONAL per-call option with NO hardcoded default — absent means
  the clock is visible but disclosure never fires (documented on
  parkDisclosure). Disclosure never auto-cancels: the park stays.
- Impact-check gate placement: in the delegation kernel (optional sdd
  param on canResume/registerIntent), NOT in plugin.ts decision-log
  routing — the kernel is the enforcing path; the plugin routing stays
  log-only. Unbound registries keep the legacy behavior exactly.
- Promotion reuses the impact-check gate shape: a promoted compact blocks
  until an impact check covers its specRevision at/after the promotion —
  no new op, no self-satisfying review.
- `dispatch_sdd` stays OUT of DISPATCH_MUTATING_TOOLS: its per-operation
  matrix (contest any seat, adjudicate expert-only) is not a single
  dispatcher-only rule, so enforcement lives in the tool handler.
- Snapshot stays version 1: new collections are optional keys, restore
  reads them as empty — old snapshots load unchanged.
- N1: the four null shapes return their documented malformed tags
  (justification NO-JUSTIFICATION, acceptedBy NO-ACCEPTOR, excerpts
  element NO-PROVENANCE, per-item element NO-ITEM-BRANCH) plus the same
  null-guard class applied to validator roots, the coverage loop, and the
  need/assessment reads.

### Blockers
- None. Note: the `write`/`edit` tools and `aft_safety` checkpoint were
  unavailable this session (AFT persistence backend version mismatch —
  reader floor wants aft.db format 29, this build reads 18; background
  task observation was likewise unavailable), so all patches landed via
  bash/python exact-string replacement; content is identical to spec.
- Live adapter caveat: `deps/dispatch-dist/sdd.js` in the live root is
  the Stage A build (no deploy per this stage's orders), so the wired
  SddRegistry there is inert until a gated deploy ships the Stage B
  module. Verified: `node --check` clean + registry-level combined
  round-trip test green.

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2018 pass / 0 fail
  (baseline 1985/0; +33 new). No commit, no deploy, no symlink swap.
  Ready for Horowitz review; Stage C reads the digest from disk.

## Stage B revision (review round 1 — Horowitz F1–F3 + M1–M8)

### Objective
Close the three HIGH/MEDIUM findings and eight minors on the Stage B
wiring with tests; no lifecycle or API redesign beyond the findings. No
commit, no deploy.

### Touch set
- `src/v2/plugin.ts` (F1a: sdd reaches the tools; F2: runtime resume
  binds the registry)
- `src/v2/delegation.ts` (park floor check before NO-PROGRESS so the
  runtime path observes it)
- `src/v2/tools.ts` (F1c: registerIntent binds sdd; M1: dead constant
  removed; M2: 13th op clear-park-user; M5: seven-tool header; M7: the
  tool stamps `at` ISO 8601; M8: record-deviation requires seat, the park
  key derives from seat/taskId with kernel verification)
- `src/v2/sdd.ts` (M8: required seat + PARK-MISMATCH; M7: ISO gate on the
  `at` fields; M2: clearParkUser + userClearance; M3: restore
  classification check; M6: escalated disclosure suppression)
- `/Users/ryan/opencode/dispatch-live-244/deps/dispatch-adapter/index.js`
  (F3: exported pure mergeSddSnapshots with authorization/compact rank
  upgrades; `node --check` clean)
- `src/tests/dispatch-4sk-sdd-stage-b-rev1.test.ts` (new; 10 tests,
  6 suites: M8/M7/M2/M3/M6 kernels + tool, F3 stale-isolate against the
  real adapter merge)
- `src/tests/dispatch-4sk-sdd-stage-b.test.ts` (seat helper; stamped-`at`
  assertions; seat payloads)
- `src/tests/dispatch-4sk-sdd-stage-a.test.ts` (seat helper)
- `src/tests/v2-service-binding.test.ts` (harnesses bind + expose sdd;
  F1 tool-path tests; F2 runtime resume tests)

### Decisions
- F1: the missing passthrough was a single omitted field; the delegate
  tool already gated, and registerIntent already accepted the kernel arg
  — both were dead until the binding landed. Covered at the tool path
  (delegate + dispatch_sdd execute against the bound registry).
- F2: the runtime resume path binds `services?.sdd`; the park check moved
  before NO-PROGRESS (floor checks first) so the progress-less runtime
  path observes BRANCH-PARKED. The impact path at runtime advances past
  the spec gate (observable as NO-PROGRESS: only recorded progress, which
  the runtime path never produces, is still missing).
- F3: mergeSddSnapshots is now pure and exported from the adapter — the
  test imports the REAL adapter module and drives the stale-isolate
  scenario (memory contested/recorded/unpromoted vs file
  adjudicated/completed/promoted/cleared + one file-only record): memory
  upgrades, gained counts only genuinely new ids, and re-merging against
  the stale file never regresses. Rank functions mirror the existing
  deviation/park style (review-completed > recorded, promoted > not).
- M2: user-needed clears ONLY via clearParkUser (SDD-PARK-USER-ONLY on
  clearPark stands); mechanical ONLY via clearPark
  (SDD-PARK-MECHANICAL-PATH here). The instruction is the evidence.
- M7: the tool owns all event-time clocks (`new Date().toISOString()`
  at the call site); the kernel validates ISO format on receipt. No
  caller free-text timestamp persists.
- M8: AutoParkInput keeps affectedBranch and the kernel verifies it
  against the seat/taskId derivation (SDD-DEVIATION-PARK-MISMATCH) —
  derivation single-sourced, verification explicit; the tool derives and
  verifies too (BAD-REQUEST on mismatch).
- F3/M7 test seam: the rev1 F3 test imports the live adapter by absolute
  file URL (proven importable, side-effect-free at import). If the live
  file moves, that single test names the new path.

### Blockers
- None. Same session constraints as Stage B: file edits via bash/python
  exact-string replacement (AFT persistence backend mismatch); all
  content identical to spec.

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2032 pass / 0 fail
  (baseline 2018/0; +14 new: 10 rev1 + 4 service-binding). No commit, no
  deploy, no symlink swap. Ready for re-review.

## Stage B revision (review round 2 — residue GAP 1 + GAP 2)

### Objective
Close the one residue: the mechanical clear path (plus the same-class
promotedAt/completedAt fields) persisted caller free-text timestamps.
No commit, no deploy.

### Touch set
- `src/v2/sdd.ts` (clearPark/promoteCompact/completeAuthorization
  validate ISO format: SDD-PARK-BAD-TIME / SDD-PROMOTE-BAD-TIME /
  SDD-AUTH-BAD-TIME)
- `src/v2/tools.ts` (clear-park/promote-compact/complete-authorization
  stamp the timestamp at the tool layer, input values ignored;
  descriptions updated)
- `src/tests/dispatch-4sk-sdd-stage-b.test.ts` (clear-park +
  complete-authorization via the tool assert the stamp)
- `src/tests/dispatch-4sk-sdd-stage-b-rev1.test.ts` (+2 tests: kernel
  garbage refuses on all three paths; the tool stamps even when the
  input forges "tomorrow")

### Decisions
- Took the invited promotedAt/completedAt scope: all six tool-stamped
  event times (contest/adjudicate/arbitrate/mark-park-escalated `at` +
  clear-park clearedAt + promote-compact promotedAt +
  complete-authorization completedAt + clear-park-user clearedAt from
  round 1) now share one rule — the tool owns the clock, the kernel
  validates the format. Record-content timestamps (recordedAt,
  parkedAt, revision bindings) stay nonEmpty-only: they name when the
  EVIDENCE was recorded, not when the tool acted.
- Order in each kernel: empty still refuses first (NO-TIMESTAMP), then
  the ISO check (BAD-TIME) — malformed input and missing input stay
  distinguishable.

### Blockers
- None. Same session constraints: file edits via bash/python
  exact-string replacement (AFT persistence backend mismatch).

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2034 pass / 0 fail
  (baseline 2032/0; +2 new). No commit, no deploy, no symlink swap.
  Ready for re-review.

## Stage B commit + deploy (2026-12-05, Dylan mechanical)

- Gates: `npm test` 2034 pass / 0 fail (suites 556); `npx tsc --noEmit` clean (0 errors).
- Deploy: `npm run build` green (postbuild: dist closure complete 9 files,
  deployed layout resolves, deps/v2 link present); Target 1 `dist/v2/*` ->
  `deps/dispatch-dist/` (`diff -r` IDENTICAL); Target 2 9-file closure ->
  `deps/` root (root-4 `diff -q` clean, seats `diff -rq --exclude=*.d.ts`
  clean, bootstrap clean); `node --check deps/dispatch-adapter/index.js` OK;
  v2 symlink intact.
- Service 49378 restarted via `dispatch-live service restart` (old PID 95073
  -> new PID 8274); poll gate `dispatch-live api plugin.list` 106 total /
  0 failed, `dispatch` active (plus aft-opencode, opencode-magic-context).
- NOTE (activation, Stage B): this deploy ACTIVATES the adapter's
  SddRegistry wiring + the new mergeSddSnapshots export (the live sdd.js
  was the Stage A build until now). Fresh boot log
  `tmp/dispatch-live244.jsonl` shows all seven `dispatch.*` tools.add
  registrations including `sdd` — the service loads clean with SDD live.
- Commit: `a8356310` (11 files: src/v2/sdd.ts, delegation.ts, tools.ts,
  plugin.ts; src/tests dispatch-4sk-sdd-stage-a/b/b-rev1, v2-tools,
  v2-plugin-load, v2-service-binding; .tgo/dispatch-4sk/progress.md
  force-added; `git show --name-only` matches; no push).
- Deploy verified post-commit: both targets `diff -r`/`diff -q` identical,
  adapter `node --check` clean, service PID 8274, gate 106 total / 0 failed,
  dispatch active, `dispatch.sdd` tool registered at boot.

## Stage C (verdict/acceptance wiring F3-SD-09/10/11/12 + advisory + coverage)

### Objective
Implement the verdict/acceptance wiring from `.tgo/dispatch-f3/digest.md`:
evidence-enumerated verdict + substitute labelling (F3-SD-09), completion
with accepted-with-exceptions (F3-SD-10), waiver-vs-fixed-authority
(F3-SD-11), repair-budget counters (F3-SD-12) — plus the Stage B re-review
advisory (recordedAt ISO at the method level) and the coverage notes — plus
tests. No commit, no deploy, no symlink swap.

### Touch set
- `src/v2/sdd.ts`: `WaiverRequest`/`WaiverChangeFlow` + `validateWaiverAuthority`
  (F3-SD-11); `recordImpactCheck` method-level ISO gate (SDD-IMPACT-BAD-TIME,
  validator unchanged); `promotionBlocksContinuation` skips legacy free-text
  recordedAt (advisory).
- `src/v2/review.ts`: `EvidenceKind`/`EvidenceRef`/`EvidenceEnumeration` +
  `validateEvidenceEnumeration`, `SubstituteOf` + `validateSubstituteOf`
  (F3-SD-09); `CouncilRunRecord`/`CouncilCaseVerdict` gain
  evidenceEnumeration (required) + substituteOf/waiver (optional);
  `recordRun` enforces presence/shape + self-substitute + waiver floor;
  `restore` tolerates legacy verdicts as empty enumeration.
- `src/v2/beads.ts`: `CompletionDeclaration` + extended
  `authorizeCompletionDeclaration(ev, declaration?, sdd?)` (F3-SD-10):
  blockers need a covering AcceptanceRecord (task scope for task, feature
  only for feature; exceptions must name every blocker) or the block
  stands; clean-pass refusal stands; ACCEPTED reason on the exceptions path.
- `src/v2/delegation.ts`: `registerRepair(taskId, cycle)` + `repairExhausted`
  (task initial+max-2, monotonic, no resets) + `registerIntegrationRepair`
  (SEPARATE initial+max-2, no rescue of exhausted tasks); both persist/
  restore with the snapshot (optional keys, fail-closed validation).
- `src/v2/tools.ts`: `dispatch_review` schema + shape check gain
  evidenceEnumeration (required) / substituteOf / waiver (optional).
- `/Users/ryan/opencode/dispatch-live-244/deps/dispatch-adapter/index.js`
  (live-owned): exported pure `mergeDelegationSnapshots` (sessions/intents
  rank, crash/repair counters higher-wins, integration findings union);
  the internal file-merge delegates to it. `node --check` clean.
- `src/tests/dispatch-4sk-sdd-stage-c.test.ts` (new; 31 tests, 9 suites).
- `src/tests/v2-review.test.ts`, `dispatch-607-council-hardening.test.ts`,
  `dispatch-6si-council-evidence.test.ts`, `v2-tools.test.ts`,
  `v2-service-binding.test.ts`, `v2-plugin-load.test.ts`: run helpers gain
  the required (empty) enumeration — the only collateral of the new
  record-time requirement.

### Decisions
- The "synthesizeCouncil freeze check" parenthetical resolves at record
  time: `recordRun` owns the enumeration/substitute/waiver gates
  (synthesizeCouncil stays a pure tally; its signature is untouched).
- Authority stays exact-key: the substitute verdict lives at the
  substitute revision only, so it can never satisfy the original.
- The waiver record point is the council run (F1-AR-04 shape on
  `CouncilRunRecord.waiver`); the fixed-authority floor check lives in
  sdd.ts, the review flow calls it.
- `registerRepair(taskId, cycle)` takes the claimed next cycle (1|2):
  skips/replays/out-of-range refuse (REPAIR-NO-RESET/REPAIR-BAD-CYCLE) —
  the reset attempt has no path by construction. Integration filings
  consume (never refill); task-exhausted short-circuits first (NO-RESCUE).
- Adapter counters merge max-wins, so exhausted wins; findings union;
  upgrades never count as gained (same convention as the SDD merge).

### Blockers
- None. Same session constraints as Stage B: `write`/`edit`/`aft_safety`
  unavailable (AFT persistence backend mismatch), so all patches landed via
  bash/python exact-string replacement; content identical to spec.

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2065 pass / 0 fail
  (baseline 2034/0; +31 new). No commit, no deploy, no symlink swap.
  Ready for Horowitz review; this completes the F3 bead.

## Stage C revision (review round 1 — Horowitz F1–F6 + observations)

### Objective
Close the six round-1 findings on the Stage C wiring with tests; no
redesign beyond the findings. No commit, no deploy.

### Touch set
- `src/v2/beads.ts` (F3: `BEADS-COMPLETION-LEVEL-INVALID` fail-closed on
  non-literal levels with open blockers)
- `src/v2/sdd.ts` (F4: `WaiverScope` controlled vocabulary replaces the
  free-text claim + regexes; only `configurable-change` + full F2 flow passes)
- `src/v2/review.ts` (F5: restore validates substituteOf/waiver —
  malformed snapshots throw, state cleared)
- `src/v2/delegation.ts` (F2: `repairUsed` accessor for tool-side cycle derivation)
- `src/v2/tools.ts` (F1: bead close runs the completion gate with the
  bound sdd; F2: delegate repair carrier + budget gate; F4: waiver scope
  enum at boundary/schema; obs (a): recordedAt ISO sentence)
- `src/tests/dispatch-4sk-sdd-stage-c.test.ts` (+13 tests: F1×4, F2×3,
  F3×1, F4×2, F5×3; F3-SD-11 block rewritten to the enum, net −1)

### Decisions
- F1: the close IS the completion declaration (level task). Evidence
  defaults clean when no completion inputs are present (no-gates closes
  proceed exactly as today); explicit inputs override fail-closed.
  Refusal surfaces the gate tag with the mutation verdict attached and
  begins no operation; success carries `completion` in the payload.
- F2: the tool derives the cycle as `repairUsed+1`; the dispatcher never
  supplies it (a smuggled cycle has no input field). Integration repair
  defaults `findingId` to the repair delegation id (the carrier stays
  `{taskId, kind}` per spec). One tag `DELEG-REPAIR-EXHAUSTED` for both
  refusals, with the kernel reason in `detail`.
- F3: non-literal levels refuse only when blockers exist (clean closes
  never carried a level).
- F4: the regexes are GONE (the enum replaces them, not defense in
  depth — unmatchable code on a typed field is cruft). Paraphrases are
  not schema-valid by construction.
- F5: restore throws `malformed council snapshot` (the delegation/sdd
  fail-closed class), verdicts cleared; legacy label-less verdicts still load.
- F6: no code change — the string comparison is fail-closed (a garbage
  recordedAt can only keep the block, never lift it; method-level ISO
  enforcement plus the restore guard close the fail-open direction).
- Obs (a): folded in — the record-impact-check description states the ISO
  contract. Obs (b): recorded here, no code — the AcceptanceRecord binds
  tasks by blocker-id naming today; a stronger task-identity binding
  (acceptance names the task id it covers) is a later-stage note.
  Blocker ids are exact-match strings, so a blocker named in two tasks
  could cross-cover — acceptable at this stage, flagged for later.

### Blockers
- None. Same session constraints: file edits via bash/python
  exact-string replacement (AFT persistence backend mismatch).

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2077 pass / 0 fail
  (baseline 2065/0; +12 net: 13 new, 1 net removed in the enum rewrite).
  No commit, no deploy, no symlink swap. Ready for re-review.

## Stage C revision (review round 2 — re-review GAP 1–3)

### Objective
Close the three round-2 findings on the Stage C revision with tests.
No commit, no deploy.

### Touch set
- `src/v2/tools.ts` (all three: GAP 1 carrier binding, GAP 2 close-shape
  guard, GAP 3 pre-check removal + clamped-cycle kernel mapping)
- `src/tests/dispatch-4sk-sdd-stage-c.test.ts` (+4 tests: GAP 1×2, GAP 2×1, GAP 3×1)

### Decisions
- GAP 1: `repair.taskId` must equal `envelope.taskId`
  (DELEG-REPAIR-TASK-MISMATCH) — the M8 derive-and-verify pattern. The
  refusal precedes every counter, so a relabeled carrier spends nothing
  anywhere. The cross-task repair use case does not exist: a repair
  delegation repairs its own task's finding.
- GAP 2: the close path refuses BEADS-BAD-REQUEST on non-array
  openBlockers, foreign (non-string) elements, non-boolean evidence
  fields, and non-string acceptanceIds — the file's refuse-on-malformed
  convention. Empty-string acceptanceId stays absent-equivalent
  (pre-existing); well-formed closes take the gate path unchanged.
- GAP 3: the redundant pre-check is dropped. The cycle clamps to
  `used>=2 ? 2 : used+1`, so the kernel itself refuses with its own
  reason — REPAIR-BUDGET-EXHAUSTED for spent tasks, REPAIR-NO-RESCUE
  for integration on exhausted tasks — surfaced in `detail` beside the
  tool tag. Monotonicity is untouched (the kernel still owns it).

### Blockers
- None. Same session constraints: file edits via bash/python
  exact-string replacement (AFT persistence backend mismatch).

### Status
- DONE. Gates: `npx tsc --noEmit` clean; `npm test` 2081 pass / 0 fail
  (baseline 2077/0; +4 new). No commit, no deploy, no symlink swap.
  Ready for tight re-review.
