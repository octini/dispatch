// Phase-3 battery: the real retrieval path (Exa remote-MCP primary + donsetch lane).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: retrieval) +
// PLAN section 10 item 4 (SETTLED retrieval stack) + F10-WR-01 … F10-WR-14
// + EVIDENCE.md E45/E46 + G8. Pi-era src/ is untouched. No live network
// calls: the Exa MCP surface is config-only; live proof is the Phase-2 pilot.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DONSETCH_RUNNER,
  EXA_MCP_SERVER,
  LIST_SNIPPET_MAX,
  SEARCH_CHAIN,
  assertNoBashWeb,
  assertReadOnly,
  assertRemoteNoKeyConfig,
  assertWriterLookup,
  boundSnippet,
  buildDonsetchInvocation,
  exaMcpServersEntry,
  guardProductionSeam,
  isApprovedLookup,
  nextTier,
  recordDegraded,
  recordDivergence,
  recordFailure,
  resolveExhaustion,
  resolvePaidRoute,
  seatRetrievalAccess,
  shipAllowed,
  stampEvidence,
} from "../v2/retrieval.js";

describe("EXA E46: mcp.servers.exa remote config surface, zero-paid primary", () => {
  it("entry is keyed exa with type remote and the no-key https URL", () => {
    const entry = exaMcpServersEntry();
    assert.equal(entry.servers["exa"], EXA_MCP_SERVER);
    assert.equal(EXA_MCP_SERVER.type, "remote");
    assert.equal(EXA_MCP_SERVER.url, "https://mcp.exa.ai/mcp");
  });

  it("the shipped entry passes the remote no-key check", () => {
    assert.doesNotThrow(() => assertRemoteNoKeyConfig("exa", EXA_MCP_SERVER));
  });

  it("non-remote type is refused", () => {
    assert.throws(() => assertRemoteNoKeyConfig("exa", { type: "local", url: "https://mcp.exa.ai/mcp" }), /type must be "remote"/);
  });

  it("non-https url is refused", () => {
    assert.throws(() => assertRemoteNoKeyConfig("exa", { type: "remote", url: "http://mcp.exa.ai/mcp" }), /must be https/);
  });

  it("any key field on the zero-paid surface is refused", () => {
    assert.throws(
      () => assertRemoteNoKeyConfig("exa", { type: "remote", url: "https://mcp.exa.ai/mcp", apiKey: "x" }),
      /carries no key/,
    );
  });
});

describe("DONSETCH F10-WR-02: subprocess form, frozen runner, guarded seam", () => {
  it("runner descriptor is frozen subprocess-only", () => {
    assert.ok(Object.isFrozen(DONSETCH_RUNNER));
    assert.equal(DONSETCH_RUNNER.form, "subprocess");
  });

  it("crawl/PDF lanes build frozen subprocess argv", () => {
    for (const lane of ["fetch", "crawl", "pdf"] as const) {
      const invocation = buildDonsetchInvocation(lane, "https://example.com/doc");
      assert.equal(invocation.form, "subprocess");
      assert.equal(invocation.runner, "donsetch");
      assert.ok(Object.isFrozen(invocation.argv));
      assert.deepEqual([...invocation.argv], ["donsetch", lane, "https://example.com/doc"]);
    }
  });

  it("empty target is refused before any spawn", () => {
    assert.throws(() => buildDonsetchInvocation("crawl", "  "), /empty target/);
  });

  it("library-link form is refused at the production seam", () => {
    assert.doesNotThrow(() => guardProductionSeam({ form: "subprocess" }));
    assert.throws(() => guardProductionSeam({ form: "library" }), /separate-process-only/);
  });
});

describe("SEATS F10-WR-03: seeker full, writer scoped, dispatcher/expert list-only", () => {
  it("seeker holds full retrieval", () => {
    for (const op of ["search", "fetch", "docs", "list"] as const) {
      assert.equal(seatRetrievalAccess("seeker", op), "allow");
    }
  });

  it("writer holds docs-direct plus approved lookups", () => {
    assert.equal(seatRetrievalAccess("writer", "docs"), "allow");
    assert.equal(seatRetrievalAccess("writer", "list"), "allow");
    assert.equal(seatRetrievalAccess("writer", "search"), "approved-only");
    assert.equal(seatRetrievalAccess("writer", "fetch"), "approved-only");
  });

  it("dispatcher and expert are list-only", () => {
    for (const seat of ["dispatcher", "expert"] as const) {
      assert.equal(seatRetrievalAccess(seat, "list"), "allow");
      assert.equal(seatRetrievalAccess(seat, "search"), "deny");
      assert.equal(seatRetrievalAccess(seat, "fetch"), "deny");
      assert.equal(seatRetrievalAccess(seat, "docs"), "deny");
    }
  });

  it("writer lookups admit exactly the two bounded sources", () => {
    assert.equal(isApprovedLookup({ namedInEnvelope: true, onStandingAllowlist: false }), true);
    assert.equal(isApprovedLookup({ namedInEnvelope: false, onStandingAllowlist: true }), true);
    assert.equal(isApprovedLookup({ namedInEnvelope: false, onStandingAllowlist: false }), false);
    assert.throws(
      () => assertWriterLookup({ namedInEnvelope: false, onStandingAllowlist: false }),
      /neither named in the envelope nor on the standing allowlist/,
    );
  });

  it("no seat retrieves via bash", () => {
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      assert.throws(() => assertNoBashWeb(seat), /no seat retrieves via bash/);
    }
  });

  it("list-only snippets truncate at the disclosed 280-char bound", () => {
    assert.equal(LIST_SNIPPET_MAX, 280);
    const over = "s".repeat(300);
    const bounded = boundSnippet(over);
    assert.equal(bounded.text.length, 280);
    assert.equal(bounded.bound, 280);
    assert.equal(bounded.truncated, true);
    const under = boundSnippet("short");
    assert.deepEqual([under.text, under.truncated], ["short", false]);
  });
});

