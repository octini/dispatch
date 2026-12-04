# dispatch-t73 — head-level quote/backslash concat bypass (Horowitz jij F2)

## Objective

Close the systemic head-rule bypass: `shellHead` lowercases only, so
letter-quote-letter heads (`r"m"`, `com"mand"`, `gi"t-dae"mon`) lex to
deny-listed heads in real bash while every head rule missed them (writer-seat
fall-through ALLOW). Pure code + tests; no live loop, no commit, no symlink swap.

## Touch set

- `src/v2/authority-gate.ts`
  - New `shellHeadDenyForms(head)` helper (raw + unsquashed, deduped).
  - Deny-side unsquash at: `SHELL_INTERPRETER_HEADS`,
    `WRITER_EXTRA_DENIED_HEADS`, `isVersionedPythonHead`, `isDashedGitHead`,
    destructive `rm`/`rmdir` bind, writer `git`-head gate.
  - Flag-level unsquash at all three `SHELL_DANGEROUS_FLAG_RE` sites:
    read-only allowlist operands, `bun test` runner operands, writer
    fall-through loop.
  - Untouched (exact-full-head): `shellHead`, runner `bun`/`bunx` head match,
    `SHELL_READONLY_HEADS` allowlist lookup.
- `src/tests/v2-shell-t73.test.ts` (new, 20 its, jij/7xo matrix style).

## Decisions

- Deny-side unsquash = fail-closed (F-4 precedent); allow-side exact = no
  fail-open expansion. Quoted `b"un" test` falls through to the deny-side
  checks and denies INTERPRETER via unsquashed `bun` (documented in test +
  helper comment; writer uses plain `bun test`).
- Benign quoted flags (`git log "--grep=x"`) unaffected: `--grep` is not in
  the dangerous set — pinned as a seeker ALLOW.
- `g"it" clean` binds the denied-git-subcommand rule via the unsquashed git
  head (writer-reached-only; read-only seats already returned above).
- Runner `bun test` operand check extended too (same dangerous-flag family).

## Blockers

- AFT `edit`/`write` persistence unavailable during this burst
  (`storage_requires_newer_reader`); applied the 9 source replacements via a
  scripted exact-anchor python patch (each anchor asserted 1x) plus heredoc
  file writes. Re-verify with `git diff --stat` on review.

## Status

- [x] `npx tsc --noEmit` clean (before + after the NET-TOOL split)
- [x] `npm test` green: full suite 1716 pass / 0 fail (baseline 1693/0, +23)
- [x] t73 file alone: 23 pass / 0 fail
- [x] Existing suites green: uyu 80, jij 27, 5wk 115, 7xo 12, uw1 52,
      allowlist 42 — all 0 fail
- [x] Ready for Horowitz review (STATUS report next)

## Verification note (packet correction)

- `w"get" http://x` denies NET-TOOL, not INTERPRETER: `wget`/`curl`/`nc`
  live in the `SHELL_NET_TOOL_RE` class tier, not `WRITER_EXTRA_DENIED_HEADS`
  (confirmed in source). The quoted form broke the regex word-boundary, so the
  fix tests deny forms against the bare tool names and reuses the NET-TOOL
  channel — no reason drift (raw `wget` still denies NET-TOOL via the class
  regex, pinned in-test).
