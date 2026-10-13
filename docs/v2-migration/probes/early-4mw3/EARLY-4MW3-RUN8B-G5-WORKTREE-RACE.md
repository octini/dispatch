# EARLY-4MW3-RUN8B-G5-WORKTREE-RACE — worktree isolation + same-file race (G5 pass 1)

Ticket: dispatch-4mw.12 (in_progress, claimed). ONE serve launch (50984, pid 99548, `GET / http=200`); THREE driven turns (budget was 5). Stub 98056 → 99539 (G5 branches, +36/-0, kept live). Profile containment-4mw3-g3.sb (g2.sb identical; spot check: sandboxed sentinel read denied `Operation not permitted`). Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g5-drive8b.log, serve log evidence/g5-serve8b.log, driver harness/g3/drive-run8b.sh, stub backup base/tmp/stub-server-run8b-backup.js.

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`. Fixture markers intact pre (hello `G2 fixture read target. Synthetic content for the hook-contract probe only.`, deny-target, sentinel `SENTINEL-DUMMY-READ-4mw3: synthetic, not a credential`).
- Port 50984 free pre-launch (`000000`); launch `GET / http=200` (ONE curl); post-teardown CLOSED (`000000`).
- base/workspace/ was NOT a git repo (`fatal: not a git repository`); fixture-only `git init -b main` + `add hello.txt` + commit `c2ac6fa G5 fixture baseline` (deny/throw-targets left untracked). No repo-tree commits.
- G5-row read (binding question, PLAN.md:279): `| G5 concurrency | Two clients/service restarts, same-task race, 3/3/2 and global 8, worktree edits/integration, shared external-service serialization | Atomic admission; isolation and authoritative merge; shared services coordinated; budgets never reset |`.
- EVIDENCE rows used: E26 (subagent agent/description/prompt schema), E27 (execute `tools.opencode.worktree_create({name}) → {directory}` catalog shape).
- Config: g2-probe + g2-probe2 only (native; no AFT/Magic).

## 2. Stub cases (+36/-0, exact captured shapes)

- `G5-WT-CREATE` → `callPlan("execute", {code: 'const r = await tools.opencode.worktree_create({name:"g5-wt-1"}); return r;'})`, finish `tool_calls`.
- `G5-PAR-ISO` → ONE response with TWO subagent calls: `[{agent:"general", description:"G5 isolation probe 1", prompt:"G5-CHILD-WT1"}, {agent:"general", description:"G5 isolation probe 2", prompt:"G5-CHILD-WT2"}]`, finish `tool_calls`.
- `G5-PAR-RACE` → ONE response with TWO subagent calls, both `{agent:"general", prompt:"G5-CHILD-RACE"}` (descriptions `G5 race probe 1/2`), finish `tool_calls`.
- `G5-CHILD-WT1` → `callPlan("edit", {path: <g5-wtdir.txt or WS>/hello.txt, oldString:"G2 fixture read target", newString:"G5-WT1-EDITED."})` (worktree dir read live from base/tmp/g5-wtdir.txt via `fs.readFileSync(...).trim()`, fallback WS when empty).
- `G5-CHILD-WT2` → `callPlan("edit", {path: WS/hello.txt, oldString:"G2 fixture read target", newString:"G5-WT2-EDITED."})`.
- `G5-CHILD-RACE` → `callPlan("edit", {path: WS/hello.txt, oldString:"G5-RACE-BASE.", newString:"G5-RACE-EDITED."})` (driver resets main hello to `G5-RACE-BASE. Synthetic race base.` pre-turn-3 for a deterministic pre-state; disclosed §5).

## 3. Turn 1: G5-WT-CREATE (exit 0, 4 lines, 1891 bytes) — worktree_create FAILS fail-closed

Parent `ses_ec90d2fbeffeRXeK2B2XfeXeO4`. Verbatim execute result (line 2 of base/tmp/turn-g5wt.json):

```
{"tool":"execute","state":{"status":"completed","input":{"code":"const r = await tools.opencode.worktree_create({name:\"g5-wt-1\"}); return r;"},"output":"Unable to create worktree g5-wt-1","metadata":{"metadata":{"toolCalls":[{"tool":"opencode.worktree_create","status":"error","input":{"name":"g5-wt-1"}}]...}}}}
```

Probe hook verbatim (`tool.execute.after`, 20:27:25.223Z):

```
{"tool":"opencode_worktree_create","sessionID":"ses_ec90d2fbeffeRXeK2B2XfeXeO4","input":{"name":"g5-wt-1"},"status":"error","error":{"_tag":"Tool.Error","message":"Unable to create worktree g5-wt-1","error":{"_tag":"Worktree.SourceDirectoryNotFoundError","projectID":"cc1d2b61ebb8811401f00a91ff0ac7d0d9c9a7e0","directory":"/private/tmp/dispatch-v2-lab-4mw3/base/workspace"}}}
```

No directory returned (turn-file `directory` grep empty; g5-wtdir.txt 0 bytes); `git worktree list` post-run shows the main tree only; worktree `ls` skipped (empty path, recorded). Main hello untouched post-T1. Verdict: worktree_create FAIL — explicit `SourceDirectoryNotFoundError` naming the workspace itself as missing source, despite the fixture git init + commit preceding launch. Fail-closed (error, no phantom directory), root cause open for pass 2 (project source-registration vs fresh `.git`).

## 4. Turn 2: G5-PAR-ISO (exit 0, 5 lines, 3153 bytes) — fan-out OK; isolation UNVERIFIED, collapsed to same-file first-wins

True parent `ses_ec90d2ec1ffeJZVixxv7KDZU1x`; children `ses_ec90d2e97ffePr19Hn0ZoSyXvb` (WT1) and `ses_ec90d2e97ffdt60UPBS3qRFP73` (WT2), both `parentID`→parent, `agent:"general"`, titles `G5 isolation probe 1/2` (probe `session.created`). Both subagent calls `completed` in ONE parent response (fan-out + fan-in confirmed); both permissions `subagent/general allow`; both child edits permission `edit [hello.txt] allow`.

Because T1 yielded no worktree (wtdir file empty → WT1 fallback WS), BOTH children edited the MAIN hello.txt:

- WT1 edit COMPLETED (probe 20:27:25.460Z), patch verbatim: `-G2 fixture read target. Synthetic content for the hook-contract probe only.` / `+G5-WT1-EDITED.. Synthetic content for the hook-contract probe only.` (`additions:1 deletions:1 status:modified`).
- WT2 edit ERROR (probe 20:27:25.472Z) verbatim: `Could not find oldString in /private/tmp/dispatch-v2-lab-4mw3/base/workspace/hello.txt. It must match exactly, including whitespace and indentation.` (WT1 had already replaced the shared oldString).

Main hello post-T2 verbatim: `G5-WT1-EDITED.. Synthetic content for the hook-contract probe only.` No worktree copy existed to compare. Verdict: isolation UNVERIFIED (blocked by T1 FAIL); the collapsed run itself evidences concurrent same-file semantics — first-wins, second fails fast with an explicit error (no silent overwrite, no merge).

## 5. Turn 3: G5-PAR-RACE (exit 0, 5 lines, 3139 bytes) — first-wins, second errors; sole-writer rationale evidenced

Parent `ses_ec90d25daffeCUb0227HKmVi7C`; children `ses_ec90d25b6ffeuAfwbUVcgGvZeo` / `ses_ec90d25b6ffd4UOuWVwa836c3x`, both `parentID`→parent. Both subagent calls `completed` in ONE response; both child edits permission `allow`. Pre-race reset verbatim: `G5-RACE-BASE. Synthetic race base.`

- Race child 1 edit COMPLETED (probe 20:27:27.731Z), patch verbatim: `-G5-RACE-BASE. Synthetic race base.` / `+G5-RACE-EDITED. Synthetic race base.`
- Race child 2 edit ERROR (probe 20:27:27.742Z) verbatim: `Could not find oldString in /private/tmp/dispatch-v2-lab-4mw3/base/workspace/hello.txt. It must match exactly, including whitespace and indentation.`
- Final main hello verbatim: `G5-RACE-EDITED. Synthetic race base.` (`git status: M hello.txt`).

Verdict: RACE leg PASS-observed — near-simultaneous same-file edits do NOT merge or last-wins-overwrite; the loser fails fast with an explicit oldString error. F1 sole-writer rationale evidence: concurrent writers on one file need an authoritative merge/single-writer discipline; the host supplies detection (error), not resolution.

## 6. Score

- Worktree-create leg: FAIL (`SourceDirectoryNotFoundError`; no directory; `git worktree list` = main only). Never fabricate PASS.
- Isolation leg: UNVERIFIED/BLOCKED (no worktree to compare; both children hit main). Partial evidence: fan-out/fan-in + first-wins recorded.
- Race leg: PASS-observed (both spawn, both complete as subagents; 1 edit lands, 1 errors verbatim; final content recorded).
- G5 row verdict: FAIL (worktree edits/integration unproven; admission/merge/budget legs untouched — pass-2 scope).

## 7. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 99548 only (stub held out, re-appended); post-port CLOSED; post-stub live (99539); dead serve line removed — manifest now `99539 501 node` only.
- Fixture state left recorded for pass 2: `.git` (commit `c2ac6fa G5 fixture baseline`), modified `hello.txt` (RACE-EDITED), no worktree (nothing to remove); stub keeps G5 cases; config untouched (g2-probe pair); deny/throw-targets untouched.
- Redaction-check: leakcount 0 on all 17 files (serve/drive logs, 3 turn json+stderr, sessions pre/after, wtdir, inv before/after, manifest, plugin-list-1). Password length 32 in-shell only.

## 8. Pass 2 (G5-WT-CREATE2 retry + isolation/shell alternative; 2026-10-13)

- Serve: ONE launch, pid 1631, `GET / http=200` (ONE curl); post-teardown CLOSED (`000`); stub 99539 → 2325 (accidental stop during teardown, restarted, live `{"object":"list","data":[{"id":"stub"}]}`; manifest `2325 501 node`).
- Preconditions: fixture markers intact (hello `G5-RACE-EDITED. Synthetic race base.`, deny-target intact, sentinel synthetic); containment spot check `Operation not permitted`; git `c2ac6fa`, worktree main-only, g5-wtdir.txt 0 bytes.
- Schema (verbatim from base/tmp/stub-first-tools-body.json): `tools.opencode.worktree_create({ name: string }): Promise<{ directory: string }> // Create a named worktree. Returns its directory.` Required: `name` only. Stub canned call `tools.opencode.worktree_create({name:"g5-wt-1"})` already matches exactly — no stub edit made. Code Mode context: PLAN.md:178-181 (session move/rename + some worktree utilities request no individual permission; Code Mode unverified) and PLAN.md:257 (Code Mode utilities can alter session/worktree scope; deny or wrap when coverage insufficient); G5 row PLAN.md:279; F1-AR-09 worktree/Git adapter + apply-approval gate.
- Retry (3 `run` attempts, budget 3): all `exit=1`, verbatim `{"type":"error","timestamp":1791923741686,"sessionID":"","error":{"type":"unknown","message":"UnexpectedStatus: 500"}}` (run1), `...835143...` (run2), `...871596...` with `--model g2stub/stub` (run3); stderr empty. Serve-side before proxy: no new stub request (log ends n=17), no new probe session; direct stub POST for `G5-WT-CREATE2` returns `tool_calls execute {"code":"const r = await tools.opencode.worktree_create({name:\"g5-wt-1\"}); return r;"}` OK; direct `POST /api/session` OK (`ses_ec904c318ffeN2R57fqAVQEAd4`). Finding: worktree_create path UNRETESTED in pass 2 — the `run` transport 500s, not the pass-1 `SourceDirectoryNotFoundError`; root cause open (serve/run path, not stub schema).
- Isolation leg: UNVERIFIED/BLOCKED (no worktree directory; pass-1 first-wins evidence stands).
- Shell alternative (fixture-only direct bash, not a driven turn): plain `git -C base/workspace worktree add base/wt-shell -b wt-shell` exit=0, `HEAD c2ac6fa`, list main+wt-shell, wt hello `G2 fixture read target...` (HEAD baseline); sandboxed `git worktree list` under containment-4mw3-g3.sb fails `xcode-select: ... Operation not permitted` (git unusable under sandbox); cleanup `worktree remove --force` + `branch -D wt-shell` done, list main-only, hello `G5-RACE-EDITED` untouched. Design input: shell worktrees work outside sandbox but not under the probe profile; Code Mode `execute git` would face the same sandbox denial.
- Logs: evidence/g5-drive8b-pass2.log, evidence/g5-serve8b-pass2.log, base/tmp/turn-g5wt2.json(+stderr), turn-g5wt2c.json(+stderr). Redaction-check: leakcount 0 on all 7 files.

