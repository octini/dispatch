# Dispatch

Dispatch is the control plane for multi-agent work on OpenCode — not a prompt pack. It plans through a Dispatcher, executes through bounded specialist seats, and records everything in Beads. Status: v1, macOS, OpenCode 2.4.4.

This README is the release entry point (dispatch-92j post-release; tag v0.1.0). Normative detail lives in `docs/features/` (the 18 feature specs), `docs/DECISIONS.md` (the decision record), `docs/PRD.md` (the product requirements), and `docs/v2-migration/LIVE-INSTALL.md` (the as-built install procedure). Where this README and a feature spec disagree, the feature spec governs (except the stale Stage-B banners, documented at line 7).

Note on stale banners: the headers in `docs/features/*.md` still carry Stage-B "FUTURE, not executed / No implementation" banners that predate the v1 build wave. The as-built evidence is `src/v2/` (36 modules), the live 2.4.4 root (106 plugins loaded, 0 failed, dispatch active), and the unit suites under `src/tests/`. The capability table below reports the as-built picture, not the stale banners.

## Philosophy

Four seats with ceilings: 3 Writers, 3 Seekers, 2 Experts, and a machine-wide cap of 8 active specialist invocations (`src/v2/seats.ts`, `src/v2/scheduler.ts`; F1Q9 per-project 3/3/2 ceilings + F1Q11 machine-wide cap-8 in `docs/DECISIONS.md`). Ceilings limit; they never obligate.

- The Dispatcher plans and delegates and owns the tracker. It holds exclusive Beads lifecycle mutation through typed validated tools, never unrestricted shell.
- The Writer is the sole seat that edits project files.
- The Seeker researches read-only. The Expert reviews read-only.
- The Dispatcher cannot edit files or run shell itself; it acts only through typed tools (`dispatch_delegate`, `dispatch_bead`, `dispatch_review`, and siblings in `src/v2/tools.ts`).

Spec-driven drift control: one approval covers outcome, scope, acceptance, and consequences; every deviation is disclosed, material or uncertain deviations park the affected branch, and re-approval is required when the covered set changes (F3 in `docs/features/sdd-workflow.md`). Beads is the only tracker; issues hold hash pointers to repo-file specs. Each dispatch carries a full envelope (identity, task content, applicable requirements and prohibitions, verbatim excerpts with provenance, artifacts, validated authority, return contract). The review council — three tool-less lenses (risk, quality, structure), 2/3 majority binds — covers designated reviews (F16 in `docs/features/review-council.md`).

## Capability matrix

"Implemented" means the source exists in `src/v2/` (or `src/harness/` or `src/eyes/` or `src/adapter/`) and loads in the live root. Verification evidence is cited per row; where it is thin, the row says so.

