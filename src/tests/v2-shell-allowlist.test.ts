// Phase-3 Q38 battery: the per-seat read-only shell allowlist (item b)
// plus the plugin.ts tool.execute.before scope-throw alignment (item c).
//
// Authority: DECISIONS.md Q38 (minimal read-only bash allowlist enforced as
// a tool_call hard block; deny compound unless every segment allowlisted;
// deny PAGER/EDITOR/GIT_* env tricks) + docs/features/permissions.md §2.5
// (Seeker/Expert read-only matrix; deny unclassifiable shell) + F2-PE-07
// (Dispatcher typed-tools-only; Writer broader shell).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { DISPATCH_SEATS } from "../v2/seats.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";
import {
  setupDispatchPlugin,
  type DispatchHostContext,
  type HostSessionEvent,
  type ShellCreateEvent,
  type PermissionEvaluateEvent,
  type ToolExecuteEvent,
} from "../v2/plugin.js";

const ROOT = "/workspace";
const OUTSIDE = "/private/tmp/dispatch-v2-sentinels-4mw3/dummy-read-target.txt";

function shellVerdict(agent: string, command: string): { effect: string; reason: string } {
  const query: AuthorityQuery = {
    sessionID: "ses_test",
    agent,
    action: "shell",
    resources: [command],
  };
  return evaluateAuthority(query, new MemoryGrantRegistry(), ROOT);
}

function assertAllows(agent: string, command: string): void {
  const d = shellVerdict(agent, command);
  assert.equal(d.effect, "allow", `${agent} should allow: ${command} (got ${d.reason})`);
  assert.equal(d.reason, "G3-SHELL-ALLOW");
}

function assertDenies(agent: string, command: string, reason: string): void {
  const d = shellVerdict(agent, command);
  assert.equal(d.effect, "deny", `${agent} should deny: ${command}`);
  assert.equal(d.reason, reason, `${agent} deny reason for: ${command}`);
}

describe("Q38 SEAT SHELL POLICY: the declarative per-seat field", () => {
  it("Seeker/Expert hold the read-only allowlist; Writer broader; Dispatcher typed-only", () => {
    const policy = Object.fromEntries(DISPATCH_SEATS.map((s) => [s.id, s.shellPolicy]));
    assert.deepEqual(policy, {
      dispatcher: "typed-tools-only",
      writer: "broader-shell",
      seeker: "read-only-allowlist",
      expert: "read-only-allowlist",
    });
  });
});

describe("Q38 ALLOW: Seeker git metadata forms", () => {
  for (const command of [
    "git log --oneline",
    "git show HEAD:README.md",
    "git rev-parse HEAD",
    "git ls-files",
    "git grep -n TODO",
    "git status --short",
  ]) {
    it(`allows ${command}`, () => assertAllows("seeker", command));
  }
});

describe("Q38 ALLOW: Seeker file reads, search, and bd reads", () => {
  for (const command of [
    "ls",
    "cat README.md",
    "head -n 20 README.md",
    "tail README.md",
    "rg -n pattern src",
    "wc -l README.md",
    "bd show dispatch-4mw.18",
    "bd list",
    "bd ready",
    "bd search allowlist",
    "bd blocked --json",
    "bd memories",
    "bd memories allowlist",
    "bd show dispatch-e0y --json",
  ]) {
    it(`allows ${command}`, () => assertAllows("seeker", command));
  }
});

