# dispatch-607 — council hook hardening (Horowitz 6si review, five findings)

## Objective
Close findings A–E on the council hook block (ex-`plugin.ts:382-408`, now the
split live/prefixed council block). Pure code + tests; no live model loop.
No commit, no symlink swap.

## Decisions / rationales
- **A (caller identity gate) — gate, not just attempt-wrap.** Live keys
  (`trigger`/`run`) record only when `event.tool === "dispatch_review" &&
  event.agent === "dispatcher"`; prefixed keys (`councilTrigger`/`councilRun`)
  stay ungated (binding tests pass them with `tool:"test-tool"`, no agent).
  Rationale: `attempt()` only converts a throw into a log line — it does not
  stop a cross-seat record. The identity gate closes the impersonation path
  (a specialist smuggling a run-shaped payload through any other tool call —
  `routeServiceToolCall` reads every tool input; note `dispatch_review`
  itself already throws `DISPATCH-CALLER-DENIED` at the outer caller gate for
  specialists, so the hook gate covers the smuggling vector). Gate denial logs
  `council.trigger.refused` / `council.recorded.refused` with
  `COUNCIL-CALLER-DENIED` + tool/agent evidence.
- **B (schema pins at record) — per-pin split.**
  - `frozen`/`hasRawTranscript`: schema `enum:[true]`/`enum:[false]` (model
    documentation, host-enforced where supported) **plus** `recordRun`
    re-check → `COUNCIL-PACKET-REFUSED`. Rationale: the freeze invariant
    (F16-RC-08) matters and the record side is ours; schema-only is
    host-dependent.
  - Exactly-3: schema `min/maxItems:3` already present, **plus**
    `isCouncilRunRecord` length check (tool boundary → `COUNCIL-BAD-REQUEST`)
    **plus** `recordRun` length check (→ `COUNCIL-LENS-MISSING`). Rationale:
    defense in depth across a boundary that may not enforce schemas.
  - Findings items: schema-only LensFinding pin (`{id, severity:
    info/concern/safety, text}` on both `returns[].findings` and
    `verdict.findings`); deliberately **no** record-side content policing.
    Rationale: RECORD-NEVER-JUDGE — the registry carries findings verbatim;
    policing content at record time would judge what it must only carry.
- **C (recordedBy semantics) — hook default-and-deny; schema stays silent.**
  Absent → dispatcher (live path records); explicit non-dispatcher preserved
  so the registry refuses (`COUNCIL-RECORD-DENIED`). Rationale: the payload's
  `recordedBy` claim is untrusted — a forgery claim surfaces as denial
  evidence rather than a silent force; the tool forces identity at its
  authenticated-caller layer (`callerRefused` + force), the hook guards the
  unauthenticated-payload layer. Schema stays silent on `recordedBy` (the
  tool description already tells the model to omit it).
- **D (trigger attempt-wrap) — wrapped symmetric to the run block** (both
  prefixed and live trigger legs). `trigger:null` now logs
  `council.trigger.refused` instead of escaping to `route.refused` and
  skipping every later routing block (memory/retrieval/skills/style/vision/
  tracker) for that event.
- **E (test completeness) — both prescribed cases added**, plus A–D
  regression rows (13 tests total in
  `src/tests/dispatch-607-council-hardening.test.ts`).

## Test matrix
| # | Case | Expectation |
|---|------|-------------|
| A1 | specialist + other tool + live `run` | `council.recorded.refused`/`COUNCIL-CALLER-DENIED`, registry empty |
| A2 | live `run` on non-review tool | refused, registry empty |
| A3 | specialist + other tool + live `trigger` | `council.trigger.refused`, never decided |
| B4 | valid 3-lens frozen run via `recordRun` | `COUNCIL-RECORDED` (no over-block) |
| B5 | 2-lens run via `recordRun` | `COUNCIL-LENS-MISSING` |
| B6 | unfrozen packet via `recordRun` | `COUNCIL-PACKET-REFUSED` |
| B7 | transcript-bearing packet via `recordRun` | `COUNCIL-PACKET-REFUSED` |
| B8 | 2-returns via review tool | `COUNCIL-BAD-REQUEST`, registry empty |
| B9 | schema frozen/hasRawTranscript | `enum:[true]` / `enum:[false]` |
| B10 | schema findings items (both arrays) | LensFinding shape, severity enum |
| C/E1 | live `run` + explicit `recordedBy:"writer"` (dispatcher caller) | `COUNCIL-RECORD-DENIED`, no snapshot, registry empty |
| E2 | single live call with trigger + run | both blocks fire (`COUNCIL-AUTO-DESIGNATED` + `COUNCIL-RECORDED`) |
| D | `trigger:null` + `retrievalAccess` | `council.trigger.refused`, `retrieval.access` present, no `route.refused` |

## Verification
- `npx tsc --noEmit`: clean.
- `npm test`: **1910 pass / 0 fail** (baseline 1897 + 13 new rows = 1910, exact).
- No live loop (tests + review; next live session re-exercises council end-to-end).

