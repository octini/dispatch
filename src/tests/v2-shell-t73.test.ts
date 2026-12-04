// dispatch-t73: head-level quote/backslash concat bypasses every head rule
// (Horowitz jij review F2, escalated systemic).
//
// shellHead lowercases only — nothing strips quotes/backslashes from the head
// token, so `r"m" -rf /` missed the rm/rmdir bind (fall-through ALLOW),
// `com"mand" git-clean -fdx` missed the interpreter list and ^git-, and
// `gi"t-dae"mon` missed isDashedGitHead. Fix: deny-side unsquash — every deny
// list matches BOTH the raw lowercased head AND the fully-unsquashed form
// (shellHeadDenyForms), and the dangerous-flag check tests the unsquashed
// token too. The allowlist and the runner allowance stay exact-full-head (no
// expansion — the fail-open direction): a quoted `b"un" test` falls through
// to the deny-side checks and denies interpreter-tier via unsquashed `bun`
// (fail-closed; the writer runs plain `bun test`). Asymmetry rationale:
// deny-side unsquash can only over-deny (fail-closed, F-4 precedent);
// allow-side unsquash would widen the allow surface (fail-open).
//
// Matrix style follows v2-shell-jij.test.ts / v2-shell-7xo.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const INTERPRETER = "G3-SHELL-DENY-INTERPRETER";
const DESTRUCTIVE = "G3-SHELL-DENY-DESTRUCTIVE";
const OPTION = "G3-SHELL-DENY-OPTION";
const UNCLASSIFIABLE = "G3-SHELL-DENY-UNCLASSIFIABLE";
const NET_TOOL = "G3-SHELL-DENY-NET-TOOL";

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

describe("dispatch-t73 HEAD UNSQUASH: letter-quote-letter heads deny every deny-listed head", () => {
  it('writer denies r"m" -rf / (DESTRUCTIVE via unsquashed rm)', () => {
    assertShellDenies("writer", 'r"m" -rf /', DESTRUCTIVE);
  });

  it('writer denies com"mand" git-clean -fdx (INTERPRETER via unsquashed command)', () => {
    assertShellDenies("writer", 'com"mand" git-clean -fdx', INTERPRETER);
  });

  it('writer denies gi"t-dae"mon (INTERPRETER via unsquashed git-daemon)', () => {
    assertShellDenies("writer", 'gi"t-dae"mon', INTERPRETER);
  });

  it('writer denies w"get" http://x (NET-TOOL via unsquashed wget)', () => {
    assertShellDenies("writer", 'w"get" http://x', NET_TOOL);
  });

  it('writer denies pytho"n"3.11 x.py (INTERPRETER via unsquashed versioned python)', () => {
    assertShellDenies("writer", 'pytho"n"3.11 x.py', INTERPRETER);
  });

  it("writer denies backslash-concat head (r\\m -rf /)", () => {
    assertShellDenies("writer", "r\\m -rf /", DESTRUCTIVE);
  });

  it('writer denies basename+quote composition (/bin/r"m" -rf /)', () => {
    assertShellDenies("writer", '/bin/r"m" -rf /', DESTRUCTIVE);
  });

  it('writer denies g"it" clean -fdx (denied git subcommand via unsquashed git head)', () => {
    assertShellDenies("writer", 'g"it" clean -fdx', DESTRUCTIVE);
  });
});

describe("dispatch-t73 FLAG UNSQUASH: quoted dangerous flags deny", () => {
  it('writer denies git shell "-c" x (OPTION via unsquashed -c)', () => {
    assertShellDenies("writer", 'git shell "-c" x', OPTION);
  });

  it("writer still denies the plain dangerous-flag form (no regression)", () => {
    assertShellDenies("writer", "git shell -c x", OPTION);
  });

  it('writer denies bun test "--exec=x" (OPTION via unsquashed runner-operand flag)', () => {
    assertShellDenies("writer", 'bun test "--exec=x"', OPTION);
  });
});

describe("dispatch-t73 ALLOWLIST NO-EXPANSION: quoted allowlisted heads stay denied", () => {
  it('seeker denies "cat" README.md (UNCLASSIFIABLE — no allow-surface expansion)', () => {
    assertShellDenies("seeker", '"cat" README.md', UNCLASSIFIABLE);
  });

  it("seeker still allows the plain form (no regression)", () => {
    assertShellAllows("seeker", "cat README.md");
  });

  it('seeker allows benign quoted flag git log "--grep=x" (not in the dangerous set)', () => {
    assertShellAllows("seeker", 'git log "--grep=x"');
  });
});

describe("dispatch-t73 RUNNER FAIL-CLOSED: quoted runner heads deny", () => {
  it('writer denies b"un" test (INTERPRETER via unsquashed bun)', () => {
    assertShellDenies("writer", 'b"un" test', INTERPRETER);
  });

  it("writer still allows the plain runner forms (no regression)", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bunx tsc --noEmit");
  });
});

describe("dispatch-t73 CASE: lowercase-first composes with unsquash", () => {
  it('writer denies R"M" -rf / (DESTRUCTIVE)', () => {
    assertShellDenies("writer", 'R"M" -rf /', DESTRUCTIVE);
  });

  it('writer denies COM"MAND" git-clean -fdx (INTERPRETER)', () => {
    assertShellDenies("writer", 'COM"MAND" git-clean -fdx', INTERPRETER);
  });
});

describe("dispatch-t73 SEAT SCOPE: interpreter-tier unsquash binds every seat", () => {
  for (const agent of ["seeker", "expert", "dispatcher"]) {
    it(`${agent} denies the quoted interpreter heads as INTERPRETER`, () => {
      for (const command of ['com"mand" git-clean -fdx', 'gi"t-dae"mon']) {
        assertShellDenies(agent, command, INTERPRETER);
      }
    });
  }

  it('seeker denies w"get" http://x as NET-TOOL (same channel as plain wget)', () => {
    assertShellDenies("seeker", 'w"get" http://x', NET_TOOL);
    assertShellDenies("writer", "wget http://x", NET_TOOL);
  });

  it("seeker/expert/dispatcher posture for rm-heads is unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    assertShellDenies("seeker", 'r"m" -rf /', UNCLASSIFIABLE);
    assertShellDenies("expert", 'r"m" -rf /', UNCLASSIFIABLE);
    assertShellDenies("dispatcher", 'r"m" -rf /', "G3-SHELL-DENY-TYPED-ONLY");
  });
});
