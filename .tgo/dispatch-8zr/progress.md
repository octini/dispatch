# dispatch-8zr + dispatch-10p rider — progress

## Objective
- 8zr-1: make `npm run build` output deploy-complete (no manual closure step).
- 8zr-2: triple-skip duplication verdict against current live logs.
- 10p: mark the coverage index advisory explicitly (one DECISIONS.md row + one feature-doc line).

## Touch set
- `scripts/check-dist-closure.mjs` (new): postbuild assert of the 9-file dist-root closure.
- `package.json`: +1 line (`postbuild: node scripts/check-dist-closure.mjs`).
- `docs/v2-migration/LIVE-INSTALL.md`: new `## Deploy` two-target section; Paths bullet points at it.
- `docs/features/validation-harness.md` §2.2: advisory-status line (dispatch-10p).
- `docs/DECISIONS.md`: `## Coverage index advisory status` row (dispatch-10p).
- No `src/` changes. No commit, no symlink swap, no secrets.

## Decisions
- Consumer assessment: exactly ONE V2 runtime consumer of the closure —
  `src/v2/session-bootstrap.ts` imports 7 names from `../pi-bootstrap.js`.
  V1 runtime consumer `src/pi-entry.ts` uses the same module
  (`bridgePackageRoot, maybeBootstrap, readBootstrapParks, readBridgeVersion,
  realRunner`). Chain: `pi-bootstrap.js` → `./bootstrap/index.js` + `./prompt.js`
  → `./seat-models.js` + `./seats/*` → `../tool-surface.js`.
- Chosen option: (b) shared-with-V1. Moving the closure into `src/v2/` would
  fork sources V1 still needs (two truths for marker strings). No copy step
  was needed: `tsc` already emits the closure at the dist root; the gap was
  purely the deploy procedure copying `dist/v2` alone. The build-side addition
  is a `postbuild` assert (fails the build if the closure ever strands),
  plus the documented two-target deploy.
- Deploy simulation (/tmp/deploysim, fresh layout per the new procedure):
  `diff -r` identical both targets; `node --check` adapter OK;
  `session-bootstrap.js` dynamic import resolves (15 exports).
- Duplication verdict (8zr-2): NO CHANGE NEEDED — fixed-by-c1b. Current
  `dispatch-live244.jsonl` (3716 lines) has ZERO `bootstrap.skipped` events;
  all 184 `bootstrap.*` events have unique (t, kind, sessionID, message)
  keys (0 exact dups). Epoch/abort fix live: 114 `setup.epoch*` events incl.
  `setup.epoch.superseded` e.g. `{"t":"2026-12-03T23:29:33.222Z",
  "kind":"setup.epoch.superseded","data":{"epoch":2}}`; bead dispatch-c1b
  closed ("duplicate-setup epoch/abort fix verified 14/14 synthetic").
- 10p: index locations are `src/tests/slice{3,4,5}-coverage.test.ts`
  (slice4/5 carry the prose-only Record line; slice3 lacks it — see Gaps) and
  the F13-VH-02 mapping table (`validation-harness.md` §2.2, now annotated).

## Blockers
- AFT write/edit tools down this session (persistence version fault:
  reader floor requires aft.db v29, build reads to 18). All file edits done
  via shell heredocs; diffs verified surgical via `git diff`.
- 1 pre-existing test failure (see Status) — unrelated to this diff
  (no `src/` or test files touched; fails on pristine-src rebuild).

## Status
- COMPLETE, pending Horowitz review of the build change.
- Gates: `npm run build` clean (postbuild: "dist closure complete (9 files)");
  `npx tsc --noEmit` clean; `npm test`: 1405 tests, 1404 pass, 1 fail
  (`pi-delegate-f5.test.js:368` reuse-notice regex — pre-existing,
  asserts `ok: dispatch_task` but got the F3-SD-01 combined-approval park).
- Live load: deployed to live-244 per NEW procedure, both targets
  `diff -r` identical, `node --check` adapter OK, service restarted on 49378,
  poll gate attempt 4: plugin.list 106 total / 0 failed, dispatch active.
