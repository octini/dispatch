// Phase-3 battery: real Beads path (typed mutations + reconcile gates).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real Beads)
// + F4-BI-01 … F4-BI-12 + F4Q1–F4Q6. Pi-era src/ is untouched.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BeadOperationLedger,
  adjudicateOwnership,
  authorizeCompletionDeclaration,
  authorizeMutation,
  reconcileUncertain,
  validateScheduling,
} from "../v2/beads.js";

describe("Phase-3 SEAT: dispatcher-only typed mutations", () => {
  it("dispatcher create passes with BEADS-MUTATION-OK", () => {
    assert.deepEqual(
      authorizeMutation({ mutation: "create", seat: "dispatcher", issueKind: "planning", tracker: "reachable" }),
      { allowed: true, reason: "BEADS-MUTATION-OK" },
    );
  });

  it("writer, seeker, and expert mutations deny with BEADS-MUTATION-DENIED", () => {
    for (const seat of ["writer", "seeker", "expert"] as const) {
      assert.deepEqual(authorizeMutation({ mutation: "claim", seat, tracker: "reachable" }), {
        allowed: false,
        reason: "BEADS-MUTATION-DENIED",
      });
    }
  });

  it("specialist reads are out of scope: close by a specialist still denies", () => {
    assert.equal(
      authorizeMutation({ mutation: "close", seat: "writer", tracker: "reachable" }).reason,
      "BEADS-MUTATION-DENIED",
    );
  });
});

describe("Phase-3 CREATION: pre-approval boundary never authorizes execution", () => {
  it("planning, research, decision, and proposed-implementation create without approval", () => {
    for (const issueKind of ["planning", "research", "decision", "proposed-implementation"] as const) {
      assert.equal(
        authorizeMutation({ mutation: "create", seat: "dispatcher", issueKind, tracker: "reachable" }).allowed,
        true,
      );
    }
  });

  it("implementation create without approval blocks on BEADS-NEEDS-APPROVAL", () => {
    assert.deepEqual(
      authorizeMutation({
        mutation: "create",
        seat: "dispatcher",
        issueKind: "implementation",
        tracker: "reachable",
      }),
      { allowed: false, reason: "BEADS-NEEDS-APPROVAL" },
    );
  });

  it("implementation create with F3 approval passes", () => {
    assert.deepEqual(
      authorizeMutation({
        mutation: "create",
        seat: "dispatcher",
        issueKind: "implementation",
        approvalHeld: true,
        tracker: "reachable",
      }),
      { allowed: true, reason: "BEADS-MUTATION-OK" },
    );
  });
});

describe("Phase-3 OUTAGE: no new claims, mutations, or completions", () => {
  it("claim, close, and dep during outage park on BEADS-OUTAGE-PARK", () => {
    for (const mutation of ["claim", "close", "dep"] as const) {
      assert.deepEqual(authorizeMutation({ mutation, seat: "dispatcher", tracker: "outage" }), {
        allowed: false,
        reason: "BEADS-OUTAGE-PARK",
      });
    }
  });

  it("outage gate precedes the creation boundary", () => {
    assert.equal(
      authorizeMutation({ mutation: "create", seat: "dispatcher", issueKind: "planning", tracker: "outage" })
        .reason,
      "BEADS-OUTAGE-PARK",
    );
  });

  it("seat gate precedes the outage gate", () => {
    assert.equal(
      authorizeMutation({ mutation: "claim", seat: "writer", tracker: "outage" }).reason,
      "BEADS-MUTATION-DENIED",
    );
  });
});

describe("Phase-3 RECONCILE: uncertain outcomes reconcile before retry", () => {
  it("confirmed success reconciles without replay, never retried", () => {
    assert.deepEqual(reconcileUncertain("confirmed-success"), {
      retry: "never",
      reason: "BEADS-RECONCILED-NO-REPLAY",
    });
  });

  it("confirmed nonexecution may retry", () => {
    assert.deepEqual(reconcileUncertain("confirmed-nonexecution"), {
      retry: "allowed",
      reason: "BEADS-MAY-RETRY",
    });
  });

  it("remaining ambiguity parks: no blind replay", () => {
    assert.deepEqual(reconcileUncertain("ambiguous"), {
      retry: "parked",
      reason: "BEADS-PARK-AMBIGUOUS",
    });
  });
});

