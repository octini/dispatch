# dispatch-24h — progress

## Objective

Case-insensitive protected-path compares across the gate: `rm -rf .GIT` /
`rm -rf Agents.md` escape the destructive rule's arm 7 on case-insensitive
macOS, and the same case-sensitivity lives in `isProtectedPath` — systemic,
not a regression. Deny is correct (lowercase IS the same file); no
allow-side change.

## Touch set

Repo (`/Users/ryan/opencode/dispatch`), batched with dispatch-h08 (same
file, one diff):

1. `src/v2/authority-gate.ts`:
   - `isProtectedPath` lowercases both sides before exact/prefix compare.
   - New `isProtectedCandidateForList(workspaceRelative, list)` — the
     pre-existing candidate body with every path-string compare lowercased;
     `isProtectedCandidate` delegates with the full defaults (edit-gate
     semantics unchanged apart from case).
   - `isProtectedAbsolute` lowercases the per-offset suffix before compare.
   - Arm 7 delegates to the shared predicate over the node_modules-exempt
     list (with h08 this also gains any-depth; case-folding is this bead).
   - Doc bullets on the arm-7 rule and `SHELL_DESTRUCTIVE_PROTECTED`
     updated; the list keeps slash forms (segment-boundary prefix intact).
2. `src/tests/v2-shell-uyu.test.ts`: `24H CASE-INSENSITIVE` (5 rows:
   `.GIT`, `.Git/hooks`, `Agents.md`, `AGENTS.MD`, `.AGENTS` → DESTRUCTIVE).
3. `src/tests/v2-authority-gate.test.ts`: `dispatch-24h CASE-INSENSITIVE`
   (1 it, 8 mixed-case edit operands incl. absolute `/workspace/.GIT/HEAD`
   → `G3-PROTECTED-FLOOR` despite a live approval).

## Decisions

- Lowercase-at-compare (uw1 `/i` precedent) rather than normalizing stored
  forms: lists stay canonical, single compare site each.
- Shared predicate (`isProtectedCandidateForList`) so rm arm 7 and the edit
  gate cannot drift: one body, two lists (full vs node_modules-exempt).

## Blockers

- None. Note: AFT structured-edit persistence is down in this session
  (`storage_requires_newer_reader`, reader floor wants format 29, build
  reads 18), so the diff was applied via backup + exact-match python patch
  (`/tmp/authority-gate.ts.bak`, `/tmp/v2-shell-uyu.test.ts.bak`,
  `/tmp/v2-authority-gate.test.ts.bak`). No behavior difference; tsc +
  full suite verify.

## Status

Complete. `npx tsc --noEmit` clean; `npm test` 1550/0 (baseline 1532/0 +
18 new rows: 5 here shell-side, 1 edit-gate it here, rest h08). No commit,
no symlink swap. Ready for Horowitz review.

## F1 fix (Horowitz focused review)

- `src/v2/authority-gate.ts` `isProtectedAbsolute`: literal `"AGENTS.md"` → `"agents.md"` (rest is lowercased; the other five literals were already lowercase). Branch reachable again for canonical + lowercase final-segment AGENTS.md.
- Doc note at the fold comment: over-deny on a case-sensitive FS is the fail-closed direction.
- `src/tests/v2-authority-gate.test.ts`: F1 pin `it("absolute floor matches final-segment AGENTS.md outside the root")` — `isProtectedResource("/elsewhere/AGENTS.md", ROOT)` → true, `isProtectedResource("/elsewhere/agents.md", ROOT)` → true (closes the direct-caller detection gap; out-of-root absolutes otherwise deny via G3-SCOPE-BLOCK).
- Gates: `npx tsc --noEmit` clean (exit 0); `npm test` 1551 pass / 0 fail (baseline 1550/0 + 1 pin it with 2 asserts). No commit, no symlink swap.
