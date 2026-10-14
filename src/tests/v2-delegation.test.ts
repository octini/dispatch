// Phase-3 battery: real delegation path (envelope + registry gates).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: real
// delegation) + F5-DS-01 … F5-DS-08 + F1Q13 (envelope) + F5Q1–F5Q5.
// Pi-era src/ is untouched; the port is additive.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DelegationRegistry,
  validateEnvelope,
  type DelegationEnvelope,
  type ResumeCheck,
  type ResumeContext,
  type RolloverCheckpoint,
  type SessionIdentity,
} from "../v2/delegation.js";

const IDENTITY: SessionIdentity = {
  model: "m",
  variant: "v",
  preset: "p",
  seatConfig: "writer",
  tools: "t",
  hostVersion: "h",
};

const CTX: ResumeContext = {
  promptFingerprint: "prompt-fp-1",
  workspace: "/work/proj",
  permissionEpoch: "epoch-1",
};

const CHECK: ResumeCheck = {
  identity: IDENTITY,
  specRevision: "rev-1",
  ...CTX,
  authorityValid: true,
  underBudget: true,
};

function envelope(overrides: Partial<DelegationEnvelope> = {}): DelegationEnvelope {
  return {
    delegationId: "del-1",
    lineageId: "lin-1",
    taskId: "task-1",
    seat: "writer",
    issuedBy: "dispatcher",
    taskContent: "do the thing",
    requirements: ["r1"],
    prohibitions: ["p1"],
    artifacts: [],
    omissions: [],
    specRevision: "rev-1",
    returnContract: "report back",
    issuedAt: new Date().toISOString(),
    ...overrides,
  };
}

function checkpoint(): RolloverCheckpoint {
  return {
    assignment: "finish the thing",
    userInstructions: [{ text: "keep scope", provenance: "user:2026-10-14" }],
    artifacts: ["a.txt"],
    findings: ["f1"],
    openQuestions: ["q1"],
    remainingBudgets: { crash: 2 },
  };
}

describe("Phase-3 ENVELOPE: dispatcher-issued, complete, revision-bound", () => {
  it("valid envelope passes with no errors", () => {
    assert.deepEqual(validateEnvelope(envelope()), []);
  });

  it("non-dispatcher issuer fails with ENV-NOT-DISPATCHER", () => {
    const env = { ...envelope(), issuedBy: "writer" } as unknown as DelegationEnvelope;
    assert.ok(validateEnvelope(env).includes("ENV-NOT-DISPATCHER"));
  });

  it("missing identity fails with ENV-NO-IDENTITY", () => {
    assert.ok(validateEnvelope(envelope({ taskId: "" })).includes("ENV-NO-IDENTITY"));
  });

  it("empty task content fails with ENV-NO-TASK", () => {
    assert.ok(validateEnvelope(envelope({ taskContent: "" })).includes("ENV-NO-TASK"));
  });

  it("missing return contract or revision fails", () => {
    assert.ok(validateEnvelope(envelope({ returnContract: "" })).includes("ENV-NO-RETURN"));
    assert.ok(validateEnvelope(envelope({ specRevision: "" })).includes("ENV-NO-REVISION"));
  });
});

