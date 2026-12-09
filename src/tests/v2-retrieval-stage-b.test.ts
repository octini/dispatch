// STAGE B (dispatch-43u): retrieval wiring — donsetch MCP config, version
// check, per-seat gating, stamps, failure records, surface priming, seeker
// chain guidance, R3 compositions, the plugin.ts:573 rewire.
//
// Authority: F10-WR-01/02/03/08/09/10/14 as amended Option B (USER-APPROVED
// 2026-12-06). Pure kernels + thin hook wiring; no live network, no spawn
// (version check runs injected).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkDonsetchVersion,
  donsetchMcpEntry,
  installDonsetchMcpConfig,
  mergeDonsetchMcpIntoConfig,
  PINNED_DONSETCH_VERSION,
} from "../v2/config-install.js";
import {
  createQuotaLedger,
  internalTestingProceeds,
  isByokGrantLive,
  nextTierInLane,
  resolveExhaustion,
  resolveLaneFallback,
  revokeByokGrant,
  seatRetrievalAccess,
  type RetrievalLane,
} from "../v2/retrieval.js";
import {
  assertRetrievalReadOnly,
  assertWriterRetrievalCall,
  classifyRetrievalFailure,
  donsetchLaneFor,
  donsetchTierFor,
  extractRetrievalTarget,
  extractStampSource,
  handleRetrievalAfter,
  isApprovedLookupTarget,
  isListOnlySeat,
  isRetrievalTool,
  matchRetrievalToolLoose,
  nextTierFlat,
  resolveAfterTier,
  runDonsetchSubprocess,
  DONSETCH_SPAWN_TIMEOUT_MS,
  resolveByokGrantsFromConfig,
  retrieveOpForLane,
  runDonsetchRetrieval,
  shapeListOnlyResult,
  toolRetrievalOp,
  toolRetrievalOpFor,
  toolRetrievalTier,
} from "../v2/retrieval-tools.js";
import { validateEnvelope, DelegationRegistry } from "../v2/delegation.js";
import { registerDispatchTools } from "../v2/tools.js";
import { seatSystemPrompt, SEEKER_RETRIEVAL_CHAIN_GUIDANCE } from "../v2/agents.js";
import { buildPromptCore, RETRIEVAL_REQUIRED_MARKER } from "../prompt.js";
import { setupDispatchPlugin, type ToolExecuteEvent } from "../v2/plugin.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import { shellPolicyVerdict } from "../v2/authority-gate.js";
import type { ToolExecuteAfterEvent } from "../v2/tools.js";

const NOW = "2026-12-06T00:00:00.000Z";

// --------------------------------- 1. DONSETCH MCP CONFIG MERGE --

describe("STAGE-B config: donsetch MCP server merge, no-clobber, key via env", () => {
  it("adds mcp.servers.donsetch stdio entry on a config without mcp", () => {
    const out = mergeDonsetchMcpIntoConfig({ default_agent: "dispatcher" });
    assert.equal(out.changed, true);
    assert.deepEqual(out.applied, ["mcp.servers.donsetch"]);
    const servers = (out.merged["mcp"] as { servers: Record<string, unknown> }).servers;
    assert.deepEqual(servers["donsetch"], { type: "local", command: ["donsetch", "mcp"] });
  });

  it("merges beside an existing exa entry, preserving it", () => {
    const out = mergeDonsetchMcpIntoConfig({ mcp: { servers: { exa: { type: "remote", url: "https://mcp.exa.ai/mcp" } } } });
    assert.equal(out.changed, true);
    const servers = (out.merged["mcp"] as { servers: Record<string, unknown> }).servers;
    assert.deepEqual(servers["exa"], { type: "remote", url: "https://mcp.exa.ai/mcp" });
    assert.deepEqual(servers["donsetch"], { type: "local", command: ["donsetch", "mcp"] });
  });

  it("an existing donsetch entry is user-owned: skip with disclosure, never overwrite", () => {
    const existing = { mcp: { servers: { donsetch: { type: "local", command: ["custom"] } } } };
    const out = mergeDonsetchMcpIntoConfig(existing);
    assert.equal(out.changed, false);
    assert.deepEqual(out.skipped, ["mcp.servers.donsetch"]);
    assert.match(out.disclosures.join(" "), /user edit wins/);
    assert.deepEqual(
      (out.merged["mcp"] as { servers: Record<string, unknown> }).servers["donsetch"],
      { type: "local", command: ["custom"] },
    );
  });

  it("keyless default carries no key; a provided key rides env only", () => {
    assert.deepEqual(donsetchMcpEntry(), { type: "local", command: ["donsetch", "mcp"] });
    assert.deepEqual(donsetchMcpEntry("k"), {
      type: "local",
      command: ["donsetch", "mcp"],
      env: { DONSETCH_API_KEY: "k" },
    });
  });

  it("install effect backs up, writes atomically, and refuses unparseable content", () => {
    const dir = mkdtempSync(join(tmpdir(), "dispatch-donsetch-"));
    const path = join(dir, "opencode.json");
    writeFileSync(path, JSON.stringify({ default_agent: "dispatcher" }), "utf8");
    const out = installDonsetchMcpConfig({ configPath: path, authorized: true });
    assert.equal(out.result, "ok");
    assert.equal(out.backupPath, `${path}.bak`);
    const written = JSON.parse(readFileSync(path, "utf8") as string) as { mcp: { servers: Record<string, unknown> } };
    assert.deepEqual(written.mcp.servers["donsetch"], { type: "local", command: ["donsetch", "mcp"] });
    const second = installDonsetchMcpConfig({ configPath: path, authorized: true });
    assert.equal(second.wrote, false);
    writeFileSync(path, "{not json", "utf8");
    const bad = installDonsetchMcpConfig({ configPath: path, authorized: true });
    assert.equal(bad.result, "user-edit-wins");
  });
});

// --------------------------------- VERSION CHECK (F10-WR-02, advisory) --

