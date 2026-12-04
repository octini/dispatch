# dispatch-h08 — progress

## Objective

Nested protected paths for rm: `rm -rf src/credentials`,
`rm -rf packages/foo/.git`, `rm -rf sub/AGENTS.md` → writer ALLOW, while
the edit gate's `isProtectedCandidate` denies edits to the same paths via
any-depth suffix. The writer can rm a file it cannot edit. Fix: extend arm 7
to any-depth matching reusing candidate semantics, keeping the
node_modules exemption (any depth still allows).

## Touch set

Repo (`/Users/ryan/opencode/dispatch`), batched with dispatch-24h (same
file, one diff):

1. `src/v2/authority-gate.ts`:
   - `SHELL_DESTRUCTIVE_PROTECTED` keeps slash forms (was stripped); the
     shared predicate strips internally, so the prefix check keeps its
     segment boundary (`.gitignore` still ALLOW, matching the edit gate).
   - Arm 7 = `isProtectedCandidateForList(trimmed, SHELL_DESTRUCTIVE_PROTECTED)`:
     top-level exact/under + any-depth suffix/containment, case-insensitive
     (24h composes: `rm -rf src/Credentials` matches the predicate via both).
   - Edit-gate parity by construction: same function body, full vs exempt
     list — `rm` denies wherever `edit` denies (minus node_modules).
2. `src/tests/v2-shell-uyu.test.ts`: `H08 NESTED` (5 rows → DESTRUCTIVE),
   `H08 COMPOSE` (`Packages/Foo/.GIT`, `Sub/Agents.md` → DESTRUCTIVE),
   `H08 CREDENTIAL-PRECEDENCE` (`src/credentials`, `src/Credentials` →
   `G3-SHELL-DENY-CREDENTIAL`, see Decisions), `H08 EXEMPT`
   (`node_modules`, `src/node_modules`, `packages/foo/node_modules`
   → ALLOW).

## Decisions

- Precedence over reorder: `src/credentials` trips `SHELL_CREDENTIAL_RE`
  before any segment verdict, so its observable reason is CREDENTIAL, not
  DESTRUCTIVE — pre-existing load-bearing order, left untouched (reordering
  past the class regexes would widen blast radius). Arm 7 independently
  matches the same token, so the deny holds twice over; spec's DESTRUCTIVE
  label holds for every operand that reaches arm 7. Flagged for Horowitz.
- Composition proof: `Sub/Agents.md` + `Packages/Foo/.GIT` deny DESTRUCTIVE
  (nested × mixed-case through arm 7 itself); `src/Credentials` denies via
  the earlier credential rule with arm 7 matching underneath; the
  candidate-side of `SRC/Credentials/token` is pinned PROTECTED-FLOOR in
  the 24h edit-gate rows.

## Blockers

- None (same AFT persistence note as dispatch-24h; backups under /tmp).

## Status

Complete. `npx tsc --noEmit` clean; `npm test` 1550/0 (baseline 1532/0 +
18 new rows, 12 of them this bead's shell rows). Existing arm-7 rows green.
No commit, no symlink swap. Ready for Horowitz review.
