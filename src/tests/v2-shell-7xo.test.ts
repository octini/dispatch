// dispatch-7xo: absolute-path head invocation bypasses the writer shell deny
// lists (Horowitz uw1 review, HIGH, pre-existing).
//
// Locks the basename-normalized deny: when the head contains "/", both the
// full head and the basename hit SHELL_INTERPRETER_HEADS and
// WRITER_EXTRA_DENIED_HEADS, while the runner allowance and the
// read-only allowlist stay full-head exact (no allow-surface expansion —
// the fail-open direction — and fail-closed runner absolute paths).
// `env` needs no addition: it is already an interpreter head (Q38), so
// `/usr/bin/env ...` denies via the basename leg.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const BUN_ABS = `${os.homedir()}/.bun/bin/bun test`;

function shellAs(agent: string, command: string): { effect: string; reason: string } {
  const query: AuthorityQuery = {
    sessionID: "ses_test",
    agent,
    action: "shell",
    resources: [command],
  };
  return evaluateAuthority(query, new MemoryGrantRegistry(), ROOT);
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

describe("dispatch-7xo WRITER: absolute-path interpreter invocations deny", () => {
  for (const command of [
    "/bin/sh evil.sh",
    "/usr/bin/python x.py",
    "/usr/bin/env python x.py",
    "/usr/bin/gawk 'BEGIN{system(\"id\")}'",
  ]) {
    it(`writer denies ${command} (INTERPRETER via basename)`, () => {
      assertShellDenies("writer", command, "G3-SHELL-DENY-INTERPRETER");
    });
  }

  it("writer denies /bin/bash -c ls (basename interpreter leg, before the -c flag rule)", () => {
    assertShellDenies("writer", "/bin/bash -c ls", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies /usr/bin/env python x.py because env is a listed interpreter head", () => {
    assertShellDenies("writer", "/usr/bin/env python x.py", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "env python x.py", "G3-SHELL-DENY-INTERPRETER");
  });
});

describe("dispatch-7xo RUNNER FAIL-CLOSED: absolute-path runner forms deny", () => {
  it(`writer denies ${BUN_ABS} (exact-head allowance only; basename bun is interpreter-listed)`, () => {
    assertShellDenies("writer", BUN_ABS, "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies /usr/local/bin/bunx tsc --noEmit (basename bunx is extra-denied)", () => {
    assertShellDenies("writer", "/usr/local/bin/bunx tsc --noEmit", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer still allows the plain-head runner forms (no regression)", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bunx tsc --noEmit");
  });
});

describe("dispatch-7xo ALLOWLIST: no expansion to absolute-path heads", () => {
  it("seeker/expert plain-head allows still work", () => {
    assertShellAllows("seeker", "cat README.md");
    assertShellAllows("expert", "rg -n pattern src");
  });

  it("seeker/expert absolute-path forms of allowlisted heads deny (UNCLASSIFIABLE)", () => {
    assertShellDenies("seeker", "/bin/cat README.md", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertShellDenies("expert", "/usr/bin/rg -n pattern src", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });
});

describe("dispatch-7xo CASE: basename composes with lowercase normalization", () => {
  it("writer denies /BIN/SH evil.sh", () => {
    assertShellDenies("writer", "/BIN/SH evil.sh", "G3-SHELL-DENY-INTERPRETER");
  });
});
