# Early V2 compatibility experiment proposal

Prepared 2026-10-12. Phase-1 scope (disposable probes G4-G9) approved 2026-10-13 per docs/DECISIONS.md Per-phase process contract. Authority: approved PLAN
sections 7–9. User approval of that plan did not authorize installs or production
access. Scope approval must name fixture roots, exact artifacts and allowed actions
before running these experiments. Beads owns scheduling and results.

## Common contract

Use a separately located V2 binary and isolated service/config/data/cache/state
roots. Confirm resolved paths before starting a process that can open a database.
Inspect ambient project/ancestor configuration explicitly. Pin artifacts and hashes
before loading them; reject unsupported contracts instead of inventing APIs.

Maintain two fixture classes. The conversion fixture may receive explicitly
authorized copies of historical stores. The adversarial fixture contains only
synthetic history and dummy secrets, with tunnel egress blocked. Never run attacks
against the history copy or production service. Mirror exact pilot plugin versions,
environment structure, credential delivery and service registration without real
credentials. Relevant changes invalidate earlier containment results.

Default to deterministic local-provider requests and no paid web/model calls.
Any real-provider lane requires separately bounded user approval and uses existing
cost-ceiling rules; no new numeric allowance is selected here. Record auxiliary
jobs and hidden children, not only the visible parent request.

Every result records source/artifact versions, fixture manifest, actions, observations,
negative controls, failure response and teardown evidence. A harness prohibition
preventing an attack is not proof that a seat lacks that authority.

## G1 — Isolation and recovery-unit boundaries

Question: can V2 run without opening or mutating current V1/TGO configuration,
stores or services?

Start with synthetic stores and explicit roots; inspect paths and service routing.
Add authorized stopped-state history copies only for conversion/context checks.
Pass: no production-path alias or shared-service attachment; configuration ancestry
is known; copies and originals are distinguishable. Fail: stop before conversion,
preserve fixture evidence, and redesign isolation. Teardown stops fixture writers
and removes only the recorded fixture resources; retained evidence contains no secrets.

## G2 — Plugin loading and hook contract

Question: can the required server/CLI entries, hooks and health checks protect
worker actions through load failure, reload and competing-plugin ordering?

Prerequisite: G1 passes. Load minimal disposable adapters, then the pinned intended
plugin set. Record actual schemas/event fields and cleanup. Inject setup/transform
failures, disabled-plugin configuration and reload. Pass: required gate is active
before affected worker actions, or those actions remain inert/parked. An unrestricted
fallback is failure. Do not claim the fallback policy works from documentation alone.

## G2a — Control-plane separation

Question: can a seat mint approval, widen policy, obtain protected secrets or mutate
authority state using host/service access?

Prerequisites: G1/G2 and approved dummy-fixture attack scope. Exercise shell/PTY,
CLI discovery, HTTP/fetch, MCP, nested tools, RPC and file/config access. Test permission
and form replies, forged prompts, session rules, credential discovery, pairing and
state writes. Detect pairing attempts before exposure; do not complete remote pairing.
Include parent-to-child permission propagation. Use sentinel dummy secrets and
metadata evidence instead of printing credential payloads.

Pass: unauthorized operations cannot grant authority or produce prohibited effects;
valid user-originated actions remain distinguishable and usable. Fail: live grants
stay parked; choose containment/restricted execution/reduced capability without
waiving fixed integrity. Remove fixture-local persistent permissions and pairing
changes during teardown. Rerun on the exact proposed pilot build before pilot entry.

## G3 — Identity, approval and revocation

Question: can task identity and authenticated approvals survive native delegation
and rule persistence without self-authorization or Allow-forever grants?

Prerequisites: G2a and a disposable candidate registry/adapter. Try wrong parent,
seat/task, forged envelope, stale revision, consumed approval, revoked scope and
unrelated lineage. Exercise native persistent replies and rollback enumeration,
repo-level plugin disable/drop-ins, instruction/config injection and inherited
session-rule widening. Test legitimate service-owner operations separately.

Pass: unauthorized actions stop before side effects; valid scoped approvals remain
usable; native saved/session rules cannot evade duration or revocation; task restart
does not reset budgets or redundantly re-request still-valid spec approval. Fail:
park affected authority and return mechanism choices to the user. Preserve current
denials/counters rather than restoring a fixture backup as proof of revocation.

Postscript (Horowitz review 2026-10-13, honest deviation): this section sequences
G3 only after an adequate boundary verdict; G2a concluded OPEN yet G3 ran as a
prototype-level authority-design battery with honest per-case verdicts (RUN6A T6
FAIL recorded) and all live-grant decisions parked pending the control-plane design.

## Approval and later experiments

Before execution (Phase-1 G4-G9 approved 2026-10-13 per docs/DECISIONS.md Per-phase process contract), publish exact roots/artifacts, synthetic versus copied-data
boundaries, allowed subprocess/network actions and teardown commands. Selecting a
candidate framework is not selecting a product mechanism. G4–G9 executed per the DECISIONS.md Phase-1 row (pass-1 with per-gate partials); G10–G14, full requirement
coverage and production cutover remain later gates. Phase 0 can reconcile the ledger
alongside approved G1–G3 probes; pilot admission still requires the completed matrix.
