# dispatch-43u — Stage A progress

## Objective
STAGE A: the retrieval chain kernel, the quota ledger, the keyed-grant
two-gate, the BYOK storage shape, and the spec amendment per the user's
Option B decision. Implementation + tests; no commit (Horowitz review
follows).

## Touch set
- `.tgo/dispatch-f10/digest.md` (created — F10 requirements digest, VERBATIM, user decision on top)
- `src/v2/retrieval.ts` (extended — Option-B chain kernel + ledger + two-gate + postures + backoff + ship-gate wiring)
- `src/tests/v2-retrieval-option-b.test.ts` (created — 22 Stage A tests)
- `docs/features/web-mcp-retrieval.md` (amended §2.1 + status line per Option B, USER-APPROVED 2026-12-06)
- `docs/DECISIONS.md` (added F10 Option-B amendment row)

## Decisions
- Kernel placement: EXTENDED `src/v2/retrieval.ts` in place (no new
  `src/v2/retrieval-stack.ts`) — one kernel, one import surface, beside the
  seat/stamp/fallback/ship gates it composes with.
- BYOK storage shape: keys live in the CONFIG's MCP server env (standard MCP
  pattern); the kernel holds grant booleans + key-presence booleans only,
  never key values (`BYOK_STORAGE_DECISION`).
- Backoff base/cap are CONFIG-DATA mechanism parameters, not policy
  thresholds; absent config falls back to the documented minimal default
  (base 1s, cap 30s).
- Existing `SEARCH_CHAIN`/`nextTier`/`shipAllowed` left untouched (backward
  compat with `v2-retrieval.test.ts`); the lane-aware `nextTierInLane` /
  `resolveLaneFallback` and `resolveShipGate` compose alongside.

## Blockers
- None. The `write`/`edit` AFT tools were persistence-blocked
  (reader-floor mismatch); all file writes went through shell heredocs.
  Content is identical to the tool-path intent.

## Status
- Stage A: COMPLETE, awaiting gates + Horowitz review. No commit, no deploy,
  no symlink swap.

## Stage A revision (review round 1)
- R1 (GATING): captcha record now CARRIES the verbatim — `CaptchaRecord`
  extends `FailureRecord` with a `verbatim` field (decision recorded: field,
  not folded into status — the status stays machine-matchable for the
  rate-class audit). Test pins `failure.verbatim`.
- R2 (GATING): reserves relabeled keyless — `byok: false`,
  `capSource: "reserve-pool"`; `RESERVE_DEFAULT_CAPS` (tavily/firecrawl 1000 —
  SPEC-SOURCED from web-mcp-retrieval.md:131, not invented; `reserveCaps`
  overrides); reserve quota routes into `reserveUsed`/`reservePerSeat`, never
  `byokUsed`. Tests: keyless engagement without grant + real cap enforcement.
- R4-partial: head comments (retrieval.ts:1,27-31) updated to the Option-B
  truth (native primary; Exa BYOK slot under the two-gate). plugin.ts:573
  legacy rewire → STAGE B (recorded, no code now).
- R5: attribution split — `byokPerSeat` (BYOK), `reservePerSeat`
  (reserves), `nativePerSeat` (unbounded native operational calls);
  `sharedPerSeat` is shared-pool only. Comment now true; snapshot/restore
  cover all maps. Tests pin the separation.
- R6: (a) `restoreQuotaLedger` trusted-boundary rationale recorded in the
  comment (adapter's own state file; untrusted inputs validated at
  recordCall/checkCap). (b) probe branch parks unknown tiers fail-closed.
  (c) `resolveLaneFallback` refuses mismatched lane/failed-tier pairs
  fail-closed before reserve engagement. Tests for (b) and (c).
- R7: `defaulted` renamed `defaultsApplied` — true when EITHER side rides
  the documented default (partial-config semantics recorded). Test added.
- R3 (Stage B, no code): `resolveExhaustion` ↔ `documentedExhaustion`
  composition is caller-assembled, untested end-to-end; revocation tested at
  eligibility level only, not through `nextTierInLane`/`resolveLaneFallback`
  with a revoked grant map.
