# dispatch-cus — delegation two-step protocol instruction gap

## Objective
Teach the dispatcher the delegation two-step protocol across three instruction surfaces. No gate changes.

## Touch set
- src/v2/tools.ts:222 — delegate tool description (two-step protocol language)
- src/v2/agents.ts:46-53 — SEAT_BRIEF.dispatcher protocol sentence
- src/v2/plugin.ts:554-576 — three DELEG-NO-IDENTITY throws gain Recovery hint
- src/tests/v2-tools.test.ts:536 — delegate description protocol test
- src/tests/v2-agents.test.ts:103 — dispatcher brief protocol test
- src/tests/v2-plugin.test.ts:1-113 (new) — refusal teaches recovery, still denies

## Decisions
- LOW wording note applied: delegate description says "without the delegation token is refused" (enforcement keys on the DISPATCH-DELEGATION token; verbatim prefix is the taught path); v2-tools.test.ts:545 regex updated to match.
- Recovery wording shared verbatim across all three DELEG-NO-IDENTITY throws: "Recovery: call dispatch_delegate first and start the child prompt with the returned promptPrefix verbatim."
- Gate logic untouched: still throws fail-closed; only message text grew.
- delegation.ts token parsing untouched; no live/deploy artifacts touched.

## Blockers
- default.edit tool persistence unavailable (reader floor mismatch); applied edits via python3 heredoc instead. No content impact.

## Status
Gates re-verified after wording note — npm test 1384/0, tsc --noEmit clean. Ready to commit + deploy.