| Feature | State | Note |
|---|---|---|
| F1 Agent roles (`docs/features/agent-roles.md`) | implemented + live-verified | Seats table, delegation envelopes, ceilings enforced; 16 agents on the live 2.4.4 root (`dispatch-live debug agents`; `src/v2/seats.ts`, `src/v2/delegation.ts`). |
| F2 Permissions (`docs/features/permissions.md`) | implemented | Fixed integrity safeguards plus per-seat policies, deny floors, degraded banner (`src/v2/self-update.ts`, F6-PD-09); capability-aware AFT addendum F2-PE-13 (`src/v2/authority-gate.ts`). Per-rule live proof not re-verified. |
| F3 SDD machinery (`docs/features/sdd-workflow.md`) | implemented | Approval gate, deviation classes, tiny-compact path, supersession and residual-risk acceptance (`src/v2/sdd.ts`). |
| F4 Beads (`docs/features/beads-integration.md`) | implemented + live-verified | Dispatcher-only mutations with ledger, outage bar, live-reconciliation rules; Beads work runs through `bd` against the live scope (`src/v2/beads.ts`, `docs/v2-migration/LIVE-INSTALL.md`). |
| F5 Delegated sessions (`docs/features/delegated-sessions.md`) | implemented | Resume gates, cancel scoping, crash budget (2 attempts/task), rollover checkpoints, handback retention (`src/v2/delegation.ts`). |
| F6 Distribution (`docs/features/platform-distribution.md`) | implemented + live-verified | Four-target deploy, install record, staging-and-swap self-update with next-restart activation; both live roots were built this way (`scripts/`, `src/v2/self-update.ts`, `src/v2/install-record.ts`). |
| F7 Assignments (`docs/features/models-presets.md`) | implemented (slice) + live-verified | Personal-path assignments ship as installer-applied preset data (Dispatcher GLM 5.3 Flash, Writer/Seeker Muse Spark 1.3, Expert DeepSeek V4.1 Flash; user decision 2026-12-05 in `docs/DECISIONS.md`). Backups are data-only; a pre-existing user `model` key is user-owned and preserved (F7-MP-09; `src/v2/agents.ts`, `src/v2/config-install.ts`). |
| F8 Skill bodies (`docs/features/prose-skills.md`) | implemented + live-verified | Seat skill roster with lean prompt budgets and lazy loading; skill bodies deploy as Target 3 (`deps/skills/`) and the loader reads the artifact-root tree (`src/v2/skills.ts`, `docs/v2-migration/LIVE-INSTALL.md`). |
| F9 Bootstrap (`docs/features/bootstrap-init.md`) | implemented + live-verified | First-session bootstrap runs automatically in live root sessions (`src/v2/session-bootstrap.ts`). Live-verified on dispatch-igj 2026-11-26 (commit 8c15bed): headless fresh-boot smoke, `bootstrap.completed` with step1-git/step3-beads/step4-agents all ran (step2-settings is V1-only, skipped). The V1-era PIN-RECORD §12 smoke stays PENDING-LIVE on its own record: it needs a keyed model session (`No API key found` blocker). |
| F10 Retrieval (`docs/features/web-mcp-retrieval.md`) | implemented; lane-split verified | donsetch subprocess lane live-verified (serverInfo 4.3.3, four tools; `docs/AGPL-BOUNDARY-REVIEW.md` section 4). Option-B as-built chain (native websearch primary, Context7 docs; the Exa remote MCP is the keyless zero-paid primary — the code refuses any key on it ("zero-paid surface carries no key", `src/v2/retrieval.ts:71-73`)) is unit-covered (`src/tests/v2-retrieval-stage-b.test.ts`); the keyed BYOK half (Parallel/user-word diversity slots, F10-WR-06) and the G8 fallback tier are pending-choice (see residuals). |
| F11 Memory (`docs/features/durable-memory.md`) | implemented | Dual-vault file record, staged admission with verifier promotion, supersede-don't-overwrite, user-gated delete (`src/v2/memory-vault.ts`, `src/v2/memory-admission.ts`, `src/v2/memory-compile.ts`, `src/v2/memory-context.ts`). |
| F12 Compaction (`docs/features/working-context.md`) | implemented | Single compressor owner, Seeker archiver path, per-turn re-injection set, headless rule (`src/v2/magic-config.ts`, `src/v2/memory-context.ts`). Magic-compat probe status: RUN12A NOT VERIFIED → posture-A fallback per `docs/DECISIONS.md` item 5. |
| F13 Harness (`docs/features/validation-harness.md`) | implemented + unit-verified | Static S-suite plus pilot gates (5-leg entry, 4-leg exit) and rollback rule; live probes ride as skips (`src/tests/s-suite.test.ts`, `src/tests/harness.test.ts`, `src/release/index.ts`). Both-OS lane dropped per the macOS pivot (see residuals). |
| F14 Writing style (`docs/features/writing-style.md`) | implemented | Always-on core plus per-seat overlays, re-injected per turn (`src/v2/style.ts`). |
| F15 Claim detector (`docs/features/retrieval-discipline.md`) | implemented | Claim-trigger scope, procedure/claim split, layered enforcement, disclose-or-drop (`src/v2/claims-detector.ts`). |
| F16 Review council (`docs/features/review-council.md`) | implemented | Trigger decision, run records, snapshot/restore; only `dispatcher` + `dispatch_review` records (`src/v2/review.ts`). |
| F17 Vision consult (`docs/features/vision-lane.md`) | implemented; reliability open | Eyes flow with guards, flags, and registry (`src/v2/vision*.ts`, `src/eyes/`). Reliability is a recorded residual; the feature header still shows pre-approval status while the Stage-B index claims closure — the index is stale on this point. |
| F18 Visual tracker (`docs/features/visual-tracker.md`) | implemented | Read-only board and statusline kernels with project-scope assertion; panel mutations always throw in v1 (`src/v2/tracker.ts`). |

Honest residuals (roadmap inputs, not hidden):

