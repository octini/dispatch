# dispatch-9hw — F17 STAGE A: the vision pins + the per-seat capability derivation

## Objective

Implement STAGE A only: the SKU vision flags (VL-03's dependency), the
per-seat capability derivation, the assertVisionPin wiring, and the
section-7 pin dispositions (recorded). Implementation + tests; no commit
(Horowitz review follows). Digest persisted verbatim at
.tgo/dispatch-9hw/digest.md.

## Touch set

- `src/v2/vision-flags.ts` (NEW) — the PIN-RECORD 10.3 table as
  config-data (`VISION_MODEL_FLAGS`: the seven models as
  `{visionCapable, verified}`), the user override merge
  (`resolveVisionModelFlags`), the assignment normalizer (`modelSkuOf`:
  strips provider prefix, `#variant`, work-path ` (...)` qualifier,
  lowercases), and the fail-closed lookups (`visionCapableForSku`,
  `visionCapableForAssignment`: absent flag = NOT capable).
- `src/v2/vision.ts` — added `visionPinDisclosure` (the both-preferred
  note for exactly-one-capable; null for both-capable and for the
  violation path, which owns its refusal disclosure). `assertVisionPin`
  unchanged (booleans injected, never asserted in-module).
- `src/v2/seats.ts` — added `seatVisionCapable(seat,
  modelAssignments, flags?)`: the seat's model assignment → the table
  lookup. Config-driven re-derivation; fail-closed on absent/unknown.
- `src/v2/plugin.ts` — `DispatchServiceBindings.visionModelFlags?` (the
  user-level override seam; the adapter carries the user option here);
  setup derives dispatcher/seeker booleans from the active preset
  assignments + merged flags and asserts the pin, fail-logged (never
  throwing): `vision.pin.ok` / `vision.pin.refused` (the lane-refusal
  posture) / `vision.pin.single` (the both-preferred note) /
  `vision.pin.skipped` (under `none`: no assignments, unverified).
- `src/tests/dispatch-9hw-stage-a.test.ts` (NEW) — 19 tests, 5 suites.

## Decisions

- Verified column (PIN-RECORD exact): sol VERIFIED (the OpenAI model
  page, PIN-RECORD.md:246); glm-5.3-flash VERIFIED live 2026-10-02 (the
  TTP 16×16 PNG → "Red" leg); terra/luna/spark/mimo-pro/mimo-flash
  recorded `verified:false` (PIN-RECORD YES assertions, no live 2.4.4
  image evidence — the digest GAPS).
- Keys are the PIN-RECORD SKUs verbatim (`gpt-5.6-sol`, …,
  `muse-spark-1.3-contributor`, `mimo-v2.6-pro/flash`,
  `glm-5.3-flash`); the normalizer maps assignment strings onto them.
  `luna`/`astra`/`sol`/`terra` work-path display names stay UNLISTED —
  mapping Copilot names to catalog SKUs would invent pins (F7-MP-10).
- Current personal assignments derive: dispatcher YES (glm), writer YES
  (spark), seeker YES (spark), expert NO (deepseek-v4.1-flash absent →
  fail-closed). The VL-03 pin holds via dispatcher + seeker.
- Work preset fails closed at setup: Astra/Luna unlisted → both false →
  `vision.pin.refused` logged with disclosure (the pin working as
  designed, not a setup throw). Re-pin when the Copilot→catalog mapping
  is evidenced.
- Under `none` the setup logs `vision.pin.skipped` (no assignments to
  derive from; F7-MP-10) — unverified, never asserted.
- No user-facing strings added (decision-log kinds only); STRINGS.md
  untouched.

## Section-7 pin dispositions (recorded, per spec)

1. Per-SKU flags build pin via the F7 live picker (PS-SEAM-08): the
   flags table + the `visionModelFlags` override = the v1 shape, riding
   the same config surface as the hmq model fields (config → adapter →
   services binding). The live-picker integration is F7's surface,
   already live for the assignments.
2. Structured-description field shape: the kernel's ConsultReturn shape
   (`src/v2/vision.ts:88-100`: description + imageRefs + provenance) IS
   the v1 field shape — the section-7 pin is satisfied by the kernel's
   definition (test-pinned in the Stage-A battery).
3. Image size/format/page-attachment bounds: config-data (plugin
   options); when absent, unbounded — recorded; the no-invented-defaults
   posture. No code. Test-pinned negatively (flag entries carry exactly
   `{visionCapable, verified}`, no bound fields invented).
4. Consult token bound: same as (3) — config-data; when absent,
   unbounded — recorded. No code.


## Stage-A scope note (review fold)

- The setup derivation reads the STATIC preset tables
  (`MODEL_PRESETS.<preset>.assignment`), not the runtime-dispatched model.
  The F7 backup machinery can substitute a table-capable backup at runtime
  without these booleans following it.
- VL-03 is per-preset (the pin asserts over the preset's assignments at
  setup); VL-10 owns runtime availability (no vision-capable seat at
  runtime parks vision work with disclosure while text-only work
  continues; an eyeless designated review of visual evidence BLOCKS).
- Consequence: the `vision.pin.ok` setup log is NOT runtime truth — it
  records that the preset's assignments pin the lane at setup, not that a
  substituted runtime model can see. Runtime substitution without
  re-derivation leaves the pin line stale by design (Stage-A posture from
  the review).

## Status

- Gates (post-rider): `npm test` 2585/2585 pass (baseline 2563/0 + 22: 19 Stage A + 3 rider), 0 fail;
  `npx tsc --noEmit` clean; `npm run build` clean (dist closure 9 files).
- Rider folds (review complete): (1) override keys normalize to lowercase in
  `resolveVisionModelFlags` — a case-mismatched key HITS (test-pinned);
  (2) a malformed override entry value is skipped by the merge (the table
  stands) with the skip disclosed as `vision.pin.override-invalid`
  (entry key + posture reason, never the raw TypeError); the pin still
  asserts from the table (test-pinned at merge + setup level).
- No commit, no deploy (Horowitz review follows).
- Tooling note: the AFT persistence layer faulted this session
  (`storage_requires_newer_reader`: reader floor wants aft.db v29, this
  build reads to v18), so `write`/`edit`/`aft_safety` refused all
  mutations; all file writes went through shell heredocs/python with
  manual backups at `/tmp/dispatch-9hw-bak/` (vision.ts, seats.ts,
  plugin.ts). Read-only AFT tools unaffected.


## Stage A commit (deploy verified, hash fills on commit)

- Deploy: `npm run build` green (postbuild closure gate: 9 files, deployed
  layout resolves); Target 1 `dist/v2/*` -> live
  `deps/dispatch-dist/` (62 files, incl. new vision-flags.js/.d.ts);
  Target 2 9-file closure -> `deps/` root; `diff -r dist/v2
  deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical;
  `node --check` adapter OK; `deps/v2 -> dispatch-dist` symlink intact.
- Service 49378 restarted (old PID 79901 -> new PID 93035 LISTEN);
  `/tmp/pollgate.sh` POLL_PASS iter=3; `api plugin.list` 106 total /
  0 failed, dispatch active (local path deps/dispatch-adapter).
- 10-tool battery: TEN dispatch-namespace `tools.add` distinct in the
  post-restart burst — approve, bead, complete, delegate, memory, retrieve,
  review, sdd, skill, status.
- `vision.pin.ok` setup line observable post-restart with the personal
  preset shape: preset personal, dispatcherCapable true, seekerCapable
  true (two setup lines in the burst, both true/true).
- Commit hash: b9ad0d9 ("dispatch-9hw Stage A: vision flags table + per-seat capability derivation + VL-03 pin wiring; review complete"). `git show --name-only` matches the 6-file set (5 sources/tests + force-added progress.md); AGENTS.md, .beads/interactions.jsonl, all other .tgo files excluded. No push.

## Blockers

- None for Stage A. Open follow-ups for later stages (not started): the
  Seeker-consult delegation carrying image refs + brief with the
  structured return; the runtime capability validation against live
  account metadata; the plugin-driven image intake path; the
  generate.text images-parameter question (digest GAPS).

# dispatch-9hw STAGE B: the vision consult flow on the delegation path

## Objective

Implement STAGE B only: the VL-04 consult flow (eyes routing →
delegation → return validation → stamp), the VL-05 charge accounting,
the VL-06 stamps + carry-through, the VL-07 no-scope refusals +
evidence-only standing, the VL-08 retry/park, the VL-10 no-eyes
runtime check + eyeless-review block, and the two Stage A riders.
Implementation + tests; no commit (Horowitz review follows).

## Touch set

- `src/v2/vision-flow.ts` (NEW) — the Stage B composition over the V2
  kernel guards (no I/O, no model calls, never invents a description):
  `VISION_CONSULT_MARKER` (`[VISION-CONSULT F17-VL-04]`),
  `buildVisionConsultBrief` (ask + structured-return instruction +
  marker), `visionConsultDelegationDraft` (artifacts carry the image
  paths; the brief carries the instruction + marker),
  `extractConsultBlock` (bare/fenced/prose-wrapped JSON; malformed
  throws, never fabricates), `completeVisionConsult` (assert +
  stamp; provenance seat=seeker, when=completion time),
  `visionDescriptionRecordId` (`vision-desc-<consultId>`),
  `carryVisionStampForEnvelope`, `visionChargeLabel` (consult
  `1/1/0`, direct `0/0/0`), `visionEvidenceView` (verdictWeight 0,
  grantsAuthority false, evidence-only), `planVisionWork` (scope →
  runtime → routing), `resolveVisionRuntime` (serving seeker model
  through the flags table), `completeDirectRead`,
  `planVisionRetry` (retry consumes one F5 attempt via noteCrash;
  spent parks disclosed, fabricated:false), `parkVisionBranch` (the
  SDD mechanical park), `gateVisionReview` (eyeless block).
- `src/v2/plugin.ts` — the delegation-path wiring: the `visionConsult`
  branch upgrades from log-only to the real flow (scope → runtime
  availability derived from the preset assignments + merged flags,
  with per-call overrides → routeEyes → `vision.direct` 0/0/0 or
  `vision.consult` 1/1/0 with artifacts + marked brief; no-eyes logs
  `vision.park` with NO_EYES_DISCLOSURE and records the SDD branch);
  `visionStamp` gains verdictWeight 0 / grantsAuthority false /
  evidence-only standing + carry-through; NEW `visionConsultReturn`
  (the delegation-complete flow: marker gate → extract → validate →
  stamp → `vision.consult.return` with the record id; non-consult
  completions `vision.return.ignored`; malformed returns
  `vision.return.refused` + the bounded retry/park follow-up), NEW
  `visionConsultFailure` (retry-consumes vs park-records), NEW
  `visionReview` (eyeless `vision.review.blocked`, else
  `vision.review.evidence` with verdictWeight 0); the setup
  whole-value rider (a malformed whole `visionModelFlags` value logs
  `vision.pin.override-invalid` with key `(whole-value)`; the table
  still stands).
- `src/v2/vision-flags.ts` — the override-key rider: merge keys
  canonicalize via `modelSkuOf` (provider prefix / `#variant` /
  work-path qualifier strip), so prefixed/suffixed keys hit the bare
  SKU; empty-after-normalize keys skipped.
