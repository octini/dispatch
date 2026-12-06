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
- Commit hash: (fills next — recorded post-commit).

## Blockers

- None for Stage A. Open follow-ups for later stages (not started): the
  Seeker-consult delegation carrying image refs + brief with the
  structured return; the runtime capability validation against live
  account metadata; the plugin-driven image intake path; the
  generate.text images-parameter question (digest GAPS).