describe("STAMPS F10-WR-09: url + time + sha256 + length on every result", () => {
  it("stamp carries the full binding with a known sha256 vector", () => {
    const stamp = stampEvidence({ url: "https://example.com/a", retrievedAt: "2026-10-14T00:00:00Z", content: "abc" });
    assert.equal(stamp.url, "https://example.com/a");
    assert.equal(stamp.retrievedAt, "2026-10-14T00:00:00Z");
    assert.equal(stamp.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(stamp.length, 3);
  });

  it("missing url is refused, never stamped", () => {
    assert.throws(() => stampEvidence({ url: "  ", retrievedAt: "t", content: "x" }), /missing source URL/);
  });

  it("divergent tier content records both, flagged, never a silent winner", () => {
    const first = stampEvidence({ url: "https://a.example/", retrievedAt: "t", content: "one" });
    const second = stampEvidence({ url: "https://b.example/", retrievedAt: "t", content: "two" });
    const divergent = recordDivergence(first, second);
    assert.equal(divergent.flagged, true);
    assert.deepEqual(divergent.records, [first, second]);
  });
});

describe("CHAIN F10-WR-06/07/08: verbatim failures, down-chain fall, disclosed exhaustion", () => {
  it("exa falls to the named parallel fallback, then exhausts", () => {
    assert.deepEqual([...SEARCH_CHAIN], ["exa-mcp", "parallel-fallback"]);
    assert.equal(nextTier(SEARCH_CHAIN, "exa-mcp"), "parallel-fallback");
    assert.equal(nextTier(SEARCH_CHAIN, "parallel-fallback"), null);
    assert.equal(nextTier(SEARCH_CHAIN, "unknown-tier"), null);
  });

  it("429 records verbatim with back-off-and-fall; degraded content never stamps clean", () => {
    assert.deepEqual(recordFailure("exa-mcp", "429"), {
      tier: "exa-mcp",
      status: "429",
      action: "back-off-and-fall",
    });
    assert.equal(recordDegraded("exa-mcp", "paywall-stub").status, "suspected-degraded:paywall-stub");
    assert.throws(() => recordFailure("exa-mcp", "  "), /must be verbatim/);
  });

  it("non-critical exhaustion proceeds disclosed; critical and uncovered stop the branch", () => {
    assert.equal(resolveExhaustion("non-critical").outcome, "proceed-disclosed");
    assert.equal(resolveExhaustion("critical").outcome, "stop-branch");
    const uncovered = resolveExhaustion("uncovered");
    assert.equal(uncovered.outcome, "stop-branch");
    assert.match(uncovered.disclosure, /fail-closed/);
  });
});

describe("GATES F10-WR-04/10/11: zero-paid, read-only, AGPL ship gate", () => {
  it("paid route stays off without explicit authorization", () => {
    assert.equal(resolvePaidRoute({ explicitAuthorization: false }), "off");
    assert.equal(resolvePaidRoute({ explicitAuthorization: true }), "explicitly-authorized");
  });

  it("reads pass; posts and submissions block", () => {
    for (const method of ["GET", "HEAD", "read"]) {
      assert.doesNotThrow(() => assertReadOnly(method));
    }
    assert.throws(() => assertReadOnly("POST"), /read-only/);
    assert.throws(() => assertReadOnly("form-submit"), /read-only/);
  });

  it("shared builds gate on the user-signed review; local fixtures proceed", () => {
    assert.equal(shipAllowed({ sharedArtifact: false, userSignedReview: false }), true);
    assert.equal(shipAllowed({ sharedArtifact: true, userSignedReview: false }), false);
    assert.equal(shipAllowed({ sharedArtifact: true, userSignedReview: true }), true);
  });
});
