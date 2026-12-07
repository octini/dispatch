# dispatch-92j — README draft

## Objective
Draft the GitHub release-prep README at repo-root README.md. No commit.

## Touch set
- `README.md` (new; no root README existed — nothing preserved, nothing replaced)

## Decisions
- Capability states report the as-built (`src/v2/`, live 2.4.4 root, `src/tests/`) over the stale Stage-B "FUTURE" banners in `docs/features/*.md`; the README says so up front.
- `KNOWN_VISION_DRIFT` (2 strings): zero grep hits — listed no strings rather than inventing them.
- "input-blind" canary language: phrase absent from repo — described plainly (repeat-call canary open question + decision-log record surface).
- License section selects nothing; records the missing LICENSE file + signed 2026-09-29 review + awaiting Option-B addendum.

## Blockers
- `write`/`edit` tools down (aft.db format 29 vs reader 18); wrote via shell heredoc. Retry native tools next session.

## Status
Complete — draft on disk, uncommitted. Review follows; push waits for user decisions (LICENSE, AGPL addendum signature, product split).

## Scrub (release prep, items 1-9) — executed, uncommitted

Baseline before scrub: `npm test` 2877 pass / 0 fail.

### Item 1 — .beads/interactions.jsonl (78 `ryangking` + `/Users/ryan` rows, verified by count)
- Root `.gitignore` += `.beads/interactions.jsonl`; `git rm --cached .beads/interactions.jsonl`. Worktree file kept (local tracker state).

### Item 2 — .cortexkit/
- Nothing under `.cortexkit/` was tracked (`git ls-files .cortexkit` empty; content already ignored by `.cortexkit/.gitignore`). Root `.gitignore` += `.cortexkit/` (closes the "no root rule" gap — silences the `?? .cortexkit/` status entry).

### Item 3 — .beads local config/state
- Root `.gitignore` += `.beads/config.yaml`, `.beads/metadata.json`, `.beads/last-touched`, `.beads/.local_version` (last two already covered by `.beads/.gitignore`; root rules duplicate deliberately for release-review visibility).
- `git rm --cached .beads/config.yaml .beads/metadata.json` (both were tracked; `last-touched`/`.local_version` were never tracked — no untrack needed).

### Item 4 — test fixtures (semantics preserved; per-file suite runs green after each)
- `v2-authority-gate.test.ts:480-481,684-685`: `P`/`WS` now derived — `WS = path.join(os.tmpdir(), "dispatch-fixture-ws")`, `P = path.join(WS, "dispatch-live-244")`. P≠WS split and P-under-WS structure pinned by the tests are unchanged; no assertion references the literal prefix. (+ `node:os`/`node:path` imports)
- `dispatch-4sk-sdd-stage-c.test.ts:657-658`, `dispatch-4sk-sdd-stage-b-rev1.test.ts:401-402`: `ADAPTER_URL` now `pathToFileURL(path.join(process.env.DISPATCH_LIVE_ROOT ?? path.join(os.homedir(), "opencode", "dispatch-live-244"), "deps/dispatch-adapter/index.js")).href`. DEVIATION from audit letter ("temp-dir file:// URLs"): a temp-dir URL would point at a nonexistent file and break the tests. Env-based root with homedir fallback loads the identical live-adapter bytes (same merge function under test, zero hardcoded personal path). Local default resolves to the same file as before.
- `v2-shell-uyu.test.ts:50`: absolute-path destructive operand now `` `rm -rf ${os.tmpdir()}/dispatch-fixture/tmp/x` `` (same deny class as neighbors `/tmp/x`, `/usr`).
- `v2-shell-7xo.test.ts:63-64`: absolute bun path now via `BUN_ABS = `${os.homedir()}/.bun/bin/bun test`` (env-based per audit; the plain `bun test` form stays in the allow test — using it for the deny case would have inverted the test).
- `pi-delegate-f5.test.ts:441`: `dispatcherCtx(process.cwd())` (repo root at test time; cwd value never reaches assertions — plan-gate fires first, `runner.calls === 0` unchanged).
- Affected-files run after edits: 321 pass / 0 fail (9 files: authority-gate, shell-uyu, shell-7xo, pi-delegate-f5, stage-c, stage-b-rev1, pi-bridge, beads-tools, tracker).

