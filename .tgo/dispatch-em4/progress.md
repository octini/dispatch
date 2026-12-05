# dispatch-em4 — writer shell floor enumeration round 2

## Objective

Implement five denial classes from the Horowitz aoc review. Pure code +
tests; no live model loop. No commit, no symlink swap. All in
`src/v2/authority-gate.ts` + new `src/tests/v2-shell-em4.test.ts`.

## Touch set

- `src/v2/authority-gate.ts` (+71 lines: 4 list/RE extensions + sed rule + comments)
- `src/tests/v2-shell-em4.test.ts` (new, 306 lines, 63 test cases, 8 suites)
- `.tgo/dispatch-em4/progress.md` (this file)

## Decisions

- CLASS (a) — `git apply`: added to `SHELL_DENIED_GIT_SUBCOMMANDS`
  (denies `G3-SHELL-DENY-DESTRUCTIVE` via the existing any-token scan).
  Over-deny recorded: a file literally named `apply` (`git add apply`)
  denies fail-closed — same documented class as `clean`/`daemon`.
- CLASS (b) — `prettier`, `eslint`, `biome`: added to
  `WRITER_EXTRA_DENIED_HEADS` (whole-head deny, writer `INTERPRETER` tag).
  Recorded rationale: simpler and tighter than flag-scoping `--write`/`--fix`;
  the writer formats via the edit tool or not at all.
- CLASS (c) — `sed -i` / `--in-place`: sed-specific head+flag rule in
  `shellSegmentVerdict` (writer-reached): head `sed` (full/basename,
  raw/unsquashed per t73) + any-token `-i` / `--in-place` /
  `--in-place=SUFFIX` (stripped AND unsquashed per t73) → deny
  `G3-SHELL-DENY-OPTION` (flag-tier, parity with `find -delete`; the head
  stays legitimate for stream transforms). NOT the global flag RE: bare `-i`
  is a safe grep/rg letter (`SHELL_SAFE_DASH_LETTERS`), so a global arm
  would over-deny read-only search. No seat drift (seeker/expert
  UNCLASSIFIABLE, dispatcher TYPED-ONLY — sed is not allowlisted).
- CLASS (d) — git-subcommand sweep, per-subcommand: `mv` deny (moves files =
  the aoc class); `checkout`/`restore` deny (overwrite worktree files =
  discards changes without approval); `stash` deny (push/pop mutate the
  worktree; pop applies changes); `clone` deny (creates arbitrary directory
  trees = file creation without approval); `init` ALLOW (pilot bootstrap
  depends on it — pinned); `add`/`commit`/`push`/`pull`/`fetch` ALLOW
  (pilot-approved flow — pinned). Whole-deny recorded: `checkout`,
  `restore`, `stash` deny ENTIRELY, not just mutating forms — `git checkout
  -b x` (branch create) and `git stash list` (read-only) deny too.
  Rationale: branch ops are rare writer flows (dispatcher plans, writer
  edits); simplest fail-closed (F-4 precedent); writer workaround is the
  read-only git metadata forms + the edit tool. All via the existing deny
  set + any-token scan — no new rule, one reason (`DESTRUCTIVE`).
- CLASS (e) — `redo`, `gcc`, `cc`, `clang`, `g++`, `rustc`, `javac`,
  `kotlinc`, `ghc` → `SHELL_INTERPRETER_HEADS` (binds every seat;
  exec/compile = arbitrary code/file emission). `sqlite3`, `mktemp`, `gh` →
  `WRITER_EXTRA_DENIED_HEADS` (sqlite3 creates+opens a DB then arbitrary
  SQL writes; mktemp creates files; gh is network + file ops — transport
  tier, consistent with ssh/scp/rsync). `find -fprint`/`-fprintf`/`-fls` →
  `SHELL_DANGEROUS_FLAG_RE` additions (longer-first; the `(=|$)` anchor
  needs full spellings — bare `fprint` alone would not match `-fprintf`).

## Test matrix

Denies pinned (writer): `git apply` / `git apply fix.patch` /
`git apply --check` / `git add apply` (over-deny) / basename + quoted
`apply`; `prettier --write` / `eslint --fix` / `biome check --write` +
bare-head + uppercase; `sed -i` / `sed --in-place` /
`--in-place=.bak` + quoted + basename; `git mv` / `git checkout -- f` /
`git checkout main -- f` / `git restore f` / `git restore --staged f` /
`git stash` / `git stash push` / `git clone x` + URL clone +
`checkout -b` / `stash list` (whole-deny over-denies); `redo` /
`gcc|cc|clang|g++|rustc|javac|kotlinc|ghc` + uppercase; `sqlite3 db` /
`mktemp` / `gh pr checkout`; `find -fprint|fprintf|fls`.
Allows pinned (writer): `git init`, `git add -A .`, `git commit -m x`,
`git push`, `git pull`, `git fetch`, `sed -n 1p file` (+ `-e` forms),
`grep -i` / `rg -i` (why no global `-i` arm), `bun test`,
`bunx tsc --noEmit`, `rm -rf node_modules`, `rm file.txt`,
`git status/log/diff`, `find . -name x`.
Seat-drift pins: compiler heads deny INTERPRETER on all seats;
extra-denied/formatter/git/sed/find rows deny UNCLASSIFIABLE
(seeker/expert) / TYPED-ONLY (dispatcher) — posture unchanged.