1. F17 vision reliability is open; no standing verdict is claimed.
2. The `KNOWN_VISION_DRIFT` pair is pinned in `src/tests/dispatch-47k-stage-b.test.ts:56-59` (two register strings with no code match); reconciling the register/code wording is open work.
3. Live halves are PENDING-LIVE and gate the supervised pilot: the S-suite live probes (`src/tests/s-suite.test.ts`, "live probes PENDING-LIVE") and the V1-era F9 headless smoke (`docs/PIN-RECORD.md` §12, `No API key found` until a keyed model session exists — the dispatch-era bootstrap itself is live-verified, see F9 row). Each carries its exact blocker in place.
4. The product-repo split is CONFIRMED (user word 2026-12-07, F6-PD-06; the DECISIONS.md Product-repo split row): the dispatch repo IS the product repo, self-contained; TGO keeps its tracker plus the links, and refs travel as links/exports. The AGENTS.md TGO advice-layer hunk stays LOCAL (unstaged, unpushed — never part of the product tree).
5. The git-tag install path is live post-push: tag v0.1.0 exists on GitHub, the live 244 root arms `updateSource` (`repoUrl` + `tag: v0.1.0` in the live config), and the user-commanded stage (`scripts/stage-update.mjs`) plus next-restart activation (SHA re-verified pre-swap, ring-of-1 prior kept, `scripts/revert-update.mjs` as the sole sanctioned downgrade) drives install/update (F6-PD-04). Boundary (dispatch-92j): a retagged same version stages as no-op ("already reconciled to the pin") — the update path is a version advance; a moved tag never auto-advances the pin (F6-PD-03 SHA authority).
6. The G8 parallel-fallback tier is unwired: the single Exa remote MCP is the keyless zero-paid primary (any key refused, `src/v2/retrieval.ts:71-73`); the keyed BYOK half (Parallel/user-word diversity slots, F10-WR-06) is pending-choice (`docs/v2-migration/REQUIREMENTS-F10-F18.md`, F10-WR-06 row).
7. The repeat-call canary has no dedicated detector kind — detection by repeated identical tool calls is an open question (`docs/v2-migration/PILOT-RUNBOOK.md`); the decision log itself (host-owned `appendDecisionLog` lines, `src/v2/plugin.ts`) exists and is the canary's record surface.
8. The Option-B as-built AGPL addendum (2026-12-06) stands SIGNED (staged) 2026-12-07 (signature block §9 in `docs/AGPL-BOUNDARY-REVIEW.md`; the user can amend); the ship gate (`agplReviewSigned`, default false) is satisfied — the flag is true in the live config and the ship gate is open. The 2026-09-29 historical review stands signed.
9. macOS is the v1 platform: the F13 harness runs a macOS-only CI lane as amended 2026-12-07 by the V2 pivot (`src/harness/index.ts`), and self-update is macOS-only (`src/v2/self-update.ts`). The older Windows+macOS lane (F13-Q1 USER OVERRIDE) is pivot-affected and no longer the plan of record.

## Installation

As built (`docs/v2-migration/LIVE-INSTALL.md`). Prerequisites: OpenCode 2.4.4 (the verified platform), Node 22.19.0+, `bd` 0.59.0+ (with `dolt` 2.1.0+), macOS.

1. Build from a clean checkout (`git status --short` empty — the record's SHA names the commit the artifact was built from): `npm run build` (`tsc` emits `dist/v2/` plus the session-bootstrap closure at the dist root; the `postbuild` check `scripts/check-dist-closure.mjs` fails the build if any closure file is missing).
2. Deploy the four targets into the live root's `deps/` (checkout side `dist/`, `skills/`, and `adapter/`; live side `<root>/deps/`): the V2 bundle (`dist/v2/*` to `deps/dispatch-dist/`), the dist-root closure (`dist/pi-bootstrap.js`, `dist/prompt.js`, `dist/seat-models.js`, `dist/tool-surface.js`, `dist/seats/*.js`, `dist/bootstrap/index.js`, `dist/eyes/*.js` to `deps/`), the skill bodies (`skills/` to `deps/skills/`), and the adapter bridge (the repo's `adapter/index.js` to `deps/dispatch-adapter/index.js` — the adapter is repo-sourced; live-root copies are deploys, never edited in place). Create (fresh root) or keep (existing root) the `deps/v2` to `dispatch-dist` symlink (`ln -s dispatch-dist deps/v2` per the LIVE-INSTALL Deploy section; one deployed import needs it).
3. Verify before restart: `diff -r` the bundle, closure, and skills trees plus `diff` the adapter (`adapter/index.js` vs `deps/dispatch-adapter/index.js`) between checkout and live root; `node --check` the adapter. Verify after restart: `dispatch-live api plugin.list` (expect 106 total / 0 failed, dispatch active on 2.4.4).
4. Write the install record: `node scripts/write-install-record.mjs --root <live-root> --tag <tag>`. Fresh roots write `<root>/data/dispatch-install.json`; existing roots verify BUILD-COMMIT against the recorded SHA and REFUSE on mismatch (the update path is the bumpPin flow, never a record rewrite).
5. Wrapper: the live root's `bin/dispatch-live` pins XDG dirs, config, DB, and the plugin guard under the root and execs the pinned host binary; the `~/.local/bin/dispatch-live` shim points at it. It neutralizes the legacy V1 ancestor config without editing it.
6. Auth is per-user, after install: `dispatch-live auth login`, then `dispatch-live auth list` (empty at install time; the smoke test follows after auth).
7. First-session bootstrap is automatic: the first root session in a fresh project runs `git init` only if absent, `bd init` when `.beads` is absent plus the advice block, and the plugin block in `AGENTS.md` only when absent. No commits, no pushes, ever. Below-floor `bd` parks visibly after 3 failures.

