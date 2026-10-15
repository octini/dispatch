# Pilot findings — Dispatch V2 supervised pilot

Record of pilot findings: verbatim symptom, root cause, fix, evidence.
Ticket parent: `dispatch-4mw`.

## Finding #1 — Dispatch agents absent from V2 agent list (dispatch-4mw.24)

Status: fixed + verified 2026-10-15.

### Verbatim symptom

User launched `pilot-opencode` from `workspace/pilot-ledger` and saw only
Build + Plan in the agent list — no Dispatcher/Writer/Seeker/Expert.

Pre-fix evidence (pilot env, 2026-10-15, service running on 49375):

- `pilot-opencode debug agents` IDs:
  `build mode=primary hidden=False` (visible),
  `plan mode=primary hidden=False` (visible),
  `explore mode=subagent hidden=False`, `general mode=subagent hidden=False`,
  plus hidden maintenance (`compaction`, `title`, `summary`, `historian`,
  `dreamer*`). No `dispatcher`/`writer`/`seeker`/`expert`.
- `pilot-opencode debug config`: the pilot `config/opencode.json`
  contained NO `agents` key and NO `default_agent` (plugins + exa MCP only).

### Root cause

(i) Port gap + (iv) V2 mechanics constraint — with (iii) pilot config
missing as the consequence. (ii) is false (nothing defined-but-inactive).

- (i) The port never defined host agents: `src/v2/seats.ts` is seat DATA
  only, `src/v2/plugin.ts` registers shell/permission/tool hooks only, and
  no module anywhere writes host agent definitions. `src/v2/server-package.ts`
  already declares the posture (`agentProvisioning: "config-files"`).
- (iv) V2 plugins CANNOT add agents: the documented agent API
  (`https://opencode.ai/v2/docs/build/plugins/`, Agent section) exposes
  `ctx.agent.transform` with `list/get/default/update/remove` and NO `add`
  (unlike the skill/command/tool editors). PLAN §4 + §6 record this
  ("documented `ctx.agent.transform` edits existing agents and has no `add`
  method"; "install/define agents through verified config"). The product's
  install/bootstrap must therefore write config-level agents.
- (iii) The pilot `config/opencode.json` registered plugins + exa MCP with
  no agent definitions — the expected outcome of the above, not a separate
  setup mistake.

V2 mechanics (per `https://opencode.ai/v2/docs/agents/` + config schema
`https://opencode.ai/config.json`): custom agents come from the config
`agents` map (or `.opencode/agents/*.md`); `mode` is `primary`/`subagent`/
`all`; `default_agent` must exist, be visible, and support primary use
(fallback: `build`, then first visible primary); builtins are `build`+
`plan` (primary) and `general`+`explore` (subagent).

### Fix

Mechanism: config-level `agents` + `default_agent`, GENERATED from
`seats.ts` — not hand-hacked, not plugin registration.

- New `src/v2/agents.ts`: builds the four definitions from
  `DISPATCH_SEATS` (+ `STYLE_CORE`/`SEAT_OVERLAYS` for system prompts).
  Dispatcher = primary; Writer/Seeker/Expert = subagent (delegation
  launches them as child sessions). No `model` pins (F7-MP-10: Pi-era pins
  do not transfer; SKUs re-pin via the live picker at build — agents
  inherit the session model until then). Permissions: Dispatcher denies
  `edit *` + `shell *` (typed-tools-only) and allows `subagent` only to
  writer/seeker/expert; Writer denies `subagent *` (no nested delegation)
  with edits/shell scope enforced by the plugin gate; Seeker/Expert deny
  `edit *` + `subagent *`, with their read-only shell gaps enforced by the
  plugin `permission.evaluate` gate (not duplicated in config, to avoid
  drift). `default_agent: dispatcher` (settled §10.1); `build.disabled:true`
  (gated — outside normal selection unless explicitly enabled in a
  separately bounded mode); native `plan` untouched (separate read-only).
- New `src/tests/v2-agents.test.ts`: 11 cases (generation source, modes,
  default, build gate, no pins, per-seat permissions, system prompts,
  unknown-seat throw).
- Pilot activation (pilot root only, NOT repo source):
  merged the generator output into
  `/Users/ryan/opencode/dispatch-pilot/config/opencode.json`
  (`default_agent` + `agents`), then `pilot-opencode service restart`.
- Follow-up (NOT this ticket): F9 installer wiring so setup writes the
  generated config on `step4-agents` (product install path).

### Evidence

- `npm run build` + `npm run typecheck`: clean.
- `node --test dist/tests/v2-agents.test.js`: 11/11 pass.
- Full suite `npm test`: 1226/0/0 (1215 pre-existing + 11 new).
- Post-restart `pilot-opencode debug agents` IDs (verbatim):
  `dispatcher mode=primary hidden=False` (visible),
  `plan mode=primary hidden=False` (visible),
  `writer mode=subagent hidden=False`, `seeker mode=subagent hidden=False`,
  `expert mode=subagent hidden=False`, `explore`/`general` unchanged,
  `build` absent (disabled gate holds); hidden maintenance unchanged.
  Total 16 entries (was 13: −build +dispatcher/writer/seeker/expert).
- Post-restart `debug config` (pilot `opencode.json` source):
  `default_agent: dispatcher`, `agents: [build, dispatcher, expert,
  seeker, writer]`.
- TUI check for the user (not run by agent): source
  `/Users/ryan/opencode/dispatch-pilot/pilot-env.sh`, cd
  `workspace/pilot-ledger`, run `pilot-opencode`, open the agent selector —
  expect `dispatcher` (default) alongside `plan`; `build` stays unlisted.