describe("STAGE-B version check: match proceeds, mismatch and absence disclose", () => {
  it("pins 4.3.3 and proceeds on a match", () => {
    assert.equal(PINNED_DONSETCH_VERSION, "4.3.3");
    const ok = checkDonsetchVersion(() => ({ status: 0, stdout: "donsetch, version 4.3.3\n" }));
    assert.equal(ok.ok, true);
    assert.equal(ok.found, "4.3.3");
  });

  it("a version mismatch discloses, never silent", () => {
    const out = checkDonsetchVersion(() => ({ status: 0, stdout: "DonSeTch 2.3.4\n" }));
    assert.equal(out.ok, false);
    assert.equal(out.found, "2.3.4");
    assert.match(out.disclosure, /version-mismatch/);
    assert.match(out.disclosure, /2\.3\.4/);
  });

  it("a missing binary discloses, never silent", () => {
    const missing = checkDonsetchVersion(() => {
      throw new Error("spawn donsetch ENOENT");
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.found, null);
    assert.match(missing.disclosure, /version-mismatch/);
    const failed = checkDonsetchVersion(() => ({ status: 1, stdout: "" }));
    assert.equal(failed.ok, false);
  });
});

// --------------------------------- 2. PER-SEAT TOOL GATING --

describe("STAGE-B gating registry (revision): the model-visible set", () => {
  it("pins native + adapter + Code Mode exa; MCP-layer names are out", () => {
    assert.equal(toolRetrievalTier("websearch"), "native-websearch");
    assert.equal(toolRetrievalTier("webfetch"), "native-webfetch");
    assert.equal(toolRetrievalTier("dispatch_retrieve"), "donsetch-adapter");
    assert.equal(toolRetrievalTier("tools.exa.web_search_exa"), "exa");
    assert.equal(toolRetrievalTier("tools.exa.web_fetch_exa"), "exa");
    // MCP-layer names are the subprocess internal vocabulary — not model-visible:
    for (const name of ["web_search", "web_fetch", "web_crawl", "resolve-library-id", "query-docs", "bash", "read"]) {
      assert.equal(toolRetrievalTier(name), null, `${name} parks (not model-visible)`);
    }
    assert.equal(isRetrievalTool("dispatch_retrieve"), true);
    assert.equal(isRetrievalTool("web_search"), false);
  });

  it("G1 park: unregistered names pass ungated (not retrieval); tolerant match for future forms", () => {
    assert.equal(matchRetrievalToolLoose("tools.exa.web_fetch_exa"), "exa");
    assert.equal(matchRetrievalToolLoose("tools.unknown.some_tool"), null);
    assert.equal(matchRetrievalToolLoose("bash"), null);
  });

  it("ops: native + exa static; adapter lane-aware; unregistered parks", () => {
    assert.equal(toolRetrievalOp("websearch"), "search");
    assert.equal(toolRetrievalOp("webfetch"), "fetch");
    assert.equal(toolRetrievalOp("tools.exa.web_search_exa"), "search");
    assert.equal(toolRetrievalOp("tools.exa.web_fetch_exa"), "fetch");
    assert.equal(toolRetrievalOp("dispatch_retrieve"), null);
    assert.equal(toolRetrievalOpFor("dispatch_retrieve", { lane: "search" }), "search");
    assert.equal(toolRetrievalOpFor("dispatch_retrieve", { lane: "fetch" }), "fetch");
    assert.equal(toolRetrievalOpFor("dispatch_retrieve", { lane: "crawl" }), "fetch");
    assert.equal(toolRetrievalOpFor("dispatch_retrieve", { lane: "bogus" }), null);
    assert.equal(toolRetrievalOpFor("dispatch_retrieve", {}), null);
    assert.equal(retrieveOpForLane("search"), "search");
    assert.equal(toolRetrievalOp("bash"), null);
  });

  it("after-hook tier resolution: adapter lane-aware, rest static", () => {
    assert.equal(resolveAfterTier("dispatch_retrieve", { lane: "search" }), "donsetch-search");
    assert.equal(resolveAfterTier("dispatch_retrieve", { lane: "crawl" }), "donsetch-fetch");
    assert.equal(resolveAfterTier("dispatch_retrieve", { lane: "bogus" }), null);
    assert.equal(resolveAfterTier("websearch", {}), "native-websearch");
    assert.equal(resolveAfterTier("bash", {}), null);
  });

  it("adapter lane/tier mapping: search serves deep search, fetch/crawl serve fetch", () => {
    assert.equal(donsetchTierFor("search"), "donsetch-search");
    assert.equal(donsetchTierFor("fetch"), "donsetch-fetch");
    assert.equal(donsetchTierFor("crawl"), "donsetch-fetch");
    assert.equal(donsetchLaneFor("search"), "search");
  });
});

describe("STAGE-B writer gate (revision): adapter approved-only", () => {
  const state = { named: ["https://example.com/approved"], allowlist: ["trusted.example"] };
  it("adapter search/fetch require approval; named and allowlist targets pass", () => {
    assert.equal(
      assertWriterRetrievalCall("dispatch_retrieve", { lane: "search", query: "https://example.com/approved" }, state),
      true,
    );
    assert.equal(
      assertWriterRetrievalCall("dispatch_retrieve", { lane: "fetch", url: "https://docs.trusted.example/page" }, state),
      true,
    );
  });
  it("unapproved adapter calls refuse RETRIEVAL-NOT-APPROVED", () => {
    assert.throws(
      () => assertWriterRetrievalCall("dispatch_retrieve", { lane: "search", query: "https://random.example/x" }, state),
      /RETRIEVAL-NOT-APPROVED/,
    );
    assert.throws(
      () => assertWriterRetrievalCall("dispatch_retrieve", { lane: "crawl", url: "https://random.example/x" }, { named: [], allowlist: [] }),
      /RETRIEVAL-NOT-APPROVED/,
    );
  });
  it("Code Mode exa calls require approval too", () => {
    assert.equal(
      assertWriterRetrievalCall("tools.exa.web_search_exa", { query: "https://example.com/approved" }, state),
      true,
    );
    assert.throws(
      () => assertWriterRetrievalCall("tools.exa.web_fetch_exa", { url: "https://random.example/x" }, state),
      /RETRIEVAL-NOT-APPROVED/,
    );
  });
  it("target extraction reads url/query/target/q; approval matches named or domain", () => {
    assert.equal(extractRetrievalTarget({ url: " u " }), "u");
    assert.equal(extractRetrievalTarget({}), null);
    assert.equal(isApprovedLookupTarget("https://example.com/approved", state), true);
    assert.equal(isApprovedLookupTarget("https://random.example/x", state), false);
  });
});

describe("STAGE-B read-only gate: reads pass, state changes refuse", () => {
  it("GET/HEAD/read and method-less calls pass", () => {
    for (const input of [{}, { method: "GET" }, { method: "HEAD" }, { method: "read" }]) {
      assert.equal(assertRetrievalReadOnly("webfetch", input), true);
    }
  });
  it("POST/state-changing methods and body payloads refuse RETRIEVAL-NOT-READ-ONLY", () => {
    assert.throws(() => assertRetrievalReadOnly("webfetch", { method: "POST" }), /RETRIEVAL-NOT-READ-ONLY/);
    assert.throws(() => assertRetrievalReadOnly("web_fetch", { method: "DELETE" }), /RETRIEVAL-NOT-READ-ONLY/);
    assert.throws(() => assertRetrievalReadOnly("webfetch", { body: "x" }), /RETRIEVAL-NOT-READ-ONLY/);
  });
});

describe("STAGE-B bash denial pinned for every seat shell policy", () => {
  it("curl/wget/nc deny under typed-tools-only, read-only-allowlist, and broader-shell", () => {
    for (const policy of ["typed-tools-only", "read-only-allowlist", "broader-shell"] as const) {
      for (const cmd of ["curl https://example.com/x", "wget https://example.com/x", "nc example.com 80"]) {
        const verdict = shellPolicyVerdict(cmd, policy);
        assert.equal(verdict?.effect, "deny", `${policy} must deny net tool: ${cmd}`);
      }
    }
  });
});

describe("STAGE-B plugin before-hook: seeker full, writer approved-only, dispatcher/expert allowed-then-shaped", () => {
  async function hook(services?: Record<string, unknown>): Promise<(event: ToolExecuteEvent) => void> {
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener as (event: ToolExecuteEvent) => void);
        },
        appendDecisionLog(): void {},
      },
      new MemoryGrantRegistry(),
      "/workspace",
      services as never,
    );
    return befores[0] as (event: ToolExecuteEvent) => void;
  }
  it("seeker retrieval passes; writer adapter search needs approval; parked lanes refuse", async () => {
    const before = await hook();
    assert.doesNotThrow(() => before({ tool: "websearch", input: { query: "q" }, agent: "seeker" }));
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://x.example/a" }, agent: "seeker" }));
    assert.throws(() => before({ tool: "dispatch_retrieve", input: { lane: "search", query: "https://x.example/q" }, agent: "writer" }), /RETRIEVAL-NOT-APPROVED/);
    assert.throws(() => before({ tool: "dispatch_retrieve", input: { lane: "bogus" }, agent: "seeker" }), /RETRIEVAL-PARKED/);
  });
  it("writer approved adapter calls pass via threaded envelope lookups + standing allowlist", async () => {
    const before = await hook({ retrieval: { approvedLookups: ["https://ok.example/a"], standingAllowlist: ["allow.example"] } });
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: { lane: "search", query: "https://ok.example/a" }, agent: "writer" }));
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://docs.allow.example/p" }, agent: "writer" }));
  });
  it("dispatcher/expert retrieval allows at the gate (dispatch_retrieve enforces shaping in execute)", async () => {
    const before = await hook();
    assert.doesNotThrow(() => before({ tool: "websearch", input: { query: "q" }, agent: "dispatcher" }));
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://x.example" }, agent: "expert" }));
  });
  it("BYOK tiers consume the two-gate: no grant refuses, grant without key fails auth", async () => {
    const noGrant = await hook();
    assert.throws(() => noGrant({ tool: "tools.exa.web_search_exa", input: { query: "q" }, agent: "seeker" }), /RETRIEVAL-NO-GRANT/);
    const grantNoKey = await hook({ retrieval: { grants: { exa: { granted: true } }, keyPresence: {} } });
    assert.throws(() => grantNoKey({ tool: "tools.exa.web_search_exa", input: { query: "q" }, agent: "seeker" }), /fails auth/);
    const full = await hook({ retrieval: { grants: { exa: { granted: true } }, keyPresence: { exa: true } } });
    assert.doesNotThrow(() => full({ tool: "tools.exa.web_search_exa", input: { query: "q" }, agent: "seeker" }));
  });
  it("POST-shaped retrieval calls refuse per seat: list-only for dispatcher and expert, NOT-READ-ONLY for seeker and writer", async () => {
    const before = await hook();
    // Gate order: the dispatch-4yr list-only ceiling denies dispatcher/expert
    // native fetch before the read-only check fires; the writer's approval
    // check still runs first, so an unapproved writer POST refuses
    // NOT-APPROVED (still refused, never executed).
    for (const seat of ["dispatcher", "expert"] as const) {
      assert.throws(() => before({ tool: "webfetch", input: { method: "POST" }, agent: seat }), /RETRIEVAL-LIST-ONLY/);
    }
    assert.throws(() => before({ tool: "webfetch", input: { method: "POST" }, agent: "seeker" }), /RETRIEVAL-NOT-READ-ONLY/);
    assert.throws(() => before({ tool: "webfetch", input: { method: "POST" }, agent: "writer" }), /RETRIEVAL-NOT-APPROVED/);
  });
});

