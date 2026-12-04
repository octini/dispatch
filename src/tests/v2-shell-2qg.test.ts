// dispatch-2qg (Horowitz t73 review F-1): quoted dash tokens bypass the
// blanket dash arms — `token.startsWith("-")` never holds for a quoted token,
// so a dangerous flag NOT in the curated dangerous set denies unquoted but
// allows quoted (`bun test "--preload" evil.ts` → writer ALLOW;
// `rg "--pre" cmd` → seeker ALLOW). Same bash-lex-vs-gate-token class t73
// closes at head level.
//
// PARITY TRACE (verified against src/v2/authority-gate.ts via the built dist
// BEFORE the fix — unquoted first, quoted second):
//   writer  `bun test --preload evil.ts` → deny OPTION | quoted → ALLOW (gap)
//   writer  `bun test --grep=x`          → deny OPTION | quoted → ALLOW (gap;
//           the bead's exit example assumed allow — the code denies: the
//           runner allows zero dash flags, so quoted denies too, fail-closed)
//   seeker  `rg --pre cmd`              → deny OPTION | quoted → ALLOW (gap;
//           `--pre` fails `^-[A-Za-z0-9]+$` in isSafeDashToken)
//   seeker  `rg --grep=x file`          → deny OPTION | quoted → ALLOW (gap;
//           `--grep` is not safe-listed for rg)
//   seeker  `git log --grep=x`          → ALLOW       | quoted → ALLOW (already
//           parity: `--grep` IS safe-listed for git — benign stays open)
//   seeker  `rg -n pattern src`         → ALLOW       | quoted → ALLOW (already
//           parity: `n` is a safe dash letter for rg)
//   writer  `bunx tsc --noEmit`         → ALLOW       | quoted `"--noEmit"` →
//           deny INTERPRETER (intentional asymmetry, NOT a parity violation:
//           allow-side never expands — t73 no-expansion rule; locked below).
// Out of scope by design (no blanket dash arm there): the writer
// fall-through loop past the runner rule performs structural +
// dangerous-flag checks only, so writer `git log --whatever` stays allow —
// broader-shell posture, unchanged by this bead.
//
// Matrix style follows v2-shell-t73.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const OPTION = "G3-SHELL-DENY-OPTION";

function shellAs(agent: string, command: string): { effect: string; reason: string } {
  const query: AuthorityQuery = {
    sessionID: "ses_test",
    agent,
    action: "shell",
    resources: [command],
  };
  return evaluateAuthority(query, new MemoryGrantRegistry(), ROOT);
}

function assertDenies(agent: string, command: string, reason: string): void {
  const d = shellAs(agent, command);
  assert.equal(d.effect, "deny", `${agent} should deny: ${command}`);
  assert.equal(d.reason, reason, `${agent} deny reason for: ${command}`);
}

function assertAllows(agent: string, command: string): void {
  const d = shellAs(agent, command);
  assert.equal(d.effect, "allow", `${agent} should allow: ${command} (got ${d.reason})`);
  assert.equal(d.reason, "G3-SHELL-ALLOW");
}

describe("dispatch-2qg RUNNER: quoted dangerous-flag form denies at the runner arm", () => {
  it('writer denies bun test "--preload" evil.ts (OPTION, parity with unquoted)', () => {
    assertDenies("writer", 'bun test "--preload" evil.ts', OPTION);
    assertDenies("writer", "bun test --preload evil.ts", OPTION);
  });

  it('writer denies bun test "--grep=x" (OPTION — runner allows zero dash flags)', () => {
    assertDenies("writer", 'bun test "--grep=x"', OPTION);
    assertDenies("writer", "bun test --grep=x", OPTION);
  });
});

describe("dispatch-2qg READ-ONLY: quoted dangerous-flag form denies at the allowlist arm", () => {
  it('seeker denies rg "--pre" cmd (OPTION, parity with unquoted)', () => {
    assertDenies("seeker", 'rg "--pre" cmd', OPTION);
    assertDenies("seeker", "rg --pre cmd", OPTION);
  });

  it("seeker denies the single-quote variant rg '--pre' cmd (OPTION)", () => {
    assertDenies("seeker", "rg '--pre' cmd", OPTION);
  });

  it('seeker denies rg "--grep=x" file (OPTION, parity with unquoted)', () => {
    assertDenies("seeker", 'rg "--grep=x" file', OPTION);
    assertDenies("seeker", "rg --grep=x file", OPTION);
  });
});

describe("dispatch-2qg PARITY: quoted verdict equals unquoted verdict per flag", () => {
  for (const [agent, plain, quoted] of [
    ["writer", "bun test --grep=x", 'bun test "--grep=x"'],
    ["writer", 'bun test "--preload" evil.ts', "bun test --preload evil.ts"],
    ["seeker", "rg --pre cmd", 'rg "--pre" cmd'],
    ["seeker", "rg --grep=x file", 'rg "--grep=x" file'],
    ["seeker", "git log --grep=x", 'git log "--grep=x"'],
    ["seeker", "rg -n pattern src", 'rg "-n" pattern src'],
  ] as const) {
    it(`parity: ${agent} ${quoted} === ${plain}`, () => {
      assert.deepEqual(shellAs(agent, quoted), shellAs(agent, plain));
    });
  }
});

describe("dispatch-2qg BENIGN: safe-listed quoted flags stay open", () => {
  it('seeker allows git log "--grep=x" (--grep is safe-listed for git)', () => {
    assertAllows("seeker", 'git log "--grep=x"');
    assertAllows("seeker", "git log --grep=x");
  });

  it('seeker allows rg "-n" pattern src (n is a safe dash letter for rg)', () => {
    assertAllows("seeker", 'rg "-n" pattern src');
    assertAllows("seeker", "rg -n pattern src");
  });
});

describe("dispatch-2qg NO-EXPANSION: quoted exact runner forms still deny", () => {
  it('writer denies bunx tsc "--noEmit" (INTERPRETER — allow-side never expands)', () => {
    assertDenies("writer", 'bunx tsc "--noEmit"', "G3-SHELL-DENY-INTERPRETER");
    assertAllows("writer", "bunx tsc --noEmit");
  });
});
