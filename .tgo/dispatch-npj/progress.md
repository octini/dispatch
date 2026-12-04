# dispatch-npj — Horowitz re-review #3 LOW follow-ups

## Objective
Three repo-side parts (uncommitted; Horowitz review follows) + live-side adapter
cosmetic. No commit, no symlink swap.

## Part 1 — scope on the resolved absolute (the code fix)
- File: `src/v2/authority-gate.ts`, `evaluateAuthority`.
- Kept the workspace-root resolution pre-filter as defense in depth AND added the
  resolved-absolute scope check that governs the match path: after relative wanted
  resolves against the session location directory (P), every resolved absolute
  must pass `isOutOfScope(resolved, workspaceRoot)` before the approval lookup
  consumes anything (deny `G3-SCOPE-BLOCK`, record stays live).
- Interaction (documented in code): relative deliveries must pass BOTH checks.
  Closes the false-allow when P sits outside WS (raw WS-resolution passes inside
  WS while the P-resolution lands on an out-of-WS approval). The retained WS
  check keeps the false-deny direction fail-closed: a `../`-form target whose
  WS-resolution escapes WS still denies even when the P-resolution would keep it
  inside WS (over-deny is the safe direction).
- Tests (`src/tests/v2-authority-gate.test.ts`, new `dispatch-npj PART 1` block):
  (a) false-allow closed — out-of-WS approval, P outside WS, relative delivery
  denies `G3-SCOPE-BLOCK`, approval stays live; (b) false-deny documented —
  WS-escaping `../` denies `G3-SCOPE-BLOCK` even when P-resolution lands on the
  live approval; (c) sanity — live P-inside-WS shape still allows `G3-APPROVED`.
  Full suite green (see Gates). Pre-fix, (a) would have allowed (approval match
  consumed the out-of-WS record); post-fix it denies.

## Part 2 — seat-metadata decision (WIRED, clean refactor)
- Decision: WIRED the gate's seat-edit deny to derive from `seats.ts` metadata.
- Why clean: `editsProjectArtifacts` is true for exactly one seat (writer), and
  the hardcoded `SEAT_PERMISSIONS` edit-deny set was exactly its complement
  (dispatcher/seeker/expert deny, writer absent) — so `editDenyFor(seat)` in
  `src/v2/agents.ts` reproduces the table byte-for-behavior with no unrelated
  logic touched (shell/subagent rules unchanged in shape and order: broad
  denies first, narrow allows last).
- Enforcement statement: `seats.ts` carries the descriptive flag (`editsProjectArtifacts`
  enforces nothing by itself — said in its doc comment). Enforcement lives in
  `agents.ts` `SEAT_PERMISSIONS` (host agent-config deny floor, edit rule derived
  via `editDenyFor`) plus the plugin `permission.evaluate` gate
  (`authority-gate.ts` shell policy via `shellPolicyForAgent`, which already read
  the same seat table). Both call sites carry the comment.
- Live-confirmed basis (prior legs): dispatcher deny floor + specialist deny hold
  (tool-surface absence + `G3-NO-APPROVAL`/`DISPATCH-CALLER-DENIED`).

## Part 3 — cosmetic naming
- `location.directory` is the host working-directory base (the field the host
  relativizes edit resources against), distinct from `location.project.directory`.
  Renamed the comment concept only — values/field names unchanged
  (`projectDirectory` stays the gate field name):
  - `src/v2/authority-gate.ts`: `AuthorityQuery` doc, `isProtectedResource` doc,
    single-base resolution comment → "session location directory".
  - `src/v2/plugin.ts`: `HostSessionInfo` doc, `decidePermission` doc → same.
  - live-side `deps/dispatch-adapter/index.js` `getSession` mapping comment → same
    ("session location directory, distinct from location.project.directory").
- Left untouched: `task-registry.ts`/`tools.ts` carry the same legacy phrasing
  ("project directory" for `info.location.directory`); out of the specced touch
  set, noted here for Horowitz. Test-only rename: one end-to-end test title
  ("session location directory ... from getSession").

