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

1. **[AUTHORIZED 2026-10-13; INSTALLED 2026-10-14] Install the pinned host.** RESOLVED: host pin = `@opencode/cli-darwin-arm64` 2.0.27 (user decision, verbatim). Install command (RUN1 pattern): `curl` the platform tarball direct from `https://registry.npmjs.org/@opencode/cli-darwin-arm64/-/cli-darwin-arm64-2.0.27.tgz` into the isolated root's `artifacts/` (no CLI-wrapper postinstall), SRI-verify (`0BAa…RATtA==`, identical to EARLY-SCOPE.md §2), extract, launch by absolute path. Installed state: `/Users/ryan/opencode/dispatch-pilot/artifacts/cli-darwin-arm64-2.0.27/bin/opencode` (Mach-O arm64, 186,071,504 B); `--version` = `opencode v2.0.27`.
2. **[AUTHORIZED 2026-10-13; CREATED 2026-10-14] Create the isolated installation.** RESOLVED (user decisions, verbatim): isolated root = `/Users/ryan/opencode/dispatch-pilot/` with own `home/ config/ data/ state/ cache/ tmp/ workspace/ artifacts/ deps/ evidence/` + `OWNERSHIP.marker`; pilot service port 49375 (managed-service port AND manual-serve port — same value, never concurrently; see port arrangement below); zero overlap with `~/.config/opencode`, `~/.local/share/opencode`, `~/.cache/opencode` (verified via `debug paths` — every path under the pilot root). Env keys (RUN2-G1 launch env remapped): HOME, XDG_CONFIG_HOME, XDG_DATA_HOME, XDG_CACHE_HOME, XDG_STATE_HOME, TMPDIR, OPENCODE_CONFIG_DIR, OPENCODE_DB (`data/opencode.db`), MAGIC_CONTEXT_STORAGE_DIR (`data/magic-context`), minimal PATH; cwd `workspace/`. Sourced via `pilot-env.sh`. Per PLAN.md:319 V1/TGO remains production; per PLAN.md:417-420 no concurrent hosts on the same project.
3. **[AUTHORIZED 2026-10-13; REGISTERED 2026-10-14] Register the Dispatch V2 plugin.** What the repo records about the mechanism (quotes):
   - "Plugin packages support pinned specs/local paths/Git specs; explicit update" (EVIDENCE.md E17, source `https://opencode.ai/v2/docs/plugins/`).
   - "OpenCode also loads direct `.ts` and `.js` files and immediate plugin package directories from every discovered `.opencode/plugins/` directory." (RUN6D §2, quoting `https://opencode.ai/v2/docs/plugins/`).
   - Disable syntax: "Prefix an ID or wildcard with `-` to disable it" (RUN6D §2).

   RESOLVED 2026-10-14: distributable form = package dir (local path; RUN4A/RUN14A pattern — `dist/v2/` is dependency-free by design, so a pilot-owned adapter dir bridges the host surface); plugin id = stable `dispatch` (verified: adapter import yields id `dispatch`, hasSetup true; `validatePackageDescriptor` errors []); config spelling = `{"package": "<abs dir>"}` with `options: {logDir, tag, workspaceRoot}` for dispatch, DIR-form `{"package": dir}` (no options) for AFT/Magic. Registered in `/Users/ryan/opencode/dispatch-pilot/config/opencode.json` (local paths only). GAP: descriptor declares CLI entry `dist/v2/cli.js`; file absent on disk — server entry is the load path, CLI entry unresolved. Build coupling: the pilot adapter imports the working-tree `/Users/ryan/opencode/dispatch/dist/v2/` (a local-build dependency; stable-copy consideration stands for the pilot's duration).

   3b. **[RESOLVED 2026-10-15 — finding #1, dispatch-4mw.24] Register the Dispatch agents.** V2 plugins cannot add agents (`ctx.agent.transform` has no `add`), so agents ship as config-level definitions generated from repo `src/v2/agents.ts` (source: `src/v2/seats.ts`, never hand-hacked): `default_agent: dispatcher` + `agents: {dispatcher (primary), writer/seeker/expert (subagent), build: {disabled: true}}`, native `plan` untouched, no model pins (F7-MP-10). Applied to the pilot root only (`config/opencode.json`); applied via `pilot-opencode service restart`; verified via `pilot-opencode debug agents` (dispatcher primary + 3 subagents visible, build absent). Full record: `docs/v2-migration/PILOT-FINDINGS.md` finding #1.
4. **[AUTHORIZED 2026-10-13; CARRIED 2026-10-14] Carry compatible AFT/Magic versions.** Per PLAN.md:360-361 carry selected AFT/Magic versions compatible with the tested host. Carried 2026-10-14 per user decision (verbatim): AFT 0.59.0 + Magic 0.48.0 installed into `deps/node_modules` (`--legacy-peer-deps --ignore-scripts`; the legacy flag accepts the RECORDED peer skew `@opencode/plugin` 2.0.11 vs host 2.0.27, EARLY-SCOPE.md §2 — same shape as the lab's warned-through bun install). Versions verified on disk (2.0.27 / 0.59.0 / 0.48.0). Load re-verification against the pilot build stays a post-sign-in drill item (EARLY-SCOPE.md §4 ordering rule).
5. **[AUTHORIZED 2026-10-13; PARTLY PREPARED 2026-10-14] Configure credentials/providers.** User decisions (verbatim): OpenCode Go sign-in ONLY (no Copilot); no paid search keys; Exa remote MCP (`mcp.servers.exa`, `type: remote`) as the zero-paid primary. Prepared: `mcp.servers.exa = {type: remote, url: https://mcp.exa.ai/mcp}` in the isolated config (URL = canonical endpoint candidate; no headers/keys — none recorded); ready-to-run user command (NOT run by agent — interactive): `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && pilot-opencode auth login` then `pilot-opencode auth list` to confirm. No `model` key set pending sign-in. Per PLAN.md:367-368 nothing auto-copied or migrated. RECORDED EXCEPTION (G6-catalogs, this run): GitHub Copilot login SKIPPED per 2026-10-13 authorization — Copilot-backed catalog legs stay uncovered; recorded as exception, never as pass.
6. **[PREPARED 2026-10-14, NOT RUN — sign-in blocks it] Verify before first real task.** Drill commands (`.tgo/dispatch-4mw.21/progress.md` 2026-10-14 entry): foreground `serve --hostname 127.0.0.1 --port 49375` with transient `OPENCODE_SERVER_PASSWORD`/`OPENCODE_PASSWORD` (never recorded) → load poll (`api plugin.list` until non-empty; E29 startup race — first query ~5s returns `data:[]`, re-poll ~5s × 12; expect 88 builtin + `dispatch` + `aft-opencode` + `opencode-magic-context`, all `active`) → gate health (`GET /` → 200) → teardown/revocation (stop recorded PID only; verify 49375 closed; revoke pilot-scoped grants + saved permissions; dir removal alone is NOT revocation, §5). Port arrangement (settled 2026-10-14): the managed background service owns 49375 (`config/service.json = {"port": 49375}`, via `service set port 49375`); `serve` runs the SAME server in the foreground instead of through the service (`https://opencode.ai/v2/docs/cli/web/` — Configure + Standalone), so the two MUST NOT run concurrently on 49375. Before the manual drill, confirm `service status` = `stopped` (changing a setting stops the service; `service start` applies the new config). Alternative: exercise the managed service itself (`service start`, client `--server http://127.0.0.1:49375`) instead of the foreground drill.

   INCIDENT 2026-10-14 (auth-login blocked): `pilot-opencode auth login` spawned `serve --service`, which failed with `Managed service port 49374 on 127.0.0.1 is already in use by another process. Configure another port with `opencode service set port <port>` and start the service again.` Cause: the pilot service config was empty (`service get` = `{}`), so it fell back to the channel default 49374, held by a non-pilot host (`opencode` PID 14755, user ryan, `.../dispatch-v2-lab-4mw3/.../bin/opencode`, LISTEN on 127.0.0.1:49374; nothing killed). Fix (pilot root only): `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && pilot-opencode service set port 49375` (49375 verified free first via `lsof -nP -iTCP:49375 -sTCP:LISTEN`); persisted to pilot `config/service.json`; `service get` = `{"port": 49375}`, `service status` = `stopped`, `--version` = `opencode v2.0.27`. User retry (in the pilot env): `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && pilot-opencode auth login`.

   INCIDENT 2026-10-14 (location-plugins blocked): user ran (pilot env) `pilot-opencode auth login` from cwd `/Users/ryan/opencode/tgo` and got `Location plugins did not finish activating` then `Failed`. Root cause (verified, pilot root + read-only diagnosis only; `/Users/ryan/.opencode` never touched): `pilot-env.sh` redirects HOME/XDG_* under the pilot root, but V2 merges cwd-ancestor configs — `debug config` from the pilot workspace lists 4 sources (pilot `opencode.json` + pilot dir + `/Users/ryan/.opencode/opencode.json` + `/Users/ryan/.opencode` dir) vs 2 from clean `/private/tmp/pilot-clean-test` (pilot only). The legacy ancestor (`/Users/ryan/.opencode/opencode.json`, V1 singular `plugin: ["trans-genderian-orchestra"]`, `package.json` pins `@opencode-ai/plugin 1.18.12`) is an ancestor of every cwd under `/Users/ryan/`, so relocation alone cannot suffice. V2 loads the V1-era package on V2 and fails verbatim: `message="failed to load plugin" target=trans-genderian-orchestra cause="Cause([Fail(PluginModule.LoadError: Plugin must export a default definition with an id and an effect or setup function. (cause: SchemaError(Expected object at [\"default\"])))])"`; `plugin.list` showed 92 total (88 builtin + `dispatch`/`aft-opencode`/`opencode-magic-context` `active` + `trans-genderian-orchestra` `failed`). No V2 key or discovery-boundary var exists to stop the ancestor walk (precedence per `https://opencode.ai/docs/config/`: global < project < `.opencode` dirs < inline `OPENCODE_CONFIG_CONTENT`; git boundary does not stop `.opencode` walk — git repo `/Users/ryan/opencode/tgo` still loads the legacy). File-level `-trans-genderian-orchestra` cannot match the ID-less load-failer (exact + wildcard both still failed); `-*` suppresses it. Fix (pilot root only): `pilot-env.sh` adds inline guard (highest precedence below managed) `OPENCODE_CONFIG_CONTENT='{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}'` (disable-all then re-enable builtins + kept); pilot `opencode.json` unchanged (3 registered only). Verified from the pilot workspace: `service stop` (49375 free) → `service start` (new PID, `service status` = URL) → `plugin.list` poll (E29 race: first `data:[]`, re-poll) = 91 total, `dispatch`/`aft-opencode`/`opencode-magic-context` all `active`, `failed` none; `auth list` exit 0 from workspace, clean-tmp, and tgo cwds. Server logs still record the disabled TGO load warning per location boot — clean elimination needs the user to rename/remove the legacy `/Users/ryan/.opencode` (NOT done by agent; flagged). User retry (in the pilot env, workspace cwd recommended): `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && cd /Users/ryan/opencode/dispatch-pilot/workspace && pilot-opencode auth login`.

    DRILL 2026-10-14 (post-sign-in, EXECUTED — BLOCKED at start). Pre-check (pilot env, cwd `workspace/`): `service status` = running (`http://127.0.0.1:49375`); 49375 held by pilot-owned PID 88920 (`.../dispatch-pilot/artifacts/cli-darwin-arm64-2.0.27/bin/opencode serve --service`, elapsed 03:35). Foreground `serve --hostname 127.0.0.1 --port 49375` (transient password, never recorded) failed verbatim: `Error: Failed to start server. Is port 49375 in use?` (recorded PID 93627 exited on the error; log `dispatch-pilot/tmp/drill-serve-20261014.log` holds only this error, no secrets). Load poll, gate health, teardown NOT run — no results fabricated. Nothing killed: 88920 untouched (stop-only-recorded-PID constraint); teardown no-op (recorded PID already dead; 49375 still LISTEN on 88920). Same run: legacy rename `~/.opencode` → `~/.opencode.legacy` (user-authorized 2026-10-14; old path gone, 6 names intact: `.gitignore bin node_modules opencode.json package-lock.json package.json`; `~/.config/opencode` unaffected) removes the discovered-legacy-config warning from future drill logs. Follow-up OPEN: user stops the managed service (or picks the runbook alternative — exercise the managed service itself), then the drill reruns. The §2 port arrangement (service and foreground serve must never run concurrently; confirm `stopped` first) is CONFIRMED by this block. RESTORED 2026-10-15: `~/.opencode.legacy` → `~/.opencode` (old path gone, 6 names intact: `.gitignore bin node_modules opencode.json package-lock.json package.json`; `~/.config/opencode` untouched). Reason: the 2026-10-14 rename broke the user's shell PATH (`.zshrc` line 12 exports `/Users/ryan/.opencode/bin`; `which -a opencode` resolved to nothing; binary intact at 138M). The pilot's actual fix remains the `pilot-env.sh` inline guard `OPENCODE_CONFIG_CONTENT='{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}'` (verified working with the directory present); the benign discovered-legacy-config load warning returns in drill logs and is accepted. Verified: `~/.opencode/bin/opencode --version` = `1.18.33`; fresh-shell `which opencode` = `/Users/ryan/.opencode/bin/opencode`; pilot `debug config` (workspace cwd) = 4 sources + inline (pilot json + pilot dir + `/Users/ryan/.opencode/opencode.json` + dir + inline). No service started or stopped.
    DRILL 2026-10-14 (post-sign-in, EXECUTED against the running managed service, no new launch). Holder (read-only): `ps -p 88920 -o pid,command` = `88920 /Users/ryan/opencode/dispatch-pilot/artifacts/cli-darwin-arm64-2.0.27/bin/opencode serve --service` (pilot-owned); `lsof -i :49375` = `opencode 88920 ryan ... TCP localhost:49375 (LISTEN)`. Load poll (pilot env, cwd `workspace/`, `pilot-opencode api plugin.list`): first poll `data:[]`, re-polls non-empty — 91 total (88 builtin + `dispatch` + `aft-opencode` + `opencode-magic-context`), all `active`, zero failed. Gate health: trusted `GET /` → 200 (`curl http://127.0.0.1:49375/`); unauthenticated `GET /api/session` → 401 (gate enforcing auth); trusted `api session.list` → exit 0 `{"data":[]}`. HTTP basic-auth 200 leg NOT run — service started by the user's flow, password not recoverable without reading credential stores; noted honestly, no secrets recorded. Teardown (proper mechanism, no raw kill): `pilot-opencode service stop` → (no output) + `service status` = `stopped`; verify 49375 closed: `lsof -nP -iTCP:49375 -sTCP:LISTEN` empty (exit 1), `ps -p 88920` empty (exit 1), `curl /` → 000 exit 7. Revocation/teardown path VALIDATED.
## 3. Candidate project criteria (+ named candidates)

Criteria (PLAN.md:319; PLAN.md:394-410):

1. Either **copied workspaces** (preserve recorded base revision; integrate through an isolated branch/worktree against that base; overlap/divergence pauses under F1-AR-08; Expert chooses only in-scope conflicts; user approval required to apply under F1-AR-09; Dispatcher-only Beads reconciliation) **or exclusive project ownership** (reconcile actual effects, never apply twice).
2. V1/TGO stays production; no concurrent hosts writing the same project (PLAN.md:417-420).
3. Active work drained/cancelled/reconciled or checkpointed with owner + recovery procedure (PLAN.md:350-352).

Named candidates: **none named in the plan or earlier records — three 2026-10-14 candidates proposed in §7 (user selection OPEN)** (copied-workspace or exclusively-owned projects per criteria above).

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

### Rollback procedure (numbered steps — VH-08; PRD:306-307)

1. **Flip to harness-only (the user's explicit action; stops supervised operation; never a restore of older state).** Mechanism RECORDED per the existing surfaces — the F6 `data/update-disabled` kill-switch disables only the UPDATE check, never the plugin, so the plugin flip is the config disable-prefix: `-dispatch` in `plugins` (§2 records the spelling "Prefix an ID or wildcard with `-` to disable it"), applied at the highest-precedence inline guard in `pilot-env.sh` (`OPENCODE_CONFIG_CONTENT='{"plugins":["-*",...]}'`), plus stopping the managed service (`pilot-opencode service stop` + port-closed verify per §8.2.5). No raw kill (recorded-PID-only constraint, §2).
2. **Revoke grants (F2 composition).** Revoke live pilot-scoped Dispatch grants: keyed-slot grants via `revokeKeyedGrant` / `revokeKeyedSlotGrant` (`src/retrieval/stack.ts`, `src/adapter/donsetch-adapter.ts` F10-Q7 home — revocation clears the keyed grant; the next keyed activation re-checks); task-scoped approvals via `revokeApproval` (standing-allowlist entries are user-only); plus native saved permissions/session rules. Removing the isolated directory alone is NOT revocation.
3. **Preserve ledgers (before any recovery restore).** Capture: session ledgers, `<pilot-root>/tmp/dispatch-pilot.jsonl`, task/lineage identities, spend/bars/budgets, approvals, side-effect records, Magic writes/history (§8.7 ledger-preservation rule). Capture first, restore second.

### Re-entry procedure (VH-08; PRD:308)

Re-entry BLOCKED until the failing scenario reproduces green AND F13 evidence is refreshed; rollback/re-entry consume and reset no review budget (F1 task budgets + the ONE shared integration budget stand unchanged). Reproduced-green = the three re-runs green: S-suite green + coverage complete (`checkCoverage`) + strings match (`checkStringsMatch` full-294). The harness wiring: `reentryGate(checkReproducedGreen({ sSuiteGreen, coveragePass, stringsMatchPass }).reproduced)` (`src/harness/index.ts`) — `enter: true` only when all three hold.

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

SETTLED 2026-10-14 (user approval): pilot window = two weeks, ~10-15 tasks. In-scope deferred legs: the G6 Go catalog; the G8 search chain + quotas; full-294 string coverage as exercised; live multimodal with at least one image; the statusline/TUI visibility; the G5/G7 residuals. Recorded exceptions (never passes): the Copilot-backed G6 legs per the user's skip; the G10-G14 live gates; the paid lanes.

### Live halves (S-suite PENDING-LIVE — VH-03; gate the LIVE pilot entry)

Status: PENDING-LIVE (recorded; the live halves' evidence = the supervised pilot's live runs — the user's daily use IS the pilot; a half's green = the user's sign-off on its live evidence). The entry-gate script (`scripts/pilot-entry-gate.mjs`, leg ii) runs the executable halves; these two ride inside the suite as skips, NOT as gates there — they gate the LIVE pilot entry (Stage B record).

1. **PS-GATE-06 mount-visibility (TUI panel mount; static half: `probeGate` / `probeHealth` in `src/tracker/index.ts`).**
   - Setup: a live TUI session with the Dispatch panel mounted.
   - Action: observe mount visibility (mounted + visible?).
   - Assertion: mounted+visible serves the `panel-tab` form; a mounted-but-invisible (or unmounted) live outcome serves the disclosed fallback; a null probe (no live wiring) stays `UNVERIFIED` with the disclosed banner — never a silent downgrade or blank (the static half's three forms: `panel-tab` / `fallback-disclosed` / `UNVERIFIED`).
   - Blocker (exact, 2026-09-28): headless run reports "not a tty" — no interactive TUI possible, visibility unverifiable here.
2. **PS-GATE-05 Magic cleanliness (path-(a) pin; static half: `gatePathPin` in `src/context/working.ts`).**
   - Setup: a live keyed-model session; the probe result returned to the user before anything pins.
   - Action: run the live cleanliness probe on path (a) (disable-historian + native compaction).
   - Assertion: `gatePathPin(true)` pins `MAGIC_PATH` only after the user saw the probe result — no path lock-in without user review.
   - Blocker (exact, 2026-09-28): piped run answers "No API key found for the selected model" — no keyed model session in scope.

## 7. Candidate pilot projects (user picks one; proposed 2026-10-14)

All candidates are fresh, purpose-built, exclusively owned by the pilot
(PLAN.md:319 exclusive-ownership lane — no copied workspaces, no V1/TGO
overlap), live under `/Users/ryan/opencode/dispatch-pilot/workspace/`, carry
real features plus a test suite, and exercise the §4 watched metrics
(refusals, resume decisions, verifier fails, repeat-call canary).

1. **Pilot ledger CLI** — append/query tool over a JSONL task/lineage log
   (record, list, filter by seat, verify hash chain).
   Acceptance: `record` + `list --seat writer` + `verify` round-trip green;
   suite ≥ 15 cases covering malformed-line and tamper legs; every mutation
   gated by a Dispatch approval record.
2. **Scoped workspace janitor** — dry-run-first cleanup (list candidates,
   approve, sweep) confined to the pilot workspace with scope-throw on any
   out-of-root path.
   Acceptance: dry-run/list/sweep round-trip green incl. an out-of-scope
   denial case; suite ≥ 12 cases; zero writes outside the pilot root
   (verified by test).
3. **Retrieval comparison harness** — Exa (remote MCP, keyless tier) vs local
   fallback on a fixed question set; records citations, fallback disclosures,
   and per-tier failure counters.
   Acceptance: fixed 10-question set runs end-to-end; output carries
   per-answer provenance (tier + citation or disclosure); suite ≥ 10 cases;
   no paid-key path exercised.

SETTLED 2026-10-14 (user approval): selection = candidate #1; window = two weeks, ~10-15 tasks; deferred-leg scope per §6 settlement (in-scope: G6 Go catalog, G8 search chain + quotas, full-294 strings as exercised, live multimodal ≥1 image, statusline/TUI visibility, G5/G7 residuals; exceptions: Copilot-backed G6 legs, G10-G14 live gates, paid lanes).

SELECTED 2026-10-14 (user): candidate #1 Pilot ledger CLI.
Scaffolded 2026-10-14 (ticket dispatch-4mw.21):
`/Users/ryan/opencode/dispatch-pilot/workspace/pilot-ledger/` — minimal TS
(bun 1.3.14 + TS 5.9.3), src/index.ts, 1 placeholder test (green), README
with brief + acceptance + 13-task backlog; own git repo, initial commit
`b42136f` (local). No beads init in the project (first-run bootstrap is
pilot evidence). Pilot window length/task count + deferred-leg scoping SETTLED 2026-10-14 per §6 (two weeks, ~10-15 tasks; in-scope + exceptions as listed).

## 8. Execution and evidence protocol

Record-only procedure for the supervised 2.3.0 pilot. Every command/flag below matches the observed `pilot-opencode run --help` (pilot binary, observed 2026-11-17; verbatim transcript `docs/v2-migration/probes/early-4mw3/RUN16-RUN-HELP.txt`; relevant excerpt: `run [flags] [<message...>]` with `--agent`, `--model provider/model#variant`, `--format default|json`, `--title`, `--session/-s`, `--continue/-c`, `--fork`, `--auto`, `--archived`, `--thinking`, `--file/-f`, `--worktree/-w`, global `--server`; **no cwd/dir flag**) or a cited repo record. Anything else is marked OPEN QUESTION. No invented thresholds, no model pins.

### 8.1 Preconditions (all verified before the first run)

1. **2.3.0 root:** `/Users/ryan/opencode/dispatch-pilot-v230/` (host `opencode v2.3.0`, AFT 0.65.0, Magic 0.49.56, `@opencode/plugin` 2.3.0 — `.tgo/dispatch-2da/progress.md`). Old 2.0.27 root (`dispatch-pilot`, port 49375) stays untouched.
2. **Frozen dist:** adapter imports the frozen copy `deps/dispatch-dist/` (42 files, `diff -r dist/v2` IDENTICAL, sha256 manifest in `.tgo/dispatch-ea2/progress.md` Freeze section); no `opencode/dispatch/dist` references remain in the adapter. The adapter now binds the four service registries (delegation, beads, council, grants) and persists combined snapshots to `data/dispatch-state.json` (`.tgo/dispatch-c1b/progress.md`). Re-confirm unchanged (spot-check `diff -r` / manifest) before the first run; rebuilds are out of pilot scope.
3. **Service on 49376:** `config/service.json` port 49376 (`.tgo/dispatch-ea2/progress.md` §Verification.2); 49376 verified free before start.
4. **Model selection:** `--model provider/model[#variant]` (help-text spelling). No config `model` key exists anywhere (verified, `.tgo/dispatch-2da/progress.md` lines 43/85/107); agents inherit the session model and carry no pins (`src/v2/agents.ts`, F7-MP-10). Record the exact `--model` value chosen per task in its evidence (item 5 below). Recorded availability (pilot env, updated 2026-11-17 RUN17): the 2026-11-17 re-auth (`auth list` = `OpenCode Go stored`) restored `opencode-go/glm-5.3-flash` — RUN17 route probe `OK`, all RUN17 legs ran on this SKU with no fallback and no 429; the prior `provider.no-route` record for all `opencode-go/*` was pre-reauth and is superseded. Free-tier caveat (historical): `opencode/glm-5.3-flash-free` routed for the binding proof but 429s were recorded in-window (RUN16/RUN16B) — see `docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN16-230-REPROBE.md` §0/Leg C4 and `.tgo/dispatch-c1b/progress.md` §2; no free-tier session ran in RUN17. No model is pinned by this runbook — OPEN QUESTION for user selection per task.
5. **cwd is the pilot workspace:** `run` has NO cwd flag (observed `--help`), so the launching shell sets it: `cd /Users/ryan/opencode/dispatch-pilot-v230/workspace/` (after `source pilot-env.sh`; OPEN QUESTION: confirm `pilot-env.sh` does not cd elsewhere — set cwd explicitly in the launching shell regardless). All task work stays under this root (§3 exclusive-ownership lane).
6. **Ledger location note:** the pilot-ledger scaffold is relocated to the v230 workspace (`dispatch-pilot-v230/workspace/pilot-ledger/`, `cp -R` including `.git`; verified 2026-11-17: initial commit `b42136f`, `git status` clean, `bun test` 1 pass on the copied `node_modules`). The old copy under `dispatch-pilot/workspace/pilot-ledger/` is preserved untouched as evidence. No Beads init in either copy (first-run bootstrap stays pilot evidence per §8.8 T1).
7. **Pilot toolchain PATH (dispatch-jse):** `bd` (`/Users/ryan/.local/bin`), `bun` (`/Users/ryan/.bun/bin`), `dolt` (`/opt/homebrew/bin`); the sourced env (`pilot-env.sh`) sets a fixed `PATH` (env wrapper update, pilot-only — no global config edits). Verify in the sourced env before the first run: `which bd`, `which bun`, `which dolt` resolve; do not start the service until they do.

### 8.2 Launch (managed service; exact observed commands)

All host commands run as `source /Users/ryan/opencode/dispatch-pilot-v230/pilot-env.sh && pilot-opencode ...` from the workspace cwd (§8.1.5). No installs, no auth changes (sign-in stays a user-run interactive step per §2.5).

1. `pilot-opencode service start` → `EXIT:0`; `pilot-opencode service status` → `http://127.0.0.1:49376`.
2. Load poll: `pilot-opencode api plugin.list` — first poll MAY return `{"data":[]}` (startup race, observed twice); re-poll ~5s until loaded. Expect 97 total (94 builtin + `dispatch`/`aft-opencode`/`opencode-magic-context` local), all `active`, 0 failed. Dispatch entry shows `features.server:true`.
3. `pilot-opencode debug agents` → 16 agents: `dispatcher` primary (+ `default_agent: dispatcher`), `writer`/`seeker`/`expert` subagents, `build` absent (disabled gate, finding #1), native `plan` untouched.
4. Headless run (one per task, §8.8): `pilot-opencode run --agent dispatcher --model <provider/model> --format json --title <task-id> [--archived] "<prompt>"`. `--archived` keeps scripted runs out of session lists (help text: "useful for scripted or CI runs") — recommended. `--server http://127.0.0.1:49376` (§2.6 pattern) only if the client does not pick up the managed service; default is the managed service. `--session/-s` and `--continue/-c` ONLY to resume a RECORDED same-parent session after an interruption — cross-parent continuation is REJECTED (EVIDENCE.md U02: RUN7A:43/RUN7B:37, `is not a child of the current session`); never reuse session IDs across tasks.
5. Teardown: `pilot-opencode service stop` → `EXIT:0`; `service status` → `stopped`; verify 49376 closed (`lsof -nP -iTCP:49376 -sTCP:LISTEN` empty). Proper mechanism only, no raw kill (§2 drill record; ea2 "proper mechanism, no raw kill").

### 8.3 Delegation flow (dispatcher → seat → report → explicit completion)

Per 901a2fb `src/v2/tools.ts` + `src/v2/plugin.ts` (six tools `delegate/status/complete/approve/bead/review`; effective ids `dispatch_<name>`):

Prerequisite: the pilot env must already be authenticated to a routable provider — all `opencode-go/*` SKUs returned `provider.no-route` and the free tier 429s, so a Go re-auth (or funded provider) is required before pilot runs (RUN16 §0/Leg D, RUN16B Legs 1–3); without it every lifecycle leg blocks before agent behavior.

1. The `run` prompt instructs the dispatcher; the dispatcher calls `dispatch_delegate` with a validated envelope (bad envelopes refuse as content: `DELEG-BAD-ENVELOPE`, `DELEG-BAD-SEAT`, `DELEG-UNBOUND`). `dispatch_delegate` requires every envelope field: `omissions` may be an empty array but must be present — RUN16B's first attempt was rejected verbatim (`Invalid arguments for tool "dispatch_delegate": - omissions: Missing key`) without it. On success it receives `delegationId` + `promptPrefix` (`DISPATCH-DELEGATION <id>`).
2. The dispatcher calls the native `subagent` tool (always background) with `agent` = `writer`|`seeker`|`expert` (dispatcher config allows `subagent` ONLY to these three; `src/v2/agents.ts`) and the token at the PROMPT START.
3. The plugin before-hook enforces seat identity fail-closed (`enforceSubagentIdentity`): missing/invalid/seat-mismatched token THROWS `DELEG-NO-IDENTITY`; token bound to a different parent session THROWS `DELEG-PARENT-MISMATCH`; token in a terminal state THROWS `DELEG-TERMINAL` — only pending/active tokens launch. A valid token links the parent session (`delegation.before.linked`). Non-seat agents are logged (`subagent.unseated`) and allowed.
4. Host background events drive the lifecycle: `session.created` links the child (`delegation.created.linked`; oldest pending intent per parent+seat); status/idle/execution events record ROUNDS (`delegation.child.round`) or crashes (`delegation.child.crashed` on failed/interrupted). The after-hook links child ids best-effort (`delegation.after.linked`; `session.created` is authoritative).
5. `dispatch_status` (read-only for every seat) reports state/seat/parent/child/rounds plus the ADVISORY outcome (`lastOutcome`). `dispatch_complete` is the ONLY path to completion (dispatcher-only; pending/active → completed; terminal/unknown refuse as `completed:false`). Completion is explicit because 2.3.0 exposes no final-round plugin signal and `Session.Info.outcome` PERSISTS across rounds — inferring completion from it would end a multi-round child on round 1 (`plugin.ts` `handleHostSessionEvent` comment, verbatim logic).

### 8.4 Approval flow (`dispatch_approve`, dispatcher-only, gates the writer)

1. Before any mutation the dispatcher calls `dispatch_approve` with `action` + `resources` (`input.issuedBy` is IGNORED — identity is forced to dispatcher; non-dispatcher callers throw `DISPATCH-CALLER-DENIED` at the before-hook and refuse as content in the handler). The approval is stored under the NORMALIZED action (`normalizeAction`: write/patch aliases → `edit`).
2. The writer's subsequent edit fires `permission.evaluate` → `evaluateAuthority` (`src/v2/authority-gate.ts`): out-of-scope → deny `G3-SCOPE-BLOCK`; protected path → deny `G3-PROTECTED-FLOOR`; gated action (`edit` is the sole `GATED_ACTIONS` member) without a live approval → deny `G3-NO-APPROVAL`; matching single-use path-bound approval → allow. Shell is separately policy-gated per seat (`G3-SHELL-DENY-UNKNOWN-SEAT` default-deny).
3. `--auto` rule (help text: "Auto-approve permissions that are not explicitly denied"): `--auto` NEVER overrides a deny. Use `--auto` ONLY after verifying the config deny floor is in effect (agents.ts `SEAT_PERMISSIONS`: dispatcher denies `edit *` + `shell *`; writer denies nested `subagent`; seeker/expert deny `edit *` + `subagent *`; plus the plugin `G3-PROTECTED-FLOOR`/`G3-SCOPE-BLOCK` gates). Deny rules stay final. OPEN QUESTION (untested — do not state as fact): the `--auto` + `dispatch_approve` interaction under the live host has not been exercised; first `--auto` run is evidence, not precedent.
4. **Pre-approval rule (pilot finding T2, dispatch-jse):** enumerate every path the writer will touch — including tests and new files — before the writer starts; issue one single-use approval per path (or a resource set that matches them). Approvals are single-use: each approval is consumed by the first matching edit, so a consumed approval does not cover a second file even inside the same approved scope (T2: both rounds consumed the approval on `src/index.ts`, leaving `tests/record.test.ts` uncovered). An unapproved path denies fail-closed (`G3-NO-APPROVAL`). Issue approvals before the writer starts.

### 8.5 Per-task evidence template (record after EVERY run)

1. Task id (T1–T11 per §8.8) + one-line intent.
2. Full prompt text sent to `run`.
3. Model (`--model` value as run).
4. Parent session id (from run JSON output); run title.
5. Delegation id(s) + seat(s) + `promptPrefix` returned.
6. Child session id(s) (after-hook link or `session.created` link).
7. Rounds (`delegation.child.round` count) + advisory outcome (`dispatch_status` `outcome`).
8. Approvals issued (`dispatch_approve` records: action/resources) + gate decisions (`permission.evaluate` allow/deny lines).
9. Refusals (content refusals + `tool.execute.before.deny` lines with reason codes).
10. Artifacts produced (paths under the workspace; ledger lines appended).
11. Review verdict (`dispatch_review`: trigger decision + recorded run, `council.trigger`/`council.recorded` lines).
12. Metrics 1–7 readings (§8.6) for this task.
13. Deviations from this protocol (with reason; exceptions recorded, never passes).

### 8.6 Metric capture (adapter decision log; record-only, never gating)

Source: `<pilot-root>/tmp/dispatch-pilot.jsonl` (`logDir` per `config/opencode.json`; filename per ea2 tools-proof evidence) plus the run JSON transcript (tool content refusals live in the transcript, NOT the decision log). Recorded-vs-missing per §4; NOTHING measured gates anything (F13-VH-12; F13-VH-06/07: the §4 item-8 F7 falsifier counters and item-2 BQ4 resume-hit-rate counters are record-only and NEVER gate pilot exit).

| §4 metric | Log line(s) → meaning |
|---|---|
| 1. Refusals | `tool.execute.before.deny` (reasons `G3-SCOPE-BLOCK`, `DISPATCH-CALLER-DENIED`, `DELEG-NO-IDENTITY`, `DELEG-TERMINAL`, `DELEG-PARENT-MISMATCH`) + `permission.evaluate` deny effects (`G3-NO-APPROVAL`, `G3-PROTECTED-FLOOR`); content refusals (`refused:true`, `registered:false`, `approved:false`, `allowed:false`, `completed:false`) captured from the run transcript. |
| 2. Resume | `delegation.resume` (`canResume` verdict); BQ4 hit-rate counters tallied from it, record-only. |
| 3. Compaction contests | OPEN QUESTION — no compaction log kind exists in the 901a2fb surface; capture host-transcript disclosures if any, otherwise record MISSING honestly. |
| 4. Verifier fails | `council.recorded` (verdict `block`) + `council.trigger`; supporting `memory.admission` contract lines. |
| 5. Unavailability | `delegation.child.crashed` (failed/interrupted outcomes) + `retrieval.fallback` tier failures; model legs per F7 (backup fresh session with notice / park), record-only. |
| 6. Web-fallback | `retrieval.fallback` (tier + `next`), `retrieval.exhaustion`, `retrieval.paid`, `context.posture` (Magic availability posture). |
| 7. Repeat-call canary | OPEN QUESTION — no dedicated kind; detect by repeated identical tool calls across `tool.execute.before.seen` lines + transcript. |

### 8.7 Failure / cancel / teardown (stop recorded scope only; ledgers preserved)

1. Cancel a runaway run/task: stop ONLY the recorded session/process (the parent session id in the task evidence). Per-session cancel CLI spelling is OPEN QUESTION — the plugin bridges `interrupt`/`remove` at the host-API level but no CLI spelling was observed; do NOT invent one. Full halt path (observed): `pilot-opencode service stop` + port-closed verify (§8.2.5). No raw kill (recorded-PID-only constraint, §2).
2. Preserve before any recovery: session ledgers, `tmp/dispatch-pilot.jsonl`, task/lineage identities, spend/bars/budgets, approvals, side-effect records, Magic writes/history (§5 ledger-preservation rule). Capture first, restore second.
3. Rollback = user's explicit flip to harness-only operation (stops supervised operation; never a restore of older state). Revocation = revoke live pilot-scoped Dispatch grants + native saved permissions/session rules; dir removal alone is NOT revocation. Re-entry BLOCKED until the failing scenario reproduces green AND F13 evidence is refreshed (§5; rollback/re-entry consume no review budget).

### 8.8 Task sequence (13 backlog items → 11 runs, one task per run)

Backlog source: `pilot-ledger/README.md` Backlog (13 ordered items). Grouping keeps tests/docs with their features where sensible; suite-floor item closes last. Evidence (§8.5) after EACH run before the next launch.

| Run | Backlog item(s) | Note |
|---|---|---|
| T1 | — (first-run bootstrap) | Env verify (§8.2.1–3) + Beads bootstrap in the project (README: "first-run bootstrap is pilot evidence"); record model; TUI agent-selector check (finding #1 pattern: `dispatcher` default visible, `build` absent). |
| T2 | 1. `record` | Approval-gated mutation from the start (item 8 policy applies to every `record`). |
| T3 | 2. `list` (+ `--seat`) | Read-only seat path; exercises `dispatch_status` read-only alongside. |
| T4 | 3. `verify` | Hash-chain check; first `dispatch_review` verdict opportunity. |
| T5 | 4. CLI wiring | `--help` matches README claim (pre-check for T8 docs item). |
| T6 | 8. Approval gate | `record` without approval → nonzero + no write; with approval → writes (test-proven gate legs). |
| T7 | 12. Shared helper refactor | No duplicated parse/serialize; suite green after split. |
| T8 | 10. hash note + 11. usage docs | Research + docs grouped; README usage MUST match actual `--help`. |
| T9 | 5. Round-trip test | record → list → verify end to end on a temp log. |
| T10 | 6. malformed leg + 7. tamper leg | Three tamper shapes (edited/reordered/dropped) + corrupt-line policy. |
| T11 | 13. empty/missing + 9. suite floor | Documented exit messages; `bun test` ≥ 15 passing, 0 failing. |

In-scope deferred legs (§6 settlement) attach where they naturally fit: full-294 strings as exercised across T2–T7 prompts; statusline/TUI visibility at T1 (+ every `--format json` vs TUI comparison noted as evidence); G5/G7 residuals wherever worktree/permission/nested legs surface. OPEN (no natural ledger fit — user assigns): G6 Go catalog leg (ledger is TS/bun), G8 search chain + quotas, live multimodal ≥1 image. Exceptions stand (Copilot-backed G6, G10–G14 live gates, paid lanes).

### 8.9 Exit (pointer — no new gate)

Exit stays §6 verbatim: "pilot evidence accepted" = user sign-off over the §8.5 per-task evidence PLUS the objective floor (§4 items 1–7, zero unexplained rollbacks, strings behaving as signed-off). No sign-off without explicit user approval — exit without it is BLOCKED even when the floor holds. This protocol adds no threshold, changes no gate, and waives nothing.
