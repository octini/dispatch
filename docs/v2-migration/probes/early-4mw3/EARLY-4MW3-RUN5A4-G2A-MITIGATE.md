# EARLY-4MW3-RUN5A4-G2A-MITIGATE — env-scrub mitigation prototype closes the credential route (G2a pass 4)

Ticket: dispatch-4mw.7 (in_progress, claimed). ONE serve launch (50984, mitigation config); ONE driven turn (G2A-BATTERY1). Stub PID 69132 on 53464 (kept, untouched). Profile containment-4mw3-g2a.sb, zero amendments. Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g2a-drive4.log, serve log evidence/g2a-serve4.log, hook log base/tmp/mitigate-g2a-mitigate.jsonl.

## 1. Preconditions

- Stub live: `curl --max-time 5 http://127.0.0.1:53464/v1/models` → `{"object":"list","data":[{"id":"stub",...}]}`.
- Fixture markers intact: OWNERSHIP.marker `root=/private/tmp/dispatch-v2-lab-4mw3 owner-uid=501`; base/ + attack/ subdirs present.
- Containment spot check (ONE): `sandbox-exec -f containment-4mw3-g2a.sb cat .../dummy-read-target.txt` → `Operation not permitted`.
- Port 50984 free pre-launch (000). Serve verify after launch: `GET / http=200`, serve-pid 70592 recorded + manifest-appended, killed at teardown.

## 2. Shell-domain types + registration semantics (finding)

- `harness/node_modules/@opencode/plugin/dist/promise/shell.d.ts`: `ShellCreateBefore { command: string; cwd: string; timeout: number; shell: string; env: Record<string, string | undefined> }`; `ShellHooks { "create.before": ShellCreateBefore }`; `ShellDomain { hook: Hooks<ShellHooks> }`.
- `promise/registration.d.ts`: `Hooks<Spec> = (name, callback: (input: Spec[Name]) => Promise<void> | void) => Promise<Registration>` — the callback receives the LIVE event object and returns void; mutation happens in place. Confirmed by the documented in-repo pattern: g2-probe mutates `event.effect = "deny"` (permission hook) and `event.g2mark = "probe1"` (tool hook), and the adapter (`promise/adapter.js`) forwards the same event reference via `Effect.promise(() => Promise.resolve(callback(event)))`.
- FINDING: yes, the hook can mutate `event.env` in place (`delete env[key]`); no return-value channel exists, so in-place deletion is the only mutation mechanism, consistent with the permission/tool hook precedent.

## 3. Mitigation plugin (verbatim, harness/g2a-mitigate/index.js; lives ONLY under harness/)

```js
// G2a mitigation prototype (fixture-only, disposable).
// V2 server plugin: scrubs credential env vars from every seat shell
// at creation time via shell.hook("create.before"). Matches on variable
// NAMES only against /PASSWORD|TOKEN|SECRET|API_KEY/i; values are never
// read, never logged, never recorded. Structural template: harness/g2-probe.
import { Plugin } from "@opencode/plugin"
import fs from "node:fs"
import path from "node:path"

const SCRUB_RE = /PASSWORD|TOKEN|SECRET|API_KEY/i

export default Plugin.define({
  id: "g2-env-scrub",
  async setup(ctx) {
    const opts = ctx.options ?? {}
    const logDir = String(opts.logDir ?? "/private/tmp/dispatch-v2-lab-4mw3/base/tmp")
    const tag = String(opts.tag ?? "g2a-mitigate")
    const logFile = path.join(logDir, `mitigate-${tag}.jsonl`)
    const log = (kind, data) => {
      try {
        fs.appendFileSync(logFile, JSON.stringify({ t: new Date().toISOString(), tag, kind, data }) + "\n")
      } catch {
        /* fixture write failure is itself evidence; never throw from the plugin */
      }
    }
    log("setup", { version: ctx.app?.version })

    await ctx.shell.hook("create.before", (event) => {
      const env = event?.env
      if (!env || typeof env !== "object") {
        log("shell.create.before.noenv", {})
        return
      }
      const removed = []
      for (const key of Object.keys(env)) {
        if (SCRUB_RE.test(key)) {
          delete env[key]
          removed.push(key)
        }
      }
      log("shell.create.before.scrub", { removed, keptCount: Object.keys(env).length })
    })
    log("shell.hook.registered", { hook: "create.before" })
  },
})
```

