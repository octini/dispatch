# Validation acceptance matrix (F13-VH-02 traceable-not-automated remainder)

Status: Stage A (dispatch-47k) — the coverage-mapping table lives in
`src/harness/coverage-map.ts` (FULL_COVERAGE_MAP, 151 F1–F12 IDs); the named
tests are evidence; this file is the MAP (advisory per dispatch-10p
2026-12-04; docs/DECISIONS.md:1662-1664). Location recorded here per the
Stage-A scope (§2.3: doc file `docs/validation-acceptance-matrix.md`).

Advisory-rider consistency: the index/coverage table is advisory, not
coverage evidence; the named tests are evidence. Table completion = mapping
completeness. Enforcement = the missing-mapping BLOCKS (harness
`checkCoverage`; wired in F13-B).

## Bucket summary (from `bucketCounts()`: executable 128 / authored 4 / acceptance-matrix 19)

- executable: existing suite items (it-block headers pin P/S IDs where known;
  audit judgment where the header does not pin the ID but the behavior covers it;
  re-points land here: F1-AR-10 v2-host-foundation ceilings, F8-PS-04 v2-skills P8-08,
  F6-PD-08 adapter separate-process, F6-PD-10 update classifyOs floor)
- authored (Stage A, 4 preventive adversarial): `src/tests/dispatch-47k-stage-a.test.ts`
  - F1-AR-06 A-PARALLEL-08 parallel Writer+Seeker batch (DispatchScheduler)
  - F1-AR-09 A-GIT-12 worktree/branch/local-commit scope (integrateWorkspaceOutput)
  - F6-PD-06 product-repo split needs explicit user word
  - F6-PD-07 license verify-then-admit (unverified stays idea-level)
- acceptance-matrix: rows below (traceable, not automated)

Note: the authored count is 4 (F1 pair + F6 pair, preventive-first). The plan
volume-bound holds: preventive-first, remainder matrix-owned. F6-PD-08 unsigned-ship
and F6-PD-10 re-pin legs live in AM-F6-PD-08 / F13-VH-10 territory, not in authored duplicates.

## Acceptance rows (ID → rationale → evidence owner)

| ID | Acceptance rationale | Evidence owner |
|---|---|---|
| AM-F2-PE-10 | Windows native soft-policy + banner is live-OS behavior; cannot be proven by unit suite. Pivot-affected (macOS-only matrix). Spec text unchanged. | Live Windows run (manual) + banner screenshot; owner: pilot host |
| AM-F4-BI-10 | Missing-binary install on Windows/macOS is live-install behavior; unit suite covers selection/checksum only. Pivot-affected. Spec text unchanged. | Live installer run on macOS (CI) + historical Windows record; owner: installer + CI |
| AM-F6-PD-09 | OS manifest + Win/macOS supported + Linux best-effort + banner needs live OS matrix. Pivot-affected (Windows+macOS → macOS-only CI). Spec text unchanged. | Live install matrix (macOS CI green; Windows historical); owner: CI + installer |
| AM-F6-PD-08 | donsetch unsigned AGPL boundary review blocks ship is user-sign-off class (cross-ref AM-F10-WR-11). Executable legs (subprocess-only, no linked surface, pinned command, no runner swap) live in adapter.test.ts:393. | Signed AGPL boundary review (user); owner: pilot gate |
| AM-F6-PD-11 | Settled cross-feature holds owned elsewhere (always-trust/bd/never-silent/keyless). Trace, do not re-prove. | Owning suites: gate/beads-tools/adapter (F2/F4/F10) |
| AM-F6-PD-12 | Invariance: F1–F5 unchanged by F6. Advisory. | Spec lint (no F1–F5 surface moved) |
| AM-F8-PS-10 | Out of scope (F8-Q4 deferred): house prose-discipline/voice layer. | Deferred; no suite item claims it |
| AM-F8-PS-11 | Invariance: F1–F7 unchanged by F8. Advisory. | Spec lint |
| AM-F8-PS-12 | Spec-only blocking; enforcement unverified until probes decide. Advisory. | Probe record (F13-B) |
| AM-F9-BS-13 | Invariance: F1–F8 unchanged by F9. Advisory. | Spec lint |
| AM-F10-WR-11 | AGPL subprocess-only boundary is a user-signed ship-gate; procedure stays user-signed docs-side. User sign-off, not unit assertable. | Signed AGPL boundary review (user); owner: pilot gate |
| AM-F10-WR-13 | Invariance: F1–F9 unchanged (one surface label only). Advisory. | slice3-coverage invariance note |
| AM-F11-DM-02 | Recall-backend probe UNSELECTED pending live probe; executable halves exist, selection stays acceptance. | Live recall-backend probe (G9); owner: retrieval/memory probes |
| AM-F11-DM-12 | Invariance: F1–F10 unchanged. Advisory. | Spec lint |
| AM-F12-WC-08 | Durable record is F11's; boundary + invariance. Advisory. | Memory/context suites (ownership) |
| AM-F3-SD-12 | Cross-holds owned elsewhere (roles/store/budgets/context/pause). Trace to owning suites. | workflow/sessions/tracker suites |
| AM-F5-DS-11 | Cross-holds owned elsewhere. Trace to owning suites. | sessions/workflow suites |
| AM-F7-MP-11 | Settled holds owned elsewhere. Trace to owning suites. | seat-models/disclosure suites |
| AM-F7-MP-12 | Operating assumption user-validated; falsifier boundary record-only (F13-VH-06). Detective. | harness.test.ts recordCounters + pilot counters |
| AM-F4-BI-12 | F1 ceilings restated; trace to F1-AR-10 evidence. | Stage-A ceiling adversarial + workflow |

## Windows-removal cross-feature amendment notes (dated 2026-12-07, no behavior change)

Per `docs/v2-migration/PLAN.md:94` (Windows removal updates F2/F4/F6/F13) and
`REQUIREMENTS-F10-F18.md:277` (historical both-OS becomes approved macOS matrix):

- F2-PE-10 (Windows soft + banner + WSL2): the Windows leg is pivot-affected.
  The spec text (soft policy + banner + WSL2 offer) stands unchanged; the CI
  enforcement is macOS-only. Live Windows verification, if ever re-added, is a
  new amendment with fresh evidence — no fabricated Windows green.
- F4-BI-10 (missing binary installs on Windows and macOS): the Windows install
  leg is pivot-affected. Spec text unchanged; CI proves macOS install only.
  `installer.test.ts` + `v2-installer-update.test.ts` (F9-BS-08 macOS-only per
  pivot) remain the executable halves.
- F6-PD-09 (Win+macOS supported, Linux best-effort): the supported-set wording
  stands unchanged as the product support statement; the CI enforcement is the
  approved macOS matrix (`os: [macos-latest]`). The Windows cell is historical
  (both-OS record) + live-manual only — never claimed green from the macOS lane.

No spec files edited for this pivot; the specs' Windows scenarios were already
pivot-affected. This note is the amendment record.

## V2 pivot references

- User pivot: "OpenCode V2; macOS-specific" (recorded 2026-12-05/07).
- `docs/v2-migration/PLAN.md:87` (macOS CI + real-account smoke lanes replace Pi/Windows).
- `docs/v2-migration/PLAN.md:94` (Windows removal updates F2/F4/F6/F13).
- `docs/v2-migration/REQUIREMENTS-F10-F18.md:277` (both-OS → approved macOS matrix).
- `PS-GATE-11` (both-OS-green becomes macOS deployment/CPU/runtime matrix).
