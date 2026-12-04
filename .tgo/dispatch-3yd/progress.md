# dispatch-3yd — single invariant binding prompt-core cap count to exposure ledger

## Objective
Eliminate the R3 drift risk between the two 500/1000 prompt-core count sites
with one authoritative source, plus a test that fails if the sites drift.

## Touch set
- `src/v2/skills.ts` (authoritative-source comment; values unchanged)
- `src/prompt.ts` (PROMPT_CORE_TARGET/HARD_CAP now derive from the
  `PROMPT_TARGET/HARD_CAP_TOKENS` pair; import added)
- `src/tests/workflow.test.ts` (the `<= 1000` literal now reads
  `PROMPT_CORE_HARD_CAP` — third literal site joined to the invariant)
- `src/tests/dispatch-3yd-cap-invariant.test.ts` (new: 3 rows)
- `.tgo/dispatch-3yd/progress.md` (this file)
- Batched with dispatch-aim; no commit, no symlink swap, no secrets.

## Decisions
1. **Authoritative home = `src/v2/skills.ts`** (F8-PS-02 budget home:
   `checkPromptCoreBudget`, `assertPromptCoreBudget`, `trimToCap` already
   enforce there and `plugin.ts` already consumes them). The assembly copy in
   `src/prompt.ts` derives via typed aliases
   (`PROMPT_CORE_TARGET: 500 = PROMPT_TARGET_TOKENS`), so drift is
   structurally impossible — one literal pair, two names.
2. **Ledger tie asserted, not just aliased**: the suite pins
   `DEFAULT_EXPOSURE_BOUND (2000) > PROMPT_CORE_HARD_CAP (1000)` with warn
   band `0.75` (threshold 1500), so core-fitting prompts never park on
   exposure; plus a behavioral row (skills-side trim/check refuses exactly
   where the assembly refuses).

## Blockers
None. AFT `edit`/`write` tools were down (persistence version mismatch);
edits applied via python3 with /tmp backups, validated by `tsc` + suite.

## Status
Complete. `npx tsc --noEmit` exit 0; suite 1740/0 (baseline 1730/0 + 3 new
rows in this bead). Uncommitted; feeds the Horowitz review.

## Deploy + commit (2026-12-04, Dylan mechanical)
- Gates: `npm test` 1740/0, `npx tsc --noEmit` exit 0.
- Rebuild: `npm run build` exit 0, postbuild closure check `dist closure complete (9 files)`.
- Deploy target 1: `cp -f dist/v2/* deps/dispatch-dist/` → `diff -r` IDENTICAL.
- Deploy target 2 (9-file closure): pi-bootstrap/prompt/seat-models/tool-surface + seats/*.js + bootstrap/index.js → all `diff -q` clean; `node --check` adapter OK.
- Deploy repair (Dylan, live-root only, no repo change): this bead's
  `src/prompt.ts` adds `from "./v2/skills.js"`, which resolves in-repo
  (`dist/v2/skills.js`) but fractured the live layout (`deps/prompt.js` →
  `deps/v2/skills.js` missing) — first restart polled 105/1 with
  `Cannot find module './v2/skills.js' imported from deps/prompt.js`.
  Fix: `deps/v2` symlink → `dispatch-dist` (mirrors the dist/v2 layout for
  dist-root files; existing absolute adapter paths untouched; skills.js is
  zero-dependency so the link carries no transitive risk). Only dist-root
  file with a `./v2/` import is prompt.js (scoped via grep); v2-internal
  and `..` imports mirror cleanly. Restarted; poll gate PASS.
- Live gate: `api plugin.list` 106 total / 106 active / 0 failed, id
  `dispatch` active (local dispatch-adapter); six `dispatch.*` tools.add
  since boot in tmp/dispatch-live244.jsonl.
- Commit: batch `dispatch-3yd+aim`, message pins Horowitz READY.
