# dispatch-oma progress

## Stage A — durable-memory vault service (I/O layer around the pure kernel)

### Objective
Implement dispatch-oma STAGE A: the durable-memory vault service per
F11-DM-01/04/05/07/10 with kernel integration (src/v2/memory-context.ts),
plus tests. No commit, no deploy (Horowitz review follows). Stages B/C read
the persisted requirement sources from disk.

### Touch set
- `.tgo/dispatch-f11/digest.md` (NEW, verbatim persist of the F11-DM-01…12
  requirements digest — Stages B/C architecture source).
- `.tgo/dispatch-f11/io-surface.md` (NEW, verbatim persist of the
  plugin-ctx I/O surface verdict — Stages B/C architecture source).
- `src/v2/memory-vault.ts` (NEW, ~690 lines): project vault
  `<project>/.dispatch/memory` (file-only) + machine vault
  `$XDG_DATA_HOME/dispatch/memory-vault` (XDG honored, else
  `~/.local/share/...`; lazy-init with `memory.vault.initialized`
  disclosure; spawnSync auto-commit, commit failure discloses
  `memory.vault.commit-failed` without rollback); layout raw/wiki/index/log;
  raw immutable (written once, never rewritten) + authoritative status in
  index/<id>.json + append-only log/transitions.jsonl; stage/promote/
  supersede/delete/userDirectWrite consuming the kernel guards;
  recordFile/readEntry/listEntries/recallEntries (file-index floor +
  citation map, both-vault recall, tombstones never recall);
  recallIndexWrite/recallIndexRead KV-mirror pair for Stage B + standing
  dbRecordRefusal (DB-never-record holds structurally: readEntry takes no
  mirror). Session-bootstrap node:fs + spawnSync precedent cited in header.
- `src/tests/v2-memory-vault.test.ts` (NEW, 27 its): layout + lazy-init
  disclosure; stage round-trips + contract refusals (nothing written);
  promote/supersede/delete/userDirect round-trips + raw immutability;
  full deletion authority matrix; machine auto-commit (fake seam + REAL git
  commit assertion) + commit-failure disclosure without rollback + project
  file-only; DB-never-record (mirror cannot satisfy readEntry); recall
  citations + both-vault + tombstone exclusion; one-home cross-repo throw;
  listEntries any-combination filtering.

### Decisions
- Revision mechanism: raw/<id>.json frozen at birth; status lives in
  index/<id>.json + log. Tombstone drops the caller's forever reason into
  the recorded reason alongside the kernel classification.
- Staging window: VAULT_STAGING_WINDOW_MS = 7 days, downstream-tunable,
  never renews (stagedAt fixed at stage; unparseable timestamps fail
  closed). Scope stamps caller-supplied (auto-stamp binding is Stage B).
- Test fakes mirror real side effects (fake git init creates .git) so the
  once-only lazy-init disclosure is asserted, not assumed.
- Transcription fix: digest DM-04 deps + io-surface StorageContext remove()
  corrected to verbatim during persist.

### Blockers
- None. Write/edit tool persistence was down (reader-floor mismatch), so all
  file writes went through shell heredocs + python; content identical.

### Status
- COMMITTED + DEPLOYED as d8426da (2026-12-05): `git show --name-only`
  lists exactly the three files above; no push. `npx tsc --noEmit`
  clean; `npm test` 2193 pass / 0 fail. Live deploy to
  dispatch-live-244 verified (see Stage A commit section below).
  Ready for Horowitz review, then Stages B/C.

### Stage A commit + deploy record (2026-12-05)
- Commit: d8426da — "dispatch-oma Stage A: durable-memory vault service
  (dual-vault SSOT, raw immutable + index status, kernel-first writes,
  machine auto-commit, DB-never-record); Horowitz READY". Staged exactly
  src/v2/memory-vault.ts + src/tests/v2-memory-vault.test.ts + force-added
  .tgo/dispatch-oma/progress.md; AGENTS.md, .beads/interactions.jsonl, all
  other .tgo files (incl. .tgo/dispatch-f11/, gitignored by design)
  excluded. No push.
