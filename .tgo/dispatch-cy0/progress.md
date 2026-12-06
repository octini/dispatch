# dispatch-cy0 — F7 backup-dispatch machinery (piece 1: F7-MP-04/05/06)

## Objective

Build the backup-dispatch machinery per F7-MP-04/05/06 with the trigger
detection as a parameter (the parallel Nas probe refines detection later).
Implementation + tests; no commit — Horowitz review follows.

## Touch set (piece 1)

- `src/v2/agents.ts` — trigger vocabulary (`BackupTrigger`,
  `isBackupTrigger`), user-declaration provenance shape, `BackupNotice`,
  `BackupNoticeLog` + `MemoryBackupNoticeLog`, `backupModelFor`
  (personal/work tables; `none` resolves nothing).
- `src/v2/delegation.ts` — `DelegationEnvelope.model?` (backup-table-only
  writer), `BackupIntentInfo` + `DelegationIntent.backup`,
  `registerIntent` 4th param, `noteBackupCrash` (dual-unavailable
  detector), restore validation for the backup field.
- `src/v2/tools.ts` — `DispatchToolServices.modelPreset` /
  `backupNotices`, `backup` carrier schema, `executeBackupDelegate`
  (notice-before-registration, park-until-owned, budget charge,
  exhaustion escalation), register passthrough.
- `src/v2/plugin.ts` — wires `modelPreset: "personal"` (pi-delegate
  precedent; `work` selection is downstream) + a `MemoryBackupNoticeLog`.
- `src/tests/dispatch-cy0-backup.test.ts` — 29 tests (see Verification).

## Decisions

1. **Budget: reuse, not parallel-track.** Backup dispatches call the
   existing `noteCrash(taskId)` counter (≤2/task). Consequence: after two
   prior crashes a backup dispatch is refused + escalated — the literal
   F7-MP-06 "same allowance" reading.
2. **Notice log is a kernel service, not the host decision log.** The host
   `appendDecisionLog` is void + swallow-on-throw (plugin.ts), so it cannot
   refuse. `BackupNoticeLog` returns `{recorded, reason}`; unbound or
   refusing log ⇒ dispatch refuses.
3. **Order: validate → resolve → budget → notice → register → park →
   clear.** The budget pre-check stands even when the notice later fails
   (the attempt was made); the notice always precedes registration.
4. **No-budget, no-sdd, no-log ⇒ refuse (fail-closed).** Unspecified
   compositions (backup+repair, input.model on backup, declaration on a
   non-user trigger) refuse.
5. **Crash never touches the budget** — only dispatches charge it.
6. **Park ids are deterministic per dispatch**
   (`backup-park-<id>` / `backup-exhausted-<id>` / `backup-dual-<id>`);
   escalation parks justify per case (no blanket class).

## ENFORCEMENT BOUNDARY (recorded, not implemented)

The carrier is the substitution PATH only. Refusing off-assignment models
on normal dispatches (the per-seat hard pin) is the hard-pin probe's
outcome — normal dispatches ignore `input.model` entirely. Recorded in
`agents.ts`, `delegation.ts` (envelope.model comment), and `tools.ts`.

## GAPS (not this piece)

- Notice-log persistence: `MemoryBackupNoticeLog` is in-memory only; no
  snapshot/adapter wiring (RUN16-style `dispatch-state.json` persistence).
- Trigger DETECTION (unavailability signals, bounded-retry accounting,
  user-declaration capture) — the Nas probe's facts feed it later.
- `work`-preset selection in production (currently hardcoded `personal`).
- No crash-reporting tool: `noteBackupCrash` is kernel-called (host/Nas
  probe wires it later).

## Blockers

None. AFT edit/write tools were persistence-down during this piece; all
edits applied via python/heredoc through bash with verbatim restores.

## Status

Piece 1 implemented + tested. `npm test`: 2110 pass / 0 fail (baseline
2081/0 + 29 new). `npx tsc --noEmit`: clean. No commit, no deploy.
Awaiting Horowitz review.

## Piece 1 revision (review round 1 — five Horowitz findings)

All five closed; no new architecture, only ordering/validation/test gaps.

1. **Tool-level pre-side-effect probes (tools.ts).** `executeBackupDelegate`
   now refuses `DELEG-BRANCH-PARKED` / `DELEG-DUPLICATE` before the budget
   charge and the notice (normal-path order). The resume-equality check
   moved ahead of the duplicate probe so the resume shape stays named
   (`DELEG-BACKUP-RESUME`) even for a registered id. Tests: parked,
   parked-escalated, and duplicate-id dispatches assert `crashAttempts`
   unchanged (via `snapshot()`) and zero notices; a post-clear retry shows
   attempt 1.
2. **ISO `at` before parking (delegation.ts).** `noteBackupCrash` validates
   `isIsoTimestamp(at)` before `parkBranch`; malformed `at` records the
   crash with `escalationReason: DELEG-BACKUP-BAD-TIME`, no park, no
   escalation (a dispatcher-clearable mechanical park must never sit on a
   P7-18 user-action-only branch). Tested at kernel level (both files) and
   via the tool path.
3. **Model cross-check (delegation.ts).** `registerIntent` refuses
   `DELEG-BACKUP-BAD-REQUEST` when `envelope.model !== backup.backupModel`
   (one-line equality in the existing condition). Kernel tests: external
   model refuses, missing model refuses, table model registers.
