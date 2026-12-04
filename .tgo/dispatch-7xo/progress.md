# dispatch-7xo — absolute-path head invocation bypass (Horowitz uw1 review, HIGH)

## Objective
Close the pre-existing bypass where absolute-path invocations (`/bin/sh evil.sh`,
`/usr/bin/env python x.py`) skipped the writer shell deny lists: the head is the
full path, so exact-match deny lists never hit, and traversal regexes do not
cover `/bin/`. Pure code + tests; no live model loop. No commit, no symlink swap.

## Touch set
- `src/v2/authority-gate.ts` (+17 lines): `shellHeadBasename()` helper + basename
  legs on the two deny-list checks in `shellSegmentVerdict()`.
- `src/tests/v2-shell-7xo.test.ts` (new, 12 tests, uw1 matrix style).

## Decisions
- Basename normalizes ONLY the deny lists (`SHELL_INTERPRETER_HEADS`,
  `WRITER_EXTRA_DENIED_HEADS`): when the head contains `/`, both the full head
  and the basename are checked. The runner allowance (`writerTestRunnerVerdict`)
  and the read-only allowlist (`SHELL_READONLY_HEADS[head]`) stay full-head
  exact — basename matching there would expand seeker/expert allow surface
  (fail-open) and re-open the runner (fail-open). Documented on
  `shellHeadBasename()`.
- Runner fail-closed: `/Users/ryan/.bun/bin/bun test` skips the exact-head
  runner rule, then denies via basename `bun` (interpreter-listed) as
  INTERPRETER; `/usr/local/bin/bunx tsc --noEmit` denies via basename `bunx`
  (extra-denied) as INTERPRETER. The writer runs plain `bun test`, so no
  legitimate flow breaks.
- `env` needed NO list addition: it is already an interpreter head (added in
  the Q38 commit `9825822`, predating uw1), binding every seat. The review's
  "isn't listed" premise was stale; the basename fix alone closes
  `/usr/bin/env python x.py` (verified deny INTERPRETER). No redundant entry
  added to `WRITER_EXTRA_DENIED_HEADS` — the interpreter check already covers
  the writer and runs for every policy.
- Case composes: head lowercases first (`shellHead`), then basename
  (`/BIN/SH` -> `/bin/sh` -> `sh`); locked by test.
- `/bin/rm -rf /` trace (policy decision input, NOT fixed in this task):
  writer verdict after the fix is still `allow G3-SHELL-ALLOW` — `rm` is in
  neither deny list, so the basename fix does not change its posture, and
  plain `rm -rf /` allows identically. Read: the destructive-`rm` posture is
  a separate policy gap. The writer is the sole editor and project-file `rm`
  is arguably editing-adjacent, but `rm -rf /` (and `rm -rf ~`, `rm -rf .`)
  is destructive far beyond any project scope; the current gate has no
  destructive-operand rule for the writer's broader shell (only the
  dangerous-flag and traversal checks, which `-rf /` does not trip). Options
  for the policy decision: (a) deny-list `rm -rf` recursive/forced forms for
  the writer, (b) a targeted destructive-operand rule (`-r`/`-rf` + `/`, `~`,
  `.`, `..` roots), (c) accept-and-document. No test locks the ALLOW either
  way — deliberately left unpinned so the decision is unconstrained.

## Blockers
- None. `edit` tool backend errored (AFT persistence version mismatch), so
  the gate patch went in via a python exact-match replacement (asserted
  count==1 per hunk); test + progress files via heredoc. No behavior impact.

## Status
- DONE, gates green. `npx tsc --noEmit`: 0 errors (baseline 0). `npm test`:
  1469 pass / 0 fail (baseline 1457 + 12 new). No commit, no secrets touched.

## Commit + deploy (dispatch-7xo, 2026-12-04)

- Gates: `npm test` 1469 pass / 0 fail, 429 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root); `diff -r dist/v2 deps/dispatch-dist` identical; root-4/seats/bootstrap diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted (port 49378); poll gate `plugin.list` 106 total / 0 failed, dispatch active.
