# Live install — side-by-side V2 (dispatch-079)

Side-by-side live root running pinned opencode 2.3.0 with the Dispatch
adapter. Approved 2026-11-17. No changes to the V1/TGO global install.

## Current daily root — 2.4.4 (dispatch-90x, 2026-12-04)

- Daily root: `$HOME/opencode/dispatch-live-244` (pinned opencode
  2.4.4, service port 49378). The `~/.local/bin/dispatch-live` shim now
  points at the 2.4.4 wrapper; `dispatch-live --version` prints
  `opencode v2.4.4`.
- Rollback: `$HOME/opencode/dispatch-live` (2.3.0, port 49377)
  is untouched — directory and service state unchanged. The rest of this
  file below documents that 2.3.0 install as installed.

## One-shot run poll gate (2.4.0+, measured on 2.4.4)

2.4.0+ loads plugins in background (measured window 750–833ms ready →
tools-present over 3 cold starts on the 2.4.4 root). A session created in
the window misses `session.created` permanently (no replay) and its first
prompt can go out without dispatch tools. Before sending work, one-shot
runs must poll `dispatch-live api plugin.list` every 100ms up to a 5s
deadline, requiring non-empty AND `dispatch` present; fail loudly on
expiry, never prompt blind. Treat `data:[]` as not-ready. Optional
stronger gate: all six `dispatch.*` tools.add names in the plugin log
since boot.

## 2.4.4 notes (dispatch-90x upgrade wave 2.3.0→2.4.4, 2026-12-04)

- Plugin count is 106 total / 0 failed (host gained 9 builtins vs 97 on
  2.3.0), dispatch active.
- Agent prompt field: docs say `system` is current and `prompt` legacy,
  but runtime evidence (2.3.0 AND 2.4.4 live smokes) shows `prompt`
  honored and `system` host-ignored; config generation stays on `prompt`.
- Shell semantics: foreground `bun test` backgrounds after the default
  120s timeout; unparseable shell commands prompt when deny policies are
  active (2.4.4); shell result field renamed
  outputPath→fullOutputPath (no readers in our code — zero matches in
  adapter, dist, and flat-bundle copies).
- `session.idle`/`session.status` are declared but never emitted (host
  issue #55358) — completion arrives via `session.execution.*` (our
  lifecycle already treats this as terminal).
- ONNX runtime self-resolved by AFT 0.68.1 (download fix,
  TOFU-verified); no manual dylib procedure needed.

## Paths

- Live root: `$HOME/opencode/dispatch-live`
- Wrapper: `$HOME/opencode/dispatch-live/bin/dispatch-live`
- PATH shim (pre-existing symlink, untouched): `~/.local/bin/dispatch-live`
- Host binary: `$HOME/opencode/dispatch-live/artifacts/cli-darwin-arm64-2.3.0/bin/opencode`
- Deps: `$HOME/opencode/dispatch-live/deps/dispatch-dist` (44 files,
  `diff -r` identical to `dispatch/dist/v2` at install time) plus the
  dist-root closure at `deps/` (see Deploy),
  `deps/dispatch-adapter`, `deps/node_modules`
- Config: `$HOME/opencode/dispatch-live/config/opencode.json`
  (agents merged: dispatcher default, writer, seeker, expert)
- Service config: `$HOME/opencode/dispatch-live/config/service.json`
  (port 49377 + managed-service password)
- Data/cache/state/tmp: all under the live root (`data/`, `cache/`,
  `state/`, `tmp/`); `debug paths` confirms, HOME stays `$HOME`
- Ownership: `$HOME/opencode/dispatch-live/OWNERSHIP.marker`
  (uid <uid> <user>, host-pin 2.3.0, service-port 49377)

## Deploy (dispatch-8zr + dispatch-92j, four targets, no manual closure step)

`npm run build` output is deploy-complete: `tsc` emits the V2 bundle at
`dist/v2/` and the session-bootstrap closure at the dist root, and the
`postbuild` check (`scripts/check-dist-closure.mjs`) fails the build if any
closure file is missing. Deploy copies four targets (paths below use the
2.4.4 root; the 2.3.0 rollback root is untouched). `dist/` = the repo
checkout; `deps/` = the live root's deps dir — no single cwd satisfies
the cp/diff commands below, so path both sides explicitly (e.g. checkout
cwd + absolute live-root deps path):

