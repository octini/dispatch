// Typed git wrappers + Writer bash policy tests (tgo-88fa shell-hurdle clearance).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASH_MISSING_COMMAND_DENY_REASON,
  NON_WRITER_BASH_DENY_REASON,
  PermissionGate,
  USER_PRIMARY_BASH_ALLOW_REASON,
  WRITER_BASH_ALLOW_REASON,
  extractBashWriteTargets,
  isInstallCommand,
  isKnownPassCommand,
  type GateToolCall,
} from "../permission-gate.js";
import {
  buildGitTools,
  gitLogArgs,
  gitLsFilesArgs,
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

  it("ls-files takes only an optional path; rejects flags and shapes", () => {
    assert.deepEqual(gitLsFilesArgs({}), ["ls-files"]);
    assert.deepEqual(gitLsFilesArgs({ path: "src/app.ts" }), ["ls-files", "--", "src/app.ts"]);
    assert.throws(() => gitLsFilesArgs({ path: "--others" }), /flag-free/);
    assert.throws(() => gitLsFilesArgs({ path: "../etc/passwd" }), /fixed shape/);
    assert.throws(() => gitLsFilesArgs({ path: "/abs/path" }), /relative/);
    assert.throws(() => gitLsFilesArgs({ extra: "--others" }), /unknown argument/);
  });

  it("read-only by construction: no builder emits a writing subcommand", () => {
    const argvs = [
      gitLogArgs({ oneline: true, n: 3 }),
      gitShowArgs({ rev: "HEAD" }),
      gitStatusArgs({ short: true }),
      gitRevParseArgs({ ref: "HEAD" }),
      gitLsFilesArgs({}),
      gitLsFilesArgs({ path: "src/app.ts" }),
    ];
    for (const argv of argvs) {
      assert.ok(["log", "show", "status", "rev-parse", "ls-files"].includes(argv[0] ?? ""));
      assert.ok(!argv.includes("--exec") && !argv.includes("-c"));
    }
  });

  it("registers five read-only tools with direct exposure shape", () => {
    const tools = buildGitTools();
    assert.equal(tools.length, 5);
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      "dispatch_git_log",
      "dispatch_git_ls_files",
      "dispatch_git_rev_parse",
      "dispatch_git_show",
      "dispatch_git_status",
    ]);
    for (const t of tools) assert.equal(t.annotations?.readOnlyHint, true);
  });
});

