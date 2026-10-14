# Pilot runbook — supervised real-work pilot (Dispatch V2)

Record-only preparation for ticket `dispatch-4mw.21`. No installs, no runtime probes, no production reads beyond file names, no commits. Every requirement cites its source; every unknown is marked OPEN QUESTION. No invented values.

## 1. Pre-pilot checklist

### Done

| # | Item | Evidence |
|---|---|---|
| 1 | Refusal/disclosure strings signed off (F13-VH-11) | User sign-off 2026-10-13: E52 — register `docs/v2-migration/STRINGS.md` (294 entries, 16 categories, 7 review points); runtime match RUN15A 8/8 sampled categories MATCH, zero mismatches (E50). Note: 8/8 is a sample; full-294 coverage stays pre-pilot gate work (RUN15A §6). |
| 2 | G2a exact-build rerun | RUN14A per E49: Dispatch-shaped plugin LOADS (stable id `dispatch` verified); env-scrub VALIDATED at hook layer; batteries 1–3 UNSCORED-from-seat honestly. |
| 3 | macOS-matrix S-suite green inside the 1215 run | `.tgo/dispatch-4mw.20/progress.md` status 2026-10-14 + commit `7a4b9b7`: suite 1215/0 pass; typecheck clean (per `.tgo/dispatch-4mw.21/progress.md`). |
| 4 | Pilot-entry approval | User approval 2026-10-13: E53 / DECISIONS.md pilot-entry row — the F13-VH-04 triple gate (all-green + explicit approval + verbatim sign-off at ONE checkpoint; PLAN.md:336-340) is SATISFIED. Protocol armed per F13-VH-08. |
| 5 | Entry-gate rule preserved | PLAN.md:336-340: requirement-complete executable coverage + S-suite green on approved macOS matrix + verbatim sign-off + explicit approval at ONE checkpoint; accepted exception ≠ PASS; fixed-integrity constraints unwaivable. |

### Not done — explicitly out of pilot scope

- **Production cutover approval: NOT obtained — BLOCKS any conversion/retirement execution.** PLAN.md:365-368 (cutover repeats the verified sequence only with explicit authorization; fresh Dispatcher session; source-linked history; no auto-copied session IDs; no credential migration; Beads identity preserved) and PLAN.md:320 (Phase-6 row = separately approved repeat). The "first setup item" (separately-approved conversion/retirement repeat) is prepared record-only in `.tgo/dispatch-4mw.21/progress.md`; execution is BLOCKED pending its OWN authorization. User approval of the plan does not authorize cutover (PLAN.md:328-329).

## 2. Install steps — Dispatch V2 plugin into a real OpenCode V2 environment

Quoted from repo records where they exist; everything else is OPEN QUESTION. **Every step below needs the user's explicit authorization before execution** (no installs authorized in this ticket).

1. **[AUTH REQUIRED] Install the pinned host.** OPEN QUESTION: exact installer command/version pin for the pilot host is not recorded in the repo's own install docs (F6-PD-01 git-tag path governs the Pi-era Dispatch package, not the OpenCode V2 host). Candidate host seen in probes: `@opencode/cli-darwin-arm64` 2.0.27 (EARLY-SCOPE.md §2). Confirm host version + install command with the user before proceeding.
2. **[AUTH REQUIRED] Create the isolated installation.** Per PLAN.md:319 the pilot runs in an *isolated V2 installation while V1/TGO remains production*; per PLAN.md:417-420 keep V1/TGO intact and prohibit concurrent hosts writing the same project. OPEN QUESTION: isolated directory path, config/home scoping, and service-port assignment are not yet specified for the pilot.
3. **[AUTH REQUIRED] Register the Dispatch V2 plugin.** What the repo records about the mechanism (quotes):
   - "Plugin packages support pinned specs/local paths/Git specs; explicit update" (EVIDENCE.md E17, source `https://opencode.ai/v2/docs/plugins/`).
   - "OpenCode also loads direct `.ts` and `.js` files and immediate plugin package directories from every discovered `.opencode/plugins/` directory." (RUN6D §2, quoting `https://opencode.ai/v2/docs/plugins/`).
   - Disable syntax: "Prefix an ID or wildcard with `-` to disable it" (RUN6D §2).

   OPEN QUESTION: the Dispatch V2 plugin's distributable form (package dir vs git spec vs drop-in file), its plugin id, and the exact config spelling for the pilot are not recorded — user to confirm.
4. **[AUTH REQUIRED] Carry compatible AFT/Magic versions.** Per PLAN.md:360-361 carry selected AFT/Magic versions compatible with the tested host. Probes used AFT 0.59.0 + Magic 0.48.0 on host 2.0.27 with noted peer skew (AFT pins `@opencode/plugin` peer 2.0.11 vs host 2.0.27; EARLY-SCOPE.md §2) — re-verify load evidence against the pilot build before pilot entry (EARLY-SCOPE.md §4 ordering rule).
5. **[AUTH REQUIRED] Configure credentials/providers.** Per PLAN.md:446 + decision slate item 8, the G6/G8/G9 catalog/vision/quota legs need a real key; the pilot is the natural place. OPEN QUESTION: which keys the user authorizes into the isolated install (Tavily/TinyFish/provider keys, console billing), and key storage handling (PLAN.md:367-368: "Do not auto-copy Pi session IDs into V2 or migrate credentials").
6. **[AUTH REQUIRED] Verify before first real task.** Confirm plugin load (`plugin.list` non-empty; note E29 startup race — readiness must poll, EARLY-RESULTS.md §"What the results change" item 4), gate health, and teardown/revocation operability. OPEN QUESTION: pilot-specific teardown script and listener/grant inventory procedure.

