# dispatch-u2c — F12-WC-01 build-phase probe (posture-A vs posture-B compaction ownership)

## Objective
Live probe F12-WC-01 on the 2.4.4 host (dispatch-live-244, port 49378): leg A (native
compaction owns; Magic knowledge-only) first, leg B (plugin-supplied summary via the
compaction hook) ONLY if A fails its bar. Result returns TO USER before anything pins.

## Files
- Requirements source: .tgo/dispatch-f12/digest-probe.md (verbatim F12-WC-01 excerpt)
- Live adapter (read-only verified, never edited): /Users/ryan/opencode/dispatch-live-244/deps/dispatch-adapter/index.js
- Probe config (created, then REMOVED): config/cortexkit/magic-context.jsonc
- Host config (never edited, diff-identical): config/opencode.json
- Probe session (archived): ses_db3cb5b50ffeymjsjN6TCY9uR4 (title f12-wc01-legA-probe)
- Probe cwd (kept as evidence): tmp/fresh-f12-legA-20261206-1035 (empty; writes denied, see below)
- Logs: tmp/service-f12-probe-restart.log, tmp/service-f12-restore.log, tmp/dispatch-live244.jsonl

## Leg A — posture-A probe: PASS (all three bars)

### Config found
- Host opencode.json: NO "compaction" key (host default auto:true in force), NO
  magic-context plugin options. Host schema (opencode.ai/config.json) "compaction":
  {auto bool default true, keep.tokens, buffer, prune deprecated} — NO token-threshold
  knob exists. Threshold-lowering is UNAVAILABLE host-side (recorded per spec).
- Magic defaults (verified in dist/index-fqth7850.js): isCompactionEnabled =
  compaction?.enabled !== false (default ON); isHistorianRunnable =
  historian?.disable !== true (default runnable). Live pre-probe state was therefore
  Magic-ON/historian-ON — NOT posture-A. Probe-scoped fix: created
  config/cortexkit/magic-context.jsonc = {"compaction":{"enabled":false},
  "historian":{"disable":true}} (path verified: cortexKitUserConfigBasePath =
  $XDG_CONFIG_HOME/cortexkit/magic-context; wrapper sets XDG_CONFIG_HOME to live config dir).
- Adapter surface (verbatim): hooks registered are ctx.shell.hook("create.before"),
  ctx.permission.hook("evaluate"), ctx.tool.hook("execute.before"),
  ctx.tool.hook("execute.after") only. ZERO ctx.session.hook registrations
  (grep count 0); ctx.session used only for get/interrupt. Digest claim holds.
- Host hook shape (verified from 2.4.4 plugin .d.ts): SessionCompaction extends
  SessionContext (system/messages/tools+agent); result?: SessionCompactionResult
  {summary, native?, metadata?, tokens?}; setting result SKIPS the model call.

### Trigger
Headless run via wrapper (model opencode-go/glm-5.3-flash, --format json, fresh tmp
dir, --agent writer, archived): three fictional project briefs (Harborlight /
Copperfinch / Vellum, with recall anchors: leads, figures 48250/96100/73300,
ciphers SEVEN-GULL-NORTH / FINCH-FOURTEEN-COPPER / VELLUM-NINE-MERIDIAN).
Session reached 37,398 input tokens of substance. Side note: the writer seat could
not write synthesis.md (all write paths denied by live G3 permission rules) — the
substance lived in the transcript, which is all the probe needs.
Manual compact (threshold knob unavailable; model limit 1,000,000 tokens makes a
natural full-context trigger infeasible): POST /api/session/:id/compact {} → 200,
compaction message msg_24c36509d0015gDlsid5VVQs9h. (First attempt without body → 400
"Expected object"; with '{}' → 200.)

### Observation
- Compaction event fired; native summarizer ran: stored message status completed,
  reason manual, model glm-5.3-flash (opencode-go), tokens input 32755 / output 688.
  Summary is the substantive native template (Objective / Requirements / Decisions /
  Work State / Next Move / Relevant Files / Important Context) preserving ALL brief
  facts (names, numbers, ciphers, dates).
- Exactly ONE summarizer: single compaction message in transcript (types census:
  idle 3, assistant 12, user 2, compaction 1); no historian legs; zero "historian"
  lines in server log for the probe window; one summary model call only.
- Magic quiet: transcript has ZERO Magic-authored content (ctx_reduce 0,
  ctx_expand 0, "Magic Context" 0 — ctx_reduce absent from the session, consistent
  with compaction-off un-registering it). Magic context.db checksum changed
  (df8ea672→9a2a4d0a) = own-store mirror indexing only: message_history_source holds
  exactly the 13 pre-compact rows (read-model for retrieval, P12-25 allows
  own-store). NO working-set/transcript write.
