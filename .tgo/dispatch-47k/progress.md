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
- Hash: 05ca05e4a0d422feae45919b50a05a775b96b219 ("dispatch-47k Stage A: coverage map 151/151 (executable 128 / authored 4 / acceptance 19) + macOS-only CI lane; Horowitz READY"). `git show --name-only` matches the 11-file set; AGENTS.md, .beads/interactions.jsonl, all other .tgo files, .cortexkit/ excluded. No push.

## Stage B — pilot entry/exit gates + string match + record-only counters (2026-12-07, Dylan implement)

### Objective
Implement STAGE B per spec: the VH-04 pilot-entry gate script, the VH-05
pilot-exit gate script, the full-294 VH-11 string match, the VH-02 coverage
enforcement wired into the entry gate, the VH-06/07 record-only counters with
the NEVER-gate pin. Implementation + tests; no commit (Horowitz review follows).

### Touch set
- `src/harness/strings.ts` (NEW: parseStringsRegister/signedStringsEntries/
  checkStringsMatch/loadSources; signed scope 294/16; rungs V/I/E/U + codeOnly)
- `src/harness/pilot-gates.ts` (NEW: sign-off forms + checkSignoff, entry/exit
  pure verdicts, pilot-evidence parse, counter JSONL append/parse)
- `src/harness/index.ts` (re-export append only; pure VH-01…12 functions untouched)
- `scripts/pilot-entry-gate.mjs` (NEW: 5 legs, exit 0/2, --json, fixture overrides)
- `scripts/pilot-exit-gate.mjs` (NEW: sign-off + floor + strings, exit 0/2)
- `src/tests/dispatch-47k-stage-b.test.ts` (NEW: 36 tests)
- `.tgo/dispatch-47k/progress.md` (this section)

### Decisions
- Signed scope = 317 bullets − 22 STEP4-AGENTS delta bullets (header marks them
  pending user sign-off 2026-11-17: unsigned deltas are not signed-off text)
  − 1 RETIRED row (PKG-NO-CLI-ENTRY, dead string) = 294 across 16 sections.
  REVIEW POINTS holds numbered items, never bullets. Count pinned by test.
- Matcher ladder (recorded in code, every rung reported, never silent):
  V verbatim; I inventory tokens (row-prose- or `/`+`…`-shape-gated);
  E ellipsis-parts (raw or backslash-stripped source); U regex-source
  (backslash-stripped span match). Real-data outcome: 282V/3I/5U-E/2 codeOnly.
- Sign-off locations RECORDED (defaults, overridable): entry
  `docs/v2-migration/pilot-entry-signoff.md`, exit
  `docs/v2-migration/pilot-exit-signoff.md`. Neither file ships — absence
  BLOCKS honestly; the USER signs by creating the verbatim record.
  Expected forms live in harness (ENTRY/EXIT_SIGNOFF_FORM); the check verifies
  verbatim lines + a filled Signed-off-by + a YYYY-MM-DD Date.
- Lane leg = local `npm test` green as the v1 stand-in (RECORDED: macOS CI
  green is the production form). S-suite leg runs
  `node --test dist/tests/s-suite.test.js` (PENDING-LIVE halves ride inside as
  skips, not gates — they gate the LIVE pilot entry). Every leg overridable
  for fixtures; overrides are reported in the per-check detail.
- Counters wiring: JSONL append/read to the pilot decision log (runbook 8.6
  `<pilot-root>/tmp/dispatch-pilot.jsonl`); shapes PilotCounters/CounterRecord;
  NEVER-gate pinned structurally (gates:"none" + verdict-invariance test).
- Exit evidence schema `{metricsRecorded, rollbacks[]}` (default
  `docs/v2-migration/pilot-evidence.json` — absent until pilot evidence exists).

### Blockers
- Genuine register-vs-code drift (NOT a parser gap): vision.ts moved to the
  ConsultProvenanceClaim model and no longer emits `vision refused:
  provenance names no eyes seat` / `provenance carries no time` (F17-VL-06).
  Pinned as KNOWN_VISION_DRIFT in-test. The strings legs BLOCK on the real
  repo until register/code reconcile (user decision). Entry gate today:
  BLOCK on strings + signoff; exit gate: BLOCK on all four legs.
- AFT write/edit tools down (same fault as Stage A); all writes via shell.

### Status
- Gates: `npx tsc --noEmit` clean; `npm test` 2847 pass / 0 fail
  (baseline 2811/0; +36 stage-b).