## 3. Candidate project criteria (+ named candidates)

Criteria (PLAN.md:319; PLAN.md:394-410):

1. Either **copied workspaces** (preserve recorded base revision; integrate through an isolated branch/worktree against that base; overlap/divergence pauses under F1-AR-08; Expert chooses only in-scope conflicts; user approval required to apply under F1-AR-09; Dispatcher-only Beads reconciliation) **or exclusive project ownership** (reconcile actual effects, never apply twice).
2. V1/TGO stays production; no concurrent hosts writing the same project (PLAN.md:417-420).
3. Active work drained/cancelled/reconciled or checkpointed with owner + recovery procedure (PLAN.md:350-352).

Named candidates: **none named in the plan or earlier records — OPEN QUESTION for the user** (propose 1–2 copied-workspace or exclusively-owned projects).

## 4. Supervision protocol — watched metrics (F13-VH-05 / PRD:303-305)

Record over the pilot window (recorded-vs-missing; no invented numeric thresholds in v1 — validation-harness.md §2.5):

1. Refusal samples with reason codes.
2. Resume decisions (plus BQ4 resume-hit-rate counters, record-only — §2.7).
3. Compaction contests.
4. Verifier fails.
5. Unavailability episodes.
6. Web-fallback disclosures.
7. Repeat-call canary.
8. F7 falsifier counters: implementer-tier vs first-pass review-pass rate, split plan-shaped/mechanical vs judgment-heavy (record-only, never gates — §2.6).

Instrumentation is counters and logs only; nothing measured gates anything in v1 (F13-VH-12).

## 5. Armed items (F13-VH-08; PLAN.md:412-415, 422-431)

- **Rollback flip:** user's explicit action flips to harness-only operation — stops supervised operation; never replaced by restoring older state.
- **Grant revocation:** revoke live pilot-scoped Dispatch grants (+ native saved permissions/session rules); removing the isolated directory alone is NOT complete revocation.
- **Ledger preservation:** preserve ledgers/artifacts (task/lineage identities, session ledgers, spend, bars, verdicts, budgets, approvals, side-effect records, Magic writes/history) as source-linked evidence; capture before any recovery restore.
- **Reproduced-green re-entry:** re-entry BLOCKED until the failing scenario reproduces green AND F13 evidence is refreshed; rollback/re-entry consume and reset no review budget.

## 6. Exit criteria

**"Pilot evidence accepted"** = user sign-off over the pilot evidence PLUS the objective floor (F13-VH-05 / validation-harness.md §2.5; PLAN.md:319): watched metrics §4 items 1-7 (the seven PRD:303-305 metrics) recorded over the window, ZERO unexplained rollbacks, strings behaving as signed-off. The §4 item-8 F7 falsifier counters (F13-VH-06) and the §4 item-2 BQ4 resume-hit-rate counters (F13-VH-07) are record-only and NEVER gate pilot exit. Exit without user sign-off is BLOCKED even when the floor holds. Scoped exceptions are recorded as exceptions, never as clean passes (PLAN.md:319); an accepted exception never converts failed evidence into PASS (PLAN.md:339-340).

**Deferred legs the pilot must evidence** (real-key/network legs unreachable in the synthetic fixture):

| Leg | Source |
|---|---|
| G6: both account catalogs, backup unavailability, vision | EARLY-RESULTS.md G6 row; RUN9A §5 (fixture-leg record) + §§7,8.7 (catalog/backup/vision gaps; §8.5: remaining items need real credentials/outage) |
| G8: keyed-provider search, quota/429 + anonymous-limit behavior, 3-stack comparison, markdown.new/Context7, binary/JS/PDF/crawl parity, Writer lookup grants, citation carriage | RUN10A §§5–6; PLAN.md:446 |
| G9: remaining context legs (Phase-2 context-decision work) | EARLY-RESULTS.md:17 (remaining legs deferred to Phase-2 context-decision work); RUN11A §6 (per-posture verdicts) |
| Full-294 string coverage (RUN15A covered 8/8 sampled only) | E50; RUN15A §3 (8/8 sample; 294 NOT exhaustively exercised — pre-pilot gate work) + §8 (verdict: sample MATCH; full-294 stays pre-pilot) |
| Live multimodal transport (F17 direct-read vs Seeker-consult) | REQUIREMENTS-F10-F18 F17 row: "actual V2 multimodal transport evidence unresolved" |
| TUI prototype / panel visibility (F18-VT-08: statusline + board disclosed; visible panel NOT proven) | STRINGS.md tracker-fallback entry; REQUIREMENTS-F10-F18 pilot-evidence gap |
| G5/G7 residuals (worktree_create 3x500; permission.evaluate gaps; nested executes; MCP catalog) + G10–G14 live gates (Phase-4 synthetic rehearsal only) | EARLY-RESULTS.md G5/G7/G10–G14 rows |

OPEN QUESTION: pilot window length, task count, and which deferred legs are in-scope vs recorded exceptions for this pilot run.
