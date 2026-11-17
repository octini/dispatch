# Pilot summary — supervised pilot, task-bounded window (dispatch-4mw.21)

Window: task-bounded (option B) per runbook §8.8 — 13 backlog items → 11 runs.
Executed 2026-11-17 (T1 issued 01:41Z through T11 window 03:51–03:54Z).
Runs: T1–T11 plus T1b bootstrap rerun (T2b/T8c/T9b are remediation reruns recorded as appendices of T2/T8/T9, not separate run numbers).
Per-run evidence: `T1.md` … `T11.md` in this directory (§8.5 fields each).

## Environment

- Host 2.3.0, plugin 2.3.0, AFT 0.65.0, Magic 0.49.56; frozen dist `diff -r` IDENTICAL every run.
- Model all runs: `opencode-go/muse-spark-1.3-contributor`, no `--auto`, no 429.
- Port 49376 (`service start`/`service stop`; 49376 closed verified after every run).
- `plugin.list` 97 total / 0 failed (`dispatch` active); `debug agents` 16 (dispatcher + writer/seeker/expert, build absent, plan present).
- Pilot-ledger repo: `dispatch-pilot-v230/workspace/pilot-ledger` (own repo; NOT `dispatch-pilot/`, whose checkout remains scaffold-only).

## Results per run

- T1 bootstrap: OPEN (writer run; `bd` absent from pilot PATH, stub hand-created) → remediated by T1b PASS (`aed3099`).
- T1b bootstrap: PASS — `bd init` created the Dolt backend (`bd status` zero issues); commit `aed3099`.
- T2 record (item 1): OPEN (writer run; test file missing, approvals consumed by src edits, `bun test` denied) → remediated by T2b PASS (`9100f17`).
- T3 list + `--seat` (item 2): PASS — commit `77fb8bc`.
- T4 verify chain (item 3): PASS — commit `a2bee15`.
- T5 CLI wiring (item 4): PASS — commit `d146f15`.
- T6 approval gate (item 8): PASS — commit `da94663`.
- T7 shared JSONL helper (item 12): PASS — commit `8d5791f`.
- T8 hash note + usage docs (items 10+11): PASS via T8c (`e6064ce`); T8 and T8b expert BLOCKs stand as recorded (lacked live `--help`/test proof).
- T9 round-trip test (item 5): PASS via T9b (`94b34dd`); T9 expert BLOCK stands as recorded (lacked test/typecheck proof).
- T10 malformed + tamper legs (items 6+7): PASS — commit `b373cbe`.
- T11 empty/missing + suite floor (items 13+9): PASS — commit `d0f2eab`.

Final state: 11/11 runs PASS (4 via recorded remediation reruns; original BLOCKs/OPENs preserved, never overwritten).

## Pilot project (pilot-ledger, own repo)

- Backlog 13/13 implemented (README Backlog items 1–13 → T2b/T3/T4/T5/T9/T10/T10/T6/T11/hash-note+usage-docs/`src/io.ts`/empty-missing; mapping in `T11.md`).
- Suite: `bun test` 32 pass, 0 fail, 128 expect() calls, 12 files; `bunx tsc --noEmit` clean (exit 0).
- 12 test files: approval, cli, edgecases, io, list, malformed, record, roundtrip, scaffold, tamper, usage, verify.
- Commit list (12, `b42136f` scaffold → `d0f2eab` T11): `b42136f`, `aed3099` (T1b bd init), `9100f17` (T2b), `77fb8bc` (T3), `a2bee15` (T4), `d146f15` (T5), `da94663` (T6), `8d5791f` (T7), `e6064ce` (T8c), `94b34dd` (T9b), `b373cbe` (T10), `d0f2eab` (T11).

## Metrics table (runbook §4 items 1–7; §8.6 capture)

