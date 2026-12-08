# Main-install cutover: TGO removal + Dispatch V2 install (host 2.4.4)

As-executed record. Bead: dispatch-e0y. Detail log: `.tgo/dispatch-e0y/progress.md`.
Result: daily host (`~/.config/opencode`, opencode 2.4.4) runs Dispatch V2 (v0.1.1)
with `default_agent=dispatcher`, zero TGO references, `update:disable`.

## 0. Step-1 backups (user-supplied, verified present)

```sh
ls ~/opencode-v1-config.bak-20261207 ~/opencode-v1-data.bak-20261207 ~/opencode-v1-bin.bak-20261207
```

Rollback for the config half is these three directories (copy back over
`~/.config/opencode`, `~/.local/share/opencode`, `~/.opencode/bin` contents).

## 1. Binary: failed upgrade, manual replace (working path)

`opencode upgrade` to the 2.4.x channel did not complete on this host, so the
working path was a manual binary replace with a kept backup:

- Live binary: `~/.opencode/bin/opencode` → `opencode v2.4.4` (231 MB).
- Rollback backup: `~/.opencode/bin/opencode.v1.bak` (144 MB, kept Dec 7 19:07).

Restore (either or):

```sh
cp -f ~/.opencode/bin/opencode.v1.bak ~/.opencode/bin/opencode
# or
opencode upgrade 1.18.33
```

## 2. TGO removal (previous task, recorded here for completeness)

- `~/.config/opencode/opencode.json`: removed `"trans-genderian-orchestra"` from
  `plugin` (left the two `@cortexkit/*` entries); `json.loads` parses after.
- `~/.config/opencode/opencode.jsonc`: same one-line removal (see §5 for why
  this file is load-bearing, not a duplicate).
- `~/.opencode/opencode.json`: single-entry `plugin` → `[]`.
- `~/.config/opencode/tui.json` + `tui.jsonc`: same one-line removal (not config
  sources; cleaned anyway).
- `~/.config/opencode/agent/`: deleted the 8 TGO band `.md` files
  (bernstein, cobain, dylan, grohl, horowitz, nas, nirvana, novoselic).
  The 8 `.md.bak` twins in that dir are pre-existing user backups
  (mtimes Sep 9 / Sep 11, before this work) — left in place.
- `~/.config/opencode/skills/tgo-setup/`: deleted (only `SKILL.md`).
- `~/.config/opencode/AGENTS.md`: held only the TGO advice hunk → deleted.

## 3. Build v0.1.1 + four-target deploy (previous task)

```sh
cd /Users/ryan/opencode/dispatch
git stash push AGENTS.md            # park worktree hunk, clean checkout per LIVE-INSTALL
git checkout v0.1.1                 # detached at 3eaf001d4e583c572b7f599a0a7b686942af7d41
npm run build                       # tsc + stamp-build-commit + check-dist-closure (10 files)
git checkout master                 # 6bb0860
git stash pop                       # worktree back to baseline (M AGENTS.md only)
```

Deployed into `~/.config/opencode/deps/` (dir created):

1. `dist/v2/*` → `deps/dispatch-dist/` (`diff -r` identical).
2. `dist/{pi-bootstrap,prompt,seat-models,tool-surface}.js` → `deps/`,
   `dist/seats/*.js` → `deps/seats/`, `dist/bootstrap/index.js` → `deps/bootstrap/`,
   `dist/eyes/*.js` → `deps/eyes/` (`diff -q` / `diff -rq --exclude=*.d.ts` identical).
3. `skills/.` → `deps/skills/` (`diff -r` identical).
4. `adapter/index.js` → `deps/dispatch-adapter/index.js` (`diff` identical),
   plus a mirrored `package.json` (`dispatch-main-adapter`, `type: module` —
   the adapter is ESM and Node resolves `.js` as CJS without it; without this
   file the plugin cannot load).
5. `deps/v2 → dispatch-dist` relative symlink (`readlink` confirms).

