# dispatch-8iv — thread F7 model preset through BOTH bootstrap sites

## Objective
Thread the `preset` from one source through BOTH `agentsSignalsForLoad` and
`makeMergeAgentsConfigEffect` together. Small refactor; no behavior change
today (default stays `none`; no production caller passes a preset yet). When
production wiring connects a preset, it must pass at BOTH sites together, or a
preset-pinned config read by a later bootstrap re-run assesses as `modified` →
avoidable user-edit-wins disclosure.

## Touch set
- `src/v2/config-install.ts`
  - `agentsSignalsForLoad(load, preset = "none")` → forwards to
    `assessAgentsEntry(load.parsed, preset)` (was default `"none"`).
  - `bindAgentsConfig(resolved, preset = "none")` → forwards to
    `agentsSignalsForLoad(load, preset)`.
  - `makeMergeAgentsConfigEffect({..., preset?: ModelPresetId })` → forwards
    `preset ?? "none"` to `installAgentsConfig`.
  - `AgentsSetupInput.preset?: ModelPresetId` (new, optional) — the one source.
  - `runBootstrapWithAgentsConfig` reads `input.preset ?? "none"` once and
    passes it to BOTH `bindAgentsConfig` and `makeMergeAgentsConfigEffect`.
- `src/tests/v2-config-install.test.ts` — new `describe` block
  "config-install PRESET THREADING (dispatch-8iv)": 4 tests.
- Verified pre-existing hmq-gap tests (commit 08cd713, not duplicated):
  - "preset personal skips the whole key when non-model content diverges
    (user prompt edit wins, model NOT injected)"
  - "preset personal keeps a user model already equal to the preset value:
    present, no skip, no duplicate write"

## Decisions
- Defaults keep current behavior: every new `preset` param defaults to
  `"none"`; `AgentsSetupInput.preset` is optional; omitted ≡ explicit
  `"none"` (asserted in tests). No production caller changes.
- Mismatched-preset rerun status is `skipped-user-edit` (merge leg runs the
  effect, effect finds only whole-key conflicts → user-edit-wins), not `ran`:
  the avoidable disclosure this threading removes. Same-preset rerun is
  `skipped-setup` with zero writes and no divergence disclosures.

## Blockers
- None. `edit` tool AFT-persistence outage during session (format-version
  mismatch); applied surgical edits via python3 instead. No commit, no deploy,
  no symlink swap per spec; Horowitz review follows.

## Status
- DONE. Gates: `npx tsc --noEmit` exit 0; `npm test` 1937 pass / 0 fail
  (baseline 1933 + 4 new).

## Commit + deploy (2026-12-05)

- Gates: `npm test` 1937 pass / 0 fail, 527 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files + deployed-layout resolve check); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; deps/v2 symlink intact (-> dispatch-dist); service restarted on port 49378 (old PID 85154 killed, supervisor auto-relaunched new PID 89925 LISTEN, live-244 env verified); poll gate `/tmp/pollgate.sh` POLL_PASS iter=3, `api plugin.list` 106 total / 0 failed, dispatch active.
- Commit: <hash> - "dispatch-8iv: F7 preset threaded through bootstrap need-detection + merge effect from one source; Horowitz READY". Staged exactly `src/v2/config-install.ts`, `src/tests/v2-config-install.test.ts`, `.tgo/dispatch-8iv/progress.md` (force-added); `git show --name-only` matches; AGENTS.md, `.beads/interactions.jsonl`, all other `.tgo` files excluded. No push.

Status: committed + deployed, Horowitz READY.