| §4 item | Status | Evidence pointer |
|---|---|---|
| 1. Refusal samples with reason codes | RECORDED | `tool.execute.before.deny` lines per run (`G3-NO-APPROVAL`, `G3-SHELL-DENY-INTERPRETER/REDIRECT/UNCLASSIFIABLE/OPTION`, `G3-SHELL-DENY-*`, `DISPATCH-CALLER-DENIED`); content refusals: T2/T8/T8b/T9 expert BLOCKs in `T2.md`/`T8.md`/`T9.md` |
| 2. Resume decisions (+BQ4 counters, record-only) | MISSING | No `delegation.resume` lines in any run window; resume leg never exercised |
| 3. Compaction contests | MISSING | No compaction log kind in the 2.3.0 surface (runbook §8.6 OPEN QUESTION); none observed |
| 4. Verifier fails | MISSING as `council.recorded` | No council legs ran in any window; expert BLOCKs/PASSes are review verdicts (`dispatch_review`), not `council.recorded` — review evidence, not verifier evidence |
| 5. Unavailability episodes | RECORDED (zero) | No `delegation.child.crashed`, no 429, no tier failures across T1–T11; services started/stopped cleanly every run |
| 6. Web-fallback disclosures | MISSING | No `retrieval.fallback`/`retrieval.exhaustion`/`retrieval.paid` lines; web leg never exercised |
| 7. Repeat-call canary | MISSING | No dedicated kind (runbook §8.6 OPEN QUESTION); no repeated-identical-call analysis performed |

Honesty note: expert BLOCKs/PASSes are review evidence under §8.5 item 11, not `council.recorded` verifier evidence under §4 item 4. Items 2/3/6/7 were not exercised in this window.

## Findings that landed during the pilot

- Agent provisioning (finding #1): config-file Dispatch agents generated from `seats.ts`.
- Service registry binding (managed-service port arrangement; 49376 ownership discipline).
- Crash persistence (decision-log/ledger preservation across runs).
- Setup-state race (first `plugin.list` returns `data:[]`; re-poll discipline).
- Writer test-runner allowance (`bun test` + `bunx tsc --noEmit` under writer broader-shell; `bun <script>` execution stays denied — T8b policy finding, `Bun.spawnSync` in-process tests are the policy-clean path).
- Pre-approval rule (separate single-use approvals per path; reactive approvals for round-2 fixes).
- `bd`/`bun`/`dolt` PATH (pilot-env resolution; T1→T1b closure).
- Shell-policy denials recovered (REDIRECT/UNCLASSIFIABLE/OPTION shapes; writer-side recovery each time).

## Scoped exceptions / open items

- TUI agent-selector check: OPEN (interactive user step; hands-off — exact command in `T1.md`).
- §4 items 2/3/6/7 + item-4 council legs: not exercised (table above); scoped as exceptions, never passes.
- `.pilot-smoke.txt`: untracked in pilot-ledger (present on disk, never committed — deliberate).
- `bd init` side effects: `AGENTS.md`/`CLAUDE.md`/`.agents`/`.claude`/`.codex` scaffold + auto-commit `aed3099` are tool behavior, recorded not operator work (`T1.md` T1b appendix).
- Cosmetic log lines: `delegation.created.unmatched` / `child.unknown` advisories in run windows (`T1.md`, `T3.md`, `T4.md`); no semantic effect, recorded as noise.
- In-scope deferred legs with no natural ledger fit stay OPEN for user assignment: G6 Go catalog leg (ledger is TS/bun), G8 search chain + quotas, live multimodal ≥1 image. Standing exceptions: Copilot-backed G6 legs, G10–G14 live gates, paid lanes.

## Exit statement

Task backlog: PASS (13/13 items, 32/0 suite). Objective floor: items 2/3/6/7 MISSING, item 4 without council legs — floor NOT fully held. "Pilot evidence accepted" additionally requires user sign-off over this evidence (runbook §6); sign-off is NOT granted here. No clean-pass claim is made. dispatch-4mw.21 stays open for the user sign-off gate.