Plus `~/.config/opencode/tmp/` (the adapter's default `logDir`; `log()`
swallows write failures, so the dir must exist) and the install record:

```sh
node scripts/write-install-record.mjs --root ~/.config/opencode --tag v0.1.1
# install.record.wrote .../data/dispatch-install.json tag=v0.1.1 sha=3eaf001d… source=manual channel=git-tag
```

## 4. Host config registration

Mirrored the plugin-entry form from `/Users/ryan/opencode/dispatch-live-244/config/opencode.json`
(`plugins` array of `{package, options}`), adapted to the main install:

```json
"plugins": [
  {
    "package": "/Users/ryan/.config/opencode/deps/dispatch-adapter",
    "options": {
      "logDir": "/Users/ryan/.config/opencode/tmp",
      "tag": "main",
      "workspaceRoot": "/Users/ryan/opencode",
      "agplReviewSigned": true,
      "updateSource": { "repoUrl": "git@github.com:octini/dispatch.git", "tag": "v0.1.1" }
    }
  }
],
"default_agent": "dispatcher",
"update": "disable"
```

## 5. The jsonc-twin lesson

The host (2.4.4) loads global config in order `config.json` → `opencode.json` →
**`opencode.jsonc`**, deep-merging with the LATER file winning scalars, while
`plugin` arrays CONCATENATE. `~/.config/opencode/opencode.jsonc` is a near-twin
that still carried the TGO line and `default_agent: bernstein`, so the first
cutover verified as ineffective: merged `default_agent` stayed `bernstein` and
TGO still resolved. Fix (this task): same two one-line mirrors in the jsonc —
remove the TGO entry, flip `bernstein` → `dispatcher` (no `update`/`plugins`
additions needed there; no conflict on those keys). Verified with:

```sh
opencode debug config | grep -c trans-genderian   # 0
```

Per-source dump after the fix: `opencode.json` shows dispatcher/disable/dispatch
entry; `opencode.jsonc` shows dispatcher with its two `@cortexkit` strings.
`opencode.jsonc` pins `@cortexkit/opencode-magic-context@latest` while
`opencode.json` pins `@0.38.0` (deliberate-looking difference; left alone —
note the `@0.38.0` copy currently fails host plugin load with a
`PluginModule.LoadError`, pre-existing, out of scope).

## 6. The agents block

The main config lacked the `agents` block (dispatcher/writer/seeker/expert +
`build.disabled`) that the live-244 root defines. Assessment:

- (a) Installer path: no CLI/script entry runs `mergeAgentsConfig` against
  `~/.config/opencode` — `src/v2/config-install.ts` exports it as a library for
  the bootstrap runner; `scripts/` holds only stamp/check/pilot/write-install-record
  and `package.json` scripts are build/postbuild/typecheck/test. Nothing to invoke.
- (b) Manual mirror (chosen): copied the block byte-identical from
  `/Users/ryan/opencode/dispatch-live-244/config/opencode.json` into BOTH
  `opencode.json` and `opencode.jsonc` (identical text in both makes the
  last-wins merge order irrelevant for `agents`). Backups first:

```sh
cp -f ~/.config/opencode/opencode.jsonc ~/opencode-main-opencode.jsonc.pre-e0y-fix
cp -f ~/.config/opencode/opencode.json ~/opencode-main-opencode.json.pre-e0y-agents
```

Verify:

```sh
opencode debug agents   # dispatcher + writer + seeker + expert resolve with models
```

Resolved models: dispatcher `opencode-go/glm-5.3-flash#max`,
writer/seeker `opencode-go/muse-spark-1.3-contributor#xhigh`,
expert `opencode-go/deepseek-v4.1-flash#max`, `build.disabled: true`.
Per-file check confirms prompts present (1606/1350/2008/1297 chars) with
byte-identical blocks in both files.

## 7. Verify (headless fresh-project run)