Build from a clean checkout (`git status --short` empty): the record's SHA
names the commit the artifact was built from; a dirty tree makes the claim
approximate.

```sh
# Target 1 — V2 bundle
cp -f dist/v2/* deps/dispatch-dist/
# Target 2 — dist-root closure (the postbuild CLOSURE set in
# scripts/check-dist-closure.mjs: every `../` import in dist/v2/* walked
# transitively — the bootstrap closure via session-bootstrap plus
# eyes/consult.js via vision-flow)
cp -f dist/pi-bootstrap.js dist/prompt.js dist/seat-models.js dist/tool-surface.js deps/
cp -f dist/seats/*.js deps/seats/
cp -f dist/bootstrap/index.js deps/bootstrap/
cp -f dist/eyes/*.js deps/eyes/
# Target 3 — skill bodies (F8-PS-08 Stage B: DATA, not code — the
# artifact-root skills/ tree the real-body loader reads)
mkdir -p deps/skills
cp -rf skills/. deps/skills/
# Target 4 — adapter bridge (dispatch-92j: the adapter is repo-sourced;
# the live-root copies are deploys, never edited in place)
cp -f adapter/index.js deps/dispatch-adapter/index.js
```

Target 3 is deploy-time, not build-time (Stage B decision, F6-PD-04
staging-and-swap parity: the whole artifact — code plus bodies — updates as
one; `tsc` never emits `skills/` into `dist/` because the rootDir is `src/`,
and the npm `files` entry already ships `skills/` at the package root).

Verify before restart:

```sh
diff -r dist/v2 deps/dispatch-dist  # identical
for f in pi-bootstrap.js prompt.js seat-models.js tool-surface.js; do diff -q dist/$f deps/$f; done
diff -rq dist/seats deps/seats --exclude='*.d.ts'       # .js identical (.d.ts not deployed)
diff -q dist/bootstrap/index.js deps/bootstrap/index.js
diff -rq dist/eyes deps/eyes --exclude='*.d.ts'         # .js identical (.d.ts not deployed)
diff -r skills deps/skills  # identical
diff adapter/index.js deps/dispatch-adapter/index.js  # identical (the fourth target)
node --check deps/dispatch-adapter/index.js             # syntax-only, resolves no imports — the diff checks above catch skipped/missing copies
```

Install record (dispatch-sk9 Stage A, F6-PD-03 sole authority): after the
verify above passes, the deploy writes `<root>/data/dispatch-install.json`
(the live root's data dir, override via the script's --record-path flag;
the plugin option installRecordPath is recorded-only until F6-B's wiring
lands). Fresh root writes; an existing record verifies the build's
BUILD-COMMIT (the checkout's dist/BUILD-COMMIT — the stamp never deploys
to deps/) against the recorded SHA — mismatch REFUSES (the update path is
the F6-B bumpPin flow, never a record rewrite).

```sh
node scripts/write-install-record.mjs --root <live-root> --tag <tag> [--source <repo-url>] [--record-path <override>]
```

Self-update (dispatch-sk9 Stage B, F6-PD-04/05 staging-and-swap): staging is
USER-COMMANDED only — the setup never stages. The update command fetches,
builds, and stages; the activation waits for the next restart (the plugin
setup's startup check swaps the staged slot over deps/ after the pre-swap
SHA re-verify). No scheduler stages in v1.

```sh
# Stage (user command): resolve the tag, clone --depth 1, npm ci + build in
# the staging source, verify BUILD-COMMIT vs the resolution, bump the pin,
# copy the artifact to <root>/deps-staging/ + write the staged manifest.
node scripts/stage-update.mjs --root <live-root> --tag <tag> --repo <repo-url>

# Next restart: the setup activates (deps/ ↔ deps-prior swap, record bump).
# Revert (user command, the sole sanctioned downgrade): the kept prior back.
node scripts/revert-update.mjs --root <live-root>
```