## Touch set
- `src/v2/review.ts` — `recordRun`: packet-freeze + exactly-3 re-checks.
- `src/v2/tools.ts` — `LENS_FINDING_SCHEMA` + schema pins; `isCouncilRunRecord` count check.
- `src/v2/plugin.ts` — council block: live/prefixed split, identity gate, trigger attempt-wrap, default-and-deny comment.
- `src/tests/dispatch-607-council-hardening.test.ts` — 13 tests (new).

## Status
Complete. No commit, no symlink swap, no secrets.

## Follow-up (Horowitz REQUIRED, option b — prefixed reads removed)

### Objective
Close the forged-council-verdict residual: the prefixed `councilRun` leg read
`input["councilRun"]` ungated on every tool call while `recordLiveRun` honored
payload `recordedBy` with absent→dispatcher. A specialist sends one
non-mutating call (e.g. dispatch_status) with a valid run + `recordedBy:
"dispatcher"` and forges a dispatcher verdict into the decision log + snapshot.

### Decisions / rationales
- **Prefixed legs deleted, not gated.** `routeServiceHook` now reads ONLY the
  live keys (`trigger`/`run`); the prefixed spellings are unread, never
  recorded. The identity gate (`event.tool === dispatchToolId("review") &&
  event.agent === "dispatcher"`) covers the single remaining path. Rationale:
  gating a legacy spelling keeps two paths and their drift; deletion leaves one
  path with one gate (spec: orchestrator decision option b).
- **Duplicate-lens re-check at record.** `recordRun` now refuses unless the
  returns are 3 DISTINCT lenses (`COUNCIL-LENS-MISSING`), mirroring
  `synthesizeCouncil` — the tally invariant completes at the registry, so
  `[risk, risk, structure]` refuses even at length 3.
- **Binding tests moved onto the real path.** `v2-service-binding` review rows
  and the `v2-plugin-load` nine-service fixture now pass live keys with
  `tool:"dispatch_review"` + `agent:"dispatcher"` — they exercise the gated
  production path instead of the deleted spelling.
- **Nits.** `isLiveCaller` uses `dispatchToolId("review")`, not the hardcoded
  string; the A-denial rows (607 + flipped 6si forge test) pin the logged
  `tool`/`agent` fields, not just the reason.

### Test matrix (delta over the 13-row 607 table)
| # | Case | Expectation |
|---|------|-------------|
| F1 | prefixed `councilTrigger`/`councilRun` via `dispatch_status`+writer | no `council.trigger`/`council.recorded`/`council.snapshot`, registry empty (keys unread) |
| F2 | live `run` (+`recordedBy:"dispatcher"`) via `dispatch_status`+writer | `council.recorded.refused`/`COUNCIL-CALLER-DENIED` + tool/agent pins, no record |
| D2 | `returns: [risk, risk, structure]` via `recordRun` | `COUNCIL-LENS-MISSING` |
| A1–A3 | existing caller-denied rows | now also assert the logged `tool`/`agent` values |

### Verification
- `npx tsc --noEmit`: clean.
- `npm test`: **1912 pass / 0 fail** (baseline 1910 − 1 removed prefixed-guard
  row + 2 new 6si rows + 1 duplicate-lens row = 1912, exact).
- Touched files run standalone from `dist/`: 60 pass / 0 fail
  (607-hardening, 6si-evidence, v2-service-binding, v2-plugin-load).
- No live loop (tests + typecheck; next live session re-exercises council end-to-end).

### Touch set (this follow-up)
- `src/v2/plugin.ts` — prefixed trigger/run legs deleted, comment rewritten,
  `dispatchToolId("review")` in the gate.
- `src/v2/review.ts` — `recordRun`: distinct-lens Set check.
- `src/tests/v2-service-binding.test.ts` — review rows on live keys + dispatcher caller.
- `src/tests/v2-plugin-load.test.ts` — nine-service fixture on live keys + dispatcher caller.
- `src/tests/dispatch-6si-council-evidence.test.ts` — prefixed-guard row replaced
  by unread-keys + live-forge-denial rows (leak-encoding assertion flipped).
- `src/tests/dispatch-607-council-hardening.test.ts` — tool/agent pins (A1–A3) +
  duplicate-lens row.

### Status
Complete. No commit, no symlink swap, no secrets.

## Commit + deploy (2026-12-05)

- Gates: `npm test` 1912 pass / 0 fail, 521 suites; `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure check: 9 files); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/`; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; service restarted on port 49378 (old PID 55880 -> new PID 64478 LISTEN); poll gate `/tmp/pollgate.sh` POLL_PASS iter=6, `api plugin.list` 106 total / 0 failed, dispatch present.
- Commit: <hash> - "dispatch-607: council hook hardening (caller identity gate, record-side invariant checks, prefixed forge vector closed); Horowitz READY". Staged exactly `src/v2/plugin.ts`, `src/v2/review.ts`, `src/v2/tools.ts`, `src/tests/dispatch-607-council-hardening.test.ts` (new), `src/tests/dispatch-6si-council-evidence.test.ts`, `src/tests/v2-service-binding.test.ts`, `src/tests/v2-plugin-load.test.ts`, `.tgo/dispatch-607/progress.md` (force-added); `git show --name-only` matches; AGENTS.md, `.beads/interactions.jsonl`, all other `.tgo` files excluded. No push.

Status: committed + deployed, Horowitz READY.
