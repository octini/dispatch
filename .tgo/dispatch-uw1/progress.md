# dispatch-uw1 — progress

## Objective

Implement dispatch-uw1 (Horowitz jse follow-up): writer shell residual
hardening in the `src/v2/authority-gate.ts` shell policy area. Deny the
residual heads (uv, uvx, R/Rscript -e, julia -e, rake, csh/tcsh, awk,
osascript -e, expect -c); lowercase-normalize the head comparison
(macOS case-insensitivity); add the missing bunx-path tests; keep
`bun test` and exact `bunx tsc --noEmit` as the only writer allowances.
Pure code + tests; no live model loop per the item exit gate. No commit,
no symlink swap.

## Touch set

Repo (`/Users/ryan/opencode/dispatch`):

1. `src/v2/authority-gate.ts` (only source file touched; `SEAT_PERMISSIONS`
   shape/order untouched):
   - `SHELL_INTERPRETER_HEADS` gains 11 stored-lowercase heads: `uv`,
     `uvx`, `r`, `rscript`, `julia`, `rake`, `csh`, `tcsh`, `awk`,
     `osascript`, `expect` (+ doc comment recording the awk whole-head
     decision and the lowercase-storage note).
   - `shellHead()` now returns `trim().toLowerCase()` — the single
     comparison site feeding the runner, extra-denied, interpreter, and
     allowlist lookups (+ doc comment). Stored rules stay lowercase.
   - `writerTestRunnerVerdict()` uses `shellHead(argv)` instead of its own
     raw trim (hoisted decl); subcommand/operand compares stay exact.
     Doc comment records the head-insensitive / operand-exact semantics.
2. `src/tests/v2-shell-uw1.test.ts` (new, 155 lines): 6 describes, 37 its
   (matrix below). Mirrors the jse battery helpers/styles.

## Decisions

- **awk: whole-head deny.** `awk` invoking `system()` is arbitrary command
  execution, and no concrete writer need for plain-awk text processing
  outweighs it (writer text reads go through the broader-shell
  structural pass: cat/head/tail/wc/rg/grep all pass). Fail-closed per
  the item preference. Stored as `awk` in `SHELL_INTERPRETER_HEADS`, so
  `awk '{print $1}'` and `awk 'BEGIN {system("id")}'` both deny
  `G3-SHELL-DENY-INTERPRETER` (both pinned by tests).
- **Seat scope: all 11 heads in `SHELL_INTERPRETER_HEADS`, not
  `WRITER_EXTRA_DENIED_HEADS`.** The interpreter-evasion check binds every
  seat (runs before the per-seat head verdict), so seeker/expert get
  `G3-SHELL-DENY-INTERPRETER` (not `UNCLASSIFIABLE`) and dispatcher gets
  `G3-SHELL-DENY-INTERPRETER` (not `TYPED-ONLY`) — uniform with the
  existing interpreter heads (`node`, `bash`, `sh`, `env`, ...). Pinned
  per seat by tests.
- **Allowance case-sensitivity: head-insensitive, operands exact.**
  `Bun test` allows (same binary on case-insensitive macOS); `BUN TEST`
  and `bun TEST` deny `INTERPRETER` (bun subcommands are case-sensitive,
  so the near-miss would error, never run tests — fail-closed costs
  nothing). Likewise `bunx TSC --noEmit` denies `INTERPRETER`, and
  `bunx tsc --NOEMIT` denies `OPTION` (unrecognized flag form). All
  pinned by tests.
- **`-e`/`-c` flag forms need no flag logic:** denying the head whole
  (`r`, `rscript`, `julia`, `osascript`, `expect`) covers every `-e`/`-c`
  invocation and every other eval path through the same binary.
- **Out of scope, left as-is:** the whole-command `SHELL_NET_TOOL_RE`
  (`\b(curl|wget|nc)\b`) is case-sensitive, so an uppercase `NC ...`
  head-normalizes but never reaches a net-tool match (writer would allow
  `NC -l 8080` — see Gaps). Head-comparison scope per the item; the
  regex is a separate comparison site for Horowitz to adjudicate.

## Head / case test matrix (all in `v2-shell-uw1.test.js`, 37/0)

- New heads, writer deny `INTERPRETER` (12 its): `uv run foo`, `uvx foo`,
  `R -e 1`, `Rscript -e 1`, `julia -e 1`, `rake test`, `csh -c ls`,
  `tcsh -c ls`, `awk '{print $1}'`, `awk 'BEGIN {system("id")}'`,
  `osascript -e ...`, `expect -c 'spawn ls'`.
- Uppercase variant per head, writer deny `INTERPRETER` (11 its): `UV`,
  `UVX`, `r`, `RSCRIPT`, `JULIA`, `RAKE`, `CSH`, `TCSH`, `AWK`,
  `OSASCRIPT`, `EXPECT` forms.
- Seat scope (3 its): seeker/expert/dispatcher deny all 11 heads + all 11
  uppercase variants as `INTERPRETER`.
- Case normalization (3 its): `NODE -e 1`, `Bun run x` (runner path,
  non-test subcommand), `Sudo python src/x.py` + `SUDO python3 -c 1`.
- Bunx paths (3 its): `bunx ~/evil` + `bunx tsc ~/x` deny `TRAVERSAL`;
  `bunx tsc $HOME/x` denies `TRAVERSAL`; `bunx tsc src/foo.ts` denies
  `INTERPRETER` (not the exact allowance).