Kill-switch: `<root>/data/update-disabled` present skips the check (doubles
as the BQ8 auto-park target — one auto-revert, then the second consecutive
failure parks AND sets this file). Activation lock: `<root>/data/update.lock`
(held during the swap; stale breaks with disclosure); swap scratch:
`<root>/data/update-scratch` (cleared after success; the Q6 prune clears
leftovers). Check interval: config-data
`updateCheckIntervalMs` (absent = startup-only); the scheduled check reports
drift only. Prune past the kept prior is manual/Q6-gated (the scripts never
delete beyond the ring-of-1 prior slot). The adapter binds the live root as
the plugin option `updateRoot` (+ `installRecordPath` / `updateSource` /
interval as configured).

Live-root symlink (dispatch-3yd repair): `deps/v2` is a symlink to `dispatch-dist` (`ln -s dispatch-dist deps/v2`, relative link mirroring the dist layout; verify with `readlink deps/v2` plus `diff -q deps/v2/skills.js dist/v2/skills.js`). Any dist-root file importing `./v2/*` needs it — today only `prompt.js` (`./v2/skills.js`, which resolves in-repo at `dist/v2/skills.js` but strands the two-target copy without the link, the exact fracture the 3yd deploy hit). The postbuild resolve-check (dispatch-jkl) models this layout and fails the build if any deployed relative import stops resolving.

No manual closure step: the ten files above are exactly the postbuild
closure set (the single source is the CLOSURE list in
scripts/check-dist-closure.mjs, kept in sync here) — if the build
passes, the copy list is complete. Never copy
`dist/v2` alone; the adapter fails to load (97/1) without the deps-root
closure. `cp -f` never removes renamed/removed modules from
deps/dispatch-dist — `diff -r` reports them as extras; delete any
diff-reported extra file on the deps side.

Verify after restart (the one verify that catches the incident class —
adapter-load failure):

```sh
dispatch-live api plugin.list  # expect 106 total / 0 failed, dispatch active (2.4.4 state)
```

## Wrapper usage

The wrapper sets XDG_CONFIG/DATA/CACHE/STATE + OPENCODE_CONFIG_DIR/DB
under the live root, inherits real HOME (no override), and exports the
inline plugin guard `OPENCODE_CONFIG_CONTENT`
(`{"plugins":["-*","opencode.*","dispatch","aft-opencode","opencode-magic-context"]}`),
which neutralizes the legacy V1 ancestor (`~/.opencode/opencode.json`,
plugin `<legacy-plugin>`) without editing it. Then it execs
the pinned 2.3.0 binary.

```sh
dispatch-live --version   # opencode v2.3.0 (2.3.0-era example; the current 2.4.4 daily root prints opencode v2.4.4 — see the Current daily root block above)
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

Adapter `workspaceRoot` = `$HOME/opencode`. Beads work runs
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

## Service (port 49377; 2.3.0-era example — the current 2.4.4 daily root uses port 49378)

```sh
dispatch-live service set port 49377
dispatch-live service start     # http://127.0.0.1:49377
dispatch-live api plugin.list   # expect 97 total / 0 failed, dispatch active (2.3.0-era example; the current 2.4.4 root expects 106 total / 0 failed — see the 2.4.4 notes above)
dispatch-live debug agents      # expect 16, dispatcher default, build absent (2.3.0-era example)
dispatch-live service stop      # 49377 closed
```

Install-time verification (2026-11-18): 97 total / 0 failed, dispatch
active; 16 agents (dispatcher present, build absent); six `dispatch.*`
tool registrations (delegate, status, complete, approve, bead, review)
in `tmp/dispatch-live.jsonl`; service stopped, port closed after check.

## Logs

- Adapter log: `$HOME/opencode/dispatch-live/tmp/dispatch-live.jsonl`
- Host log: `$HOME/opencode/dispatch-live/data/opencode/log`
- Host db: `$HOME/opencode/dispatch-live/data/opencode.db`

## Rollback (2.3.0-era targets; the current daily root is `$HOME/opencode/dispatch-live-244` — see the Current daily root block above)

1. `dispatch-live service stop`
2. Remove the PATH shim: `rm -f ~/.local/bin/dispatch-live`
3. Delete the root: `rm -rf $HOME/opencode/dispatch-live`
4. Nothing else changes: no global config was edited, V1/TGO untouched.

## Open items

- User auth (`dispatch-live auth login`) not done at install time.
- Post-auth smoke test pending.
- Installer string delta accepted under the 2026-11-17 approval (see
  DECISIONS.md); revisit only if the installer text changes again.