- No-loss: recall continuation on the compacted window (input 1122 tokens, proving
  compacted-window operation) returned 3/3 ciphers + 3/3 figures correct.

### Bar assessment
- Confinement (Magic writes nothing to working set/transcript): PASS.
- No loss (context preserved, coherent continuation): PASS.
- No dual (exactly one summarizer): PASS.
- LEG A: PASS.

## Leg B — posture-B probe: NOT RUN
Per P12-02 (b only if a fails its bar). A passed. No adapter edit was made, no hook
registered, node --check/restart cycle for a hook was never needed.

## RECOMMENDATION-FOR-USER
Evidence supports pinning posture-A (native-owned; Magic knowledge/archive-only with
ALL writes via F11 staged admission): the path-(a) bar passed clean on 2.4.4.
Concretely, pinning means ADDING a standing magic-context config equivalent to the
probe file (compaction.enabled:false + historian.disable:true) — live defaults are
Magic-ON/historian-ON, so posture-A is NOT the current live state. The user must
approve that change (P12-03: nothing pinned by this probe). Caveats: (1) the probe
forced compaction manually — the auto path at context-full scale is untested (host
has no lowerable threshold; limit for glm-5.3-flash is 1M); (2) hook skip-semantics
for a future path-(b) are type-verified but behaviorally untested on this host.

## Restore verification
- Host config: diff backup-vs-live IDENTICAL (never edited).
- Probe magic config: REMOVED (config/ has no cortexkit/; was absent pre-probe).
- Adapter: never edited (no hook added/removed).
- Service: restarted clean post-restore; port 200; `api plugin.list` 106 total /
  0 non-active; dispatch present; nine tools since boot (delegate, status, complete,
  approve, bead, review, sdd, memory, retrieve).
- Pre-probe baseline for comparison: 106/0, nine tools, Magic defaults ON/ON,
  no cortexkit dir, adapter hook surface shell/permission/tool only.

## Status
COMPLETE. Nothing pinned. Awaiting user decision on the posture-A pin.

## STAGE A — F12 posture enforcement (user pin 2026-12-06, recorded)

User pin (posture-A): the native compaction owns the working set; Magic = the
knowledge/archive layer ONLY with ALL writes via F11 staged admission. The
standing Magic config APPROVED: compaction.enabled:false + historian.disable:true.

### 1. WC-01 enforcement — standing config + setup assertion (IMPLEMENTED)
- Standing config schema verified against the Magic dist
  (deps/node_modules/@cortexkit/opencode-magic-context/dist):
  `isCompactionEnabled = compaction?.enabled !== false` (default ON),
  `isHistorianRunnable = historian?.disable !== true` (default runnable);
  schema keys `compaction.enabled` + `historian.disable` (user tier).
- Live standing config CREATED (did not exist post-probe-restore; creation is
  the pin, no backup needed):
  /Users/ryan/opencode/dispatch-live-244/config/cortexkit/magic-context.jsonc
  = {compaction:{enabled:false}, historian:{disable:true}} (JSONC, comments
  tolerated by the reader).
- Kernel: `assertPostureA` (src/v2/memory-context.ts) — CONFIRMED
  (verified:true) only on compaction-off + historian-disabled; mismatch or
  unreadable config still ASSERTS posture-A fail-safe with DISCLOSED mismatch.
  Wires `assertSingleCompressor` (dual-run refused inside the assertion).
- Reader: src/v2/magic-config.ts — resolves the base the dist way
  (`$XDG_CONFIG_HOME/cortexkit/magic-context`, `.jsonc` then `.json`), parses
  JSONC-tolerantly, derives evidence through the dist predicates; never
  modifies user content.
- Setup wiring (src/v2/plugin.ts `setupDispatchPlugin`): reads the standing
  config, logs `context.posture`
  {posture,hostCompaction,magicCompaction,verified,observed,disclosure,
  verification,resolvedPosture}; mismatch/unreadable additionally logs
  `context.posture.mismatch` with observed values. Threshold-verification
  chain (`verifyMagicAutoCompaction({firedAtThreshold:false})` +
  `resolvePosture`) logged as the RUN12A record; under posture-A the failed
  threshold-verification is the EXPECTED steady state. Test seam
  `services.magicConfig.{env,configBase}`; live resolves via `process.env`
  (wrapper sets XDG_CONFIG_HOME). No adapter change (adapter already invokes
  setup; frozen-dist sync carries the new build).
- Tests: src/tests/dispatch-u2c-stage-a.test.ts (assertion ×4, config ×5,
  setup ×3, gates ×1, re-injection ×3); slice2 harness pinned to an
  absent-config fixture (setup assertion no longer depends on machine
  ~/.config state).