- No commit, no deploy; Horowitz review follows.

## Stage B commit section (2026-12-07, Dylan commit+deploy)

### Folds applied (Horowitz review findings)
- Finding 1: parsePilotEvidence validates rollback item shapes (a non-object
  item, a non-string id, a non-string non-null explanation all parse to
  null) — malformed evidence BLOCKS exit 2 on the floor legs, never crashes
  exit 1 on `explanation.trim()`. Test: the malformed rollback item →
  exit 2 BLOCK (not exit 1).
- Finding 4: ENTRY_KNOWN_FLAGS / EXIT_KNOWN_FLAGS — unknown --flags ERROR
  exit 1 (a typo'd --lanecmd no longer runs the default lane command with
  the intent dropped). Test: the unknown flag → the error exit (both scripts).
- Finding 5a: the duplicate StringsMatchResult declaration collapsed to the
  full shape (normalized / normalizedIds kept).
- Finding 5b: the truncated header comment completed (code-only rows carry
  no literals and pass vacuously).
- Finding 5c: the exit-gate strings PASS detail gains the rung breakdown
  (verbatim / inventory / normalized / code-only, matching the entry gate).
- Finding 2: the E/U rung synthetic pins (ellipsis-parts matching;
  backslash-stripped span matching).
- Finding 3: the exit-gate real-repo e2e (the actual repo → BLOCK on all
  four legs, matching the entry-gate real-repo e2e).

### Gates
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2853 pass / 0 fail, 766 suites (baseline 2847/0; +6: E pin,
  U pin, malformed-item exit-2, unknown-flag entry, unknown-flag exit,
  exit real-repo e2e).

