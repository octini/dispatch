# dispatch-2qg — quoted dash tokens bypass the blanket dash arms

## Objective
Close Horowitz t73 review F-1 (deny-side only, one-line hardening per arm):
quoted dangerous flags denied unquoted but allowed quoted because
`token.startsWith("-")` never holds for a quoted token.

## Touch set
- `src/v2/authority-gate.ts` (2 hunks + comments, deny-side only)
- `src/tests/v2-shell-2qg.test.ts` (new, 14 rows, t73 matrix style)

## Arm fixes
1. Runner arm (`writerTestRunnerVerdict`, ~:262): OR-ed
   `unsquashQuotesBackslashes(token).startsWith("-")` into the blanket dash
   check. `"--preload"` → `--preload` → deny OPTION, parity with unquoted.
   Strictly more denies (OR into a deny condition) — no allow flips.
2. Read-only arm (`shellSegmentVerdict` allowlist loop, ~:599-611): hoisted
   `const unsquashed`, reused it in the dangerous-flag check, and OR-ed
   `(unsquashed.startsWith("-") && !isSafeDashToken(head, unsquashed))` into
   the blanket dash check. `"--pre"` → `--pre` → isSafeDashToken fails →
   deny OPTION, parity with unquoted.
- Untouched by design: bunx `--noEmit` arm (quoted `"--noEmit"` denies
  INTERPRETER — allow-side never expands, t73 no-expansion rule, locked by
  test) and the writer fall-through loop (no blanket dash arm there;
  broader-shell posture performs structural + dangerous-flag checks only).

## Parity trace (verified against the code via built dist BEFORE the fix)
| command | unquoted | quoted (before → after) |
|---|---|---|
| `bun test --preload evil.ts` (writer) | deny OPTION | ALLOW → deny OPTION |
| `bun test --grep=x` (writer) | deny OPTION | ALLOW → deny OPTION |
| `rg --pre cmd` (seeker) | deny OPTION | ALLOW → deny OPTION |
| `rg --grep=x file` (seeker) | deny OPTION | ALLOW → deny OPTION |
| `git log --grep=x` (seeker) | ALLOW | ALLOW → ALLOW (safe-listed) |
| `rg -n pattern src` (seeker) | ALLOW | ALLOW → ALLOW (safe letter) |
| `bunx tsc --noEmit` (writer) | ALLOW | deny INTERPRETER (locked, no-expansion) |
Note: the bead's exit example assumed unquoted `--grep=x` allows — the code
denies (runner allows zero dash flags; `--grep` not safe-listed for rg), so
quoted denies too, fail-closed. Benign parity holds via safe-listing.

## Test matrix (`v2-shell-2qg.test.ts`, 14 rows)
- Runner: `bun test "--preload" evil.ts`, `bun test "--grep=x"` → OPTION.
- Read-only: `rg "--pre" cmd`, `rg '--pre' cmd`, `rg "--grep=x" file` → OPTION.
- Parity loop (6 pairs, deepEqual on verdict incl. reason).
- Benign: `git log "--grep=x"`, `rg "-n" pattern src` → ALLOW.
- No-expansion: `bunx tsc "--noEmit"` → INTERPRETER (unquoted stays ALLOW).

## Counts
- `npx tsc --noEmit`: exit 0.
- `npm test`: 1730 pass / 0 fail (baseline 1716 + 14 new).
- 2qg file alone: 14/14. Named shell suites
  (t73+jij+5wk+uyu+7xo+uw1): 309 pass / 0 fail.

## Status
Complete. No commit, no symlink swap, no secrets. Tooling note: the
edit/write tools hard-failed this session (AFT store
`storage_requires_newer_reader`); patches applied via python exact-match
replace with a `/tmp` backup, verified by read-back + typecheck + tests.

## Blockers
None.

## Deploy + commit (dispatch-2qg ship)

- GATES: `npm test` 1730 pass / 0 fail (485 suites); `npx tsc --noEmit` clean (exit 0).
- DEPLOY: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root); `diff -r dist/v2 deps/dispatch-dist` identical; root-4/seats/bootstrap diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (old PID 4049 killed, new PID 7360 LISTEN); poll gate `plugin.list` 106 total / 0 failed, dispatch active.