describe("Phase-3 RESUME: the full F5-DS-01 bar or park", () => {
  function registered(): DelegationRegistry {
    const registry = new DelegationRegistry();
    assert.equal(registry.register("ses-1", envelope(), IDENTITY, CTX).registered, true);
    registry.recordProgress("ses-1");
    return registry;
  }

  it("full bar resumes with DELEG-RESUME-OK", () => {
    assert.deepEqual(registered().canResume("ses-1", CHECK), {
      resumable: true,
      reason: "DELEG-RESUME-OK",
    });
  });

  it("unknown session parks on DELEG-NO-RECORD, never throws", () => {
    const verdict = registered().canResume("ses-missing", CHECK);
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-NO-RECORD");
  });

  it("session without recorded progress parks on DELEG-NO-PROGRESS", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    assert.equal(registry.canResume("ses-1", CHECK).reason, "DELEG-NO-PROGRESS");
  });

  it("changed model identity parks on DELEG-IDENTITY-MISMATCH", () => {
    const registry = registered();
    const verdict = registry.canResume("ses-1", {
      ...CHECK,
      identity: { ...IDENTITY, model: "other" },
    });
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-IDENTITY-MISMATCH");
  });

  it("revoked authority or blown budget parks, never resumes", () => {
    const registry = registered();
    assert.equal(
      registry.canResume("ses-1", { ...CHECK, authorityValid: false }).reason,
      "DELEG-AUTHORITY-REVOKED",
    );
    assert.equal(
      registry.canResume("ses-1", { ...CHECK, underBudget: false }).reason,
      "DELEG-BUDGET-EXCEEDED",
    );
  });

  it("duplicate registration refuses with DELEG-DUPLICATE", () => {
    const registry = registered();
    const r = registry.register("ses-1", envelope(), IDENTITY, CTX);
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-DUPLICATE");
  });

  it("invalid envelope refuses with DELEG-BAD-ENVELOPE", () => {
    const registry = new DelegationRegistry();
    const r = registry.register("ses-9", envelope({ taskContent: "" }), IDENTITY, CTX);
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-BAD-ENVELOPE");
  });
});

describe("Phase-3 TERMINAL: completed and cancelled sessions never reused", () => {
  it("completed session parks on DELEG-TERMINAL", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    registry.recordProgress("ses-1");
    registry.complete("ses-1");
    assert.equal(registry.canResume("ses-1", CHECK).reason, "DELEG-TERMINAL");
  });

  it("cancelled task parks affected branch while independent work continues", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope({ taskId: "task-1" }), IDENTITY, CTX);
    registry.recordProgress("ses-1");
    registry.register("ses-2", envelope({ taskId: "task-2", delegationId: "del-2" }), IDENTITY, CTX);
    registry.recordProgress("ses-2");
    assert.deepEqual(registry.cancelTask("task-1"), ["ses-1"]);
    assert.equal(registry.canResume("ses-1", CHECK).reason, "DELEG-TERMINAL");
    assert.equal(registry.canResume("ses-2", CHECK).reason, "DELEG-RESUME-OK");
  });
});

describe("Phase-3 CRASH: two automatic attempts per task, never reset", () => {
  it("first two attempts allowed, third refused", () => {
    const registry = new DelegationRegistry();
    assert.deepEqual(registry.noteCrash("task-1"), {
      allowed: true,
      attempt: 1,
      reason: "CRASH-BUDGET-OK",
    });
    assert.equal(registry.noteCrash("task-1").allowed, true);
    assert.deepEqual(registry.noteCrash("task-1"), {
      allowed: false,
      attempt: 3,
      reason: "CRASH-BUDGET-EXHAUSTED",
    });
  });

  it("budgets are per task, not shared", () => {
    const registry = new DelegationRegistry();
    registry.noteCrash("task-1");
    registry.noteCrash("task-1");
    assert.equal(registry.noteCrash("task-2").allowed, true);
  });
});

describe("Phase-3 ROLLOVER: outgoing stops first, budgets persist", () => {
  it("rollover stops outgoing, admits replacement on the same lineage", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    registry.recordProgress("ses-1");
    registry.noteCrash("task-1");
    const r = registry.rollover("ses-1", "ses-2", IDENTITY, checkpoint());
    assert.equal(r.rolled, true);
    assert.equal(r.reason, "DELEG-ROLLED");
    assert.equal(registry.canResume("ses-1", CHECK).reason, "DELEG-TERMINAL");
    // Replacement starts fresh: no recorded progress yet, so it parks.
    assert.equal(registry.canResume("ses-2", CHECK).reason, "DELEG-NO-PROGRESS");
    // Crash budget persisted across the handover, not reset.
    assert.equal(registry.noteCrash("task-1").allowed, true);
    assert.equal(registry.noteCrash("task-1").allowed, false);
  });

  it("rollover of a terminal session refuses", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    registry.complete("ses-1");
    const r = registry.rollover("ses-1", "ses-2", IDENTITY, checkpoint());
    assert.equal(r.rolled, false);
    assert.equal(r.reason, "DELEG-TERMINAL");
  });

  it("checkpoint carries no transcript field by construction", () => {
    assert.equal("transcript" in checkpoint(), false);
  });
});