One-shot runs on 2.4.0+ must poll `dispatch-live api plugin.list` every 100ms up to 5s for dispatch-present before prompting; a session created in the plugin-load window misses `session.created` permanently. Post-push (tag v0.1.0 live on GitHub), the git-tag path drives install/update: `updateSource` (`repoUrl`, `tag`) is armed in the live config, and the user-commanded stage (`scripts/stage-update.mjs`) plus next-restart activation (SHA re-verified pre-swap, ring-of-1 prior kept, `scripts/revert-update.mjs` as the sole sanctioned downgrade) runs it.

## Architecture overview

- The plugin (`src/v2/plugin.ts`, `src/v2/server-package.ts`, id `dispatch`): 11 tools (`dispatch_delegate,status,complete,approve,bead,review,sdd,memory,retrieve,skill,vision` via `src/v2/tools.ts`), hooks (`onShellCreateBefore` secret scrub, `onPermissionEvaluate` deny, `onToolExecuteBefore` fail-closed scope block), and 8 host events (`session.created` drives bootstrap FIFO; `execution.*` are terminal; `usage.*` feed cost).
- The seats (`src/v2/seats.ts`, `src/v2/agents.ts`, `src/v2/scheduler.ts`): seat table with shell policies and ceilings, generated agent definitions, installer-owned merge into `opencode.json` that keeps conflicting user-owned keys per-key with disclosure.
- The tracker (`src/v2/beads.ts`, `src/v2/task-registry.ts`): Dispatcher-only mutations behind an outage gate with a snapshot/restore ledger; read-only board kernels in `src/v2/tracker.ts`.
- The state: in-memory kernels with `snapshot()`/`restore()` (delegation, beads, council, grants, sdd, memory admission, vision registry, backup-notice log, claim-rule registry — `src/v2/agents.ts:278-282`, `src/v2/claims-detector.ts:475-486`); `usage` (`SessionUsageStore`) is live-only with no snapshot/restore; durability is caller-owned and the decision log is host-owned (`ctx.appendDecisionLog`). Live-root state lives under `<root>/data/` (install record, update lock/scratch, disable flag) with `deps/`, `deps-staging/`, and the ring-of-1 `deps-prior/`.
- The decision log: every consequential outcome is a decision-log line, never a throw that strands state (`src/v2/plugin.ts`); snapshots log as `delegation.snapshot`, `beads.snapshot`, `council.snapshot`, `vision.snapshot`.

## Requirements

OpenCode 2.4.4 (live-verified; the plugin codes to 2.3.0 APIs with optional-capability fallback). Node 22.19.0+ (`package.json` engines). `bd` 0.59.0+ with `dolt` 2.1.0+ (below floor reads as not-set-up; `src/v2/bootstrap.ts`, `src/v2/installer.ts`). macOS — the recorded pivot; the Windows lane is dropped (see residual 9), Linux is best-effort at most. Model account: an OpenCode Go subscription or the user's own provider; per-seat model assignments are user-editable config, user-owned and preserved on merge (F7-MP-09; `src/v2/config-install.ts`).

## License

The repo root carries the LICENSE file: the standard AGPL-3.0 text (the `AGPL-3.0-only` field in `package.json`), landed with the release (commit 3eaf001). The boundary posture is unchanged: donsetch is subprocess-only (CLI/MCP, never linked — `src/adapter/donsetch-adapter.ts`), which is the boundary posture the signed 2026-09-29 review rests on; the Option-B as-built addendum re-states that boundary for what actually shipped and stands SIGNED (staged) 2026-12-07 (signature block §9 in `docs/AGPL-BOUNDARY-REVIEW.md`; the user can amend).

## Contributing / roadmap

The residuals above are the roadmap: F17 vision reliability, the drift-register reconcile, the PENDING-LIVE halves and their blockers, the G8 fallback tier, the repeat-call canary kind, the Option-B AGPL signature (SIGNED staged 2026-12-07, amendable), the LICENSE (AGPL-3.0-only), and the product split (CONFIRMED 2026-12-07, F6-PD-06). Contributions run through the same machinery the plugin enforces: spec approval plus independent review for consequential work, per-task acceptance gates, Beads as the sole tracker, no slash commands required.
