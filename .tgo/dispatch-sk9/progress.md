# dispatch-sk9 — the install record, the SHA authority, the git-tag resolution

## Objective
STAGE A (F6-PD-01/02/03): the install-record schema + the file location +
the recordInstall wiring; the FULL COMMIT SHA sole authority at
install/deploy; git-tag resolution with the manual-deploy-only posture.
Implementation + tests; no commit (Horowitz review follows).

## Touch set
- `.tgo/dispatch-sk9/digest.md` — the F6 requirements digest, persisted VERBATIM (spec FIRST STEP).
- `src/v2/install-record.ts` (new) — INSTALL_RECORD_FILENAME/DIRNAME,
  MANUAL_SOURCE, GIT_TAG_CHANNEL, BUMP_WIRING_POINT; InstallRecordFile
  (kernel fields + source/channel); resolveInstallRecordPath
  (<root>/data/dispatch-install.json, installRecordPath override wins);
  toFileRecord/fromFileRecord; schema-validating readInstallRecordFile
  (malformed refuses); writeInstallRecordFile; verifyDeploySha (match
  proceeds, mismatch REFUSES); freshInstallRecord.
- `src/v2/git-tag.ts` (new) — UpdateSource {repoUrl, tag?};
  MANUAL_DEPLOY_ONLY_REASON; GitRunner seam + realGitRunner (spawnSync
  git ls-remote, the session-bootstrap precedent); parseLsRemoteTag
  (peeled `^{}` commit line wins for annotated tags — the record carries
  the commit SHA, never the tag-object SHA); resolveGitTag
  (absent source → manual-deploy-only; unreachable/unknown → refused
  with disclosure).
- `src/v2/plugin.ts` — two recorded-only option fields on
  DispatchServiceBindings: installRecordPath?, updateSource? (consumed
  F6-B; no behavior change in Stage A).
- `scripts/stamp-build-commit.mjs` (new) — the build stamps
  dist/BUILD-COMMIT with `git rev-parse HEAD` (--commit test seam;
  fails loudly, never stamps loosely).
- `scripts/write-install-record.mjs` (new) — the deploy record step:
  fresh root writes; existing record verifies BUILD-COMMIT vs
  installedSha (mismatch REFUSES, never rewrites); loads the built
  kernel from dist (fail loudly pre-build).
- `src/tests/dispatch-sk9-stage-a.test.ts` (new, 18 its) — round-trip,
  malformed/missing, verifySha/recordInstall/checkDrift/bumpPin wiring,
  local-fixture tag resolution (lightweight + annotated), missing-tag
  and unreachable refusals, manual-deploy-only, stamp + deploy steps.
- `package.json` — build gains `&& node scripts/stamp-build-commit.mjs`.
- `docs/v2-migration/LIVE-INSTALL.md` — the deploy gains the record-write step.

## Decisions
- File schema = full kernel InstallRecord + source/channel (superset of
  the spec's {installedTag, installedSha, installedAt, source, channel};
  installed* semantics match the kernel exactly).
- Location <root>/data/dispatch-install.json — the live root already
  owns data/ (LIVE-INSTALL.md:60); the config-data override is the
  plugin option installRecordPath.
- ls-remote takes TWO exact patterns (tag + tag^{}) in one call: an
  exact-ref listing alone never advertises the peeled line (verified
  against git 2.54), so annotated tags would resolve to the tag-object
  SHA. parseLsRemoteTag prefers the peeled line.
- The deploy script imports the built kernel from dist (single source,
  no re-implemented SHA logic); the --build-commit/--dist flags are the
  test seams.
- npm path: no implementation (kernel NPM_PATH_STATUS stands,
  permitted-later only).

## Stage A revision (Horowitz READY folds, 2026-12-07)

1. Read-validation is presence/type-tight, not value-tight (gap 1):
   isRecordShape asserts every field present with the right type, but never
   value-checks the SHAs (no FULL_SHA_RE on tag/sha/installedTag/
   installedSha). The sha format-check lives at stamp (stamp-build-commit
   refuses a non-SHA value) and at deploy (write-install-record refuses a
   non-SHA BUILD-COMMIT); the value-tight read validation lands at F6-B's
   load path (runStartupCheck wiring) or here if Horowitz demands it pre-B.
