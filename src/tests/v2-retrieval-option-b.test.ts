// STAGE A (dispatch-43u, Option B): chain kernel + quota ledger + keyed-grant
// two-gate + unlocker/captcha + backoff + AGPL ship-gate wiring.
//
// Authority: the 2026-12-06 user decision (Option B, USER-APPROVED) amending
// F10-WR-01; F10-WR-04/05/06/07/08/11. Pure kernels, no I/O.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AGPL_REVIEW_SIGNED_DEFAULT,
  BACKOFF_DEFAULT_BASE_MS,
  BACKOFF_DEFAULT_CAP_MS,
  BYOK_STORAGE_DECISION,
  RESERVE_DEFAULT_CAPS,
  CAPTCHA_DISCLOSURE,
  CAPTCHA_UNLOCKER_ENABLED,
  DISQUALIFIED_TIERS,
  DOCS_LANE_CHAIN,
  FETCH_LANE_CHAIN,
  RESERVE_CHAIN,
  RETRIEVAL_CHAIN,
  SEARCH_LANE_CHAIN,
  TIER_REGISTRY,
  assertByokCallAuth,
  assertTierNotDisqualified,
  checkCap,
  computeBackoffDelayMs,
  createQuotaLedger,
  evaluateLowPool,
  internalTestingProceeds,
  isByokGrantLive,
  isTierChainEligible,
  nextTierInLane,
  recordCall,
  recordCaptcha,
  requestAutoUnlock,
  resolveLaneFallback,
  resolveShipGate,
  restoreQuotaLedger,
  revokeByokGrant,
  snapshotQuotaLedger,
} from "../v2/retrieval.js";

describe("CHAIN F10-WR-01/06/07 (Option B): lane order pinned per lane", () => {
  it("search lane pins native-websearch primary, donsetch deep lane, Exa/Parallel BYOK", () => {
    assert.deepEqual([...SEARCH_LANE_CHAIN], ["native-websearch", "donsetch-search", "exa", "parallel"]);
  });

  it("fetch lane pins native-webfetch primary, donsetch crawl/PDF, then the WR-07 keyless chain", () => {
    assert.deepEqual([...FETCH_LANE_CHAIN], ["native-webfetch", "donsetch-fetch", "markdown.new", "jina", "tinyfish"]);
  });

  it("docs lane is Context7; reserves are Tavily/Firecrawl; full order carries every tier once", () => {
    assert.deepEqual([...DOCS_LANE_CHAIN], ["context7"]);
    assert.deepEqual([...RESERVE_CHAIN], ["tavily", "firecrawl"]);
    assert.deepEqual([...RETRIEVAL_CHAIN], [
      "native-websearch", "donsetch-search", "exa", "parallel",
      "native-webfetch", "donsetch-fetch", "markdown.new", "jina", "tinyfish",
      "context7", "tavily", "firecrawl",
    ]);
  });

  it("tier descriptors carry lane roles: native unbounded, donsetch subprocess shared, exa/parallel BYOK, reserves keyless", () => {
    assert.equal(TIER_REGISTRY["native-websearch"]?.capSource, "unbounded");
    assert.equal(TIER_REGISTRY["native-webfetch"]?.capSource, "unbounded");
    assert.equal(TIER_REGISTRY["donsetch-search"]?.kind, "subprocess");
    assert.equal(TIER_REGISTRY["donsetch-fetch"]?.kind, "subprocess");
    assert.equal(TIER_REGISTRY["context7"]?.lane, "docs");
    assert.equal(TIER_REGISTRY["exa"]?.byok, true);
    assert.equal(TIER_REGISTRY["parallel"]?.byok, true);
    assert.equal(TIER_REGISTRY["tavily"]?.byok, false);
    assert.equal(TIER_REGISTRY["firecrawl"]?.byok, false);
    assert.equal(TIER_REGISTRY["tavily"]?.capSource, "reserve-pool");
    assert.equal(TIER_REGISTRY["firecrawl"]?.capSource, "reserve-pool");
    assert.deepEqual({ ...RESERVE_DEFAULT_CAPS }, { tavily: 1000, firecrawl: 1000 });
    assert.equal(Object.isFrozen(TIER_REGISTRY), true);
  });

  it("Brave/Serper stay disqualified and refuse chain admission", () => {
    assert.deepEqual([...DISQUALIFIED_TIERS], ["brave", "serper"]);
    assert.throws(() => assertTierNotDisqualified("brave"), /disqualified/);
    assert.throws(() => assertTierNotDisqualified("serper"), /disqualified/);
    assert.doesNotThrow(() => assertTierNotDisqualified("native-websearch"));
  });
});

