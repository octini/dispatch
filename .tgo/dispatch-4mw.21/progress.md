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