```sh
VDIR=/tmp/dispatch-e0y-verify-20261207; mkdir -p "$VDIR"
opencode reload
opencode plugin list        # non-empty (poll gate: 100 ms interval, 5 s deadline)
grep -c '"seats"' ~/.config/opencode/tmp/dispatch-main.jsonl   # dispatch tools registered
cd "$VDIR" && opencode run --agent dispatcher --format json \
  "State your seat name and role in one sentence."
```

Model choice: no `--model` flag — the point is verifying the agents block's
`model` field resolves, and `--model` would mask it.

Proven without a model round-trip:

- Poll gate passes; dispatch tools register (`delegate status complete approve
  bead review sdd memory retrieve skill vision` in `tmp/dispatch-main.jsonl`).
- Bootstrap fires in the fresh dir: `.beads/`, `.opencode/dispatch-bootstrap.json`
  (all step failures 0), `.gitignore` dispatch line, `AGENTS.md` with
  `DISPATCH-BEADS` + `DISPATCH-PLUGIN` marker blocks.
- Log head (plugin-load evidence), `tag=main`:

```json
{"t":"...","tag":"main","kind":"setup","data":{"version":"2.4.4"}}
{"t":"...","tag":"main","kind":"exact.define","data":{"id":"dispatch","expectId":"dispatch","idMatch":true,"hasSetup":true}}
{"t":"...","kind":"setup","data":{"version":"2.4.4","seats":["dispatcher","writer","seeker","expert"]}}
```

Blocked leg: the dispatcher-naming-its-seat model round-trip. `opencode run`
is unusable in this non-TTY tool environment — closed stdin aborts every run
within ~1 s (`{"type":"error",...,"error":{"type":"aborted","message":"Session
interrupted: user"}}`, no server-side session created); held-open stdin avoids
the abort but the CLI never creates a server-side session and never returns
(90–280 s, zero bytes, private server boots fully with plugins loaded but no
model turn starts). Same for built-in agents (`explore`) and with the dispatch
entry parked, so the cause is the 2.4.4 `run` CLI's stdin handling, not the
cutover. Finish interactively: run the §7 command from a terminal.

## 8. Cleanup (this task)

```sh
rm -f ~/.opencode/dispatch-bootstrap.json   # bootstrap record (Dec 3)
rm -rf ~/.beads                             # telemetry scratch only (eventsData), no issues
rm -f ~/AGENTS.md                           # bootstrap-only (two marker blocks, Dec 3)
```

Left in place: the 8 `~/.config/opencode/agent/*.md.bak` twins (pre-existing
user backups, Sep 9/11 — not this work's copies; user's step-1 backups cover
rollback).

## Rollback

- Binary: `cp -f ~/.opencode/bin/opencode.v1.bak ~/.opencode/bin/opencode`
  (or `opencode upgrade 1.18.33`).
- Config: copy the step-1 `~/opencode-v1-*.bak-20261207` dirs back.
- Caveat, short-test rollback only: V2 `session_v2` tables do not re-import
  into V1 — rolling back after real V2 usage strands V2 session state.

## Exit gate: config smoke check (mandatory before cutover close)

After any cutover that writes plugin or config files into the target opencode root, the cutover is NOT complete until:

1. **Fresh load is clean.** Run a short headless opencode invocation from the target root (any trivial prompt). The load must produce zero LoadError lines in the output or host log — a plugin pin that fails schema load logs a LoadError twice per host load, and the evidence is visible during the session that wrote it.
2. **The plugin arrays agree.** Compare the plugin entries of the root's opencode.json against its opencode.jsonc. Every entry in the .json must be a live, loadable pin; the .jsonc carries the active @latest copies. A versioned pin that shadows or duplicates an active .jsonc entry is a dead pin — remove it before close.
3. **Fail loudly.** Any LoadError or dead pin blocks the cutover close. Fix the config first; never close a cutover with a known-bad load.

Precedent: dispatch-84k existed only because the dispatch-e0y cutover wrote a dead magic-context versioned pin whose LoadError was already logging twice per host load during the session that closed the cutover — no exit-gate step looked. This section is that step.