### Item 5 — docs rewrites (`/Users/ryan` → `$HOME` prefix; distinctions preserved)
- Files: LIVE-INSTALL.md, PILOT-RUNBOOK.md, pilot-runs T1/T3–T11 (T2 has no occurrences), probes early-4mw3 6 files with occurrences, DECISIONS.md (:1651, sole occurrence), PIN-RECORD.md (436,438,440,481,483 + :732 same-file occurrence included).
- Chose `$HOME`-prefix substitution over `<live-root>` so evidence distinctions survive (`dispatch-live` vs `dispatch-live-244` vs `dispatch-pilot-v230` stay distinct; the `~/.opencode`-ancestor reasoning in RUNBOOK:41 stays readable).
- Identifiers: RUNBOOK `user ryan` → `user <user>`, `` `opencode 88920 ryan` `` → `` `opencode <pid> <user>` `` (bare `PID 88920` evidence refs kept); LIVE-INSTALL:63 `(uid 501 ryan,` → `(uid <uid> <user>,`; RUN1:14 `owner-uid=501 owner-user=ryan` → `owner-uid=<uid> owner-user=<user>`; `trans-genderian-orchestra` → `<legacy-plugin>` (RUN16:58, LIVE-INSTALL:181, RUNBOOK:41 all occurrences).
- Residual check on all touched docs: zero `/Users/ryan`, zero plugin id, zero bare identifiers.

### Item 6 — fixture assignee
- `ryangking` → `testuser` (all occurrences, fixture+assertion pairs kept consistent): pi-bridge.test.ts:436,454; beads-tools.test.ts:44-45; tracker.test.ts:96,116.

