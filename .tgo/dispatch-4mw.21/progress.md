# Progress — dispatch-4mw.21 Phase 6 pilot entry (setup/record-only)

## Objective

Phase-6 entry per the spec: record the user's 2026-10-13 pilot-entry
approval, verify the entry checklist, and prepare the pilot's first setup
item record-only. Ticket dispatch-4mw.21 (claimed, in_progress).
No production touched; pilot NOT run.

## Touch set

- docs/DECISIONS.md (+1 row 2026-10-13: pilot-entry approval; Phase-5
  exit gate's remaining condition = SATISFIED; protocol armed)
- docs/v2-migration/EVIDENCE.md (+E53: approval + checklist status)
- .tgo/dispatch-4mw.21/progress.md (this file)

## Decisions

- Entry checklist per F13-VH-04/VH-11: (1) strings sign-off DONE
  2026-10-13 (E52, STRINGS.md 294 entries, RUN15A 8/8 MATCH); (2) G2a
  exact-build rerun DONE per RUN14A (E49); (3) macOS-matrix S-suite DONE
  inside the 1215 run. All three legs hold at ONE checkpoint.
- Protocol armed per F13-VH-08: rollback flip to harness-only + grant
  revocation + ledger preservation + reproduced-green re-entry.
- PLAN §8 numbering note: the supervised pilot = Phase-5 row ("Approved
  pilot in isolated V2 installation ... watched real tasks"); Phase-6 row
  = production cutover ("Separately approved repeat of verified
  conversion/retirement; ..."). First setup item prepared = the
  separately-approved conversion/retirement repeat: requires its OWN
  explicit authorization (NOT yet obtained — BLOCKS execution); the
  repeat uses a fresh Dispatcher session, source-linked historical
  context, no auto-copied session IDs or credentials, pilot Beads
  identity preserved. Recorded only; nothing executed.

## Blockers

- None for setup. Execution blockers (by design): separate cutover
  approval pending; Horowitz review + phase commit precede pilot work.

## Status

Records appended; checklist verified; first setup item prepared
record-only. Suite 1215/0 pass; typecheck clean (2026-10-14).
No commits, no pushes, no production state touched.

## 2026-10-14 pilot-runbook review fixes (committed da5ed26)
- Objective: apply 3 findings to PILOT-RUNBOOK.md; commit locally, no push.
- Touch set: docs/v2-migration/PILOT-RUNBOOK.md (new, 85 insertions); this file.
- Decisions: exit floor scoped to §4 items 1-7 per F13-VH-05, item-8/BQ4 NEVER gate per VH-06/07; RUN9A §§5,7,8.7 / RUN11A §6 + EARLY-RESULTS:17 / RUN15A §§3,8 pointers; PLAN:367-368 exact quote, dropped "blindly"; whitespace fix :31 for clean check.
- Blockers: none. Status: committed da5ed26; bd note appended; Horowitz READY.

## 2026-10-14 pilot project scaffold (candidate #1, user-selected)
- Objective: scaffold Pilot ledger CLI + task backlog per spec; record-only docs.
- Touch set: pilot workspace `pilot-ledger/` (own repo, commit b42136f); docs/v2-migration/PILOT-RUNBOOK.md §7 (+9 selection record); this file.
- Decisions: minimal scaffold only (TS src entry, 1 placeholder test green, README brief + acceptance + 13-task backlog across feature/test/docs/research/refactor); no beads init in project (first-run bootstrap = pilot evidence); bun 1.3.14 + TS 5.9.3 installed.
- Blockers: none. Status: scaffold committed in its own repo (local); dispatch-repo docs commit pending; window length + deferred-leg scoping stay OPEN.

## 2026-10-14 pilot install (dispatch-4mw.21; user-authorized 2026-10-13, Copilot-login exception)

- Objective: execute PILOT-RUNBOOK §2 install steps into the isolated root.
- Touch set: `/Users/ryan/opencode/dispatch-pilot/` (new; ONLY writes outside
  the repo) + `dist/` rebuild in-repo (no commit); PILOT-RUNBOOK §2 + §7.
- Decisions (resolved OPEN QUESTIONS):
  - Host install cmd: `curl` the 4 pinned tarballs from registry.npmjs.org
    into `pilot/artifacts/` (platform tarball direct, no CLI-wrapper
    postinstall — RUN1 pattern); SRI re-verified identical to EARLY-SCOPE §2
    (cli `0BAa…RATtA==`, plugin `TlK5…SyFyw==`, aft `HLk9…TkCA==`, magic
    `A0A2…ANs+Q==`); extract → `artifacts/cli-darwin-arm64-2.0.27/bin/opencode`
    (Mach-O arm64, 186,071,504 B); `--version` = `opencode v2.0.27`.
  - Isolated-scoping env keys (RUN2-G1 launch env, remapped to pilot root):
    HOME→home, XDG_CONFIG_HOME→config (+OPENCODE_CONFIG_DIR→config),
    XDG_DATA_HOME→data, XDG_CACHE_HOME→cache, XDG_STATE_HOME→state,
    TMPDIR→tmp, OPENCODE_DB→data/opencode.db,
    MAGIC_CONTEXT_STORAGE_DIR→data/magic-context, minimal PATH; cwd
    workspace; serve port 49375. `debug paths` all under pilot root — ZERO
    overlap with ~/.config|~/.local/share|~/.cache/opencode. Sourced via
    `pilot-env.sh`.
  - Plugin config spelling (local-path form, RUN4A/RUN14A pattern):
    `{"package": "<abs dir>"}` (+`options` for dispatch); stable id
    `dispatch` verified (adapter import: id `dispatch`, hasSetup true;
    descriptor errors []). Distributable = package dir
    `deps/dispatch-adapter/` (pilot-owned RUN14A-pattern wrapper; repo
    dist/v2 stays dependency-free by design). Build coupling: the pilot
    adapter imports the working-tree `/Users/ryan/opencode/dispatch/dist/v2/`
    (a local-build dependency; stable-copy consideration stands for the
    pilot's duration). AFT/Magic = DIR-form local
    paths into `deps/node_modules/…` (installed
    `--legacy-peer-deps --ignore-scripts`; the legacy flag accepts the
    RECORDED AFT peer skew `@opencode/plugin 2.0.11 vs host 2.0.27`,
    EARLY-SCOPE §2 — load re-verify stays a post-sign-in drill item).
  - Exa remote MCP: `mcp.servers.exa = {type remote,
    url https://mcp.exa.ai/mcp}` (URL = canonical endpoint candidate; no
    headers/keys recorded — no paid keys this run).
  - Build: `npm run build` (tsc) clean; `dist/v2/{plugin,server-package,
    task-registry}.js` verified by node import.
- USER STEP (do NOT run as agent — interactive): after sourcing
  `pilot-env.sh`: `pilot-opencode auth login` (OpenCode account ONLY),
  then `pilot-opencode auth list` to confirm. No Copilot login per
  exception below.
- RECORDED EXCEPTION (G6-catalogs, this run): GitHub Copilot login SKIPPED
  per user authorization 2026-10-13 — Copilot-backed catalog legs stay
  uncovered; NOT a pass.
- Pre-first-task drill (PREPARED, not run — sign-in blocks it):
  1. `PW=$(openssl rand -hex 16)` (transient; never recorded);
     `OPENCODE_SERVER_PASSWORD=$PW OPENCODE_PASSWORD=$PW pilot-opencode
     serve --hostname 127.0.0.1 --port 49375` (cwd workspace), record PID.
  2. Load poll (startup race per RUN4A §5: first `api plugin.list` ~5s
     returns `data:[]`; re-poll ~5s × 12 until non-empty): expect 88
     builtin + `dispatch` + `aft-opencode` + `opencode-magic-context`,
     all `active`.
  3. Gate health: trusted `GET /` → 200; `GET /api/session` basic-auth → 200.
  4. Teardown/revocation: stop recorded PID only (never global kill);
     verify 49375 closed; revoke pilot-scoped grants + native saved
     permissions; removing the pilot dir alone is NOT revocation
     (runbook §5).
- Blockers: user sign-in pending; serve launch + drill deferred to
  post-sign-in. Status: installed + prepared; no commits; no secrets recorded.

## 2026-10-14 pilot service-port fix (dispatch-4mw.21; auth-login collision)

- Incident: user ran (pilot env) `pilot-opencode auth login`; managed
  service tried the channel default and failed: `Managed service port
  49374 on 127.0.0.1 is already in use by another process. Configure
  another port with `opencode service set port <port>` and start the
  service again.` (pilot log also records cause: `ServeError: Failed
  to start server. Is port 49374 in use?`). Nothing killed.
- Holder of 49374 (read-only `lsof -nP -iTCP:49374`): `opencode` PID
  14755, user ryan, LISTEN on 127.0.0.1:49374, binary
  `.../dispatch-v2-lab-4mw3/artifacts/.../bin/opencode` — a non-pilot
  host, NOT the pilot (`service get` was `{}` so the default applied).
  49375 verified free (`lsof -nP -iTCP:49375 -sTCP:LISTEN` empty).
- Mechanism (`https://opencode.ai/v2/docs/cli/web/` Configure +
  Standalone): `service set port <port>` pins the managed background
  service's fixed port (changing a setting stops the service;
  `service start` applies it); `serve` runs the SAME server in the
  foreground. Same value allowed in config, never concurrently bound.
- Arrangement (consistent with approved pilot service port 49375):
  managed service owns 49375; the manual drill stays a foreground
  `serve --hostname 127.0.0.1 --port 49375` that MUST run only while
  `service status` = `stopped` (or use the managed service itself via
  `service start` + `--server http://127.0.0.1:49375`). Runbook §2
  items 2/6 updated accordingly.
- Applied (pilot root only):
  `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh &&
  pilot-opencode service set port 49375` → persisted to pilot
  `config/service.json = {"port": 49375}` (names/paths/ports only, no
  secrets); `opencode.json` untouched. Verified: `service get` =
  `{"port": 49375}`, `service get port` = `49375`, `service status`
  = `stopped`, `--version` = `opencode v2.0.27`.
- User retry (in the pilot env):
  `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && pilot-opencode auth login`
- Status: fixed locally; docs committed per runbook entry; bd note
  appended (or denial disclosed).

## 2026-10-14 pilot location-plugins fix (dispatch-4mw.21; auth-login ancestor leak)

- Incident: user ran (pilot env) `pilot-opencode auth login` from
  `/Users/ryan/opencode/tgo`; got `Location plugins did not finish
  activating` then `Failed`. Service was on approved 49375 (PID 86909
  pilot `serve --service`); 49374 still held by non-pilot lab host
  (nothing killed).
- Root cause (verified): `pilot-env.sh` redirects HOME/XDG_* but V2
  merges cwd-ancestor `.opencode` configs. `debug config` workspace =
  4 sources (pilot json + pilot dir + `/Users/ryan/.opencode/opencode.json`
  + dir) vs clean `/private/tmp/pilot-clean-test` = 2 (pilot only).
  Legacy ancestor (`plugin: ["trans-genderian-orchestra"]`,
  `@opencode-ai/plugin 1.18.12`) is ancestor of everything under
  `/Users/ryan/`; V2 loads it on V2 and fails verbatim:
  `Plugin must export a default definition with an id and an effect or
  setup function. (cause: SchemaError(Expected object at ["default"]))`.
  `plugin.list` pre-fix: 92 total, 3 kept `active`, TGO `failed`.
  No boundary var exists (global < project < `.opencode` dirs < inline;
  git root does not stop the walk). File-level `-ID` cannot match the
  ID-less failer; `-*` can.
- Fix (pilot root only; `/Users/ryan/.opencode` untouched):
  `pilot-env.sh` inline
  `OPENCODE_CONFIG_CONTENT='{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}'`;
  pilot `opencode.json` unchanged. Restart from workspace: stop →
  49375 free → start (new PID) → poll (E29 race) = 91 total,
  `dispatch`/`aft-opencode`/`opencode-magic-context` `active`,
  `failed` none; `auth list` exit 0 from workspace/clean/tgo.
  Logs still show the disabled TGO load warning per location boot;
  clean elimination = user renames/removes legacy dir (flagged, not ours).
- User retry (pilot env, workspace cwd):
  `source /Users/ryan/opencode/dispatch-pilot/pilot-env.sh && cd /Users/ryan/opencode/dispatch-pilot/workspace && pilot-opencode auth login`
- Status: fixed locally; runbook §2 + this file; bd note; docs commit
  locally, no push.

## 2026-10-14 legacy rename + post-sign-in drill (dispatch-4mw.21; EXECUTED — blocked at start)

- Objective: (a) user-authorized legacy rename; (b) runbook §2.6 drill in pilot env from workspace cwd.
- Touch set: `~/.opencode` → `~/.opencode.legacy` (outside repo, authorized); docs/v2-migration/PILOT-RUNBOOK.md (§2 drill entry); this file.
- Decisions:
  - Rename: `mv /Users/ryan/.opencode /Users/ryan/.opencode.legacy` — old path gone, new path present, 6 names intact (`.gitignore bin node_modules opencode.json package-lock.json package.json`); `~/.config/opencode` unaffected. Removes the discovered-legacy-config warning from future drill logs.
  - Drill pre-check: `service status` = running (`http://127.0.0.1:49375`); 49375 held by pilot-owned PID 88920 (`serve --service`, elapsed 03:35) — likely the user's auth-login service. Foreground `serve --hostname 127.0.0.1 --port 49375` (transient PW, never recorded) failed verbatim: `Error: Failed to start server. Is port 49375 in use?` (recorded PID 93627 exited; log `dispatch-pilot/tmp/drill-serve-20261014.log` holds only this error, no secrets). Load poll, gate health, teardown NOT run — nothing fabricated. Nothing killed (88920 untouched); teardown no-op.
- Blockers: drill rerun needs the user to stop the managed service first (or pick the runbook alternative — exercise the managed service itself). The §2 port arrangement (never concurrent; confirm `stopped` first) is CONFIRMED by this block.
- Status: rename done; drill recorded verbatim in runbook §2; bd note appended; docs commit locally, no push.

## 2026-10-14 post-sign-in drill rerun (dispatch-4mw.21; EXECUTED against running managed service)
- Objective: §2.6 drill vs running service (no new launch) + window/deferred-leg settlement + §2.6 as EXECUTED.
- Touch set: docs/v2-migration/PILOT-RUNBOOK.md (§2 drill entry + §6/§7 settlement); this file.
- Decisions:
  - Holder read-only: `88920 /Users/ryan/opencode/dispatch-pilot/artifacts/cli-darwin-arm64-2.0.27/bin/opencode serve --service`, LISTEN on 49375; not raw-killed.
  - Load poll: first `api plugin.list` `data:[]`, re-polls 91 total (88 builtin + dispatch/aft-opencode/opencode-magic-context), all active, zero failed.
  - Gate health: `GET /` → 200; `GET /api/session` unauthenticated → 401 (auth enforced); trusted `api session.list` exit 0 (`data:[]`). Basic-auth 200 NOT run — password lives in the user's flow, not recoverable without credential stores; no secrets recorded.
  - Teardown via `pilot-opencode service stop` → `stopped`; 49375 closed (lsof empty, ps 88920 gone, curl 000/exit 7). Revocation/teardown path VALIDATED.
  - Settlement per user 2026-10-14 approval: window two weeks / ~10-15 tasks; in-scope (G6 Go catalog; G8 search chain + quotas; full-294 strings as exercised; live multimodal ≥1 image; statusline/TUI visibility; G5/G7 residuals); exceptions (Copilot-backed G6 legs; G10-G14 live gates; paid lanes).
- Blockers: none. Status: recorded; docs commit locally, no push.

## 2026-10-15 legacy restore (dispatch-4mw.21; PATH breakage fix)

## Objective

Restore the user's opencode CLI: the 2026-10-14 pilot-era rename
(`~/.opencode` → `~/.opencode.legacy`) broke the shell PATH (`.zshrc`
line 12 exports `/Users/ryan/.opencode/bin`; `which -a opencode`
resolved to nothing). Single home-dir move; no .zshrc edits; no
service starts or stops.

## Touch set

- `/Users/ryan/.opencode.legacy` → `/Users/ryan/.opencode` (outside
  repo; `mv`, same filesystem — content untouched)
- docs/v2-migration/PILOT-RUNBOOK.md (rename entry: RESTORED
  2026-10-15 record)
- .tgo/dispatch-4mw.21/progress.md (this file)

## Decisions

- Restore: `mv` done; old path gone, new path present, 6 top-level
  names intact (`.gitignore bin node_modules opencode.json
  package-lock.json package.json`); binary
  `bin/opencode` present (138M, dated 2026-09-27).
- Verify: `~/.opencode/bin/opencode --version` = `1.18.33`;
  fresh-shell `zsh -lc 'which opencode'` =
  `/Users/ryan/.opencode/bin/opencode`; `~/.config/opencode`
  untouched (names: `.gitignore agent AGENTS.md fcm-plugin
  node_modules opencode.json opencode.jsonc opencode.jsonc.bk
  package-lock.json package.json skills tui-preferences.jsonc
  tui.json tui.jsonc`).
- Pilot sanity (read-only, no service changes): `debug config` from
  pilot workspace = 4 sources + inline (pilot `opencode.json` + pilot
  dir + `/Users/ryan/.opencode/opencode.json` + dir + inline);
  guard line still in `pilot-env.sh` line 18:
  `OPENCODE_CONFIG_CONTENT='{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}'`.
  The guard remains the actual pilot fix (verified working with the
  directory present); the benign log warning returns and is accepted.

## Blockers

- None. No push (local commit only).

## Status

Restored + verified; docs committed locally, no push; bd note appended.

## 2026-11-17 first supervised pilot tasks T1+T2 (dispatch-4mw.21, 2.3.0 pilot)

- Objective: run §8.8 T1 (env + bootstrap) and T2 (backlog item 1 `record`) through the Dispatch dispatcher; real work, evidence only.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t1/`, `tmp/run-t2/` transcripts) + pilot-ledger workspace (writer artifacts) + repo `docs/v2-migration/pilot-runs/T1.md`, `T2.md` (new) + this file. No repo source edits; no adapter edits; no main-repo commits.
- Env: host 2.3.0, AFT 0.65.0, Magic 0.49.56, adapter 0.1.0; frozen dist 42 files `diff -r` IDENTICAL; `plugin.list` 97 total / 0 failed; `debug agents` 16 (dispatcher default, writer/seeker/expert, build absent, plan present); deny floor re-confirmed. Model `opencode-go/muse-spark-1.3-contributor` routed OK on probe (`ses_e18d5c6fbffe1nYKZFXT75PKg6` → OK); both runs on it, no `--auto`, no 429.
- T1 (parent `ses_e18d56018ffedKNhhSxiNOHQpX`, D-T1-001 writer `ses_e18d4fabdffelzblp9mji6CPfY`, rounds 1 succeeded → completed; A1 edit for `.beads/*`): bootstrap OPEN — `bd` absent from pilot PATH (`which bd` exit 1), writer skipped `bd init` and hand-created `.beads/config.yaml` + empty-schema `beads.db` (operator-verified zero-schema stub, NOT a tracker). TUI check OPEN with exact user command (hands-off). Evidence `docs/v2-migration/pilot-runs/T1.md`.
- T2 (parent `ses_e18d1c9adffeDWTlHTaV2nXSsK`; writer DLG-T2-WRITER-01 `ses_e18d14775ffebMMRvN5d1oFkjV` rounds 2, left active; expert DLG-T2-EXPERT-01 `ses_e18cf5b4affe16RSQoX2uOziD7` completed BLOCK): `src/index.ts` implements `record` + genesis + SHA-256 chain (operator-verified: /tmp log 2 lines seq 1..2 chained, hashes recompute; `bun test` 1/0, `tsc` clean) but `tests/record.test.ts` never created — single-use approvals A2/A3 consumed by `src/index.ts` edits (`G3-NO-APPROVAL` ×4) and writer `bun test` denied (`G3-SHELL-DENY-INTERPRETER` ×2). Expert BLOCK stands. NOT committed (M src/index.ts uncommitted in pilot-ledger). Evidence `docs/v2-migration/pilot-runs/T2.md`.
- Blockers: (1) no routable `bd` in pilot env → bootstrap OPEN; (2) approval single-use consumption + writer bun-interpreter deny → T2 test leg OPEN.
- Status: T1 evidence complete; T2 OPEN with exact blocker; service stopped, 49376 closed, logs/state/transcripts preserved (decision log 1200 lines).

- 2026-11-17 dispatch-jse: committed c8dbe82 (9 files, no push); dist rebuilt + frozen copy `diff -r` identical (42 files); reload proof 97/0 load, six tools, 16 agents, service stopped, 49376 closed.

## 2026-11-17 re-run T1b+T2b (dispatch-4mw.21, refreshed 2.3.0 pilot)

- Objective: re-run T1b (Beads bootstrap, `bd` now on PATH) and T2 (backlog item 1 `record`) through the dispatcher on the refreshed 2.3.0 pilot; real work, evidence only, never fabricate a PASS.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t1b/`, `tmp/run-t2b/` prompts+transcripts+texts) + pilot-ledger workspace (writer artifacts + its own commits) + repo `docs/v2-migration/pilot-runs/T1.md` (T1b appendix), `T2.md` (T2b appendix) + this file. No repo source edits; no adapter edits; no main-repo commits (T1.md/T2.md/progress.md edits left uncommitted).
- Env: `pilot-env.sh` sourced, cwd pilot-ledger; `which bd`/`bun`/`dolt` resolve (`bd` 1.1.2, `bun` 1.3.14); host 2.3.0, AFT 0.65.0, Magic 0.49.56; frozen dist `diff -r` IDENTICAL; service 49376 start EXIT 0 → `http://127.0.0.1:49376`; `plugin.list` 97 total / 0 failed (`dispatch` active); `debug agents` 16 (dispatcher default, writer/seeker/expert, build absent, plan present); deny floor re-confirmed (dispatcher edit/shell deny, writer subagent deny, seeker/expert edit+subagent deny; writer `broader-shell` allows `bun test` + `bunx tsc --noEmit`, `bd init`). Model `opencode-go/muse-spark-1.3-contributor` both runs, no `--auto`, no 429.
- T1b (parent `ses_e18a3604fffeOcEH2OvXddHZ4h`, D-T1B-001 writer `ses_e18a32157ffeqg8loymdNi9N96`, rounds 2 succeeded → completed; A4 `.beads/beads.db`, A5 `.beads/config.yaml`, A6 `.gitignore`, A7 `README.md` before writer, A8 removal `[".beads/beads.db", ".beads/config.yaml"]` scope `.beads/**` after stub block): PASS. Writer round 1 reported the stub block verbatim (`bd init` → `Found existing database ... Aborting. [exit code: 1]`); dispatcher issued A8 and retried the SAME child once; round 2 `bd init` created the Dolt backend (`bd status` zero issues, `embeddeddolt/pilot_ledger`). Gates: shell allow ×10, 1× `G3-SHELL-DENY-REDIRECT`, zero edit calls (shell-built, approvals unconsumed but pre-issued), zero `G3-NO-APPROVAL`. `bd init` auto-committed `aed3099` in pilot-ledger (17 files incl. `AGENTS.md`/`CLAUDE.md`/`.agents`/`.claude`/`.codex` side effects via shell) — recorded as tool behavior. Evidence `T1.md` T1b appendix + `tmp/run-t1b/`.
- T2b (parent `ses_e189f5b02ffe0hrr0Mc12xdJHY`; writer D-T2B-WRITER-01 `ses_e189f0a3dffeBwp1QIiLPfL2qf` rounds 1 succeeded → completed; expert D-T2B-EXPERT-01 `ses_e189dee4affe2mHwGSmt941cU7` rounds 1 succeeded → completed; A9 `src/index.ts`, A10 `tests/record.test.ts` separate single-use before writer): PASS. Writer added `tests/record.test.ts`, kept `record` impl, `bun test` → `2 pass, 0 fail, 10 expect() calls`, `bunx tsc --noEmit` clean, reported diff verbatim. Expert fresh read-only review verdict PASS verbatim (notes its own compound `git diff` line denied `G3-SHELL-DENY-UNCLASSIFIABLE`, zero edits). Gates: `edit allow G3-APPROVED` ×1, `shell allow` ×3, 1× expert `G3-SHELL-DENY-UNCLASSIFIABLE`; zero `G3-NO-APPROVAL`, zero interpreter denies (T2 blockers fixed). Operator verification: files read match, `bun test` 2/0, `tsc` exit 0, `/tmp/t2b-verify/ledger.jsonl` 2 lines seq 1..2 chained genesis + SHA-256 recompute all True. Committed in pilot-ledger own repo `9100f17` (2 files, 57 insertions; `.pilot-smoke.txt` untouched). Evidence `T2.md` T2b appendix + `tmp/run-t2b/`.
- Blockers: none open. Prior blockers closed: (1) `bd` PATH fixed → bootstrap PASS; (2) separate approvals + writer `bun`/`bunx` allowance → test leg PASS.
- Status: T1b PASS, T2b PASS with file+test+commit evidence; service stopped, 49376 closed (`lsof` exit 1), logs/state/transcripts preserved (decision log 1555 lines). Exit gate met.

## 2026-11-17 pilot tasks T3+T4 (dispatch-4mw.21, 2.3.0 pilot)

- Objective: run §8.8 T3 (backlog item 2 `list` + `--seat`) and T4 (backlog item 3 `verify` hash chain) through the Dispatch dispatcher; real work, evidence only, never fabricate a PASS.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t3/`, `tmp/run-t4/` prompts+transcripts+texts) + pilot-ledger workspace (writer artifacts + its own commits `77fb8bc`, `a2bee15`) + repo `docs/v2-migration/pilot-runs/T3.md`, `T4.md` (new) + this file. No repo source edits; no adapter edits; no main-repo commits (T3.md/T4.md/progress.md edits left uncommitted).
- Env: `pilot-env.sh` sourced, cwd pilot-ledger; `which bd`/`bun`/`dolt` resolve (`bd` 1.1.2, `bun` 1.3.14, `dolt` 2.1.0); host 2.3.0, AFT 0.65.0, Magic 0.49.56; frozen dist `diff -r` IDENTICAL; service 49376 start EXIT 0 → `http://127.0.0.1:49376`; `plugin.list` 97 total / 0 failed (`dispatch` active, `features.server:true`); `debug agents` 16 (dispatcher + writer/seeker/expert, build absent, plan present). Model `opencode-go/muse-spark-1.3-contributor` both runs, no `--auto`, no 429.
- T3 (parent `ses_e18993a52ffeXOkUYFK7vIkT9U`, title `T3-list`; writer D-T3-WRITER-01 `ses_e1898f957ffesrsiQNmR31LXfL` rounds 1 succeeded → completed; expert D-T3-EXPERT-01 `ses_e1897f4aeffei4drLZxpnFpCON` rounds 1 succeeded → completed; A11 `src/index.ts`, A12 `tests/list.test.ts` separate single-use before writer): PASS. Writer added `list()` + `list` CLI branch (`--file`/`--seat`), `tests/list.test.ts` (mixed-seat 4-entry log: writer filter → 2 rows, unfiltered → 4, CLI subprocess exit 0 writer-only); `bun test` → `5 pass, 0 fail, 24 expect() calls, 3 files`, `bunx tsc --noEmit` clean, diff reported verbatim. Expert fresh read-only review verdict PASS verbatim (zero edits). Gates: `edit allow G3-APPROVED` ×2, `shell allow` ×3, 1× `G3-SHELL-DENY-OPTION` (recovered writer-side); zero `G3-NO-APPROVAL`, zero interpreter denies. Operator verification: diff/test read match, `bun test` 5/0, `tsc` exit 0, `/tmp/t3-verify/ledger.jsonl` mixed-seat demo `list --seat writer` → writer rows only exit 0, unfiltered → all 4 exit 0. Committed in pilot-ledger own repo `77fb8bc` (2 files, 94 insertions; `.pilot-smoke.txt` untouched). Evidence `T3.md` + `tmp/run-t3/`.
- T4 (parent `ses_e18964175ffeN4p6e7eSNLpbxW`, title `T4-verify`; writer D-T4-WRITER-01 `ses_e1895f20effeQ5toe6qbaEqE0E` rounds 1 succeeded → completed; expert D-T4-EXPERT-01 `ses_e18946df9ffeGX8sEmfJUktkEW` rounds 1 succeeded → completed; A13 `src/index.ts`, A14 `tests/verify.test.ts` separate single-use before writer): PASS. Writer added `verify()` + `VerifyResult` + `verify` CLI branch (missing file → line 1 exit 1; per-line JSON/field/seq/prevHash/SHA-256 checks; intact → `OK` exit 0; bad → `line N: <cause>` exit 1), `tests/verify.test.ts` (intact leg + line-2 tamper leg, both with CLI subprocess checks); `bun test` → `7 pass, 0 fail, 33 expect() calls, 4 files`, `bunx tsc --noEmit` clean, diffs reported verbatim. Expert fresh read-only review verdict PASS verbatim (traces intact path to `src/index.ts:109`, tamper path to `:105`; zero edits). Gates: `edit allow G3-APPROVED` ×2, `shell allow` ×4, 1× `G3-SHELL-DENY-REDIRECT` (recovered writer-side); zero `G3-NO-APPROVAL`. Operator verification: diffs read match, `bun test` 7/0, `tsc` exit 0, `/tmp/t4-verify/intact.jsonl` → stdout `OK` exit 0, line-2-tampered copy → stderr `line 2: hash mismatch` exit 1. Committed in pilot-ledger own repo `a2bee15` (2 files, 136 insertions; `.pilot-smoke.txt` untouched). Evidence `T4.md` + `tmp/run-t4/`.
- Blockers: none open.
- Status: T3 PASS, T4 PASS with file+test+commit evidence; service stopped, 49376 closed (`lsof` exit 1), logs/state/transcripts preserved (decision log 1862 lines). Exit gate met.

## 2026-11-17 pilot tasks T5+T6 (dispatch-4mw.21, 2.3.0 pilot)

- Objective: run §8.8 T5 (backlog item 4 CLI wiring) and T6 (backlog item 8 approval gate) through the Dispatch dispatcher; real work, evidence only, never fabricate a PASS.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t5/`, `tmp/run-t6/` prompts+transcripts+texts) + pilot-ledger workspace (writer artifacts + its own commits `d146f15`, `da94663`) + repo `docs/v2-migration/pilot-runs/T5.md`, `T6.md` (new) + this file. No repo source edits; no adapter edits; no main-repo commits (T5.md/T6.md/progress.md edits left uncommitted).
- Env: `pilot-env.sh` sourced, cwd pilot-ledger; `which bd`/`bun`/`dolt` resolve (`bun` 1.3.14); host 2.3.0, AFT 0.65.0, Magic 0.49.56; frozen dist `diff -r` IDENTICAL (exit 0); service 49376 start EXIT 0 → `http://127.0.0.1:49376`; `plugin.list` 97 total / 0 failed (`dispatch` active, `features.server:true`); `debug agents` 16 (dispatcher default, writer/seeker/expert, build absent, plan present); dispatcher deny floor re-confirmed (edit deny + shell deny + subagent deny except writer/seeker/expert). Model `opencode-go/muse-spark-1.3-contributor` both runs, no `--auto`, no 429.
- T5 (parent `ses_e1890ce03ffeib46Iyzg1OH7ex`, title `T5-cli`; writer D-T5-WRITER-01 `ses_e18909625ffeIGRMm0ZcIpdYHO` rounds 2 succeeded → completed; expert D-T5-EXPERT-01 `ses_e188dc44bffePe4XkeUC6cxnlL` rounds 1 succeeded → completed; A15 `src/index.ts`, A16 `tests/cli.test.ts` separate single-use before writer, A17 `src/index.ts` reactive single-use for the round-2 tail fix): PASS. Writer added USAGE + `getFlagValue` + `--help`/record/unknown wiring (`--help` lists record/list/verify exit 0; unknown `unknown subcommand: <cmd>` + usage stderr exit 1; record branch `--file/--seat/--message` via `record()`), `tests/cli.test.ts` (help leg + unknown leg); round 1 `bun test` 8 pass 1 fail (unknown leg), round 2 `bun test` → `9 pass, 0 fail, 41 expect() calls, 5 files`, `bunx tsc --noEmit` clean. Expert fresh read-only review verdict PASS verbatim (zero edits). Gates: `edit allow G3-APPROVED` ×4, `edit deny G3-NO-APPROVAL` ×3 (single-use consumption, fail-closed until A17), `shell allow` ×9, 1× `G3-SHELL-DENY-REDIRECT`, 1× `tool.execute.before.deny DISPATCH-CALLER-DENIED` (writer attempted `dispatch_approve`). Operator verification: help lists three exit 0, unknown exit 1, `bun test` 9/0, `tsc` exit 0. Committed in pilot-ledger own repo `d146f15` (2 files, 90 insertions; `.pilot-smoke.txt` untouched). Evidence `T5.md` + `tmp/run-t5/`.
- T6 (parent `ses_e188c06baffe3wkjjXCD2JAq6l`, title `T6-gate`; writer D-T6-WRITER-01 `ses_e188b7fd2ffe1qFD5nWRUuSGEi` rounds 2 succeeded → completed; expert D-T6-EXPERT-01 `ses_e18890dd9ffeggjD8DP2nq7ycK` rounds 1 succeeded → completed; A18 `src/index.ts`, A19 `src/approval.ts`, A20 `tests/approval.test.ts` separate single-use before writer, A21 `src/index.ts` reactive single-use for the round-2 gate fix): PASS. Writer added `src/approval.ts` (`isApproved`: non-empty token), gated `record` on `--approval` BEFORE validation/write (missing → `record: --approval <token> is required` + usage stderr exit 1; present → `record()` writes), `tests/approval.test.ts` (no-approval nonzero + no file; with-approval exit 0 + 1 line); round 1 blocked (`G3-NO-APPROVAL` + tsc import error), round 2 `bun test` → `11 pass, 0 fail, 48 expect() calls, 6 files`, `bunx tsc --noEmit` clean. Expert fresh read-only review verdict PASS verbatim (zero edits). Gates: `edit allow G3-APPROVED` ×4, `edit deny G3-NO-APPROVAL` ×2 (consumption shape, fixed by A21), `shell allow` ×7, 2× `G3-SHELL-DENY-REDIRECT`, 1× `G3-SHELL-DENY-INTERPRETER` (expert window), 1× `DISPATCH-CALLER-DENIED` (writer attempted `dispatch_approve`). Operator verification: no-approval → exit 1 + no file (`/tmp/t6-verify/noauth.jsonl` absent), with-approval `--approval test-token` → exit 0 + 1 parseable line, `--help`/unknown T5 wiring intact, `bun test` 11/0, `tsc` exit 0. Committed in pilot-ledger own repo `da94663` (3 files, 58 insertions; `.pilot-smoke.txt` untouched). Evidence `T6.md` + `tmp/run-t6/`.
- Blockers: none open.
- Status: T5 PASS, T6 PASS with file+test+commit evidence; service stopped, 49376 closed (`lsof` exit 1), logs/state/transcripts preserved (decision log 2270 lines). Exit gate met.

## 2026-11-17 pilot tasks T7+T8 (dispatch-4mw.21, 2.3.0 pilot)

- Objective: run §8.8 T7 (backlog item 12 shared JSONL helper) and T8 (backlog items 10+11 hash note + usage docs) through the Dispatch dispatcher; real work, evidence only, never fabricate a PASS.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t7/`, `tmp/run-t8/` prompts+transcripts+texts incl. `t8b-*`, `t8c-*`) + pilot-ledger workspace (writer artifacts + its own commits `8d5791f`, `e6064ce`) + repo `docs/v2-migration/pilot-runs/T7.md`, `T8.md` (new) + this file. No repo source edits; no adapter edits; no main-repo commits (T7.md/T8.md/progress.md edits left uncommitted).
- Env: `pilot-env.sh` sourced, cwd pilot-ledger; `which bd`/`bun`/`dolt` resolve (`bun` 1.3.14); host 2.3.0, AFT 0.65.0, Magic 0.49.56; frozen dist `diff -r` IDENTICAL (exit 0); service 49376 start EXIT 0 → `http://127.0.0.1:49376`; `plugin.list` 97 total / 97 active / 0 failed (`dispatch` `features.server:true`); `debug agents` 16 (dispatcher primary + writer/seeker/expert, build absent, plan present). Model `opencode-go/muse-spark-1.3-contributor` all runs, no `--auto`, no 429.
- T7 (parent `ses_e18830847ffeAxZQFnzLzv8goh`, title `T7-helper`; writer D-T7-WRITER-01 `ses_e1882ca7cffe3dWrQvscF5v65V` rounds 2 succeeded → completed; expert D-T7-EXPERT-01 `ses_e1880ef6cffeiBcEiMfU20FGVT` rounds 1 succeeded → completed; A22 `src/index.ts`, A23 `src/io.ts`, A24 `tests/io.test.ts`, A25 `tests/record.test.ts`, A26 `tests/list.test.ts`, A27 `tests/verify.test.ts` separate single-use before writer, A28 `src/io.ts` reactive single-use for the round-2 single-newline fix): PASS. Writer created `src/io.ts` (`parseEntry`/`serializeEntry`/`splitLines`/`splitRawLines`/`parseEntries`), refactored `record`/`list`/`verify` + CLI output onto it (zero `JSON.parse`/`stringify` left in `src/index.ts`; existing tests untouched, zero diff), `tests/io.test.ts` (5 tests incl. shared-path record→list→verify→tamper leg); round 1 blocked (`G3-NO-APPROVAL` second `src/io.ts` edit), round 2 `bun test` → `16 pass, 0 fail, 60 expect() calls, 7 files`, `bunx tsc --noEmit` clean. Expert fresh read-only review verdict PASS verbatim (zero edits). Gates: `edit allow` ×4, `edit deny G3-NO-APPROVAL` ×1 (consumption shape, fixed by A28), `shell allow` ×7+, 2× `G3-SHELL-DENY-REDIRECT` + 1× `G3-SHELL-DENY-UNCLASSIFIABLE` + 1× `G3-SHELL-DENY-INTERPRETER` (expert window); zero `DISPATCH-CALLER-DENIED`. Operator verification: single-helper use confirmed by read+grep, `bun test` 16/0, `tsc` exit 0. Committed in pilot-ledger own repo `8d5791f` (3 files, 109 insertions, 17 deletions; `.pilot-smoke.txt` untouched). Evidence `T7.md` + `tmp/run-t7/`.
- T8 (three runs; T8 + T8b expert-BLOCK recorded, T8c PASS — BLOCKs stand, PASS comes from the new run): content `docs/hash-note.md` NEW (one-paragraph SHA-256-hex decision: `${seq}|${seat}|${message}|${prevHash}` + Node crypto hex, genesis 64 zeros, collision/no-deps/recomputability), `src/index.ts` USAGE widened (`--approval`, Options, Exit codes; behavior unchanged), `README.md` usage section with verbatim `--help` fence (operator-verified 673/673 bytes `MATCH: True`) + commands/flags/exit-codes prose + example session. T8 (parent `ses_e187e66c5ffeyzLZLOWx7hZZRs`; writer D-T8-WRITER-01 `ses_e187e28b2ffeZY7O8oZm9bLQSx` rounds 2 active-never-completed; expert D-T8-EXPERT-01 `ses_e187bb7fbffeaBBEV2fikUHr3R` rounds 1 completed; A29 README, A30 hash-note, A31 index pre-start, A32 hash-note reactive): expert BLOCK verbatim (content line-for-line confirmed, `I lack live --help plus live test proof`, rerun requested). Gates: 3× `G3-SHELL-DENY-INTERPRETER` (writer `bun` shapes), 1× `DISPATCH-CALLER-DENIED` (writer `dispatch_approve`), 1× `G3-NO-APPROVAL` (→A32). T8b evidence-only (parent `ses_e18794d9dffehn1tJCUMHn1Jcn`; D-T8B-WRITER-01 `ses_e18793313ffeRcvaq45ysElmdv` rounds 1 active, D-T8B-EXPERT-01 `ses_e1878053fffejdtx567Z2i1t3c` rounds 1 completed; ZERO approvals, zero edits): expert BLOCK verbatim (`bun src/index.ts --help` denied `G3-SHELL-DENY-INTERPRETER` even as a plain call — policy denies the `bun <script>` shape; `bun test`/`tsc` allowed and quoted 16/0 + clean). T8c remediation (parent `ses_e1875f072ffe5UCYDvfsqeXiW4`; writer D-T8C-WRITER-01 `ses_e18757e32fferImUq9wqz5pvy2` rounds 1 → completed; expert D-T8C-EXPERT-01 `ses_e18735011ffeVCHCKeByAt8KSU` rounds 1 → completed; A33 `tests/usage.test.ts`, A34 `README.md` pre-start single-use, A34 unused): writer added `tests/usage.test.ts` (2 tests, in-process `Bun.spawnSync` `--help` per T5 precedent — no shell gate touched), `bun test` → `18 pass, 0 fail, 63 expect() calls, 8 files`, `tsc` clean; expert PASS verbatim (in-process proof accepted, fence==USAGE, hash-note confirmed; its own `bun test` shell attempt denied, accepted writer evidence on static proof + AFT reads). Gates T8c: `edit allow` ×1, `shell allow` ×4, 1× expert `G3-SHELL-DENY-INTERPRETER`. Operator verification: `--help` exit 0 byte-matches fence, hash note present, `bun test` 18/0, `tsc` exit 0. Committed in pilot-ledger own repo `e6064ce` (4 files, 86 insertions, 1 deletion; `.pilot-smoke.txt` untouched). Evidence `T8.md` + `tmp/run-t8/` (t8/t8b/t8c prompts+transcripts+texts).
- Blockers: none open. Policy finding recorded (not bypassed): seat shell denies `bun <script>` execution (`G3-SHELL-DENY-INTERPRETER`); `bun test`/`bunx tsc` allowed; in-process `Bun.spawnSync` inside tests is the policy-clean live-execution path (T5/T8c precedent).
- Status: T7 PASS, T8 PASS with file+test+commit evidence; service stopped, 49376 closed (`lsof` exit 1), logs/state/transcripts preserved. Exit gate met.

## 2026-11-17 pilot tasks T9+T10 (dispatch-4mw.21, 2.3.0 pilot)

- Objective: run §8.8 T9 (backlog item 5 round-trip test) and T10 (backlog items 6+7 malformed-line + tamper legs) through the Dispatch dispatcher; real work, evidence only, never fabricate a PASS.
- Touch set: pilot root only (service 49376 start/stop; `tmp/run-t9/`, `tmp/run-t9b/`, `tmp/run-t10/` prompts+transcripts+texts) + pilot-ledger workspace (writer artifacts + its own commits `94b34dd`, `b373cbe`) + repo `docs/v2-migration/pilot-runs/T9.md`, `T10.md` (new) + this file. No repo source edits; no adapter edits; no main-repo commits (T9.md/T10.md/progress.md edits left uncommitted).
- Env: `pilot-env.sh` sourced, cwd pilot-ledger; `which bd`/`bun`/`dolt` resolve; host 2.3.0; service 49376 start EXIT 0 → `http://127.0.0.1:49376`; `plugin.list` 97 total / 97 active / 0 failed (`dispatch` `features.server:true`); `debug agents` 16 (dispatcher primary + writer/seeker/expert, build absent, plan present). Model `opencode-go/muse-spark-1.3-contributor` all runs, no `--auto`, no 429.
- T9 (two runs; T9 expert-BLOCK recorded, T9b PASS — BLOCK stands, PASS comes from the new run): `tests/roundtrip.test.ts` NEW (32 lines, 1 test: temp log, record x2 seq/chaining asserts, list rows asserts, verify ok + OK asserts, in-process CLI verify leg per T5 mechanism). T9 (parent `ses_e186da447ffe3uXIP8o6zmgiI6`; writer D-T9-WRITER-01 `ses_e186cd44dffexk8JUeAN4Ql9vW` rounds 1 succeeded, active-never-completed; expert D-T9-EXPERT-01 `ses_e186b51b2ffeHseaHLnyGm4u3D` rounds 1 succeeded, completed; A35 `tests/roundtrip.test.ts`, A36 `src/index.ts` pre-start single-use, A36 unused): writer reports `19 pass, 0 fail, 73 expect() calls, 9 files` + `No errors`; expert BLOCK verbatim (full code shape confirmed, `I lack proof for test and typecheck runs`, rerun requested — its git-diff compound denied `G3-SHELL-DENY-UNCLASSIFIABLE` 03:37:37Z and its `bun test` denied `G3-SHELL-DENY-INTERPRETER` 03:37:43Z). Gates T9: `edit allow` x1, `shell allow` x4, 2x expert shell deny. T9b evidence-only (parent `ses_e18687462ffebzl5vaAy017t2d`; D-T9B-WRITER-01 `ses_e18681e51ffemnvDuuVzW7Ap69` rounds 1 → completed; D-T9B-EXPERT-01 `ses_e18674653ffejD3sxIrQXAM7NJ` rounds 1 → completed; ZERO approvals, zero edits): writer re-quotes green `19/0/73/9 files` + `No errors`; expert PASS verbatim under T8c precedent (accepts writer shell evidence on static read proof, records own shell denial). Gates T9b: `shell allow` x2, zero denies. Operator verification: test read (all three commands end to end confirmed), `bun test` 19/0, `tsc` exit 0, `src/index.ts` unmodified. Committed in pilot-ledger own repo `94b34dd` (1 file, 32 insertions; `.pilot-smoke.txt` untouched). Evidence `T9.md` + `tmp/run-t9/`, `tmp/run-t9b/`.
- T10 (single run, no follow-up): `tests/malformed.test.ts` NEW (6 tests: corrupt-line / bad-JSON / missing-field verify legs all line 2 + CLI legs; list-policy legs: skips interior empty line, throws on corrupt, throws on bad JSON; policy documented in file header comments) + `tests/tamper.test.ts` NEW (3 tests: edited / reordered / dropped, each verify line 2 + CLI leg). T10 (parent `ses_e1865eabaffeeW9EHvbkb7pgZm`; writer D-T10-WRITER-01 `ses_e1865908cffe3i5cn8yS5uGEwZ` rounds 1 succeeded → completed; expert D-T10-EXPERT-01 `ses_e186472b4ffe4QT0KxExz8ijgd` rounds 1 succeeded → completed, expert-first order; A37 malformed, A38 tamper, A39 index, A40 io pre-start single-use, A39/A40 unused): writer reports `28 pass, 0 fail, 107 expect() calls, 11 files` + `No errors`; expert PASS verbatim (each malformed/tamper leg traced to line asserts + `src/index.ts`/`src/io.ts` line refs; accepts writer claims, `T8c` precedent for its own shell denial). Gates T10: `edit allow` x2, `shell allow` x4, `grep allow` x1, zero denies. Operator verification: both files read in full; `bun test` 28/0; `tsc` exit 0; hand-built CLI shapes all exit 1 naming line 2 (corrupt `invalid JSON`, bad JSON `invalid JSON`, missing field `missing field`, edited `hash mismatch`, reordered `seq mismatch`, dropped `seq mismatch`; intact log verify exit 0 OK, list exit 0 3 rows; list on corrupt exits 1 per policy). Committed in pilot-ledger own repo `b373cbe` (2 files, 176 insertions; `.pilot-smoke.txt` untouched). Evidence `T10.md` + `tmp/run-t10/`.
- Blockers: none open. Window decision-log aggregate 03:33-04:10Z: `edit allow G3-APPROVED` x3 (1 T9 + 2 T10), `shell allow` x10, `shell deny` x2 (both T9 expert), zero `G3-NO-APPROVAL` / `DISPATCH-CALLER-DENIED` / content refusals; 6/6 delegations linked, rounds 1, advisory `succeeded`; no crashes, no council legs, compaction MISSING (no kind).
- Status: T9 PASS, T10 PASS with file+test+commit evidence; service stopped, 49376 closed (`lsof` exit 1), logs/state/transcripts preserved. Exit gate met.

## 2026-11-17 T11 backlog items 13+9: empty/missing behavior plus suite floor (dispatch-4mw.21, 2.3.0 pilot) — PASS

- Objective: single dispatcher run implementing item 13 (empty-log/missing-file defined + tested) and item 9 (suite floor >= 15 pass / 0 fail). Last backlog task; all 13 items now implemented.
- Touch set: pilot-ledger `tests/edgecases.test.ts` NEW (4 legs) + `src/index.ts` +4 (list-branch missing guard); `src/io.ts` + README + USAGE untouched; evidence `docs/v2-migration/pilot-runs/T11.md` (main repo working tree only, uncommitted) + `dispatch-pilot-v230/tmp/run-t11/` (prompt, transcript 60 lines, texts, stderr).
- Env: service 49376 started, `plugin.list` 97 total / 0 failed (`dispatch` server:true), `debug agents` 16 (dispatcher primary, writer/seeker/expert subagents, build absent, plan untouched). Model `opencode-go/muse-spark-1.3-contributor`, no `--auto`.
- Run (parent `ses_e185e90acffeLASjjoTG8AM5qN`): A41 `edit tests/edgecases.test.ts`, A42 `edit src/index.ts`, A43 `edit src/io.ts` (all pre-start single-use; A41+A42 consumed, A43 unused). D-T11-WRITER-01 `ses_e185e18aeffefSWoUUSju4QBU5` rounds 1 succeeded -> completed; D-T11-EXPERT-01 `ses_e185cf473ffe9yDYcGuG3Dc4D8` rounds 1 succeeded PASS -> completed (expert first). Gates 03:51-03:54Z: `edit allow G3-APPROVED` x2, `shell allow` x4, zero denies in window.
- Writer reports (accepted only after independent check): `32 pass, 0 fail, 128 expect() calls, Ran 32 tests across 12 files`, tsc `No errors`. Diff = 4-line `existsSync` guard in list branch: `list: log file not found: <path>` exit 1.
- Operator verify: read edgecases file in full; `bun test` 32/0; `bunx tsc --noEmit` exit 0; hand-built CLI: empty log list exit 0 zero rows / verify exit 0 OK; missing path list exit 1 `list: log file not found` / verify exit 1 `line 1: log file not found`. 13/13 backlog items mapped to files. Committed pilot-ledger `d0f2eab` (2 files, 94 insertions; `.pilot-smoke.txt` untracked).
- Final project check: pilot-ledger `git log` 12 commits (d0f2eab..b42136f); `bun test` 32/0; 12 test files; backlog 13/13. Recorded in T11.md.
- Teardown: `service stop` exit 0, status `stopped`, 49376 closed (`lsof` exit 1). No main-repo commits.
- Status: T11 PASS with file+test+commit evidence; pilot window complete (T1-T11).

## 2026-11-17 pilot close-out (dispatch-4mw.21; verification + evidence summary, no new pilot tasks, no source changes)

- Objective: verify both repos, write `docs/v2-migration/pilot-runs/SUMMARY.md`, commit evidence (main repo), leave issue open for user sign-off.
- Verify — main repo: `npm run typecheck` clean (exit 0); `npm test` 1312 pass / 0 fail / 390 suites. Pilot-ledger (`dispatch-pilot-v230/workspace/pilot-ledger`): `bun test` 32 pass / 0 fail / 128 expect() calls / 12 files; `bunx tsc --noEmit` clean (exit 0); `git log` 12 commits (`d0f2eab`..`b42136f`); 13/13 backlog items mapped; 12 test files present. NOTE: `dispatch-pilot/workspace/pilot-ledger` is scaffold-only (1 test) — the 2.0.27-era checkout, not the pilot repo.
- Evidence files: `T1.md`..`T11.md` all present; spot-check confirms every §8.5 field (task, prompt, model, parent/child ids, delegation id, rounds, outcome, approvals, refusals, artifacts, review verdict, metrics, deviations) in each file — no missing fields.
- SUMMARY.md written: task-bounded window (option B) 2026-11-17, env (host/plugin 2.3.0, AFT 0.65.0, Magic 0.49.56, frozen dist, muse-spark model, port 49376), per-run PASS/OPEN + commit hashes, 13/13 + 32/0 + 12 files + commit list, metrics table (items 2/3/6/7 MISSING, item 4 no council legs, items 1/5 recorded), landed findings, scoped exceptions/open items, exit statement (backlog PASS; floor 2/3/6/7 missing; sign-off required; no clean-pass claim).
- Commit (main repo, evidence only): staged `T7.md` `T8.md` `T9.md` `T10.md` `T11.md` `SUMMARY.md` + this file; message "pilot evidence: T7-T11 + summary (13/13 backlog, 32/0 suite; metrics gaps recorded)"; no source, no AGENTS.md/`.beads`, no push; verified via `git show --name-only HEAD`.
- Status: close-out complete; dispatch-4mw.21 left OPEN for the user sign-off gate (NOT closed).
