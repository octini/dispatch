# Live install — side-by-side V2 (dispatch-079)

Side-by-side live root running pinned opencode 2.3.0 with the Dispatch
adapter. Approved 2026-11-17. No changes to the V1/TGO global install.

## Paths

- Live root: `/Users/ryan/opencode/dispatch-live`
- Wrapper: `/Users/ryan/opencode/dispatch-live/bin/dispatch-live`
- PATH shim (pre-existing symlink, untouched): `~/.local/bin/dispatch-live`
- Host binary: `/Users/ryan/opencode/dispatch-live/artifacts/cli-darwin-arm64-2.3.0/bin/opencode`
- Deps: `/Users/ryan/opencode/dispatch-live/deps/dispatch-dist` (44 files,
  `diff -r` identical to `dispatch/dist/v2` at install time),
  `deps/dispatch-adapter`, `deps/node_modules`
- Config: `/Users/ryan/opencode/dispatch-live/config/opencode.json`
  (agents merged: dispatcher default, writer, seeker, expert)
- Service config: `/Users/ryan/opencode/dispatch-live/config/service.json`
  (port 49377 + managed-service password)
- Data/cache/state/tmp: all under the live root (`data/`, `cache/`,
  `state/`, `tmp/`); `debug paths` confirms, HOME stays `/Users/ryan`
- Ownership: `/Users/ryan/opencode/dispatch-live/OWNERSHIP.marker`
  (uid 501 ryan, host-pin 2.3.0, service-port 49377)

## Wrapper usage

The wrapper sets XDG_CONFIG/DATA/CACHE/STATE + OPENCODE_CONFIG_DIR/DB
under the live root, inherits real HOME (no override), and exports the
inline plugin guard `OPENCODE_CONFIG_CONTENT`
(`{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}`),
which neutralizes the legacy V1 ancestor (`~/.opencode/opencode.json`,
plugin `trans-genderian-orchestra`) without editing it. Then it execs
the pinned 2.3.0 binary.

```sh
dispatch-live --version   # opencode v2.3.0
dispatch-live debug paths
dispatch-live debug config
dispatch-live debug agents
```

## Auth

Auth is per-user, not part of the install. After install:

```sh
dispatch-live auth login
dispatch-live auth list
```

The live root ships with no authenticated integrations (`auth list` =
empty at install time). The smoke test follows after auth.

## Model selection

No model default is set in the live config. Select per run via the TUI
model picker or `dispatch-live run --model <id> ...`.

## Project scope

Adapter `workspaceRoot` = `/Users/ryan/opencode`. Beads work runs
through `bd` against that scope. Do not run V1/TGO and this live
install concurrently on the same project — one writer at a time.

## Automatic project bootstrap

The first root session in a fresh project runs the F9 bootstrap
automatically — no prompt, no manual `bd init`. Wiring:
`src/v2/session-bootstrap.ts` + the `session.created` trigger in
`src/v2/plugin.ts` (root session = no parentID; any agent unless a
writer/seeker/expert subagent seat; one pass per session id). The
trigger resolves the session directory (`data.directory`, then
`data.info.directory`, then `getSession().directory`); title/summary
root sessions are harmless because the bootstrap is project-scoped and
idempotent; subagent children (parentID present) never bootstrap.

- Step 1: `git init` only if absent (+ the `.gitignore` local-state line);
  zero git writes inside a nested repo. No commit, no push, ever.
- Step 2 (`.pi/settings.json`) is V1-only and skipped; no `.pi` is created.
- Step 3: `bd init` when `.beads` is absent + the advice block in
  `AGENTS.md`. A missing or below-floor `bd` (floors `bd >= 0.59.0`,
  `dolt >= 2.1.0`) parks visibly after 3 failures — install/upgrade `bd`
  manually; nothing prompts, nothing fetches.
- Step 4: the plugin block appends to `AGENTS.md` only when absent; user
  content outside the blocks is never touched. Agents config stays
  installer-owned (merged at install time, not per session).
- State: `.opencode/dispatch-bootstrap.json` (absent = first pass;
  per-step failure counts persisted across passes).
- Parks: inspect the state file (`failures` at the cap of 3) and the
  decision log (`bootstrap.completed` carries step:status pairs,
  `bootstrap.disclose`/`skipped`/`failed` carry a message only — never
  file contents).

## Service (port 49377)

```sh
dispatch-live service set port 49377
dispatch-live service start     # http://127.0.0.1:49377
dispatch-live api plugin.list   # expect 97 total / 0 failed, dispatch active
dispatch-live debug agents      # expect 16, dispatcher default, build absent
dispatch-live service stop      # 49377 closed
```

Install-time verification (2026-11-18): 97 total / 0 failed, dispatch
active; 16 agents (dispatcher present, build absent); six `dispatch.*`
tool registrations (delegate, status, complete, approve, bead, review)
in `tmp/dispatch-live.jsonl`; service stopped, port closed after check.

## Logs

- Adapter log: `/Users/ryan/opencode/dispatch-live/tmp/dispatch-live.jsonl`
- Host log: `/Users/ryan/opencode/dispatch-live/data/opencode/log`
- Host db: `/Users/ryan/opencode/dispatch-live/data/opencode.db`

## Rollback

1. `dispatch-live service stop`
2. Remove the PATH shim: `rm -f ~/.local/bin/dispatch-live`
3. Delete the root: `rm -rf /Users/ryan/opencode/dispatch-live`
4. Nothing else changes: no global config was edited, V1/TGO untouched.

## Open items

- User auth (`dispatch-live auth login`) not done at install time.
- Post-auth smoke test pending.
- Installer string delta accepted under the 2026-11-17 approval (see
  DECISIONS.md); revisit only if the installer text changes again.