describe("Phase-3 OWNERSHIP: distinct from the assignee, park on doubt", () => {
  it("verified same-run recovery proceeds", () => {
    assert.deepEqual(adjudicateOwnership("verified-same-run"), {
      allowed: true,
      reason: "BEADS-RECOVERY-OK",
    });
  });

  it("idleness, username match, and ambiguity all park", () => {
    for (const basis of ["idleness", "username-match", "ambiguous"] as const) {
      assert.deepEqual(adjudicateOwnership(basis), {
        allowed: false,
        reason: "BEADS-PARK-OWNERSHIP",
      });
    }
  });
});

describe("Phase-3 SCHEDULING: edges validate before dispatch", () => {
  it("clean edges schedule with BEADS-SCHEDULE-OK", () => {
    assert.deepEqual(validateScheduling("task-1", ["task-0"], false), {
      schedulable: true,
      reason: "BEADS-SCHEDULE-OK",
    });
  });

  it("self-cycle parks on BEADS-PARK-CYCLE", () => {
    assert.deepEqual(validateScheduling("task-1", ["task-1"], false), {
      schedulable: false,
      reason: "BEADS-PARK-CYCLE",
    });
  });

  it("contradictory ownership parks on BEADS-PARK-EDGE", () => {
    assert.deepEqual(validateScheduling("task-1", [], true), {
      schedulable: false,
      reason: "BEADS-PARK-EDGE",
    });
  });
});

describe("Phase-3 COMPLETION: manual close never equals verified completion", () => {
  it("full evidence declares with BEADS-COMPLETION-OK", () => {
    assert.deepEqual(
      authorizeCompletionDeclaration({
        requiredChecksPassed: true,
        coveringReviewHeld: true,
        approvalValid: true,
        manualCloseOnly: false,
      }),
      { allowed: true, reason: "BEADS-COMPLETION-OK" },
    );
  });

  it("manual close alone never declares", () => {
    assert.deepEqual(
      authorizeCompletionDeclaration({
        requiredChecksPassed: true,
        coveringReviewHeld: true,
        approvalValid: true,
        manualCloseOnly: true,
      }),
      { allowed: false, reason: "BEADS-MANUAL-CLOSE-NOT-PROOF" },
    );
  });

  it("missing checks, review, or approval blocks declaration", () => {
    const full = {
      requiredChecksPassed: true,
      coveringReviewHeld: true,
      approvalValid: true,
      manualCloseOnly: false,
    };
    for (const ev of [
      { ...full, requiredChecksPassed: false },
      { ...full, coveringReviewHeld: false },
      { ...full, approvalValid: false },
    ]) {
      assert.deepEqual(authorizeCompletionDeclaration(ev), {
        allowed: false,
        reason: "BEADS-COMPLETION-BLOCKED",
      });
    }
  });
});

describe("Phase-3 LEDGER: operation identity plus live evidence", () => {
  it("begin records; duplicate begin refuses without overwriting", () => {
    const ledger = new BeadOperationLedger();
    assert.deepEqual(ledger.begin("op-1"), { recorded: true, reason: "BEADS-OP-RECORDED" });
    assert.deepEqual(ledger.begin("op-1"), { recorded: false, reason: "BEADS-OP-DUPLICATE" });
  });

  it("confirm on unknown operation parks on BEADS-NO-RECORD", () => {
    assert.deepEqual(new BeadOperationLedger().confirm("op-missing", "ambiguous"), {
      retry: "parked",
      reason: "BEADS-NO-RECORD",
    });
  });

  it("outcomes round-trip through snapshot and restore", () => {
    const ledger = new BeadOperationLedger();
    ledger.begin("op-1");
    assert.equal(ledger.confirm("op-1", "confirmed-success").reason, "BEADS-RECONCILED-NO-REPLAY");
    const restored = new BeadOperationLedger();
    restored.restore(JSON.parse(JSON.stringify(ledger.snapshot())));
    assert.deepEqual(restored.begin("op-1"), { recorded: false, reason: "BEADS-OP-DUPLICATE" });
  });

  it("unsupported snapshot version refuses restore", () => {
    assert.throws(() => new BeadOperationLedger().restore({ version: 99 as 1, operations: {} }));
  });
});
