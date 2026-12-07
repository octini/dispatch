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