- Gates: `npm test` 2193 pass / 0 fail; `npx tsc --noEmit` 0 errors.
- Deploy: `npm run build` (postbuild closure gate: 9 files, deployed layout
  resolves); Target 1 `cp -f dist/v2/* deps/dispatch-dist/`;
  Target 2 closure `cp -f dist/pi-bootstrap.js dist/prompt.js
  dist/seat-models.js dist/tool-surface.js deps/` +
  `dist/seats/*.js deps/seats/` + `dist/bootstrap/index.js
  deps/bootstrap/`; `diff -r dist/v2 deps/dispatch-dist` identical;
  all 4 root + seats + bootstrap diffs identical; `node --check
  deps/dispatch-adapter/index.js` OK; `deps/v2 -> dispatch-dist` symlink
  intact.
- Live verify (port 49378 restart): `plugin.list` 106 total / 0 failed,
  dispatch active; tools.add since boot = seven tools (delegate, status,
  complete, approve, bead, review, sdd) — vault service is module-only at
  runtime (tool surface is Stage B), no new tools, none missing.

## Stage B — durable-memory admission flow (tool surface + verifier pass)

### Objective
Implement dispatch-oma STAGE B: the `dispatch_memory` tool (eight ops),
the ephemeral verifier pass (one model call per batch, Seeker tier), the
promotion gate, the KV-mirror wiring (recall-only), and the eight Stage A
review gaps. Tests + gates; no commit, no deploy (Horowitz review follows).

### Touch set
- `src/v2/memory-vault.ts` (gaps b/c/e/f + recallFromMirror + Gap 7/8 notes):
  Gap 1 removed the unreachable post-gate re-check (null-coercion feeds the
  kernel); Gap 4 runGit captures stderr, commit result carries detail, the
  commit-failed disclosure appends `:: <detail>`; Gap 3 process-local
  disclosed-init Set (once per process per path, never persisted,
  resettable for tests); Gap 5 index-leads delete → MEMORY-ENTRY-TOMBSTONED
  re-delete refusal naming the reason; NEW recallFromMirror (mirror
  pre-filter, content + citations resolve to files, stale keys listed) +
  mirrorEntryKey (`vault:id`); Gap 9 order comment (stage-new before
  mark-old) + Gap 8 worthless-first note (no code change either).
- `src/v2/memory-admission.ts` (NEW, ~600 lines): MEMORY_TOOL_OPERATIONS
  (8) + per-op caller matrix (stage/recall/supersede any seat; the rest
  dispatcher-only); autoStamp (seat = verified caller, user-write stamps
  seat=user; project = basename; scope = preset work|personal, none refuses;
  task else task=none; hand-written stamp fields ignored + flagged);
  user-provenance check (F2-Q6 two kinds); verifier (seekerModelFor via the
  cy0 binding, VERIFIER_PASS_MAX_TOKENS=512, wiki caps 50/200, layered
  contract-first + one model call per batch, fail-closed parse);
  MemoryAdmissionRegistry (outcomes, compile queue, mirror, pass runs;
  snapshot/restore, files never in snapshot); runAdmissionPass orchestration
  (unbound/rate/cost/model-error all staged + disclosed); buildWikiContext
  (promoted only); vaultRefusalFromError tag table.
- `src/v2/tools.ts`: DISPATCH_TOOL_NAMES += memory; memoryTool (8 ops,
  async execute) + MEMORY_INPUT_SCHEMA; registerDispatchTools eighth entry;
  DispatchToolServices += memory/vaultPaths/verifier/disclose.
- `src/v2/plugin.ts`: DispatchServiceBindings += memory/vaultPaths/verifier/
  disclose; dispatchToolServices maps them; setup defaults vaultPaths to the
  workspace root (adapter overrides) and binds the log-backed disclose sink
  (memory.disclosure lines) when the adapter brings none.
- `src/tests/v2-memory-tool.test.ts` (NEW, 26 its): caller matrix, stamp,
  gate, pass (auto/tiers/failure/bounds/manual), promotion gate, user-write,
  delete evidence, recall + mirror, supersede, compile, snapshot round-trip.
