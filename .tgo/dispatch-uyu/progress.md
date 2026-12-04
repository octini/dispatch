# dispatch-uyu — progress

## Objective

Implement dispatch-uyu (Horowitz 7xo review Q4 recommendation (b), exact
shape): a destructive-operand rule for `rm`/`rmdir` in the shell segment
verdict path. Repo-side changes uncommitted (Horowitz review follows).
Pure code + tests; no live model loop. No commit, no symlink swap.

## Touch set

Repo (`/Users/ryan/opencode/dispatch`), two files only:

1. `src/v2/authority-gate.ts` (only source file touched):
   - New `SHELL_DESTRUCTIVE_REASON = "G3-SHELL-DENY-DESTRUCTIVE"` — distinct
     tag in the existing `G3-SHELL-DENY-*` family (NET-TOOL, LOOPBACK-PORT,
     CREDENTIAL, ENV, REDIRECT, PIPE, INTERPRETER, TYPED-ONLY,
     UNCLASSIFIABLE, OPTION, TRAVERSAL, UNKNOWN-SEAT).
   - New `SHELL_DESTRUCTIVE_PROTECTED`: `PROTECTED_PATH_DEFAULTS` minus
     `node_modules/`, trailing slashes stripped for exact/prefix compare.
   - New `isDestructiveOperand()` (7 arms) + `shellDestructiveVerdict()`
     (head full-or-basename is `rm`/`rmdir` via `shellHeadBasename`, per the
     7xo deny-side convention; checks every `argv.slice(1)` token).
   - One hook in `shellSegmentVerdict()`: after the per-seat head verdict
     (interpreter / typed-only / read-only-allowlist), before the writer
     fall-through traversal/option loop and `return null`.
2. `src/tests/v2-shell-uyu.test.ts` (new, 110 lines): 6 describes, 27 its,
   matrix style follows `v2-shell-allowlist.test.ts`.

## Decisions

- Tag: `G3-SHELL-DENY-DESTRUCTIVE` (family-consistent, distinct per spec).
- Arm 6 (`*`): IMPLEMENTED (lean deny per the review). Rationale: `rm *`
  wipes every non-dot entry in the cwd — the same irreversible bulk-delete
  class as the other arms, one token that can never name a single intended
  file. Fail-closed is the safe direction; the workaround is naming the
  file (`rm build`). Recorded in the test file beside the assert.
- Arm 7 scope: exact/prefix compare only (no any-depth suffix): `src/…`
  paths sitting above a protected name (e.g. `src/credentials`) stay ALLOW
  — the spec arm is "equals or sits under", and the only named close is
  `rm -rf .git`. Absolute protected forms need no separate check: arm 4
  (any absolute operand) already denies them.
- Backtick arm is defense-in-depth: a bare backtick already denies as
  `G3-SHELL-DENY-PIPE` at the class-regex layer before the segment verdict
  is reached; the operand check still names it for completeness.
- No `permission-gate.ts` change: that gate's writer/user-primary shell is
  the supervised implementer's shell by design (static write-intent screen
  only); the destructive-operand rule lives in the v2 authority gate per
  the review's specified shape.

## Placement verification