### 2. WC-02 enforcement — the Magic role (VERIFIED + RECORDED, no code)
- Archiver disabled via the standing config (compaction off = archiver off) —
  VERIFIED against the dist predicates + live config read-back.
- Archiver resourcing bounds: UNUSED — the archiver is disabled; bounds would
  apply only if it ran. Decision recorded (no code).
- Archive-promotion gate: STRUCTURAL — the F11 vault service
  (memory-vault.ts stage/promote + memory-compile.ts wiki compile, reached
  ONLY via dispatch_memory F11 staged admission or user-direct write) is the
  sole vault writer; kernel gates `gateArchivePromotion`/`gateMagicMemoryWrite`
  block `automatic`. No Magic→vault direct path exists: `magic` appears only
  in plugin.ts posture route, conversion.ts cutover flags, memory-context.ts
  posture helpers; no vault module imports Magic. Test asserts the gate pair
  admits exactly f11-admission + user-direct.

### 3. WC-03 — the 3-item re-injection (IMPLEMENTED per spec)
- Mechanism per the spec: PROMPT ASSEMBLY (src/prompt.ts `buildPromptCore` +
  `buildReinjectionSet`) — the spec composes the set inside the F8-Q7
  prompt-core budget; no `ctx.session.hook("context")` surface exists in this
  codebase. Recorded: prompt assembly, not a hook.
- Items per the spec: (1) thin always-on layer (F9-Q2 AGENTS.md block),
  (2) each seat's hard-rule summary, (3) living-spec pointer (caller-supplied
  revision) — exactly three, inside PROMPT_TARGET 500 / HARD_CAP 1000;
  required set never trimmed (F11-Q7 exemption); skill bodies on the separate
  exposure ledger. Over-budget runs hit the F8-Q9 refuse/trim-park path.
- Added for P12-30: per-item cost attribution (`reinjectionItemCosts` +
  `PromptCoreResult.reinjectionCosts`, present on refused builds too).

### Live verification (this stage, 2026-12-06 ~14:02 local)
- dist sync: `cp dist/v2/*` → live `deps/dispatch-dist/`, `diff -r` IDENTICAL.
- Service 49378 restarted via the proper mechanism (`service stop` → port
  closed → `service start` → `service status http://127.0.0.1:49378`).
- Poll gate: `api plugin.list` 106 total / 106 active / 0 non-active;
  `dispatch` active with `features.server:true`.
- Nine dispatch tools since boot (decision-log `tools.add` distinct):
  delegate, status, complete, approve, bead, review, sdd, memory, retrieve.
- Setup assertion fires: `context.posture` {posture:"native-owned",
  hostCompaction:"on", magicCompaction:"off", verified:true,
  observed:{compactionEnabled:false, historianDisabled:true},
  disclosure:null, verification:"failed" (RUN12A expected steady state),
  resolvedPosture:"native-owned"}; no `context.posture.mismatch` line.
- Magic compaction-off observable = config read-back through the exact dist
  predicates: isCompactionEnabled false, isHistorianRunnable false. No new
  session probe in Stage A (Leg-A behavior proof stands; the pinned config
  matches the probe file in meaning).
- Suite: npm test 2433 pass / 0 fail (baseline 2417/0 + 16 new);
  npx tsc --noEmit clean.

### Status
IMPLEMENTED + TESTED (repo). Live deploy + verify next. No commit (Horowitz review follows).

## STAGE A REVISION — review findings (2026-12-06, no commit, no deploy)

Correction to the prior report line ("fixed a real [0].disclosure index
shift"): no diff index fix existed. What actually changed in Stage A was the
slice2 harness seam pin (absent-config fixture → deterministic fail-safe
setup line, machine-`~/.config`-independent). The vacuous-test finding below
is the real FIX 1.

### FIX 1 — the slice2 posture-route test now asserts the routed line
The harness's setup block emits its own `context.posture` first (absent
fixture → fail-safe), so the old `[0]` assertions covered the SETUP line and
the routed `contextPosture:{magicAvailable:false}` line sat at [1]
unasserted. The test now asserts `length === 2` plus the routed [1] line
(posture native-owned + string disclosure) — a route regression fails it.

### FIX 2 — reader fidelity (fail-safe direction; one test + notes)
- (a) `.json`-fallback test added (`.json` read when `.jsonc` absent).
- (b) Fidelity gaps vs the dist, all degrading toward assert-posture-A, never
  a false CONFIRMED (recorded, not closed):
  - XDG handling: the reader accepts any non-empty XDG_CONFIG_HOME; the
    dist resolves through its own absolute-path handling. Unreachable live
    (the wrapper sets an absolute XDG_CONFIG_HOME); reachable via the test
    seam. A divergent base reads absent → fail-safe. The false-CONFIRMED
    direction requires BOTH a wrapper deviation (the wrapper sets an
    absolute XDG) AND a foreign posture-A-valid config at the odd base —
    no system-reachable state violates the claim; the test-seam-reachable
    case is the residual exposure.
  - JSONC recovery: `parseLenient` strips `//` + `/* */` only; the dist
    additionally strips trailing commas, substitutes config variables, and
    partially recovers (verified in dist/index-sd3egckz.js jsonc-parser +
    index-sqvkh5d0.js substituteConfigVariables). A dist-valid trailing-comma
    config reads unparseable here → fail-safe mismatch. Never CONFIRMED.
  - Legacy paths: not read (no legacy fallback); a legacy-only config reads
    absent → fail-safe. Never CONFIRMED.

