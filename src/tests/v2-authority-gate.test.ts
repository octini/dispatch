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
  logLines: string[];
} {
  const host = {
    shellListeners: [] as Array<(event: ShellCreateEvent) => void>,
    permissionListeners: [] as Array<(event: PermissionEvaluateEvent) => void | Promise<void>>,
    toolListeners: [] as Array<(event: ToolExecuteEvent) => void>,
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

  it("writer denies other interpreter and runner heads", () => {
    assertShellDenies("writer", "node src/index.js", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "npm test", "G3-SHELL-DENY-INTERPRETER");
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

  it("npj-a false-allow closed: out-of-WS approval, P outside WS, relative delivery denies on scope", () => {
    // P sits outside WS: raw WS-resolution of "file.txt" lands inside WS
    // (pre-filter passes), but the P-resolution lands on the out-of-WS
    // approval. Pre-npj the approval match would consume it (false-allow);
    // the resolved-absolute scope check denies first and leaves the record live.
    const OUT_WS = "/work";
    const OUT_P = "/outside/session";
    const OUT_ABS = `${OUT_P}/file.txt`;
    const registry = registryWith([OUT_ABS]);
    const d = evaluateAuthority(
      query({ resources: ["file.txt"], projectDirectory: OUT_P }),
      registry,
      OUT_WS,
    );
    assert.equal(d.effect, "deny");
    assert.equal(d.reason, "G3-SCOPE-BLOCK");
    assert.notEqual(registry.findLiveApproval("edit", [OUT_ABS]), undefined);
  });

  it("npj-b false-deny direction documented: WS-escaping ../ denies even when P keeps it inside", () => {
    // In-WS target whose WS-resolution escapes WS but whose P-resolution
    // stays inside: the retained WS pre-filter denies before the match path.
    // resolve(WS, "../file.txt") escapes; resolve(P, "../file.txt") lands on
    // the live approval — verdict stays DENY G3-SCOPE-BLOCK (fail-closed).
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
