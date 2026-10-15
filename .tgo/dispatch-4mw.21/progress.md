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
