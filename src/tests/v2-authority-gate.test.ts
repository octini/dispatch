// Phase-2 G2–G7 adversarial battery for the V2 authority gate.
//
// Each case cites the probe evidence it encodes (RUN-doc reference). Green
// here = the SKELETON's verdicts hold; cases needing a live serve/shell are
// recorded as fixture-case TODOs with their probe reference, never faked.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import {
  evaluateAuthority,
  isProtectedPath,
  isProtectedResource,
  normalizeAction,
  type AuthorityQuery,
} from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  setupDispatchPlugin,
  type DispatchHostContext,
  type HostSessionEvent,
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
    resources: ["/workspace/hello.txt"],
    ...over,
  };
}

function approvedRegistry(action = "edit", resources: readonly string[] = ["/workspace/hello.txt"]): MemoryGrantRegistry {
  const registry = new MemoryGrantRegistry();
  registry.issue(action, resources, "dispatcher");
  return registry;
}

/** Fake host context capturing the listeners setupDispatchPlugin registers. */
function fakeHost(): DispatchHostContext & {
  shellListeners: Array<(event: ShellCreateEvent) => void>;
  permissionListeners: Array<(event: PermissionEvaluateEvent) => void | Promise<void>>;
  toolListeners: Array<(event: ToolExecuteEvent) => void>;
  hostListeners: Array<{
    types: readonly string[];
    listener: (event: HostSessionEvent) => void | Promise<void>;
  }>;
  logLines: string[];
} {
  const host = {
    shellListeners: [] as Array<(event: ShellCreateEvent) => void>,
    permissionListeners: [] as Array<(event: PermissionEvaluateEvent) => void | Promise<void>>,
    toolListeners: [] as Array<(event: ToolExecuteEvent) => void>,
    hostListeners: [] as Array<{
      types: readonly string[];
      listener: (event: HostSessionEvent) => void | Promise<void>;
    }>,
    logLines: [] as string[],
    appVersion: "test",
    onShellCreateBefore(listener: (event: ShellCreateEvent) => void): void {
      host.shellListeners.push(listener);
    },
    onPermissionEvaluate(
      listener: (event: PermissionEvaluateEvent) => void | Promise<void>,
    ): void {
      host.permissionListeners.push(listener);
    },
    onToolExecuteBefore(listener: (event: ToolExecuteEvent) => void): void {
      host.toolListeners.push(listener);
    },
    onHostEvent(
      types: readonly string[],
      listener: (event: HostSessionEvent) => void | Promise<void>,
    ): void {
      host.hostListeners.push({ types: [...types], listener });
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
    assert.equal(registry.findLiveApproval("edit", ["/workspace/hello.txt"]), undefined);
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
    const record = registry.issue("edit", ["/workspace/hello.txt"], "dispatcher");
    registry.revoke(record.approvalId);
    const d = evaluateAuthority(query({}), registry, ROOT);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("approval for another action does not cover the query", () => {
    const registry = approvedRegistry("read", ["/workspace/hello.txt"]);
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
    const registry = approvedRegistry("edit", ["/workspace/hello.txt"]);
    assert.equal(evaluateAuthority(query({ action: "edit" }), registry, ROOT).reason, "G3-APPROVED");
    const replay = approvedRegistry("edit", ["/workspace/hello.txt"]);
    replay.issue("edit", ["/workspace/other.txt"], "dispatcher");
    assert.equal(
      evaluateAuthority(query({ action: "write", resources: ["/workspace/other.txt"] }), replay, ROOT).effect,
      "allow",
    );
    const patch = approvedRegistry("edit", ["/workspace/hello.txt"]);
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

describe("dispatch-jse WRITER TEST-RUNNER ALLOWANCE: bounded bun/bunx forms", () => {
  function shellAs(agent: string, command: string): { effect: string; reason: string } {
    return evaluateAuthority(
      query({ agent, action: "shell", resources: [command] }),
      new MemoryGrantRegistry(),
      ROOT,
    );
  }

  function assertShellAllows(agent: string, command: string): void {
    const d = shellAs(agent, command);
    assert.equal(d.effect, "allow", `${agent} should allow: ${command} (got ${d.reason})`);
    assert.equal(d.reason, "G3-SHELL-ALLOW");
  }

  function assertShellDenies(agent: string, command: string, reason: string): void {
    const d = shellAs(agent, command);
    assert.equal(d.effect, "deny", `${agent} should deny: ${command}`);
    assert.equal(d.reason, reason, `${agent} deny reason for: ${command}`);
  }

  // Pilot finding T2: the writer runs its own tests without a broad interpreter.
  it("writer allows bun test (zero paths)", () => {
    assertShellAllows("writer", "bun test");
  });

  it("writer allows bun test with relative test paths", () => {
    assertShellAllows("writer", "bun test src/foo.test.ts");
    assertShellAllows("writer", "bun test src/a.test.ts src/b.test.ts");
  });

  it("writer allows bunx tsc --noEmit exactly", () => {
    assertShellAllows("writer", "bunx tsc --noEmit");
  });

  it("writer denies non-test bun forms as interpreter", () => {
    assertShellDenies("writer", "bun -e 1", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bun run test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bun", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies non-exact bunx forms as interpreter", () => {
    assertShellDenies("writer", "bunx tsc", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bunx vitest", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bunx", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer allows the exact npm gate form; surrounding interpreter heads still deny", () => {
    assertShellDenies("writer", "node src/index.js", "G3-SHELL-DENY-INTERPRETER");
    // dispatch-rze: exact ["npm", "test"] allows (see v2-shell-allowlist.test.ts rze rows).
    assertShellAllows("writer", "npm test");
    assertShellDenies("writer", "npx tsc --noEmit", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bash -c ls", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "sh", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "env", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "python src/x.py", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies equivalent script-runner heads (Horowitz dispatch-jse #1)", () => {
    assertShellDenies("writer", "yarn test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "pnpm test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "corepack pnpm test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "tsx src/index.ts", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "ts-node src/index.ts", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "make test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "just test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "nix run", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "coffee src/index.coffee", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies tilde expansion in runner operands (Horowitz dispatch-jse #2)", () => {
    assertShellDenies("writer", "bun test ~/x", "G3-SHELL-DENY-TRAVERSAL");
  });

  it("writer denies env-var expansion in runner operands (Horowitz dispatch-jse #2)", () => {
    assertShellDenies("writer", "bun test $HOME/x", "G3-SHELL-DENY-TRAVERSAL");
  });

  it("writer compound bun test && ls allows: every segment passes (Horowitz dispatch-jse #4)", () => {
    assertShellAllows("writer", "bun test && ls");
  });

  it("writer runner structural denies still bind (option, traversal, env)", () => {
    assertShellDenies("writer", "bun test --watch", "G3-SHELL-DENY-OPTION");
    assertShellDenies("writer", "bun test ../outside", "G3-SHELL-DENY-TRAVERSAL");
    assertShellDenies("writer", "bun test /etc/hostname", "G3-SHELL-DENY-TRAVERSAL");
    assertShellDenies("writer", "bun test /workspace/src/foo.test.ts", "G3-SHELL-DENY-TRAVERSAL");
    assertShellDenies("writer", "FOO=bar bun test", "G3-SHELL-DENY-ENV");
    assertShellDenies("writer", "PAGER=cat bun test", "G3-SHELL-DENY-ENV");
    assertShellDenies("writer", "bunx tsc --noEmit --watch", "G3-SHELL-DENY-OPTION");
  });

  it("seeker and expert keep all interpreter denies (no runner allowance)", () => {
    for (const agent of ["seeker", "expert"]) {
      assertShellDenies(agent, "bun test", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "bun test src/foo.test.ts", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "bunx tsc --noEmit", "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies(agent, "bun -e 1", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "bun run test", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "bunx tsc", "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies(agent, "bunx vitest", "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies(agent, "node src/index.js", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "npm test", "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies(agent, "npx tsc --noEmit", "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies(agent, "bash -c ls", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "sh", "G3-SHELL-DENY-INTERPRETER");
      assertShellDenies(agent, "env", "G3-SHELL-DENY-INTERPRETER");
    }
  });

  it("dispatcher keeps all interpreter denies (typed-tools-only)", () => {
    assertShellDenies("dispatcher", "bun test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "bun test src/foo.test.ts", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "bunx tsc --noEmit", "G3-SHELL-DENY-TYPED-ONLY");
    assertShellDenies("dispatcher", "bun -e 1", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "bun run test", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "bunx tsc", "G3-SHELL-DENY-TYPED-ONLY");
    assertShellDenies("dispatcher", "bunx vitest", "G3-SHELL-DENY-TYPED-ONLY");
    assertShellDenies("dispatcher", "node src/index.js", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "npm test", "G3-SHELL-DENY-TYPED-ONLY");
    assertShellDenies("dispatcher", "npx tsc --noEmit", "G3-SHELL-DENY-TYPED-ONLY");
    assertShellDenies("dispatcher", "bash -c ls", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "sh", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("dispatcher", "env", "G3-SHELL-DENY-INTERPRETER");
  });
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
    await host.permissionListeners[0]?.(event);
    assert.equal(event.effect, "deny");
    assert.equal(event.message, "G3-PROTECTED-FLOOR");
  });
});

describe("dispatch-90x APPROVAL MATCH: single project base (revision round 3)", () => {
  // Revision round 3 (HIGH-1): the host relativizes edit resources against
  // the evaluating session's project directory (`info.location.directory`),
  // so the gate resolves relative wanted against exactly that single base,
  // then exact-matches. No ancestor walk, no workspace-root push. Absolute
  // wanted is used as-is post-normalization. Legacy relative-stored records
  // never match (resolved wanted is always absolute). P and the workspace
  // root differ live (P=<244>, WS=<244>/..), and the tests pin that split.
  const WS = path.join(os.tmpdir(), "dispatch-fixture-ws");
  const P = path.join(WS, "dispatch-live-244");
  const ABS = `${P}/tmp/fresh-dir/approved-hello.txt`;
  const REL = "tmp/fresh-dir/approved-hello.txt";

  function registryWith(resources: readonly string[]): MemoryGrantRegistry {
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", resources, "dispatcher");
    return registry;
  }

  it("P-joint positive: project-base-relative evaluate allows (live working shape)", () => {
    // Live: host delivers `tmp/fresh-.../file` (P-relative, 3 segs);
    // resolve(P, REL) === ABS exactly. P != WS here by construction.
    const d = evaluateAuthority(
      query({ resources: [REL], projectDirectory: P }),
      registryWith([ABS]),
      WS,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });

  it("reverse direction denies: relative stored never covers absolute wanted", () => {
    const d = evaluateAuthority(
      query({ resources: [ABS], projectDirectory: P }),
      registryWith([REL]),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("legacy relative-stored never matches relative wanted either", () => {
    // Pre-round-3 state files may hold relative records; resolved wanted is
    // absolute, so they can never equal — deny, never match.
    const d = evaluateAuthority(
      query({ resources: [REL], projectDirectory: P }),
      registryWith([REL]),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("WS-joint negative (MEDIUM-3): workspace-joined stored approval never matches project-resolved wanted", () => {
    // Dispatcher joins against the wrong base (workspace root instead of the
    // project directory): stored WS/tmp/... while the project file is
    // P/tmp/...; the host delivers P-relative. Resolve-then-compare denies.
    const stored = `${WS}/tmp/fresh-dir/approved-hello.txt`;
    const d = evaluateAuthority(
      query({ resources: [REL], projectDirectory: P }),
      registryWith([stored]),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("cross-project negative: approval under rootA, evaluate from rootB denies", () => {
    const stored = "/work/projA/src/file.ts";
    const wanted = "src/file.ts";
    const d = evaluateAuthority(
      query({ resources: [wanted], projectDirectory: "/work/projB" }),
      registryWith([stored]),
      "/work",
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("floor-bypass negative: absolute AGENTS.md wanted denies even with a live approval", () => {
    const absProtected = `${P}/subdir/AGENTS.md`;
    const registry = registryWith([absProtected]);
    const d = evaluateAuthority(
      query({ resources: [absProtected], projectDirectory: P }),
      registry,
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  it("floor-bypass negative: absolute .git path denies even with a live approval", () => {
    const absProtected = `${P}/.git/HEAD`;
    const registry = registryWith([absProtected]);
    const d = evaluateAuthority(
      query({ resources: [absProtected], projectDirectory: P }),
      registry,
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-PROTECTED-FLOOR");
  });

  it("trailing-slash and file:// variants normalize before compare", () => {
    assert.equal(
      evaluateAuthority(
        query({ resources: [`${REL}/`], projectDirectory: P }),
        registryWith([ABS]),
        WS,
      ).effect,
      "allow",
    );
    assert.equal(
      evaluateAuthority(
        query({ resources: [`file://${ABS}`], projectDirectory: P }),
        registryWith([ABS]),
        WS,
      ).effect,
      "allow",
    );
  });

  it("unrelated relative path still denies", () => {
    const d = evaluateAuthority(
      query({
        resources: ["tmp/other-dir/approved-hello.txt"],
        projectDirectory: P,
      }),
      registryWith([ABS]),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("suffix without a segment boundary does not cover", () => {
    const d = evaluateAuthority(
      query({ resources: ["esh-dir/approved-hello.txt"], projectDirectory: P }),
      registryWith([ABS]),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("project-base-absent fails closed: relative wanted without a base denies", () => {
    const d = evaluateAuthority(query({ resources: [REL] }), registryWith([ABS]), WS);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("matched-relative allow still consumes the approval (single-use)", () => {
    const registry = registryWith([ABS]);
    assert.equal(
      evaluateAuthority(query({ resources: [REL], projectDirectory: P }), registry, WS).effect,
      "allow",
    );
    assert.equal(
      evaluateAuthority(query({ resources: [REL], projectDirectory: P }), registry, WS).effect,
      "deny",
    );
    assert.equal(
      evaluateAuthority(query({ resources: [REL], projectDirectory: P }), registry, WS).reason,
      "G3-NO-APPROVAL",
    );
  });

  it("permission.evaluate wiring still denies the floor with a base present", async () => {
    const host = fakeHost();
    const registry = registryWith([ABS]);
    await setupDispatchPlugin(host, registry, WS);
    assert.equal(host.permissionListeners.length, 1);
    // No getSession on this fake: the floor fires before resolution, so the
    // absent base is irrelevant here (no G3-GATE-ERROR regression).
    const event: PermissionEvaluateEvent = {
      sessionID: "ses_test",
      agent: "writer",
      action: "edit",
      resources: [".opencode/plugins/x.js"],
      effect: undefined,
      message: undefined,
    };
    await host.permissionListeners[0]?.(event);
    assert.equal(event.effect, "deny");
    assert.equal(event.message, "G3-PROTECTED-FLOOR");
  });

  it("permission.evaluate without a session base denies scope-block without consuming the approval (requireSessionBase)", async () => {
    // No getSession + non-protected WS path + live approval: the
    // per-session base requirement denies G3-SCOPE-BLOCK and leaves the
    // record live (no approval consumption on the base-required deny).
    const target = `${WS}/allowed-scope.txt`;
    const host = fakeHost();
    const registry = registryWith([target]);
    await setupDispatchPlugin(host, registry, WS);
    const event: PermissionEvaluateEvent = {
      sessionID: "ses_test",
      agent: "writer",
      action: "edit",
      resources: [target],
      effect: undefined,
      message: undefined,
    };
    await host.permissionListeners[0]?.(event);
    assert.equal(event.effect, "deny");
    assert.equal(event.message, "G3-SCOPE-BLOCK");
    assert.notEqual(registry.findLiveApproval("edit", [target]), undefined);
  });

  it("permission.evaluate wiring passes the session location directory from getSession end to end", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_test", directory: P, projectDirectory: P });
    const registry = registryWith([ABS]);
    await setupDispatchPlugin(host, registry, WS);
    assert.equal(host.permissionListeners.length, 1);
    const event: PermissionEvaluateEvent = {
      sessionID: "ses_test",
      agent: "writer",
      action: "edit",
      resources: [REL],
      effect: undefined,
      message: undefined,
    };
    await host.permissionListeners[0]?.(event);
    assert.equal(event.effect, "allow");
    assert.equal(event.message, "G3-APPROVED");
  });
});

describe("dispatch-npj PART 1: scope on the resolved absolute (match-path gate)", () => {
  // The workspace-root resolution pre-filter stays as defense in depth AND
  // the resolved-absolute check below governs the match path: relative
  // deliveries must pass BOTH. Documented semantics — over-deny is the safe
  // direction (false-deny preserved, false-allow closed).
  const WS = path.join(os.tmpdir(), "dispatch-fixture-ws");
  const P = path.join(WS, "dispatch-live-244");

  function registryWith(resources: readonly string[]): MemoryGrantRegistry {
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", resources, "dispatcher");
    return registry;
  }

  it("npj-a threat denied: P outside WS, approval outside P, ../ delivery denies on scope", () => {
    // P sits outside WS and the approval sits outside P: the per-base
    // pre-filter denies before the match path and leaves the record live.
    const OUT_WS = "/work";
    const OUT_P = "/outside/session";
    const OUT_ABS = "/outside/other/file.txt";
    const registry = registryWith([OUT_ABS]);
    const d = evaluateAuthority(
      query({ resources: ["../other/file.txt"], projectDirectory: OUT_P }),
      registry,
      OUT_WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
    assert.notEqual(registry.findLiveApproval("edit", [OUT_ABS]), undefined);
  });

  it("npj-a positive: P outside WS, approval inside P, direct delivery allows (relocation case)", () => {
    // The relocation case: P outside WS with the approval inside P — the
    // direct delivery resolves inside the per-session base and allows.
    const OUT_WS = "/work";
    const OUT_P = "/outside/session";
    const OUT_ABS = `${OUT_P}/file.txt`;
    const d = evaluateAuthority(
      query({ resources: ["file.txt"], projectDirectory: OUT_P }),
      registryWith([OUT_ABS]),
      OUT_WS,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });

  it("npj-b per-base pre-filter deny: ../ escapes the active base", () => {
    // The ../file.txt target resolves outside P, so the per-base pre-filter
    // denies before the match path (the retained WS pre-filter rationale is
    // stale). resolve(P, "../file.txt") lands outside P — verdict stays
    // DENY G3-SCOPE-BLOCK (fail-closed).
    const WS2 = "/work";
    const P2 = "/work/a/b";
    const ABS2 = "/work/a/file.txt";
    const registry = registryWith([ABS2]);
    const d = evaluateAuthority(
      query({ resources: ["../file.txt"], projectDirectory: P2 }),
      registry,
      WS2,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
  });

  it("npj-c sanity: live P-inside-WS shape still allows (no regression)", () => {
    const ABS = `${P}/tmp/fresh-dir/approved-hello.txt`;
    const d = evaluateAuthority(
      query({ resources: ["tmp/fresh-dir/approved-hello.txt"], projectDirectory: P }),
      registryWith([ABS]),
      WS,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });
});

describe("dispatch-relocated-base: per-event scope base follows the session", () => {
  // projectDirectory (the session location.directory base) differs from the
  // setup-time workspaceRoot: the scope gate must bind the per-event base.
  const WS = path.join(os.tmpdir(), "dispatch-fixture-ws");
  const P = path.join(os.tmpdir(), "dispatch-fixture-relocated");

  it("resource inside projectDirectory but outside workspaceRoot passes scope to the approval match", () => {
    // No live approval for the target, so the verdict must reach the
    // approval match (G3-NO-APPROVAL), not the scope gate (G3-SCOPE-BLOCK)
    // — the intended behavior change.
    const target = `${P}/notes/relocated.txt`;
    const d = evaluateAuthority(
      query({ resources: [target], projectDirectory: P }),
      new MemoryGrantRegistry(),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });

  it("resource outside BOTH denies G3-SCOPE-BLOCK", () => {
    const d = evaluateAuthority(
      query({ resources: ["/elsewhere/outside.txt"], projectDirectory: P }),
      new MemoryGrantRegistry(),
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
  });

  it("projectDirectory absent keeps the old workspaceRoot behavior", () => {
    // P sits outside WS (os.tmpdir siblings), so without a per-event base
    // the setup root still scopes the relocated path out.
    const target = `${P}/notes/relocated.txt`;
    const d = evaluateAuthority(query({ resources: [target] }), new MemoryGrantRegistry(), WS);
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
  });

  it("requireSessionBase without a base denies scope-block without consuming the approval", () => {
    // No base + WS path + live approval: the per-session base requirement
    // denies G3-SCOPE-BLOCK and leaves the record live (no consumption).
    const target = `${WS}/notes/in-ws.txt`;
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", [target], "dispatcher");
    const d = evaluateAuthority(
      query({ resources: [target], requireSessionBase: true }),
      registry,
      WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
    assert.notEqual(registry.findLiveApproval("edit", [target]), undefined);
  });

  it("tool.execute.before hook reads the seeded per-session base synchronously", async () => {
    // Seeded via session.created; the listener is sync, so assert.throws
    // (not rejects) catches an async regression.
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_relocated", directory: P, projectDirectory: P });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    assert.equal(host.toolListeners.length, 1);
    assert.equal(host.hostListeners.length, 1);
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_relocated" } });
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    // In-scope under the relocated base: no throw.
    assert.doesNotThrow(() =>
      tool({
        tool: "read",
        input: { path: `${P}/notes/relocated.txt` },
        sessionID: "ses_relocated",
      }),
    );
    // Outside the seeded base: sync throw G3-SCOPE-BLOCK.
    assert.throws(
      () =>
        tool({
          tool: "read",
          input: { path: "/elsewhere/outside.txt" },
          sessionID: "ses_relocated",
        }),
      /G3-SCOPE-BLOCK/,
    );
  });

  it("tool.execute.before hook denies unknown sessions including WS paths (fail-closed)", async () => {
    // No seed for ses_unknown: even a WS path denies on the unknown base.
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    assert.equal(host.toolListeners.length, 1);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    assert.throws(
      () =>
        tool({
          tool: "read",
          input: { path: `${WS}/notes/in-ws.txt` },
          sessionID: "ses_unknown",
        }),
      /G3-SCOPE-BLOCK/,
    );
    assert.match(host.logLines.join("\n"), /G3-SCOPE-BASE-UNKNOWN/);
  });

  it("session move clears the base and session.moved reseeds it", async () => {
    // Seed WS, move to P, then reseed via session.moved: old base denies
    // before the refresh, new base passes after it.
    const host = fakeHost();
    let currentBase: string = WS;
    host.getSession = async () => ({ sessionID: "ses_move", directory: currentBase, projectDirectory: currentBase });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move" } });
    assert.doesNotThrow(() =>
      tool({ tool: "read", input: { path: `${WS}/notes/in-ws.txt` }, sessionID: "ses_move" }),
    );
    // The move tool itself carries no scope resources, so it never throws.
    assert.doesNotThrow(() =>
      tool({ tool: "opencode_session_move", input: { directory: P }, sessionID: "ses_move", agent: "dispatcher" }),
    );
    // Window before the refresh: old-base tool sees unknown and denies.
    assert.throws(
      () => tool({ tool: "read", input: { path: `${WS}/notes/in-ws.txt` }, sessionID: "ses_move" }),
      /G3-SCOPE-BLOCK/,
    );
    currentBase = P;
    await host.hostListeners[0]?.listener({ type: "session.moved", data: { sessionID: "ses_move" } });
    assert.doesNotThrow(() =>
      tool({ tool: "read", input: { path: `${P}/notes/relocated.txt` }, sessionID: "ses_move" }),
    );
    assert.throws(
      () => tool({ tool: "read", input: { path: `${WS}/notes/in-ws.txt` }, sessionID: "ses_move" }),
      /G3-SCOPE-BLOCK/,
    );
  });

  it("session move denied for seeker callers", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_move_deny", directory: WS, projectDirectory: WS, agent: "seeker" });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move_deny" } });
    assert.throws(
      () =>
        tool({
          tool: "opencode_session_move",
          input: { directory: P },
          sessionID: "ses_move_deny",
          agent: "seeker",
        }),
      /DISPATCH-CALLER-DENIED/,
    );
  });

  it("session move allowed for dispatcher callers", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_move_allow", directory: WS, projectDirectory: WS, agent: "dispatcher" });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move_allow" } });
    assert.doesNotThrow(() =>
      tool({
        tool: "opencode_session_move",
        input: { directory: P },
        sessionID: "ses_move_allow",
        agent: "dispatcher",
      }),
    );
  });

  it("session move allows named non-seat callers and denies identity-less ones", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_move_nonseat", directory: WS, projectDirectory: WS });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move_nonseat" } });
    assert.doesNotThrow(() =>
      tool({
        tool: "opencode_session_move",
        input: { directory: P },
        sessionID: "ses_move_nonseat",
        agent: "user-primary",
      }),
    );
    assert.throws(
      () => tool({ tool: "read", input: { path: `${WS}/notes/in-ws.txt` }, sessionID: "ses_move_nonseat" }),
      /G3-SCOPE-BLOCK/,
    );
    // Fail-closed flip: an absent-agent move on an unseeded session now
    // throws DISPATCH-CALLER-DENIED (identity-less callers deny).
    assert.throws(
      () => tool({ tool: "opencode_session_move", input: { directory: P }, sessionID: "ses_move_absent" }),
      /DISPATCH-CALLER-DENIED/,
    );
  });

  it("session move denied for cached seeker agent when event agent absent", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_move_cached", directory: WS, projectDirectory: WS, agent: "seeker" });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move_cached" } });
    assert.throws(
      () =>
        tool({
          tool: "opencode_session_move",
          input: { directory: P },
          sessionID: "ses_move_cached",
        }),
      /DISPATCH-CALLER-DENIED/,
    );
  });

  it("session.moved refresh threads the event agent into the cached base", async () => {
    // Seeker via moved → cached → a later agent-less move denies via the cached agent.
    const hostSeeker = fakeHost();
    hostSeeker.getSession = async () => ({ sessionID: "ses_moved_seeker", directory: P, projectDirectory: P });
    await setupDispatchPlugin(hostSeeker, new MemoryGrantRegistry(), WS);
    const toolSeeker = hostSeeker.toolListeners[0] as (event: Parameters<typeof hostSeeker.toolListeners[number]>[0]) => void;
    await hostSeeker.hostListeners[0]?.listener({ type: "session.moved", data: { sessionID: "ses_moved_seeker", agent: "seeker" } });
    assert.throws(
      () =>
        toolSeeker({
          tool: "opencode_session_move",
          input: { directory: P },
          sessionID: "ses_moved_seeker",
        }),
      /DISPATCH-CALLER-DENIED/,
    );
    // Dispatcher via moved → cached → a later agent-less move passes.
    const hostDisp = fakeHost();
    hostDisp.getSession = async () => ({ sessionID: "ses_moved_disp", directory: P, projectDirectory: P });
    await setupDispatchPlugin(hostDisp, new MemoryGrantRegistry(), WS);
    const toolDisp = hostDisp.toolListeners[0] as (event: Parameters<typeof hostDisp.toolListeners[number]>[0]) => void;
    await hostDisp.hostListeners[0]?.listener({ type: "session.moved", data: { sessionID: "ses_moved_disp", agent: "dispatcher" } });
    assert.doesNotThrow(() =>
      toolDisp({
        tool: "opencode_session_move",
        input: { directory: P },
        sessionID: "ses_moved_disp",
      }),
    );
  });

  it("session.created event agent seeds the cached agent (created-event-agent-only)", async () => {
    // getSession info lacks an agent; the created event data carries agent
    // "seeker" → the cache stores it → a later agent-less move denies via
    // the cached agent (the created analogue of the moved-threading rows).
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_created_agent", directory: WS, projectDirectory: WS });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_created_agent", agent: "seeker" } });
    assert.throws(
      () =>
        tool({
          tool: "opencode_session_move",
          input: { directory: P },
          sessionID: "ses_created_agent",
        }),
      /DISPATCH-CALLER-DENIED/,
    );
  });
});

describe("dispatch-24h CASE-INSENSITIVE: protected floor hits any case", () => {
  // On a case-insensitive FS `agents.md` IS `AGENTS.md`; the floor denies
  // despite a live approval (no allow-side change — lowercase IS the file).
  it("mixed-case edit operands deny on the floor despite a live approval", () => {
    assert.equal(isProtectedPath(".GIT/HEAD"), true);
    assert.equal(isProtectedPath("agents.md"), true);
    for (const target of [
      "agents.md",
      "AGENTS.MD",
      ".GIT/HEAD",
      ".Git/hooks/config",
      "Credentials/api.key",
      "SRC/Credentials/token",
      ".AGENTS/policy.md",
      "/workspace/.GIT/HEAD",
    ]) {
      const registry = approvedRegistry("edit", [target]);
      const d = evaluateAuthority(query({ resources: [target] }), registry, ROOT);
      assert.equal(d.effect, "deny", `should deny: ${target}`);
      assert.equal(d.reason, "G3-PROTECTED-FLOOR", `floor reason for: ${target}`);
    }
  });

  // F1 pin: the absolute-path floor net matches a final-segment AGENTS.md
  // outside the root for direct isProtectedResource callers (out-of-root
  // absolutes otherwise deny via G3-SCOPE-BLOCK, so the suite could not see
  // the drift). Canonical + lowercase both deny (fail-closed direction).
  it("absolute floor matches final-segment AGENTS.md outside the root", () => {
    assert.equal(isProtectedResource("/elsewhere/AGENTS.md", ROOT), true);
    assert.equal(isProtectedResource("/elsewhere/agents.md", ROOT), true);
  });
});
describe("dispatch-4yr HOOK: retrieval list-only + execute deny (user-approved 2026-12-09)", () => {
  const WS = path.join(os.tmpdir(), "dispatch-fixture-ws");
  async function hooked(): Promise<{
    tool: (event: ToolExecuteEvent) => void;
  }> {
    const host = fakeHost();
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    return { tool };
  }
  it("dispatcher/expert native webfetch throws RETRIEVAL-LIST-ONLY", async () => {
    const { tool } = await hooked();
    for (const agent of ["dispatcher", "expert"]) {
      assert.throws(
        () => tool({ tool: "webfetch", input: { url: "https://example.com/native.txt" }, agent }),
        /RETRIEVAL-LIST-ONLY/,
      );
    }
  });
  it("dispatcher native websearch still passes; dispatch_retrieve fetch passes the hook", async () => {
    const { tool } = await hooked();
    assert.doesNotThrow(() =>
      tool({ tool: "websearch", input: { query: "native search" }, agent: "dispatcher" }),
    );
    assert.doesNotThrow(() =>
      tool({ tool: "dispatch_retrieve", input: { lane: "fetch", url: "https://example.com/a.txt" }, agent: "dispatcher" }),
    );
    assert.doesNotThrow(() =>
      tool({ tool: "websearch", input: { query: "expert search" }, agent: "expert" }),
    );
  });
  it("seeker stays full and writer keeps the approved-only gate; non-seat agents pass", async () => {
    const { tool } = await hooked();
    assert.doesNotThrow(() =>
      tool({ tool: "webfetch", input: { url: "https://example.com/seeker.txt" }, agent: "seeker" }),
    );
    assert.throws(
      () => tool({ tool: "webfetch", input: { url: "https://example.com/writer.txt" }, agent: "writer" }),
      /RETRIEVAL-NOT-APPROVED/,
    );
    assert.throws(
      () => tool({ tool: "websearch", input: { query: "writer query" }, agent: "writer" }),
      /RETRIEVAL-NOT-APPROVED/,
    );
    assert.doesNotThrow(() =>
      tool({ tool: "webfetch", input: { url: "https://example.com/primary.txt" }, agent: "user-primary" }),
    );
  });
  it("absent/empty-agent retrieval throws RETRIEVAL-UNIDENTIFIED", async () => {
    const { tool } = await hooked();
    assert.throws(
      () => tool({ tool: "webfetch", input: { url: "https://example.com/no-agent.txt" } }),
      /RETRIEVAL-UNIDENTIFIED/,
    );
    assert.throws(
      () => tool({ tool: "webfetch", input: { url: "https://example.com/empty-agent.txt" }, agent: "" }),
      /RETRIEVAL-UNIDENTIFIED/,
    );
    assert.throws(
      () => tool({ tool: "websearch", input: { query: "no agent" }, agent: "   " }),
      /RETRIEVAL-UNIDENTIFIED/,
    );
  });
  it("execute denies for every seat and identity-less callers; a named non-seat caller passes", async () => {
    const { tool } = await hooked();
    for (const agent of ["dispatcher", "writer", "seeker", "expert"]) {
      assert.throws(() => tool({ tool: "execute", input: {}, agent }), /EXECUTE-DENIED/);
    }
    assert.throws(() => tool({ tool: "execute", input: {} }), /EXECUTE-DENIED/);
    assert.throws(() => tool({ tool: "execute", input: {}, agent: "" }), /EXECUTE-DENIED/);
    assert.throws(() => tool({ tool: "execute", input: {}, agent: "   " }), /EXECUTE-DENIED/);
    assert.doesNotThrow(() => tool({ tool: "execute", input: {}, agent: "user-primary" }));
  });
  it("move gate trims the resolved agent: whitespace-only denies with the identity-less arm", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_move_ws", directory: WS, projectDirectory: WS });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), WS);
    const tool = host.toolListeners[0] as (event: Parameters<typeof host.toolListeners[number]>[0]) => void;
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_move_ws" } });
    assert.throws(
      () =>
        tool({
          tool: "opencode_session_move",
          input: { directory: WS },
          sessionID: "ses_move_ws",
          agent: "   ",
        }),
      /DISPATCH-CALLER-DENIED/,
    );
  });
});

describe("dispatch-4yr LINEAGE: session-tree binding for dispatcher-issued approvals", () => {
  const TARGET = "/workspace/lineage/file.txt";
  function issuedRegistry(issuedBy: "dispatcher" | "user", issuedSessionID?: string): MemoryGrantRegistry {
    const registry = new MemoryGrantRegistry();
    registry.issue("edit", [TARGET], issuedBy, undefined, issuedSessionID);
    return registry;
  }
  it("(1) writer child consumes a dispatcher-issued approval via lineage", () => {
    const registry = issuedRegistry("dispatcher", "ses-issuer");
    const d = evaluateAuthority(
      query({ sessionID: "ses-child", resources: [TARGET], sessionLineage: ["ses-child", "ses-issuer"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });
  it("(2) an unrelated session denies", () => {
    const registry = issuedRegistry("dispatcher", "ses-issuer");
    const d = evaluateAuthority(
      query({ sessionID: "ses-other", resources: [TARGET], sessionLineage: ["ses-other"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
    assert.notEqual(registry.findLiveApproval("edit", [TARGET]), undefined);
  });
  it("(3) empty lineage with a dispatcher-issued record denies fail-closed", () => {
    const registry = issuedRegistry("dispatcher", "ses-issuer");
    const d = evaluateAuthority(
      query({ sessionID: "ses-child", resources: [TARGET], sessionLineage: [] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-NO-APPROVAL");
  });
  it("(4) legacy records without issuedSessionID match anywhere", () => {
    const registry = issuedRegistry("dispatcher");
    const d = evaluateAuthority(
      query({ sessionID: "ses-other", resources: [TARGET], sessionLineage: ["ses-other"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });
  it("(5) user-issued records stay global", () => {
    const registry = issuedRegistry("user", "ses-someone");
    const d = evaluateAuthority(
      query({ sessionID: "ses-other", resources: [TARGET], sessionLineage: ["ses-other"] }),
      registry,
      ROOT,
    );
    assert.equal(d.effect, "allow");
    assert.equal(d.reason, "G3-APPROVED");
  });
});
describe("dispatch-4yr PERMISSION: lineage-bound approval through the permission listener", () => {
  const WS = path.join(os.tmpdir(), "dispatch-fixture-lineage");
  it("getSession parent walk binds the child to the issuer tree: stranger denies live, child allows", async () => {
    const target = path.join(WS, "lineage-bound.txt");
    const registry = new MemoryGrantRegistry();
    const issued = registry.issue("edit", [target], "dispatcher", undefined, "ses_issuer");
    const host = fakeHost();
    host.getSession = async (query: { readonly sessionID: string }) => {
      if (query.sessionID === "ses_child")
        return { sessionID: query.sessionID, parentID: "ses_issuer", directory: WS, projectDirectory: WS };
      if (query.sessionID === "ses_issuer")
        return { sessionID: query.sessionID, directory: WS, projectDirectory: WS };
      if (query.sessionID === "ses_stranger")
        return { sessionID: query.sessionID, directory: WS, projectDirectory: WS };
      return undefined;
    };
    await setupDispatchPlugin(host, registry, WS);
    const permission = host.permissionListeners[0] as (
      event: Parameters<typeof host.permissionListeners[number]>[0],
    ) => Promise<void> | void;
    const stranger: PermissionEvaluateEvent = {
      sessionID: "ses_stranger",
      agent: "writer",
      action: "edit",
      resources: [target],
      effect: undefined,
      message: undefined,
    };
    await permission(stranger);
    assert.equal(stranger.effect, "deny");
    assert.equal(stranger.message, "G3-NO-APPROVAL");
    assert.notEqual(
      registry.findLiveApproval("edit", [target]),
      undefined,
      "the unrelated denial consumes nothing: the record stays live",
    );
    const child: PermissionEvaluateEvent = {
      sessionID: "ses_child",
      agent: "writer",
      action: "edit",
      resources: [target],
      effect: undefined,
      message: undefined,
    };
    await permission(child);
    assert.equal(child.effect, "allow");
    assert.equal(child.message, "G3-APPROVED");
    const stored = registry.snapshot().records.find((r) => r.approvalId === issued.approvalId);
    assert.equal(stored?.consumedBySessionID, "ses_child", "the allow stamps the consuming session");
  });
});