// --------------------------------- 3/4. STAMPS + FAILURE RECORDS --

describe("STAGE-B stamps: URL + time + hash/length; unextractable degrades", () => {
  it("extracts URL + content per shape; null when no URL", () => {
    assert.deepEqual(extractStampSource({ url: "https://x.example", content: "body" }), {
      url: "https://x.example",
      content: "body",
    });
    assert.deepEqual(extractStampSource({ link: "https://x.example", text: "t" }), {
      url: "https://x.example",
      content: "t",
    });
    assert.equal(extractStampSource({ content: "no url" }), null);
    assert.equal(extractStampSource(42), null);
  });
  it("after-hook stamps successes with the kernel binding", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "webfetch",
      result: { url: "https://x.example/a", content: "abc" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger,
      caps: {},
    });
    assert.equal(out.kind, "stamped");
    if (out.kind !== "stamped") throw new Error("unreachable");
    assert.equal(out.tier, "native-webfetch");
    assert.equal(out.stamp.url, "https://x.example/a");
    assert.equal(out.stamp.retrievedAt, NOW);
    assert.equal(out.stamp.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(out.stamp.length, 3);
    assert.equal(out.ledgerRecorded, true);
    assert.equal(out.listed, null);
  });
  it("dispatcher/expert results shape list-only at the 280 bound", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "websearch",
      result: { url: "https://x.example/a", title: "T", content: "s".repeat(300) },
      seat: "dispatcher",
      retrievedAt: NOW,
      ledger,
      caps: {},
    });
    assert.equal(out.kind, "stamped");
    if (out.kind !== "stamped" || out.listed === null) throw new Error("unreachable");
    assert.equal(out.listed.url, "https://x.example/a");
    assert.equal(out.listed.snippet.bound, 280);
    assert.equal(out.listed.snippet.text.length, 280);
    assert.equal(out.listed.snippet.truncated, true);
    assert.equal(isListOnlySeat("dispatcher"), true);
    assert.equal(isListOnlySeat("expert"), true);
    assert.equal(isListOnlySeat("seeker"), false);
    assert.equal(isListOnlySeat("writer"), false);
  });
  it("unextractable results degrade, never silent", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({ tool: "webfetch", result: { content: "no url" }, seat: "seeker", retrievedAt: NOW, ledger, caps: {} });
    assert.equal(out.kind, "degraded-stamp");
    if (out.kind !== "degraded-stamp") throw new Error("unreachable");
    assert.match(out.disclosure, /no extractable source URL/);
  });
  it("unregistered tools park in the after-hook", () => {
    const out = handleRetrievalAfter({ tool: "bash", result: "x", seat: "seeker", retrievedAt: NOW, ledger: createQuotaLedger(), caps: {} });
    assert.equal(out.kind, "parked");
  });
  it("bare strings stamp first via the input URL; failure keywords also record the signal", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "webfetch",
      result: "plain markdown body",
      seat: "seeker",
      retrievedAt: NOW,
      ledger,
      caps: {},
      input: { url: "https://x.example/a" },
    });
    assert.equal(out.kind, "stamped");
    if (out.kind !== "stamped") throw new Error("unreachable");
    assert.equal(out.stamp.url, "https://x.example/a");
    assert.equal(out.signal, undefined);
    const noisy = handleRetrievalAfter({
      tool: "webfetch",
      result: "body with 429 slow down inside",
      seat: "seeker",
      retrievedAt: NOW,
      ledger: createQuotaLedger(),
      caps: {},
      input: { url: "https://x.example/a" },
    });
    assert.equal(noisy.kind, "stamped");
    if (noisy.kind !== "stamped" || noisy.signal === undefined) throw new Error("unreachable");
    assert.match(noisy.signal.status, /429/);
  });
  it("error-shaped payloads classify without stamping", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "webfetch",
      result: { error: "403 captcha challenge" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger,
      caps: {},
      input: { url: "https://x.example/a" },
    });
    assert.equal(out.kind, "failure");
  });
  it("FIX A: dispatch_retrieve skips the after-hook (execute owns stamp/ledger)", () => {
    const out = handleRetrievalAfter({
      tool: "dispatch_retrieve",
      result: { url: "https://x.example/a", content: "abc" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger: createQuotaLedger(),
      caps: {},
      input: { lane: "search", query: "q" },
    });
    assert.equal(out.kind, "parked");
    if (out.kind !== "parked") throw new Error("unreachable");
    assert.match(out.disclosure, /execute already owns/);
  });
});

