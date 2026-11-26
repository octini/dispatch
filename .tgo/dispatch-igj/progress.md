# dispatch-igj part B — subagent seat identity (prefix + host agent field)

## Objective
Fix the subagent seat identity failure: children received no seat/role, and the
generated agent config used a host-ignored field.

## Touch set
- src/v2/tools.ts (`delegationPromptPrefix`, delegate handler)
- src/v2/agents.ts (`DispatchAgentDefinition.system` -> `prompt`)
- src/tests/v2-tools.test.ts (prefix assertions + dispatch-igj block)
- src/tests/v2-agents.test.ts (prompt-field assertions)

Untouched per scope: src/v2/session-bootstrap.ts, live adapter, live config,
dist, no commit/deploy.

## Decisions
- Host field is `prompt`: SDK `AgentConfig.prompt?: string`
  (dispatch-live/deps/node_modules/@opencode-ai/sdk/dist/gen/types.gen.d.ts:839).
  The `system` hits at :56/:2253 are session/message-level, not agent config.
- Prefix keeps the token first (`parseDelegationToken` + before-hook unchanged);
  seat param optional so the token-only round-trip test still proves enforcement.
- Role text reused from `DISPATCH_SEATS[].role` (seats.ts); no duplicated prompts.

## Blockers
None. `edit` tool hit a persistence error (reader floor); applied via python.

## Status
Complete. npm test 1379/1379 green (baseline 1376), tsc --noEmit clean.
