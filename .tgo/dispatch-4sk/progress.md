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