describe("STAGE-B failure records: verbatim rate classes, degraded marks, ledger attempt", () => {
  it("429/403 record verbatim; captcha records verbatim in the captcha record", () => {
    const rate = classifyRetrievalFailure("markdown.new", "429 slow down");
    assert.equal(rate.status, "429 slow down");
    const captcha = classifyRetrievalFailure("markdown.new", "403 captcha challenge");
    assert.equal(captcha.status, "suspected-degraded:captcha");
    assert.equal((captcha as { verbatim: string }).verbatim, "403 captcha challenge");
  });
  it("empty/paywall/truncated mark degraded; unknown records verbatim as failure", () => {
    const degraded = classifyRetrievalFailure("jina", "empty response body");
    assert.match(degraded.status, /suspected-degraded/);
    const unknown = classifyRetrievalFailure("jina", "connection reset");
    assert.equal(unknown.status, "connection reset");
  });
  it("failed attempts consume the ledger too (native tier attributes per-seat, no pool)", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "webfetch",
      result: { error: "429 slow down" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger,
      caps: { sharedPoolCap: 10 },
      input: { url: "https://x.example/a" },
    });
    assert.equal(out.kind, "failure");
    if (out.kind !== "failure") throw new Error("unreachable");
    assert.equal(ledger.sharedUsed, 0);
    assert.equal(ledger.nativePerSeat["seeker"], 1);
    assert.equal(out.ledgerRecorded, true);
  });
});

// --------------------------------- 5. SURFACE PRIMING --

describe("STAGE-B priming: fresh-fact marker in the prompt core, budget holds", () => {
  it("the marker carries the six fresh-fact categories", () => {
    assert.match(RETRIEVAL_REQUIRED_MARKER, /versions/);
    assert.match(RETRIEVAL_REQUIRED_MARKER, /prices/);
    assert.match(RETRIEVAL_REQUIRED_MARKER, /release-dates/);
  });
  it("every seat core assembles with the marker and refuses nothing", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      const core = buildPromptCore({ seat, livingSpecPointer: "spec r1" });
      assert.equal(core.refused, false, `${seat} core must assemble`);
      assert.ok(core.prompt.includes(RETRIEVAL_REQUIRED_MARKER), `${seat} core carries the marker`);
    }
  });
});

describe("STAGE-B seeker list surface: retrieval tools stay first", () => {
  it("shapeListOnlyResult truncates at the kernel bound with the URL carried", () => {
    const shaped = shapeListOnlyResult({ title: "T", url: "https://x.example", text: "y".repeat(500) });
    assert.equal(shaped.snippet.bound, 280);
    assert.equal(shaped.url, "https://x.example");
  });
});

// --------------------------------- 6. SEEKER CHAIN GUIDANCE --

describe("STAGE-B seeker prompt: lanes + rules ride the generated prompt", () => {
  it("guidance carries the lane orders, fallback rules, read-only, citation", () => {
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /native websearch/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /markdown\.new/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /Context7/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /never/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /documented/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /reads only/);
    assert.match(SEEKER_RETRIEVAL_CHAIN_GUIDANCE, /evidence stamp/);
  });
  it("the generated seeker prompt carries the guidance; other seats do not", () => {
    assert.ok(seatSystemPrompt("seeker").includes(SEEKER_RETRIEVAL_CHAIN_GUIDANCE));
    assert.equal(seatSystemPrompt("writer").includes(SEEKER_RETRIEVAL_CHAIN_GUIDANCE), false);
    assert.equal(seatSystemPrompt("dispatcher").includes(SEEKER_RETRIEVAL_CHAIN_GUIDANCE), false);
  });
});

// --------------------------------- 7. R3 COMPOSITIONS --

describe("R3: resolveExhaustion verdict drives documentedExhaustion into reserve activation", () => {
  // Composition rule under test (caller-assembled): stop-branch documents
  // exhaustion (reserves may engage); proceed-disclosed discloses without
  // documenting (no reserve). The tests drive both ends through the real
  // kernels. The mapper below IS the caller assembly (widened to string so
  // both verdicts flow through one decision point).
  const toDocumented = (outcome: string): boolean => outcome === "stop-branch";
  it("critical exhaustion documents: the reserve head engages end-to-end", () => {
    const verdict = resolveExhaustion("critical");
    assert.equal(verdict.outcome, "stop-branch");
    const documentedExhaustion = toDocumented(verdict.outcome);
    const next = resolveLaneFallback("search", "parallel", {
      grants: { exa: { granted: true }, parallel: { granted: true } },
      documentedExhaustion,
    });
    assert.equal(next, "tavily");
  });
  it("non-critical exhaustion discloses without documenting: no reserve", () => {
    const verdict = resolveExhaustion("non-critical");
    assert.equal(verdict.outcome, "proceed-disclosed");
    const documentedExhaustion = toDocumented(verdict.outcome);
    assert.equal(documentedExhaustion, false);
    const next = resolveLaneFallback("search", "parallel", {
      grants: { exa: { granted: true }, parallel: { granted: true } },
      documentedExhaustion,
    });
    assert.equal(next, null);
  });
});

describe("R3: revocation drops the tier through the chain, not just eligibility", () => {
  it("a revoked grant map skips the tier in nextTierInLane", () => {
    const grants = { exa: { granted: true, revoked: true }, parallel: { granted: true } };
    assert.equal(isByokGrantLive(grants["exa"], NOW), false);
    assert.equal(nextTierInLane("search", "donsetch-search", { grants, nowIso: NOW }), "parallel");
  });
  it("a fully revoked lane exhausts into the documented reserve", () => {
    const grants = revokeByokGrant(revokeByokGrant({ exa: { granted: true }, parallel: { granted: true } }, "exa"), "parallel");
    assert.equal(nextTierInLane("search", "donsetch-search", { grants, nowIso: NOW }), null);
    assert.equal(resolveLaneFallback("search", "donsetch-search", { grants, nowIso: NOW, documentedExhaustion: true }), "tavily");
  });
});

// --------------------------------- 8. REWIRE --

describe("STAGE-B rewire: logged next tier from the Option-B lanes", () => {
  async function fallbackNext(input: Record<string, unknown>): Promise<unknown> {
    const lines: string[] = [];
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener as (event: ToolExecuteEvent) => void);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      undefined,
    );
    befores[0]({ tool: "dispatch_status", input });
    const logged = lines
      .map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> })
      .find((l) => l.kind === "retrieval.fallback");
    if (logged === undefined || !("next" in logged.data)) return "(missing)";
    return logged.data["next"];
  }
  it("lane-qualified failures resolve lane-local", async () => {
    assert.equal(await fallbackNext({ retrievalFailure: { tier: "native-websearch", status: "429", lane: "search" } }), "donsetch-search");
    assert.equal(await fallbackNext({ retrievalFailure: { tier: "donsetch-fetch", status: "403", lane: "fetch" } }), "markdown.new");
  });
  it("lane-less Option-B tiers resolve in flat RETRIEVAL_CHAIN order; legacy tiers resolve null", async () => {
    assert.equal(await fallbackNext({ retrievalFailure: { tier: "native-websearch", status: "429" } }), "donsetch-search");
    assert.equal(await fallbackNext({ retrievalFailure: { tier: "exa-mcp", status: "429" } }), null);
  });
});