### Item 7 — untrack verification
- `git ls-files .tgo` → 42 remnants, all `git rm --cached` (root `.gitignore` already had `.tgo/`; remnants predate the rule). Now 0 tracked.
- `git ls-files .beads` after untracks → `.gitignore`, `README.md`, 5 hooks only. `git status` shows the removals as staged deletions (the review's change set); no scrubbed path appears as modified-tracked.

### Item 8 — full-history secrets scan (NO rewrite; report only)
- Tight scan `git log --all -p -G 'sk-…|ghp_|gho_|github_pat_|AKIA|xox[bap]-|BEGIN…PRIVATE KEY'` → zero hits.
- Broad `password` scan → only redaction-discipline prose (`[REDACTED]`, length-32-only, never-recorded) plus three synthetic test sentinels in `src/tests/v2-authority-gate.test.ts:244-245,261,290-291` (`server-secret`/`session-secret`/`super-secret-value`, asserted-scrubbed by the env-scrub tests). A prior probe line in history already records "`ghp_`, `AKIA`, `api[_-]?key`, server password value): none present."
- FINDING: no real credentials in history. No rewrite warranted.

### Item 9 — .gitignore additions + status
- Root `.gitignore` gains the 5 `.beads` entries + `.cortexkit/` (see items 1-3). `git check-ignore` confirms all six scrubbed paths resolve ignored. `git status` clean of scrubbed paths (only staged deletions + `.gitignore` modification + pre-existing unrelated modifications).

## Status
Scrub complete on disk, uncommitted. Final gates pending: full `npm test` + `npx tsc --noEmit` (running/ran — see VERIFIED in report).
No commit, no push.

## GAPS (out of audit scope — for the review, not scrubbed)
- `docs/v2-migration/EARLY-SCOPE.md:182`, `docs/v2-migration/PILOT-FINDINGS.md:77,98` — `/Users/ryan` paths in docs NOT on the audit list. Left untouched (spec discipline).
- `docs/AGPL-BOUNDARY-REVIEW.md:57,122` — `ryangking` signer/reviewer refs, not in item-6 file list. Left untouched.

## Adapter landing (dispatch-92j item A, release blocker) — executed, uncommitted

Source-of-truth flip (recorded choice): the live 244 root's
`deps/dispatch-adapter/index.js` (1050 lines, md5 152327cf63aaab0240e195b9ea097685)
copied VERBATIM to the repo at `adapter/index.js` (new top-level dir, mirrors
the deployed layout). Copy, not a rewrite: `diff` repo-vs-live is ZERO;
`node --check` passes. Hand-written JS host-bridge file — no tsc compilation;
the repo `adapter/` IS the source, the deploy copies it directly.

Deploy integration (recorded): FOURTH target — `cp -f adapter/index.js
deps/dispatch-adapter/index.js`. LIVE-INSTALL.md Deploy section updated
(header "dispatch-8zr + dispatch-92j, four targets", Target-4 block, verify
block gains `diff adapter/index.js deps/dispatch-adapter/index.js`);
README install section steps 2-3 updated the same way (four targets, adapter
provenance disclosed: repo-sourced; live-root copies are deploys).

Closure gate (recorded decision): `scripts/check-dist-closure.mjs` UNCHANGED.
The adapter is not a dist artifact — the gate checks the dist closure; the
adapter's deploy-integrity check is the deploy's fourth-target `diff -r`
(a fifth check line in the verify block), not the closure gate.

Verification (2026-12-07): fourth-target copy deployed to the 244 daily root,
`diff` ZERO, `node --check` OK; `service restart` + poll gate
(`plugin.list` non-empty + dispatch-present, OK attempt 5); `plugin.list`
106 total / 0 failed, dispatch active; 11-tool battery from the deployed copy
(all 11 `tools.add` in tmp/dispatch-live244.jsonl this boot: approve, bead,
complete, delegate, memory, retrieve, review, sdd, skill, status, vision).

Drift risk (recorded): the adapter is now repo-sourced — live-root edits
(the past c1b "pilot-owned ONLY" pattern) must go through the repo.
README + LIVE-INSTALL carry the note. RESIDUAL: the file hardcodes the
244-root absolute path (`PILOT_ROOT`, six `deps/dispatch-dist/*` imports) —
a verbatim copy preserves it, so a fresh root at any OTHER path breaks the
imports. Parameterizing the root is follow-up work (not this ticket; the
spec required a copy, not a rewrite). The 2.3.0 rollback root's adapter
DIFFERS (its own root path) and is untouched per the rollback rule.

## README 12 fixes (dispatch-92j item B, Horowitz review) — executed, uncommitted

1. Install gains the adapter fourth target (`adapter/index.js` →
`deps/dispatch-adapter/index.js`, provenance disclosed); F6 row
"Three-target" → "Four-target". No "existing-live-roots" scoping sentence
existed to remove — the fresh install works with the adapter in the repo.
2. F9 row: igj live-verification stated (2026-11-26, commit 8c15bed:
headless fresh-boot smoke, `bootstrap.completed`, step1-git/step3-beads/
step4-agents ran; step2-settings V1-only skipped). Pending named per the
row's intent: the V1-era PIN-RECORD §12 smoke stays PENDING-LIVE on its own
record (keyed model session; `No API key found`). Residual 3 updated to match.
Source: dispatch-fvd closure note (`.beads/interactions.jsonl`: commits
b1c6ffc + igj 8c15bed, "live smoke passed in a fresh dir").
3. Exa row: keyless zero-paid remote MCP (any key refused —
"zero-paid surface carries no key", `src/v2/retrieval.ts:71-73`); the keyed
BYOK half (Parallel/user-word diversity slots, F10-WR-06) + G8 tier
pending-choice. Residual 6 updated to match.
4. Cap-8 citation: F1Q11 (`docs/DECISIONS.md:158` machine-wide cap-8);
F1Q9 kept for the per-project 3/3/2 ceilings.
5. Kernel list: dropped `usage` (`SessionUsageStore`, `src/v2/plugin.ts:1627`,
plugin-owned live-only, no snapshot/restore); added backup-notice log
(`src/v2/agents.ts:278-282`) + claim-rule registry
(`src/v2/claims-detector.ts:475-486`).
6. Count: 36 `.ts` files in `src/v2/` (verified by listing), not 35.
7. "Implemented" definition: `src/v2/` OR `src/harness/` OR `src/eyes/` OR
`src/adapter/` (eyes + adapterexist: consult/guards/index + donsetch-adapter).
8. Magic-compat inlined: RUN12A NOT VERIFIED → posture-A fallback per
`docs/DECISIONS.md` item 5 (replaces "see residuals").
9. Governance clause scoped: "(except the stale Stage-B banners, documented
at line 7)".
10. OpenCode wording: 2.4.4 as the verified platform (both `2.4.4+` → `2.4.4`);
the 2.3.0-API fallback clause kept.
11. Degraded-banner citation: `src/v2/self-update.ts` (F6-PD-09,
`DEGRADED_BANNER` at :542); authority-gate.ts kept for F2-PE-13 only.
12. `(2 strings)` count DROPPED (the chosen option) + the false zero-hits
claim corrected: the phrase IS in the repo
(`src/tests/dispatch-47k-stage-b.test.ts:56-59` pins the two register
strings with no code match). The task's parenthetical ("neither the phrase
nor the strings") is inaccurate — verified by grep; the residual now cites
the repo-verifiable pin location. A GitHub reader CAN verify via that file.