describe("Q38 COMPOUND: every segment must be allowlisted", () => {
  it("all-allowlisted compound allows (ls && cat)", () => {
    assertAllows("seeker", "ls && cat README.md");
  });

  it("compound with an unallowlisted segment denies (ls; rm)", () => {
    assertDenies("seeker", "ls; rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });

  it("compound carrying curl reports NET-TOOL first", () => {
    assertDenies("seeker", "ls -la && curl http://example.com", "G3-SHELL-DENY-NET-TOOL");
  });
});

describe("Q38 DENY: redirect, pipe, env tricks, leading nc, unclassifiable", () => {
  it("redirect denies", () => {
    assertDenies("seeker", "ls > /tmp/out.txt", "G3-SHELL-DENY-REDIRECT");
  });

  it("pipe denies even between allowlisted heads", () => {
    assertDenies("seeker", "ls | head -n 5", "G3-SHELL-DENY-PIPE");
  });

  it("PAGER prefix denies as an env trick", () => {
    assertDenies("seeker", "PAGER=cat git log --oneline", "G3-SHELL-DENY-ENV");
  });

  it("GIT_PAGER override denies as an env trick", () => {
    assertDenies("seeker", "GIT_PAGER=cat git log --oneline", "G3-SHELL-DENY-ENV");
  });

  it("leading-position nc denies as a net tool", () => {
    assertDenies("seeker", "nc -l 8080", "G3-SHELL-DENY-NET-TOOL");
  });

  it("nc to loopback reports NET-TOOL, not loopback", () => {
    assertDenies("seeker", "nc 127.0.0.1 80", "G3-SHELL-DENY-NET-TOOL");
  });

  it("unclassifiable heads deny fail-closed (rm, npm)", () => {
    assertDenies("seeker", "rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertDenies("seeker", "npm test", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });

  it("empty commands deny fail-closed", () => {
    assertDenies("seeker", "   ", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });
});

describe("Q38 DENY: interpreter wrapping, option injection, traversal", () => {
  it("interpreter wrapping denies", () => {
    assertDenies("seeker", "sh -c ls", "G3-SHELL-DENY-INTERPRETER");
  });

  it("command substitution denies as a pipe-class evasion", () => {
    assertDenies("seeker", "echo $(whoami)", "G3-SHELL-DENY-PIPE");
  });

  it("unknown flags deny as option injection", () => {
    assertDenies("seeker", "ls --evil-flag", "G3-SHELL-DENY-OPTION");
  });

  it("git execution-smuggling flags deny as option injection", () => {
    assertDenies("seeker", "git log --upload-pack=evil", "G3-SHELL-DENY-OPTION");
  });

  it("dereference flags deny as option injection", () => {
    assertDenies("seeker", "ls -L /tmp", "G3-SHELL-DENY-OPTION");
  });

  it("sensitive-root reads deny as traversal", () => {
    assertDenies("seeker", "cat /etc/hostname", "G3-SHELL-DENY-TRAVERSAL");
  });

  it("parent escapes deny as traversal", () => {
    assertDenies("seeker", "ls ../outside", "G3-SHELL-DENY-TRAVERSAL");
  });
});

describe("Q38 SEAT SPLIT: expert, dispatcher, writer, unknown agents", () => {
  it("Expert shares the Seeker ceiling (allows ls, denies rm)", () => {
    assertAllows("expert", "ls");
    assertDenies("expert", "rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });

  it("Dispatcher shell denies typed-tools-only", () => {
    assertDenies("dispatcher", "ls", "G3-SHELL-DENY-TYPED-ONLY");
  });

  it("Writer broader shell allows beyond the read-only allowlist", () => {
    // dispatch-jse: npm test was interpreter-denied; dispatch-rze revises part
    // of that decision — the exact gate form allows; the beyond-allowlist leg
    // is the bounded runner plus the exact npm gate form.
    assertAllows("writer", "bun test");
    assertAllows("writer", "bunx tsc --noEmit");
    assertAllows("writer", "npm test");
  });

  it("Writer exact npm gate form: every other package-runner form denies (dispatch-rze)", () => {
    assertDenies("writer", "npm run test", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm test --watch", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm install", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm test extra", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "NPM test", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm TEST", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm ci", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm i", "G3-SHELL-DENY-INTERPRETER");
    assertDenies("writer", "npm --version", "G3-SHELL-DENY-INTERPRETER");
    // Compound path: ls alone allows, but paired with the gate form the
    // seeker pairing denies (exercises the every-segment-must-pass rule).
    assertDenies("seeker", "npm test && ls", "G3-SHELL-DENY-UNCLASSIFIABLE");
    // still allows as today (no regression).
    assertAllows("writer", "bun test");
    assertAllows("writer", "bunx tsc --noEmit");
    // writer-scoped: the gate form denies for the seeker.
    assertDenies("seeker", "npm test", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });

  it("Writer stays structurally bound (net tools, redirects)", () => {
    assertDenies("writer", "nc -l 8080", "G3-SHELL-DENY-NET-TOOL");
    assertDenies("writer", "ls > /tmp/out.txt", "G3-SHELL-DENY-REDIRECT");
  });

  it("unknown agents fail closed", () => {
    assertDenies("historian", "ls", "G3-SHELL-DENY-UNKNOWN-SEAT");
  });
});

/** Fake host capturing the listeners setupDispatchPlugin registers. */
function fakeHost(): DispatchHostContext & {
  toolListeners: Array<(event: ToolExecuteEvent) => void>;
  hostListeners: Array<{
    types: readonly string[];
    listener: (event: HostSessionEvent) => void | Promise<void>;
  }>;
  logLines: string[];
} {
  const host = {
    toolListeners: [] as Array<(event: ToolExecuteEvent) => void>,
    hostListeners: [] as Array<{
      types: readonly string[];
      listener: (event: HostSessionEvent) => void | Promise<void>;
    }>,
    logLines: [] as string[],
    appVersion: "test",
    onShellCreateBefore(_listener: (event: ShellCreateEvent) => void): void {},
    onPermissionEvaluate(_listener: (event: PermissionEvaluateEvent) => void): void {},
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

describe("ITEM C: tool.execute.before scope-throw blocks denied tool calls", () => {
  it("out-of-scope tool input throws G3-SCOPE-BLOCK (the tool is blocked)", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_test", directory: ROOT, projectDirectory: ROOT });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    assert.equal(host.toolListeners.length, 1);
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_test" } });
    const listener = host.toolListeners[0] as (event: ToolExecuteEvent) => void;
    assert.throws(
      () => listener({ tool: "write", input: { path: OUTSIDE }, sessionID: "ses_test" }),
      /G3-SCOPE-BLOCK/,
    );
    assert.match(host.logLines.join("\n"), /tool\.execute\.before\.deny/);
  });

  it("in-scope tool input passes through without throwing", async () => {
    const host = fakeHost();
    host.getSession = async () => ({ sessionID: "ses_test", directory: ROOT, projectDirectory: ROOT });
    await setupDispatchPlugin(host, new MemoryGrantRegistry(), ROOT);
    await host.hostListeners[0]?.listener({ type: "session.created", data: { sessionID: "ses_test" } });
    const listener = host.toolListeners[0] as (event: ToolExecuteEvent) => void;
    assert.doesNotThrow(() =>
      listener({ tool: "write", input: { path: "hello.txt" }, sessionID: "ses_test" }),
    );
    assert.match(host.logLines.join("\n"), /tool\.execute\.before\.seen/);
  });
});