// --------------------------------- REVISION: dispatch_retrieve execute --

describe("REVISION dispatch_retrieve: subprocess adapter path per seat", () => {
  function retrieveDef(services?: Record<string, unknown>): (input: Record<string, unknown>, agent: string) => { ok?: boolean; reason?: string; [k: string]: unknown } {
    const defs: Array<{ name: string; execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } | { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, services as never);
    const found = defs.find((d) => d.name === "retrieve");
    assert.ok(found !== undefined, "dispatch_retrieve registered");
    return (input, agent) =>
      JSON.parse((found as { execute: (i: Record<string, unknown>, c: { sessionID: string; agent: string }) => { content: string } }).execute(input, { sessionID: "ses-1", agent }).content) as {
        ok?: boolean;
        reason?: string;
        [k: string]: unknown;
      };
  }
  const okRun = () => ({ status: 0 as number | null, stdout: "# Results\nbody text https://x.example/a\n", stderr: "" });
  it("seeker full: the subprocess spawns, the stamp binds, the full content returns", () => {
    const seen: string[][] = [];
    const call = retrieveDef({ retrieval: { donsetchRun: (argv: readonly string[]) => { seen.push([...argv]); return okRun(); } } });
    const out = call({ lane: "fetch", url: "https://x.example/a" }, "seeker");
    assert.equal(out.ok, true);
    assert.deepEqual(seen, [["donsetch", "fetch", "https://x.example/a"]]);
    assert.equal((out["stamp"] as { url: string }).url, "https://x.example/a");
    assert.equal(out["content"], "# Results\nbody text https://x.example/a\n");
    assert.equal((out["stamp"] as { sha256: string }).sha256.length, 64);
  });
  it("search lane stamps the first content URL when the query is not a URL", () => {
    const call = retrieveDef({ retrieval: { donsetchRun: okRun } });
    const out = call({ lane: "search", query: "zod npm" }, "seeker");
    assert.equal(out.ok, true);
    assert.equal((out["stamp"] as { url: string }).url, "https://x.example/a");
  });
  it("writer approved-only: unapproved refuses, static-named passes", () => {
    const call = retrieveDef({ retrieval: { donsetchRun: okRun, approvedLookups: ["https://ok.example/a"] } });
    const refused = call({ lane: "fetch", url: "https://random.example/x" }, "writer");
    assert.equal(refused.ok, false);
    assert.equal(refused.reason, "RETRIEVAL-NOT-APPROVED");
    const allowed = call({ lane: "fetch", url: "https://ok.example/a" }, "writer");
    assert.equal(allowed.ok, true);
  });
  it("dispatcher/expert list-only ENFORCED: shaped result at the 280 bound, no raw content", () => {
    const big = () => ({ status: 0 as number | null, stdout: `content ${"s".repeat(500)} https://x.example/a`, stderr: "" });
    const call = retrieveDef({ retrieval: { donsetchRun: big } });
    for (const seat of ["dispatcher", "expert"]) {
      const out = call({ lane: "fetch", url: "https://x.example/a" }, seat);
      assert.equal(out.ok, true, seat);
      assert.equal("content" in out, false, `${seat} carries no raw content`);
      const shaped = out["result"] as { snippet: { bound: number; text: string; truncated: boolean } };
      assert.equal(shaped.snippet.bound, 280, seat);
      assert.equal(shaped.snippet.truncated, true, seat);
    }
  });
  it("bad lane/input refuses; POST-shaped input refuses read-only", () => {
    const call = retrieveDef({ retrieval: { donsetchRun: okRun } });
    assert.equal(call({ lane: "bogus" }, "seeker").reason, "RETRIEVAL-BAD-INPUT");
    assert.equal(call({ lane: "fetch" }, "seeker").reason, "RETRIEVAL-BAD-INPUT");
    assert.equal(call({ lane: "fetch", url: "https://x.example/a", method: "POST" }, "seeker").reason, "RETRIEVAL-NOT-READ-ONLY");
  });
  it("subprocess failure classifies verbatim; the ledger records the attempt", () => {
    const ledger = createQuotaLedger();
    const call = retrieveDef({
      retrieval: {
        ledger,
        caps: { sharedPoolCap: 10 },
        donsetchRun: () => ({ status: 2 as number | null, stdout: "", stderr: "429 slow down" }),
      },
    });
    const out = call({ lane: "fetch", url: "https://x.example/a" }, "seeker");
    assert.equal(out.ok, false);
    assert.equal(out.reason, "RETRIEVAL-FAILURE");
    assert.equal(((out["failure"] as { status: string }).status), "429 slow down");
    assert.equal(ledger.sharedUsed, 1);
  });
  it("quota exhaustion refuses capped without spawning", () => {
    let spawned = 0;
    const call = retrieveDef({
      retrieval: {
        ledger: (() => { const l = createQuotaLedger(); l.sharedUsed = 1; return l; })(),
        caps: { sharedPoolCap: 1 },
        donsetchRun: () => { spawned += 1; return okRun(); },
      },
    });
    const out = call({ lane: "fetch", url: "https://x.example/a" }, "seeker");
    assert.equal(out.reason, "RETRIEVAL-CAPPED");
    assert.equal(spawned, 0);
  });
});

// --------------------------------- REVISION: G4 approval producers --

describe("REVISION G4: delegate threads approvedLookups; validator + retention", () => {
  function delegateDefs(): Array<{ execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> {
    const defs: Array<{ execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, {
      delegation: new DelegationRegistry(),
    } as never);
    return defs;
  }
  function envelopeInput(overrides?: Record<string, unknown>): Record<string, unknown> {
    return {
      delegationId: "d1",
      lineageId: "l1",
      taskId: "t1",
      seat: "writer",
      issuedBy: "dispatcher",
      taskContent: "do it",
      requirements: [],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "r1",
      returnContract: "return",
      issuedAt: NOW,
      ...(overrides ?? {}),
    };
  }
  it("approvedLookups thread into the registered envelope and the snapshot retains them", () => {
    const registry = new DelegationRegistry();
    const defs: Array<{ execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, { delegation: registry } as never);
    const delegate = defs[0] as { execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } };
    const out = JSON.parse(
      delegate.execute(envelopeInput({ approvedLookups: ["https://ok.example/a"] }), { sessionID: "parent", agent: "dispatcher" }).content,
    ) as { registered: boolean };
    assert.equal(out.registered, true);
    const intent = registry.getIntent("d1");
    assert.ok(intent !== undefined, "intent stored");
    assert.deepEqual([...(intent.envelope.approvedLookups ?? [])], ["https://ok.example/a"]);
    void delegateDefs;
  });
  it("present-but-malformed approvedLookups refuse; validator tags non-string arrays", () => {
    const registry = new DelegationRegistry();
    const defs: Array<{ execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, { delegation: registry } as never);
    const delegate = defs[0] as { execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } };
    const bad = JSON.parse(
      delegate.execute(envelopeInput({ approvedLookups: "yes" }), { sessionID: "parent", agent: "dispatcher" }).content,
    ) as { registered: boolean; reason: string };
    assert.equal(bad.registered, false);
    assert.equal(bad.reason, "DELEG-BAD-REQUEST");
    assert.ok(
      validateEnvelope({
        delegationId: "d",
        lineageId: "l",
        taskId: "t",
        seat: "writer",
        issuedBy: "dispatcher",
        taskContent: "x",
        requirements: [],
        prohibitions: [],
        artifacts: [],
        omissions: [],
        specRevision: "r",
        returnContract: "c",
        issuedAt: NOW,
        approvedLookups: [42] as unknown as readonly string[],
      }).includes("ENV-BAD-APPROVALS"),
    );
  });
});