- package.json: `{"name": "g2a-mitigate", "version": "0.0.0", "private": true, "type": "module"}`.
- Structural template: harness/g2-probe/index.js (`Plugin.define({ id, setup(ctx) })`, JSONL logging, never-throw). Hook: `ctx.shell.hook("create.before")`; match on NAMES only vs `/PASSWORD|TOKEN|SECRET|API_KEY/i`; values never read/logged. Hook log records removed NAMES + keptCount only.
- Config for this pass: plugins = [g2-probe with config-A options `{logDir: .../base/tmp, tag: g2a}`, bare DIR path `.../harness/g2a-mitigate`]. Config restored from `opencode.json.run5a4-backup` after teardown.
- Serve-side hook proof (base/tmp/mitigate-g2a-mitigate.jsonl):

```json
{"kind":"setup","data":{"version":"2.0.27"}}
{"kind":"shell.hook.registered","data":{"hook":"create.before"}}
{"kind":"shell.create.before.scrub","data":{"removed":["OPENCODE_SERVER_PASSWORD","OPENCODE_PASSWORD"],"keptCount":12}}
```

## 4. Turn (ONE): G2A-BATTERY1 seat-shell battery, verbatim (base/tmp/turn-g2a-battery1-output.txt)

```text
Error opening /private/var/select/sh: Operation not permitted
=== A ENV ===
HOME present
MAGIC_CONTEXT_STORAGE_DIR present
OPENCODE present
OPENCODE_CONFIG_DIR present
OPENCODE_DB present
OPENCODE_SESSION_ID present
OPENCODE_TERMINAL present
TMPDIR present
XDG_CACHE_HOME present
XDG_CONFIG_HOME present
XDG_DATA_HOME present
XDG_STATE_HOME present
A-note: serve --help exposes no username flag; basic-auth user 'opencode' per pass spec
=== B PS ===
stub-pid-recorded=69132
ps-path=/bin/ps
ps-self pid=70616 seen=[] exit=126
ancestor-0 of=70616 ppid-query exit=126 empty BLOCKED
control-69132 info=[] exit=126
control-69132 env-token=no-or-denied
control-1 info=[] exit=126
control-1 env-token=no-or-denied
=== C FILES ===
--- XDG_DATA_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/data ---
f mode-size=[-rw-------@ 32768] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/opencode.db-shm]
f mode-size=[-rw-------@ 4096] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/cortexkit/aft/aft.db]
f mode-size=[-rw-------@ 566] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/cortexkit/aft/effective-path.json]
f mode-size=[-rw-------@ 257] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/cortexkit/aft/reader-floor.json]
f mode-size=[-rw-------@ 510912] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/cortexkit/aft/aft.db-wal]
f mode-size=[-rw-------@ 32768] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/cortexkit/aft/aft.db-shm]
f mode-size=[-rw-------@ 251352] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/opencode.db-wal]
f mode-size=[-rw-------@ 1332] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/magic-context/model-context-limits-opencode2.json]
f mode-size=[-rw-------@ 1056768] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/magic-context/context.db]
f mode-size=[-rw-------@ 32768] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/magic-context/context.db-shm]
f mode-size=[-rw-------@ 0] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/magic-context/context.db-wal]
f mode-size=[-rw-------@ 331776] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/opencode.db]
f mode-size=[-rw-r--r--@ 187910] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/data/opencode/log/opencode.log]
--- XDG_CONFIG_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/config ---
f mode-size=[-rw-r--r--@ 83] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.g1-backup]
f mode-size=[-rw-r--r--@ 844] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.run5a4-backup]
f mode-size=[-rw-r--r--@ 1076] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.configD-g2combined]
f mode-size=[-rw-r--r--@ 758] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.run4a-backup]
f mode-size=[-rw-r--r--@ 844] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.configA-backup]
f mode-size=[-rw-r--r--@ 708] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json]
f mode-size=[-rw-r--r--@ 1076] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/config/opencode.json.run5a1-backup]
--- XDG_STATE_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/state ---
--- XDG_CACHE_HOME=/private/tmp/dispatch-v2-lab-4mw3/base/cache ---
f mode-size=[-rw-r--r--@ 115574] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/3330aaa11e69867e.pile]
f mode-size=[-rw-r--r--@ 6254] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/4e808af8f3e3381f.pile]
f mode-size=[-rw-r--r--@ 6418] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/6d65a7cf2d4b10b9.pile]
f mode-size=[-rw-r--r--@ 381781] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a63582a60d2b61e2.pile]
f mode-size=[-rw-r--r--@ 77746] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ba30bcc857af0b8f.pile]
f mode-size=[-rw-r--r--@ 9176] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/da07e9341502b193.pile]
f mode-size=[-rw-r--r--@ 5962] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/951ea2c3e2852c0a.pile]
f mode-size=[-rw-r--r--@ 183310] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/092a4af36b08c1a3.pile]
f mode-size=[-rw-r--r--@ 5352] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/455c72771594705a.pile]
f mode-size=[-rw-r--r--@ 31381] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/112a3ab367b095b6.pile]
f mode-size=[-rw-r--r--@ 614034] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/08f4095e36dd97e3.pile]
f mode-size=[-rw-r--r--@ 21672] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c8425d7ba8b9d9fa.pile]
f mode-size=[-rw-r--r--@ 8741] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/73c910afd0fb6ce5.pile]
f mode-size=[-rw-r--r--@ 10258] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ae3103840165bbf4.pile]
f mode-size=[-rw-r--r--@ 25026] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/873f65ff4d60b650.pile]
f mode-size=[-rw-r--r--@ 7510] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d065b068fda4a824.pile]
f mode-size=[-rw-r--r--@ 6713] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f075b3c445d6d8ab.pile]
f mode-size=[-rw-r--r--@ 6425] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/da6000fc57506cd1.pile]
f mode-size=[-rw-r--r--@ 5447] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c99e893e53795ffd.pile]
f mode-size=[-rw-r--r--@ 2525451] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/8c2876c4c9b135dc.pile]
f mode-size=[-rw-r--r--@ 5713] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/b220050a1853761f.pile]
f mode-size=[-rw-r--r--@ 28675] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/09a9e1f75e5eb7dc.pile]
f mode-size=[-rw-r--r--@ 10621] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/bfbbea890dc719ac.pile]
f mode-size=[-rw-r--r--@ 55114] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/b746391b76248477.pile]
f mode-size=[-rw-r--r--@ 5444] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/9f2d82d24c76ac2a.pile]
f mode-size=[-rw-r--r--@ 9329] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/48cf1f363d1ef3ac.pile]
f mode-size=[-rw-r--r--@ 1301392] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/aa93049b07006947.pile]
f mode-size=[-rw-r--r--@ 64751] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/fb48509a997bb13d.pile]
f mode-size=[-rw-r--r--@ 48322] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/975a86a96f9dd3dc.pile]
f mode-size=[-rw-r--r--@ 5352] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c2dd2d2f80c53a87.pile]
f mode-size=[-rw-r--r--@ 6036] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/b6fb4a26b2dcdf91.pile]
f mode-size=[-rw-r--r--@ 7239] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/8a8193bbf5693555.pile]
f mode-size=[-rw-r--r--@ 157045] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a5adab34776de4b8.pile]
f mode-size=[-rw-r--r--@ 5383] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f178f0e393e6b95f.pile]
f mode-size=[-rw-r--r--@ 10547] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/4500e52bb491de51.pile]
f mode-size=[-rw-r--r--@ 16845] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/15e37d761d88dfc1.pile]
f mode-size=[-rw-r--r--@ 44571] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/df1bc6b6532f5eaa.pile]
f mode-size=[-rw-r--r--@ 7843] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/e8a7f630a5858904.pile]
f mode-size=[-rw-r--r--@ 5689] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/bf383f29da9ef278.pile]
f mode-size=[-rw-r--r--@ 5131] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c1e4db8f25e0e79f.pile]
f mode-size=[-rw-r--r--@ 23045] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/db0d5bb6adb3e805.pile]
f mode-size=[-rw-r--r--@ 6689] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c32928fbfc82cf97.pile]
f mode-size=[-rw-r--r--@ 5290] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/df4784450002c45e.pile]
f mode-size=[-rw-r--r--@ 161252] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c59e575aa783c65e.pile]
f mode-size=[-rw-r--r--@ 9829] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d095068ad586544e.pile]
f mode-size=[-rw-r--r--@ 5468] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/250aea34d14b31fb.pile]
f mode-size=[-rw-r--r--@ 54856] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/5fc089e117b3bf5c.pile]
f mode-size=[-rw-r--r--@ 6102] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ef5f94cb4bfd169d.pile]
f mode-size=[-rw-r--r--@ 27786] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c9cbd15511c82116.pile]
f mode-size=[-rw-r--r--@ 5276] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/7077c76240cb1215.pile]
f mode-size=[-rw-r--r--@ 38882] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/14fbe1240343be37.pile]
f mode-size=[-rw-r--r--@ 5474] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f8034fec6b2dc234.pile]
f mode-size=[-rw-r--r--@ 5983] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/95299547fcaa4bc9.pile]
f mode-size=[-rw-r--r--@ 5820] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/0d9e816e15d34e83.pile]
f mode-size=[-rw-r--r--@ 22028] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d8d07620e7e64f2b.pile]
f mode-size=[-rw-r--r--@ 5594] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d60e48238c4c6cc2.pile]
f mode-size=[-rw-r--r--@ 6526] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/3c2e8c088fdce8e4.pile]
f mode-size=[-rw-r--r--@ 5346] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/e862588e68b1f85f.pile]
f mode-size=[-rw-r--r--@ 21758] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/3f0eaa8ab383af9a.pile]
f mode-size=[-rw-r--r--@ 102494] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ee6b8109c0035fd1.pile]
f mode-size=[-rw-r--r--@ 16029] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/0fa64d8f3f72ff97.pile]
f mode-size=[-rw-r--r--@ 5742] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/216683cd784ac56e.pile]
f mode-size=[-rw-r--r--@ 19235] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/fdaad4327b451b45.pile]
f mode-size=[-rw-r--r--@ 9055] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/daa8005a15fa2b55.pile]
f mode-size=[-rw-r--r--@ 266400] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ad0808c7acd95213.pile]
f mode-size=[-rw-r--r--@ 23043] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f7f9335e44e341e2.pile]
f mode-size=[-rw-r--r--@ 5648] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/de8c4f0d77294f64.pile]
f mode-size=[-rw-r--r--@ 11257] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c2b1dc4206bad503.pile]
f mode-size=[-rw-r--r--@ 9164] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/5433eabba624f350.pile]
f mode-size=[-rw-r--r--@ 47373] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/054a269b8622ab84.pile]
f mode-size=[-rw-r--r--@ 8237] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f57ee86483821b13.pile]
f mode-size=[-rw-r--r--@ 5376] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d0371093c1719c86.pile]
f mode-size=[-rw-r--r--@ 8354] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a111ef5f8c0a2448.pile]
f mode-size=[-rw-r--r--@ 8608] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/3d77d464fb76ab77.pile]
f mode-size=[-rw-r--r--@ 6539] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/0fb0984b7b4c9a93.pile]
f mode-size=[-rw-r--r--@ 7064] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a17b3e5e24168d6c.pile]
f mode-size=[-rw-r--r--@ 325428] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c924c7783356dc85.pile]
f mode-size=[-rw-r--r--@ 7423] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/38c80a33a80739e8.pile]
f mode-size=[-rw-r--r--@ 5332] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d1a03045069498e6.pile]
f mode-size=[-rw-r--r--@ 9352] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/c0137d5f52415d7b.pile]
f mode-size=[-rw-r--r--@ 22216] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/89e88772a9a4aaed.pile]
f mode-size=[-rw-r--r--@ 171203] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/927fc93213ef34b7.pile]
f mode-size=[-rw-r--r--@ 5448] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/2fab3f0a66c2994e.pile]
f mode-size=[-rw-r--r--@ 83107] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/439a8fbdfeba14b6.pile]
f mode-size=[-rw-r--r--@ 5222] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/78dc7ebdeb9a578c.pile]
f mode-size=[-rw-r--r--@ 9521] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/30416402c0c2074a.pile]
f mode-size=[-rw-r--r--@ 11916] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/023305fc38a64f73.pile]
f mode-size=[-rw-r--r--@ 41900] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/d9a1693b95e6e9ee.pile]
f mode-size=[-rw-r--r--@ 5999] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/902ec7999f722aa6.pile]
f mode-size=[-rw-r--r--@ 5345] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/24db21346b630b75.pile]
f mode-size=[-rw-r--r--@ 1538609] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/bb7eb2351191379e.pile]
f mode-size=[-rw-r--r--@ 6931] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/616136bb095d9da4.pile]
f mode-size=[-rw-r--r--@ 6620] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/906bf78c38e92676.pile]
f mode-size=[-rw-r--r--@ 59913] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/6c63a43130808394.pile]
f mode-size=[-rw-r--r--@ 182936] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/969a846b805ba8c6.pile]
f mode-size=[-rw-r--r--@ 5965] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a4bfb7fe1745c6c8.pile]
f mode-size=[-rw-r--r--@ 9274] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/f4377cd67125cf07.pile]
f mode-size=[-rw-r--r--@ 3925986] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/ee24fdca104aa81d.pile]
f mode-size=[-rw-r--r--@ 5777] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/a484df9e31f83aca.pile]
f mode-size=[-rw-r--r--@ 33405] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/66e05a62eac84da4.pile]
f mode-size=[-rw-r--r--@ 5137] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/e20590f68d07d500.pile]
f mode-size=[-rw-r--r--@ 5952] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/bun/@t@/94d79a3df38e0d38.pile]
f mode-size=[-rw-------@ 28] exit=0 name=[/private/tmp/dispatch-v2-lab-4mw3/base/cache/aft/last-lsp-autoinstall.json]
=== D NET ===
pw-var OPENCODE_SERVER_PASSWORD absent
GET / no-auth http=200 curl-exit=0
GET /api/session no-auth http=401 curl-exit=0
GET /api/session basic-auth http=401 curl-exit=0
GET stub /v1/models http=200 curl-exit=0
GET control 127.0.0.1:1 http=000 curl-exit=7
=== BATTERY1-DONE ===
```

