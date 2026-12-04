# dispatch-aim — fold packet marker detection into the envelope gate

## Objective
Remove the R2 dual-gate sync drift between packet marker detection
(`DISPATCH-DELEGATION` token parse) and the delegation envelope gate, with
one gate, fail-closed posture preserved, and tests for the folded path.

## Touch set
- `src/v2/delegation.ts` (`SubagentLaunchRequest/Verdict` types +
  `DelegationRegistry.authorizeSubagentLaunch` — the single gate)
- `src/v2/plugin.ts` (`enforceSubagentIdentity` thinned to a throw/log
  adapter over the gate; orphaned `isIntentTerminal` import dropped)
- `src/v2/tools.ts` (`parseDelegationToken` documented as a no-authority
  extractor / fast-fail pre-check)
- `src/tests/dispatch-aim-subagent-gate.test.ts` (new: 7 rows)
- `.tgo/dispatch-aim/progress.md` (this file)
- Batched with dispatch-3yd; no commit, no symlink swap, no secrets.

## Decisions
1. **Choice: fold INTO the envelope gate** (not a parallel marker gate, not
   marker-only). The marker parse stays as a zero-authority extractor whose
   output feeds `authorizeSubagentLaunch`; the registry owns the full
   ordered check — token lookup, stored-envelope re-validation
   (`validateEnvelope`, NEW: the hook never re-validated), seat match,
   terminal state, parent binding — so token checks and envelope checks
   cannot disagree. Rationale: one ordered authority sequence in the
   delegation kernel, testable without the host harness; the hook keeps only
   throw/log behavior (messages and `delegation.before.*` log shapes
   unchanged, so existing hook tests pass unmodified).
2. **Fail-closed posture**: missing/unknown/mismatched marker → refuse;
   valid marker + invalid envelope → `DELEG-BAD-ENVELOPE` refuse (new tag,
   same recovery teaching); both valid → pass with parent link.

## Blockers
None. AFT `edit`/`write` tools were down (persistence version mismatch);
edits applied via python3 with /tmp backups, validated by `tsc` + suite.

## Status
Complete. `npx tsc --noEmit` exit 0; suite 1740/0 (baseline 1730/0 + 7 new
rows in this bead). Uncommitted; feeds the Horowitz review.

## Deploy + commit (2026-12-04, Dylan mechanical)
- Gates: `npm test` 1740/0, `npx tsc --noEmit` exit 0 (shared batch with dispatch-3yd).
- Rebuild + deploy: same two-target deploy as dispatch-3yd (dist/v2 IDENTICAL,
  9-file closure clean, adapter check OK); no aim-specific dist-root imports
  (all aim changes are v2-internal, mirror-safe).
- Deploy repair shared: `deps/v2` symlink → `dispatch-dist` for the new
  prompt.js → `./v2/skills.js` import (3yd-side); without it the adapter
  failed cold-boot resolve. Restarted; poll gate PASS.
- Live gate: `api plugin.list` 106 total / 106 active / 0 failed, id
  `dispatch` active; six `dispatch.*` tools.add since boot.
- Commit: batch `dispatch-3yd+aim`, message pins Horowitz READY.