Documented order: class regexes before per-seat head verdict (gate comment
on `shellPolicyVerdict`: "a curl-to-loopback probe reports NET-TOOL, and
structural evasion reports before the per-seat head verdict").
Verified against the code:

1. `shellPolicyVerdict()` runs the class regexes first (NET-TOOL,
   LOOPBACK-PORT, CREDENTIAL, ENV, REDIRECT), then splits compounds and
   recurses per segment, then PIPE/SUBSTITUTION — all before
   `shellSegmentVerdict()` is ever called.
2. Inside `shellSegmentVerdict()`, the new `shellDestructiveVerdict()`
   call sits after the interpreter-head deny, after the `typed-tools-only`
   early deny, and after the full `read-only-allowlist` block — before the
   final writer traversal/option loop and `return null` (the writer
   fall-through).
3. Order effect (asserted in tests): seeker/expert `rm` never reaches the
   rule — denied `G3-SHELL-DENY-UNCLASSIFIABLE` in the allowlist block;
   dispatcher `rm` never reaches it — denied `G3-SHELL-DENY-TYPED-ONLY`.
   Only the writer verdict changes.

## Test matrix

All writer denies assert `G3-SHELL-DENY-DESTRUCTIVE`; allows assert
`G3-SHELL-ALLOW`.

- Arms 1–5 (12 its): `rm -rf /`, `rm -rf /*`, `rm -rf ~`, `rm -rf ~/x`,
  `rm -rf .`, `rm -rf ..`, `rm -rf ./x`, `rm -rf ../x`, `rm -rf /usr`,
  `rm -rf /tmp/x`, `rm -rf $HOME`,
  `rm -rf /Users/ryan/opencode/dispatch-live-244/tmp/x`.
- Arm 6 (1 it): `rm -rf *` → deny (rationale in comment).
- Arm 7 (4 its): `rm -rf .git`, `rm -rf .git/hooks`, `rm -rf AGENTS.md`,
  `rmdir .agents` → deny.
- Binding (3 its): `rmdir /tmp/x` → deny; `/bin/rm -rf /` → deny (7xo
  basename composition); `rm file.txt && rm -rf /` → deny (every segment).
- Preserved allows (4 its): `rm -rf node_modules`, `rm file.txt`,
  `rm -rf build`, `rmdir empty-dir` → ALLOW.
- Documented false-deny (1 it, F-4 precedent comment + workaround):
  `rm -rf ./build` → deny; workaround `rm -rf build` (asserted ALLOW).
- Seat split (2 its): seeker/expert `rm -rf /tmp/x` and `rm -rf /` still
  `G3-SHELL-DENY-UNCLASSIFIABLE` (no drift); dispatcher `rm -rf /` still
  `G3-SHELL-DENY-TYPED-ONLY`.

## Status

- `npx tsc --noEmit`: clean (exit 0).
- `npm test` (rebuild + `node --test dist/tests/*.test.js`): 1496 pass,
  0 fail (baseline 1469/0; +27 new its, all in `v2-shell-uyu.test.js` —
  verified standalone: 27 pass, 0 fail).
- No commit, no symlink swap, no secrets touched.

## Blockers

None.

## Residuals (out of scope — candidates for the 5wk sweep)

The writer fall-through still permits any non-listed head: `find / -delete`,
`git clean -fdx`, `dd of=`, `shred`, `truncate`, `unlink`, `busybox`
(multi-call applet — `busybox rm -rf /` head-unlisted → fall-through allow;
5wk-sweep candidate) (and the BAND-4
KNOWN-PASSES set: `sed -i`, `install(1)`, `python -c`, `base64|sh`, `xargs`,
residual `dd` forms) reach the writer ALLOW. Unchanged by this item; the
5wk sweep is the named vehicle.

## Horowitz focused re-review fix — arm-2 tilde variants (2026-12-04)

- `src/v2/authority-gate.ts:264` (`isDestructiveOperand` arm 2):
  `token === "~" || token.startsWith("~/")` → `token.startsWith("~")`.
  Leading-tilde tokens always expand (`~+`/`~-` → cwd/prev-cwd, `~<user>` →
  home dir — same wipe class as denied `rm -rf .` / `rm -rf ~`); mid-token
  `~` stays a literal filename, so `startsWith` stays tight. Doc comment arm-2
  phrase updated to match. Runner allowance asymmetry (`token.includes("~")`
  at :185) left as-is — allowance is stricter-scoped, deny is broader.
- New rows in `src/tests/v2-shell-uyu.test.ts` (+5 its):
  deny `rm -rf ~+`, `rm -rf ~-`, `rm -rf ~ryan` → G3-SHELL-DENY-DESTRUCTIVE
  (gap-1); deny `rm -rf .git/` trailing-slash protected (gap-4 nit);
  allow `rm -rf file~backup` (locks startsWith tightness).
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1501 pass / 0 fail
  (baseline 1496/0 + 5 new; uyu file standalone 32/32).
- No commit, no symlink swap, no secrets.

## Horowitz focused re-review fix — quoted operands + --no-preserve-root (2026-12-04)

- `src/v2/authority-gate.ts`:
  - New `stripOuterQuotes()` (repeatable paired-outer-strip: `'"x"'` -> `"x"` -> `x`).
    `shellDestructiveVerdict()` runs `isDestructiveOperand` on BOTH raw and
    stripped tokens, denies on either hit. Comment notes the stripped-form
    arm 2/6 over-denies (`rm -rf "~"`, `rm -rf "*"` deny benign literals —
    fail-closed, `./build` false-deny precedent).
  - `SHELL_DANGEROUS_FLAG_RE`: added `no-preserve-root` (GNU form of the `/` escape).
- `src/tests/v2-shell-uyu.test.ts` (+6 its):
  - Deny DESTRUCTIVE: `rm -rf "/"`, `rm -rf '.'`, `rm -rf ".git"`.
  - `rm -rf ".."` denies DESTRUCTIVE post-fix (stripped `..` hits arm 3
    first; pre-fix it denied incidentally via `..` substring TRAVERSAL —
    reason upgrades, deny holds; pinned post-fix).
  - `rm -rf --no-preserve-root /` denies DESTRUCTIVE (`/` fires first);
    `rm --no-preserve-root file.txt` denies G3-SHELL-DENY-OPTION (pins the
    flag addition in isolation).
  - Tightness `rm -rf file~backup` still ALLOW (verified, untouched).
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1507 pass / 0 fail
  (baseline 1501/0 + 6 new; uyu file standalone 38/38).
- No commit, no symlink swap, no secrets.
\n
## Horowitz focused re-review fix — partial-quote/backslash unsquash (2026-12-04)

- Gap (REQUIRED finding, writer-seat ALLOW today): the dual raw+stripped check
  only covered fully-enclosing quote pairs. Adjacent-quote concat and
  backslash escapes passed both checks unchanged while real shell lexes them
  into destructive operands: `rm -rf '/'x` -> `/x`, `rm -rf '/'*` -> `/*`
  glob, `rm -rf \/` -> `/` (arm 4's startsWith("/") misses the `\` lead).
  Pre-7xo these were also open (no regression) — same evasion intent this
  fix exists to close.
- `src/v2/authority-gate.ts`:
  - New `unsquashQuotesBackslashes()` alongside `stripOuterQuotes()` (strip
    ALL `'`/`"`/`\` chars). `shellDestructiveVerdict()` token loop runs
    `isDestructiveOperand` on the unsquashed form too (only for tokens
    containing a quote/backslash) and denies on hit with the same
    G3-SHELL-DENY-DESTRUCTIVE tag. ~5 lines in the loop + helper.
  - Comment notes the extended over-deny posture: exotic literal names
    (`\*`, `'~x`) deny benign literals — fail-closed, consistent with the
    rule's disclosed false-deny class (`./build`, `"~"`/`"*"` precedent).
  - Non-blocking note (NOT changed): `rm -rf */*` stays allowed — pre-7xo
    arm-6 exact-`*` shape, accepted at the 7xo review; widening arm 6 is a
    policy question, not a defect in this fix.
- `src/tests/v2-shell-uyu.test.ts` (+3 its): deny DESTRUCTIVE `rm -rf '/'x`,
  `rm -rf '/'*`, `rm -rf \/`; existing 38 its untouched.
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1510 pass / 0 fail
  (baseline 1507/0 + 3 new; uyu file standalone 41/41).
- No commit, no symlink swap, no secrets.

## Horowitz round-three re-review fix — backslash-newline continuation join (blocker finding 1 + minor finding 2 + nit, 2026-12-04)

- Gap (blocker): `SHELL_COMPOUND_SPLIT_RE` splits on bare `\n`, so a trailing
  `\` opened an evasion. `rm -rf \` + newline + `/` split into [`rm -rf \`, `/`]:
  segment 1's lone `\` unsquashed to `""` (not destructive → allow) and segment 2
  `/` is a HEAD, not an operand (head != rm/rmdir, base "" → null → writer ALLOW)
  — real bash strips the `\`-newline pair and executes `rm -rf /`. Head-migration
  variant `rm \` + newline + `-rf .git` likewise allowed both segments.
- `src/v2/authority-gate.ts` (`shellPolicyVerdict`): join-before-split —
  `const lexed = command.replace(/\\\r?\n/g, "")` as the first statement, and
  every downstream check (class regexes, compound split, pipe/substitution,
  segment verdict) reads `lexed`. Order verified in the diff: join → class
  regexes → compound split → segment verdicts (recursion re-applies the join
  idempotently). Bash removes the pair entirely and the preceding space survives,
  so `rm -rf \` NL `/` lexes as `rm -rf /`.
- Closes both variants: operand-migration → `rm -rf /` arm 1/4 deny; head-migration
  → `rm -rf .git` arm 7 deny. CRLF (`\` + `\r\n`) joins too (live-verified:
  `rm -rf \` + CRLF + `/` → DESTRUCTIVE deny).
- Finding 2 (claimed-shape drift): the promised `*/*` note now exists — `//`
  line comment at the arm-6 code site (`if (token === "*")`): `*/*`-family
  compounds (`*/*`, `*/x`) stay ALLOW — pre-7xo arm-6 exact-`*` shape, accepted
  policy; widening arm 6 is a maintainer policy question, not a defect. (Placed
  as `//` lines: a literal `*/*` inside the surrounding `/** */` doc comment
  terminates it via `*/` — first attempt broke `tsc`, relocated.)
- Nit: unterminated `` `'~x `` over-deny example → terminated `` `'~x'` ``.
- Residual pointer: `busybox` (`busybox rm -rf /` head-unlisted → fall-through
  allow) added to the residuals list above; 5wk-sweep candidate.
- `src/tests/v2-shell-uyu.test.ts` (+4 its): deny DESTRUCTIVE for both migration
  variants; ALLOW for joined benign `bun test \` NL `src/foo.test.ts` (no join
  over-deny); plus a pin for the documented spec deviation — the brief's
  `bun test \` NL `--bail` → ALLOW example cannot hold: the narrow writer runner
  allowance denies EVERY dash flag (pre-existing, pinned by `bun test --watch`
  → OPTION), so joined `bun test --bail` denies G3-SHELL-DENY-OPTION by runner
  policy, not by the join. Widening the runner is a maintainer policy question,
  out of scope; deviation recorded here and in the test comment.
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1514 pass / 0 fail
  (baseline 1510/0 + 4 new; uyu file standalone 45/45).
- Infra note: the structured edit tool was unusable this session (AFT persistence
  version mismatch — write ops refused, read-only OK), so all edits went in via
  scripted `python3` file rewrites over `bash` with exact-match guards, verified
  by `git diff` per hunk. No commit, no symlink swap, no secrets.

## Horowitz round-four re-review fix — odd-run backslash-newline join (blocker, 2026-12-04)

- Gap (blocker, code-traced by the reviewer): the round-three join
  `command.replace(/\\\r?\n/g, "")` consumed `\`+newline UNCONDITIONALLY.
  But bash lexes `\\` as one literal backslash — the pair is consumed by the
  escape, so the newline is a command TERMINATOR, not a continuation.
  `echo \\` + NL + `rm -rf /` joined to `echo \rm -rf /` (one segment, head
  `echo` unlisted -> fall-through ALLOW); real bash executes `echo \` then
  `rm -rf /`. The join regressed deny->allow and reopened the class it claims
  to close. Same for `ls \\<NL>rm -rf .git`, `cat x \\<NL>rm -rf /`, CRLF.
- `src/v2/authority-gate.ts` (`shellPolicyVerdict`): odd-run join only —
  `command.replace(/(?<!\\)(?:\\\\)*\\\\\r?\n/g, "")`. Semantics:
  `(?<!\\)` starts the run; `(?:\\\\)*` consumes backslash PAIRS; `\\`
  consumes one more (odd total); then the newline. Even runs (`\\`+NL,
  `\\\\`+NL) do NOT match -> newline preserved -> compound split sees both
  commands (round-three deny restored). Odd runs (`\`+NL, `\\\\\\`+NL) match ->
  consumed (continuation, round-four deny preserved).
- Implementation: direct JS lookbehind regex (exact review shape) — supported
  in the Node >=22 / bun runtimes (green suite below); no scanner fallback
  needed. Comment at the join site updated to the odd/even semantics.
- `src/tests/v2-shell-uyu.test.ts` (+6 its):
  - Deny DESTRUCTIVE even-count: `echo \\`+NL+`rm -rf /`,
    `ls \\`+NL+`rm -rf .git`, `cat x \\`+NL+`rm -rf /`, CRLF variant
    `echo \\`+CRLF+`rm -rf /` (compound split sees both; rm segment denies).
  - Deny DESTRUCTIVE odd double-continuation `rm -rf \`+NL+`\`+NL+`/`
    (each NL preceded by 1 backslash, consumed twice -> `rm -rf /`).
  - Allow benign even-count `echo \\`+NL+`echo hi` (both segments benign —
    no over-deny from the preserved split).
  - Self-correction during implementation: the double-continuation row was
    first written with a 2-backslash middle line (even run -> preserved
    newline -> ALLOW, suite caught it 1 fail); corrected to the specified
    single-backslash form, suite green.
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1520 pass / 0 fail
  (baseline 1514/0 + 6 new; uyu file standalone 51/51).
- No commit, no symlink swap, no secrets.

## Commit + deploy (dispatch-uyu, 2026-12-04)

- Gates: `npm test` 1520 pass / 0 fail, 446 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root); `diff -r dist/v2 deps/dispatch-dist` identical; root-4/seats/bootstrap diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted (port 49378); poll gate `plugin.list` 106 total / 0 failed, dispatch active.