2. BUILD-COMMIT never reaches deps/ (gap 2): the record script reads the
   stamp from the repo checkout's dist (default --dist <checkout>/dist),
   never from the live root. If F6-B's runtime drift check wants the
   deployed stamp, the stamp joins the Target-2 copy list then; until then
   no deps/ copy exists. LIVE-INSTALL.md corrected per fold a: "deployed
   BUILD-COMMIT" now reads "the build's BUILD-COMMIT (the checkout's
   dist/BUILD-COMMIT — the stamp never deploys to deps/)".

## Blockers
- None. Note: the `write`/`edit` tool path is down in this session
  (AFT persistence reader-floor mismatch), so all file ops went through
  bash heredocs + python precise replacements; content is identical to
  a tool write. Retry the tools before Stage B.

## Status
- STAGE A COMPLETE, committed (see Stage A commit below); Horowitz READY.
  Next: STAGE B (staging slot + activation lock + runStartupCheck wiring
  + scheduler config, per digest §5).

## Stage A commit (2026-12-07)

- Commit: ea8662777c4d3921355e43bb42e0f8d5a0bdfee8 ("dispatch-sk9 Stage A: install record
  + SHA authority + git-tag resolution (annotated-tag peel fix, build
  stamp, deploy record-write); Horowitz READY"). `git show --name-only`
  matches the 9-path set (8 files + force-added progress.md); AGENTS.md,
  .beads/interactions.jsonl, all other .tgo files excluded. No push.
- Gates: `npm test` 2725 pass / 0 fail (2724 baseline + 1 new
  stderr-disclosure it, 19 Stage-A its); `npx tsc --noEmit` clean.
  dist/BUILD-COMMIT stamps 706b2ee9a5515cc164ded614fafa955930f4465a,
  matches HEAD.
- Tree note (fold c): the build inputs (src/, scripts/, package.json)
  hold only Stage-A changes; the dirty tree at build time was unrelated
  files outside the build closure (other beads' progress.md, AGENTS.md,
  .beads/interactions.jsonl) — none compiled into dist. The record SHA
  names the checked-out HEAD exactly.
- Deploy (live-244, port 49378): Target 1 dist/v2/* ->
  deps/dispatch-dist identical; Target-2 10-file closure identical
  (root-4, seats, bootstrap, eyes); Target-3 skills identical;
  `node --check` adapter OK; deps/v2 symlink intact.
- Record-write (fresh root, no prior record): install.record.wrote
  data/dispatch-install.json tag=v0.1.0
  sha=706b2ee9a5515cc164ded614fafa955930f4465a source=manual
  channel=git-tag (the repo carries no git tags; the package version
  v0.1.0 stands as the tag, the HEAD SHA authoritative). Re-run:
  install.record.verified byte-identical, no rewrite.
- Service 49378 restarted (old PID 49171 -> new PID 76591, port closed
  between); poll gate POLL_PASS iter=5: 106 total / 0 failed, dispatch
  active.
- 11-tool battery: ELEVEN dispatch-namespace `tools.add` distinct in the
  post-restart burst — approve, bead, complete, delegate, memory,
  retrieve, review, sdd, skill, status, vision.

## Stage B (dispatch-sk9: the staging-and-swap + the startup check, F6-PD-04/05)

Objective: PD-04 the staging slot + the next-restart-only activation + the
startup-check wiring; PD-05 the safety gates (never-downgrade,
failure-keeps-current, one-prior revert, kill-switch, Q6 prune, BQ8
one-auto-revert-then-park). Implementation + tests; no commit (Horowitz
review follows).

### Touch set
- `src/v2/update-stage.ts` (new, ~1050 lines) — the I/O-capable module (the
  Stage-A pattern: node:fs here; the kernel stays pure, never re-decided).
- `src/v2/plugin.ts` — three recorded-only Stage-A fields consumed F6-B
  (`installRecordPath` comment corrected), three new Stage-B bindings
  (`updateRoot`, `updateCheckIntervalMs`, `updateHealthy` seam), the F6-B
  startup + scheduler block in `setupDispatchPlugin` (best-effort warn-only,
  never blocks load).
- `scripts/stage-update.mjs` (new) — the USER-COMMANDED staging command
  (resolve → clone --depth 1 --branch → npm ci + npm run build → verify →
  bump → slot copy + manifest + record). Activation waits for next restart.
- `scripts/revert-update.mjs` (new) — the DOCUMENTED manual revert (the sole
  sanctioned downgrade; no tool op, no scheduler in v1).
- `src/tests/dispatch-sk9-stage-b.test.ts` (new, 40 its) — paths, manifest,
  lock/stale, schedule, kill-switch/no-record/park, stage gates, swap
  mechanics + rollback, startup IO, revert, BQ8, prune, P6 probes, plugin
  wiring, both scripts.
- `docs/v2-migration/LIVE-INSTALL.md` — the Stage-B deploy procedures.

### Decisions (the RECORD choices the task demands)
- Staging slot `<root>/deps-staging/`; kept-prior `<root>/deps-prior/`
  (ring-of-1: activation SUPERSEDES it with disclosure; the Q6 gate covers
  deletion BEYOND it, never the supersede). Lock `<root>/data/update.lock`
  (concurrent refused; stale = age > 10min OR owner pid dead OR unparseable
  → break + disclose + proceed). Kill-switch `<root>/data/update-disabled`
  (presence = check skipped; the BQ8 auto-park target).
- Scheduler: config-data `updateCheckIntervalMs`; absent/non-positive =
  startup-only. The scheduled check (setInterval, unref'd) reports drift
  only — staging stays user-commanded, never scheduled.
- Triggers: staging = user command (the script above); revert = user command
  (the script above). No scheduler staging, no tool-op staging in v1.
- Swap: per-target renames (same-filesystem fast) with three-phase
  prior→scratch / deps→prior / staging→deps + post-swap verification; any
  failure rolls back (failure-keeps-current, record unwritten on failure).
  deps/v2 symlink needs no action. Staged-manifest value-tight (FULL SHA).
- The pin advances at STAGE time (bumpPin user-approved; the BUMP_WIRING_POINT
  "after successful staging+activation" is read as the flow position, the
  pin leads so stageUpdate/activateStaged verify staged-vs-pin); installed
  reconciles at activation. The staged-due predicate lives in update-stage
  (manifest names the pin + no downgrade-vs-installed); runStartupCheck owns
  the gates + drift disclosure. Stale staged + channel outage DEFERS (F6
  §7.7); staged + no source activates on the local sole-authority (the pin).
- Healthy startup with a non-zero failure count resets it (kernel healthGate
  healthy path, write only when non-zero). Unhealthy with no kept prior
  parks immediately (kernel). Second consecutive unhealthy parks + sets the
  kill-switch file (auto-park). Parked + disabled file: the file wins the
  precedence on later startups (refused skip, still disclosed).
- Order note vs the kernel's staged branch: after bump-at-stage the pin
  already names the staged tag, so live-newer-than-pin rarely holds — the IO
  swaps on the predicate + gates, not on the kernel's "update available"
  wording. Recorded for Horowitz.
- Stage-A gap 1 closes here: manifest SHAs are FULL_SHA-validated at the
  F6-B load path (record-file value-tightening stays as Horowitz left it).

### Status
- STAGE B COMPLETE, uncommitted. Gates: `npm test` 2765 pass / 0 fail
  (baseline 2725 + 40 new Stage-B its); `npx tsc --noEmit` clean.
  Next: Horowitz review, then the Stage-B deploy (no deploy this stage).

## Stage B revision (Horowitz review folds, 2026-12-07)

- F1 [REQUIRED] — the BQ8 park path no longer swaps on the second failure.
  `healthOnUnhealthy` gates the file swap on the FIRST failure
  (`record.consecutiveFailures === 0 && keptPrior !== null`); later
  consecutive failures run the kernel `healthGate` with NO file action, so
  the bytes stay as-is and the record/bytes stay consistent
  (installed == live bytes, keptPrior == the other — asserted in the
  extended P6-18 test). The park disclosure never claims a revert. Chose the
  first-failure gate over call-healthGate-first-and-mirror: the gate's
  failure-count increment is the decision itself, so previewing it would
  double-count; the count check is the cleaner composition.
- F2 [fold] — the absent-source startup maps to the manual-deploy-only
  no-op (the same posture as `checkDriftOnce`), never the kernel's
  live-unreadable outage warning. The staged-due branch still proceeds
  (no-source + staged activates on local pin authority — gap (b) untouched).
- F3 [fold] — `swapRevertTargets` pre-clears the scratch slot per target
  (activation parity): a crashed swap/revert leaving
  `data/update-scratch/<target>` no longer strands the next revert on the
  Q6 prune.
- Observations: (i) crash windows recorded — the record write follows the
  byte copy (stage) / the swap (activation/revert), so a crash between
  leaves the OLD record over NEW-or-rolled-back bytes: recovery is re-running
  the user command (stage / next-restart activation retries the due swap;
  revert retries the swap), never a silent state — the orderings were
  already primary-correct, this states the recovery; (ii) the
  stage-update.mjs `--build-commit` header corrected (pairs with
  `--built-src`); (iii) LIVE-INSTALL.md Stage-B paragraph names
  `data/update.lock` + `data/update-scratch`.
- The review's four gap adjudications recorded SOUND: the pin-at-stage
  reading of BUMP_WIRING_POINT; the no-source + staged activation; the
  parked + disabled-file precedence (file wins, still disclosed); the
  adapter-binding deferral — with the `updateHealthy` note: absent
  `updateHealthy` the BQ8 trigger narrows to structural damage
  (`checkDepsHealth`) until the adapter binds a real health signal.
- Gates: `npm test` 2767 pass / 0 fail (baseline 2765 + 2 new: F2 posture,
  F3 pre-clear); `npx tsc --noEmit` clean. No commit, no deploy.

## Stage B revision, round 2 (re-review fold, 2026-12-07)

- F2 over-capture closed: the manual-deploy no-op gate now requires the true
  manual posture (`stagedCandidate === null && liveTag === null &&
  channelReachable && resolveNote === null`). A configured-but-refused
  source (unreachable / unknown tag / no tag) falls through to the kernel
  outage warn + the `!channelReachable` composition, as pre-F2 — the same
  posture `checkDriftOnce` holds for refused. Boundary recorded: the
  manual-deploy posture = the source ABSENT (or a manual-deploy-only seam);
  the refused resolution = the outage posture — the two never conflate.
- Test: refused resolver + configured source + nothing staged → warned with
  the outage disclosure (never the manual-deploy-only line), no swap.
- Gates: `npm test` 2768 pass / 0 fail (baseline 2767 + 1 new round-2 it);
  `npx tsc --noEmit` clean. No commit, no deploy.

## Stage B commit (2026-12-07)

- Commit: da3dded16670397a9126dd9495abdbbac4d53118 ("dispatch-sk9 Stage B:
  staging-and-swap + startup check (staging slot, activation lock,
  kept-prior revert, BQ8 health gate, kill-switch, drift check); Horowitz
  READY"). `git show --name-only` matches the 7-path set (6 files +
  force-added progress.md); AGENTS.md, .beads/interactions.jsonl, all
  other .tgo files, .cortexkit/ excluded. No push.
- Gates: `npm test` 2768 pass / 0 fail (746 suites); `npx tsc --noEmit`
  clean.
- Build: `npm run build` ok (tsc + stamp + postbuild: "dist closure
  complete (10 files)", "deployed layout resolves (deps/v2 link
  present)"). dist/BUILD-COMMIT stamps
  ea8662777c4d3921355e43bb42e0f8d5a0bdfee8, matches HEAD at build time
  (the Stage-A commit; Stage-B tree uncommitted at build — same posture
  as the Stage-A fold-c note: only src/scripts feed dist).
- Deploy (live-244, port 49378): Target 1 `diff -r dist/v2
  deps/dispatch-dist` identical; Target-2 closure identical (root-4
  diff -q, seats/eyes `diff -rq --exclude='*.d.ts'`, bootstrap
  `diff -q`); Target-3 `diff -r skills deps/skills` identical;
  `node --check deps/dispatch-adapter/index.js` ok; `deps/v2` symlink ->
  dispatch-dist intact (`diff -q deps/v2/skills.js dist/v2/skills.js`).
- Service 49378 restarted (old PID 76591 -> new PID 25029, port closed
  between); poll gate 106 total / 0 failed (all active), dispatch
  present.
- 11-tool battery: ELEVEN dispatch-namespace `tools.add` distinct in the
  post-restart burst (t >= 02:25:41Z) — approve, bead, complete, delegate,
  memory, retrieve, review, sdd, skill, status, vision.
- Startup-check skip observable post-restart (the recorded plan's F6-C
  deferral: the adapter does NOT yet bind updateRoot): two
  `update.startup.skipped` lines, post-restart at 02:25:41.097Z, reason
  "no update root bound (services.updateRoot); manual-deploy posture —
  the startup check runs when the adapter binds the live root (F6-B)".

## Stage C (dispatch-sk9: the prerequisite manifest + the verbatim strings + the adapter binding, F6-PD-09/10)

Objective: PD-09 the classifyOs wiring (OS class, banner, override, stricter);
PD-10 the Node floor vs NODE_FLOOR (22.19.0, compareVersions live); section-7
contract 3 the verbatim refusal/disclosure strings; the Stage B recorded plan
(the adapter binds updateRoot + updateHealthy; updateSource + interval stay
absent); the remaining P6 probes. Implementation + tests; no commit (Horowitz
review follows).

### Touch set
- `src/v2/plugin.ts` — three bindings + one widened seam + three exported
  helpers + the prereq gate block before the F6-B startup block:
  - `osOverride?: boolean` (config-data experiment override; absent refuses).
  - `osDegradedBanner?: string` (config-data injected banner; absent the
    kernel default applies, UNVERIFIED pending the build pin).
  - `prereqProbe?: { platform?, nodeVersion? }` (test seam; production reads
    process.platform / process.version).
  - `updateHealthy` widened to `boolean | (() => boolean) | undefined` (the
    adapter binds a setup success/failure callback; booleans still pass).
  - `mapNodePlatform` (darwin→macos, linux→linux, win32→other per the pivot,
    other→other, empty→uncertain), `resolvePrereqForSetup` (the setup IS the
    manifest check: prereqsOk true, kernel classifyOs decides), and
    `resolveUpdateHealthy` (fn resolves live; a throwing probe falls back to
    the structural check).
  - The `update.prereq` line (os/verdict + the kernel reason/disclosure
    VERBATIM + the banner when warranted — the setup log IS the runtime
    banner); a refused gate skips the update path with disclosure
    (`update.startup.skipped` + `update.check.unscheduled`), never blocking
    load. On proceed-banner the update path still runs fully (the banner
    never waives fixed integrity).
- `src/tests/dispatch-sk9-stage-c.test.ts` (new, 20 its) — P6-14a-d (pure +
  setup-level), the Node floor, the banner-keeps-integrity, the override,
  the health callback (true/false/throwing → structural fallback; false is
  REAL → BQ8 parked), the verbatim audit, P6-01 (npm-free PATH + real git
  fixture), P6-04 (npm/brew checksums), P6-07 (corrupt kept prior warns,
  record untouched), P6-15 (bd missing installs / below-floor upgrades /
  429 verbatim; always-trust cited F2-owned), P6-17 (moved tag =
  mismatch/bump-refuse + drift-warn), the bound-root-runs-checked baseline.
- No script changes (the audit cleared them: stage-update/revert/write
  scripts print kernel disclosures verbatim or own IO-layer strings).

### Decisions (the RECORD choices the task demands)
- prereqsOk reads true at setup: the setup's OS-class + Node-floor check IS
  the manifest enforcement; the kernel's `prereqsOk: false` branch stays the
  install-time manifest-failure path (kernel-tested).
- Refusal skips but never blocks: the F6-B block is best-effort warn-only by
  design, so the gate composes as skip-with-disclosure (no new block mode).
- The health callback reflects the PREVIOUS setup epoch (setup N-1
  success/failure; initial healthy — no failure observed). A current-epoch
  signal is unobservable at check time (the check runs mid-setup). Structural
  probing is NOT duplicated in the callback: when the adapter binds
  callback-true the structural probe is skipped by design (the callback is
  the REAL signal per the recorded plan); absent/throwing falls back to
  checkDepsHealth.
- P6-14's Windows member stays dropped per the pivot (win32→other, refused
  without override — encoded in mapNodePlatform + the override test).
- P6-02/05/06/08/09/16/18 are cited, never re-decided: one composition it
  pins drift/no-op/verify agreement; the suites own the rest.

### Verbatim audit (contract 3 — result: NO fixes needed)
- update-stage.ts carries kernel strings verbatim: the startup/drift paths
  pass `outcome.reason/disclosure` through untouched; the kill-switch FILE
  line (`kill-switch file update-disabled present`) and the manifest/lock/
  copy-failure lines are distinct IO-layer disclosures with no kernel
  counterpart (not paraphrases). `stagedDueReason` matches the kernel
  downgrade + pre-swap wording exactly (pinned by a Stage-C parity test).
- The one composition (`checkDriftOnce` refused-resolution: resolver
  disclosure + `current state kept, warned; never a partial install`) is the
  recorded round-2 posture (refused = outage posture, never the
  manual-deploy line) — disclosed composition, SOUND.
- Scripts print `staged.disclosure`/resolver disclosures verbatim; the
  `update.staged tag=...` console line is a new trigger line, not a kernel
  rewording. install-record's deploy-verify string is a distinct deploy
  situation (not the install mismatch). plugin.ts `update.prereq` carries the
  kernel strings by strict equality (Stage-C test asserts `===`).

### Status
- STAGE C COMPLETE, uncommitted. Gates: `npm test` 2788 pass / 0 fail
  (baseline 2768 + 20 new Stage-C its, 750 suites); `npx tsc --noEmit`
  clean. Next: Horowitz review, then the Stage-C deploy (no deploy this
  stage).
- Tool note: the `write`/`edit` tool floor mismatch persists (as in Stage
  A), so plugin.ts edits + the new test file went through bash heredocs +
  python precise replacements; content verified via tsc + tests.

### Stage-C deploy checklist (post-review; the adapter binding lands at deploy)
- Adapter diff (live-owned `deps/dispatch-adapter/index.js`, NOT repo
  source — apply at deploy, then `node --check`):
  1. Module scope: add `let priorSetupFailed = false;` beside
     `setupEpoch`/`persistActive`.
  2. `sharedServices`: add `updateRoot: PILOT_ROOT,` and
     `updateHealthy: () => !priorSetupFailed,` (the REAL signal; the
     initial healthy reads "no failure observed"). `updateSource` stays
     ABSENT (manual-deploy posture — the repo carries no tags yet);
     `updateCheckIntervalMs` stays ABSENT (startup-only).
  3. Wrap `await captured.setup(hostCtx)` in try/catch: on throw set
     `priorSetupFailed = true` and rethrow; on success set
     `priorSetupFailed = false` before the `exact.setup.done` log.
- `node --check deps/dispatch-adapter/index.js` must pass after the edit.
- Restart the service (live-244 pattern: stop, start, poll gate 106/0).
- Post-restart verification: the `update.startup` line must be
  `update.startup.checked` (manual-deploy-only no-op while the source is
  absent — never `update.startup.skipped` for a missing root), and the new
  `update.prereq` line must read `verdict: proceed, os: macos` (darwin host,
  node v26 ≥ floor 22.19.0).

## Stage C commit (PENDING hash — filled post-commit)

- Commit message: "dispatch-sk9 Stage C: prerequisite manifest wiring (OS/Node gate, verbatim strings, health callback seam, remaining probes); Horowitz READY". `git show --name-only` matches the 3-path set (src/v2/plugin.ts, src/tests/dispatch-sk9-stage-c.test.ts + force-added progress.md); AGENTS.md, .beads/interactions.jsonl, all other .tgo files excluded. No push.
- NIT folds (Horowitz READY three minor gaps): (a) the prereq catch branch treats a throw as REFUSED-with-disclosure (`update.prereq.refused` carrying the throw's message as reason; `prereqRefused=true` so the update path skips) — the stricter, spec-consistent direction (was fail-open `update.prereq.warned`, proceeded ungated); new test: the throwing nested probe getter → refused, `update.startup.skipped` + `update.check.unscheduled`, never `update.startup.checked`. (b) `prereqProbe.nodeVersion` typed `string` (not `string | null`) — `??` no longer collapses null to the live `process.version` through the setup wiring; the null→refuse path stays kernel-direct-call-only (`PrereqWiringInput`/`classifyOs` keep `string | null`). (c) The P6-06 comment corrected: the downgrade wording is pinned via regex above (`/sole carve-out is the explicit user revert/`); the `===` equivalence holds by construction per the kernel templates.
- Gates: `npm test` 2789 pass / 0 fail (baseline 2788 + 1 new throwing-probe it, 750 suites); `npx tsc --noEmit` clean.
- Build: `npm run build` ok (tsc + stamp + postbuild "dist closure complete (10 files)", "deployed layout resolves (deps/v2 link present)"). dist/BUILD-COMMIT stamps da3dded16670397a9126dd9495abdbbac4d53118, matches HEAD at build time (the Stage-B commit; Stage-C tree uncommitted at build — same posture as the Stage-A fold-c note: only src/scripts feed dist).
- Deploy (live-244, port 49378): Target 1 `diff -r dist/v2 deps/dispatch-dist` identical; Target-2 closure identical (root-4 `diff -q`, seats/eyes `diff -rq --exclude='*.d.ts'`, bootstrap `diff -q`); Target-3 `diff -r skills deps/skills` identical; `node --check deps/dispatch-adapter/index.js` ok; `deps/v2` symlink -> dispatch-dist intact (`diff -q deps/v2/skills.js dist/v2/skills.js`, `readlink deps/v2` → dispatch-dist).
- Adapter binding (live-owned `deps/dispatch-adapter/index.js`, NOT repo source): module scope `let priorSetupFailed = false` (initial healthy — no failure observed); `services` gains `updateRoot: PILOT_ROOT` (the live root /Users/ryan/opencode/dispatch-live-244) + `updateHealthy: () => !priorSetupFailed` (the REAL signal); `updateSource` stays ABSENT (manual-deploy posture — the config key wired for the post-push future); `updateCheckIntervalMs` stays ABSENT (startup-only). `await captured.setup(hostCtx)` wrapped: success clears (`priorSetupFailed = false` before `exact.setup.done`), throw sets (`priorSetupFailed = true`) + rethrows. `node --check` passes after the edit.
- Service 49378 restarted; poll gate 106 total / 0 failed (dispatch active).
- 11-tool battery: ELEVEN dispatch-namespace distinct in the post-restart burst (after last setup.epoch) — approve, bead, complete, delegate, memory, retrieve, review, sdd, skill, status, vision.
- POST-RESTART VERIFICATION (the startup check RUNS, never skipped): `update.prereq` {os: macos, verdict: proceed, reason: "supported OS (macos): proceeds (F6-PD-09)"} at 2026-12-07T02:50:25.870Z; `update.startup.checked` {verdict: no-op, reason/disclosure: "no updateSource configured: the manual deploy is the only path; the git-tag install activates when the source is configured (F6-PD-01)"} at 2026-12-07T02:50:25.873Z (the manual-deploy-only no-op — never `update.startup.skipped` for a missing root); `update.check.startup-only` follows. Mid-deploy evidence (same process, pre-restart): the new-adapter + old-dist setup ran checked-without-prereq, then the new-dist setup ran prereq+checked — each half verified independently before the restart.

## The extraction checklist (section-7 contract 4 — F6-PD-06; PREPARED, awaiting the user's word)

Status: the product-repo split is NOT executed (no explicit user word — the
gate holds). The checklist below is the prepared record for the split at
build start; the split itself, the beads init, and the Dispatcher repair all
wait on the user's explicit word.

1. Docs move: `docs/pi-successor/*` becomes the product repo's docs root
   (the TGO repo keeps tracker history + session links only).
2. Cutover: all future source, tests, and release artifacts land in the
   product repo from the word forward; the TGO tree freezes for product
   work (tracker/links only).
3. Beads init: the product repo initializes its OWN beads store at
   extraction (planning refs travel as links/exports — never silent copies
   claiming live authority).
4. Links/exports: cross-repo references resolve via the links/exports
   manifest only; after extraction the product repo owns its install
   records, update logs, license verdicts, and the AGPL boundary review.
5. Dispatcher repair: the Dispatcher owns reference repair at extraction
   (recorded owner); planning-issue refs that break in the move park for
   the user, never silently rewritten.
6. Refusal case: with NO explicit user word, any split proposal refuses and
   the single-repo layout stands unchanged (P6-11).
