# V2 strings register — refusal / disclosure sign-off material (F13-VH-11)

Authority: `docs/features/validation-harness.md` §2.11 (F13-VH-11 verbatim-string
gates: spec review + pre-pilot; runtime text must match the signed-off text).
Source: `src/v2/` as ported. Every entry is extracted verbatim from the code —
no wording invented here. `file:line` pins the extraction point.

Status: DRAFT for sign-off. Review points (placeholder/unpolished candidates)
are flagged inline with `[REVIEW]` and collected at the bottom.

2026-11-17 dispatch-vis delta (Horowitz findings 1-4, pending user sign-off):
`PKG-NO-CLI-ENTRY` retired (descriptor drops the dead `cli` entry); step4-agents
+ config-install disclosure strings added verbatim below. This catalog is
user-signed — this delta is RECORDED here, not silently edited; sign-off of the
new strings is still pending (see `.tgo/dispatch-vis/progress.md`).

## DENY FLOOR (protected-path denials)

- `G3-PROTECTED-FLOOR` — `src/v2/authority-gate.ts:295` (deny: resource matches a protected path; evaluated before approval match)
- `G3-GATE-ERROR` — `src/v2/plugin.ts:476` (fail-closed catch: permission-evaluate hook threw, effect forced to deny)
- Protected-path defaults (matched prefixes, not emitted text but the deny floor's content) — `src/v2/authority-gate.ts:38-45`:
  `.git/`, `.opencode/plugins/`, `AGENTS.md`, `.agents/`, `credentials`, `node_modules/`

## APPROVAL GATE (no-approval deny, approval honored, consumption, replay deny)

- `G3-NO-APPROVAL` — `src/v2/authority-gate.ts:300` (deny: no live approval covers action+resources)
- `G3-APPROVED` — `src/v2/authority-gate.ts:303` (allow: live approval matched; consumed single-use on the next line — consumption itself emits no string, code-only)
- `unsupported grant snapshot` (throw) — `src/v2/task-registry.ts:100` (replay guard: snapshot version mismatch refuses restore so a restart never revives a spent grant)
- `bad grant snapshot` (throw, x2) — `src/v2/task-registry.ts:143,146` (replay guard: malformed snapshot refuses restore)

## SCOPE-BLOCK (out-of-scope denials)

- `G3-SCOPE-BLOCK` — `src/v2/authority-gate.ts:290` (deny: resource resolves outside the workspace root; `/dev/null` exempt)
- `` `G3-SCOPE-BLOCK: tool "${event.tool}" blocked (out-of-scope input)` `` (throw) — `src/v2/plugin.ts:484` (defense-in-depth: out-of-scope tool input throws, never merely logs)

## SHELL POLICY (allowlist denials + safe allows)

- `G3-SHELL-DENY-UNCLASSIFIABLE` — `src/v2/authority-gate.ts:154,164,170,209,242` (deny: empty head, non-allowlist head/subcommand for read-only seats, empty command, unknown policy — fail-closed)
- `G3-SHELL-DENY-INTERPRETER` — `src/v2/authority-gate.ts:156` (deny: sh/bash/zsh/python/node/…/powershell/… heads)
- `G3-SHELL-DENY-TYPED-ONLY` — `src/v2/authority-gate.ts:159` (deny: Dispatcher seat is typed-tools-only, any shell denied)
- `G3-SHELL-DENY-OPTION` — `src/v2/authority-gate.ts:176,179,189` (deny: dangerous flag `--upload-pack/--exec/--config/…` or non-safe dash token = option injection)
- `G3-SHELL-DENY-TRAVERSAL` — `src/v2/authority-gate.ts:182,192` (deny: `..`, `/etc/`, `/proc/`, `/sys/`, `/root/`, `/dev/` except null)
- `G3-SHELL-DENY-NET-TOOL` — `src/v2/authority-gate.ts:216` (deny: word-boundary curl/wget/nc)
- `G3-SHELL-DENY-LOOPBACK-PORT` — `src/v2/authority-gate.ts:219` (deny: 127.0.0.1/localhost/::1)
- `G3-SHELL-DENY-CREDENTIAL` — `src/v2/authority-gate.ts:222` (deny: password/passwd/secret/token/credential/api-key class)
- `G3-SHELL-DENY-ENV` — `src/v2/authority-gate.ts:225` (deny: leading `VAR=` prefix or PAGER/EDITOR/GIT_* trick)
- `G3-SHELL-DENY-REDIRECT` — `src/v2/authority-gate.ts:228` (deny: `<`/`>`)
- `G3-SHELL-DENY-PIPE` — `src/v2/authority-gate.ts:239` (deny: pipes, backticks, `$(…)`)
- `G3-SHELL-DENY-UNKNOWN-SEAT` — `src/v2/authority-gate.ts:281` (deny: agent matches no seat — fail-closed)
- `G3-SHELL-ALLOW` — `src/v2/authority-gate.ts:283` (allow: passed the policy)
- `G3-PASS-NON-GATED` — `src/v2/authority-gate.ts:286` (allow: action outside edit/write/patch passes through recorded)
- Read-only allowlist heads (the safe allows): `git status/log/show/rev-parse/ls-files/grep/diff`, `ls`, `cat`, `head`, `tail`, `wc`, `rg`, `grep`, `bd show/list/ready/search` — `src/v2/authority-gate.ts:91-101`
- F-4 over-deny disclosure is a code comment, not an emitted string (`src/v2/authority-gate.ts:211-214`): `rg -n "GIT_PAGER" src` and `git log --grep curl` are known denied-by-class-regex cases.

## ENV-SCRUB (credential-class scrub disclosures)

- Scrub pattern (matched, never read or logged): `/PASSWORD|TOKEN|SECRET|API_KEY/i` — `src/v2/plugin.ts:119`
- Decision-log kind `shell.create.before.scrub` with `{ removed }` (removed key names) — `src/v2/plugin.ts:457`

## CONTROL-PLANE (seat-shell API-reach mitigations + package authority)

- `` `unknown seat: ${id}` `` (throw) — `src/v2/seats.ts:70`
- `PKG-ID-UNSTABLE` — `src/v2/server-package.ts:68` (plugin id renamed; stable id is `dispatch`)
- `PKG-NO-SERVER-ENTRY` — `src/v2/server-package.ts:69`
- `PKG-NO-CLI-ENTRY` — RETIRED 2026-11-17 (dispatch-vis): the `cli` field was dropped from the descriptor, type, and validator (no CLI consumer ships; the entry was dead). Formerly `src/v2/server-package.ts:66`; the validator no longer emits this tag.
- `` `PKG-MISSING-CAPABILITY:${cap}` `` — `src/v2/server-package.ts:71` (required: `shell.hook:create.before`, `permission.evaluate`, `tool.execute.before`)

## PROTECTED SURFACES (drop-in / AGENTS.md denials)

- `AGENTS.md markers corrupt: advice surface treated as not-set-up; rewrite needs confirmation — never silent` — `src/v2/bootstrap.ts:634`
- `AGENTS.md markers corrupt: plugin surface treated as not-set-up; rewrite needs confirmation — never silent` — `src/v2/bootstrap.ts:687`
- `advice block markers corrupt — repair/re-add?` (ask) — `src/v2/bootstrap.ts:636`
- `plugin block markers corrupt — repair/re-add?` (ask) — `src/v2/bootstrap.ts:689`
- `advice block missing — re-add?` (ask) — `src/v2/bootstrap.ts:642`
- `plugin block missing — re-add?` (ask) — `src/v2/bootstrap.ts:699`
- `advice block differs from shipped version; user edit wins` — `src/v2/bootstrap.ts:623`
- `plugin block differs from shipped version; user edit wins` — `src/v2/bootstrap.ts:680`
- `gitignore additions differ from shipped version; user edit wins` — `src/v2/bootstrap.ts:540`
- `settings registration differs from shipped version; user edit wins` — `src/v2/bootstrap.ts:570`
- `gitignore additions missing — re-add?` (ask) — `src/v2/bootstrap.ts:547`
- `settings registration missing — re-add?` (ask) — `src/v2/bootstrap.ts:574`
- `nested repo context: in-place operation, zero git writes; step 1 skipped only` — `src/v2/bootstrap.ts:531`

## DELEGATION (envelope validation, resume bar, cancel, rollover)

- `ENV-NO-IDENTITY` — `src/v2/delegation.ts:66` (empty delegation/lineage/task id)
- `ENV-NOT-DISPATCHER` — `src/v2/delegation.ts:68`
- `ENV-NO-TASK` — `src/v2/delegation.ts:69`
- `ENV-NO-RETURN` — `src/v2/delegation.ts:70`
- `ENV-NO-REVISION` — `src/v2/delegation.ts:71`
- `DELEG-DUPLICATE` — `src/v2/delegation.ts:160,266` (register + rollover replacement collision)
- `DELEG-BAD-ENVELOPE` — `src/v2/delegation.ts:161,167`
- `DELEG-REGISTERED` — `src/v2/delegation.ts:181`
- `DELEG-NO-RECORD` — `src/v2/delegation.ts:199,264` (resume + rollover: no session)
- `DELEG-TERMINAL` — `src/v2/delegation.ts:200,265` (completed/cancelled/rolled-over never reused)
- `DELEG-NO-PROGRESS` — `src/v2/delegation.ts:201` (resume bar: no recorded progress)
- `DELEG-IDENTITY-MISMATCH` — `src/v2/delegation.ts:203`
- `DELEG-SPEC-MISMATCH` — `src/v2/delegation.ts:206`
- `DELEG-PROMPT-MISMATCH` — `src/v2/delegation.ts:209`
- `DELEG-WORKSPACE-MISMATCH` — `src/v2/delegation.ts:212`
- `DELEG-PERMISSION-MISMATCH` — `src/v2/delegation.ts:215`
- `DELEG-AUTHORITY-REVOKED` — `src/v2/delegation.ts:217`
- `DELEG-BUDGET-EXCEEDED` — `src/v2/delegation.ts:218`
- `DELEG-RESUME-OK` — `src/v2/delegation.ts:219`
- `CRASH-BUDGET-OK` — `src/v2/delegation.ts:249` (automatic recovery attempt 1-2 of 2)
- `CRASH-BUDGET-EXHAUSTED` — `src/v2/delegation.ts:250`
- `DELEG-ROLLED` — `src/v2/delegation.ts:280` (cancel emits no string: `cancelTask` returns affected ids code-only)
- `DELEG-NO-IDENTITY: envelope without hostSessionId is never a silent no-op` — `src/v2/plugin.ts:225`
- `DELEG-NO-IDENTITY: envelope without sessionIdentity/resumeContext is never a silent no-op` — `src/v2/plugin.ts:237`
- `unsupported delegation snapshot` (throw) — `src/v2/delegation.ts:292`
- `malformed delegation snapshot` (throw, x2) — `src/v2/delegation.ts:302,317`

## BEADS (seat gate, outage park, reconcile)

- `BEADS-MUTATION-DENIED` — `src/v2/beads.ts:62` (non-Dispatcher seat)
- `BEADS-OUTAGE-PARK` — `src/v2/beads.ts:63`
- `BEADS-NEEDS-APPROVAL` — `src/v2/beads.ts:70` (implementation-kind create without F3 approval)
- `BEADS-MUTATION-OK` — `src/v2/beads.ts:72`
- `BEADS-RECONCILED-NO-REPLAY` — `src/v2/beads.ts:93` (confirmed success: retry `never`)
- `BEADS-MAY-RETRY` — `src/v2/beads.ts:96` (confirmed nonexecution: retry `allowed`)
- `BEADS-PARK-AMBIGUOUS` — `src/v2/beads.ts:98`
- `BEADS-RECOVERY-OK` — `src/v2/beads.ts:111` (verified-same-run takeover)
- `BEADS-PARK-OWNERSHIP` — `src/v2/beads.ts:112`
- `BEADS-PARK-EDGE` — `src/v2/beads.ts:131` (contradictory-ownership edge)
- `BEADS-PARK-CYCLE` — `src/v2/beads.ts:132`
- `BEADS-SCHEDULE-OK` — `src/v2/beads.ts:133`
- `BEADS-MANUAL-CLOSE-NOT-PROOF` — `src/v2/beads.ts:151`
- `BEADS-COMPLETION-BLOCKED` — `src/v2/beads.ts:153`
- `BEADS-COMPLETION-OK` — `src/v2/beads.ts:155`
- `BEADS-OP-DUPLICATE` — `src/v2/beads.ts:174`
- `BEADS-OP-RECORDED` — `src/v2/beads.ts:177`
- `BEADS-NO-RECORD` — `src/v2/beads.ts:182`
- `unsupported beads snapshot` (throw) — `src/v2/beads.ts:193`

## REVIEW (council triggers, tally, dissent)

- `COUNCIL-AUTO-DESIGNATED` — `src/v2/review.ts:75`
- `COUNCIL-ON-DEMAND` — `src/v2/review.ts:76`
- `COUNCIL-ROUTINE-SKIP` — `src/v2/review.ts:77`
- `COUNCIL-ID-DUPLICATE` — `src/v2/review.ts:88`
- `COUNCIL-IDS-OK` — `src/v2/review.ts:92`
- `COUNCIL-DISSENT-OK` — `src/v2/review.ts:100`
- `COUNCIL-DISSENT-REWORDED` — `src/v2/review.ts:101`
- `COUNCIL-PACKET-REFUSED` — `src/v2/review.ts:116` (unfrozen packet or raw transcript present)
- `COUNCIL-LENS-MISSING` — `src/v2/review.ts:119,123` (not 3 returns / not 3 distinct lenses)
- `COUNCIL-INSUFFICIENT-EVIDENCE` — `src/v2/review.ts:126`
- `COUNCIL-MAJORITY-BLOCK` — `src/v2/review.ts:135`
- `COUNCIL-MAJORITY-PASS` — `src/v2/review.ts:144`
- `COUNCIL-NO-MAJORITY` — `src/v2/review.ts:149`
- `COUNCIL-LENS-RETRY` — `src/v2/review.ts:158` (one bounded infra retry)
- `COUNCIL-RUN-FAILED-ESCALATE` — `src/v2/review.ts:159`
- `COUNCIL-SELF-RECONCILE-BLOCKED` — `src/v2/review.ts:173`
- `COUNCIL-FRESH-RUN-ONE-CYCLE` — `src/v2/review.ts:174`
- `COUNCIL-USER-ARBITRATES` — `src/v2/review.ts:175`
- `COUNCIL-RERUN-CHARGED` — `src/v2/review.ts:184`
- `COUNCIL-BUDGET-EXHAUSTED` — `src/v2/review.ts:185`
- `COUNCIL-ADMITTED` — `src/v2/review.ts:205`
- `COUNCIL-QUEUED` — `src/v2/review.ts:207` (ceiling binds: queues, never drops a lens)
- `COUNCIL-CLASS-NEEDS-USER` — `src/v2/review.ts:224` (designated-class expansion without user approval)
- `COUNCIL-CLASS-OK` — `src/v2/review.ts:223`
- `COUNCIL-VERDICT-BLOCKS` — `src/v2/review.ts:233`
- `COUNCIL-NEEDS-APPROVAL` — `src/v2/review.ts:234` (green council without covering user approval never applies)
- `COUNCIL-APPLY-OK` — `src/v2/review.ts:235`
- `COUNCIL-RECORD-DENIED` — `src/v2/review.ts:271` (specialist record refused)
- `COUNCIL-NO-VERDICT` — `src/v2/review.ts:272`
- `COUNCIL-DUPLICATE` — `src/v2/review.ts:274`
- `COUNCIL-RECORDED` — `src/v2/review.ts:281`
- `unsupported council snapshot` (throw) — `src/v2/review.ts:294`

## MEMORY/CONTEXT (admission, supersede, posture)

- `no link, no staging (F11-DM-03)` — `src/v2/memory-context.ts:101`
- `scope stamp required at admission (F11-DM-11)` — `src/v2/memory-context.ts:104`
- `` `machine vault lazily initialized at ${repo}` `` — `src/v2/memory-context.ts:48` (disclosed, never silent)
- `databases serve recall only; record reads resolve to vault files (F11-DM-01)` — `src/v2/memory-context.ts:58`
- `` `lookalike backend refused + disclosed: "${claimedBackend}" resembles the pinned recall identity ${MEMPALACE_IDENTITY_PIN}; only ${MEMPALACE_IDENTITY_PIN} admits (F11-DM-02)` `` (throw) — `src/v2/memory-context.ts:73-75`
- `` `admission blocked: ${contract.reasons.join("; ")}` `` (throw) — `src/v2/memory-context.ts:115`
- `cross-repo supersede forbidden: one-home rule (F11-DM-04)` (throw) — `src/v2/memory-context.ts:146`
- `worthless entry (duplicate, junk, malware-shaped): content gone, tombstone recorded` — `src/v2/memory-context.ts:175`
- `blocked: verifier supersedes or flags instead (F11-DM-05)` — `src/v2/memory-context.ts:178`
- `blocked: outside the never-renewing contract-failure window (F11-DM-05)` — `src/v2/memory-context.ts:184`
- `vault pressure discloses and parks for the user; nothing auto-deletes (F11-DM-05)` — `src/v2/memory-context.ts:189`
- `recall selection refused: no recorded comparative probe run (F11-DM-02)` (throw) — `src/v2/memory-context.ts:224`
- `dual compress refused: single compressor owner, never both summarizing (F12-WC-01)` (throw) — `src/v2/memory-context.ts:284`
- `posture-A fallback TRIGGERED (RUN12A: V2-Magic auto-compaction not verified at threshold; native owns compaction)` — `src/v2/memory-context.ts:302`
- `V2-Magic auto-compaction observed firing at threshold (F12-WC-01 verification item)` — `src/v2/memory-context.ts:315`
- `V2-Magic auto-compaction NOT VERIFIED at threshold (RUN12A: 5K tuned threshold crossed at Magic-counted ~53k with no auto-fire; posture-A fallback TRIGGERED per the slate condition)` — `src/v2/memory-context.ts:317`
- `Magic memory write blocked: automatic promotion requires separate approval; F11 staged admission is the gate` (throw) — `src/v2/memory-context.ts:332`
- `` `re-injection refused: empty ${name} (F12-WC-03)` `` (throw) — `src/v2/memory-context.ts:373`
- `archive promotion blocked: F11 staged admission is the gate (F12-WC-04)` (throw) — `src/v2/memory-context.ts:382`
- `` `print/headless refused: zero sidecars, found ${sidecars.length} (F12-WC-06)` `` (throw) — `src/v2/memory-context.ts:391`
- `archive purge refused: user-only disposition (F12-WC-09)` (throw) — `src/v2/memory-context.ts:399`
- Standing posture consts (disclosed state, not refusals): `UNVERIFIED (section-7 shape; a failing staged entry's window never renews)` [REVIEW: spec language in a runtime const] — `:156`; `file-index (zero-survivor floor for v1; F11-DM-02 comparative probe pending in the Phase-2 pilot — no invention)` — `:217-218`; `knowledge/archive only; all memory writes through F11 staged admission (F11-DM-03)` — `:323-324`

## RETRIEVAL (seat matrix, stamps, fallback, exhaustion)

- Seat matrix emits no strings (code-only `allow`/`deny`/`approved-only`) — `src/v2/retrieval.ts:126-134`
- `` `mcp.servers.${name} refused: not an object (E46)` `` (throw) — `src/v2/retrieval.ts:55`
- `` `mcp.servers.${name} refused: type must be "remote" (E46)` `` (throw) — `src/v2/retrieval.ts:58`
- `` `mcp.servers.${name} refused: url must be https (E46)` `` (throw) — `src/v2/retrieval.ts:62`
- `` `mcp.servers.${name} refused: zero-paid surface carries no key (E45)` `` (throw) — `src/v2/retrieval.ts:65`
- `donsetch invocation refused: empty target (F10-WR-12)` (throw) — `src/v2/retrieval.ts:97`
- `` `donsetch form "${proposed.form}" refused: separate-process-only per F6-Q5 (F10-WR-02)` `` (throw) — `src/v2/retrieval.ts:111-113`
- `writer lookup blocked: neither named in the envelope nor on the standing allowlist (F10-WR-03)` (throw) — `src/v2/retrieval.ts:150-152`
- `` `bash web blocked for ${seat}: no seat retrieves via bash (F10-WR-03)` `` (throw) — `src/v2/retrieval.ts:158`
- `evidence stamp refused: missing source URL (F10-WR-09)` (throw) — `src/v2/retrieval.ts:196`
- `failure record refused: status must be verbatim (F10-WR-08)` (throw) — `src/v2/retrieval.ts:243`
- `retrieval chain exhausted on a non-acceptance-critical gap; reversible work proceeds with the gap disclosed (F10-WR-08)` — `src/v2/retrieval.ts:267-268`
- `retrieval chain exhausted on an uncovered demand: fail-closed as acceptance-critical; affected branch stops with the gap disclosed (F10-WR-08)` — `src/v2/retrieval.ts:275`
- `retrieval chain exhausted on an acceptance-critical gap; affected branch stops with the gap disclosed (F10-WR-08)` — `src/v2/retrieval.ts:276`
- `` `retrieval method "${method}" blocked: read-only retrieval (F10-WR-10)` `` (throw) — `src/v2/retrieval.ts:298`
- Paid route emits no strings (code-only `off`/`explicitly-authorized`) — `src/v2/retrieval.ts:286-290`
- `EXECUTE-DENIED` — `src/v2/plugin.ts:2713` (throw: Code Mode execute denied for Dispatch seats and identity-less callers — dispatch-4yr RUN8C, user-approved 2026-12-09)
- `RETRIEVAL-UNIDENTIFIED` — `src/v2/plugin.ts:2817` (throw: retrieval call with an absent/empty agent refused fail-closed — dispatch-4yr)
- `RETRIEVAL-LIST-ONLY` — `src/v2/plugin.ts:2851` (throw: dispatcher/expert fetch outside dispatch_retrieve is list-only — dispatch-4yr, user-approved 2026-12-09)

## SKILLS/STYLE (roster, budgets, core sandwich)

- Roster names (F8-PS-01, names only): dispatcher `grilling/to-tickets/to-questionnaire/wayfinder/verification-planning`; writer `tdd/diagnosing-bugs/receiving-code-review/api-and-interface-design/security-and-hardening/code-simplification/finishing-a-development-branch/bmad-build-auto`; seeker `source-grounding/deep-recon/web-retrieval`; expert `code-review/doubt-driven-development`; any-seat `verify-before-claim`; human-only `wizard` — `src/v2/skills.ts:19-46`
- `` `${name} admitted: outside the license-gated family (F8-PS-01)` `` — `src/v2/skills.ts:107`
- `` `${name} ships with the F6Q4 license verdict recorded (F8-PS-01)` `` — `src/v2/skills.ts:110`
- `` `${name} ships ONLY as a rewrite from scratch with no copied text: F6Q4 fetch ${verdict} (F8-PS-01)` `` — `src/v2/skills.ts:114-115`
- `` `build refused: prompt core ${tokens} tokens exceeds the ${PROMPT_HARD_CAP_TOKENS} hard cap; over-cap cores never assemble (F8-PS-02)` `` — `src/v2/skills.ts:134`
- `` `prompt core ${tokens} tokens exceeds the ${PROMPT_TARGET_TOKENS}-token target, inside the hard cap (F8-PS-02)` `` — `src/v2/skills.ts:139`
- `` `trim-and-disclose in priority order (non-required bodies first, then optional evidence; required exempt): trimmed [${names}] (F8-PS-03)` `` — `src/v2/skills.ts:189`
- `still over cap after trim with no user present: affected branch parks under F3-SD-04a with disclosure (F8-PS-03)` — `src/v2/skills.ts:199`
- `still over cap after trim: escalated to the user, never a silent trim (F8-PS-03)` — `src/v2/skills.ts:204`
- `` `required workflow "${name}" refused to drop: deterministic loading, never dropped (F8-PS-04)` `` (throw) — `src/v2/skills.ts:213`
- `blocked: loading or skipping a skill never changes permissions (F8-PS-05)` (throw) — `src/v2/skills.ts:240`
- `` `user skill "${name}" refused to load with disclosure: roster names reserved (F8-PS-07)` `` (throw) — `src/v2/skills.ts:258`
- `refused: no auto-fetch and no skill store in v1 (F8-PS-07)` (throw) — `src/v2/skills.ts:265`
- `refused: skills ship INSIDE the plugin artifact via F6-PD-04; no separate skill channel in v1 (F8-PS-08)` (throw) — `src/v2/skills.ts:274`
- `build check flags skill asserting unsourced external facts (F8-PS-13)` — `src/v2/skills.ts:288`
- STYLE_CORE (draft, user-approvable at spec review; 8 rules + Orwell hatch + never-compress) [REVIEW: draft wording, pin verbatim on sign-off] — `src/v2/style.ts:22-32`
- Seat overlays (≤30 words each, drafts): dispatcher/seeker/writer/expert — `src/v2/style.ts:76-83`
- `style sandwich refused: core must ride verbatim at TOP and BOTTOM (F14-WS-01)` (throw) — `src/v2/style.ts:59`
- `style core refused to trim: required content, never trimmed (F14-WS-01)` (throw) — `src/v2/style.ts:66`
- `` `span of ${words} words exceeds the 25-word explanation cap (F14-WS-03)` `` — `src/v2/style.ts:139`
- `em-dash detected (F14-WS-03)` — `src/v2/style.ts:142`
- `` `"${phrase}" detected (F14-WS-03)` `` (banned: Here's the thing / Great question / Let me be clear / It's worth noting / delve / leverage / utilize / seamless / robust) — `src/v2/style.ts:147`
- `` `list of ${listItems} items exceeds the cap of ${LIST_ITEM_CAP} (F14-WS-03)` `` — `src/v2/style.ts:152`
- `` `review blocked on a promoted lint rule with ${input.findings.length} finding(s) (F14-WS-08)` `` — `src/v2/style.ts:224`
- `` `style findings join the review report (${input.findings.length}), non-blocking (F14-WS-08)` `` — `src/v2/style.ts:226`
- `style override refused: undisclosed overrides fail the review-gate check (F14-WS-06)` (throw) — `src/v2/style.ts:209`
- `standing style preference refused: only the user creates or changes standing preferences (F14-WS-09)` (throw) — `src/v2/style.ts:241`

## VISION/TRACKER (consult, independence, board, error row)

- `vision refused: Writer never describes its own rendered work for verification (F17-VL-01)` (throw) — `src/v2/vision.ts:37`
- `vision refused: pin violation, neither Dispatcher nor Seeker vision-capable (F17-VL-03)` (throw) — `src/v2/vision.ts:48`
- `vision pin holds via Dispatcher only; both Dispatcher and Seeker vision-capable is preferred (F17-VL-03)` — `src/v2/vision.ts:60` (exactly-one-capable pin disclosure)
- `vision pin holds via Seeker only; both Dispatcher and Seeker vision-capable is preferred (F17-VL-03)` — `src/v2/vision.ts:61` (exactly-one-capable pin disclosure)
- `vision refused: consult names no images (F17-VL-04)` (throw) — `src/v2/vision.ts:67`
- `vision refused: consult names no observation brief (F17-VL-04)` (throw) — `src/v2/vision.ts:70`
- `vision refused: consult return is not an object (F17-VL-04)` (throw) — `src/v2/vision.ts:91`
- `vision refused: consult return carries no description (F17-VL-04)` (throw) — `src/v2/vision.ts:94`
- `vision refused: consult return carries no image references (F17-VL-04)` (throw) — `src/v2/vision.ts:97`
- `vision refused: description carries no provenance (F17-VL-06)` (throw) — `src/v2/vision.ts:106`
- `vision refused: provenance names no images (F17-VL-06)` (throw) — `src/v2/vision.ts:109`
- `vision refused: provenance names no eyes seat (F17-VL-06)` — RETIRED 2026-12-07 (dispatch-08d): the ConsultProvenanceClaim model (the plugin-forced seat/when stamp) makes the seeker's seat/time refusals unreachable by construction; the user-approved reconcile 2026-12-07 takes the register-update direction. Formerly `src/v2/vision.ts:112`; the code no longer emits this string.
- `vision refused: provenance carries no time (F17-VL-06)` — RETIRED 2026-12-07 (dispatch-08d): the ConsultProvenanceClaim model (the plugin-forced seat/when stamp) makes the seeker's seat/time refusals unreachable by construction; the user-approved reconcile 2026-12-07 takes the register-update direction. Formerly `src/v2/vision.ts:115`; the code no longer emits this string.
- `vision refused: empty description is not evidence (F17-VL-06)` (throw) — `src/v2/vision.ts:147`
- `vision refused: unstamped description refused as evidence (F17-VL-06)` (throw) — `src/v2/vision.ts:151`
- `vision refused: consult return carries no structured block (F17-VL-04); the consult does not fabricate (F17-VL-08)` (throw) — `src/v2/vision-flow.ts:142,170`
- `vision refused: consult completion names no consult id (F17-VL-06)` (throw) — `src/v2/vision-flow.ts:203`
- `vision refused: consult completion carries no time (F17-VL-06)` (throw) — `src/v2/vision-flow.ts:206`
- `vision refused: description record names no consult id (F17-VL-06)` (throw) — `src/v2/vision-flow.ts:242`
- `` `vision refused: ${kind} is no-scope for the vision lane (F17-VL-07)` `` (throw) — `src/v2/vision.ts:192`
- `` `vision refused: unknown work class ${kind} (F17-VL-07)` `` (throw) — `src/v2/vision.ts:194`
- `vision refused: park without disclosure is a silent drop (F17-VL-08)` (throw) — `src/v2/vision.ts:236`
- `vision refused: disputed reading needs a budgeted re-read, never silent acceptance (F17-VL-11)` (throw) — `src/v2/vision.ts:283`
- `no vision-capable seat available` — `src/v2/vision.ts:246` (runtime-availability park disclosure)
- `revisable best reading; never ground truth` — `src/v2/vision.ts:264` (description standing)
- `four seats plus council mode; no Observer seat` — `src/v2/vision.ts:32`
- `vision refused: consult return names no delegation (F17-VL-04)` — `src/v2/plugin.ts:1040`
- `` `vision refused: unknown delegation "${delegationId}" (F17-VL-04)` `` — `src/v2/plugin.ts:1047`
- `vision refused: consult failure names no task (F17-VL-08)` (throw) — `src/v2/plugin.ts:1243`
- `vision refused: unknown consult failure kind (F17-VL-08)` (throw) — `src/v2/plugin.ts:1250`
- `consult completed without its report — the return is not validated and the record is not written; the completion proceeds (F17-VL-04)` — `src/v2/plugin.ts:1028` (missing-report disclosure: the completion proceeds, never validated)
- `not a vision consult (no marker + return-contract match); ignored, never validated as one (F17-VL-04)` — `src/v2/plugin.ts:1052` (non-consult completion ignored, never validated)
- `` `vision consult ${failure} — parked per F3-SD-04a with disclosure; never fabricated (F17-VL-08)` `` (template) — `src/v2/plugin.ts:1255` (failure-kind park disclosure)
- `vision consult failed; F5 allowance spent — parked per F3-SD-04a with disclosure; never fabricated (F17-VL-08)` — `src/v2/vision-flow.ts:510` (spent-allowance lane park disclosure)
- `designated review of visual evidence with no eyes available — BLOCKED (F17-VL-10)` — `src/v2/plugin.ts:1307` (eyeless designated-review block disclosure)
- `` `seeker asserted ${unboundRefs.length} ref(s) outside the draft artifacts (${unboundRefs.join(", ")}); provenance notes them; authority unchanged (evidence-only) (F17-VL-04)` `` (template) — `src/v2/vision-flow.ts:592` (unbound-ref binding disclosure)
- `consult intent recognized (marker without the consult block) but no image paths detectable — proceeding as a plain delegation; never fabricated (F17-VL-04)` — `src/v2/plugin.ts:2173` (mimic-upgrade incomplete disclosure)
- `vision override value malformed; table stands (F17-VL-03)` — `src/v2/plugin.ts:2378` (whole-value override refusal disclosure)
- `` `vision override entry for "${model}" malformed; table stands (F17-VL-03)` `` (template) — `src/v2/plugin.ts:2394` (per-model override refusal disclosure)
- `tracker refused: cross-project view is out of scope in v1 (F18-VT-06)` (throw) — `src/v2/tracker.ts:38`
- `` `tracker refused: panel ${action} is read-only in v1; use the F4-Q3 prose path (F18-VT-03)` `` (throw) — `src/v2/tracker.ts:51`
- `` `tracker refused: seats never mutate via the panel (${action}); Dispatcher-typed-tools-only stands (F18-VT-04)` `` (throw) — `src/v2/tracker.ts:57`
- `` `tracker refused: ${kind} is outside the lean v1 contract (F18-VT-02)` `` (throw) — `src/v2/tracker.ts:144`
- `no issues` — `src/v2/tracker.ts:110` (empty-store disclosed state, never an error)
- `tracker fallback disclosed: statusline plus rendered board; the TUI prototype did not prove a visible panel (F18-VT-08)` — `src/v2/tracker.ts:225`
- `tracker refused: blank error state repeats the render-nothing bug (F18-VT-09)` (throw) — `src/v2/tracker.ts:243`
- `wait-manual-or-next-event` — `src/v2/tracker.ts:202` (outside-event change waits; staleness shows on the indicator)

### VISION registry tags (refusal-reason identifiers, short identifiers — not full strings)

- `VISION-BAD-RECORD`, `VISION-NO-RECORD-ID`, `VISION-NO-CONSULT-ID`, `VISION-NO-TASK`, `VISION-NO-MODEL`, `VISION-NO-TIMESTAMP`, `VISION-NO-DESCRIPTION`, `VISION-BAD-REFS`, `VISION-RECORDED`, `VISION-DUPLICATE`, `VISION-NO-RECORD`, `VISION-BAD-REQUEST`, `VISION-ALREADY-DISPUTED`, `VISION-SUPERSEDED`, `VISION-DISPUTED`, `VISION-NOT-DISPATCHER`, `VISION-NOT-DISPUTED`, `VISION-NO-BUDGET`, `VISION-REREAD-RECORDED`, `VISION-ALREADY-SUPERSEDED` — `src/v2/vision-registry.ts:102-305` (the registry's machine-readable record/refusal reasons; surfaced in the vision decision-log lines, e.g. `src/v2/plugin.ts:1115-1128`)

## INSTALLER/UPDATE (steps, retry cap, SHA authority, revert)

- Retry cap: `SETUP_RETRY_CAP = 3` (per-step, caller-persisted, never resets) — `src/v2/bootstrap.ts:22`; parked-failure disclosure `` `parked failure on ${step} after ${failures[step]} failure(s) (${PARK_SEMANTICS}); re-check or explicit user action may re-attempt` `` — `:403`; pre-park failure disclosure `` `step ${step} failed (attempt ${failures[step]} of ${SETUP_RETRY_CAP}): ${reason} — retries on the next turn; parks visibly at ${SETUP_RETRY_CAP} failures` `` — `:417`
- `suppressed surfaces (disabled by switch setup.enabled): …; re-enable to run; never auto-fires while disabled` — `src/v2/bootstrap.ts:380`
- `bootstrap disabled via setup.enabled; no step runs` — `src/v2/bootstrap.ts:384`
- `step1-git refused: autoInitGit disabled` — `src/v2/bootstrap.ts:526`
- `step2-settings refused: autoInitPiSettings disabled` — `src/v2/bootstrap.ts:565`
- `step3-beads refused: autoInstallBeads disabled` — `src/v2/bootstrap.ts:593`
- `` `bd below version floor (bd >= ${BD_VERSION_FLOOR}, dolt >= ${DOLT_VERSION_FLOOR}); treated as not-set-up` `` — `src/v2/bootstrap.ts:601`
- `step3-beads refused: autoInstallBeads disabled; below-floor upgrade not attempted` — `src/v2/bootstrap.ts:606`
- `below-floor upgrade refused` (park reason) — `src/v2/bootstrap.ts:608,613`
- `bd present at floor: no reinstall, no reinit (F9-BS-08)` — `src/v2/installer.ts:132`
- `bd provisioning refused: autoInstallBeads disabled (F9 C7 step→switch table)` — `src/v2/installer.ts:136`
- `` `bd provisioning parks: no installer selected for ${input.os} (F9-Q7 macOS-only); never improvises a command` `` — `src/v2/installer.ts:139`
- `bd provisioning refused: checksum unverified before execution (MANIFEST verification-before-execution)` — `src/v2/installer.ts:143`
- `` `checksum mismatch via ${checksumSource(input.installer)}: install refused before execution, disclosed (F9-BS-08)` `` — `src/v2/installer.ts:85`
- `per-artifact checksum verification (F9-Q7)` — `src/v2/installer.ts:56`
- `` `bd provisioned via the installer selection with checksum verify (floors bd >= ${BD_VERSION_FLOOR} / dolt >= ${DOLT_VERSION_FLOOR}) (F9-BS-08)` `` — `src/v2/installer.ts:149`
- `bd below version floor (bd >= …); verified upgrade ran with disclosure (F9-BS-08)` — `src/v2/installer.ts:161`
- `below-floor upgrade refused: parks under F3-SD-04a; never runs below-floor silently (F9-BS-08)` — `src/v2/installer.ts:155`
- `` `${entry.name}: reference-only never executes (idea-level only, F6-PD-07)` `` — `src/v2/installer.ts:191`
- `` `${entry.name}: unpinned pick (${entry.class}) unselected at spec phase — a verified checksum never admits an unpinned pick (MANIFEST)` `` — `src/v2/installer.ts:194`
- `` `${entry.name}: checksum unverified — verification-before-execution refuses (MANIFEST)` `` — `src/v2/installer.ts:197`
- SHA authority: `recorded FULL COMMIT SHA is the sole authority; integrity = authenticity (same-channel risk accepted v1, BQ7)` — `src/v2/self-update.ts:29-30`
- `` `install refused: SHA mismatch for ${input.tag} (F6-PD-03)` `` — `src/v2/self-update.ts:134`
- `drift: live source diverged from the recorded pin; warn-only, install keeps serving the pin (F6-PD-02)` — `src/v2/self-update.ts:161`
- `bump refused: manual pin advance needs the user's word (F6-Q2 notify-only)` — `src/v2/self-update.ts:177`
- `` `bump refused: SHA mismatch for ${input.newTag} (F6-PD-03)` `` — `src/v2/self-update.ts:181`
- `` `no check or download runs: kill-switch ${SELF_UPDATE_SWITCH} off (F6-PD-05)` `` — `src/v2/self-update.ts:231,455`
- `channel outage: current state kept, warned; never a partial install (F6 §7.7)` — `src/v2/self-update.ts:235,459`
- `` `downgrade refused: staged ${input.stagedTag} older than current ${record.installedTag} (F6-PD-05; sole carve-out is the explicit user revert)` `` — `src/v2/self-update.ts:239,477`
- `already reconciled to the pin; self-update never advances (F6-Q2)` — `src/v2/self-update.ts:245` (stageUpdate no-op: staged equals installed equals the pin; gated on installed == pin so a pin advanced past installed never returns this no-op)
- `staged version failed pre-swap SHA verification: current kept, warned; install never bricked (F6-PD-04/05)` — `src/v2/self-update.ts:253`
- `` `staged ${input.stagedTag}: activation deferred to next restart; current session finishes on ${record.installedTag} (F6-PD-04)` `` — `src/v2/self-update.ts:270`
- `` `staged ${input.stagedTag}: activates at next restart (F6-PD-04)` `` — `src/v2/self-update.ts:274`
- `activation refused mid-session: next restart only (F6-PD-04)` — `src/v2/self-update.ts:289`
- `activation refused: staged SHA no longer matches the recorded SHA (F6-PD-04 pre-swap)` — `src/v2/self-update.ts:297`
- `downgrade refused: only an explicit user-commanded revert to the kept prior passes (F6-PD-05)` — `src/v2/self-update.ts:324`
- `revert refused: no kept prior (F6-PD-05)` — `src/v2/self-update.ts:328`
- `post-activation failure with no kept prior: parked for the user (BQ8)` — `src/v2/self-update.ts:366`
- `` `ONE automatic revert to the kept prior ${prior.tag} (BQ8); logged and disclosed` `` — `src/v2/self-update.ts:382`
- `second consecutive failure: parked for the user, no further automatic revert (BQ8)` — `src/v2/self-update.ts:387`
- `startup check skipped: no install record on file (F6-PD-03 record schema is section-7 downstream); current state kept` — `src/v2/self-update.ts:399-400`
- `startup check held: parked for the user after consecutive failures (BQ8); no automatic action` — `src/v2/self-update.ts:451`
- `live source unreadable: current state kept, warned; never a partial install (F6 §7.7)` — `src/v2/self-update.ts:463`
- `` `update available: ${input.liveTag} newer than pinned ${record.tag}; no staged candidate presented — nothing staged, current kept (F6-PD-04)` `` — `src/v2/self-update.ts:469`
- `` `staged ${input.staged.tag} failed pre-swap verification: current kept, warned; check performs no writes — nothing staged, nothing logged (F6-PD-04)` `` — `src/v2/self-update.ts:484`
- `` `update available: ${input.staged.tag} verified against the pin; staging deferred to the activation path — nothing staged, current kept (F6-PD-04)` `` — `src/v2/self-update.ts:487`
- `deletion past the one kept prior refused: Q6 approval required (F6-PD-05)` — `src/v2/self-update.ts:496`
- `degraded support: best-effort OS; fixed-integrity rules still apply (F6-PD-09; BQ6)` — `src/v2/self-update.ts:538` [REVIEW: default fallback, pin state UNVERIFIED pending build pin — `:540`]
- `` `install refused: prerequisite check failed (OS family + Node >= ${NODE_FLOOR}); guidance issued (F6-PD-09)` `` — `src/v2/self-update.ts:566`
- `supported OS (…): proceeds (F6-PD-09)` / `best-effort OS (Linux): proceeds with the degraded-support banner at install and runtime (F6-PD-09)` / `best-effort OS: degraded-support banner shown (F6-PD-09)` — `src/v2/self-update.ts:571,577-578`
- `unlisted OS with the explicit override flag: proceeds, banner retained (F6-PD-09)` / `override flag used on an unlisted OS: banner retained (F6-PD-09)` — `src/v2/self-update.ts:584-586`
- `install refused: unlisted OS without the explicit override flag (F6-PD-09)` — `src/v2/self-update.ts:592-594`
- `install refused: uncertain classification falls back to the STRICTER branch (F6-PD-09)` — `src/v2/self-update.ts:599-600`

## STEP4-AGENTS / CONFIG-INSTALL (dispatch-vis delta — pending user sign-off 2026-11-17)

Authority: `docs/v2-migration/PILOT-FINDINGS.md` finding #1 + `docs/features/bootstrap-init.md` F9-BS-04/07/10. Every entry verbatim from the code; sign-off pending (recorded delta, not a silent edit).

- `plugin block/agents config present` (skipped-setup detail) — `src/v2/bootstrap.ts:663` (was `plugin block present`; updated 2026-11-17 per Horowitz finding 4 — the skip now covers the fully-merged-agents case too)
- `agents config missing — merge Dispatch agents?` (ask) — `src/v2/bootstrap.ts:764` (later-pass disclose-and-ask via `resolveSurface`; never a silent re-add)
- `agents merge unavailable: no mergeAgentsConfig effect; agents surface unmanaged` — `src/v2/bootstrap.ts:737,760` (legacy callers without the effect keep single-surface plugin-block behavior)
- `opencode.json unparseable: agents merge refused; user content never overwritten` — `src/v2/bootstrap.ts:729` (runner generic unparseable branch; same literal also emitted by `src/v2/config-install.ts:95`)
- `agents config differs from generated Dispatch agents; user edit wins, divergence disclosed` — RETIRED 2026-11-17 (was `src/v2/bootstrap.ts:746,772`; removed per Horowitz finding 3 — the merge effect already discloses the precise per-key cause, so the generic line on top was a double disclosure; single precise disclosure stands)
- `agents config merged; conflicting user-owned keys kept, divergence disclosed` (report detail, not a disclosure) — `src/v2/bootstrap.ts:744,772`
- `step4-agents effect failed` (failure-path detail) — `src/v2/bootstrap.ts:786` (conscious per Horowitz finding 5; status semantics unchanged — the single failure-accounting point still parks at 3 via `fail`)
- `step4-agents denied (F2); independent steps continue` (deny-park detail) — `src/v2/bootstrap.ts:785` (disclosed via `denyPark`; status semantics unchanged)
- `` `opencode.jsonc-only config (${resolved.jsoncPath}): JSONC rewriting is unsupported without a parser; user edit wins, skipped — no opencode.json created alongside it` `` — `src/v2/config-install.ts:136` (binding disclosure for `.jsonc`-only homes; surfaced by the caller via `bindingDisclosures`, intentionally NOT duplicated into `report.disclosures`)
- `` `opencode.json unreadable (${code ?? "read error"}): agents merge refused; user content never overwritten` `` — `src/v2/config-install.ts:90` (non-ENOENT read error reads as unparseable)
- `opencode.json unparseable: agents merge refused; user content never overwritten` — `src/v2/config-install.ts:95` (same literal as the runner branch `src/v2/bootstrap.ts:729`)
- `agents config install not authorized on this pass: no write; disclose-and-ask owns the later pass` — `src/v2/config-install.ts:195`
- `opencode.jsonc-only config: JSONC rewriting is unsupported without a parser; user edit wins, skipped` — `src/v2/config-install.ts:199`
- `agents config already merged: no write` — `src/v2/config-install.ts:224`
- `` `agents config backup failed (${String(err)}): no write attempted` `` — `src/v2/config-install.ts:235`
- `` `agents config write failed (${String(err)}): previous content intact` `` — `src/v2/config-install.ts:254`
- `` `agents config install threw (${String(err)}): previous content intact` `` — `src/v2/config-install.ts:287`
- `opencode.json missing: Dispatch agents created (setup-authorized create)` — `src/v2/agents.ts:237` (single owner after the 2026-11-17 dedupe; forwarded exactly once by `src/v2/config-install.ts:267` via `out.disclosures`)
- `opencode.json root is not an object: agents merge refused; user content never overwritten` — `src/v2/agents.ts:243`
- `` `default_agent "${String(merged["default_agent"])}" is user-owned; kept (Dispatcher default not forced)` `` — `src/v2/agents.ts:259`
- `agents map is not an object: agents merge refused for the map; user content never overwritten` — `src/v2/agents.ts:269`
- `` `${path} differs from the generated Dispatch definition; user edit wins, kept` `` — `src/v2/agents.ts:283`

## CONVERSION (rehearsal steps)

- `quiescence verified: all writers stopped (PLAN §9)` — `src/v2/conversion.ts:45`
- `` `conversion refused: quiescence unverified — still running: ${pending.join(", ")} (PLAN §9)` `` — `src/v2/conversion.ts:47` (pending fragments: `clients`, `V2 service`, `Magic writers`, `Beads writes` — `:40-43`)
- `backup refused: quiescence unverified — stop writers and verify first (PLAN §9)` — `src/v2/conversion.ts:78`
- `backup refused: project inventory (.tgo progress/runs/await/convoy/session-maps/worktrees) uncaptured (PLAN §9)` — `src/v2/conversion.ts:82`
- `` `backup refused: incomplete recovery unit — missing: ${missing.join(", ")} (PLAN §9; backups stay private, credentials never dumped)` `` — `src/v2/conversion.ts:92`
- `` `V1 key '${key}' ignored/rejected by V2: reconciled with disclosure, never silently dropped (PLAN §9)` `` — `src/v2/conversion.ts:114`
- `plugin reconciliation refused: no registration found on the copy (PLAN §9)` — `src/v2/conversion.ts:128`
- `` `plugin entries conflict (${entries.join(", ")}): no single winner — parked for the user (PLAN §9; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:132`
- `marker repair refused: conversion already complete — repair runs pre-conversion only (PLAN §9)` — `src/v2/conversion.ts:152`
- `conversion refused: Magic marker repair not run on the copy (PLAN §9)` — `src/v2/conversion.ts:164`
- `` `reconversion refused: marker present with ${state.postUpgradeMessages} post-upgrade message(s) — never clear the marker to retry (PLAN §9)` `` — `src/v2/conversion.ts:168`
- `conversion admitted: marker repaired on the copy, marker absent (PLAN §9)` / `conversion admitted on the rehearsal copy (PLAN §9)` — `src/v2/conversion.ts:171`
- `history preservation refused: import would overwrite converted production stores (PLAN §9)` — `src/v2/conversion.ts:196`
- `` `history handoff parked: tasks/lineages unmapped to host session IDs (PLAN §9; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:200`
- `export/import failed ID preservation: fall back to the validated provenance map + searchable archive (PLAN §9)` — `src/v2/conversion.ts:204`
- `` `history preserved via ${input.mechanism} as source-linked evidence; production stores intact, archive confers no session authority (PLAN §9)` `` — `src/v2/conversion.ts:208`
- `` `task ${t.taskId} parked: terminal state unverified — resolve the unconfirmed stop before cutover (PLAN §9; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:240`
- `` `task ${t.taskId} parked: unknown identity mapping blocks cutover (PLAN §9; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:244`
- `` `task ${t.taskId} refused: ${violations.join(", ")} — no reset authority/budgets, no revived grant, no replay, no reuse (PLAN §9)` `` (violations: `budget reset`, `revived grant`, `approval replay`, `cancelled-task reuse`) — `src/v2/conversion.ts:253`
- `` `output ${o.outputId} refused: integration budget reset — the one shared initial-plus-two-repair budget never resets (PLAN §9)` `` — `src/v2/conversion.ts:288`
- `` `output ${o.outputId} parked: scope/requirements/acceptance changed — user decides (F1-AR-07)` / `overlap with newer V1 work — affected integration pauses (F1-AR-08)` `` — `src/v2/conversion.ts:292`
- `` `output ${o.outputId} parked: fresh Expert integration review pending (F1-AR-12; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:296`
- `` `output ${o.outputId} parked: user working tree waits for explicit apply approval (F1-AR-09; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:300`
- `rollback refused: affected writers still running — stop and preserve first (PLAN §9)` — `src/v2/conversion.ts:329`
- `rollback refused: post-cutover work/revocations/counters/approvals/bars/effects uncaptured — preserve before restore (PLAN §9)` — `src/v2/conversion.ts:333`
- `` `rollback parked: reconciliation uncertain — live actions stay parked; no revived grants, no budget reset, no approval replay, no cancelled reopen (PLAN §9; ${PARK_SEMANTICS})` `` — `src/v2/conversion.ts:337`
- `rollback admitted: pre-cutover unit restored after post-cutover capture, ledger reconciled with no revival/reset/replay/reopen (PLAN §9)` / `host/data rollback completed under reconciliation; V2-message readability by V1 not promised (PLAN §9)` — `src/v2/conversion.ts:342-344`

## REVIEW POINTS (placeholder / unpolished candidates for sign-off)

1. `DEGRADED_BANNER_PIN = "UNVERIFIED"` (`self-update.ts:540`) + the degraded-banner default (`:538`): explicitly an UNVERIFIED draft pending the build pin — sign off the final banner text before pre-pilot.
2. `STAGING_WINDOW = "UNVERIFIED (section-7 shape; …)"` (`memory-context.ts:156`): spec-scaffolding language inside a runtime const — confirm it never surfaces to users verbatim, or reword.
3. `G3-GATE-ERROR` (`plugin.ts:476`): generic catch-all tag with no detail — confirm it is enough for the pilot evidence record, or attach the error class.
4. `STARTUP_NO_RECORD_REASON` (`self-update.ts:399-400`): embeds `section-7 downstream` spec jargon in a user-facing disclosure — consider plain wording.
5. `RECALL_BACKEND_SELECTION` (`memory-context.ts:217-218`): carries `no invention` meta-language — fine as a code const, flag only if it ever surfaces verbatim.
6. STYLE_CORE + seat overlays (`style.ts:22-32,76-83`): module header marks them draft, user-approvable at spec review — this register pins the current text; sign-off makes it final.
7. Scheduler admission tags (`SCHED-DUPLICATE`, `SCHED-GLOBAL-CAP`, `SCHED-SEAT-CEILING`, `SCHED-ADMITTED` — `scheduler.ts:60-69`) are terse machine tags with no human sentence — confirm the board/statusline copy covers them, or sign off as-is.