- Allowances (5 its): `bun test`, `bun test src/foo.test.ts`,
  `bunx tsc --noEmit` allow; `Bun test` (+ path) allows; `BUN TEST` /
  `bun TEST` deny; `bunx TSC --noEmit` denies `INTERPRETER`,
  `bunx tsc --NOEMIT` denies `OPTION`.

## Verification

- `npx tsc --noEmit -p tsconfig.json`: clean (exit 0).
- `npm test` (full): **1442 pass / 0 fail**, 421 suites
  (baseline 1405/0 → +37 new uw1 its, delta exact).
- Focused: `node --test dist/tests/v2-shell-uw1.test.js` → 37/0, 6 suites.
- `git status`: repo files dirty include the two touched files plus
  pre-existing dirt (`.beads/`, other `.tgo/` progress files, `AGENTS.md`
  — all unrelated, untouched). No commit, no symlink swap, no secrets.

## Blockers

- None blocking. Tool note: the `edit` tool backend refused twice
  (`storage_requires_newer_reader ... build reads up to 18`); applied the
  three source hunks via `python3` exact-match replace instead, then
  verified with `git diff` (27-line diff, surgical).

## Status

Complete, awaiting Horowitz review. No commit made.

## Gaps

- Uppercase net-tool heads bypass the whole-command regex: `NC -l 8080`
  denies for seeker (`UNCLASSIFIABLE`) and dispatcher (`TYPED-ONLY`) but
  **allows for the writer** (head `nc` matches no deny list; broader-shell
  fallthrough only checks dangerous-flag + traversal). Same class likely
  for `CURL`/`WGET` (whole-command regex miss → writer fallthrough allow;
  seeker/dispatcher still deny). Fix = case-insensitive net-tool regex or
  a normalized-head net-tool check — left for Horowitz adjudication as it
  sits outside the item's head-comparison scope.
- Pre-existing repo dirt (`.beads/interactions.jsonl`, other
  `.tgo/*/progress.md`, `AGENTS.md`) untouched and unrelated to this diff.

## Fix batch (Horowitz NEEDS REVISION, 2026-12-04)

Four source fixes, all in `src/v2/authority-gate.ts` (surgical, no other
source touched):

1. `SHELL_NET_TOOL_RE` (:79) → `/\b(curl|wget|nc)\b/i` (one char; matches
   the `SHELL_CREDENTIAL_RE` /i precedent; whole-command semantics kept;
   over-denies such as `git log --grep NC` are the documented fail-closed
   direction per the F-4 disclosure).
2. `SHELL_TRAVERSAL_RE` (:109) → append `i`. Deny-more only; no existing
   allow-side test uses mixed-case path tokens; the `/dev/null` exemption
   stays consistent under /i (the `(?!null)` lookahead is case-insensitive
   too, so `/DEV/NULL` still exempts — pinned by test).
3. `SHELL_INTERPRETER_HEADS` (:100-107) gains `gawk`, `mawk`, `nawk`
   (stored lowercase; the awk rationale — `system()` = arbitrary exec, no
   writer plain-text need — applies verbatim) + one-line doc-comment
   extension.
4. `SHELL_DANGEROUS_FLAG_RE` (:111-112) → `execdir|exec` alongside
   `exec` (writer `find . -name x -execdir rm {} +` traced to allow via
   fallthrough before; now denies `G3-SHELL-DENY-OPTION`).

Tests appended to `src/tests/v2-shell-uw1.test.ts` (+15 its, existing
matrix style: `assertShellDenies`/`assertShellAllows` helpers):

- Uppercase net tools (2 its): writer `NC -l 8080`, `CURL https://…`,
  `WGET -q https://…` → deny `G3-SHELL-DENY-NET-TOOL`; seeker `NC -l 8080`
  → deny `NET-TOOL` (reason change UNCLASSIFIABLE → NET-TOOL asserted,
  no allow change anywhere).
- `/ETC/` paths (4 its): `cat /ETC/hosts`, `cat /ETC/sudoers`,
  `cat /ETC/ssh/ssh_host_key` deny `TRAVERSAL` for seeker/expert/writer
  (9 verdicts); `cat /dev/null` + `cat /DEV/NULL` still allow
  (seeker ×2, writer ×1).
- awk variants (7 its): writer `gawk 'BEGIN{system("id")}'` → deny
  `INTERPRETER`; lowercase `gawk`/`mawk`/`nawk` + uppercase
  `GAWK`/`MAWK`/`NAWK` `'{print $1}'` forms deny `INTERPRETER`.
- execdir (2 its): writer `find . -name x -execdir rm {} +` → deny
  `OPTION`; `-exec` form still denies `OPTION`.
- Allow-side regression check: no existing allow test uses mixed-case
  path tokens, net-tool words, awk-family heads, or find/execdir forms
  (verified by inspection of `v2-shell-allowlist.test.ts` + full-suite
  green); over-deny direction is fail-closed only.

Verification:

- `npx tsc --noEmit`: clean (exit 0).
- `npm test` (full): **1457 pass / 0 fail**, 425 suites
  (baseline 1442/0 → +15 new its, delta exact).
- Focused: `node --test dist/tests/v2-shell-uw1.test.js` → 52/0,
  10 suites (37 + 15).
- No commit, no symlink swap, no secrets.

Status: fix batch complete, awaiting Horowitz re-review.