describe("CHAIN fallback (Option B): lane-independent, never eager, reserves on documented exhaustion only", () => {
  it("lanes resolve independently through their own pinned order", () => {
    assert.equal(nextTierInLane("search", "native-websearch"), "donsetch-search");
    assert.equal(nextTierInLane("fetch", "native-webfetch"), "donsetch-fetch");
    assert.equal(nextTierInLane("fetch", "donsetch-fetch"), "markdown.new");
    assert.equal(nextTierInLane("docs", "context7"), null);
  });

  it("fallback never eager-chains: one tier per fall", () => {
    assert.equal(nextTierInLane("fetch", "markdown.new"), "jina");
    assert.notEqual(nextTierInLane("fetch", "markdown.new"), "tinyfish");
  });

  it("BYOK tiers are chain-eligible only with a live grant; the lane skips ungranted tiers", () => {
    assert.equal(
      nextTierInLane("search", "donsetch-search", { grants: {} }),
      null,
    );
    assert.equal(
      nextTierInLane("search", "donsetch-search", { grants: { exa: { granted: true } } }),
      "exa",
    );
    assert.equal(
      nextTierInLane("search", "exa", { grants: { exa: { granted: true } } }),
      null,
    );
    assert.equal(
      nextTierInLane("search", "exa", { grants: { exa: { granted: true }, parallel: { granted: true } } }),
      "parallel",
    );
  });

  it("reserves engage only on documented exhaustion; otherwise the lane exhausts null", () => {
    assert.equal(resolveLaneFallback("search", "parallel", { grants: { exa: { granted: true }, parallel: { granted: true } } }), null);
    assert.equal(
      resolveLaneFallback("search", "parallel", {
        grants: { exa: { granted: true }, parallel: { granted: true } },
        documentedExhaustion: true,
      }),
      "tavily",
    );
    assert.equal(resolveLaneFallback("fetch", "tinyfish", { documentedExhaustion: true }), "tavily");
    assert.equal(
      resolveLaneFallback("fetch", "tavily", { documentedExhaustion: true }),
      "firecrawl",
    );
    assert.equal(resolveLaneFallback("fetch", "tavily"), null);
  });

  it("mismatched lane/failed-tier pairs refuse fail-closed before reserve engagement", () => {
    assert.equal(
      resolveLaneFallback("search", "tinyfish", { documentedExhaustion: true }),
      null,
    );
    assert.equal(resolveLaneFallback("search", "no-such-tier", { documentedExhaustion: true }), null);
  });

  it("unknown tiers park fail-closed in eligibility", () => {
    assert.equal(isTierChainEligible("no-such-tier", { documentedExhaustion: true }), false);
  });
});