Scrub residuals closed: `docs/v2-migration/EARLY-SCOPE.md:182`,
`docs/v2-migration/PILOT-FINDINGS.md:77,98` → `$HOME` prefix (same rewrite
as scrub item 5; distinctions preserved). `docs/AGPL-BOUNDARY-REVIEW.md:57,122`
`ryangking` signer/reviewer refs NOT scrubbed — FLAG for the user's decision
(the signed document's integrity).

Gates (final, after all edits): `npx tsc --noEmit` clean; `npm test`
2877 pass / 0 fail (matches scrub baseline).

## Status
Adapter landing + README 12 fixes + scrub residuals on disk, uncommitted.
No commit, no push. Review follows; push waits for user decisions (LICENSE,
AGPL addendum signature, product split, AGPL-BOUNDARY-REVIEW identity refs).

## Parameterization (dispatch-92j small fix, 2026-12-07) — executed, uncommitted

Root cause: the adapter hardcoded the 244-root absolute path
(`PILOT_ROOT = "/Users/ryan/opencode/dispatch-live-244"` + eight absolute
`deps/dispatch-dist/*` imports). A fresh root at another path loaded fine
only in the relative-import sense — the update check (`services.updateRoot`)
read the 244 root's record, not its own.

Fix (`adapter/index.js`, 2 hunks, nothing else touched):
- Root derivation: `import { fileURLToPath } from "node:url"` +
  `const PILOT_ROOT = fileURLToPath(new URL("../../", import.meta.url)).replace(/\/+$/, "")`
  (deployed at `<root>/deps/dispatch-adapter/index.js`, two levels up is
  the root). `services.updateRoot = PILOT_ROOT` unchanged — it now binds
  the derived root.
- Imports: eight absolute `/Users/ryan/opencode/dispatch-live-244/deps/
  dispatch-dist/*.js` imports → relative `../dispatch-dist/*.js`
  (deployed layout: `deps/dispatch-adapter/` ↔ `deps/dispatch-dist/` siblings).
- Audit: zero `/Users/ryan`, zero `dispatch-live-244` in the adapter.
  Residual `/tmp/dispatch-90x-*.probe` literals are system-temp, not
  personal paths — left untouched (surgical diff). `__dispatchLive244Adapter`
  anchor key is an identifier, not a path — untouched. Stale header line 9
  ("Live-owned file: NOT repo source") left for the review (out of scope).

Verification:
- Derivation script: deployed URL → `/Users/ryan/opencode/dispatch-live-244`
  (live behavior UNCHANGED); hypothetical fresh-root URL →
  `/other/path/fresh-root` (binds its own record).
- `node --check` repo copy OK; fourth-target deploy `cp -f adapter/index.js
  deps/dispatch-adapter/index.js`, `diff` ZERO, deployed `node --check` OK.
- `dispatch-live service restart` 05:24:40Z + poll gate OK attempt 5;
  `plugin.list` 106 total / 0 failed, dispatch active.
- 11-tool battery this boot (approve, bead, complete, delegate, memory,
  retrieve, review, sdd, skill, status, vision — 44 `tools.add` lines).
- `update.startup.checked` 05:24:42Z (verdict no-op, same as pre-fix) +
  `update.check.startup-only` + `state.loaded`/5×`state.restored`/
  `state.persist.ok` — the update check ran with the bound root (not
  skipped) and state I/O under the derived root works.
- NOTE on the spec's "root/path detail" observable: the current
  `update.startup.checked` log shape carries verdict/reason/disclosure/
  drift/swap only — no root field (plugin.ts:2748). Root-naming is verified
  via the derivation script + the ran-not-skipped check, not via a root
  field in that line. Adding one is review scope, not this fix.

Status: repo `adapter/index.js` + live `deps/dispatch-adapter/index.js`
updated on disk, uncommitted. No commit, no push.

## Accumulated-review fixes (dispatch-92j, 2026-12-07) — executed, uncommitted

Edit/write tools down (aft.db format 29 vs reader 18); all edits via shell
(python3 replace / sed), verified by re-read + gates. No commit, no push.

- FIX 1 [BLOCKER] — dropped the machine-local `source:` line from all 12
  `skills/*/SKILL.md` front-matters (sed delete `^source: /Users/ryan/...`).
  Zero `/Users/ryan` in skills/ verified. Follow-on (required for green):
  `src/tests/skills-bodies.test.ts` pinned `source` presence
  ("provenance traces to the license record"); pin updated to the new
  posture — asserts `source` ABSENT + raw file carries no `/Users/`, keeps
  family/license/verdict/notice checks. Rebuilt dist test: 55/0.
- FIX 2 [BLOCKER] — `adapter/index.js:9` header corrected to the repo-sourced
  posture ("Repo-sourced: adapter/index.js is the source of truth; deploys
  copy it to <root>/deps/dispatch-adapter/index.js").
- FIX 3 — anchor `__dispatchLive244Adapter` → `__dispatchAdapter`
  (single occurrence; zero refs elsewhere verified).
- FIX 4 — README:3 `OpenCode 2.4.4+` → `OpenCode 2.4.4` (:59/:81 already aligned).
- FIX 5 — README:62 symlink line → "Create (fresh root) or keep (existing
  root)", pointing at the LIVE-INSTALL Deploy `ln -s` command.
- FIX 6 — LIVE-INSTALL 2.3.0-era annotations: `:189` version example,
  Service header + `:252` expectations (97 total → notes 106 on 2.4.4),
  Rollback header (targets are the 2.3.0 root; daily root is -244).
  The :6-14 framing covers it; the annotations make each command honest.
- FIX 7 — existence-check skip in both 4sk adapter tests
  (stage-c:659, stage-b-rev1:402): adapter path computed once
  (ADAPTER_PATH), absent → `t.skip` with the fresh-clone disclosure.
  Verified both directions on dist build: with live root 59/59 PASS;
  DISPATCH_LIVE_ROOT=/tmp/dispatch-fresh-clone-no-root → 57 pass / 2 skip / 0 fail.
- FIX 8 — removed the three `/tmp/dispatch-90x-*` probe literals
  (location writeFileSync, evaluate appendFileSync, created appendFileSync);
  the values-free shape `log()` lines stay (production logging via the
  decision log unchanged). `node --check` clean on repo + deployed copies.
- FIX 9 — PIN-RECORD.md:440 restored to `"../../../../../opencode/dispatch"`.

Gates: `npx tsc --noEmit` clean; `npm test` 2877 pass / 0 fail (exit 0).
Live: fourth-target redeploy (`cp -f adapter/index.js
deps/dispatch-adapter/index.js`, diff ZERO, deployed `node --check` OK),
`service restart` + poll gate OK attempt 5, `plugin.list` 106 total /
0 failed dispatch active, 11-tool battery this boot (approve bead complete
delegate memory retrieve review sdd skill status vision).
AGENTS.md untouched by this work (stays OUT of the commit per hygiene).

Status: all nine fixes + the skills-bodies pin update on disk, uncommitted.
No commit, no push. Ready for the quick re-review.

## Commit (dispatch-92j, 2026-12-07) — committed, NO PUSH

Gates (final, valid for the committed tree — no source edits after): `npm test`
2877 pass / 0 fail (suites 770); `npx tsc --noEmit` clean (exit 0).

Deploy re-verify (2026-12-07 ~05:45Z, live root dispatch-live-244):
- T1 `dist/v2` ↔ `deps/dispatch-dist`: identical.
- T2 closure (root x4, seats, bootstrap, eyes): identical.
- T3 `skills` ↔ `deps/skills`: DIFFERED — live copies still carried the 12
  `source: /Users/ryan/...` lines (FIX 1 landed after the last T3 deploy;
  repo mtime 1796621633 > live 1796619314). Redeployed
  (`cp -rf skills/. deps/skills/`) → `diff -r` identical.
- T4 `adapter/index.js` ↔ `deps/dispatch-adapter/index.js`: identical;
  `node --check` OK on both copies.
- Service (files HAD changed since the last verified deploy → restart per
  rule): `dispatch-live service restart` + poll gate OK —
  `plugin.list` 106 total / 0 failed, dispatch active;
  `state.loaded` + 5x`state.restored` + `state.persist.ok`;
  `update.startup.checked` 05:45:07Z verdict no-op (ran, not skipped);
  11-tool battery this boot (approve bead complete delegate memory retrieve
  review sdd skill status vision — 88 `tools.add` lines).

Staged (92 paths): README.md + adapter/index.js (new); .gitignore;
DECISIONS.md, PIN-RECORD.md, EARLY-SCOPE.md, LIVE-INSTALL.md,
PILOT-FINDINGS.md, PILOT-RUNBOOK.md (scrub item 5 — in the audit's scrub
list, staged per the spec's parenthetical definition); 12 skills SKILL.md;
10 src/tests (stage-b.test.ts had zero diff — nothing to stage; T2.md likewise
unchanged, "no occurrences"); pilot-runs T1,T3–T11; 6 early-4mw3 probes;
45 staged deletions (.beads x3 + 42 .tgo journals, pre-staged); force-added
this progress.md.
Excluded (unstaged): AGENTS.md (TGO advice layer, unrelated to 92j —
explicitly excluded); .cortexkit/, other .tgo, .beads/* (ignored/unchanged).
Message: "dispatch-92j: GitHub release prep (secrets/paths scrub, README,
adapter repo-landing with root parameterization, four-target deploy, skills
provenance cleanup); Horowitz READY". No push (user decisions pending:
LICENSE, AGPL addendum signature, product split, AGPL-BOUNDARY-REVIEW
identity refs).

Commit hash: (recorded post-commit below)