4. **Present-but-malformed shapes (tools.ts).** A non-object `backup`
   refuses `DELEG-BAD-REQUEST` (never a silent normal dispatch); a
   non-object `userDeclaration` refuses `DELEG-BACKUP-BAD-REQUEST` on any
   trigger; a non-string `priorDelegationId` refuses too (same class).
   Residual noted, not changed: a non-object `repair` on the normal path
   is still silently ignored (pre-dates cy0 — Horowitz to rule).
5. **Test gaps.** (a) Normal dispatch with `input.model` ignores it
   (stored envelope carries no `model` key). (b) Backup snapshot
   round-trip + malformed-backup restore throws, in `v2-delegation.test.ts`.
   (c) Malformed/missing `at` asserted in the delegation battery too.

Verification: `npm test` 2125 pass / 0 fail (2110 baseline + 15 new:
8 tool-level in `dispatch-cy0-backup.test.ts`, 7 kernel-level in
`v2-delegation.test.ts`); `npx tsc --noEmit` clean. No commit, no deploy.

## Piece 1 commit + deploy (2026-12-06)

- Commit `308cf2c` — exactly the 7-file touch set (4 src + 2 tests +
  force-added progress.md); AGENTS.md, .beads/interactions.jsonl, and all
  other .tgo files excluded. No push.
- Gates at commit: `npm test` 2125 pass / 0 fail; `npx tsc --noEmit` clean.
- Deploy to dispatch-live-244 (port 49378): `npm run build` clean
  (postbuild closure 9 files + deps/v2 link resolve-check pass);
  `diff -r dist/v2 deps/dispatch-dist` identical; 4-file dist-root closure
  + seats + bootstrap diffs identical; `node --check` adapter clean;
  service restarted; `plugin.list` 106 total / 0 failed, dispatch active.
- Runtime is tool-surface-only (backup carrier via dispatch_delegate, no
  new tool): all seven dispatch.* tools register since boot
  (delegate, status, complete, approve, bead, review, sdd).

## Piece 2 — trigger-detection wiring + notice-log persistence + riders (2026-12-06)

Scope per spec, Nas-probe facts as the signal table (verified 2026-12-06).

### Touch set (piece 2)

- `src/v2/agents.ts` — `DetectedTriggerClass` (`BackupTrigger |
  "unclassified"`), `UNAVAILABLE_ERROR_TYPES` / `RETRY_FAILURE_ERROR_TYPES`
  tables + `mapErrorTypeToTrigger` (pure; unknown/empty/non-string →
  unclassified — recorded decision: no automatic backup from an unknown
  signal). `BackupNotice.id` (the dispatch identity; first-wins merge key),
  `isBackupNoticeShape`, `BackupNoticeSnapshot`, `snapshot()` / `restore()`
  / `merge()` (first-wins by id, new ids gained, invalid skipped+counted)
  on `MemoryBackupNoticeLog`.
- `src/v2/plugin.ts` — `DispatchServiceBindings.modelPreset` (adapter
  passes its configured preset; absent reads `personal`) +
  `.backupNotices` (adapter-owned; absent spins a live-only log).
  `handleExecutionFailed` for `session.execution.failed`
  (`{sessionID, error: StructuredError}`): primary crash → `noteCrashByChild`
  + `model.unavailable {seat, model, signal, triggerClass}` (dispatcher
  decides manually — never auto-dispatches); backup crash → classified
  feeds `noteBackupCrash(delegationId, class, sdd, ISO-now)` +
  `delegation.backup.crashed`, unclassified records via the ordinary path
  only (never the detector). `handleHostSessionEvent` takes the services
  bag; the failed branch returns early (generic outcome path stays for
  status/idle/succeeded/interrupted).
- `src/v2/tools.ts` — notice stamped `id: delegationId` (duplicate-id
  second record refuses); rider: malformed `repair` on the normal path
  refuses `DELEG-BAD-REQUEST` (piece-1 review ruling; the pre-existing
  silent-ignore is gone).
- `src/tests/dispatch-cy0-detection.test.ts` — 11 tests (mapping ×2,
  persistence ×2, primary wiring ×2, backup wiring ×3, riders ×2).
- `src/tests/dispatch-cy0-backup.test.ts` — duplicate-id kernel test +
  id-shape updates.

### Decisions

1. **Model in the log line**: `intent.envelope.model ?? preset
   assignment[seat]` (absent under `none` → key omitted — absence disclosed
   as absence, never fabricated).
2. **Unclassified backup crash**: `noteCrashByChild` (ordinary mark) +
   `model.unavailable`/unclassified, no `noteBackupCrash` (its whitelist
   refuses unclassified by piece-1 design) — the intent ends crashed
   without escalation; dispatcher decides.
3. **Legacy error-less `execution.failed`** (existing tests emit no
   `error`): routes unclassified/signal-`unknown`, still marks crashed and
   logs `delegation.child.crashed` — execution.failed no longer consults
getSession; a failed event for an unresolvable session now marks the crash
(the durable provider event is the failure evidence; a stale persisted
outcome was the wrong dependency).
4. **No crash-reporting tool needed**: the plugin handler calls
   `noteBackupCrash` directly — item 5 closes the piece-1 gap with wiring,
   not new surface.

### GAPS (remaining)

- Adapter-side `dispatch-state.json` merge (external to this repo):
  in-repo deliverable is the log's snapshot/restore/merge + the
  adapter-owned bindings; the external adapter persists them.
- Trigger refinement beyond the verified table (new provider types arrive
  as unclassified → manual dispatcher decision by design).

Verification: `npm test` 2137 pass / 0 fail (2125 baseline + 12 new);
`npx tsc --noEmit` clean; `node --check` on the four built v2 modules
clean. No commit, no deploy. Awaiting Horowitz review.