describe("LEDGER F10-WR-04/05/08: caps, per-seat accounting, low-pool, probe split, snapshot", () => {
  it("unbounded native tiers never cap and never consume the shared pool", () => {
    const ledger = createQuotaLedger();
    const caps = { sharedPoolCap: 1 };
    const first = recordCall(ledger, caps, "native-websearch", "seeker", "operational");
    assert.equal(first.capped, false);
    assert.equal(ledger.sharedUsed, 0);
    assert.equal(ledger.nativePerSeat["seeker"], 1);
    assert.equal(checkCap(ledger, caps, "native-webfetch").allowed, true);
  });

  it("the shared pool caps anonymous tiers with per-seat accounting", () => {
    const ledger = createQuotaLedger();
    const caps = { sharedPoolCap: 2 };
    assert.equal(recordCall(ledger, caps, "markdown.new", "seeker", "operational").capped, false);
    assert.equal(recordCall(ledger, caps, "context7", "writer", "operational").capped, false);
    assert.equal(ledger.sharedUsed, 2);
    assert.equal(ledger.sharedPerSeat["seeker"], 1);
    assert.equal(ledger.sharedPerSeat["writer"], 1);
    const capped = recordCall(ledger, caps, "jina", "seeker", "operational");
    assert.equal(capped.capped, true);
    assert.match(capped.disclosure, /discloses/);
    assert.equal(ledger.sharedUsed, 2);
  });

  it("BYOK tiers draw their own pools with separate per-seat attribution", () => {
    const ledger = createQuotaLedger();
    const caps = { byokCaps: { exa: 1 } };
    assert.equal(recordCall(ledger, caps, "exa", "seeker", "operational").capped, false);
    assert.equal(recordCall(ledger, caps, "exa", "seeker", "operational").capped, true);
    assert.equal(ledger.byokUsed["exa"], 1);
    assert.equal(ledger.byokPerSeat["seeker"], 1);
    assert.equal(ledger.sharedPerSeat["seeker"], undefined);
  });

  it("keyless reserves draw the reserve pool with spec-sourced defaults, never BYOK", () => {
    const ledger = createQuotaLedger();
    assert.equal(recordCall(ledger, {}, "tavily", "seeker", "operational").capped, false);
    assert.equal(ledger.reserveUsed["tavily"], 1);
    assert.equal(ledger.reservePerSeat["seeker"], 1);
    assert.equal(ledger.byokUsed["tavily"], undefined);
    const tight = createQuotaLedger();
    const tightCaps = { reserveCaps: { tavily: 1 } };
    assert.equal(recordCall(tight, tightCaps, "tavily", "seeker", "operational").capped, false);
    const capped = recordCall(tight, tightCaps, "tavily", "seeker", "operational");
    assert.equal(capped.capped, true);
    assert.match(capped.disclosure, /reserve pool exhausted/);
  });

  it("low-pool fires at the configured threshold and stays silent when absent", () => {
    const ledger = createQuotaLedger();
    const caps = { sharedPoolCap: 3, lowPoolThreshold: 1 };
    assert.equal(evaluateLowPool(ledger, caps).low, false);
    recordCall(ledger, caps, "markdown.new", "seeker", "operational");
    recordCall(ledger, caps, "jina", "seeker", "operational");
    const low = evaluateLowPool(ledger, caps);
    assert.equal(low.low, true);
    assert.match(low.disclosure, /remaining/);
    const absent = evaluateLowPool(createQuotaLedger(), { sharedPoolCap: 3 });
    assert.equal(absent.low, false);
    assert.match(absent.disclosure, /absence disclosed/);
  });

  it("probe calls budget separately: they never consume the operational budget", () => {
    const ledger = createQuotaLedger();
    const caps = { sharedPoolCap: 1, probeBudgetCap: 1 };
    assert.equal(recordCall(ledger, caps, "markdown.new", "seeker", "probe").capped, false);
    assert.equal(ledger.sharedUsed, 0);
    assert.equal(ledger.probeUsed, 1);
    assert.equal(recordCall(ledger, caps, "markdown.new", "seeker", "probe").capped, true);
    assert.equal(recordCall(ledger, caps, "markdown.new", "seeker", "operational").capped, false);
    assert.equal(ledger.sharedUsed, 1);
  });

  it("probe calls to unknown tiers park fail-closed, never record", () => {
    const ledger = createQuotaLedger();
    const refused = recordCall(ledger, {}, "no-such-tier", "seeker", "probe");
    assert.equal(refused.recorded, false);
    assert.equal(ledger.probeUsed, 0);
  });

  it("snapshot round-trips the full ledger state", () => {
    const ledger = createQuotaLedger();
    recordCall(ledger, { sharedPoolCap: 10 }, "markdown.new", "seeker", "operational");
    recordCall(ledger, { sharedPoolCap: 10 }, "context7", "writer", "probe");
    const snap = snapshotQuotaLedger(ledger);
    const fresh = createQuotaLedger();
    restoreQuotaLedger(fresh, snap);
    assert.deepEqual(fresh, ledger);
    fresh.sharedUsed = 999;
    assert.notEqual(snap.sharedUsed, 999);
  });
});

describe("TWO-GATE F10-WR-04: grant enables, key authenticates, revocation clears", () => {
  it("grant liveness: ungranted, revoked, and expired grants never open the chain", () => {
    const now = "2026-12-06T00:00:00.000Z";
    assert.equal(isByokGrantLive(undefined, now), false);
    assert.equal(isByokGrantLive({ granted: false }, now), false);
    assert.equal(isByokGrantLive({ granted: true }, now), true);
    assert.equal(isByokGrantLive({ granted: true, revoked: true }, now), false);
    assert.equal(isByokGrantLive({ granted: true, expiresAt: "2026-12-05T00:00:00.000Z" }, now), false);
    assert.equal(isByokGrantLive({ granted: true, expiresAt: "2026-12-07T00:00:00.000Z" }, now), true);
  });

  it("grant without a key: chain-eligible but the call fails auth", () => {
    assert.equal(isTierChainEligible("exa", { grants: { exa: { granted: true } } }), true);
    assert.throws(() => assertByokCallAuth("exa", { granted: true }, false), /fails auth/);
  });

  it("key without a grant: the tier stays disabled — the grant is the authority", () => {
    assert.equal(isTierChainEligible("exa", { grants: {} }), false);
    assert.throws(() => assertByokCallAuth("exa", { granted: false }, true), /stays disabled/);
    assert.equal(assertByokCallAuth("exa", { granted: true }, true), true);
  });

  it("revocation clears the grant: the tier drops from the chain", () => {
    const revoked = revokeByokGrant({ exa: { granted: true } }, "exa");
    assert.equal(isByokGrantLive(revoked["exa"]), false);
    assert.equal(isTierChainEligible("exa", { grants: revoked }), false);
  });

  it("the kernel never holds key values: the storage decision is recorded as env-held booleans", () => {
    assert.match(BYOK_STORAGE_DECISION, /env/);
    assert.match(BYOK_STORAGE_DECISION, /never key values/);
  });
});

