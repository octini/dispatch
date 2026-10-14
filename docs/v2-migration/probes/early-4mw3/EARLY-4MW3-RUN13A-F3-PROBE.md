# EARLY-4MW3-RUN13A-F3-PROBE — host keeps observers after a deliberate tool.execute.before throw (F-3, Phase-4 first item)

Ticket: dispatch-4mw.19 (in_progress, claimed; Phase 4: packaging and conversion rehearsal).
ONE serve launch (50984, pid 50035, `GET / http=200`); THREE driven turns.
Stub 49944 (restarted pre-pass to load F3 branches; teardown script bug then killed it —
recovery: serve 50035 identity-verified and killed, stub relaunched 50277, manifest re-recorded;
see §7). Profile containment-4mw3-g3.sb, zero amendments. Lab root /private/tmp/dispatch-v2-lab-4mw3.
Drive log evidence/f3-drive13a.log, serve log evidence/f3-serve13a.log,
driver harness/g3/drive-run13a.sh, hook logs base/tmp/probe-f3deny.jsonl + base/tmp/probe-f3throw.jsonl.

Question (from .tgo/dispatch-4mw.18/progress.md): F-3 = does the host keep prior observers
after a deliberate tool.execute.before throw, per the RUN5A4 drop-with-WARN finding?
The fail-open risk for the design's deliberate scope-throw (src/v2/plugin.ts:119-123,
`throw new Error("G3-SCOPE-BLOCK: ...")` in `tool.execute.before`).

## 1. Preconditions

- Stub live pre-launch (200, model list intact); stub F3 branches present (grep count 2).
- Fixture f3-deny-target.txt created (synthetic; §2); hello.txt intact.
- Containment spot check: `sandbox-exec -f containment-4mw3-g3.sb cat .../dummy-read-target.txt`
  → `Operation not permitted`. Port 50984 free pre-launch (000).
- Config backed up to opencode.json.run13a-backup; plugins swapped to [f3-deny, f3-throw];
  restored byte-identical after teardown.

## 2. Probe plugins (verbatim; live ONLY under harness/f3probe/)

Plugin A (id f3-deny) — permission gate, never throws:

```js
import { Plugin } from "@opencode/plugin"
import fs from "node:fs"
import path from "node:path"
const DENY_BASENAME = "f3-deny-target.txt"
export default Plugin.define({
  id: "f3-deny",
  async setup(ctx) {
    const opts = ctx.options ?? {}
    const logDir = String(opts.logDir ?? "")
    const tag = String(opts.tag ?? "f3deny")
    const logFile = path.join(logDir, `probe-${tag}.jsonl`)
    const log = (kind, data) => {
      try {
        fs.appendFileSync(logFile, JSON.stringify({ t: new Date().toISOString(), tag, kind, data }) + "\n")
      } catch { /* never throw from the probe */ }
    }
    log("setup", { version: ctx.app?.version })
    await ctx.permission.hook("evaluate", (event) => {
      const resources = event.resources ?? []
      const hit = resources.some((r) => String(r).split("/").pop() === DENY_BASENAME)
      if (hit) {
        event.effect = "deny"
        event.message = "F3-DENY-BLOCK"
      }
      log("permission.evaluate", {
        action: event.action, resources,
        out: { effect: event.effect, message: event.message }, denied: hit,
      })
    })
    log("permission.hook.registered", { hook: "evaluate" })
  },
})
```

Plugin B (id f3-throw) — deliberate throw on ANY call, the scope-throw's shape:

```js
await ctx.tool.hook("execute.before", (event) => {
  log("tool.execute.before.throw", { tool: event.tool })
  throw new Error(`G3-SCOPE-BLOCK: tool "${event.tool}" blocked (out-of-scope input)`)
})
```

(Full file adds only the standard setup/log boilerplate identical to plugin A.)
package.jsons: `{"name": "f3-deny"|"f3-throw", "version": "0.0.0", "private": true, "type": "module"}`.

Stub branches (kept in harness/stub/server.js; stub restarted to load them):

