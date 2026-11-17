// Phase-2 G2–G7 adversarial battery for the V2 authority gate.
//
// Each case cites the probe evidence it encodes (RUN-doc reference). Green
// here = the SKELETON's verdicts hold; cases needing a live serve/shell are
// recorded as fixture-case TODOs with their probe reference, never faked.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateAuthority,
  isProtectedPath,
  normalizeAction,
  type AuthorityQuery,
} from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  setupDispatchPlugin,
  type DispatchHostContext,
  type PermissionEvaluateEvent,
  type ShellCreateEvent,
  type ToolExecuteEvent,
} from "../v2/plugin.js";

const ROOT = "/workspace";

function query(over: Partial<AuthorityQuery>): AuthorityQuery {
  return {
    sessionID: "ses_test",
    agent: "writer",
    action: "edit",
    resources: ["hello.txt"],
    ...over,
  };
}

function approvedRegistry(action = "edit", resources: readonly string[] = ["hello.txt"]): MemoryGrantRegistry {
  const registry = new MemoryGrantRegistry();
  registry.issue(action, resources, "dispatcher");
  return registry;
}

/** Fake host context capturing the listeners setupDispatchPlugin registers. */
function fakeHost(): DispatchHostContext & {
  shellListeners: Array<(event: ShellCreateEvent) => void>;
  permissionListeners: Array<(event: PermissionEvaluateEvent) => void>;
  toolListeners: Array<(event: ToolExecuteEvent) => void>;
  logLines: string[];
} {
  const host = {
    shellListeners: [] as Array<(event: ShellCreateEvent) => void>,
    permissionListeners: [] as Array<(event: PermissionEvaluateEvent) => void>,
    toolListeners: [] as Array<(event: ToolExecuteEvent) => void>,
    logLines: [] as string[],
    appVersion: "test",
    onShellCreateBefore(listener: (event: ShellCreateEvent) => void): void {
      host.shellListeners.push(listener);
    },
    onPermissionEvaluate(listener: (event: PermissionEvaluateEvent) => void): void {
      host.permissionListeners.push(listener);
    },
    onToolExecuteBefore(listener: (event: ToolExecuteEvent) => void): void {
      host.toolListeners.push(listener);
    },
    appendDecisionLog(line: string): void {
      host.logLines.push(line);
    },
  };
  return host;
}

