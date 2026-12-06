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
- Commit: PENDING (hash filled after commit).