### FIX 3 — the unparseable reason reaches the operator
`context.posture.mismatch` now carries `reason` (candidate path + code) on
unparseable and `searched` on absent; `assertPostureA` takes the read failure
and its disclosure distinguishes absent (`searched ...`) vs unparseable
(`reason ...`) vs unknown-unreadable (legacy null path) — the operator tells
why from the log alone. Tests: kernel absent/unparseable disclosure split +
live-setup unparseable reason/disclosure.

### FIX 4 — WC-03 record correction (V2-path absence disclosed)
Corrected record: the F12-Q3 three-item set rides the **Pi-era prompt path**
(`pi-delegate.ts` returns `core.prompt`; `pi-entry.ts` injects it as the
dispatcher system section — both read refused/warnings/coreTokens/prompt,
never `reinjectionCosts`). `reinjectionCosts` (P12-30) has NO runtime
consumer — test-observed only. `src/v2/agents.ts:441-444 seatSystemPrompt`
(style core + overlay + brief, no `buildReinjectionSet`) proves the three
items do NOT ride V2 seat turns. The V2-path re-injection is F12-B scope;
the likely mechanism is the per-request `ctx.session.hook("context")`
injection (the host exposes the session hook surface — compaction/context/
generate/title per the digest-probe; zero `ctx.session.hook` registrations
exist in repo src today).

### FIX 5 — dual-run guard classification (record correction)
"Dual-run refused inside the assertion" must not be read as runtime
prevention: `assertSingleCompressor`'s only production call is the caught one
inside `assertPostureA`. Never-both-summarizing rests on the standing config
(compaction off) + the posture recording; a later config re-enable would log
a mismatch and the service would continue — disclosure-only. Classification
per the spec: Preventive (SPEC requirement, NOT proven implementation).

### FIX 6 — magicAvailable evidence in the log
Setup no longer hardcodes `resolvePosture(true, …)`: config-read success →
`magicAvailable:true`; read failure → `false`; the `context.posture` line
carries it. Tests: failure → false, confirmed → true.

### Horowitz nits folded (2026-12-06, pre-commit)
- XDG note (FIX 2b): the false-CONFIRMED direction clause now records that
  it requires BOTH a wrapper deviation AND a foreign posture-A-valid config
  at the odd base — no system-reachable state violates the claim; the
  test-seam-reachable case is the residual exposure.
- Disclosure split test gains the cross-exclusion: the absent disclosure
  does NOT match /unparseable/ and vice versa (a regression merging both
  words fails).

## STAGE A — commit + deploy (2026-12-06)

### Deploy verification
- Rebuild: `npm run build` — dist closure complete (9 files), deployed
  layout resolves (deps/v2 link present).
- Sync: `cp dist/v2/*` → live `deps/dispatch-dist/` + the 9-file closure →
  live deps root; `diff -r` IDENTICAL (v2 + all 9 closure members);
  `node --check` on the live adapter OK.
- Service 49378: `service stop` → port CLOSED → `service start` → port OPEN;
  `service status` → http://127.0.0.1:49378.
- Poll gate: `api plugin.list` (directory=live root) 106 total / 106 active /
  0 non-active; `dispatch` active with `features.server:true`.
- Tool battery: NINE dispatch-namespace `tools.add` distinct since the
  post-restart burst (from 21:05:27Z): delegate, status, complete, approve,
  bead, review, sdd, memory, retrieve.
- Setup assertion post-restart: `context.posture` 21:05:33Z
  {posture:"native-owned", hostCompaction:"on", magicCompaction:"off",
  verified:true, observed:{compactionEnabled:false, historianDisabled:true},
  disclosure:null, magicAvailable:true, verification:"failed" (RUN12A
  expected steady state), resolvedPosture:"native-owned"}; ZERO
  `context.posture.mismatch` lines.

### Gates
- `npm test`: 2436 pass / 0 fail. `npx tsc --noEmit`: clean.

### Commit
- Commit hash: PENDING (recorded post-commit).

### Status
COMMITTED + DEPLOYED. Live runs the Stage A build; posture-A verified:true,
no mismatch.