- `src/tests/v2-memory-vault.test.ts` (+5 gap its) + 3 tool-count batteries
  (7→8 + memory in names/ids).

### Decisions
- Probe: `ctx.experimental.generate.text({model:{providerID,id},prompt})`
  is the working surface (`ctx.generate` deprecated). DispatchHostContext
  carries no model surface by design, so the pass takes an injected seam of
  that shape; the adapter maps the seeker string to the host ref at the
  boundary. Absent binding = skipped pass, staged + disclosed (same as
  model error, never blocking).
- Verify op ALSO auto-runs after each stage/supersede (batch = just-staged;
  one pass per batch); the verify op is the manual re-run.
- Bounds: no invented defaults; absent = structural cap only. Breach is
  fail-closed (rate refuses, cost discards, both disclosed).
- Mirror: record reads never consult it (Stage A enforcement stands); the
  recall op's mirror:true path resolves content + citations to files.
- Compile op only RECORDS (MEMORY-COMPILE-QUEUED); Stage C owns the job.
- dispatch_memory stays OUT of the plugin before-hook mutating list (any-seat
  ops exist); the handler enforces per-op (defense in depth preserved).
- Rate accounting notes every completed pass (contract-only included); cost
  comparison uses the seam-reported costUsd only (absent = unbounded).

### Blockers
- None. Write/edit tool persistence still down — heredoc + python writes.

### Status
- COMPLETE (uncommitted): `npx tsc --noEmit` clean; `npm test` 2224 pass /
  0 fail (baseline 2193/0 + 31 new). No commit, no deploy, no symlink swap.
  Ready for Horowitz review, then Stage C.

## Stage B revision (review round 1)

### Objective
Close the five Horowitz findings on Stage B (one required + three minors
with code + test gaps + one note-only). No commit, no deploy (re-review).

### Touch set
- FIX 1 (stale verifier outcome): the promote-by-verifier-pass gate keyed
  only by (vault,id) while delete/stage never invalidated. Shape chosen:
  clear-on-delete + clear-on-stage (simplest, recorded). `memoryTool`
  consumes the outcome on the delete path (tombstone + hard delete), on
  stage entry, and on supersede-new — all before the auto-pass — so only a
  fresh verdict gates promotion. Companion: the outcome dies with the
  entry, so a re-delete carries no pass evidence; the delete handler routes
  tombstones BEFORE the evidence gate via the canonical refusal (new vault
  helpers `tombstoneRefusal` + `findIndexEntry`, shared with the vault
  delete path — no string drift).
- MINOR 2: admission header reworded — the snapshot carries the mirror
  DERIVED CACHE + in-memory state, never the authoritative files.
- MINOR 3: `restore()` shape-validates outcomes (key binding + verdict
  enum + at/model/batchId strings + string-only contradictions) and
  refuses malformed snapshots fail-closed.
- MINOR 4: the cost-breach path now notes the pass run (the run happened).
- MINOR 5: new tests — (a) unbound-verifier stage path
  (MEMORY-VERIFIER-UNBOUND + disclosure, staged), (b) mixed batch
  (contract-fail + eligible → exactly one model call, both outcomes
  recorded), (c) FIX 1 regression (promoted → delete → re-stage different
  content → failed pass → promote REFUSES; fresh pass → promote succeeds).
- ITEM 6 (note only, no code): the stage handler's try-block wraps the
  auto-pass and the `memory.stage.unverified` disclose — a throwing disclose
  sink would surface a completed stage as a refusal. The in-plugin log sink
  never throws (try/catch around appendDecisionLog); ADAPTER NOTE: any
  adapter-provided disclose sink MUST be non-throwing (wrap or fail-log) or
  the same misreport applies at the adapter boundary.

### Status
- COMPLETE (uncommitted): `npx tsc --noEmit` clean; `npm test` 2228 pass /
  0 fail (baseline 2224/0 + 4 new). No commit, no deploy. Ready for re-review.
