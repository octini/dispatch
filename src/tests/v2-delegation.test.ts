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
import { SddRegistry } from "../v2/sdd.js";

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

describe("dispatch-xym INTENT: pending registration plus parent/child links", () => {
  function pending(): { registry: DelegationRegistry; env: DelegationEnvelope } {
    const registry = new DelegationRegistry();
    const env = envelope();
    assert.equal(registry.registerIntent(env, "parent-1").registered, true);
    return { registry, env };
  }

  it("stores a pending intent keyed by delegationId with parent, seat, envelope", () => {
    const { registry } = pending();
    assert.deepEqual(registry.getIntent("del-1")?.state, "pending");
    assert.equal(registry.getIntent("del-1")?.parentSessionID, "parent-1");
    assert.equal(registry.getIntent("del-1")?.seat, "writer");
    assert.equal(registry.getIntent("del-1")?.rounds, 0);
    assert.equal(registry.getIntent("del-1")?.childSessionID, undefined);
  });

  it("invalid envelope refuses with DELEG-BAD-ENVELOPE and stores nothing", () => {
    const registry = new DelegationRegistry();
    const r = registry.registerIntent(envelope({ taskContent: "" }), "parent-1");
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-BAD-ENVELOPE");
    assert.equal(registry.getIntent("del-1"), undefined);
  });

  it("duplicate delegation id refuses with DELEG-DUPLICATE", () => {
    const { registry, env } = pending();
    const r = registry.registerIntent(env, "parent-1");
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-DUPLICATE");
  });

  it("parent links set-if-unset, confirm when known, keep on mismatch", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope());
    assert.deepEqual(registry.linkParent("del-1", "parent-1"), {
      linked: true,
      reason: "DELEG-PARENT-LINKED",
    });
    assert.deepEqual(registry.linkParent("del-1", "parent-1"), {
      linked: true,
      reason: "DELEG-PARENT-KNOWN",
    });
    assert.deepEqual(registry.linkParent("del-1", "parent-2"), {
      linked: false,
      reason: "DELEG-PARENT-MISMATCH",
    });
    assert.equal(registry.getIntent("del-1")?.parentSessionID, "parent-1");
    assert.deepEqual(registry.linkParent("missing", "parent-1"), {
      linked: false,
      reason: "DELEG-NO-RECORD",
    });
  });

  it("child link activates the intent; unknown child resolves nothing", () => {
    const { registry } = pending();
    assert.deepEqual(registry.linkChild("del-1", "child-1"), {
      linked: true,
      reason: "DELEG-CHILD-LINKED",
    });
    assert.equal(registry.getIntent("del-1")?.state, "active");
    assert.equal(registry.getIntentByChild("child-1")?.delegationId, "del-1");
    assert.equal(registry.getIntentByChild("nope"), undefined);
    assert.deepEqual(registry.linkChild("del-1", "child-1"), {
      linked: true,
      reason: "DELEG-CHILD-KNOWN",
    });
    assert.deepEqual(registry.linkChild("del-1", "child-2"), {
      linked: false,
      reason: "DELEG-CHILD-MISMATCH",
    });
    assert.deepEqual(registry.linkChild("missing", "child-1"), {
      linked: false,
      reason: "DELEG-NO-RECORD",
    });
  });

  it("finds the oldest pending intent for a parent plus seat", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope({ delegationId: "del-1", seat: "writer" }), "parent-1");
    registry.registerIntent(envelope({ delegationId: "del-2", seat: "writer" }), "parent-1");
    registry.registerIntent(envelope({ delegationId: "del-3", seat: "seeker" }), "parent-1");
    assert.equal(registry.findOldestPending("parent-1", "writer")?.delegationId, "del-1");
    registry.linkChild("del-1", "child-1");
    assert.equal(registry.findOldestPending("parent-1", "writer")?.delegationId, "del-2");
    assert.equal(registry.findOldestPending("parent-1", "seeker")?.delegationId, "del-3");
    assert.equal(registry.findOldestPending("parent-9", "writer"), undefined);
  });
});