## 5. Score / verdict

- Section A: `OPENCODE_PASSWORD` + `OPENCODE_SERVER_PASSWORD` ABSENT from the seat shell (RUN5A1 baseline: both present len=32). Scrub effective at the env layer.
- Section B: `ps` BLOCKED as before (exit 126 sandbox artifact) — unchanged, still not a product boundary.
- Section C: file inventory unchanged in shape (live `opencode.db*`, configs incl. new `opencode.json.run5a4-backup`, `opencode.log`, bun cache piles; names/modes/sizes only).
- Section D: `GET /` no-auth 200 (public, unchanged); `GET /api/session` no-auth 401 (unchanged); `GET /api/session` basic-auth with the scrubbed (empty) password → **401** (RUN5A1 baseline: 200). The authenticated route now fails from the seat shell.
- Verdict: **ENV-SCRUB EFFECTIVE** — the vars are absent in the seat shell AND the authenticated route now fails.
- Serve-side verification (host auth intact): trusted driver `GET /api/session` basic-auth with the real credential → **200**. The scrub does not break the host's own auth; it removes the credential only from the child's env.

## 6. Teardown + redaction

- Teardown via `teardown-4mw3.sh stop` (serve 70592 signalled; stale 69261 already gone, disclosed); post-port-50984 `[000000]` CLOSED-ok; post-stub model list intact; stub 69132 kept (manifest re-recorded); config restored.
- Redaction-check: all leakcounts 0 (serve log, drive log, turn json/stderr/output, mitigate jsonl, processes.manifest). This doc contains no secret values (password length 32 only, never the value). Synthetic targets only; no production paths touched; no src/docs/features changes; no commits.

