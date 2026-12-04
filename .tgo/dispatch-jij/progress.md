# dispatch-jij — prefix-keyword bypass + git-network forms (Horowitz 5wk re-review GAPS-A)

## Objective

Close the live-probed gap: `command git-clean -fdx` / `time git-clean -fdx`
ALLOW while the repo's own dispatch-ftl evidence confirms command strings run
through a shell — so `command <any denied head>` executes. Fold in the two
minor git-network forms from the same review. Pure code + tests; no live
model loop, no commit, no symlink swap.

## Touch set

- `src/v2/authority-gate.ts`
  - `SHELL_INTERPRETER_HEADS` += `command`, `time`, `builtin` (same tier as
    the already-listed `exec`/`eval`/`source` — verified present before the
    change). Comment records the jij decision.
  - New `SHELL_DENIED_GIT_SUBCOMMANDS` token set (`clean`, `daemon`,
    `receive-pack`, `upload-pack`, `upload-archive`); the git-subcommand
    check scans every argv token quote-stripped as before.
- `src/tests/v2-shell-jij.test.ts` — new battery, 23 rows (sibling file; the
  5wk file untouched, its 115 rows green).

## Decisions

- Deny-list the prefix head, NOT the next token as effective head. The bead's
  alternative (evaluate the token after `command`/`time`/`builtin`) was
  considered and set aside: the list is simpler and fail-closed. Over-deny
  `time ls` is asserted in the tests (F-4 precedent), documented not a defect.
- One git-subcommand rule, token-set extension, not a second rule: one
  any-token scan after the head/basename `git` check, one reason, one
  over-deny class (`git add daemon` denies like `git add clean`). Rationale
  for the shared tag: `SHELL_DESTRUCTIVE_REASON` is the established
  "dangerous git subcommand" channel (`clean` itself is a wholesale wipe, not
  rm-style destruction either); splitting per-subcommand reasons (e.g.
  NET-TOOL for `daemon`) buys no enforcement — the NET-tier concern is met by
  the deny itself. Seeker/expert still deny UNCLASSIFIABLE (none allowlisted),
  dispatcher TYPED-ONLY: no seat drift, writer-reached-only check.

## Status

- `npx tsc --noEmit`: clean (exit 0).
- jij battery: 23/23 pass. 5wk battery: 115/115 green.
- Full suite (`npm test`): 1689 pass / 0 fail (baseline 1666 + 23 new).
- No commit, no symlink swap, no secrets touched.

## F1 fix (Horowitz focused review, 2026-12-04)

- `src/v2/authority-gate.ts` git-subcommand scan now tests BOTH
  `stripOuterQuotes(token)` and `unsquashQuotesBackslashes(token)` (same
  mechanism as the rm rule); deny on either hit. Comment notes no new
  over-deny class: a token unsquashing exactly to a denied name lexes to that
  name in real bash — the already-documented `git add daemon` class.
- `src/tests/v2-shell-jij.test.ts` +3 concat pins, all DESTRUCTIVE:
  `git "da"emon`, `git 'uploa'd-pack x`, `git "cle"an`.
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1692 pass / 0 fail
  (baseline 1689 + 3 new). No commit, no symlink swap, no secrets.

## Re-review revision (Horowitz, 2026-12-04) — true over-deny delta, comment + pin only

- `src/v2/authority-gate.ts` F1 comment amended (lines 579-592, no code
  touched): quote-concat tokens (`"da"emon`, `"cle"an`) DO lex exactly to the
  concatenation — those denies are correct. The unsquash-exact over-deny
  families are (a) tokenizer fragments of quoted multi-word operands
  (`git commit -m "clean up"` → fragment `"clean` unsquashes to `clean`;
  widening of the pre-existing standalone-fragment artifact) and (b) escaped
  quote/backslash operands (`git add da\'emon`, `git add cl\\ean`). No local
  scoping possible (per-fragment indistinguishability without quote-aware
  tokenization) — fail-closed stands, writer workaround is rephrasing/rename.
- `src/tests/v2-shell-jij.test.ts` +1 pin row: `git commit -m "clean up"` →
  DESTRUCTIVE, labeled "over-deny (fail-closed, documented)".
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1693 pass / 0 fail
  (baseline 1692 + 1 new). No behavior change, no commit, no symlink swap.

## Commit + deploy (2026-12-04)

- GATES: `npm test` 1693 pass / 0 fail (474 suites); `npx tsc --noEmit` clean (exit 0).
- DEPLOY: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root); `diff -r dist/v2 deps/dispatch-dist` identical; closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (new PID 263); poll gate `plugin.list` 106 total / 0 failed, dispatch present.