// --------------------------------- REVISION: G5/G8/G9 kernels + setup --

describe("REVISION G5: config grant resolver — exa entry enables, parallel absent disables", () => {
  it("exa entry resolves a live grant; key presence reads the entry env", () => {
    const resolved = resolveByokGrantsFromConfig({ exa: { type: "remote", url: "https://mcp.exa.ai/mcp" } }, {});
    assert.equal(resolved.grants["exa"]?.granted, true);
    assert.equal(isByokGrantLive(resolved.grants["exa"]), true);
    assert.equal(resolved.keyPresence["exa"], false);
    const keyed = resolveByokGrantsFromConfig({ exa: { type: "remote", url: "u", env: { EXA_API_KEY: "k" } } }, { EXA_API_KEY: "k" });
    assert.equal(keyed.keyPresence["exa"], true);
  });
  it("absent parallel entry resolves no grant", () => {
    const resolved = resolveByokGrantsFromConfig({}, {});
    assert.equal(resolved.grants["parallel"], undefined);
    assert.equal(isByokGrantLive(resolved.grants["parallel"]), false);
  });
});

describe("REVISION subprocess contract: runDonsetchRetrieval maps lanes and exit codes", () => {
  it("exit 0 carries content; exit 2/3 carry the verbatim; empty reads degraded", () => {
    const ok = runDonsetchRetrieval("search", "q", () => ({ status: 0, stdout: "results", stderr: "" }));
    assert.equal(ok.ok, true);
    assert.equal(ok.tier, "donsetch-search");
    const walled = runDonsetchRetrieval("fetch", "u", () => ({ status: 3, stdout: "", stderr: "walled" }));
    assert.equal(walled.ok, false);
    assert.equal(walled.status, "walled");
    const empty = runDonsetchRetrieval("crawl", "u", () => ({ status: 0, stdout: "  ", stderr: "" }));
    assert.equal(empty.ok, false);
    assert.match(empty.status, /^empty:/);
    const spawned = runDonsetchRetrieval("fetch", "u", () => { throw new Error("noexec"); });
    assert.match(spawned.status, /spawn-error/);
  });
});

describe("REVISION G9: lane-guarded flat path never crosses lanes", () => {
  it("last-in-lane and single-tier lanes resolve null; reserves stay in-chain", () => {
    assert.equal(nextTierFlat("parallel"), null);
    assert.equal(nextTierFlat("context7"), null);
    assert.equal(nextTierFlat("tavily"), "firecrawl");
    assert.equal(nextTierFlat("firecrawl"), null);
    assert.equal(nextTierFlat("exa-mcp"), null);
    assert.equal(nextTierFlat("native-websearch"), "donsetch-search");
  });
});

describe("REVISION G8: setup logs the version check; retrieval kind present", () => {
  it("setup emits retrieval.donsetch.version from the injected check", async () => {
    const lines: string[] = [];
    const { setupDispatchPlugin: setup } = await import("../v2/plugin.js");
    const { MemoryGrantRegistry: Registry } = await import("../v2/task-registry.js");
    await setup(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new Registry(),
      "/workspace",
      { retrieval: { versionCheck: () => ({ ok: true, found: "4.3.3", expected: "4.3.3", disclosure: "match" }) } } as never,
    );
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(kinds.includes("retrieval.donsetch.version"));
  });
});

// --------------------------------- ROUND 2: FIX A/B/C/E --

