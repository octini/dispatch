# dispatch-jse — progress

## Objective

Implement issue dispatch-jse: bounded test-runner allowance for the Writer
(`broader-shell`), plus the pilot toolchain PATH and runbook pre-approval
rule (pilot finding T2). No commit until Horowitz review.

## Touch set

Repo (`/Users/ryan/opencode/dispatch`):

1. `src/v2/authority-gate.ts` — narrow writer-only runner allowance:
   `writerTestRunnerVerdict()` (`bun test` + zero or more relative paths;
   `bunx tsc --noEmit` exactly) checked first for `broader-shell` only, plus
   `WRITER_EXTRA_DENIED_HEADS = ["bunx", "npm", "npx"]` → `INTERPRETER` deny.
   Seeker/expert (`read-only-allowlist`) and dispatcher (`typed-tools-only`)
   paths untouched — all interpreter denies stand.
2. `src/tests/v2-authority-gate.test.ts` — new `dispatch-jse WRITER
   TEST-RUNNER ALLOWANCE` block (9 its): 3 writer allows; writer denies for
   `bun -e` / `bun run test` / `bun` / `bunx tsc` / `bunx vitest` / `bunx` /
   `node` / `npm test` / `npx` / `bash -c` / `sh` / `env` / `python`;
   structural binds (`--watch` → OPTION, `..` / `/etc/` / absolute → TRAVERSAL,
   `FOO=bar` / `PAGER=` → ENV, `bunx tsc --noEmit --watch` → OPTION);
   full deny matrices for seeker/expert (`INTERPRETER` for interpreter heads,
   `UNCLASSIFIABLE` for `bunx`/`npm`/`npx` non-allowlisted) and dispatcher
   (`INTERPRETER` for interpreter heads, `TYPED-ONLY` otherwise).
3. `docs/v2-migration/PILOT-RUNBOOK.md` — §8.1 item 7 (toolchain PATH:
   `bd` `/Users/ryan/.local/bin`, `bun` `/Users/ryan/.bun/bin`, `dolt`
   `/opt/homebrew/bin`; sourced-env verify; pilot-only) and §8.4 item 4
   (pre-approval rule: enumerate every writer path incl. tests/new files; one
   single-use approval per path or matching set; unapproved → `G3-NO-APPROVAL`
   fail-closed; issue before the writer starts; T2 single-use note).
4. `src/tests/v2-shell-allowlist.test.ts` — OUT-OF-LIST, suite-green-driven:
   `Writer broader shell allows beyond the read-only allowlist` now asserts
   `bun test` + `bunx tsc --noEmit` allow (was `npm test` allow, now
   `INTERPRETER`-denied per this issue). Minimal, same intent. Needs Horowitz
   adjudication against the listed-files constraint.

Pilot-only (outside repo, no global edits):

5. `/Users/ryan/opencode/dispatch-pilot-v230/pilot-env.sh` — PATH line is now
   `/Users/ryan/.local/bin:/Users/ryan/.bun/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin`
   (was `/usr/bin:/bin:/usr/sbin:/sbin`).

## Decisions

- Allowance checked BEFORE the `SHELL_INTERPRETER_HEADS` deny but AFTER the
  whole-command structural denies (net-tool, loopback, credential, env-prefix,
  redirect, compound split, pipe/substitution), so `FOO=bar bun test` and
  `PAGER=cat bun test` still deny `ENV` at the outer layer.
- `bun test` operands: any token starting `-` (or matching the dangerous-flag
  regex) → `OPTION`; any token starting `/` or matching `TRAVERSAL_RE`
  (covers `..`, `/etc/`, `/proc/`, `/sys/`, `/root/`, `/dev/` non-null) →
  `TRAVERSAL`. Absolute paths denied even when not sensitive (relative-only).
- Non-`test` `bun` subcommands (`-e`, `run`, bare `bun`) → `INTERPRETER`;
  non-exact `bunx` forms (`tsc` without `--noEmit`, `vitest`, bare `bunx`) →
  `INTERPRETER` (with traversal/option pre-checks for `bunx` operands).
- `npm`/`npx` have no read-only leg: explicit writer `INTERPRETER` deny (they
  were previously writer-allowed; seeker `UNCLASSIFIABLE`, dispatcher
  `TYPED-ONLY` unchanged).
- `node`/`bash`/`sh`/`python`/`env` need no new code (already in
  `SHELL_INTERPRETER_HEADS`); covered by tests to lock the deny.
