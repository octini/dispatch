# dispatch-5wk — interpreter-evasion taxonomy sweep (uyu/7xo residuals)

## Objective

Close the named residuals: deny every candidate head for the writer (fail-closed;
exception only with a concrete writer need — none found), plus the three
destructive-command patterns. Pure code + tests; no live loop, no commit.

## Touch set

- `src/v2/authority-gate.ts` — lists, `delete` flag, versioned-python prefix,
  `git clean` writer check (all with `dispatch-5wk` comments).
- `src/tests/v2-shell-5wk.test.ts` — new battery, 95 rows.

## Decisions

Default posture throughout: deny every candidate. The writer edits code and
runs project tests (`bun test`, `bunx tsc --noEmit`), nothing else — no
exception granted.

### Part 1 — per-head table (head → list → rationale)

All stored lowercase; the head comparison lowercases first (uw1), so uppercase
variants hit the same deny. Deny-side basename leg per 7xo (`/usr/bin/X`
denies like `X`).

SHELL_INTERPRETER_HEADS (binds every seat — structural evasion):

| head | rationale |
|---|---|
| tclsh, wish | Tcl shells — arbitrary exec |
| swift | `swift -e` eval / script run |
| go | `go run` executes; whole-head deny over-denies `go build` fail-closed (no writer go need) |
| groovy, scala, kotlin, clojure, clj | JVM runners — arbitrary exec |
| dart | `dart run` executes |
| crystal | compiles + runs |
| elixir, erl | BEAM eval (`elixir -e`, `erl -eval`) |
| octave | `--eval` |
| sbcl, guile, racket, raku | Lisp eval forms |
| ghci, runghc, stack | Haskell toolchain exec (`ghci`, `runghc`, `stack run`) |
| busybox | multi-call: `busybox sh`/`awk`/`rm` re-enters denied heads |
| rbash | still a shell |
| nu, xonsh, elvish | alt shells |
| pypy, pypy3, ipython | versioned/alias python — exact-listed (aliases, no pattern needed) |
| python3.N | PREFIX rule, not enumeration: `/^python3\.\d/` on head AND basename — future-proof (3.14+), fail-closed on any version suffix |
| shred, truncate, unlink | destructive file ops; no writer need (writer has `rm` for deliberate deletions; these bypass that rule's allow legs) |
| dd | disk destroyer; whole-head deny (even `if=`-only reads can hit raw devices; `of=` writes raw) |
| java, jshell | JVM runners — `java -jar` executes arbitrary bytecode; `jshell` is an interactive eval loop |

WRITER_EXTRA_DENIED_HEADS (writer-scoped; seeker/expert already
UNCLASSIFIABLE, dispatcher TYPED-ONLY — posture pinned, no drift):

| head | rationale |
|---|---|
| nohup, timeout, nice, setsid, stdbuf | detach/reorder execution around an arbitrary command |
| screen, tmux, script | terminal multiplexers; `script -c` re-invokes a shell |
| ssh, scp, sftp, rsync, telnet | remote/transport; `rsync -e` smuggles a shell |
| docker, podman, kubectl, nerdctl | container escape tier |
| launchctl | service control |
| open | macOS app launch — same tier as `osascript` |
| brew, gem, pip, pip3, cargo | writer package-runner tier; same rationale as listed `npm`/`npx` (install-and-execute) |

Verified already-covered: `env` is a listed interpreter head (Q38) — no addition needed.

### Part 2 — pattern decisions

- `find -delete`: added `delete` to `SHELL_DANGEROUS_FLAG_RE` alongside
  `-exec`/`-execdir` (matches `-delete` and `--delete`; writer denies OPTION).
- `git clean`: deny the SUBCOMMAND ENTIRELY for the writer (any flags, incl.
  bare `git clean`), implemented as a writer-reached-only head+subcommand
  check (`head/base == git` + `argv[1] == clean` → DESTRUCTIVE) placed after
  the destructive rule, before the writer fall-through loop. Not a flag
  pattern: `-f`/`-d`/`-x` are ordinary flags elsewhere (`-d` is a safe `ls`
  letter), so flag-scoping would over-deny globally or invite `-fd`-bundle
  evasion. Rationale: wholesale untracked wipe; writer has `rm` for deliberate
  deletions. Seeker/expert already UNCLASSIFIABLE, dispatcher TYPED-ONLY.
- `dd of=`: denied the `dd` HEAD entirely (see table) — no flag-scoping; disk
  destroyer, no writer need.

## Test matrix (src/tests/v2-shell-5wk.test.ts, 10 suites / 95 rows)

- Writer denies every new interpreter-list head (33 rows, INTERPRETER).
- Writer denies every new extra-denied head (24 rows, INTERPRETER — same family tag).
- Uppercase sample (11 rows, incl. `Kubectl`, `DD`, `PIP3`).
- Versioned python: 3 versioned forms + basename leg + uppercase + tightness
  pin (`python3foo` allows — prefix needs dot+digit).
- Seat scope: interpreter sample INTERPRETER for seeker/expert/dispatcher;
  extra-denied sample UNCLASSIFIABLE (seeker/expert) / TYPED-ONLY (dispatcher).
- `-delete`/`--delete` → OPTION; `-exec`/`-execdir` re-pinned; seeker/dispatcher drift pinned.
- `git clean -fdx/-f/-fd/bare` + basename → DESTRUCTIVE; seeker/expert/dispatcher drift pinned.
- `dd if=x of=/dev/sda` + `if=/dev/zero` form → INTERPRETER.
- Allows green: all 7 writer git metadata forms, plain `find -name`, `bun test`,
  `bunx tsc --noEmit`, `rm file.txt`, `rm -rf node_modules`.

## Status

- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 1646 pass / 0 fail (baseline 1551/0 + 95 new rows).
- No commit, no symlink swap, no secrets. Ready for Horowitz review.

## Horowitz follow-up (focused re-review fixes)

FINDING 1 — git clean evadable (`argv[1] === "clean"`):
- Rule shape changed: after the head/basename `git` check, scan EVERY argv
  token whose quote-stripped form (reuse `stripOuterQuotes`) is exactly
  `clean` → deny DESTRUCTIVE. Catches `git -C . clean -fdx`,
  `git --no-pager clean -fdx`, `git "clean" -fdx` with one rule.
- Known over-deny (fail-closed, F-4 precedent): a path operand literally
  named `clean` (`git add clean`) denies too — documented at the rule site,
  pinned by a test row.
- Tests: 3 evasion rows + 1 over-deny row in the git-clean describe;
  existing git-clean rows green.

FINDING 2 — versioned/aliased python siblings:
- `isVersionedPythonHead` widened to `/^(python|pypy)3\.\d/` (`pypy3.10` is a
  real versioned binary name in official pypy distributions); `ipython3`
  exact-listed in SHELL_INTERPRETER_HEADS (real alias binary on
  Debian/Ubuntu); comment basis fixed (was "aliases, not versions").
- Tests: `pypy3.10 x.py` deny, `ipython3 -c "import os"` deny, uppercase
  `PYPY3.10`/`IPYTHON3` sample; tightness extended with `python3.foo` ALLOW.
  That ALLOW is fail-open-on-non-command parity, not just regex tightness:
  no `python3.foo` binary exists (real version suffixes are digits), so an
  unmatched head is simply an unknown writer command falling through to ALLOW
  — the same posture as `python3foo`.

FINDING 3 (rides along) — pilot writer git flow pinned in ALLOWS:
- `git add -A .`, `git commit -m x`, `git push` → ALLOW.

FOLDED RESIDUALS — java/jshell (same sweep family, two heads):
- `java` (`-jar` executes arbitrary bytecode) and `jshell` (interactive eval
  loop) added to SHELL_INTERPRETER_HEADS with rationale lines in the decision
  table; deny rows (`java -jar evil.jar`, `jshell -q`) via the
  interpreter-dict loop.

## Status (follow-up)

- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 1656 pass / 0 fail (baseline 1646/0 + 10 new rows).
- No commit, no symlink swap, no secrets. Ready for focused re-review.

## Horowitz re-review blocker (round 2) — dashed git multi-call forms + config-env

BLOCKER (verified on this box): the git-clean rule gated on
`head === "git" || base === "git"` and scanned `argv.slice(1)` — it never saw
the head `git-clean`. `/Library/.../git-core/git-clean` is a symlink to the
git multi-call binary (CLT ships it; confirmed `git-clean -> ../../bin/git`
via read-only `ls -l`, no execution); exec dispatches on argv[0] → `clean`
builtin → `git clean -fdx` RUNS. Same family, PATH-reachable:
`git-receive-pack`, `git-upload-pack`, `git-upload-archive`, `git-shell`
(bare heads matched no deny list while the `--upload-pack`/`--receive-pack`
flag denies exist precisely to block these transports; `git-shell -c
"git-upload-pack <path>"` is an arbitrary-repo read outside all gating).

FIX (all in `src/v2/authority-gate.ts`):
- `isDashedGitHead(head)` = `/^git-/`, checked against the already-lowercased
  head AND the 7xo basename alongside `isVersionedPythonHead` — deny reason
  INTERPRETER (interpreter-tier: binds every seat, before the typed-only /
  allowlist branch; zero writer need — dashed forms are script/harness
  invocation). Uppercase composes via lowercase-first (`GIT-CLEAN` denies).
  Known over-deny (fail-closed, pinned): benign `git-clean --help` denies
  either way.
- `config-env` added to `SHELL_DANGEROUS_FLAG_RE` (before `config` so the
  longer form matches): real git >=2.31 global option the bare `config`
  alternative misses (`config` there is followed by `-`, not `=`/end).
  `git --config-env=alias.bar=EV bar` → deny OPTION (flag isolation).

TESTS (`src/tests/v2-shell-5wk.test.ts`, +10 rows):
- Writer: absolute-path CLT `git-clean -fdx` → INTERPRETER; bare
  `git-receive-pack` → INTERPRETER; `git-shell -c "git-upload-pack
  /srv/repo.git"` → INTERPRETER (concrete path — the `<path>` placeholder
  form denies REDIRECT on the brackets first, defense in depth); `
  git-upload-archive x` → INTERPRETER; `GIT-CLEAN -fdx` → INTERPRETER;
  over-deny `git-clean --help` → INTERPRETER; `git
  --config-env=alias.bar=EV bar` → OPTION.
- Seat drift: seeker/expert/dispatcher deny all four dashed forms as
  INTERPRETER (one `it` per seat, reasons asserted).
- Existing 105 rows green (full suite, no live loop).

DOC NITS (this file): added the missing java/jshell decision-table row
(rationale previously only at authority-gate.ts:121-123); re-documented the
`python3.foo` ALLOW as fail-open-on-non-command parity.

## Status (re-review blocker)

- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 1666 pass / 0 fail (baseline 1656/0 + 10 new rows).
- No commit, no symlink swap, no secrets. Ready for focused re-review.
