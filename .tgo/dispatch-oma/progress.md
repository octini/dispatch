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
- COMPLETE (uncommitted): `npx tsc --noEmit` clean; `npm test` 2193 pass /
  0 fail (baseline 2166/0 + 27 new). No commit, no deploy, no symlink swap.
  Ready for Horowitz review, then Stages B/C.