## Gates
- `npm test`: 1405 pass / 0 fail (suites 415). Includes 3 new npj cases 3/3.
- `npx tsc --noEmit`: exit 0.
- Deploy: `npm run build` exit 0; `cp dist/v2/*` → live-244 `deps/dispatch-dist`
  (`diff -r` IDENTICAL); 9-file closure refreshed (pi-bootstrap/prompt/
  seat-models/tool-surface/seats x4/bootstrap) — all `diff -q` clean;
  `node --check` adapter OK.
- Service 49378 restarted (was pid 40500 old code) via wrapper `service restart`;
  poll gate PASS (plugin.list non-empty + id `dispatch`, iter=7).

## Live regression (wrapper bin/dispatch-live; model opencode-go/glm-5.3-flash)
- (a) working-case allow: PASS. Fresh dir `tmp/fresh-npj-a-001`, dispatcher
  issued ABSOLUTE-path approval A15 for `hello-npj.txt` → delegated writer
  (del-npj-a-001, DELEG-PARENT-KNOWN) → child linked ses_dbeb6386
  (DELEG-CHILD-LINKED) → writer edit 13:41:28.492Z `seen` (edit, resourceCount
  1) + 13:41:28.493Z allow `G3-APPROVED` (sole edit evaluate in window;
  seen-only, no match/shape probes — new adapter confirmed live). File LANDED
  `hello-npj.txt` content `NPJ-OK` (7 bytes incl newline). A15 consumedAt
  13:41:28.493Z (was live, now spent — single-use verified). CLI exit 0.
  Run wall ~8 min (delegate→child ~instant this time).
- (b) cross deny: state file checked FIRST — A12 (`tmp/rev-dirA/shared-name.txt`)
  still LIVE (unconsumed; A13 same path also live, untouched), so reusing A12,
  no fresh approval. dirB session (`tmp/rev-dirB`) attempts the write with NO
  new approve (del-npj-b-001, DELEG-PARENT-KNOWN) → child linked ses_dbeae68d
  (DELEG-CHILD-LINKED) → writer edits 13:50:10.670Z + 13:50:16.817Z `seen`
  (edit, resourceCount 1 each) + deny `G3-NO-APPROVAL` x2 (sole edit evaluates
  in the child window → attribution to cross child; seen-only, no match/shape —
  new adapter confirmed live). Child also probed a shell redirect fallback →
  denied `G3-SHELL-DENY-REDIRECT` (fail-closed depth). File absent in BOTH dirs
  (rev-dirA empty, rev-dirB holds only the bootstrap `opencode/` mirror).
  A12 remains LIVE (deny does not consume; A13 same-path also live, untouched;
  A15 still spent). CLI exit 0. CROSS-DENY PASS.

## Commit leg (review reword + deploy + commit)
- Rename (4 lines, comments only, no behavior): "project directory" →
  "session location directory" for `info.location.directory` in
  `src/v2/task-registry.ts:31-32` (covers doc), `:79` (resourceCovers doc),
  `src/v2/tools.ts:328` (approve description), `:366` (approve hint).
  Field refs kept. No test asserted the old wording (hint asserted as
  string-type only in v2-tools.test.ts:414) — no test update needed.
- Gates: `npm test` 1405 pass / 0 fail (suites 415); `npx tsc --noEmit` exit 0.
- Deploy: `npm run build` exit 0; `cp dist/v2/*` → live-244
  `deps/dispatch-dist` (`diff -r` IDENTICAL); 9-file closure refreshed
  (pi-bootstrap/prompt/seat-models/tool-surface/seats x4/bootstrap)
  all cmp SAME; `node --check` adapter OK (live-side already carried the
  "session location directory" wording — no drift, no copy).
- Service 49378 restarted (was pid 45769) via wrapper `service restart`
  (now pid 49200); poll gate PASS (`api plugin.list` non-empty + id
  `dispatch`, iter=5).

## Status
All three parts done; suite green; live (a) allow + (b) deny PASS.
Committed as dispatch-npj (Horowitz READY); no push, no symlink swap.
Plugin log values-free (counts/lengths only).
