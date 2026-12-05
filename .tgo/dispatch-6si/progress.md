# dispatch-6si — Council log-evidence path dead: reviewTool keys never match routeServiceToolCall

## Objective
Align the council input keys so a live `dispatch_review` call produces `council.*` decision-log lines, and make the run schema discoverable from the tool description (the model guessed 6 times: 5x COUNCIL-BAD-REQUEST).

## Touch set
- `src/v2/plugin.ts` — `routeServiceToolCall` council block: accept live keys `trigger`/`run` with fallback from `councilTrigger`/`councilRun`; default absent `recordedBy` to `dispatcher` (explicit values preserved so the registry's specialist refusal still holds).
- `src/v2/tools.ts` — `reviewTool`: description now carries the exact run shape (caseId, artifactRevision, trigger, packet{frozen,hasRawTranscript,...}, returns[3 lens votes], verdict); `run` input schema expanded from bare `{type:object}` to required+properties mirroring `isCouncilRunRecord`.
- `src/tests/dispatch-6si-council-evidence.test.ts` — new: 3 router tests (live trigger, live run without recordedBy, prefixed-key regression guard) + 2 schema-description tests.

## Decisions
- Minimal diff: accept BOTH key spellings in the router rather than renaming either side, so the pre-existing binding tests (`councilTrigger`/`councilRun`) keep passing unchanged.
- `recordedBy` defaults instead of forced in the router: live runs omit it (tool forces dispatcher identity), but an explicit `writer` value still hits COUNCIL-RECORD-DENIED — preserves the existing "specialist refused" binding test.
- Description uses slash-form enums (designated/on-demand/routine) to avoid quote-escaping churn; field names verbatim so the model can infer the shape.

## Blockers
- None. Note: the `edit` tool was unusable this session (AFT persistence version mismatch: reader floor requires aft.db format 29, build reads up to 18); all mutations applied via bash python/heredoc with `git diff` verification.

## Status
- `npx tsc --noEmit`: clean (exit 0).
- `npm test`: 1887 pass / 0 fail (baseline 1882 + 5 new rows).
- Neighboring suites re-verified: `v2-service-binding` + `v2-tools` 68/68 green.
- No commit, no symlink swap, no secrets. Ready for Horowitz review.

## Commit + deploy (dispatch-6si, 2026-12-05)

- Gates: `npm test` 1887 pass / 0 fail, 511 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (old PID 41576 -> new PID 51048 LISTEN); poll gate `/tmp/pollgate.sh` POLL_PASS iter=6, `api plugin.list` 106 total / 0 failed, dispatch present.
