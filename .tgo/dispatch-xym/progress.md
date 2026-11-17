# dispatch-xym — Dispatch V2 port callable + lifecycle-aware (2.3.0)

## Objective

Close the audit production gap: register host tools and give the
delegation registry a live lifecycle, backed by the existing kernels.

## Touch set

- src/v2/plugin.ts (host context capabilities + wiring)
- src/v2/tools.ts (new: tool definitions/handlers)
- src/v2/delegation.ts (background intent + lifecycle states)
- src/v2/authority-gate.ts (GATED_ACTIONS residue)
- src/tests/v2-tools.test.ts (new)
- src/tests/v2-delegation.test.ts, src/tests/v2-service-binding.test.ts,
  src/tests/v2-plugin-load.test.ts, src/tests/v2-authority-gate.test.ts
- .tgo/dispatch-xym/progress.md

No pilot roots or adapter edits (dispatch-ea2 owns the adapter).

## Decisions

- Structural types only; no `@opencode/plugin` import; dist stays
  dependency-free. New context methods are optional; missing ones log
  `host.capability.missing` and keep prior behavior.
- `registerTools(register)` takes a callback receiving an editor with
  `add`, mirroring `ctx.tool.transform((editor) => …)`.
- Intent store is separate from `register()` (host-session binding):
  intents keyed by delegationId (`pending → active → completed /
  cancelled / crashed`). `crashed` is first-class, so no mapping to
  `cancelled` was needed.
- `getIntentByChild` keeps the child map after terminal states for late
  rounds; `recordRound` only advances `active` intents.
- Fail-closed subagent gate lives in `tool.execute.before` and throws
  `DELEG-NO-IDENTITY` on missing/unknown/seat-mismatched tokens. Unbound
  delegation registry (no kernel to verify against) logs missing and
  allows — enforcement needs the bound registry.
- After-hook child linking is best-effort over
  `sessionID|sessionId|childSessionID|childSessionId`; `session.created`
  is authoritative. `session.error` crashes only tracked children.
- Gate reduced to `["edit"]`; `write`/`patch` normalize before the check,
  and the `approve` tool issues under the normalized action so one
  approval covers every alias. Legacy stored `write`/`patch` approvals
  do not match post-upgrade (session-scoped grants; accepted).
- Tool handlers validate inputs and return refusals as content; only
  domain refusals are guaranteed non-throwing (unexpected bugs surface).
- Blocked-authority rule (Horowitz finding 1): every mutating Dispatch
  tool (`delegate`, `complete`, `approve`, `bead`, `review`) requires
  `context.agent === "dispatcher"` and returns a `DISPATCH-CALLER-DENIED`
  content refusal (with the observed agent) otherwise — never throws.
  `status` stays read-only for every seat. Identity fields are forced,
  never taken from input: `bead` runs as dispatcher, `approve` issues as
  dispatcher, `review` records as dispatcher. The `tool.execute.before`
  hook repeats the check fail-closed (throws `DISPATCH-CALLER-DENIED`
  for any non-dispatcher caller of a mutating `dispatch_*` tool) as
  defense in depth; a specialist can no longer self-mint approvals,
  mutate Beads, or forge a council verdict.
- Explicit completion (Horowitz finding 4): 2.3.0 exposes no final-round
  plugin signal, and `Session.Info.outcome` is recorded at each idle and
  persists from the last completed execution — so a multi-round child
  would complete on round 1 if completion were inferred. Idle, status,
  and `succeeded` events therefore record rounds/progress only, with the
  host outcome kept as advisory evidence (`lastOutcome`, surfaced by
  `status` alongside the round count). Completion is an explicit
  dispatcher checkpoint: the sixth tool `complete` (effective
  `dispatch_complete`, dispatcher-only) transitions pending/active to
  completed. Automatic crash on `failed`/`interrupted` is kept.
- `session.error` is V1-only and was removed from the subscribed types
  and the handler. Subagent launch binds the parent fail-closed
  (`DELEG-PARENT-MISMATCH` throws, terminal tokens throw
  `DELEG-TERMINAL`, only pending/active launch). The after-hook also
  reads `result.metadata.sessionID` (2.0.27 recorded evidence).
  `HostSessionInfo.time` is `{ busy?: number; idle?: number }` (2.3.0
  numeric timestamps). `review` validates the run shape before
  `recordRun` (`COUNCIL-BAD-REQUEST` on malformed input).

## Status

- `npm run typecheck` clean.
- Full suite: 1299 pass, 0 fail, 389 suites (after Horowitz re-review fixes).
- Six tools registered: delegate, status, complete, approve, bead, review.
- No commit until re-review (Horowitz gate); pilot adapter untouched
  (dispatch-ea2 green).

## Blockers

- None.

## Gaps

- `execute.after` child sessionID field name is not documented; tried
  four spellings, `session.created` authoritative.
- `interruptSession`/`removeSession` added as optional capabilities but
  unwired (no cancel-by-host-interrupt flow in scope).
- `session.status` outcome semantics beyond idle/terminal rely on
  `getSession`; an absent `getSession` keeps the child map and logs.
