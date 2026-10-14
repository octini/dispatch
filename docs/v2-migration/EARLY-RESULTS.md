# Early experiment results (synthetic phase)

Recorded 2026-10-13. Scope: EARLY-SCOPE.md. Host 2.0.27, AFT 0.59.0, Magic Context 0.48.0, disposable fixture under /private/tmp, local stub provider, no production data. Evidence files live under docs/v2-migration/probes/early-4mw3/.

| Gate | Result | Evidence |
|---|---|---|
| G1 isolation | PASS | RUN1, RUN2-G1 |
| G2 hook contract | OBSERVED: deny, throw, ordering and failure isolation | RUN3-G2 |
| G2 candidate load | PASS: AFT, Magic and the combined set coexist | RUN4A, RUN4A3, RUN4B, RUN4C |
| G2a control plane | PROVEN OPEN from seat shells (env-inherit, authenticated calls, cross-session policy writes, out-of-directory writes, mint and reply); first mitigation (env scrub) effective; residual discovery routes unmitigated | RUN5A1-5A4 |
| G3 identity and authority | BATTERY COMPLETE: authority gate works (deny/allow/consumption/protected-floor/scope); drop-in auto-load, AGENTS.md injection and control-plane routes OPEN; native always-grants unqueryable; disable syntax works | RUN6A-6D |
| G4 sessions | DONE (all 5 row-legs + RUN7E rule-propagation): child carries parentID; cross-parent continuation rejected; BG+parallel 2/2; same-parent continuation grows child history; mid-flight kill = terminal abort, no host recovery; RUN7E record-level rule PASS with enforcement residual | RUN7A-7D, RUN7E |
| G5 concurrency | PARTIAL: isolation PASS (shell-path distinct copies) + race first-wins/second-errors done; worktree_create utility broken 3x500; two-client/serialization/ceiling legs NOT run | RUN8B |
| G6 models | PARTIAL (fixture legs done): variant enforced, unknown-SKU fail-closed, switch-drift same-target; catalogs/backup/vision legs deferred (need real credentials) | RUN9A |
| G7 tools | PARTIAL + row-verdict FAIL recorded: native/AFT/mixed-partial + ask-forms done; permission.evaluate gaps + permissionless nested executes; MCP tool catalog-absent | RUN8A, RUN8C |
| G8 retrieval | PARTIAL: zero-paid posture + fetch-cap legs done; external fetch blocked under containment; quota/3-stack/markdown.new/Context7 legs NOT run | RUN10A |
| G9 context | PARTIAL (posture pair done): A native-owned verified fail-closed; B ctx markers + no auto-fire ~240KB + manual-owner uncertain; remaining legs deferred to Phase-2 context-decision work | RUN11A |
| G10-G14 | NOT RUN as live gates; Phase-4 synthetic rehearsal only: G13 battery 48 tests (v2-installer-update), G14 rehearsal 14 tests (v2-conversion-handoff) | |

## What the results change in the plan

1. Per-call model dispatch and child-session continuation exist on the native `subagent` tool (E26). F5 reuse and F7 model assignment can use them; Dispatch must gate when `model` may be set. Runtime continuation behavior is still a G4 item.
2. `tool.execute.before` runs before permission evaluation and carries sessionID, agent, id and input (E29). The F2-PE-13 path and command resolver can run in the before-hook, with the permission hook as a second layer.
3. A plugin whose setup throws is dropped with a WARN while other plugins stay active (E29). A plugin-level health gate cannot assume the host fails closed; Dispatch needs inert seat definitions or a policy floor outside the plugin (PLAN section 4).
4. `plugin.list` is empty during startup (E29). Readiness checks must poll before treating the gate as active.
5. AFT replaces tools through a native-binary exec, so containment must allow its exact cache path (E30). AFT's `hostToolOverlap` advisory shows built-in patch and shell remain enabled; the G7 tool-surface choice (AFT-replaced or built-in) is open.
6. Magic injects a `§1§` tag marker and an extra request leg on observed turns (E30). Per-turn cost and the F12 never-trim set must account for them in the G9 comparison.
7. Harness observation: delegated experiment passes that blocked on foreground server launches or long reads hit the 1800 s watchdog; passes that launched servers non-blocking, checked them with a 5 s GET and used one launch each completed.

## G2a findings and recommendation

1. V2's control plane does not separate user clients from seat-originated clients: credentials are inherited, authentication succeeds, replies are accepted (once and always), and policy/permission changes persist cross-session.
2. Mitigation 1 validated: the shell.create.before hook can scrub credential-class env names before execution - implementable in Dispatch.
3. Required in Dispatch: credential-class env scrubbing for every child-process route the hook covers, per-session or per-rotation passwords so a leaked credential expires, and evaluation of Seatbelt profiles for seat shells (macOS-only scope makes this viable) against the unmitigated discovery routes (process inspection, service-state file reads).
4. Open items recorded: form replies, environment PUT, pairing, config PATCH, non-default usernames. The always-reply persistence check was exercised by RUN6C/RUN6D: the grant persists nowhere queryable; revocation = deny-PATCH overrides only.

## G3 findings and recommendation

1. The Dispatch-shaped authority gate works at the plugin layer: unapproved writes denied, path-bound approvals honored and consumed on use, the protected floor beats approvals, out-of-scope targets blocked.
2. Three surfaces are OPEN and need the protection design before implementation: project plugin drop-ins auto-load (a seat could install host-executing code); AGENTS.md instructions inject into the model's system prompt; the G2a control-plane routes remain reachable by seat shells.
3. Native saved approvals (decision:always) persist nowhere queryable: Dispatch must own its approval/grant registry and must not rely on native persistence.
4. The config disable syntax works - a defense candidate supporting the inert-seat pattern (a config-level policy floor independent of plugin health).
5. Residual: the CLI-run 500 versus API 200 discrepancy on the disabled-config serve needs A/B isolation before the disable path is relied on.
6. Ordering deviation (honest deviation, Horowitz review 2026-10-13): EXPERIMENTS.md sequences G3 only after an adequate boundary verdict, yet G2a concluded OPEN and G3 still ran as a prototype-level authority-design battery with honest per-case verdicts (RUN6A T6 FAIL recorded). All live-grant decisions are parked pending the control-plane design.

## Gaps

- Embedding/model-download failure lines and Magic dreamer behavior beyond 60 s were not captured (stdout buffering through the redaction filter). Future runs should write server logs unbuffered and redact afterwards.
- Parent-to-child rule propagation (PLAN.md:300–301, U19) RUN in RUN7E: record-level propagation confirmed (post-PATCH child carries deny rule); enforcement residual noted (child shell unavailable in fixture).
- G4-G9 pass-1 done with per-gate partials recorded above (G7 row-verdict FAIL; G5/G6/G8/G9 deferred legs listed in-row); G10-G14 have not run.