- Runbook keeps no model pins; no seat broadened; compound `bun test && ls`
  behavior unchanged (per-segment verdicts).

## Verification

- `npm run typecheck`: clean (exit 0).
- `npm test` (full): 1308 pass / 0 fail, 390 suites.
- Focused: `v2-authority-gate.test.js` 32/0 (9 new dispatch-jse its green);
  `v2-shell-allowlist.test.js` 42/0.
- Sourced env: `source pilot-env.sh` → `which bd` =
  `/Users/ryan/.local/bin/bd`, `which bun` = `/Users/ryan/.bun/bin/bun`,
  `which dolt` = `/opt/homebrew/bin/dolt`. Service NOT started per spec.
- `git status`: repo files dirty as listed above; pilot-env.sh is outside the
  repo; NO commit made (HEAD stays `901a2fb`).

## Blockers

- None blocking. Escalation for Horowitz: the `v2-shell-allowlist.test.ts`
  one-assertion update sits outside the spec's listed-files set but is
  required for the `npm test` 0-fail exit gate (old `npm test`-allows
  expectation directly contradicts the mandated writer `npm test` deny).
  Approve or redirect.

## Horowitz findings fix (2026-11-17, no commit per instruction)

### Objective

Close the Horowitz findings on dispatch-jse: blocking runner-head gap,
high expansion escape, nit runbook wording, optional compound test.

### Touch set (surgical, no other-seat broadening)

1. `src/v2/authority-gate.ts` — `WRITER_EXTRA_DENIED_HEADS` gains `yarn`,
   `pnpm`, `corepack`, `tsx`, `ts-node`, `make`, `just`, `nix`, `coffee`
   (writer `INTERPRETER` deny; `bun test` / `bunx tsc --noEmit` remain the
   only writer interpreter allowances). Runner-operand check: any token
   containing `~` or `$` denies `G3-SHELL-DENY-TRAVERSAL` in both the `bun`
   and `bunx` runner paths (expansion escapes the relative-path rule).
   Doc comment updated to record the `~`/`$` rule.
2. `src/tests/v2-authority-gate.test.ts` — 4 new its in the dispatch-jse
   block: one deny assertion per new head (9 heads); `bun test ~/x` deny;
   `bun test $HOME/x` deny; `bun test && ls` writer allows (per-segment
   verdicts: both segments pass under broader-shell, so the composite
   allows — behavior asserted, not changed).
3. `docs/v2-migration/PILOT-RUNBOOK.md` §8.1.7 — "prepends these three
   dirs to `PATH`" → "sets a fixed `PATH`" (matches the observed
   `export PATH=...` in `pilot-env.sh`).

### Decisions

- Expansion deny reuses `G3-SHELL-DENY-TRAVERSAL` (existing reason, no new
  tag) — `~`/`$` tokens are path escapes like `..`/absolute.
- Compound test asserts ALLOW (verified against the per-segment rule:
  writer `ls` passes the broader-shell structural checks), closing the
  finding's either-branch without a behavior change.
- Seeker/expert/dispatcher paths untouched; `SHELL_INTERPRETER_HEADS`
  untouched.

### Verification

- `npm run typecheck`: clean (exit 0).
- `npm test` (full): 1312 pass / 0 fail, 390 suites.
- Focused: `v2-authority-gate.test.js` + `v2-shell-allowlist.test.js`
  combined 78 pass / 0 fail; 4 new Horowitz its green by name.
- Runbook: 1 "sets a fixed" hit at line 143; 0 "prepends" remaining.
- No commit made (working tree dirty only with these edits).

### Status

Complete, awaiting Horowitz re-review. No commit made.

## Gaps

- ~~`yarn`/`pnpm` heads left as-is~~ CLOSED by the Horowitz fix above:
  `yarn`, `pnpm`, `corepack`, `tsx`, `ts-node`, `make`, `just`, `nix`,
  `coffee` now deny under writer broader-shell with per-head tests.
- Compound `bun test && <unallowlisted>` for writer still follows the generic
  broader-shell per-segment rule (not additionally restricted).
- Pre-existing repo dirt (`.beads/interactions.jsonl`,
  `.tgo/dispatch-4mw.21/progress.md`, `AGENTS.md`, untracked pilot-runs/RUN16
  files) untouched and unrelated to this diff.