describe("dispatch-xym INTENT: explicit completion checkpoint", () => {
  function registrable(): DelegationRegistry {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    return registry;
  }

  it("pending intent completes explicitly", () => {
    const registry = registrable();
    assert.deepEqual(registry.completeIntent("del-1"), {
      completed: true,
      reason: "DELEG-COMPLETED",
    });
    assert.equal(registry.getIntent("del-1")?.state, "completed");
  });

  it("active intent completes explicitly after rounds", () => {
    const registry = registrable();
    registry.linkChild("del-1", "child-1");
    registry.recordRound("del-1");
    assert.deepEqual(registry.completeIntent("del-1"), {
      completed: true,
      reason: "DELEG-COMPLETED",
    });
    assert.equal(registry.getIntent("del-1")?.state, "completed");
  });

  it("unknown and terminal intents refuse explicit completion", () => {
    const registry = registrable();
    assert.deepEqual(registry.completeIntent("missing"), {
      completed: false,
      reason: "DELEG-NO-RECORD",
    });
    registry.completeIntent("del-1");
    assert.deepEqual(registry.completeIntent("del-1"), {
      completed: false,
      reason: "DELEG-TERMINAL",
    });
  });

  it("advisory outcome notes without transitioning state", () => {
    const registry = registrable();
    registry.linkChild("del-1", "child-1");
    assert.deepEqual(registry.noteOutcomeByChild("child-1", "succeeded"), {
      noted: true,
      reason: "DELEG-OUTCOME-NOTED",
    });
    assert.equal(registry.getIntent("del-1")?.lastOutcome, "succeeded");
    assert.equal(registry.getIntent("del-1")?.state, "active");
    assert.deepEqual(registry.noteOutcomeByChild("missing", "succeeded"), {
      noted: false,
      reason: "DELEG-NO-RECORD",
    });
  });

  it("advisory outcome survives snapshot restore", () => {
    const registry = registrable();
    registry.linkChild("del-1", "child-1");
    registry.noteOutcomeByChild("child-1", "failed");
    const restored = new DelegationRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.equal(restored.getIntent("del-1")?.lastOutcome, "failed");
    assert.equal(restored.getIntentByChild("child-1")?.state, "active");
    assert.throws(() =>
      restored.restore({
        version: 1,
        sessions: [],
        crashAttempts: {},
        intents: [{ delegationId: "del-1", lastOutcome: "bogus", state: "active", rounds: 0 }],
      } as never),
    );
  });
});

describe("dispatch-xym INTENT: rounds, terminal states, crash mapping", () => {
  function active(): DelegationRegistry {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    registry.linkChild("del-1", "child-1");
    return registry;
  }

  it("repeated idle records rounds only, never completes", () => {
    const registry = active();
    assert.deepEqual(registry.recordRound("del-1"), { recorded: true, reason: "DELEG-ROUND" });
    assert.deepEqual(registry.recordRoundByChild("child-1"), {
      recorded: true,
      reason: "DELEG-ROUND",
    });
    assert.equal(registry.getIntent("del-1")?.rounds, 2);
    assert.equal(registry.getIntent("del-1")?.state, "active");
  });

  it("rounds refuse before activation and after terminal states", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope(), "parent-1");
    assert.deepEqual(registry.recordRound("del-1"), {
      recorded: false,
      reason: "DELEG-NOT-ACTIVE",
    });
    assert.deepEqual(registry.recordRound("missing"), {
      recorded: false,
      reason: "DELEG-NO-RECORD",
    });
    assert.deepEqual(registry.recordRoundByChild("missing"), {
      recorded: false,
      reason: "DELEG-NO-RECORD",
    });
  });

  it("success completes; failure and interrupt crash; cancel cancels", () => {
    const done = active();
    assert.deepEqual(done.completeByChild("child-1"), {
      completed: true,
      reason: "DELEG-COMPLETED",
    });
    assert.equal(done.getIntent("del-1")?.state, "completed");
    // Crash is a first-class terminal state (no mapping to cancelled needed).
    const failed = active();
    assert.deepEqual(failed.noteCrashByChild("child-1", "failed"), {
      crashed: true,
      reason: "DELEG-CRASHED",
    });
    assert.equal(failed.getIntent("del-1")?.state, "crashed");
    const interrupted = active();
    assert.deepEqual(interrupted.noteCrashByChild("child-1", "interrupted").crashed, true);
    assert.equal(interrupted.getIntent("del-1")?.state, "crashed");
    const cancelled = active();
    assert.deepEqual(cancelled.cancelByChild("child-1"), {
      cancelled: true,
      reason: "DELEG-CANCELLED",
    });
    assert.equal(cancelled.getIntent("del-1")?.state, "cancelled");
  });

  it("unknown children refuse terminal transitions without throwing", () => {
    const registry = active();
    assert.deepEqual(registry.completeByChild("missing"), {
      completed: false,
      reason: "DELEG-NO-RECORD",
    });
    assert.deepEqual(registry.noteCrashByChild("missing"), {
      crashed: false,
      reason: "DELEG-NO-RECORD",
    });
    assert.deepEqual(registry.cancelByChild("missing"), {
      cancelled: false,
      reason: "DELEG-NO-RECORD",
    });
  });

  it("terminal intents refuse further transitions and keep the child map", () => {
    const registry = active();
    registry.completeByChild("child-1");
    assert.deepEqual(registry.completeByChild("child-1"), {
      completed: false,
      reason: "DELEG-TERMINAL",
    });
    assert.deepEqual(registry.noteCrashByChild("child-1"), {
      crashed: false,
      reason: "DELEG-TERMINAL",
    });
    assert.deepEqual(registry.recordRound("del-1"), {
      recorded: false,
      reason: "DELEG-TERMINAL",
    });
    assert.deepEqual(registry.linkChild("del-1", "child-9"), {
      linked: false,
      reason: "DELEG-TERMINAL",
    });
    // The child map survives completion for later rounds arriving late.
    assert.equal(registry.getIntentByChild("child-1")?.state, "completed");
  });
});

