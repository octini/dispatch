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

- Commit: COMMIT_HASH_PLACEHOLDER ("dispatch-sk9 Stage A: install record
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