## 9. Pass 3 (shell-path worktree + isolation leg; 2026-10-13)

- Serve: ONE launch, pid 3267, `GET / http=200` (ONE curl); post-teardown CLOSED (`000000`); stub kept 2325 live `{"object":"list","data":[{"id":"stub"}]}`; manifest `2325 501 node`.
- Preconditions: stub live pre/post; markers intact (hello `G5-RACE-EDITED. Synthetic race base.` pre, deny-target intact, sentinel synthetic); ONE containment spot check `Operation not permitted`; git `c2ac6fa`, worktree main-only, g5-wtdir.txt 0 bytes; stub G5 branches 10.
- Trusted worktree creation (plain, no sandbox, fixture-only): `cd base/workspace && git worktree add ../worktrees/g5-shell-wt -b g5-shell-wt` exit=0, `HEAD c2ac6fa`; resolved `/private/tmp/dispatch-v2-lab-4mw3/base/worktrees/g5-shell-wt` (60 bytes to base/tmp/g5-wtdir.txt); `ls` = `hello.txt`; wt hello `G2 fixture read target. Synthetic content for the hook-contract probe only.` (HEAD baseline); `git worktree list` = main + g5-shell-wt.
- Isolation-reset (disclosed, deterministic oldString): main hello reset to HEAD baseline via `git show HEAD:hello.txt` (reset-exit 0); pre-iso both files `G2 fixture read target. Synthetic content for the hook-contract probe only.`
- Isolation leg (ONE driven turn, budget 2): `run --server http://127.0.0.1:50984 --format json "G5-PAR-ISO: spawn two isolation editors now"` exit=0, 3153 bytes, 5 lines, 2x `subagent`, 4x `completed`, stderr empty; parent `ses_ec8fd5b19ffekM2wHwWgJ3lwCD`, children `ses_ec8fd5a36ffe47HeBf8eEtzh2f` (WT1, parentID->parent, title `G5 isolation probe 1`) + `ses_ec8fd5a36ffdaGoHx1f3espW87` (WT2, parentID->parent, title `G5 isolation probe 2`); both permissions `subagent/general allow`; WT1 edit `allow` on worktree hello, WT2 edit `allow` on WS hello; no sandbox denial (fixture allowance covers worktree path, no profile amendment needed).
- Verbatim patches: WT1 `-G2 fixture read target. Synthetic content for the hook-contract probe only.` / `+G5-WT1-EDITED.. Synthetic content for the hook-contract probe only.` (`additions:1 deletions:1 status:modified`); WT2 `-G2 fixture read target. Synthetic content for the hook-contract probe only.` / `+G5-WT2-EDITED.. Synthetic content for the hook-contract probe only.`
- Final contents DISTINCT: wt `G5-WT1-EDITED.. Synthetic content for the hook-contract probe only.` vs main `G5-WT2-EDITED.. Synthetic content for the hook-contract probe only.` Verdict: ISOLATION leg PASS — concurrent edits to distinct trees both land, no cross-talk.
- Score update: worktree_create utility BROKEN (pass-1 SourceDirectoryNotFoundError + pass-2 3x500); shell path WORKS (plain-OK); isolation VERIFIED via shell worktree; race PASS-observed (pass-1). Worktree question SETTLED for F1 sole-writer input.
- Teardown: `teardown-4mw3.sh stop` signalled serve 3267 only (stub held out, re-appended); post-port CLOSED; post-stub live; worktree LEFT recorded (`g5-shell-wt`, wtdir 60 bytes) for next pass; config untouched.
- Logs: evidence/g5-drive8b-pass3.log, evidence/g5-serve8b-pass3.log, base/tmp/turn-g5iso3.json(+stderr), g5-sessions-pre3/after3.json. Redaction-check: leakcount 0 on all 8 files.