### Deploy (live-244, port 49378)
- `npm test` rebuilt dist (build + postbuild closure check green).
- Three-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/`:
  Target 1 `dist/v2/*` -> `deps/dispatch-dist/` (deps/v2 is a symlink to
  dispatch-dist); Target 2 10-file closure -> `deps/` root
  (pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js,
  seats/{dispatcher,writer,seeker,expert}.js, bootstrap/index.js,
  eyes/consult.js); Target 3 `skills/.` -> `deps/skills/`.
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 10 closure diffs
  identical; `diff -r skills deps/skills` IDENTICAL;
  `node --check deps/dispatch-adapter/index.js` OK.
- Harness check: dist/harness IS in the repo build (pilot-gates.js +
  strings.js with the folds) but NOT in any deploy target (dist/v2 carries
  no harness; dispatch-dist harness grep = 0). Recorded: the gates are
  repo-side tooling, not runtime — the deploy is unchanged in that respect.
- Service restarted on port 49378 (old PID 76403 -> new PID 94203 LISTEN;
  port-closed confirmed between); `/tmp/pollgate.sh` POLL_PASS iter=5;
  `api plugin.list` 106 total / 0 failed, dispatch active (local path
  deps/dispatch-adapter).
- 11-tool battery: ELEVEN dispatch-namespace `tools.add` distinct in the
  post-restart burst (t >= 2026-12-07T04:20:30Z) — approve, bead, complete,
  delegate, memory, retrieve, review, sdd, skill, status, vision.

### Commit
- Message: "dispatch-47k Stage B: pilot entry/exit gates (5-leg entry, 4-leg exit, full-294 string match, coverage enforcement, record-only counters); Horowitz READY".
- Staged exactly the 7 spec paths; AGENTS.md, `.beads/interactions.jsonl`,
  all other `.tgo` files, `.cortexkit/` excluded. No push.
- Hash: 6192b32391b74a6d98e15dd5fb19789d36e1773f ("dispatch-47k Stage B: pilot entry/exit gates (5-leg entry, 4-leg exit, full-294 string match, coverage enforcement, record-only counters); Horowitz READY"). `git show --name-only` matches the 7-file set; AGENTS.md, .beads/interactions.jsonl, all other .tgo files, .cortexkit/ excluded. No push.

## Stage C — release-gate composition + S-suite live halves + rollback/re-entry (2026-12-07, Dylan implement)

### Objective
Implement STAGE C per spec: the VH-02/03/11 release-gate composition, the
VH-03 S-suite live-half definitions, the VH-08 rollback/re-entry procedures.
Implementation + tests; no commit (Horowitz review follows). Completes the
F13 code scope.

### Touch set
- `src/release/index.ts` (input gains `coverage` + `stringsMatchPass` +
  `sSuiteGreen` — renames Stage-B `sSuiteRegreen` per the spec wording; gate
  composes checkCoverage + strings + S-suite; RELEASE_PROCEDURE documents
  checks → build → push; header records the Stage C authority)
- `src/harness/index.ts` (NEW pure `checkReproducedGreen` + `ReproducedGreenInput`:
  re-entry's green = S-suite + coverage + strings re-runs all green; the
  re-entry procedure wires `reentryGate(checkReproducedGreen(...).reproduced)`)
- `src/tests/release.test.ts` (helper carries the new legs; `sSuiteGreen` rename)
- `src/tests/dispatch-47k-stage-c.test.ts` (NEW: 19 tests)
- `docs/v2-migration/PILOT-RUNBOOK.md` (live halves under §6: PS-GATE-06 +
  PS-GATE-05 setup/action/assertion + PENDING-LIVE + LIVE-entry gating;
  rollback/re-entry procedures under §5: flip mechanism + revoke + preserve)
- `.tgo/dispatch-47k/progress.md` (this section)

### Decisions
- Rename (not duplicate): `sSuiteRegreen` → `sSuiteGreen`. Only
  release.test.ts consumed it (verified: no other `release/index` importer);
  the PRIMARY-SPEC "re-green" wording stays in the test title.
- Release input carries `coverage: CoverageEntry[]` (gate runs checkCoverage,
  violations named) + `stringsMatchPass: boolean` (the procedure runs the
  full-294 checkStringsMatch; the gate takes its verdict — no heavy file-map
  crosses the gate boundary). Flat booleans mirror the existing legs.
- Flip mechanism RECORDED (not invented): the F6 `data/update-disabled`
  kill-switch disables only the UPDATE check, never the plugin — the plugin
  flip is the config disable-prefix (`-dispatch`, runbook §2.3 spelling) via
  the pilot-env inline guard + managed-service stop.
- Live halves = the two PENDING-LIVE probes (PS-GATE-06 mount-visibility,
  PS-GATE-05 Magic cleanliness) with exact 2026-09-28 blockers; per-half
  setup/action/assertion; green = the user's sign-off on the live evidence.

### Blockers
- AFT write/edit tools down (same aft.db fault as Stages A/B); all writes
  via shell. No commit per scope (Horowitz review follows).

### Gates
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2872 pass / 0 fail, 770 suites (baseline 2853/0; +19 stage-c).
- No commit, no deploy; Horowitz review follows.

## Stage C revision (review findings 2026-12-07, +8m)

- FIX1 [BLOCKING] the VH-02 fail-closed hole: checkCoverage enforces
  per-entry shape only ([] passed silently). NEW `universeGapFor(entries)`
  in `src/harness/coverage-map.ts` (universe IDs with no entry). The
  release gate composes it: absent map → BLOCK "coverage map absent";
  universe-incomplete → BLOCK naming the missing IDs; shape violations
  unchanged. The entry-gate script folds the same class hole
  (`scripts/pilot-entry-gate.mjs`): the fixture path checks the fixture's
  own accounting (universeGapFor), the built-map path verifies the
  construction (universeCovered); absent/universe-incomplete/extra-unknown
  all BLOCK. RELEASE_PROCEDURE step 2 restates the three BLOCK cases.
  The old stage-b shape fixture (single-entry F99) was itself
  universe-incomplete, so the gap leg — correctly — fired first; the test
  now uses a universe-complete full-map fixture with one nulled
  adversarial scenario (the shape path still pins F1-AR-01).
- FIX2 [minor] the PS-GATE-06 recorded assertion gains the UNVERIFIED
  branch (the runbook now records all three static forms:
  panel-tab / fallback-disclosed / UNVERIFIED with the disclosed banner).
- F3 (record): the `sSuiteRegreen` → `sSuiteGreen` rename fully applied
  (gate + helper + block test); the PRIMARY-SPEC "re-green" term survives
  only in the test title — intentional, unchanged.
- F4 (record): the no-budget pin is structural, not behavioral — the
  invariant is encoded structurally (RollbackState keys pinned to exactly
  3 fields; reentryGate(boolean) admits no budget surface), documenting
  the F13-VH-08 closed-loop budget rule rather than enforcing it
  behaviorally. Acceptable; noted for honesty.

### Gates (revision)
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2875 pass / 0 fail, 770 suites (baseline 2872/0; +2 stage-c
  fail-closed pins +1 stage-b fixture-empty pin; the shape-fixture repair
  keeps its pin).
- No commit, no deploy; quick re-review follows.

## Stage C revision (review residues round 2, 2026-12-07, +9m)

- FIX1 the non-array coverage THROW: checkCoverage ran unconditionally, so
  a null/non-array map crashed the gate instead of BLOCKing. Hoisted into
  the array-positive branch (same guard as the gap leg): non-array → BLOCK
  "coverage map absent" with the structured verdict, every other leg's
  reasons preserved. Pinned: `coverage: null` → BLOCK absent + AGPL reason
  intact.
- FIX2 the fixture-path extra-unknown: extra was computed only on the
  built-map path, so a fixture with the full universe plus an unknown ID
  sailed through with a lying "152/151 universe-complete" detail. NEW
  symmetric `universeExtraFor(entries)` in coverage-map.ts (helper, not
  inline — recorded choice: keeps the composition testable); the script's
  fixture branch computes extras and the existing extra BLOCK names the
  unknown IDs. Pinned: full-map + F99-FAKE-00 fixture → BLOCK naming the ID.

### Gates (round 2)
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2877 pass / 0 fail, 770 suites (baseline 2875/0; +1 stage-c
  non-array pin +1 stage-b extra-unknown pin).
- No commit, no deploy; quick re-review follows.

## Stage C commit section (2026-12-07, Dylan commit+deploy)

### Gates
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 2877 pass / 0 fail, 770 suites (baseline 2875/0; +1 stage-c
  non-array pin +1 stage-b extra-unknown pin).

### Deploy (live-244, port 49378)
- `npm run build` rebuilt dist (build + postbuild closure check green: dist
  closure complete, 10 files; deployed layout resolves).
- Three-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/`:
  Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 10-file closure ->
  `deps/` root (pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js,
  seats/{dispatcher,writer,seeker,expert}.js, bootstrap/index.js,
  eyes/consult.js); Target 3 `skills/.` -> `deps/skills/`.
- `diff -r dist/v2 deps/dispatch-dist` IDENTICAL (0 lines); all 10 closure
  diffs identical; `diff -r skills deps/skills` IDENTICAL;
  `node --check deps/dispatch-adapter/index.js` OK.
- Harness check: dist/harness (coverage-map, index, pilot-gates, strings) +
  dist/release present in the repo build; absent from ALL deploy targets (no
  harness/ or release/ dirs in dist/v2, dispatch-dist, or deps root — the
  lone "harness" grep hit is a comment word in authority-gate.js, identical
  both sides). Recorded: the gates run at the pilot entry/exit and release
  time, not at plugin load — the deploy is unchanged in that respect.
- Service restarted on port 49378 (old PID 94203 -> new PID 31548 LISTEN;
  port-closed confirmed between); `/tmp/pollgate.sh` POLL_PASS iter=5;
  `api plugin.list` 106 total / 0 failed, dispatch active (local path
  deps/dispatch-adapter).
- 11-tool battery: ELEVEN dispatch-namespace `tools.add` distinct in the
  04:55 UTC post-restart burst — approve, bead, complete, delegate, memory,
  retrieve, review, sdd, skill, status, vision.

### Commit
- Message: "dispatch-47k Stage C: release gate composition (coverage/strings/S-suite legs, universe fail-closed), live-half definitions, rollback/re-entry; Horowitz READY".
- Staged the 7 spec paths + `scripts/pilot-entry-gate.mjs` (deviation, see
  below) + force-added `.tgo/dispatch-47k/progress.md`; AGENTS.md,
  `.beads/interactions.jsonl`, all other `.tgo` files, `.cortexkit/` excluded.
  No push.
- Hash: TBD (recorded post-commit in the working copy).

### Deviation (spec-list omission, evidence-backed)
- Spec section 3 lists 7 source paths; `scripts/pilot-entry-gate.mjs` (the
  round-1/round-2 fail-closed folds, Horowitz-reviewed) is omitted. The listed
  `src/tests/dispatch-47k-stage-b.test.ts` pins the new script behavior
  (empty-fixture /absent/, extra-unknown /F99-FAKE-00/). Proof: with the
  script stashed, `node --test dist/tests/dispatch-47k-stage-b.test.js` fails
  (actual 0, expected 2). Committing the listed set alone lands a red HEAD
  against the spec's own 2877/0 gate — so the script rides in this commit.
  Revert-out is one path if Bernstein disagrees.
