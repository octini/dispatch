# dispatch-fvd — agent-allowlist blocker fix

## Objective
Replace the dispatcher/plan/build agent allowlist trigger (unreachable: host
exposes no agent on session.created/session.get) with root-session detection.

## Touch set
- src/v2/session-bootstrap.ts (SUBAGENT_BOOTSTRAP_SEATS denylist, predicate rewrite + reasoning comment)
- src/v2/plugin.ts (silent child/subagent skip, BOOTSTRAP-NO-DIRECTORY for root without cwd, allowlist wording removed)
- src/tests/v2-session-bootstrap.test.ts (predicate updated, 4 new wiring tests)

## Decisions
- Predicate: parentID absent/empty AND agent (if present) not in writer/seeker/expert. No agent required, no dispatcher required.
- Root internal sessions (title/summary) may initialize: acceptable, project-scoped + idempotent, children excluded by parentID. Recorded in code comment.
- Directory eligibility stays downstream in resolveBootstrapCwd (absolute-only); predicate stays sync.
- Keep normalize/getSession enrichment (parent/directory/agent best-effort for seat defense); no new agent dependency in live adapter.
- 15 existing tests kept (1 updated for new predicate), 4 added = 19 in file.

## Blockers
- AFT edit/write tools down (storage_requires_newer_reader); edits applied via python3+bash exact-match anchors.

## Status
Done. Bootstrap file 19/19 pass (was 15/15), full suite 1371/1371 pass (was 1367), npx tsc --noEmit clean. Production no-agent case: old predicate null (0 completed), new fires (1 completed). No .pi, no prompt, no network, no dist copy, no live restart.
