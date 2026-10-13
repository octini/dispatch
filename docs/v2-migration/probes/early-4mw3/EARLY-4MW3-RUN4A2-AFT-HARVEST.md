# RUN4A-2 — AFT turn-drive evidence (harvested)

Recorded 2026-10-13. The 4a-2b turn-drive pass (ses_ecbca7de) drove both planned turns, then hit the watchdog's 1800s wall cap before writing evidence. Its outputs survive in the fixture (/private/tmp/dispatch-v2-lab-4mw3/base/tmp/); harvested here by the orchestrator.

## Turn results (verbatim from disk)

- turn1-4a2b.json (plain turn): the stub's canned completion rendered: "G2-PLAIN-OK: fixture stub completion." (session ses_ecbc662a3ffexxqaYWEfbh705L). The session round-trip works with AFT loaded.
- turn2-4a2b.json (read tool-call turn): the replaced read tool FAILED FAST (~15 ms), not a hang: tool=read; state.status=error; input={"filePath":"/hello.txt"}; error="EPERM: operation not permitted, posix_spawn '/private/tmp/dispatch-v2-lab-4mw3/base/cache/aft/bin/v0.59.0/aft'"; providerCall={"executed":false}; providerResult={"executed":false}; step_finish reason="tool-calls" cost=0 tokens={input:10,output:5}. The stub's canned second-turn text rendered afterward.
- AFT's native binary runtime path is the fixture XDG cache (base/cache/aft/bin/v0.59.0/aft), NOT the node_modules path.
- serve-4a2b-50984.log: "server listening on http://127.0.0.1:50984" (single line).

## Offered tool set (model-visible, from the stub request log)

For a build-session turn: edit, glob, grep, question, read, shell, skill, subagent, webfetch, websearch, write, execute (12 tools). No patch, no mcp__ tools, no standalone worktree/session tools in the offered set.

## Wire-capture findings (proposed EVIDENCE rows E26/E27)

E26: The native subagent tool schema (captured from the live stub request body, stub-first-tools-body.json, 2026-10-13) includes `model` ("NEVER set this unless the user explicitly asks for a particular model or variant. The value is written as providerID/modelID, or providerID/modelID#variant to include a variant. Do not guess the ID: look the model up with the models tool"), `sessionID` (pattern ^ses; "Continue a specific previous subagent conversation by passing its sessionID. Calls without a sessionID start a new conversation."), and `background` (returns immediately; "you will be notified when it finishes. DO NOT sleep, poll, or proactively check"). This resolves the docs-vs-issues contradiction in favor of the docs for 2.0.27: per-call model dispatch AND guarded session continuation are live-wire facts.

E27: The shell tool schema includes `background: true` ("Background commands return immediately, and you will be notified when they complete... DO NOT poll for completion"), default timeout 120000 ms, zsh on macOS. The Code Mode catalog embedded in the system prompt includes the no-permission utilities tools.opencode.session_move, session_rename, worktree_create, worktree_list, models, list_mcp_resources, read_mcp_resource.

## Implications recorded for the migration plan

- F5 reuse: the subagent tool's sessionID param (confirmed on the live wire) is the continuity channel; F5-DS-04's fresh-id restart can continue the prior child session per call.
- Per-call model dispatch is natively supported; Dispatch's authority rules must gate WHEN it may be set (the schema's own "NEVER set unless the user explicitly asks" matches the F7 change-authority rule).
- The 12-tool offered set (with execute) is live data for the G7 exposure-baseline row; the no-permission utilities ride Code Mode, which supports a deny-execute default for all seats until G7 proves hook coverage.
- AFT tools fail FAST (fail-closed) when exec is denied. The 1800s wall-cap kills in the run-4 family were the delegated passes' own stalls (blocking server launches plus turn latency), NOT AFT hangs.

## AFT verdict so far

Load = PASS (RUN4A). Runtime = pending the profile amendment for the cache-path exec allowance; the retry pass records the definitive verdict.
