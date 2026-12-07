# dispatch-47k STAGE A — coverage-mapping matrix + macOS CI lane

## Objective
Implement STAGE A per spec: the VH-02 coverage-mapping table (every F1–F12 ID
accounted in executable/authored/acceptance-matrix buckets) + the VH-01
macOS-only CI lane (historical both-OS becomes the approved macOS matrix) +
the traceable acceptance-matrix document. Implementation + tests; no commit
(Horowitz review follows).

## Touch set
- `.tgo/dispatch-47k/digest.md` (persisted VERBATIM per FIRST STEP)
- `src/harness/index.ts` (CI_LANES → [macos-latest]; macLaneGreen primary + bothLanesGreen alias; entry-gate messages → macOS matrix)
- `src/harness/coverage-map.ts` (NEW: REQUIREMENT_UNIVERSE 151 + FULL_COVERAGE_MAP + coverageEntriesForCheck/universeCovered/bucketCounts)
- `docs/validation-acceptance-matrix.md` (NEW: bucket summary + 19 AM rows + Windows-removal amendment notes 2026-12-07 + rider + pivot refs; LOCATION RECORDED here)
- `.github/workflows/ci.yml` (header → macOS-only pivot note; matrix os → [macos-latest])
- `src/release/index.ts` (bothLanesGreen → macLaneGreen; messages → macOS-only)
- `src/tests/harness.test.ts` (both-OS assertions → macOS-matrix assertions + alias check)
- `src/tests/ci-workflow.test.ts` (windows+macos pins → macOS-only pins + windows-absent assert)
- `src/tests/slice5-coverage.test.ts` (F13-VH-01 index text → macOS-only)
- `src/tests/dispatch-47k-stage-a.test.ts` (NEW: completeness + buckets + enforcement shape + lane + doc + 6 authored adversarial)

## Decisions
- Universe = 151 (F1 14 + F2 13 + F3 14 incl SD-03a/SD-04a + F4 12 + F5 12 + F6 12 + F7 12 + F8 13 + F9 14 + F10 14 + F11 12 + F12 9). F3 a-suffixes included as stable IDs (workflow + s-suite pin them).
- Control classes follow spec sections: preventive blocks; detective surfaces (F6-PD-02 drift, F7-MP-07 disclosure, F9-BS-11 re-check, F12-WC-07 safety facts, falsifier/counters); advisory = invariance/out-of-scope/cross-holds-restated (F3-SD-12, F4-BI-12, F5-DS-11, F6-PD-11/12, F8-PS-10/11/12, F9-BS-13, F10-WR-13, F11-DM-12, F12-WC-08).
- Buckets: executable 126 (existing suite items; audit judgment where header does not pin ID but behavior covers it), authored 6 (F1-AR-10, F6-PD-06/07/08/10, F8-PS-04 preventive-first), acceptance-matrix 19 (live halves, model-dependent, user-sign-off, invariance, pivot-affected trio).
- Enforcement data = coverageEntriesForCheck() (CoverageEntry[] for checkCoverage); F13-B wires the gate. Rider preserved: table is MAP, tests are EVIDENCE.
- Lane: CI_LANES single-cell [macos-latest]; macLaneGreen primary; bothLanesGreen kept as deprecated alias (release + old callers safe). Pilot entry gate messages → approved macOS matrix; no Windows cell claimed green.
- Windows trio (F2-PE-10, F4-BI-10, F6-PD-09) = acceptance rows with dated 2026-12-07 pivot notes; spec texts unchanged.

## Blockers
- AFT write/edit tools down (storage_requires_newer_reader: needs aft.db v29, build reads ≤18). All writes via shell (bash heredoc + python). Undo via git checkout; no AFT safety stack this burst.
- No commit per scope (Horowitz review follows).

## Status
- Stage A implemented; gates pending (npm test + tsc --noEmbed below).
- Digest persisted verbatim (26 lines, 13414 bytes).
- Exit gate: map complete (151/151) / lane macOS-only / doc present / tests green (counts to record).

## Gate results (2026-12-07)
- `npx tsc --noEmit`: clean (0 errors; fixed release.test.ts macOS-only literals).
- `npm test`: 2812 pass / 0 fail (baseline 2789/0; +23: 22 stage-a + 1 harness alias). Suites 755.
- No commit; Horowitz review follows.

## Stage A revision (review findings 2026-12-07, +8m)
- FIX1 F1-AR-06: executable phantom → AUTHORED A-PARALLEL-08 vs DispatchScheduler (parallel Writer+Seeker batch).
- FIX2 F1-AR-09: executable phantom → AUTHORED A-GIT-12 vs integrateWorkspaceOutput (dirty tree parks until approval).
- FIX3 F1-AR-10: authored tautology removed; map → executable v2-host-foundation.test.ts:70-96 (SCHED-SEAT-CEILING/GLOBAL-CAP).
- FIX4 F8-PS-04: map → executable v2-skills.test.ts:134,147 P8-08; corollary test stays unmapped supplementary.
- FIX5 F6-PD-08: map → executable adapter.test.ts:393 subprocess-only boundary; unsigned-ship leg → AM-F6-PD-08 (cross-ref AM-F10-WR-11); authored allow-leg removed.
- FIX6 F6-PD-10: map → executable update.test.ts:217-223 classifyOs floor; re-pin → F13-VH-10 checkRepin; authored duplicate removed.
- FIX7 doc counts: heading 5→4, list + note updated (128/4/19).
- Minor: pilotEntryGate lanesGreenBoth/sSuiteGreenBoth → macLaneGreen/sSuiteGreen; F2-PE-07 evidence → gate.test.ts:329-346 + v2-shell-allowlist header; PLAN.md:94 quote → F2/F4/F6/F13; bucket assertions → exact 128/4/19.
- Gates: tsc clean; npm test 2811/0 (baseline 2812/0, net -1: -3 tautologies +2 real).

## Stage A commit section (2026-12-07, Dylan commit+deploy)

### Gates
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2811 pass / 0 fail, 755 suites (expect 2811/0).

### Deploy (live-244, port 49378)
- `npm run build` green (postbuild closure check: 10 files; deployed layout resolves).
- Two-target copy + skills to `/Users/ryan/opencode/dispatch-live-244/deps/`: Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 10-file closure -> `deps/` root (pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,writer,seeker,expert}.js, bootstrap/index.js, eyes/consult.js); Target 3 `skills/.` -> `deps/skills/`.
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 10 closure diffs identical; `diff -r skills deps/skills` IDENTICAL; `node --check deps/dispatch-adapter/index.js` OK.
- Service restarted on port 49378 (old PID 45758 -> new PID 76403 LISTEN; port-closed confirmed between); `/tmp/pollgate.sh` POLL_PASS iter=7; `api plugin.list` 106 total / 0 failed, dispatch active (local path deps/dispatch-adapter).
- 11-tool battery: ELEVEN dispatch-namespace `tools.add` distinct in the post-restart burst — approve, bead, complete, delegate, memory, retrieve, review, sdd, skill, status, vision.

### Commit
- Message: "dispatch-47k Stage A: coverage map 151/151 (executable 128 / authored 4 / acceptance 19) + macOS-only CI lane; Horowitz READY".
- Staged exactly the 10 spec files + force-added `.tgo/dispatch-47k/progress.md`; AGENTS.md, `.beads/interactions.jsonl`, all other `.tgo` files, `.cortexkit/` excluded. No push.
- Hash: (recorded below post-commit)
