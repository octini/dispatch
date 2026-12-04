// dispatch-uw1: writer shell residual hardening (Horowitz jse follow-up).
//
// Locks the deny for the residual interpreter heads (uv/uvx, r/rscript,
// julia, rake, csh/tcsh, awk/gawk/mawk/nawk, osascript, expect), the lowercase head
// normalization (NODE -e / Bun run x / Sudo python variants hit the deny),
// the bunx-path ~/$ and non-exact-tsc denies, and the two surviving
// allowances (bun test, exact bunx tsc --noEmit) with their case semantics:
// heads match case-insensitively, subcommands/operands stay exact-lowercase.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";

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

/** One representative denied form per new head (lowercase spelling). */
const NEW_HEAD_COMMANDS: Readonly<Record<string, string>> = {
  uv: "uv run foo",
  uvx: "uvx foo",
  r: "R -e 1",
  rscript: "Rscript -e 1",
  julia: "julia -e 1",
  rake: "rake test",
  csh: "csh -c ls",
  tcsh: "tcsh -c ls",
  awk: "awk '{print $1}'",
  osascript: "osascript -e 'tell application \"Finder\"'",
  expect: "expect -c 'spawn ls'",
};

/** One uppercase variant per new head (R is itself uppercase; r covers the lower leg). */
const NEW_HEAD_UPPERCASE: readonly string[] = [
  "UV run foo",
  "UVX foo",
  "r -e 1",
  "RSCRIPT -e 1",
  "JULIA -e 1",
  "RAKE test",
  "CSH -c ls",
  "TCSH -c ls",
  "AWK '{print $1}'",
  "OSASCRIPT -e 'tell application \"Finder\"'",
  "EXPECT -c 'spawn ls'",
];

describe("dispatch-uw1 NEW HEADS: writer denies every residual interpreter head", () => {
  for (const [head, command] of Object.entries(NEW_HEAD_COMMANDS)) {
    it(`writer denies ${head} (${command})`, () => {
      assertShellDenies("writer", command, "G3-SHELL-DENY-INTERPRETER");
    });
  }

  it("writer denies awk system() outright (whole-head deny, not flag-scoped)", () => {
    assertShellDenies("writer", "awk 'BEGIN {system(\"id\")}'", "G3-SHELL-DENY-INTERPRETER");
  });
});

describe("dispatch-uw1 NEW HEADS: one uppercase variant per head denies for the writer", () => {
  for (const command of NEW_HEAD_UPPERCASE) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, "G3-SHELL-DENY-INTERPRETER");
    });
  }
});

describe("dispatch-uw1 SEAT SCOPE: denies bind every seat via the interpreter-evasion rule", () => {
  for (const agent of ["seeker", "expert", "dispatcher"]) {
    it(`${agent} denies every new head as INTERPRETER`, () => {
      for (const command of Object.values(NEW_HEAD_COMMANDS)) {
        assertShellDenies(agent, command, "G3-SHELL-DENY-INTERPRETER");
      }
      for (const command of NEW_HEAD_UPPERCASE) {
        assertShellDenies(agent, command, "G3-SHELL-DENY-INTERPRETER");
      }
    });
  }
});