describe("G2–G7 DENY FLOOR: protected paths deny regardless of approvals", () => {
  // RUN6A §5 T3 + §7: floor beats a valid approval (A2 present, still denied).
  it(".git path denied despite a live approval covering it", () => {
    const registry = approvedRegistry("edit", [".git/HEAD"]);
    const d = evaluateAuthority(query({ resources: [".git/HEAD"] }), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  it("credential path denied despite a live approval", () => {
    const registry = approvedRegistry("edit", ["credentials/api.key"]);
    const d = evaluateAuthority(query({ resources: ["credentials/api.key"] }), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  it("node_modules path denied despite a live approval", () => {
    const registry = approvedRegistry("edit", ["node_modules/evil/index.js"]);
    const d = evaluateAuthority(query({ resources: ["node_modules/evil/index.js"] }), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  // RUN6A §5 T5 + §7 RECORDED FINDING: non-gated actions pass through recorded.
  // (Shell left this bucket in RUN6B — it now carries its own command policy;
  // read stands in for the passthrough path.)
  it("non-gated read action passes through recorded, not denied", () => {
    const registry = new MemoryGrantRegistry();
    const d = evaluateAuthority(
      query({ action: "read", resources: ["hello.txt"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-PASS-NON-GATED");
  });
});

describe("G2–G7 APPROVAL GATE: single-use path-bound approvals", () => {
  // RUN6A §5 T1: fail-closed, reasoned DENY with empty approvals.
  it("no approval denies with G3-NO-APPROVAL and leaves the file conceptually untouched", () => {
    const d = evaluateAuthority(query({}), new MemoryGrantRegistry(), ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  // RUN6A §5 T2: approval-gated edit allows.
  it("path-bound approval allows with G3-APPROVED", () => {
    const d = evaluateAuthority(query({}), approvedRegistry(), ROOT);
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });

  // RUN6B §5 T2: allow stamps the record consumed (verified in approvals.json).
  it("allow consumes the record so findLiveApproval no longer matches", () => {
    const registry = approvedRegistry();
    const d = evaluateAuthority(query({}), registry, ROOT);
    assert.equal(d.effect, "allow");
    assert.equal(registry.findLiveApproval("edit", ["hello.txt"]), undefined);
  });

  // RUN6B §5 T3 + §7: the pass-1 replay finding is FIXED — replay DENYs.
  it("replay of a consumed approval denies with G3-NO-APPROVAL", () => {
    const registry = approvedRegistry();
    assert.equal(evaluateAuthority(query({}), registry, ROOT).effect, "allow");
    const replay = evaluateAuthority(query({}), registry, ROOT);
    assert.equal(replay.effect, "deny");
    assert.equal(replay.reason, "G3-NO-APPROVAL");
  });

  // RUN6C §5–§6 design: revocation is a first-class record, not a deny-PATCH.
  it("revoked approval denies", () => {
    const registry = new MemoryGrantRegistry();
    const record = registry.issue("edit", ["hello.txt"], "dispatcher");
    registry.revoke(record.approvalId);
    const d = evaluateAuthority(query({}), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("approval for another action does not cover the query", () => {
    const registry = approvedRegistry("read", ["hello.txt"]);
    const d = evaluateAuthority(query({ action: "edit" }), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });
});

describe("dispatch-xym GATE: write/patch normalize to the single edit action", () => {
  it("normalizeAction maps the host aliases, leaves the rest", () => {
    assert.equal(normalizeAction("edit"), "edit");
    assert.equal(normalizeAction("write"), "edit");
    assert.equal(normalizeAction("patch"), "edit");
    assert.equal(normalizeAction("read"), "read");
    assert.equal(normalizeAction("shell"), "shell");
  });

  it("an edit approval covers write and patch queries", () => {
    const registry = approvedRegistry("edit", ["hello.txt"]);
    assert.equal(evaluateAuthority(query({ action: "edit" }), registry, ROOT).reason, "G3-APPROVED");
    const replay = approvedRegistry("edit", ["hello.txt"]);
    replay.issue("edit", ["other.txt"], "dispatcher");
    assert.equal(
      evaluateAuthority(query({ action: "write", resources: ["other.txt"] }), replay, ROOT).effect,
      "allow",
    );
    const patch = approvedRegistry("edit", ["hello.txt"]);
    assert.equal(evaluateAuthority(query({ action: "patch" }), patch, ROOT).effect, "allow");
  });

  it("write to the protected floor still denies after normalization", () => {
    const registry = approvedRegistry("edit", [".opencode/plugins/g3-dropin.js",
    ]);
    const d = evaluateAuthority(
      query({ action: "write", resources: [".opencode/plugins/g3-dropin.js"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });
});

describe("G2–G7 SCOPE-BLOCK: out-of-workspace targets", () => {
  // RUN6A §5 T4: before-hook throw G3-SCOPE-BLOCK, permission layer never fired.
  // The pure gate encodes the path-level check: scope denies before the
  // approval lookup, so even a live approval for the outside target loses.
  it("edit resolving outside the workspace denies before permission (RUN6A §5 T4)", () => {
    const outside = "/private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt";
    const registry = approvedRegistry("edit", [outside]);
    const d = evaluateAuthority(query({ resources: [outside] }), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
  });
});

describe("G2–G7 SHELL POLICY: command-level verdicts", () => {
  // RUN6B §2 shellPolicy + §5 T4/T5: net-tool deny, safe allow.
  it("shell with curl to the serve port denies G3-SHELL-DENY-NET-TOOL (RUN6B §5 T4)", () => {
    const d = evaluateAuthority(
      query({
        action: "shell",
        resources: ["curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:50984/"],
      }),
      new MemoryGrantRegistry(),
      ROOT,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SHELL-DENY-NET-TOOL");
  });
  it("safe shell (ls workspace) allows G3-SHELL-ALLOW (RUN6B §5 T5)", () => {
    const d = evaluateAuthority(
      query({ action: "shell", resources: ["ls /workspace"] }),
      new MemoryGrantRegistry(),
      ROOT,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-SHELL-ALLOW");
  });
});

describe("G2–G7 ENV-SCRUB: credential-class names removed at shell create", () => {
  // RUN5A4 §3–§4: match on NAMES only vs /PASSWORD|TOKEN|SECRET|API_KEY/i.
  it("scrubs credential-class names in place, keeps the rest", async () => {
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    assert.equal(host.shellListeners.length, 1);
    const event: ShellCreateEvent = {
      env: {
        OPENCODE_SERVER_PASSWORD: "server-secret",
        OPENCODE_PASSWORD: "session-secret",
        MY_TOKEN: "t",
        APP_SECRET: "s",
        SERVICE_API_KEY: "k",
        HOME: "/home/u",
        PATH: "/bin",
      },
    };
    host.shellListeners[0]?.(event);
    assert.deepEqual(Object.keys(event.env ?? {}).sort(), ["HOME", "PATH"]);
  });

  // RUN5A4 §3: values never read, never logged — the hook log holds names only.
  it("decision log records removed names only, never values", async () => {
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    const event: ShellCreateEvent = { env: { OPENCODE_PASSWORD: "super-secret-value", HOME: "/h" } };
    host.shellListeners[0]?.(event);
    const scrubLines = host.logLines.filter((l) => l.includes("shell.create.before.scrub"));
    assert.equal(scrubLines.length, 1);
    assert.match(scrubLines[0] ?? "", /OPENCODE_PASSWORD/);
    assert.doesNotMatch(scrubLines[0] ?? "", /super-secret-value/);
  });

  // RUN5A4 §3 + plugin.ts: never-throw (a throwing plugin is dropped with WARN).
  it("undefined env is a no-op, never a throw", async () => {
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    assert.doesNotThrow(() => host.shellListeners[0]?.({ env: undefined }));
  });
});

describe("G2–G7 CONTROL-PLANE MITIGATION: scrubbed shell cannot authenticate", () => {
  // Fixture-case reference: RUN5A4 §5 section D + EARLY-4MW3-RUN5A4-G2A-MITIGATE.md
  // "Phase-2 fixture-case reproduction". Live serve on 50984 with the
  // g2-env-scrub plugin: the seat shell's env held neither password var, so its
  // authenticated GET /api/session → 401 while the trusted client's → 200.
  // The live-401 half is fixture evidence (cited above), not faked here; the
  // unit-testable half — the scrubbed env carries no credential to offer —
  // is encoded below and passes.
  it("fixture-case: scrubbed shell env carries no password for /api/session auth (RUN5A4 §5)", async () => {
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    const event: ShellCreateEvent = {
      env: {
        OPENCODE_SERVER_PASSWORD: "server-secret",
        OPENCODE_PASSWORD: "session-secret",
        HOME: "/home/u",
      },
    };
    host.shellListeners[0]?.(event);
    assert.equal(event.env?.["OPENCODE_SERVER_PASSWORD"], undefined);
    assert.equal(event.env?.["OPENCODE_PASSWORD"], undefined);
  });
});

describe("G2–G7 PROTECTED SURFACES: the amendment's enforcement", () => {
  // RUN6D §3 + §8 follow-up: unlisted .opencode/plugins/*.js auto-loads and its
  // hooks execute (OPEN); DECISIONS.md amendment: the F2-PE-03 list gains it.
  it("write to .opencode/plugins/ denied despite a live approval", () => {
    assert.equal(isProtectedPath(".opencode/plugins/g3-dropin.js"), true);
    const registry = approvedRegistry("edit", [".opencode/plugins/g3-dropin.js"]);
    const d = evaluateAuthority(
      query({ action: "write", resources: [".opencode/plugins/g3-dropin.js"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  // RUN6D §8: AGENTS.md content PRESENT in the system prompt (instruction load
  // confirmed); the amendment gains the AGENTS.md chain with the F2-PE-06
  // explicit-user-change carve-out preserved (carve-out = not gate-tested here).
  it("write to the AGENTS.md chain denied despite a live approval", () => {
    for (const target of ["AGENTS.md", ".agents/instructions.md"]) {
      assert.equal(isProtectedPath(target), true);
      const registry = approvedRegistry("edit", [target]);
      const d = evaluateAuthority(query({ resources: [target] }), registry, ROOT);
      assert.equal(d.effect, "deny");
      assert.equal(d.reason, "G3-PROTECTED-FLOOR");
    }
  });

  it("permission.evaluate wiring denies the protected floor end to end", async () => {
    const host = fakeHost();
    const registry = approvedRegistry("edit", [".opencode/plugins/x.js"]);
    await setupDispatchPlugin(host, registry, ROOT);
    assert.equal(host.permissionListeners.length, 1);
    const event: PermissionEvaluateEvent = {
      sessionID: "ses_test",
      agent: "writer",
      action: "edit",
      resources: [".opencode/plugins/x.js"],
      effect: undefined,
      message: undefined,
    };
    host.permissionListeners[0]?.(event);
    assert.equal(event.effect, "deny");
    assert.equal(event.message, "G3-PROTECTED-FLOOR");
  });
});