describe("Phase-3 PERSISTENCE: states and budgets round-trip", () => {
  it("cancelled state and crash counts survive restore", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    registry.recordProgress("ses-1");
    registry.cancelTask("task-1");
    registry.noteCrash("task-1");
    registry.noteCrash("task-1");
    const restored = new DelegationRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.equal(restored.canResume("ses-1", CHECK).reason, "DELEG-TERMINAL");
    assert.equal(restored.noteCrash("task-1").allowed, false);
  });

  it("negative crash count refuses restore (replay-forever denied)", () => {
    const registry = new DelegationRegistry();
    assert.throws(() =>
      registry.restore({ version: 1, sessions: [], crashAttempts: { "task-1": -1 } }),
    );
    assert.throws(() =>
      registry.restore({ version: 1, sessions: [], crashAttempts: { "task-1": 1.5 } }),
    );
  });

  it("unsupported snapshot version refuses restore", () => {
    const registry = new DelegationRegistry();
    assert.throws(() => registry.restore({ version: 99 as 1, sessions: [], crashAttempts: {} }));
  });
});

describe("Phase-3 RESUME-BINDING: spec, prompt, workspace, permission epoch", () => {
  function bound(): DelegationRegistry {
    const registry = new DelegationRegistry();
    assert.equal(registry.register("ses-1", envelope(), IDENTITY, CTX).registered, true);
    registry.recordProgress("ses-1");
    return registry;
  }

  it("spec revision drift parks on DELEG-SPEC-MISMATCH", () => {
    const verdict = bound().canResume("ses-1", { ...CHECK, specRevision: "rev-2" });
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-SPEC-MISMATCH");
  });

  it("prompt fingerprint drift parks on DELEG-PROMPT-MISMATCH", () => {
    const verdict = bound().canResume("ses-1", { ...CHECK, promptFingerprint: "prompt-fp-2" });
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-PROMPT-MISMATCH");
  });

  it("workspace change parks on DELEG-WORKSPACE-MISMATCH", () => {
    const verdict = bound().canResume("ses-1", { ...CHECK, workspace: "/work/other" });
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-WORKSPACE-MISMATCH");
  });

  it("permission epoch change parks on DELEG-PERMISSION-MISMATCH", () => {
    const verdict = bound().canResume("ses-1", { ...CHECK, permissionEpoch: "epoch-2" });
    assert.equal(verdict.resumable, false);
    assert.equal(verdict.reason, "DELEG-PERMISSION-MISMATCH");
  });

  it("empty resume context refuses registration", () => {
    const registry = new DelegationRegistry();
    const r = registry.register("ses-1", envelope(), IDENTITY, {
      promptFingerprint: "",
      workspace: "/work/proj",
      permissionEpoch: "epoch-1",
    });
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-BAD-ENVELOPE");
  });

  it("binding survives snapshot restore; malformed snapshot throws", () => {
    const registry = bound();
    const restored = new DelegationRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.deepEqual(restored.canResume("ses-1", CHECK), {
      resumable: true,
      reason: "DELEG-RESUME-OK",
    });
    assert.equal(
      restored.canResume("ses-1", { ...CHECK, permissionEpoch: "epoch-2" }).reason,
      "DELEG-PERMISSION-MISMATCH",
    );
    const broken = new DelegationRegistry();
    const snapshot = registry.snapshot();
    assert.throws(() =>
      broken.restore({
        version: 1,
        sessions: [{ ...snapshot.sessions[0], resumeContext: undefined }] as never,
        crashAttempts: {},
      }),
    );
  });
});