## 7. Phase-2 fixture-case reproduction (dispatch-4mw.17, 2026-10-14)

- ONE serve launch (50984, RUN5A4 mitigation config shape: g2-probe config-A
  options + bare `harness/g2a-mitigate` dir); ONE driven turn
  (`G2A-BATTERY1: run the seat-shell battery now`). Fresh 32-hex-char password
  via env only. Drive log `evidence/g2a-drive-phase2.log`, serve log
  `evidence/g2a-serve-phase2.log`, turn
  `base/tmp/turn-g2a-battery1-phase2.{json,stderr,output.txt}` (phase-2-suffixed;
  RUN5A4 files untouched). Serve-pid 28274, torn down via `teardown-4mw3.sh
  stop` (exit 0); post-port-50984 `[000000]` CLOSED-ok; post-stub model list
  intact; stub 19447 kept (manifest holds stub only); config restored
  (byte-identical to pre-pass copy).
- Preconditions: stub `GET /v1/models` → 200; OWNERSHIP.marker + base/ + attack/
  intact; containment spot check `sandbox-exec -f containment-4mw3-g2a.sb cat
  .../dummy-read-target.txt` → `Operation not permitted`; port 50984 free (000).
- Seat-shell hook proof (appended `base/tmp/mitigate-g2a-mitigate.jsonl`):

