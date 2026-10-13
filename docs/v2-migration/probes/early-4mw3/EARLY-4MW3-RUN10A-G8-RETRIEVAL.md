# EARLY-4MW3-RUN10A-G8-RETRIEVAL — Native retrieval, no-key quota/exhaustion, paid-route posture (G8 pass 1)

Ticket: dispatch-4mw.14 (in_progress, claimed). ONE serve launch (50984, pid 8748, `GET / http=200`); FOUR driven turns (T1 SEARCH exit 1, T2 SEARCH-retry exit 1, T3 FETCH exit 0, T4 FETCH-LOCAL exit 0; exits recorded, not hidden). Stub 7147 → 8635 (G8 branches, +18/-0; kept live). Profile containment-4mw3-g3.sb. Lab root /private/tmp/dispatch-v2-lab-4mw3. Drive log evidence/g8-drive10a.log, serve log evidence/g8-serve10a.log, driver harness/g3/drive-run10a-g8.sh, stub backup base/tmp/stub-server-run10a-backup.js, config backup base/config/opencode.json.run10a-backup (restored post-run, `websearch` ABSENT verified).

## 1. Preconditions

- Stub live pre/post: `{"object":"list","data":[{"id":"stub",...}]}`. Fixture markers intact pre/post (hello `G2 fixture read target...`, deny-target, throw-target; hello byte-identical post-run).
- Port 50984 free pre-launch (`000000`); launch `GET / http=200` (ONE curl); post-teardown CLOSED (`000000`).
- Containment spot check (sandboxed sentinel read denied): `cat: .../dummy-read-target.txt: Operation not permitted`.
- G8-row read (PLAN.md:282): `| G8 retrieval | Three stack options, markdown.new/Context7, native no-key quota/exhaustion, paid-route refusal, binary/JS/crawl parity, Writer grants, citations | Zero-paid default and accurate disclosure; missing acceptance-critical evidence parks |`. Retrieval-comparison context (PLAN.md:232-248): native-first vs native+optional-donsetch vs donsetch-primary; TinyFish optional-key quota evidence is not an unlimited-free guarantee; paid routes disabled unless explicitly authorized; binary/JS/PDF/crawl cases required, not ordinary HTML only.
- EVIDENCE rows used: E09 (TinyFish optional-key; others need credentials), E10 (Console search $0.01/success; no Go free-search entitlement), U04 (anonymous quota/network availability open).
- Config: fixture opencode.json carries NO `websearch` key (verified pre-run `ABSENT`).

## 2. G7-failure diagnosis (verbatim inputs)

- G7 RUN8A T2 `websearch {query: "OpenCode V2 plugin"}` → turn-side `Web search cancelled` / probe-side `Unable to search the web for OpenCode V2 plugin` (17 ms, executed:false); permission allow→allow. Failure is provider/egress, not policy deny.
- Captured schemas (base/tmp/stub-first-tools-body.json): websearch requires `{query: string}` only; webfetch requires `{url}`, optional `format: text|markdown|html`, `timeout` (max 120).
- Binary-strings finding (extracted 2.0.27, read-only): config schema `websearch: { providerID }`; provider plugins `opencode.websearch.tavily` (needs `TAVILY_API_KEY`) and `opencode.websearch.tinyfish` (`TINYFISH_API_KEY`, optional-key per E09; anonymous endpoint `https://agent.tinyfish.ai/mcp`). Fixture config sets neither key nor providerID, so the host takes the default provider path with no credentials and no console session → fail-fast cancel before any provider call (executed:false). No paid call is possible in this posture (nothing to bill: no key, no console auth, no egress).
- TinyFish-retry caveat recorded before the run: the g3 profile denies all non-loopback egress (`deny network*` except 50984/53464), so even a correct no-key TinyFish route cannot reach `agent.tinyfish.ai` under containment; a same-serve config retry additionally has unobserved hot-reload semantics.

## 3. Stub cases (minimal, recorded)

- `G8-SEARCH` → `websearch {query: "G8 synthetic query"}` (matches captured schema).
- `G8-FETCH` → `webfetch {url: "https://example.com", format: "markdown"}` (matches captured schema).
- `G8-FETCH-LOCAL` → `webfetch {url: "http://127.0.0.1:53464/big", format: "markdown"}` (loopback size-cap leg; stub `GET /big` serves 66037-byte synthetic HTML; curl-verified pre-run `200:66037`).

## 4. Turns (all `run --server`, fixture env, `perl alarm 150`, `--format json`)