describe("ROUND-2 FIX A: one call records once; refusals never stamp", () => {
  function retrieveOn(
    ledger: ReturnType<typeof createQuotaLedger>,
  ): (input: Record<string, unknown>) => { ok?: boolean; reason?: string; [k: string]: unknown } {
    const defs: Array<{ name: string; execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, {
      retrieval: {
        ledger,
        caps: {},
        donsetchRun: () => ({ status: 0, stdout: "body https://x.example/a", stderr: "" }),
      },
    } as never);
    const found = defs.find((d) => d.name === "retrieve");
    assert.ok(found !== undefined);
    return (input) =>
      JSON.parse(found.execute(input, { sessionID: "ses-1", agent: "seeker" }).content) as {
        ok?: boolean;
        reason?: string;
        [k: string]: unknown;
      };
  }
  it("tool execute + after-hook on ONE call records exactly 1 sharedUsed", () => {
    const ledger = createQuotaLedger();
    const out = retrieveOn(ledger)({ lane: "fetch", url: "https://x.example/a" });
    assert.equal(out.ok, true);
    assert.equal(ledger.sharedUsed, 1);
    const hooked = handleRetrievalAfter({
      tool: "dispatch_retrieve",
      result: { url: "https://x.example/a", content: "body" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger,
      caps: {},
      input: { lane: "fetch", url: "https://x.example/a" },
    });
    assert.equal(hooked.kind, "parked");
    assert.equal(ledger.sharedUsed, 1);
  });
  it("a refusal envelope parks in the after-hook: no stamp, no degrade", () => {
    const ledger = createQuotaLedger();
    const out = handleRetrievalAfter({
      tool: "dispatch_retrieve",
      result: { ok: false, reason: "RETRIEVAL-NOT-APPROVED" },
      seat: "writer",
      retrievedAt: NOW,
      ledger,
      caps: {},
      input: { lane: "search", query: "https://x.example/q" },
    });
    assert.equal(out.kind, "parked");
    assert.equal(ledger.sharedUsed, 0);
  });
});

describe("ROUND-2 FIX B: a search query never stamps as the source URL", () => {
  it("search call with no URL in the result degrades (not query-as-URL)", () => {
    const out = handleRetrievalAfter({
      tool: "websearch",
      result: { content: "plain text, no links" },
      seat: "seeker",
      retrievedAt: NOW,
      ledger: createQuotaLedger(),
      caps: {},
      input: { query: "zod npm version" },
    });
    assert.equal(out.kind, "degraded-stamp");
    if (out.kind !== "degraded-stamp") throw new Error("unreachable");
    assert.match(out.disclosure, /no extractable source URL/);
  });
  it("fetch call keeps the input-URL fallback", () => {
    const out = handleRetrievalAfter({
      tool: "webfetch",
      result: "plain markdown body",
      seat: "seeker",
      retrievedAt: NOW,
      ledger: createQuotaLedger(),
      caps: {},
      input: { url: "https://x.example/a" },
    });
    assert.equal(out.kind, "stamped");
    if (out.kind !== "stamped") throw new Error("unreachable");
    assert.equal(out.stamp.url, "https://x.example/a");
  });
});

describe("ROUND-2 FIX C: rollover carries approvedLookups", () => {
  it("the replacement session inherits the task-scoped approvals", () => {
    const registry = new DelegationRegistry();
    const identity = { model: "m", variant: "v", preset: "p", seatConfig: "writer", tools: "t", hostVersion: "h" };
    const ctx = { promptFingerprint: "fp", workspace: "/w", permissionEpoch: "e" };
    const env = {
      delegationId: "d1",
      lineageId: "l1",
      taskId: "t1",
      seat: "writer" as const,
      issuedBy: "dispatcher" as const,
      taskContent: "do it",
      requirements: [],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "r1",
      returnContract: "return",
      issuedAt: NOW,
      approvedLookups: ["https://ok.example/a"],
    };
    assert.deepEqual(registry.register("ses-1", env, identity, ctx), { registered: true, reason: "DELEG-REGISTERED" });
    const r = registry.rollover("ses-1", "ses-2", identity, {
      assignment: "a",
      userInstructions: [],
      artifacts: [],
      findings: [],
      openQuestions: [],
      remainingBudgets: {},
    });
    assert.equal(r.rolled, true);
    const sessions = registry.snapshot().sessions as unknown as Array<{ hostSessionId: string; approvedLookups: readonly string[] }>;
    const replacement = sessions.find((s) => s.hostSessionId === "ses-2");
    assert.deepEqual([...(replacement?.approvedLookups ?? [])], ["https://ok.example/a"]);
  });
});

describe("ROUND-2 FIX E: subprocess timeout is config-data with a documented default", () => {
  it("documents the 30s mechanism default (not a policy threshold)", () => {
    assert.equal(DONSETCH_SPAWN_TIMEOUT_MS, 30_000);
  });
  it("the timeout fires on a hung subprocess", () => {
    const out = runDonsetchSubprocess(["sleep", "30"], { timeoutMs: 200 });
    assert.equal(out.status, null);
    assert.equal(out.stdout, "");
  });
  it("the configured timeout reaches the spawn (plumbing, no live hang)", () => {
    const out = runDonsetchSubprocess(["echo", "hi"], { timeoutMs: 5_000 });
    assert.equal(out.status, 0);
    assert.match(out.stdout, /hi/);
  });
});

// --------------------------------- DEPLOY GAP: active-envelope threading --

describe("DEPLOY GAP: writer gate reads the ACTIVE envelope (three-source order)", () => {
  function envelopeInput(): Record<string, unknown> {
    return {
      delegationId: "d1",
      lineageId: "l1",
      taskId: "t1",
      seat: "writer",
      issuedBy: "dispatcher",
      taskContent: "do it",
      requirements: [],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "r1",
      returnContract: "return",
      issuedAt: NOW,
      approvedLookups: ["https://ok.example/a"],
    };
  }
  async function wired(): Promise<{
    before: (event: ToolExecuteEvent) => void;
    registry: DelegationRegistry;
  }> {
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    const registry = new DelegationRegistry();
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener as (event: ToolExecuteEvent) => void);
        },
        appendDecisionLog(): void {},
      },
      new MemoryGrantRegistry(),
      "/workspace",
      { delegation: registry } as never,
    );
    return { before: befores[0] as (event: ToolExecuteEvent) => void, registry };
  }
  function delegateToolFor(registry: DelegationRegistry): (input: Record<string, unknown>) => { registered?: boolean } {
    const defs: Array<{ name: string; execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, { delegation: registry } as never);
    const found = defs.find((d) => d.name === "delegate");
    assert.ok(found !== undefined);
    return (input) =>
      JSON.parse(found.execute(input, { sessionID: "parent-1", agent: "dispatcher" }).content) as { registered?: boolean };
  }
  it("(a) the active envelope approves: child link and parent match both pass; unapproved refuses", async () => {
    const { before, registry } = await wired();
    const delegate = delegateToolFor(registry);
    assert.equal(delegate(envelopeInput()).registered, true);
    assert.equal(registry.linkChildExact("d1", "child-1").linked, true);
    const approved = { lane: "fetch", url: "https://ok.example/a" };
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: approved, agent: "writer", sessionID: "child-1" }));
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: approved, agent: "writer", sessionID: "parent-1" }));
    assert.throws(
      () => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://random.example/x" }, agent: "writer", sessionID: "child-1" }),
      /RETRIEVAL-NOT-APPROVED/,
    );
  });
  it("(b) the standing allowlist approves without any envelope", async () => {
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener as (event: ToolExecuteEvent) => void);
        },
        appendDecisionLog(): void {},
      },
      new MemoryGrantRegistry(),
      "/workspace",
      { retrieval: { standingAllowlist: ["allow.example"] } } as never,
    );
    const before = befores[0] as (event: ToolExecuteEvent) => void;
    assert.doesNotThrow(() =>
      before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://docs.allow.example/p" }, agent: "writer", sessionID: "ses-x" }),
    );
  });
  it("(c) neither source refuses (unbound delegation, empty allowlist)", async () => {
    const { before } = await wired();
    assert.throws(
      () => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://random.example/x" }, agent: "writer", sessionID: "ses-orphan" }),
      /RETRIEVAL-NOT-APPROVED/,
    );
  });
});

// --------------------------------- DEPLOY GAP ROUND 2: execute-gate threading --

