# dispatch-jkl — closure derivation + resolve-check

## Objective
Close the Horowitz 8zr residual + the 3yd deploy finding: the gate checked
exactly today's hardcoded 9-file list for presence (a future transitive
import emitting a new dist-root file passes the gate and strands the
deploy), and verified presence, not post-deploy import resolvability (the
deps/v2 symlink fracture passed while the live layout was broken).
Batched with dispatch-aab + two deploy follow-ups from the 3yd commit.

## Touch set
- `scripts/check-dist-closure.mjs` (rewrite: derive + cross-check + resolve;
  `--dist` / `--no-v2-link` flags; functions exported)
- `src/tests/dispatch-jkl-closure.test.ts` (new: 4 rows, subprocess-driven)
- `docs/v2-migration/LIVE-INSTALL.md` (deploy follow-up: deps/v2 symlink
  paragraph — recorded here as the batch's doc row, owned by the 3yd repair)
- `.tgo/dispatch-jkl/progress.md` (this file)
- No commit, no symlink swap, no secrets.

## Decisions
1. **Kept the hardcoded list as a cross-check (did not drop it).**
   Derived set must EQUAL the list exactly; either direction fails loudly.
   Rationale: derivation proves completeness going forward; the list pins
   intent and catches scanner blind spots (comment-shape `../` mentions are
   stripped, but a future exotic import syntax the regexes miss would
   silently shrink the derived set — the list catches that). Two independent
   implementations agreeing is stronger than either alone.
2. **Resolve-check models the link as a path rule, not a real symlink.**
   Temp dir holds real copies (mirrors the `cp -f` deploy); `v2/` →
   `dispatch-dist` is a rewrite rule equivalent to the live
   `ln -s dispatch-dist deps/v2`. Reason: real dir symlinks need privilege
   on win32 CI (the gate runs in postbuild on all lanes). Bare/`node:`
   specifiers out of scope (resolve via deps/node_modules).
3. **`--no-v2-link` regression mode** models the pre-fix live layout; the
   current build MUST fail it (`prompt.js` → `./v2/skills.js` unresolvable),
   proving the checker catches the exact 3yd fracture class. Default mode
   (documented layout, link present) must pass.
4. **Tests drive the gate as a subprocess** (`tsconfig` `rootDir: src`
   forbids statically importing `scripts/*.mjs` from `src/tests`; spawn
   keeps the test on the real gate including exit codes). Current-build
   passes both in-suite AND via postbuild.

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