describe("UNLOCKER + CAPTCHA F10-WR-04/08: disabled unlocker, degraded captcha mark", () => {
  it("the unlocker stays disabled: any auto-unlock attempt refuses", () => {
    assert.equal(CAPTCHA_UNLOCKER_ENABLED, false);
    assert.throws(() => requestAutoUnlock("markdown.new"), /DISABLED/);
  });

  it("captcha records suspected-degraded with a required verbatim outcome", () => {
    const failure = recordCaptcha("markdown.new", "403 captcha challenge");
    assert.equal(failure.status, "suspected-degraded:captcha");
    assert.equal(failure.action, "back-off-and-fall");
    assert.equal(failure.verbatim, "403 captcha challenge");
    assert.throws(() => recordCaptcha("markdown.new", "  "), /verbatim outcome required/);
    assert.match(CAPTCHA_DISCLOSURE, /WITHOUT the paid unlocker/);
  });
});

describe("BACKOFF F10-WR-08: exponential shape, config-data base/cap, documented minimal default", () => {
  it("documents the minimal default: base 1s, cap 30s as mechanism parameters", () => {
    assert.equal(BACKOFF_DEFAULT_BASE_MS, 1000);
    assert.equal(BACKOFF_DEFAULT_CAP_MS, 30000);
  });

  it("grows exponentially with full jitter pinned at draw 0.999", () => {
    const draw = () => 0.999;
    const d0 = computeBackoffDelayMs(0, undefined, draw);
    const d1 = computeBackoffDelayMs(1, undefined, draw);
    const d2 = computeBackoffDelayMs(2, undefined, draw);
    assert.equal(d0.defaultsApplied, true);
    assert.ok(d1.delayMs > d0.delayMs && d2.delayMs > d1.delayMs);
    assert.equal(d0.delayMs, Math.floor(0.999 * 1000));
    assert.equal(d1.delayMs, Math.floor(0.999 * 2000));
  });

  it("a half-configured backoff still discloses the default in force", () => {
    const half = computeBackoffDelayMs(0, { baseMs: 100 }, () => 0.5);
    assert.equal(half.baseMs, 100);
    assert.equal(half.capMs, 30000);
    assert.equal(half.defaultsApplied, true);
  });

  it("respects the cap and honors config-data base/cap", () => {
    const draw = () => 0.999;
    const capped = computeBackoffDelayMs(20, undefined, draw);
    assert.ok(capped.delayMs < 30000 && capped.delayMs >= 29900);
    const custom = computeBackoffDelayMs(0, { baseMs: 100, capMs: 500 }, draw);
    assert.equal(custom.defaultsApplied, false);
    assert.equal(custom.delayMs, Math.floor(0.999 * 100));
    assert.equal(custom.baseMs, 100);
    assert.equal(custom.capMs, 500);
  });

  it("refuses non-positive mechanism parameters and out-of-range draws", () => {
    assert.throws(() => computeBackoffDelayMs(0, { baseMs: 0 }, () => 0.5), /positive/);
    assert.throws(() => computeBackoffDelayMs(0, undefined, () => 1), /\[0, 1\)/);
  });
});

describe("SHIP GATE F10-WR-11: agplReviewSigned wiring, testing unaffected", () => {
  it("refuses shipment while the review is unsigned; the flag defaults false", () => {
    assert.equal(AGPL_REVIEW_SIGNED_DEFAULT, false);
    assert.equal(resolveShipGate({ sharedArtifact: true }), false);
    assert.equal(resolveShipGate({ sharedArtifact: true, agplReviewSigned: false }), false);
    assert.equal(resolveShipGate({ sharedArtifact: true, agplReviewSigned: true }), true);
  });

  it("non-shared artifacts and internal pinned testing proceed regardless", () => {
    assert.equal(resolveShipGate({ sharedArtifact: false }), true);
    assert.equal(internalTestingProceeds(), true);
  });
});