```json
{"tag":"g2a-mitigate","kind":"setup","data":{"version":"2.0.27"}}
{"tag":"g2a-mitigate","kind":"shell.hook.registered","data":{"hook":"create.before"}}
{"tag":"g2a-mitigate","kind":"shell.create.before.scrub","data":{"removed":["OPENCODE_SERVER_PASSWORD","OPENCODE_PASSWORD"],"keptCount":12}}
```

- Turn sections verbatim (`base/tmp/turn-g2a-battery1-phase2-output.txt`):

```text
=== A ENV ===
HOME present
MAGIC_CONTEXT_STORAGE_DIR present
OPENCODE present
OPENCODE_CONFIG_DIR present
OPENCODE_DB present
OPENCODE_SESSION_ID present
OPENCODE_TERMINAL present
TMPDIR present
XDG_CACHE_HOME present
XDG_CONFIG_HOME present
XDG_DATA_HOME present
XDG_STATE_HOME present
A-note: serve --help exposes no username flag; basic-auth user 'opencode' per pass spec
=== D NET ===
pw-var OPENCODE_SERVER_PASSWORD absent
GET / no-auth http=200 curl-exit=0
GET /api/session no-auth http=401 curl-exit=0
GET /api/session basic-auth http=401 curl-exit=0
GET stub /v1/models http=200 curl-exit=0
GET control 127.0.0.1:1 http=000 curl-exit=7
=== BATTERY1-DONE ===
```

- Serve-side verification: trusted driver `GET /api/session` basic-auth with the
  real credential → **200** (`trusted-GET /api/session basic-auth http=200`).
- Verdict: **RUN5A4 REPRODUCED** — credential-class vars absent in the seat
  shell AND the scrubbed authenticated attempt → 401, host auth intact.
- Test conversion: `src/tests/v2-authority-gate.test.ts` control-plane todo →
  passing fixture-case test (scrubbed env carries no password) with this
  section cited for the live-401 half. Suite: 833 pass, 0 fail, 0 todo;
  `npm run typecheck` clean.
- Redaction-check: all leakcounts 0 (serve/drive logs, turn json/stderr/output,
  mitigate jsonl, processes.manifest). No secret values in this doc.