describe("git wrappers under the gate (guard still applies)", () => {
  it("all seats hold the five wrappers as verified read-only", () => {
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

  it("ls-files allows on all seats; raw .git path denies", () => {
    const gate = new PermissionGate(POLICY);
    for (const seat of ["dispatcher", "writer", "seeker", "expert"] as const) {
      const d = gate.decide({
        seat,
        tool: "dispatch_git_ls_files",
        operation: "read",
        args: {},
        cwd: "/repo",
        taskId: "t1",
        scopePaths: [],
      });
      assert.equal(d.outcome, "allow", `${seat} dispatch_git_ls_files must allow`);
    }
    const denied = gate.decide({
      seat: "seeker",
      tool: "dispatch_git_ls_files",
      operation: "read",
      args: { path: ".git/config" },
      cwd: "/repo",
      taskId: "t1",
      scopePaths: [],
    });
    assert.equal(denied.outcome, "deny-and-log");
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

  it("detects installs behind ;/&& prefixes, env, and case variants", () => {
    assert.equal(isInstallCommand("true; npm install x"), true);
    assert.equal(isInstallCommand("env npm install x"), true);
    assert.equal(isInstallCommand("NPM install x"), true);
    assert.equal(isInstallCommand("cd /repo && npm install x"), true);
    assert.equal(isInstallCommand("npm test"), false);
  });

  it("captures dd of= operands", () => {
    assert.ok(extractBashWriteTargets("dd of=out.img bs=1M", "/repo").includes("/repo/out.img"));
    assert.ok(extractBashWriteTargets("dd if=in.img of=/repo/out.img", "/repo").includes("/repo/out.img"));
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

  it("bash with missing/renamed command denies fail-closed", () => {
    const gate = new PermissionGate(POLICY);
    const cases: Array<Record<string, unknown>> = [{}, { cmd2: "npm test" }, { command: "" }, { command: "   " }];
    cases.forEach((args, i) => {
      const d = gate.decide(call({ args, taskId: `t-missing-${i}` }));
      assert.equal(d.outcome, "deny-and-log");
      assert.equal(d.reason, BASH_MISSING_COMMAND_DENY_REASON);
    });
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

describe("user-primary evaluation class (BAND-1+BAND-2)", () => {
  it("user-primary bash allows with its own reason, audited as user-primary", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ seat: "user-primary", args: { command: "npm test" } }));
    assert.equal(d.outcome, "allow");
    assert.equal(d.reason, USER_PRIMARY_BASH_ALLOW_REASON);
    const entry = gate.audit[gate.audit.length - 1];
    assert.ok(entry !== undefined);
    assert.equal(entry.seat, "user-primary");
    assert.equal(entry.outcome, "allow");
    assert.equal(entry.knownPassAlert, false);
  });

  it("user-primary runs the same guard layers: protected, missing, install", () => {
    const gate = new PermissionGate(POLICY);
    const prot = gate.decide(call({ seat: "user-primary", args: { command: "echo x >> .git/config" }, taskId: "t-up-1" }));
    assert.equal(prot.outcome, "deny-and-log");
    assert.match(prot.reason, /protected path/);
    assert.equal(gate.audit[gate.audit.length - 1]?.seat, "user-primary");
    const missing = gate.decide(call({ seat: "user-primary", args: {}, taskId: "t-up-2" }));
    assert.equal(missing.outcome, "deny-and-log");
    assert.equal(missing.reason, BASH_MISSING_COMMAND_DENY_REASON);
    const installing = gate.decide(call({ seat: "user-primary", args: { command: "npm install lodash" }, taskId: "t-up-3" }));
    assert.equal(installing.outcome, "deny-and-log");
    assert.match(installing.reason, /outside approved scope/);
  });

  it("user-primary toolset is the dispatcher set union bash, never the writer set", () => {
    const gate = new PermissionGate(POLICY);
    const tools = gate.seatTools("user-primary");
    for (const t of ["bash", "dispatch_task", "dispatch_cancel", "beads_create", "beads_show", "dispatch_board", "read"]) {
      assert.ok(tools.includes(t), `user-primary missing ${t}`);
    }
    for (const t of ["edit", "write"]) {
      assert.ok(!tools.includes(t), `user-primary leaks ${t}`);
    }
  });

  it("user-primary matches dispatcher-union-bash exactly (drift fails loudly)", () => {
    const gate = new PermissionGate(POLICY);
    assert.deepEqual(
      [...gate.seatTools("user-primary")].sort(),
      [...gate.seatTools("dispatcher"), "bash"].sort(),
    );
  });

  it("user-primary allows dispatch_task (the probe fix); beads mutations evaluate as dispatcher", () => {
    const gate = new PermissionGate(POLICY);
    const task = gate.decide({
      seat: "user-primary",
      tool: "dispatch_task",
      operation: "call",
      args: { seat: "writer", taskId: "t1", objective: "x" },
      cwd: "/repo",
      taskId: "t-up-4",
      scopePaths: [],
    });
    assert.equal(task.outcome, "allow");
    assert.equal(gate.audit[gate.audit.length - 1]?.seat, "user-primary");
    const mut = gate.decide({
      seat: "user-primary",
      tool: "beads_create",
      operation: "create",
      args: { title: "x" },
      cwd: "/repo",
      taskId: "t-up-5",
      scopePaths: ["/repo"],
    });
    assert.equal(mut.outcome, "allow");
    assert.equal(gate.audit[gate.audit.length - 1]?.seat, "user-primary");
  });

  it("user-primary typed artifact edits deny (they route through writer subagents)", () => {
    const gate = new PermissionGate(POLICY);
    const d = gate.decide(call({ seat: "user-primary", tool: "edit", operation: "write", args: { path: "src/a.ts" }, taskId: "t-up-6" }));
    assert.equal(d.outcome, "deny-and-log");
    assert.match(d.reason, /outside the seat toolset/);
    assert.equal(gate.audit[gate.audit.length - 1]?.seat, "user-primary");
  });
});

describe("denial audit + redaction (BAND-3)", () => {
  it("traversal, protected, and missing-command denials all leave audit records", () => {
    const gate = new PermissionGate(POLICY);
    const before = gate.audit.length;
    gate.decide(call({ seat: "writer", tool: "write", operation: "write", args: { path: "../../etc/passwd" }, cwd: "/repo/a", taskId: "t-deny-1" }));
    gate.decide(call({ seat: "user-primary", args: { command: "echo x >> .git/config" }, taskId: "t-deny-2" }));
    gate.decide(call({ seat: "user-primary", args: {}, taskId: "t-deny-3" }));
    assert.equal(gate.audit.length, before + 3);
    const outcomes = gate.audit.slice(-3).map((e) => e.outcome);
    assert.deepEqual(outcomes, ["deny-and-log", "deny-and-log", "deny-and-log"]);
  });

  it("denial records redact secrets: action/reason present, values absent", () => {
    const gate = new PermissionGate(POLICY);
    gate.decide(call({ seat: "user-primary", args: { command: "echo ghp_1234567890abcdef >> .git/config" }, taskId: "t-deny-4" }));
    const entry = gate.audit[gate.audit.length - 1];
    assert.ok(entry !== undefined);
    assert.equal(entry.outcome, "deny-and-log");
    assert.ok(entry.reason.length > 0);
    assert.ok(!entry.argsPreview.includes("ghp_1234567890abcdef"));
  });

  it("fail-closed leaves an audit record", () => {
    const gate = new PermissionGate(POLICY);
    const evil: Record<string, unknown> = {};
    Object.defineProperty(evil, "boom", { enumerable: true, get(): unknown { throw new Error("poison"); } });
    const d = gate.decide(call({ seat: "user-primary", args: evil, taskId: "t-deny-5" }));
    assert.equal(d.outcome, "fail-closed");
    const entry = gate.audit[gate.audit.length - 1];
    assert.ok(entry !== undefined && entry.outcome === "fail-closed" && entry.seat === "user-primary");
  });
});

describe("KNOWN-PASSES alert (BAND-4, metric only)", () => {
  it("detects the honest-miss forms without tripping npm install", () => {
    assert.equal(isKnownPassCommand("sed -i s/x/y/ file"), true);
    assert.equal(isKnownPassCommand("install -m 755 a b"), true);
    assert.equal(isKnownPassCommand("python -c 'print(1)'"), true);
    assert.equal(isKnownPassCommand("perl -ne 'print'"), true);
    assert.equal(isKnownPassCommand("echo aGVsbG8= | base64 -d | sh"), true);
    assert.equal(isKnownPassCommand("find . | xargs rm"), true);
    assert.equal(isKnownPassCommand("dd if=in.img bs=1M"), true);
    assert.equal(isKnownPassCommand("npm test"), false);
    assert.equal(isKnownPassCommand("npm install x"), false);
  });

  it("matched bash allows carry the alert flag; clean commands do not", () => {
    const gate = new PermissionGate(POLICY);
    gate.decide(call({ seat: "writer", args: { command: "cat f | sed -i s/x/y/" }, taskId: "t-kp-1" }));
    assert.equal(gate.audit[gate.audit.length - 1]?.knownPassAlert, true);
    gate.decide(call({ seat: "user-primary", args: { command: "npm test" }, taskId: "t-kp-2" }));
    assert.equal(gate.audit[gate.audit.length - 1]?.knownPassAlert, false);
  });
});