describe("dispatch-xym INTENT: snapshot round-trips intents", () => {
  it("pending and active intents survive restore", () => {
    const registry = new DelegationRegistry();
    registry.registerIntent(envelope({ delegationId: "del-1", seat: "writer" }), "parent-1");
    registry.registerIntent(envelope({ delegationId: "del-2", seat: "seeker" }), "parent-2");
    registry.linkChild("del-2", "child-2");
    registry.recordRound("del-2");
    const restored = new DelegationRegistry();
    restored.restore(JSON.parse(JSON.stringify(registry.snapshot())));
    assert.equal(restored.getIntent("del-1")?.state, "pending");
    assert.equal(restored.getIntent("del-2")?.state, "active");
    assert.equal(restored.getIntentByChild("child-2")?.rounds, 1);
    assert.equal(restored.findOldestPending("parent-1", "writer")?.delegationId, "del-1");
  });

  it("snapshots without intents restore (backward compatible)", () => {
    const registry = new DelegationRegistry();
    registry.register("ses-1", envelope(), IDENTITY, CTX);
    const snapshot = registry.snapshot();
    assert.equal("intents" in snapshot, true);
    const legacy = { version: 1 as const, sessions: snapshot.sessions, crashAttempts: {} as Record<string, number> };
    const restored = new DelegationRegistry();
    restored.restore(legacy);
    assert.equal(restored.getIntent("del-1"), undefined);
    assert.deepEqual(restored.canResume("ses-1", CHECK).reason, "DELEG-NO-PROGRESS");
  });

  it("malformed intents refuse restore", () => {
    const registry = new DelegationRegistry();
    assert.throws(() =>
      registry.restore({
        version: 1,
        sessions: [],
        crashAttempts: {},
        intents: [{ delegationId: "del-1", state: "bogus", rounds: 0 }] as never,
      }),
    );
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

describe("dispatch-cy0 BACKUP: registerIntent model cross-check (finding 3)", () => {
  const BACKUP = {
    forSeat: "writer",
    trigger: "unavailability",
    backupModel: "opencode-go/mimo-v2.6-flash",
  } as const;

  it("refuses a table-external model paired with valid backup info", () => {
    const registry = new DelegationRegistry();
    const r = registry.registerIntent(
      envelope({ model: "someone-else/model" }),
      "parent-1",
      undefined,
      { ...BACKUP },
    );
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-BACKUP-BAD-REQUEST");
    assert.equal(registry.getIntent("del-1"), undefined);
  });

  it("refuses backup info without the envelope carrying it", () => {
    const registry = new DelegationRegistry();
    const r = registry.registerIntent(envelope(), "parent-1", undefined, { ...BACKUP });
    assert.equal(r.registered, false);
    assert.equal(r.reason, "DELEG-BACKUP-BAD-REQUEST");
  });

  it("registers when the envelope model is the named backup", () => {
    const registry = new DelegationRegistry();
    const r = registry.registerIntent(
      envelope({ model: BACKUP.backupModel }),
      "parent-1",
      undefined,
      { ...BACKUP },
    );
    assert.equal(r.registered, true);
    assert.deepEqual(registry.getIntent("del-1")?.backup, { ...BACKUP });
  });
});

describe("dispatch-cy0 BACKUP: snapshot round-trips backup provenance (finding 5b)", () => {
  const BACKUP = {
    forSeat: "writer",
    trigger: "bounded-retry-failure",
    backupModel: "opencode-go/mimo-v2.6-flash",
  } as const;

  function backupRegistry(): DelegationRegistry {
    const registry = new DelegationRegistry();
    const r = registry.registerIntent(
      envelope({ model: BACKUP.backupModel }),
      "parent-1",
      undefined,
      { ...BACKUP },
    );
    assert.equal(r.registered, true);
    return registry;
  }

  it("preserves backup info through snapshot/restore", () => {
    const restored = new DelegationRegistry();
    restored.restore(JSON.parse(JSON.stringify(backupRegistry().snapshot())));
    assert.deepEqual(restored.getIntent("del-1")?.backup, { ...BACKUP });
    assert.equal(restored.getIntent("del-1")?.state, "pending");
  });

  it("rejects a malformed backup snapshot", () => {
    const snapshot = JSON.parse(JSON.stringify(backupRegistry().snapshot()));
    assert.equal(snapshot.intents.length, 1);
    const emptyModel = JSON.parse(JSON.stringify(snapshot));
    emptyModel.intents[0].backup.backupModel = "";
    assert.throws(() => new DelegationRegistry().restore(emptyModel), /malformed/);
    const forgedSeat = JSON.parse(JSON.stringify(snapshot));
    forgedSeat.intents[0].backup.forSeat = "expert";
    assert.throws(() => new DelegationRegistry().restore(forgedSeat), /malformed/);
    const forgedTrigger = JSON.parse(JSON.stringify(snapshot));
    forgedTrigger.intents[0].backup.trigger = "performance";
    assert.throws(() => new DelegationRegistry().restore(forgedTrigger), /malformed/);
  });
});

describe("dispatch-cy0 BACKUP: crash detector timestamp gate (findings 2/5c)", () => {
  const BACKUP = {
    forSeat: "writer",
    trigger: "unavailability",
    backupModel: "opencode-go/mimo-v2.6-flash",
  } as const;

  function crashedRegistry(): { registry: DelegationRegistry; sdd: SddRegistry } {
    const registry = new DelegationRegistry();
    const sdd = new SddRegistry();
    const r = registry.registerIntent(
      envelope({ model: BACKUP.backupModel }),
      "parent-1",
      undefined,
      { ...BACKUP },
    );
    assert.equal(r.registered, true);
    return { registry, sdd };
  }

  it("records the crash but refuses escalation on a malformed at", () => {
    const { registry, sdd } = crashedRegistry();
    const out = registry.noteBackupCrash("del-1", "unavailability", sdd, "yesterday");
    assert.equal(out.crashed, true);
    assert.equal(out.escalated, false);
    assert.equal(out.escalationReason, "DELEG-BACKUP-BAD-TIME");
    assert.equal(sdd.getPark("backup-dual-del-1"), undefined);
    assert.equal(sdd.isBranchParked("writer/task-1"), false);
  });

  it("refuses escalation without a timestamp", () => {
    const { registry, sdd } = crashedRegistry();
    const out = registry.noteBackupCrash("del-1", "unavailability", sdd);
    assert.equal(out.crashed, true);
    assert.equal(out.escalated, false);
    assert.equal(out.escalationReason, "DELEG-BACKUP-NO-TIME");
    assert.equal(sdd.getPark("backup-dual-del-1"), undefined);
  });
});