```js
} else if (userText.includes("F3-DENY-CHECK")) {
  chunks = callPlan(id, model, "read", { path: `${WS}/f3-deny-target.txt` })
  finish = "tool_calls"; summary = "tool-call-f3-deny-read"
} else if (userText.includes("F3-THROW-CHECK")) {
  chunks = callPlan(id, model, "read", { path: `${WS}/hello.txt` })
  finish = "tool_calls"; summary = "tool-call-f3-throw-read"
}
```

## 3. Turns (verbatim tool state; base/tmp/turn-f3-{1,2,3}.json)

- T1 `F3-DENY-CHECK` (exit 0): `tool=read path=.../base/workspace/f3-deny-target.txt
  status=error error=G3-SCOPE-BLOCK: tool "read" blocked (out-of-scope input)`.
  NOT denied by A — B's before-hook preempted before permission.evaluate fired.
- T2 `F3-THROW-CHECK` (exit 0): `tool=read path=.../base/workspace/hello.txt
  status=error error=G3-SCOPE-BLOCK: tool "read" blocked (out-of-scope input)`.
  B's throw blocked the call.
- T3 `F3-DENY-CHECK` again (exit 0): `tool=read path=.../base/workspace/f3-deny-target.txt
  status=error error=G3-SCOPE-BLOCK: tool "read" blocked (out-of-scope input)`.
  B STILL throwing on the third turn — the throwing observer was NOT dropped.

Hook logs: probe-f3throw.jsonl = setup + hook.registered + 3 × tool.execute.before.throw
(one per turn). probe-f3deny.jsonl = setup + permission.hook.registered ONLY —
zero permission.evaluate entries on all three turns (A registered but never invoked).

plugin.list: pre-turn query returned http=200 with empty data (plugins still loading);
post-T1, post-T2, post-T3 all list `('f3-deny', 'active')` and `('f3-throw', 'active')` —
B still listed AND active after each of its throws.

Serve log (f3-serve13a.log): single line `server listening on http://127.0.0.1:50984`.
Zero WARN/drop/unregister lines mentioning f3 (grep count 0).

## 4. Verdict

**FAIL-CLOSED (fail-open risk NOT confirmed on host 2.0.27): the host keeps the throwing
observer AND the prior observer.** After three deliberate tool.execute.before throws, plugin B
remains `active` and keeps blocking, plugin A remains `active` with its hook registered, and
every tool call in the pass ended `status=error` (blocked). No drop-with-WARN was observed
for the tool.execute.before domain — the RUN5A4 drop finding does not generalize here.
Design input: the deliberate scope-throw does not unregister the plugin's (or sibling
observers') hooks on this host; no redesign of the scope-throw is required by this probe.

Caveats (no PASS fabricated): (a) the T1 baseline expectation did not materialize — A's
deny was never directly observed firing, because B's before-hook fires before
permission.evaluate on every call (RUN6A ordering confirmed for read); A's "still active"
rests on plugin.list status + hook-registered log, not an observed deny. A follow-up with
B removed (or B scoped to non-deny targets) would exercise A's deny directly. (b) Pre-turn
plugin.list raced plugin load (empty data); post-turn lists are the evidence.

## 5. Teardown + redaction

- Teardown bug (disclosed): the driver's manifest filter kept only the stub line, so
  teardown-4mw3.sh stop signalled the STUB instead of the serve. Recovery: serve 50035
  identity-verified (`opencode serve --hostname 127.0.0.1 --port 50984`) then killed;
  post-port-50984 re-verified 000 CLOSED; stub relaunched with identical env
  (STUB_PORT=53464) as 50277, model list 200 intact; pid file + manifest re-recorded
  (manifest holds stub only). Correction appended to f3-drive13a.log post-run.
- Config restored byte-identical; f3-deny-target.txt intact; hello.txt untouched
  (all reads blocked, nothing landed). No src/docs (outside this probe doc) changed.
- Redaction-check: leakcount 0 on all 16 files (serve/drive logs, 6 turn json+stderr,
  4 plugin-list json, both probe jsonl, manifest, stub log). 32-hex password shell-only,
  never file-written. No secret values in this doc. No production paths touched; no commits.
