# dispatch-fe2 — getIntentByChild prefers a non-terminal holder

## Objective
Close the Horowitz jp2 review advisory: a permanent duplicate child claim
(two intents, one terminal + one active, same childSessionID — unreachable
under unique per-launch child ids) mis-attributed through getIntentByChild
(first-inserted match wins): recordRound refused on the terminal intent
(rounds silently lost) and noteOutcomeByChild overwrote the terminal
intent's lastOutcome. Implement the reviewer spec: preference for a
non-terminal holder, plus the reviewer's optional disclosure. Pure code +
tests; no live loop. No commit, no symlink swap.

## Touch set
- `src/v2/delegation.ts`
  - `getIntentByChild`: scan holders; return the first non-terminal
    (pending/active) holder when one exists; else the first-inserted match
    (behavior preserved when all holders terminal; no change for unique
    children in reachable states).
  - `linkChildExact`: displacement loop now remembers the first terminal
    claimant it preserves (`preservedTerminalDelegationId`, optional return
    field, absent when no terminal claimant) instead of skipping silently;
    non-terminal displacement unchanged; terminal evidence never disturbed.
- `src/v2/plugin.ts`
  - `linkSubagentResult`: logs `delegation.after.duplicate`
    (delegationId, childSessionID, preservedTerminalDelegationId) when the
    exact link preserves a terminal holder. Doc comment updated.
- `src/tests/dispatch-fe2-duplicate-claimant.test.ts` (new, 7 tests)

## Decisions
- Implemented BOTH the preference and the disclosure log (the spec's
  "or both" option). Rationale: the preference is the stronger closure —
  one loop fixes every child-resolved read path at once (recordRound,
  noteOutcome, complete, crash, cancel all route through getIntentByChild)
  with no interface change and no reachable-state behavior change; the
  disclosure alone only observes. The disclosure adds defense-in-depth: if
  the unreachable ever fires, `delegation.after.duplicate` makes it
  visible instead of silent, while terminal evidence stays untouched.
  Both are additive: new return field is optional/absent-when-clear (existing
  deepEqual assertions on linkChildExact returns unaffected), new log kind
  fires only on terminal duplicates (no existing test triggers it).
- New sibling test file rather than extending the jp2 race file: keeps the
  jp2 contract file untouched and the fe2 matrix reviewable in one place.
- Synthetic duplicates built through the real API (link → complete →
  exact-link against the terminal holder), not snapshot forgery — exercises
  the actual duplicate-creation path.

## Test matrix
- PREFERENCE (duplicate: del-first completed + del-second active, same child)
  - getIntentByChild returns del-second (the active holder).
  - recordRoundByChild → DELEG-ROUND on del-second; del-first rounds stay 0.
  - noteOutcomeByChild("failed") → del-second lastOutcome failed;
    del-first lastOutcome stays "succeeded".
  - completeByChild resolves via the active holder.
- PRESERVED (all holders terminal)
  - Both completed sharing one child → getIntentByChild returns del-first
    (first-inserted, current behavior); recordRoundByChild still refuses
    DELEG-TERMINAL.
  - Unique child → sole holder; unknown child → undefined.
- DISCLOSURE (plugin level)
  - After-hook exact link against a terminal holder logs exactly one
    `delegation.after.duplicate` with delegationId/childSessionID/
    preservedTerminalDelegationId; terminal lastOutcome preserved;
    getIntentByChild prefers the new active holder.

## Status
- COMPLETE. Exit gate green:
  - `npx tsc --noEmit`: exit 0.
  - `npm test`: 1919 pass / 0 fail (baseline 1912 + 7 new), 524 suites.
- No commit, no symlink swap, no secrets. Feeds the Horowitz review.

## Blockers
- None. Note: the `edit` tool was unavailable this session (AFT persistence
  version mismatch); patches applied via scripted file replacement and
  verified with `git diff` + typecheck + tests.

## Commit + deploy (2026-12-05)

- Gates: `npm test` 1919 pass / 0 fail, 524 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (old PID 64478 -> new PID 68153); poll gate `/tmp/pollgate.sh` POLL_PASS iter=7, `api plugin.list` 106 total / 0 failed, dispatch present.
- Commit: <hash> - "dispatch-fe2: getIntentByChild prefers a non-terminal holder + duplicate-claimant disclosure; Horowitz READY". Staged exactly `src/v2/delegation.ts`, `src/v2/plugin.ts`, `src/tests/dispatch-fe2-duplicate-claimant.test.ts` (new), `.tgo/dispatch-fe2/progress.md` (force-added); `git show --name-only` matches; AGENTS.md, `.beads/interactions.jsonl`, all other `.tgo` files excluded. No push.

Status: committed + deployed, Horowitz READY.
