// dispatch-jij: shell-internal prefix keywords + git-network subcommands
// (Horowitz 5wk re-review GAPS-A, probed live through the full gate).
//
// Part 1 — prefix keywords: `command`/`time`/`builtin` join
// SHELL_INTERPRETER_HEADS (same tier as the already-listed
// `exec`/`eval`/`source` family — pinned below). `command git-clean -fdx`
// executed while the head gate saw only `command`; `time`/`builtin` fail
// the same way (`builtin` fails harmlessly at runtime, the gate must still
// deny). Decision: deny-list the prefix head, NOT the next token as the
// effective head — simpler, fail-closed. Known over-deny (F-4 precedent):
// benign `time ls` denies too: documented, not a defect.
//
// Part 2 — git-network forms: head `git` + any-token subcommand,
// quote-stripped, reusing the git-clean rule's one-rule shape (token-set
// extension, same DESTRUCTIVE channel): `daemon` (listener serving the
// workspace repo) + spaced `receive-pack`/`upload-pack`/`upload-archive`
// (dashed forms already deny interpreter-tier). Known over-deny
// (same class as `git add clean`): `git add daemon` denies too.
//
// Matrix style follows v2-shell-5wk.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const INTERPRETER = "G3-SHELL-DENY-INTERPRETER";
const DESTRUCTIVE = "G3-SHELL-DENY-DESTRUCTIVE";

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

describe("dispatch-jij PART 1: writer denies the prefix-keyword bypass forms", () => {
  for (const command of [
    "command git-clean -fdx",
    "time rm -rf /",
    "builtin rm x",
    "command python -c 1",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies uppercase COMMAND (lowercase-first composes)", () => {
    assertShellDenies("writer", "COMMAND git-clean -fdx", INTERPRETER);
  });

  it("over-deny (fail-closed, documented): benign time ls denies too", () => {
    assertShellDenies("writer", "time ls", INTERPRETER);
  });
});

describe("dispatch-jij PART 1: exec/eval/source family already listed (pin)", () => {
  for (const command of ["exec rm x", "eval echo hi", "source foo.sh"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }
});

describe("dispatch-jij PART 1 SEAT SCOPE: interpreter-tier binds every seat", () => {
  for (const agent of ["seeker", "expert", "dispatcher"]) {
    it(`${agent} denies the keyword heads as INTERPRETER`, () => {
      for (const command of [
        "command git-clean -fdx",
        "time rm -rf /",
        "builtin rm x",
        "command python -c 1",
        "time ls",
      ]) {
        assertShellDenies(agent, command, INTERPRETER);
      }
    });
  }
});

describe("dispatch-jij PART 2: writer denies the git-network subcommands", () => {
  for (const command of [
    "git daemon",
    "git receive-pack x",
    "git upload-pack x",
    "git upload-archive x",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, DESTRUCTIVE);
    });
  }

  it("writer denies quoted-subcommand daemon (git \"daemon\")", () => {
    assertShellDenies("writer", 'git "daemon"', DESTRUCTIVE);
  });

  it('writer denies adjacent-quote concat daemon (git "da"emon)', () => {
    assertShellDenies("writer", 'git "da"emon', DESTRUCTIVE);
  });

  it("writer denies adjacent-quote concat upload-pack (git 'uploa'd-pack x)", () => {
    assertShellDenies("writer", "git 'uploa'd-pack x", DESTRUCTIVE);
  });

  it('writer denies adjacent-quote concat clean (git "cle"an)', () => {
    assertShellDenies("writer", 'git "cle"an', DESTRUCTIVE);
  });

  it("writer denies global-option-prefixed daemon (git -C . daemon)", () => {
    assertShellDenies("writer", "git -C . daemon", DESTRUCTIVE);
  });

  it("writer denies absolute-path git daemon via the basename leg", () => {
    assertShellDenies("writer", "/usr/bin/git daemon", DESTRUCTIVE);
  });

  it("over-deny (fail-closed, documented): a path operand named daemon denies too", () => {
    assertShellDenies("writer", "git add daemon", DESTRUCTIVE);
  });

  it('over-deny (fail-closed, documented): quoted multi-word fragment denies too', () => {
    assertShellDenies("writer", 'git commit -m "clean up"', DESTRUCTIVE);
  });

  it("seeker/expert/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    for (const command of ["git daemon", "git receive-pack x", "git upload-pack x"]) {
      assertShellDenies("seeker", command, "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies("expert", command, "G3-SHELL-DENY-UNCLASSIFIABLE");
      assertShellDenies("dispatcher", command, "G3-SHELL-DENY-TYPED-ONLY");
    }
  });
});

describe("dispatch-jij ALLOWS: pre-existing writer flows stay green", () => {
  it("writer git metadata + pilot flows still allow", () => {
    for (const command of [
      "git status --short",
      "git log --oneline",
      "git diff",
      "git add -A .",
      "git commit -m x",
      "git push",
    ]) {
      assertShellAllows("writer", command);
    }
  });

  it("writer test-runner allowance still allows", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bunx tsc --noEmit");
  });
});