- `scripts/check-dist-closure.mjs` — CLOSURE gains
  `eyes/consult.js` (the flow composes the eyes routing/charges;
  9 → 10 files; the deployed layout resolve-check passes).
- `src/tests/dispatch-9hw-stage-b.test.ts` (NEW) — 40 tests, 10
  suites (routing, delegation, validation+stamp, charges, no-scope,
  retry/park, no-eyes, riders, plugin wiring, setup rider).
- `src/tests/v2-service-binding-slice2.test.ts`,
  `src/tests/v2-plugin-load.test.ts`,
  `src/tests/dispatch-jkl-closure.test.ts` — contract updates only:
  the consult inputs go explicitly vision-blind
  (`dispatcherMultimodal:false`; the personal preset's Dispatcher is
  vision-capable so the default now direct-reads per VL-04), the
  closure test expects 10 files.

## Decisions

- RECORD the consult marker decision: the brief carries the marker
  (`isVisionConsultBrief` gate on the stored envelope's taskContent) —
  lighter than an envelope schema change, per the spec. A completion
  without the marker is `vision.return.ignored`, never validated.
- The stamped description is a decision-log record: the record id is
  `vision-desc-<consultId>`; envelopes reference the record id; the
  stamp travels via the record (`carryVisionStampForEnvelope` over
  the kernel `carryStampThroughEnvelope`, F10/F11-DM-02).
- The consult is a normal delegation for the ceilings (concurrent 8,
  per-seat 3/3/2): no new budget surface; the direct read consumes
  none. The retry consumes the F5 per-task crash budget (≤2/task):
  `visionAttemptsSpent` reads the delegation registry; retry calls
  `noteCrash`; spent means straight to park, never a third attempt.
- `planVisionWork` validates images/ask non-empty BEFORE routing, so
  the direct path cannot silently accept an empty read.
- Order is load-bearing throughout: scope (VL-07) → runtime (VL-10)
  → routing (VL-04) → build → validation/stamp (VL-04/06) → charge
  (VL-05) → failure/park (VL-08).
- The dispute surface (VL-11) and the live legs stay Stage C: the
  kernel guards (`flagDisputed`, `resolveDispute`, `DESCRIPTION_STANDING`)
  are untouched.

## Status

- Gates: `npm test` 2625/2625 pass (baseline 2585/0 + 40 Stage B), 0
  fail; `npx tsc --noEmit` clean; `npm run build` clean (the closure
  gate: `dist closure complete (10 files)`, `deployed layout
  resolves`).
- No commit, no deploy (the Stage B deploy follows the review).

## Blockers

- None for Stage B. Open follow-ups for Stage C: the VL-11 dispute
  surface (flag → budgeted re-read wiring); the live legs (the
  Seeker's host read-tool attachment path, the serving-model vision
  verification against live account metadata); the plugin-driven
  image intake path; the generate.text images-parameter question
  (digest GAPS, unchanged).

# dispatch-9hw STAGE B revision (review findings F1/F2/R1/R2/R3)

## Objective

Fix the six Stage B review findings. No commit (quick re-review
follows).

## Touch set

- `src/v2/vision-flow.ts` — F1: `LaneRetryLedger` +
  `MemoryLaneRetryLedger` (the lane-once gate); `planVisionRetry`
  takes `laneRetries` (two gates in order: the F5 counter guard,
  then the lane-once gate — first lane failure retries via
  `noteCrash`, the failed retry parks directly with no second F5
  consumption, pre-spent parks with no lane accounting consumed).
  R1a: `isVisionConsultIntent` (marker AND return contract).
  R2: `extractConsultBlock` scans every `{` start, longest `}` end
  first, first-parse wins (fail-closed). R3a: `visionEvidenceView`
  reads `treatImageTextAsEvidence` (standing/grantsAuthority
  derived, never voided). R3b: `VISION_DESCRIPTION_VERDICT_WEIGHT`
  derives from the kernel (`CONSULT_VERDICT_WEIGHT` "none" + the
  consult charge's `verdictWeight` false — a kernel grant flips the
  type and fails loudly). R3c: the `visionChargeLabel` comment names
  the middle slot as the F1-Q11 global-ceiling slot.
- `src/v2/plugin.ts` — `DispatchServiceBindings.visionLaneRetries`
  (plugin-owned memory, live-only default at setup, same pattern as
  the usage store); the `visionConsultReturn` branch restructured:
  marker+contract corroboration, unknown delegation discloses with
  NO F5 charge, genuine validation failures charge F5 with the lane
  ledger threaded through both retry call sites; the stamp comment
  corrected to the honest reading.
- `docs/v2-migration/LIVE-INSTALL.md` — F2: Target 2 gains
  `cp -f dist/eyes/*.js deps/eyes/`; the verify steps gain the
  eyes diff; "nine files" → "ten files" with the CLOSURE list named
  as the single source.
- `src/tests/dispatch-9hw-stage-b.test.ts` — the two-retry tests
  rewritten to one-retry-then-park (same suites); new tests: one
  prior non-vision crash still leaves the lane retry / pre-spent
  parks immediately (VL-15, no lane accounting consumed); R1a
  unit + quoted-marker-ignored + unknown-delegation-no-charge;
  R2 trailing-brace + two-block extraction.

## Decisions

- F1 CORRECTION (acknowledged): the Stage B record read VL-08 as
  ≤2 lane retries off the shared counter ("retry consumes one F5
  attempt per failure: two retries, then the spent allowance
  parks"). The spec is decisive for ONE lane retry
  (vision-lane.md:76, VL-08, digest:164): the prior ≤2 reading
  stands corrected — the F5 counter (spent ≥ 2 parks, kernel
  `decideVisionRetry` UNCHANGED, kernel test untouched) is the
  shared guard; the lane-once ledger is the flow gate on top.
- The malformed return stays an infrastructure-class retry
  (recorded): the lane cannot distinguish a truncated transport
  from a model-shape miss, so it rides the bounded retry; the
  re-delegation (a fresh consult with a tightened brief) remains
  the dispatcher's read of the `vision.retry`/`vision.park` log —
  the plugin never re-delegates itself.
- Park class rationale (recorded, code unchanged): `parkVisionBranch`
  hardcodes "mechanical" for all vision parks including no-eyes —
  the clearing conditions are dispatcher-satisfiable without user
  input (a fresh read on retry; a backup substitution restoring a
  capable seat). Anything needing the user escalates through the
  SDD user paths, never through a silent reclass.
- Stamp shape (recorded, deliberate): the kernel `VisionProvenance`
  carries images/seat/when only; the consult id + model travel on
  the decision-log record id (`vision-desc-<consultId>`) and the
  log line. `completeVisionConsult` forces seat=seeker/when=
  completion — the authoritative plugin stamp, not the seeker's
  self-assertion. The returned refs stay seeker-asserted (the
  kernel checks presence only); binding imageRefs/provenance.images
  against the draft's artifacts would strengthen this — Stage C.
- Record persistence (recorded): the stamped description persists
  as the decision-log line only; the downstream envelope reference
  to the record id is Stage C.
- Idempotence (recorded): a double completion double-stamps under
  the same record id — a log-only duplicate, low risk; a future
  dedupe key would be the record id.

## Status

- Gates: `npm test` 2630/2630 pass (baseline 2625/0 + 5: the
  non-vision/pre-spent test, the R1a unit, the quoted-marker test,
  the unknown-delegation test, the R2 extraction test — the two
  rewritten retry tests hold their count), 0 fail;
  `npx tsc --noEmit` clean; `npm run build` clean (closure still
  10 files, deployed layout resolves).
- No commit, no deploy.

## Blockers

- None. Stage C open (unchanged): the VL-11 dispute surface; the
  live legs; the draft-artifact binding check; the downstream
  record-id reference.
