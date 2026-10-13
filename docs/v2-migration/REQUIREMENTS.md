# V2 requirement reconciliation index

Prepared 2026-10-12 under the approved migration plan. Research ticket:
`dispatch-4mw.1`, Reconcile the approved requirement inventory and amendments.
This ledger does not authorize probes, implementation or production changes.

## Inventory

| Ledger | Feature definitions | Shared definitions | Historical scenarios |
|---|---:|---:|---:|
| [F1–F9](REQUIREMENTS-F1-F9.md) | 116 | 0 | 185 |
| [F10–F18 and primary](REQUIREMENTS-F10-F18.md) | 98 | 36 | 195 |
| Total | **214** | **36** | **380** |

The historical primary-spec headline of 212 excludes F3-SD-03a and F3-SD-04a.
Count definitions, not number ranges or repeated references. This correction adds
no new requirements and renames none. Shared definitions comprise nine PS-INV,
sixteen PS-SEAM and eleven historical PS-GATE identifiers. The V2 experiment gates
G1–G14/G2a are different identifiers, not replacements for those source obligations.

Each row links the source, preserved obligation, proposed V2 owner, experiment
gate, historical scenarios and disposition. Source clauses and later approved
decisions govern; ledger summaries and extracted snapshots are navigation aids.
Line references and snapshots must be refreshed if their sources change.

## Coverage limits

The F1–F9 ledger identifies seven definitions without a directly tagged feature
scenario. The other ledger marks 109 rows with absent or partial scenario mapping;
that is a row count, not 109 distinct missing tests. A historical scenario may cover
several requirements, and an invariant row may require several adversarial cases.
Neither number establishes executable or full-clause coverage.

Before Phase 0 closes, review the mappings against complete clauses, reconcile
later amendments and unsigned/pending pins, and record a verification case for
every preventive control. Before pilot entry, F13 requires executed evidence and
the signed-string and explicit-user-approval legs. None has run for V2.

## Amendment register

| Change | Authority/status | Required treatment |
|---|---|---|
| Pi to OpenCode V2; macOS CLI only | User-directed destination, migration plan approved | Record host/bootstrap/tool/packaging replacements and Windows removal per stable ID; preserve failure semantics |
| Pi harness and both-OS lanes | Host/platform superseded; replacement not yet proven | Preserve S-suite, coverage, controlled retry, signed strings and pilot gates; select real-host macOS harness through evidence |
| Context ownership | Q3 reopens Pi path-(a) pin; Q5 preserves manual controls | Compare alternatives; no owner selected, no silent loss of controls |
| Retrieval | Three-option comparison approved; winner pending | Include native-first, optional donsetch and donsetch-primary with markdown.new/Context7; retain zero-paid default |
| Protected defaults | Proposed F2-PE-03 extension, not yet approved | Present operation-specific host-authority surfaces with owner-service carve-outs; fixed integrity itself remains binding |
| Primary agents and Writer shell | Plan section 10 choices open | Define alternate-agent boundaries and establish control-plane isolation before live grants |
| Grant persistence | F2 store/mechanism open | Preserve no Allow-forever grant; scope/duration/revocation includes native saved and session rules |
| Magic secondary memory | Mechanism choice open | Preserve historical access; no authoritative promotion outside F11; test per-seat/task and headless boundaries |
| Prompt/tokenizer accounting | Existing budgets unchanged; host measurement pending | Preserve top/bottom and one-home accounting; re-pin actual token units and request exposure |
| User-primary bash and later build pins | Historical user decisions, not V2 containment proof | Preserve provenance; revalidate mechanisms and stale platform-specific evidence |

The user's approval of the F5 wiring presentation also approved its explicitly
requested lineage-cap 4 and sweep-TTL 7-day defaults. Older records still label
them pending. The F1–F9 ledger carries a superseding approval note; do not re-ask
these values or count the stale labels as current decisions. V2 verification is
still required, particularly preservation of cancellation and budget evidence.

Historical completion/status labels in PRIMARY-SPEC, HANDOFF and pin records are
not V2 certification. Preserve originals; use the migration plan and this index
for current work. A pending pin, a user-held deferral and an unimplemented required
service are separate states. Do not turn one into another by summary wording.

## Decision frontier

The Beads map **Find the way to a requirement-complete OpenCode V2 migration**
(`dispatch-4mw`) owns the frontier. PLAN section 10 records the decision set.
Containment, context, retrieval and memory mechanisms depend on experiment evidence;
they need not be guessed before the experiments. No unchanged approved requirement
needs another vote. Primary-agent policy is settled by user agreement: Dispatcher
default, native Plan as a clearly separate read-only mode, and native Build outside
normal selection unless explicitly enabled in a separately bounded mode. Fixed
integrity holds across agent switching; host enforcement still needs G2/G3 evidence.

The bounded early experiment proposal is in [EXPERIMENTS.md](EXPERIMENTS.md).
It requests scope approval; it is not a record of execution or permission to install.