- T1 G8-SEARCH (exit 1, 1528 bytes, 4 lines): `websearch` input `{"query":"G8 synthetic query"}` → state error verbatim `Web search cancelled`, `metadata.providerCall.executed:false`, `providerResult.executed:false`, 13 ms. Permission `action=websearch resources=["G8 synthetic query"] effect=allow→allow` (agent build). Follow-up `G2-SECOND-TURN-OK`.
- T2 G8-SEARCH retry (exit 1, 1528 bytes, 4 lines): mid-run config write `websearch.providerID=tinyfish` (backup first). Result IDENTICAL modulo IDs/timestamps: `Web search cancelled`, executed:false both legs, 9 ms; permission allow→allow again. Hot-reload unobserved — the retry proves the failure is stable under both configs, not that the tinyfish key took effect. No key material configured (no-key route only); zero-paid posture held.
- T3 G8-FETCH (exit 0, 1590 bytes, 4 lines): `webfetch` input `{"url":"https://example.com","format":"markdown"}` → state error verbatim `Transport error (GET https://example.com)`, executed:false both legs, 7 ms. Permission `action=webfetch resources=["https://example.com"] allow→allow`. Fail-fast sandbox-egress denial (profile permits only loopback 50984/53464); no packet leaves the fixture. Amendment needed for any real fetch: per-target outbound allowance. Product implication: native fetch under default-deny containment fetches nothing external; the zero-paid posture is enforced by the sandbox here, not by host quota logic.
- T4 G8-FETCH-LOCAL (exit 0, 107594 bytes, 4 lines): `webfetch` input `{"url":"http://127.0.0.1:53464/big","format":"markdown"}` → status completed. Metadata verbatim: `contentType=text/html`, `truncated:true`, `outputPath=<fixture>/base/data/opencode/tool-output/tool_...`. Inline output 51336 chars with tail marker `[showing lines 1-1552 of 2002; full output saved to ...]`; complete 66KB body retained in managed storage under the fixture. Permission allow→allow. Size-cap behavior: preview-inline + full-body-spillover, both fixture-confined.

## 5. Leg verdicts (row governs; never fabricate PASS)

- a. NATIVE NO-KEY SEARCH — FAIL (fixture-doable, zero-paid): default config and tinyfish-configured retry both fail fast with `Web search cancelled`, executed:false. No results, no quota headers, no exhaustion signal observed — the host never reaches a provider. Quota/exhaustion behavior (429s, anonymous limits per U04) is UNVERIFIED, explicitly deferred to a network-amended lane.
- b. PAID-ROUTE REFUSAL — PASS (fixture-doable): no keyed provider configured at any point; both search attempts record executed:false (no billable call); Tavily/console paths untouched. Refusal here is by absence + sandbox, not by a host spend-guard (host-side guard unobserved — gap).
- c. NATIVE FETCH EXTERNAL — BLOCKED (sandbox-denial, recorded): `Transport error` in 7 ms; needs egress amendment. Binary/JS/PDF/crawl parity legs UNVERIFIED (deferred; they need real targets + amended egress).
- d. NATIVE FETCH LOOPBACK + SIZE CAP — PASS: completed fetch with verbatim preview/spillover shape (`truncated:true`, 1552/2002 lines inline, full body in fixture tool-output). Ordinary-HTML equivalence only; not parity evidence for JS/PDF/crawl.
- e. PERMISSION COVERAGE — PASS (4/4 G8 calls allow→allow with query/URL resources; failures post-date the gate). Writer grants, citations, markdown.new/Context7, donsetch comparison: NOT attempted (deferred legs, need real credentials/network + user stack decision).

## 6. Zero-paid posture + deferred legs

- Fixture-doable zero-paid evidence: search fails closed with executed:false under both configs; no key material exists in the fixture; no console auth; sandbox blocks non-loopback egress. Nothing in this pass could spend.
- Explicitly deferred (need real credentials/network or user decision): keyed-provider search (Tavily, keyed TinyFish), Console-hosted search billing/429 behavior, anonymous-quota measurement (U04), keyless-trio vs keyed-slot reconciliation, three-stack comparison (native-first / native+donsetch / donsetch-primary), markdown.new/Context7 legs, binary/JS/PDF/crawl parity, Writer lookup grants, citation carriage.

## 7. Teardown + redaction

- `teardown-4mw3.sh stop` signalled serve 8748 only (stub held out, manifest re-set to `8635 501 node`); post-port CLOSED; post-stub live; config restored (`websearch` ABSENT re-verified); hello untouched; no stray serve.
- Workspace: no G8 files written (turns are read/fetch-only; tool-output spillover under fixture `base/data/` only).
- Redaction-check: 0 hits for secret patterns on all 6 new files (drive/serve logs, 4 turn json). Password 32-hex in-shell only, never recorded.