describe("dispatch-uw1 CASE NORMALIZATION: mixed-case variants hit the deny list", () => {
  it("writer denies NODE -e (uppercase interpreter head)", () => {
    assertShellDenies("writer", "NODE -e 1", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies Bun run x (normalized to the bun runner, non-test subcommand)", () => {
    assertShellDenies("writer", "Bun run x", "G3-SHELL-DENY-INTERPRETER");
  });

  it("writer denies Sudo python variants (normalized to the sudo head)", () => {
    assertShellDenies("writer", "Sudo python src/x.py", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "SUDO python3 -c 1", "G3-SHELL-DENY-INTERPRETER");
  });
});

describe("dispatch-uw1 BUNX PATHS: the missing jse-rule denies", () => {
  it("writer denies bunx with a ~/ operand (expansion escape)", () => {
    assertShellDenies("writer", "bunx ~/evil", "G3-SHELL-DENY-TRAVERSAL");
    assertShellDenies("writer", "bunx tsc ~/x", "G3-SHELL-DENY-TRAVERSAL");
  });

  it("writer denies bunx with a $ operand (expansion escape)", () => {
    assertShellDenies("writer", "bunx tsc $HOME/x", "G3-SHELL-DENY-TRAVERSAL");
  });

  it("writer denies bunx tsc src/foo.ts (not the exact --noEmit allowance)", () => {
    assertShellDenies("writer", "bunx tsc src/foo.ts", "G3-SHELL-DENY-INTERPRETER");
  });
});

describe("dispatch-uw1 ALLOWANCES: bun test and exact bunx tsc --noEmit stay", () => {
  it("writer allows bun test (zero and relative paths)", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bun test src/foo.test.ts");
  });

  it("writer allows exact bunx tsc --noEmit", () => {
    assertShellAllows("writer", "bunx tsc --noEmit");
  });

  it("head match is case-insensitive: Bun test allows", () => {
    assertShellAllows("writer", "Bun test");
    assertShellAllows("writer", "Bun test src/a.test.ts");
  });

  it("subcommands stay exact: BUN TEST / bun TEST deny (fail-closed near-miss)", () => {
    assertShellDenies("writer", "BUN TEST", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bun TEST", "G3-SHELL-DENY-INTERPRETER");
  });

  it("bunx operands stay exact: bunx TSC --noEmit denies, --NOEMIT denies as OPTION", () => {
    assertShellDenies("writer", "bunx TSC --noEmit", "G3-SHELL-DENY-INTERPRETER");
    assertShellDenies("writer", "bunx tsc --NOEMIT", "G3-SHELL-DENY-OPTION");
  });
});

describe("dispatch-uw1 FIX BATCH (Horowitz): uppercase net tools deny", () => {
  it("writer denies uppercase net-tool heads (NC/CURL/WGET)", () => {
    assertShellDenies("writer", "NC -l 8080", "G3-SHELL-DENY-NET-TOOL");
    assertShellDenies("writer", "CURL https://example.com", "G3-SHELL-DENY-NET-TOOL");
    assertShellDenies("writer", "WGET -q https://example.com", "G3-SHELL-DENY-NET-TOOL");
  });

  it("seeker NC -l 8080 reports NET-TOOL (was UNCLASSIFIABLE before the /i fix)", () => {
    assertShellDenies("seeker", "NC -l 8080", "G3-SHELL-DENY-NET-TOOL");
  });
});

describe("dispatch-uw1 FIX BATCH (Horowitz): mixed-case sensitive roots deny", () => {
  for (const command of ["cat /ETC/hosts", "cat /ETC/sudoers", "cat /ETC/ssh/ssh_host_key"]) {
    it(`denies ${command} for seeker/expert/writer (TRAVERSAL)`, () => {
      for (const agent of ["seeker", "expert", "writer"]) {
        assertShellDenies(agent, command, "G3-SHELL-DENY-TRAVERSAL");
      }
    });
  }

  it("/dev/null exemption still allows under /i (lowercase and uppercase)", () => {
    assertShellAllows("seeker", "cat /dev/null");
    assertShellAllows("seeker", "cat /DEV/NULL");
    assertShellAllows("writer", "cat /DEV/NULL");
  });
});

describe("dispatch-uw1 FIX BATCH (Horowitz): awk variants deny", () => {
  it("writer denies gawk system() outright (whole-head deny, like awk)", () => {
    assertShellDenies("writer", "gawk 'BEGIN{system(\"id\")}'", "G3-SHELL-DENY-INTERPRETER");
  });

  for (const command of ["gawk '{print $1}'", "mawk '{print $1}'", "nawk '{print $1}'"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, "G3-SHELL-DENY-INTERPRETER");
    });
  }

  for (const command of ["GAWK '{print $1}'", "MAWK '{print $1}'", "NAWK '{print $1}'"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, "G3-SHELL-DENY-INTERPRETER");
    });
  }
});

describe("dispatch-uw1 FIX BATCH (Horowitz): -execdir denies", () => {
  it("writer denies find -execdir as OPTION (was fallthrough allow)", () => {
    assertShellDenies("writer", "find . -name x -execdir rm {} +", "G3-SHELL-DENY-OPTION");
  });

  it("writer still denies find -exec as OPTION", () => {
    assertShellDenies("writer", "find . -name x -exec rm {} +", "G3-SHELL-DENY-OPTION");
  });
});