## Counts

- `npm test`: 1870 pass / 0 fail (baseline 1807 + 63 new em4 rows).
- `npx tsc --noEmit`: 0 errors.
- em4 suite isolation: 63 pass / 0 fail, 8 suites.

## Blockers

None. Tool note: the `edit` tool was unavailable this session
(persistence version mismatch), so gate edits went in via an exact-match
Python patch script against a `/tmp` backup; diff verified surgical
(+71 lines, gate file only).

## Status

Complete. Awaiting Horowitz review. Residual for the reviewer (GAPS):
bundled short flags (`sed -in`, `sed -i.bak`) are NOT matched — exact-token
rule per spec; widening is a maintainer policy question, not a defect.

## Follow-up — Horowitz em4 re-review (3 findings)

- FIX 1 (bundled sed shorts): exact-token `-i` arm replaced per the review's
  regex `/^-[a-z]*i/` (catches `-i`, `-in`, `-i.bak`, `-i=SUF`, `-ni`; keeps
  `--in-place` exact + `--in-place=` prefix). Verified the rule is
  sed-head-scoped so the widening over-denies nothing real: no other GNU sed
  short flag contains `i` (shorts are n/e/f/i/l/E/r/s/b/z — only `-i`
  carries it; `--...` longs never match a single-dash bundle pattern).
  Verified, then SUPERSEDED by FIX 2 (below) — the widening is moot once the
  head denies whole; recorded here + in the SHELL_INTERPRETER_HEADS comment.
- FIX 2 (sed e/w — whole-head deny): `sed` joins SHELL_INTERPRETER_HEADS.
  Supersession rationale (recorded in the code comment): GNU sed `e` is a
  `sh -c` exec wrapper (`sed 'e id' file` traced writer ALLOW) and
  `w`/`s///w` write files with no redirect — no flag rule closes the leak,
  so the awk whole-head-deny rationale (uw1: `system()` = arbitrary exec)
  applies verbatim. The now-dead class-c head+flag rule is REMOVED from
  `shellSegmentVerdict` (not folded — single reason, no dead code). This
  supersedes the em4 class-c preserved-allow design. Fail-closed over-deny:
  `sed -n 1p` stream transforms deny too — the writer's shell is for
  tests/git, the edit tool handles file content, sed transforms are
  marginal. The `sed -n 1p file` allow pin FLIPS to deny with that rationale.
  Posture consequence (noted, not drift): seeker/expert sed rows move
  UNCLASSIFIABLE → INTERPRETER and dispatcher TYPED-ONLY → INTERPRETER —
  the interpreter check binds every seat and precedes both, so whole-head
  deny necessarily re-tags them. Updated in the test file.
- FIX 3 (git sweep): `reset` (even soft reset moves HEAD; `--hard`
  discards worktree changes — deny whole), `switch` (the `checkout` twin,
  incl. `-c`), `merge`, `rebase`, `cherry-pick`, `revert`, `am` (apply's
  sibling — the denied-patch class), `worktree` (add/remove mutate) join
  SHELL_DENIED_GIT_SUBCOMMANDS. Whole-deny each; the em4 class-d rationale
  applies verbatim. Same over-deny class (`git add reset` denies like
  `git add clean`). Preserved allows untouched: init/add/commit/push/pull/
  fetch, grep/rg -i, bun test, `bunx tsc --noEmit`, rm flows.

## Follow-up test matrix

- New deny rows (writer): `sed -in`, `sed -i.bak`, `sed -ni`,
  `sed 'e id' file` (all INTERPRETER via the head); `git reset --hard`,
  `git switch -c x`, `git merge x`, `git rebase`, `git cherry-pick x`,
  `git revert x`, `git am p.diff`, `git worktree add x` (all DESTRUCTIVE
  via the any-token scan); plus whole-deny pins `git reset --soft HEAD~1`,
  `git switch main`, `git worktree remove x`.
- FLIPPED pin: `sed -n 1p file` (was allow) → deny INTERPRETER, with the
  `-e` stream-transform forms and the re-tagged every-seat posture rows.
- Preserved allows re-verified green: git init/add/commit/push/pull/fetch,
  `git status/log/diff`, grep/rg `-i`, bun test, `bunx tsc --noEmit`,
  `rm file.txt`, `rm -rf node_modules`, `find . -name x`.

## Follow-up counts

- `npm test`: 1882 pass / 0 fail (baseline 1870 + 12 new em4 its).
- `npx tsc --noEmit`: 0 errors.
- em4 suite isolation: 75 pass / 0 fail, 8 suites (was 63).

## Follow-up blockers

- None. Tool note (same as round 2): the `edit` tool was unavailable this
  session (persistence version mismatch), so gate + test edits went in via
  an exact-match Python patch script; diff verified surgical.

## Commit + deploy (dispatch-em4, 2026-12-05)

- Gates: `npm test` 1882 pass / 0 fail, 509 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (old PID 35351 -> new PID 41576 LISTEN); poll gate `/tmp/pollgate.sh` POLL_PASS iter=6, `api plugin.list` 106 total / 0 failed, dispatch present.
