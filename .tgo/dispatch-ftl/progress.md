# dispatch-ftl progress — single-`&` background separator reaches writer allow

## Objective
Close the Horowitz uyu round-five finding: single `&` (true bash list
terminator) bypassed the compound split, so `echo hi & rm -rf /` ran as one
segment with head `echo` and fell through to writer ALLOW.

## Touch set
- `src/v2/authority-gate.ts` — split RE + segment loop + gate comment (Q38 note).
- `src/tests/v2-shell-uyu.test.ts` — 6 new describes, 12 new its (sibling style).

## Decisions
- Split RE is now `/\r?\n|&&|\|\||&|;/` — `&&` matches before `&`, so `&&`
  still splits as one separator and single `&` splits on its own.
- `|&` deliberately NOT added to the split. `SHELL_PIPE_RE` (`/\|/`) already
  matches the `|` in `|&`; splitting on `&` leaves `|` in the left segment so
  the per-segment pipe deny fires (verified: `echo hi |& ls` → PIPE).
  Consuming `|&` whole would erase the pipe signal and open a bypass.
- Empty segments are skipped in the multi-segment loop: trailing `&`
  backgrounds a benign command → allow; `& &` empty middle skipped.
  All-empty input (bare `&`/`&&`/`;`) still denies UNCLASSIFIABLE fail-closed.
- Q38 note lives in the gate comment on `SHELL_COMPOUND_SPLIT_RE` (the place
  the compound-separator policy is documented). `docs/DECISIONS.md` Q38 line
  left untouched — Q1–Q51 are verbatim history, amendments govern.

## Test matrix (all writer unless noted)
- Deny DESTRUCTIVE: `echo hi & rm -rf /`, `ls & rm -rf .git` (arm 7),
  `echo hi; rm -rf /`, `echo hi && rm -rf /`, `echo hi & & rm -rf /`.
- Allow: `echo hi & ls`, `echo hi &` (trailing), `echo hi && ls`,
  `echo hi & & ls`.
- `|&`: `echo hi |& ls` → `G3-SHELL-DENY-PIPE`.
- Fail-closed: bare `&` → `G3-SHELL-DENY-UNCLASSIFIABLE`.
- Seat split: seeker `ls & rm -rf /tmp/x` → UNCLASSIFIABLE (no reason drift).

## Status
Complete. `npm test`: 1532 pass / 0 fail (baseline 1520 + 12 new; uyu file
63/63). `npx tsc --noEmit`: exit 0. No commit, no symlink swap, no live loop.
