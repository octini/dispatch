# dispatch-6nn — F15 retrieval-discipline v1 (Dylan)

## Objective
Port the Pi-era claim detector + cold-read wiring + promotion ladder to V2
(src/v2), wire the LensPacket/tool/packet path, add the build-time skill
gate. No commit (Horowitz review follows). F10 fork-independent.

## Touch set
- NEW src/v2/claims-detector.ts (pure, no I/O): fresh-fact six + sentence
  patterns (Pi-era port), classifier (source-link | file:line |
  user-instruction | none), detectClaims (unattributed-only), handleUnattributed
  (disclose "no source found" / drop), scanArtifactForReview + emptyClaimFindings,
  validateClaimFindingsSection, F10 stamp-shape composition
  (validateEvidenceStampShape / validateClaimStamp over the stampEvidence shape),
  promotion ladder (advanceClaimPromotion, ClaimRuleRegistry with pilot-run-ref +
  F2-Q6 sign-off, forged kinds refuse, snapshot/restore),
  claimsBlockReview consult, claimReportEntries.
  Registry placement: inside claims-detector.ts (spec allowed sibling; one
  module keeps the kernel import-cycle-free).
- src/v2/review.ts: LensPacket gains claimFindings (required); synthesizeCouncil
  freeze check refuses absent section (COUNCIL-CLAIM-FINDINGS-MISSING); verdict
  findings merge the claim report entries (empty pass merges nothing);
  CouncilRegistry.recordRun mirrors the refusal; packetClaimsBlockReview wrapper.
- src/v2/tools.ts: isCouncilRunRecord refuses unsectioned packets; packet JSON
  schema requires + pins claimFindings; description documents the section.
- src/v2/skills.ts: gateSkillTextAdmission (F15-RD-02 build twin; F8 consumes it).
- 7 test fixtures gain the empty section (minimal constructors):
  v2-review, dispatch-607, dispatch-4sk-stage-c (x4 literals), dispatch-6si,
  v2-plugin-load, v2-service-binding, v2-tools.
- NEW src/tests/v2-claims.test.ts (33 tests).

## Decisions
- claimFindings entry shape {claim, position, classification, categories,
  quotedWithoutSource, disclosure?}: spec's {claim, position, classification,
  disclosure?} plus categories (registry matching needs them).
- Empty rule scope = catch-all in claimsBlockReview (documented).
- user-signed→blocking requires both evidences held (supplied or stored);
  re-supplied forged sign-off at blocking refuses FORGED.
- Pi-era advancePromotion semantics preserved verbatim in advanceClaimPromotion.

## Blockers
None.

## Status
Complete — tests 2294/0 (baseline 2261/0, +33 new), tsc --noEmit clean.
No commit, no deploy, no symlink swap.

## Deferred (recorded, no code)
- RD-03 claim-core composition in the F12 3-item re-injection set (lands with F12).
- RD-08/WR-14 surface priming (lands with F10).

## Revision (review round 1 — Horowitz findings)
- FIX 1 (REQUIRED): gateSkillTextAdmission aligned to source-link-only
  reference semantics (Pi-era checkSkillText; checkSkillClaims). DECISION: the
  build gate's bar is a RETRIEVED SOURCE LINK (F10-WR-09 stamp class), not any
  attribution — file:line / user-instruction claims REFUSE (same class as none).
  Rationale: a code reference is not a retrieved source. Runtime keeps the full
  three-way split; build-time demands the link. Tests: file:line + user refuse,
  link + procedure pass.
- FIX 2: QUOTED set restored to Pi-era exactly (["'`„“], U+201E + U+201C);
  test pins „ flags, ”-alone does not.
- FIX 3: tool schema items pin categories (required + enum); malformed section
  → COUNCIL-CLAIM-FINDINGS-BAD at synthesizeCouncil/recordRun (MISSING stays for
  absent); BAD branch tested both sites.
- FIX 4: restore enforces the blocking evidence invariant (pilotRunRef +
  valid sign-off, else malformed refusal fail-closed with state cleared); tested.
- FIX 6: catch-all blocking rule test; tool-boundary unsectioned-packet refusal
  test (COUNCIL-BAD-REQUEST); quotedWithoutSource tests.
- FIX 7: 7 fixture files import CLAIM_DETECTOR_VERSION (10 sites, no literals).
- ITEM 5 (record, no action): blocking consult is kernel-provision only;
  RD-12 blocking stays a FUTURE probe (recorded follow-up).
- ITEM 8 (record, no action): AGENTS.md/.beads housekeeping benign, separate
  commit concern.
- ITEM 9 (record, no action): out-of-scope omissions confirmed intentional.
- Suite: 2305/0 (baseline 2294/0, +11 new); tsc --noEmit clean. No commit.

## Commit + deploy (2026-12-06, round-1 fixes)

- Gates: `npm test` 2305 pass / 0 fail (644 suites); `npx tsc --noEmit` clean (exit 0).
- Deploy: `npm run build` green (postbuild closure gate: 9 files, deployed layout resolves); two-target copy to `/Users/ryan/opencode/dispatch-live-244/deps/` (Target 1 `dist/v2/*` -> `deps/dispatch-dist/` 56 files; Target 2 9-file closure -> `deps/` root: pi-bootstrap.js, prompt.js, seat-models.js, tool-surface.js, seats/{dispatcher,seeker,expert,writer}.js, bootstrap/index.js); `diff -r dist/v2 deps/dispatch-dist` IDENTICAL; all 9 closure diffs identical; `node --check deps/dispatch-adapter/index.js` OK; `deps/v2 -> dispatch-dist` symlink intact.
- Live verify (port 49378 restart: old PID 64394 -> new PID 73890 LISTEN): `/tmp/pollgate.sh` POLL_PASS iter=2; `api plugin.list` 106 total / 0 failed, dispatch active (local path deps/dispatch-adapter); tools.add since boot = EIGHT tools (delegate, status, complete, approve, bead, review, sdd, memory) — service loads clean, zero dispatch load failures since restart.
- ACTIVATION: this deploy turns on the claim detector + the cold-read packet section — deployed claims-detector.js carries the detector, review.js/tools.js carry claimFindings, skills.js carries the source-link-only build gate.
