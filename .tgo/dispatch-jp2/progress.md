# dispatch-jp2 — multi-delegation correlation race (exact-link precedence)

## Objective
Fix the dispatch-ttp Task 1 live gap (2.4.4): near-simultaneous subagent
launches bound same-parent same-seat intents to the wrong children via
FIFO parent+seat matching; after.linked then refused DELEG-CHILD-MISMATCH
and the quality intent completed with no round line. Pure code + tests;
no live model loop (the two-parallel-delegation run follows after
Horowitz review + deploy). No commit, no symlink swap, no secrets.

## Design (exact-link precedence + FIFO fallback)
- The 2.3.0+ subagent tool call returns the child sessionID immediately.
  The plugin's after-hook (`linkSubagentResult`, src/v2/plugin.ts) parses
  the delegationId from the launch token and links THAT delegationId to
  THAT sessionID via the new `DelegationRegistry.linkChildExact`
  (src/v2/delegation.ts) — direct correlation, no FIFO.
- `linkChildExact` semantics: unknown id → DELEG-NO-RECORD; terminal →
  DELEG-TERMINAL; same pair → DELEG-CHILD-KNOWN (idempotent); fresh →
  DELEG-CHILD-LINKED + active; overwriting a different FIFO child or
  taking a child a wrong non-terminal intent FIFO-claimed →
  DELEG-CHILD-CORRECTED with `corrected:true`, `previousChildSessionID`,
  and/or `displacedDelegationId` (the displaced intent returns to
  pending, rounds kept; terminal evidence never disturbed). Legacy
  `linkChild` semantics unchanged (mismatch still refuses).
- The `session.created` handler keeps parent+seat FIFO ONLY as the
  fallback: it first checks `getIntentByChild` — an already exact-linked
  child logs `delegation.created.known` and returns (exact wins
  regardless of arrival order). Otherwise `findOldestPending` binds as
  before (`delegation.created.linked`), preserving the legacy path for
  launches whose after-hook missed.
- Both orders handled: after-first pre-links (created becomes a no-op);
  created-first FIFO-guesses, then the exact link corrects and logs
  `delegation.after.corrected` alongside the existing
  `delegation.after.linked` (kinds preserved for aim/ttp-era assertions).

## Touch set
- src/v2/delegation.ts: added `linkChildExact` (+ `findOldestPending`
  doc-note as FIFO fallback); `linkChild` untouched.
- src/v2/plugin.ts: after-hook uses `linkChildExact` + emits
  `delegation.after.corrected` on correction; `session.created` emits
  `delegation.created.known` for already-linked children, else FIFO.
- src/tests/dispatch-jp2-delegation-race.test.ts: new, 10 rows / 5 suites.

## Test matrix (all passing)
1. Synthetic concurrent, after-first: two intents (same parent+seat),
   exact pairs via after-hooks → each correlates to its own child; late
   created events are known-no-ops; idle rounds attribute 1+1 correctly.
2. Synthetic concurrent, created-first (swapped): FIFO mis-binds both
   (the live failure shape), exact after-links converge to the true
   pairs, correction logged, rounds attribute correctly.
3. Fallback: no after-link → session.created FIFO-binds oldest pending
   (legacy preserved, `delegation.created.linked`).
4. Conflict: FIFO bind then exact for a different child → target
   corrected, previous id recorded, `delegation.after.corrected` logged;
   re-delivery idempotent. Exact stealing a wrongly FIFO-claimed child
   displaces the wrong intent to pending with `displacedDelegationId`.
5. Registry units: fresh LINKED, same-pair KNOWN, unknown/terminal
   refusals, overwrite CORRECTED, legacy `linkChild` mismatch intact.

## Status
DONE — exit gate met. `npx tsc --noEmit`: clean (0 errors).
`npm test`: 1897 pass / 0 fail (baseline 1887 + 10 new), 516 suites.
No commit, no symlink swap. Ready for Horowitz review; live
two-parallel-delegation run is the separate follow-up after deploy.

## Gaps / notes for review
- Exact-link stealing skips terminal claimants (evidence preserved):
  a child mapped to a terminal intent plus claimed exactly by a live
  intent leaves a transient duplicate; out of the race scope, logged
  via the surviving terminal map.
- Transient duplicate window (two intents, one child) between the two
  late exact-links: rounds in that window attribute to the first match.
  Converges once both afters land; no live rounds fire that fast, but
  the follow-up live run should confirm attribution under load.
- `delegation.after.*` enrichment wording ("adapter enriches") is
  conceptual: this repo's plugin subscribes `onToolExecuteAfter`
  directly; no separate host adapter file carries the subagent result.
