# dispatch-aab — fingerprint-primary identity binding + symlink-closed install path

## Objective
Close band residual R1: the MemPalace/lookalike pattern table is evadable by
rename/variant, and the install-path binding was spoofable via symlink.
Harden the identity binding; fingerprint stays primary gate, table advisory.
Batched with dispatch-jkl + two deploy follow-ups from the 3yd commit.

## Touch set
- `src/memory/vault.ts` (identity binding: fingerprint-first compare,
  realpath canonicalization both sides, bind-time canonicalization,
  installation-before-backend check order, table-advisory comments)
- `src/tests/dispatch-aab-identity.test.ts` (new: 8 rows)
- `.tgo/dispatch-aab/progress.md` (this file)
- No commit, no symlink swap, no secrets.

## Decisions
1. **Fingerprint primary, table advisory — posture, not treadmill.**
   Expanding the lookalike regexes just moves the evasion (dot-separator
   `mem.palace`, homoglyphs, `+`). The fix makes the authority explicit:
   `assertSameInstallation` compares `artifactFingerprint` FIRST (exact —
   digests do not alias), install path second; `openMachineVault` checks the
   installation binding BEFORE the backend table, so a table miss never
   clears a foreign vault. Table contents unchanged on purpose.
2. **Symlink handling: canonicalize both sides + at bind.**
   `canonicalInstallPath` (default `fs.realpathSync`, throw-fallback to raw
   so unresolvable paths keep legacy exact compare) applies at check time on
   both sides (legacy raw bindings re-resolve) AND at bind time in
   `machineVault` (closes retarget: bound S→T1, later S→T2 reads foreign).
   Alias tolerated (owner's own link admits — no false lockout), spoof
   denied. Injectable `PathResolver` keeps the pure module I/O-free per its
   header (house FileIndexDeps pattern); default resolver is production-grade.
3. **Distinct refusal strings per gate** (`artifact fingerprint mismatch` vs
   `install-path mismatch after symlink resolution`, same
   `foreign-installation ... (F11-DM-07)` prefix) so tests pin WHICH gate
   decided. Lookalike string untouched (STRINGS.md pin).
4. **`src/v2/memory-context.ts` deliberately untouched**: it carries no
   installation binding (no `InstallationIdentity` there) — the fingerprint
   authority lives at vault open, and the v2 recall-layer name check keeps
   exact-pin semantics. Recorded here so Horowitz does not read it as a gap.

## Blockers
None. AFT edit/write tools down (persistence version fault, same as 3yd);
edits applied via python3 with /tmp backups, validated by tsc + suite.

## Deploy + gates (2026-12-04, 2.4.4 root port 49378)
- Doc fix: one-sentence accepted-posture note in
  `scripts/check-dist-closure.mjs` header (direct `tsc` bypasses the
  postbuild gate; `npm test` runs it).
- Gates: `npm test` 1752 pass / 0 fail; `npx tsc --noEmit` clean;
  `npm run build` postbuild gate green (closure complete 9 files, deployed
  layout resolves with deps/v2 link present).
- Deploy: `dist/v2/*` -> `deps/dispatch-dist/`; 9-file dist-root closure ->
  `deps/` root; `deps/v2` symlink present (`dispatch-dist`);
  `diff -r` identical both targets; `node --check` adapter clean;
  service restarted; `plugin.list` 106 total / 0 failed, dispatch active.

## Status
Complete; Horowitz READY. Committed (hash recorded below); feeds the review.
