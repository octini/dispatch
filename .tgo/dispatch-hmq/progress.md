# dispatch-hmq — F7 v1 model-assignment slice (personal path, OpenCode Go)

## Objective

Implement the 2026-12-05 user decision: installer-applied per-seat model
pins (`personal`/`work` presets, default `none`), tests, docs, live apply
on dispatch-live-244, service restart + gate, headless smoke. No commit
(Horowitz review follows).

## Touch set

- `src/v2/agents.ts` — `model?: string` on `DispatchAgentDefinition`;
  `ModelPresetId`, `ModelPreset`, `PERSONAL_MODEL_PRESET`,
  `WORK_MODEL_PRESET`, `MODEL_PRESETS`; preset param on
  `agentForSeat`/`dispatchAgents`/`dispatchAgentsConfig`;
  `mergeAgentsIntoConfig(existing, preset)` with per-field model merge;
  `assessAgentsEntry(existing, preset)` threads the preset.
- `src/v2/config-install.ts` — `InstallAgentsConfigInput.preset`
  (`personal`/`work`/`none`, default `none`); threaded into the pure merge.
- `src/tests/v2-agents.test.ts` — 6 new tests (exact strings, zero-model
  default, per-agent pins, backups-as-data).
- `src/tests/v2-config-install.test.ts` — 6 new tests (personal/work
  create, none unchanged, user model preserved, no-other-keys-changed,
  idempotent rerun).
- `docs/features/models-presets.md` — header status: assignment-table
  slice IMPLEMENTED 2026-12-05; backup-dispatch/disclosure/probes FUTURE.
- `docs/DECISIONS.md` — F7 digest item 8, dated 2026-12-05 row.
- STRINGS.md — no delta: no new user-facing strings (model-conflict
  disclosure reuses the registered
  `` `${path} differs ...; user edit wins, kept` `` template with a new
  path argument only).

## Decisions

- Work-path SKU strings recorded verbatim in F7-spec notation
  (`Astra (xhigh)`, `Luna (max)`, `Sol`, `Terra`) as UNPINNED data
  (F7-MP-10); never applied by default.
- Whole-agent user-edit-wins preserved: non-model divergence still skips
  the whole key; only otherwise-matching agents get the model-field pass.
- Fix during implementation: the missing-file branch initially dropped the
  preset on recursion (`mergeAgentsIntoConfig({})`); now passes `preset`
  through. Caught by the new tests before gates.

## Status

- Gates: `npm test` 1931/1931 pass (touched files 41/41);
  `npx tsc --noEmit` clean.
- Live: `/Users/ryan/opencode/dispatch-live-244/config/opencode.json`
  backed up to `opencode.json.bak-hmq`; installer merge
  (`preset: "personal"`) applied exactly the four
  `agents.<seat>.model` fields, skipped none, no disclosures; non-model
  content verified byte-identical to the backup.
- Service 49378 restarted; gate 106 total / 0 failed, dispatch active
  (re-polled after smokes: still 106/0).
- Smoke 1 (`--agent dispatcher --model opencode-go/glm-5.3-flash`,
  `hmq-smoke`, `ses_db77be17fffeYfWaQlOyvFc4nP`): HMQ-SMOKE-OK;
  record `agent=dispatcher model={"id":"glm-5.3-flash",
  "providerID":"opencode-go"}`.
- Smoke 2 (session model `deepseek-v4.1-flash` vs agent pin
  `glm-5.3-flash`, `hmq-smoke2`): record shows deepseek — the explicit
  session `--model` flag wins in the session record, NOT the agent pin.
- Smoke 3 (no `--model`, `hmq-smoke3`): record `model=None` (session
  column stamps overrides only); reasoning-token fingerprint (130) matches
  the GLM run (133) vs the DeepSeek run (0) — consistent with the agent
  pin serving as the default. Host log records CLI args only, so this leg
  is circumstantial, recorded as such.
- No commit, no symlink swap, no secrets touched.

## Blockers

- None. Open finding for Horowitz: the spec's parenthetical ("agent
  model wins over session model") is NOT confirmed — evidence shows the
  session flag overrides the agent pin; the agent pin reads as the default.

## Commit + redeploy 2026-12-05 (Horowitz review-specified additions folded in)

- Doc fixes: header status carries the pin-as-default limitation sentence
  (host per-agent default; explicit `--model` overrides per session; hard
  per-seat enforcement stays the F7 modelScope probe); F7-MP-01 carries the
  work-path unpinned clause (Copilot strings verbatim, unpinned, F7-MP-10).
- Tests (+2): divergent-rest whole-key skip under preset (user-edited prompt
  -> model NOT injected, skip-with-disclosure); user model already equal to
  the preset value -> present, no skip, no duplicate write.
- Gates: `npm test` 1933/1933 pass; `npx tsc --noEmit` clean.
- Deploy: rebuilt (`npm run build`, closure gate 9 files + resolve-check
  pass); `dist/v2/*` -> `deps/dispatch-dist/` and the 9-file closure ->
  `deps/` root; `diff -r` identical both targets; `node --check`
  dispatch-adapter clean; v2 symlink intact; service restarted (old PID
  82136 -> new PID 85154); `plugin.list` gate 106 total / 0 failed,
  dispatch active.
- Live config untouched (four model fields already present; no merge rerun).