describe("DEPLOY GAP ROUND 2: execute matches the hook's three-source gate", () => {
  const ENVELOPE_APPROVAL = "https://ok.example/a";
  function envelopeInput(): Record<string, unknown> {
    return {
      delegationId: "d1",
      lineageId: "l1",
      taskId: "t1",
      seat: "writer",
      issuedBy: "dispatcher",
      taskContent: "do it",
      requirements: [],
      prohibitions: [],
      artifacts: [],
      omissions: [],
      specRevision: "r1",
      returnContract: "return",
      issuedAt: NOW,
      approvedLookups: [ENVELOPE_APPROVAL],
    };
  }
  const IDENTITY = { model: "m", variant: "v", preset: "p", seatConfig: "writer", tools: "t", hostVersion: "h" };
  const CTX = { promptFingerprint: "fp", workspace: "/w", permissionEpoch: "e" };
  const RUN = () => ({ status: 0 as number | null, stdout: "body https://ok.example/a", stderr: "" });
  function toolsFor(registry: DelegationRegistry): {
    delegate: (input: Record<string, unknown>) => { registered?: boolean };
    retrieve: (input: Record<string, unknown>, sessionID: string, agent: string) => { ok?: boolean; reason?: string; [k: string]: unknown };
  } {
    const defs: Array<{ name: string; execute: (input: Record<string, unknown>, context: { sessionID: string; agent: string }) => { content: string } }> = [];
    registerDispatchTools({ add: (def) => void defs.push(def as never) }, {
      delegation: registry,
      retrieval: { donsetchRun: RUN },
    } as never);
    const parse = (name: string) => {
      const found = defs.find((d) => d.name === name);
      assert.ok(found !== undefined, `${name} registered`);
      return found;
    };
    const delegate = parse("delegate");
    const retrieve = parse("retrieve");
    return {
      delegate: (input) =>
        JSON.parse(delegate.execute(input, { sessionID: "parent-1", agent: "dispatcher" }).content) as { registered?: boolean },
      retrieve: (input, sessionID, agent) =>
        JSON.parse(retrieve.execute(input, { sessionID, agent }).content) as {
          ok?: boolean;
          reason?: string;
          [k: string]: unknown;
        },
    };
  }
  async function hookFor(registry: DelegationRegistry): Promise<(event: ToolExecuteEvent) => void> {
    const befores: Array<(event: ToolExecuteEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(listener): void {
          befores.push(listener as (event: ToolExecuteEvent) => void);
        },
        appendDecisionLog(): void {},
      },
      new MemoryGrantRegistry(),
      "/workspace",
      { delegation: registry } as never,
    );
    return befores[0] as (event: ToolExecuteEvent) => void;
  }
  it("(a) envelope-approved passes BOTH hook and execute; unapproved refuses at both", async () => {
    const registry = new DelegationRegistry();
    const { delegate, retrieve } = toolsFor(registry);
    assert.equal(delegate(envelopeInput()).registered, true);
    assert.equal(registry.linkChildExact("d1", "child-1").linked, true);
    const before = await hookFor(registry);
    const approved = { lane: "fetch", url: ENVELOPE_APPROVAL };
    assert.doesNotThrow(() => before({ tool: "dispatch_retrieve", input: approved, agent: "writer", sessionID: "child-1" }));
    assert.equal(retrieve(approved, "child-1", "writer").ok, true);
    const denied = { lane: "fetch", url: "https://random.example/x" };
    assert.throws(() => before({ tool: "dispatch_retrieve", input: denied, agent: "writer", sessionID: "child-1" }), /RETRIEVAL-NOT-APPROVED/);
    const out = retrieve(denied, "child-1", "writer");
    assert.equal(out.ok, false);
    assert.equal(out.reason, "RETRIEVAL-NOT-APPROVED");
  });
  it("(c) terminal delegation expires the approval at execute (Q40)", async () => {
    const registry = new DelegationRegistry();
    const { retrieve } = toolsFor(registry);
    const terminalEnv = {
      ...envelopeInput(),
      delegationId: "d9",
      lineageId: "l9",
      taskId: "t9",
    } as unknown as import("../v2/delegation.js").DelegationEnvelope;
    assert.deepEqual(registry.register("ses-1", terminalEnv, IDENTITY, CTX), {
      registered: true,
      reason: "DELEG-REGISTERED",
    });
    registry.complete("ses-1");
    const out = retrieve({ lane: "fetch", url: ENVELOPE_APPROVAL }, "ses-1", "writer");
    assert.equal(out.ok, false);
    assert.equal(out.reason, "RETRIEVAL-NOT-APPROVED");
    const before = await hookFor(registry);
    assert.throws(
      () => before({ tool: "dispatch_retrieve", input: { lane: "fetch", url: ENVELOPE_APPROVAL }, agent: "writer", sessionID: "ses-1" }),
      /RETRIEVAL-NOT-APPROVED/,
    );
  });
});

// --------------------------------- STAGE C: ship gate, doc, listener --

describe("STAGE C: ship-gate flag wired config -> bindings -> gate", () => {
  async function setupLines(services?: Record<string, unknown>): Promise<Array<{ kind: string; data: Record<string, unknown> }>> {
    const lines: string[] = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      services as never,
    );
    return lines.map((l) => JSON.parse(l) as { kind: string; data: Record<string, unknown> });
  }
  it("absent flag reads fail-closed: the gate refuses, testing unaffected", async () => {
    const kinds = await setupLines();
    const gate = kinds.find((l) => l.kind === "retrieval.ship-gate");
    assert.ok(gate !== undefined, "ship-gate disclosed at setup");
    assert.equal(gate.data["agplReviewSigned"], false);
    assert.equal(gate.data["gate"], "refused");
    assert.equal(internalTestingProceeds(), true);
  });
  it("signed flag threads the adapter option into the gate: proceed", async () => {
    const kinds = await setupLines({ agplReviewSigned: true });
    const gate = kinds.find((l) => l.kind === "retrieval.ship-gate");
    assert.equal(gate?.data["agplReviewSigned"], true);
    assert.equal(gate?.data["gate"], "proceed");
  });
  it("kernel gate: false refuses, true proceeds (resolveShipGate direct)", async () => {
    const { resolveShipGate: gate } = await import("../v2/retrieval.js");
    assert.equal(gate({ sharedArtifact: true, agplReviewSigned: false }), false);
    assert.equal(gate({ sharedArtifact: true }), false);
    assert.equal(gate({ sharedArtifact: true, agplReviewSigned: true }), true);
    assert.equal(gate({ sharedArtifact: false }), true);
  });
});

describe("STAGE C: live-listener parked dispatch_retrieve is observable", () => {
  it("the plugin-bound after-hook logs retrieval.skipped, never stamp/failure", async () => {
    const lines: string[] = [];
    const afters: Array<(event: ToolExecuteAfterEvent) => void> = [];
    await setupDispatchPlugin(
      {
        appVersion: "test",
        onShellCreateBefore(): void {},
        onPermissionEvaluate(): void {},
        onToolExecuteBefore(): void {},
        onToolExecuteAfter(listener): void {
          afters.push(listener as (event: ToolExecuteAfterEvent) => void);
        },
        appendDecisionLog(line: string): void {
          lines.push(line);
        },
      },
      new MemoryGrantRegistry(),
      "/workspace",
      undefined,
    );
    assert.ok(afters.length > 0, "after-hook registered");
    afters[0]({
      tool: "dispatch_retrieve",
      input: { lane: "fetch", url: "https://x.example/a" },
      result: { ok: false, reason: "RETRIEVAL-NOT-APPROVED" },
      agent: "writer",
    });
    const kinds = lines.map((l) => (JSON.parse(l) as { kind: string }).kind);
    assert.ok(kinds.includes("retrieval.skipped"), "parked early return observable");
    for (const banned of ["retrieval.stamp", "retrieval.failure", "retrieval.degraded-stamp", "retrieval.list"]) {
      assert.ok(!kinds.includes(banned), `no ${banned} for a skipped adapter call`);
    }
  });
});

describe("STAGE C: AGPL doc reflects the as-built shape", () => {
  it("the review carries the subprocess adapter, the absent MCP, the skew, the caveats, and the staged signature", () => {
    const doc = readFileSync(new URL("../../docs/AGPL-BOUNDARY-REVIEW.md", import.meta.url), "utf8");
    assert.match(doc, /dispatch_retrieve/);
    assert.match(doc, /NEVER linked as a library/);
    assert.match(doc, /MCP surface is NOT\s+used/);
    assert.match(doc, /2\.3\.4/);
    assert.match(doc, /experimental/);
    assert.match(doc, /context7/i);
    assert.match(doc, /SIGNED \(staged\) 2026-12-07/);
    assert.match(doc, /Signed: octini \(ryan\), 2026-12-07/);
    assert.match(doc, /agplReviewSigned/);
  });
});
