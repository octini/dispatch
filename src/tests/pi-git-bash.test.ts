// Typed git wrappers + Writer bash policy tests (tgo-88fa shell-hurdle clearance).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  NON_WRITER_BASH_DENY_REASON,
  PermissionGate,
  WRITER_BASH_ALLOW_REASON,
  extractBashWriteTargets,
  isInstallCommand,
  type GateToolCall,
} from "../permission-gate.js";
import {
  buildGitTools,
  gitLogArgs,
  gitRevParseArgs,
  gitShowArgs,
  gitStatusArgs,
} from "../pi-git.js";
import type { PolicyConfig } from "../config.js";

const POLICY: PolicyConfig = { revision: "test-git-bash", protectedPaths: [], scopedExceptions: [] };

function call(over: Partial<GateToolCall>): GateToolCall {
  return {
    seat: "writer",
    tool: "bash",
    operation: "arbitrary-mutation",
    args: { command: "npm test" },
    cwd: "/repo",
    taskId: "t-git-bash",
    scopePaths: [],
    ...over,
  };
}

describe("git wrapper arg validation (fixed shapes only)", () => {
  it("log builds the fixed argv; rejects arbitrary flags and shapes", () => {
    assert.deepEqual(gitLogArgs({}), ["log"]);
    assert.deepEqual(gitLogArgs({ oneline: true, n: 5, path: "src/app.ts" }), ["log", "--oneline", "-n", "5", "--", "src/app.ts"]);
    assert.throws(() => gitLogArgs({ oneline: true, extra: "--all" }), /unknown argument/);
    assert.throws(() => gitLogArgs({ n: 500 }), /1\.\.100/);
    assert.throws(() => gitLogArgs({ n: "5" }), /1\.\.100/);
    assert.throws(() => gitLogArgs({ path: "--all" }), /flag-free/);
    assert.throws(() => gitLogArgs({ path: "../etc/passwd" }), /fixed shape/);
    assert.throws(() => gitLogArgs({ path: "/abs/path" }), /relative/);
    assert.throws(() => gitLogArgs({ oneline: "yes" }), /boolean/);
  });

  it("show supports rev and rev:path; rejects flag-shaped revs", () => {
    assert.deepEqual(gitShowArgs({ rev: "HEAD" }), ["show", "HEAD"]);
    assert.deepEqual(gitShowArgs({ rev: "abc123", path: "README.md" }), ["show", "abc123:README.md"]);
    assert.throws(() => gitShowArgs({ rev: "--stat" }), /flag-free/);
    assert.throws(() => gitShowArgs({ rev: "HEAD; rm -rf" }), /fixed shape/);
    assert.throws(() => gitShowArgs({}), /rev must be/);
  });

  it("status takes only the short flag; rev-parse takes only a ref", () => {
    assert.deepEqual(gitStatusArgs({}), ["status"]);
    assert.deepEqual(gitStatusArgs({ short: true }), ["status", "--short"]);
    assert.throws(() => gitStatusArgs({ short: "--short" }), /boolean/);
    assert.deepEqual(gitRevParseArgs({ ref: "HEAD" }), ["rev-parse", "HEAD"]);
    assert.throws(() => gitRevParseArgs({ ref: "-u" }), /flag-free/);
  });

  it("read-only by construction: no builder emits a writing subcommand", () => {
    const argvs = [
      gitLogArgs({ oneline: true, n: 3 }),
      gitShowArgs({ rev: "HEAD" }),
      gitStatusArgs({ short: true }),
      gitRevParseArgs({ ref: "HEAD" }),
    ];
    for (const argv of argvs) {
      assert.ok(["log", "show", "status", "rev-parse"].includes(argv[0] ?? ""));
      assert.ok(!argv.includes("--exec") && !argv.includes("-c"));
    }
  });

  it("registers four read-only tools with direct exposure shape", () => {
    const tools = buildGitTools();
    assert.equal(tools.length, 4);
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      "dispatch_git_log",
      "dispatch_git_rev_parse",
      "dispatch_git_show",
      "dispatch_git_status",
    ]);
    for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true);
  });
});

describe("git wrappers under the gate (guard still applies)", () => {
  it("all seats hold the four wrappers as verified read-only", () => {
    const gate = new PermissionGate(POLICY);
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      const d = gate.decide({
        seat,
        tool: "dispatch_git_log",
        operation: "read",
        args: { oneline: true },
        cwd: "/repo",
        taskId: "t1",
        scopePaths: [],
      });
      assert.equal(d.outcome, "allow", `${seat} dispatch_git_log must allow`);
    }
  });

  it("raw .git targets deny on the wrappers like any other read", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide({
      seat: "seeker",
      tool: "dispatch_git_show",
      operation: "read",
      args: { rev: "HEAD", path: ".git/config" },
      cwd: "/repo",
      taskId: "t1",
      scopePaths: [],
    });
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /raw \.git/);
  });
});

describe("bash write-target extraction (best-effort static)", () => {
  it("captures redirect, rm/mv/tee operands, and install synthesis", () => {
    assert.ok(extractBashWriteTargets("echo x >> .git/config", "/repo").includes("/repo/.git/config"));
    assert.ok(extractBashWriteTargets("rm -rf .git/refs/heads/x", "/repo").includes("/repo/.git/refs/heads/x"));
    assert.ok(extractBashWriteTargets("rg foo | tee out.txt", "/repo").includes("/repo/out.txt"));
    assert.ok(extractBashWriteTargets("npm install lodash", "/repo").includes("/repo/node_modules"));
    assert.deepEqual(extractBashWriteTargets("npm test", "/repo"), []);
  });

  it("detects install verbs", () => {
    assert.equal(isInstallCommand("npm install x"), true);
    assert.equal(isInstallCommand("npm test"), false);
    assert.equal(isInstallCommand("yarn add x"), true);
  });
});

describe("Writer bash policy", () => {
  it("writer npm test allows with the implementer-shell reason, audited", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({}));
    assert.equal(d.outcome, "allow");
    assert.equal(d.reason, WRITER_BASH_ALLOW_REASON);
    const entry = gate.audit[gate.audit.length - 1];
    assert.ok(entry !== undefined && entry.tool === "bash" && entry.outcome === "allow");
  });

  it("writer protected-path write intent denies", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ args: { command: "echo x >> .git/config" } }));
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /protected path/);
  });

  it("writer credential-file write intent denies", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ args: { command: "echo hi > .env" } }));
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /protected path/);
  });

  it("writer node_modules install outside scope denies", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ args: { command: "npm install lodash" } }));
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /outside approved scope/);
  });

  it("seeker/expert/dispatcher bash denies with the matrix reason", () => {
    const gate = new PermissionGate(POLICY);
    for (const seat of ["seeker", "expert", "dispatcher"] as const) {
      const d = gate.decide(call({ seat, args: { command: "npm test" } }));
      assert.equal(d.outcome, "deny-and-log", `${seat} bash must deny`);
      assert.equal(d.reason, NON_WRITER_BASH_DENY_REASON);
    }
  });

  it("protected write-intent denies before the seat ceiling", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ seat: "seeker", args: { command: "echo x >> .git/config" } }));
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /protected path/);
  });

  it("bash audit redacts credential-shaped command text", () => {
    const gate = new PermissionGate(POLICY);
    gate.decide(call({ args: { command: "curl -H key=ghp_1234567890abcdef x" } }));
    const entry = gate.audit[gate.audit.length - 1];
    assert.ok(entry !== undefined);
    assert.ok(!entry.argsPreview.includes("ghp_1234567890abcdef"));
    assert.ok(entry.argsPreview.includes("[redacted]"));
  });
});
