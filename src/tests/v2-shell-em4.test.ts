// dispatch-em4: writer shell floor enumeration round 2 (five classes from the
// Horowitz aoc review). Pure code + tests; no live model loop.
//
// CLASS (a) — `git apply` joins SHELL_DENIED_GIT_SUBCOMMANDS (applies diffs
// to the worktree = the denied-patch class via a git head). Over-deny
// (fail-closed, same class as clean/daemon): a file literally named `apply`
// (`git add apply`) denies too — documented, not a defect.
// CLASS (b) — in-place formatters `prettier`/`eslint`/`biome` join
// WRITER_EXTRA_DENIED_HEADS (whole-head deny — simpler and tighter than
// flag-scoping --write/--fix; the writer formats via the edit tool or not
// at all).
// CLASS (c) FOLLOW-UP (Horowitz em4 re-review FIX 1 + FIX 2) — the head+flag
// rule is REMOVED: GNU sed `e` is a `sh -c` exec wrapper and `w`/`s///w`
// write files with no redirect, so `sed` denies WHOLE-HEAD interpreter-tier
// (the awk uw1 rationale verbatim; the FIX 1 bundled-short widening
// `/^-[a-z]*i/` was verified over-deny-free then superseded — moot now).
// The `sed -n 1p` allow pin FLIPS to deny (writer shell is for tests/git).
// CLASS (d) FOLLOW-UP (FIX 3) — `reset`/`switch`/`merge`/`rebase`/
// `cherry-pick`/`revert`/`am`/`worktree` join SHELL_DENIED_GIT_SUBCOMMANDS
// (whole-deny each; the em4 class-d rationale applies verbatim).
// CLASS (d) — git-subcommand writer sweep, per-subcommand decisions: `mv`
// deny (moves files = the aoc class); `checkout -- <path>` / `restore` deny
// (overwrite worktree files); `stash` deny (push/pop mutate the worktree);
// `clone` deny (creates arbitrary directory trees); `init` ALLOW (the pilot
// bootstrap depends on it); `add`/`commit`/`push`/`pull`/`fetch` ALLOW (the
// pilot-approved flow). `checkout`/`restore`/`stash` deny WHOLE (not just the
// mutating forms): `git checkout -b x` creates a branch and `git stash list`
// is read-only, but branch ops are rare writer flows — the dispatcher plans,
// the writer edits — so simplest fail-closed whole-deny stands (F-4).
// CLASS (e) — heads round 2: `redo`/`gcc`/`cc`/`clang`/`g++`/`rustc`/
// `javac`/`kotlinc`/`ghc` join SHELL_INTERPRETER_HEADS (exec/compile =
// arbitrary code/file emission); `sqlite3`/`mktemp`/`gh` join
// WRITER_EXTRA_DENIED_HEADS (sqlite3 creates+opens a DB then arbitrary SQL
// writes; mktemp creates files; gh is network + file ops — the transport
// tier, consistent with ssh/scp/rsync); `find -fprint`/`-fprintf`/`-fls`
// join SHELL_DANGEROUS_FLAG_RE (write a file with no redirect).
// Matrix style follows v2-shell-5wk.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const INTERPRETER = "G3-SHELL-DENY-INTERPRETER";
const DESTRUCTIVE = "G3-SHELL-DENY-DESTRUCTIVE";
const OPTION = "G3-SHELL-DENY-OPTION";
const UNCLASSIFIABLE = "G3-SHELL-DENY-UNCLASSIFIABLE";
const TYPED_ONLY = "G3-SHELL-DENY-TYPED-ONLY";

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

describe("dispatch-em4 CLASS (a): writer denies git apply", () => {
  for (const command of ["git apply", "git apply fix.patch", "git apply --check fix.patch"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, DESTRUCTIVE);
    });
  }

  it("over-deny (fail-closed, documented): a path operand named apply denies too", () => {
    assertShellDenies("writer", "git add apply", DESTRUCTIVE);
  });

  it("writer denies absolute-path git apply via the basename leg", () => {
    assertShellDenies("writer", "/usr/bin/git apply fix.patch", DESTRUCTIVE);
  });

  it("writer denies quoted-subcommand apply (git \"apply\") via the t73 unsquash arm", () => {
    assertShellDenies("writer", 'git "apply" fix.patch', DESTRUCTIVE);
  });

  it("seeker/expert/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    assertShellDenies("seeker", "git apply fix.patch", UNCLASSIFIABLE);
    assertShellDenies("expert", "git apply fix.patch", UNCLASSIFIABLE);
    assertShellDenies("dispatcher", "git apply fix.patch", TYPED_ONLY);
  });
});

describe("dispatch-em4 CLASS (b): writer denies in-place formatters whole-head", () => {
  for (const command of [
    "prettier --write src/a.ts",
    "prettier --write .",
    "eslint --fix src/a.ts",
    "eslint src/a.ts --fix",
    "biome check --write src/a.ts",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies bare formatter heads too (whole-head, not flag-scoped)", () => {
    for (const command of ["prettier --version", "eslint .", "biome check src/a.ts"]) {
      assertShellDenies("writer", command, INTERPRETER);
    }
  });

  it("writer denies uppercase formatter heads (lowercase-first composes)", () => {
    for (const command of ["PRETTIER --write src/a.ts", "ESLint --fix src/a.ts", "BIOME check --write src/a.ts"]) {
      assertShellDenies("writer", command, INTERPRETER);
    }
  });

  it("seeker/expert deny the formatter sample as UNCLASSIFIABLE", () => {
    for (const agent of ["seeker", "expert"]) {
      for (const command of ["prettier --write src/a.ts", "eslint --fix src/a.ts", "biome check --write src/a.ts"]) {
        assertShellDenies(agent, command, UNCLASSIFIABLE);
      }
    }
  });

  it("dispatcher denies the formatter sample as TYPED-ONLY", () => {
    for (const command of ["prettier --write src/a.ts", "eslint --fix src/a.ts", "biome check --write src/a.ts"]) {
      assertShellDenies("dispatcher", command, TYPED_ONLY);
    }
  });
});

describe("dispatch-em4 CLASS (c) follow-up: writer denies sed whole-head (e/w leak)", () => {
  // FIX 2 supersedes the head+flag rule: GNU sed `e` is a `sh -c` exec
  // wrapper and `w`/`s///w` write files with no redirect, so the head
  // denies whole (the awk uw1 rationale verbatim). The FIX 1 bundled
  // forms (`-in`, `-i.bak`, `-ni`) deny here too — via the head, not a flag.
  for (const command of [
    "sed -i s/a/b/ file.txt",
    "sed -i -e s/a/b/ file.txt",
    "sed --in-place s/a/b/ file.txt",
    "sed --in-place=.bak s/a/b/ file.txt",
    "sed -in s/a/b/ file.txt",
    "sed -i.bak s/a/b/ file.txt",
    "sed -ni s/a/b/ file.txt",
    "sed 'e id' file",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies quoted-flag sed (sed \"-i\") via the t73 unsquash arm", () => {
    assertShellDenies("writer", 'sed "-i" s/a/b/ file.txt', INTERPRETER);
  });

  it("writer denies absolute-path sed via the basename leg", () => {
    assertShellDenies("writer", "/usr/bin/sed -n 1p file", INTERPRETER);
  });

  it("FLIPPED pin: stream transforms now deny (fail-closed; the edit tool handles file content)", () => {
    for (const command of ["sed -n 1p file", "sed -e s/a/b/ file.txt", "sed -n -e s/a/b/ file.txt"]) {
      assertShellDenies("writer", command, INTERPRETER);
    }
  });

  it("interpreter-tier binds every seat (seeker/expert/dispatcher)", () => {
    for (const command of ["sed -i s/a/b/ file.txt", "sed -n 1p file", "sed 'e id' file"]) {
      assertShellDenies("seeker", command, INTERPRETER);
      assertShellDenies("expert", command, INTERPRETER);
      assertShellDenies("dispatcher", command, INTERPRETER);
    }
  });

  it("grep/rg -i stays allowed (no global -i arm was ever added)", () => {
    assertShellAllows("writer", "grep -i foo file.txt");
    assertShellAllows("writer", "rg -i foo");
  });
});

describe("dispatch-em4 CLASS (d): git-subcommand writer sweep", () => {
  for (const command of [
    "git mv a b",
    "git checkout -- f",
    "git checkout main -- f",
    "git restore f",
    "git restore --staged f",
    "git stash",
    "git stash push -m x",
    "git clone x",
    "git clone https://example.com/r.git",
    "git reset --hard",
    "git switch -c x",
    "git merge x",
    "git rebase",
    "git cherry-pick x",
    "git revert x",
    "git am p.diff",
    "git worktree add x",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, DESTRUCTIVE);
    });
  }

  it("whole-deny over-denies (fail-closed, recorded): branch/list/soft forms deny too", () => {
    assertShellDenies("writer", "git checkout -b x", DESTRUCTIVE);
    assertShellDenies("writer", "git stash list", DESTRUCTIVE);
    assertShellDenies("writer", "git reset --soft HEAD~1", DESTRUCTIVE);
    assertShellDenies("writer", "git switch main", DESTRUCTIVE);
    assertShellDenies("writer", "git worktree remove x", DESTRUCTIVE);
  });

  it("writer allows the pilot bootstrap + approved flow (init/add/commit/push/pull/fetch)", () => {
    for (const command of [
      "git init",
      "git add -A .",
      "git commit -m x",
      "git push",
      "git pull",
      "git fetch",
    ]) {
      assertShellAllows("writer", command);
    }
  });

  it("seeker/expert/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    for (const command of ["git mv a b", "git checkout -- f", "git restore f", "git stash", "git clone x"]) {
      assertShellDenies("seeker", command, UNCLASSIFIABLE);
      assertShellDenies("expert", command, UNCLASSIFIABLE);
      assertShellDenies("dispatcher", command, TYPED_ONLY);
    }
  });
});

describe("dispatch-em4 CLASS (e): heads round 2 — compilers deny interpreter-tier", () => {
  for (const command of [
    "redo",
    "gcc x.c",
    "cc x.c",
    "clang x.c",
    "g++ x.cpp",
    "rustc x.rs",
    "javac X.java",
    "kotlinc X.kt",
    "ghc X.hs",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies uppercase compiler heads (lowercase-first composes)", () => {
    for (const command of ["GCC x.c", "CLANG x.c", "RUSTC x.rs", "JAVAC X.java"]) {
      assertShellDenies("writer", command, INTERPRETER);
    }
  });

  it("interpreter-tier binds every seat (seeker/expert/dispatcher)", () => {
    for (const agent of ["seeker", "expert", "dispatcher"]) {
      for (const command of ["redo", "gcc x.c", "rustc x.rs", "ghc X.hs"]) {
        assertShellDenies(agent, command, INTERPRETER);
      }
    }
  });
});

describe("dispatch-em4 CLASS (e): sqlite3/mktemp/gh deny extra-denied-tier", () => {
  for (const command of ["sqlite3 db", "sqlite3 db x", "mktemp", "mktemp -d", "gh pr checkout"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("seeker/expert deny the tier sample as UNCLASSIFIABLE", () => {
    for (const agent of ["seeker", "expert"]) {
      for (const command of ["sqlite3 db", "mktemp", "gh pr checkout"]) {
        assertShellDenies(agent, command, UNCLASSIFIABLE);
      }
    }
  });

  it("dispatcher denies the tier sample as TYPED-ONLY", () => {
    for (const command of ["sqlite3 db", "mktemp", "gh pr checkout"]) {
      assertShellDenies("dispatcher", command, TYPED_ONLY);
    }
  });
});

describe("dispatch-em4 CLASS (e): find file-writing flags deny as OPTION", () => {
  for (const command of ["find . -fprint out", "find . -fprintf out %p", "find . -fls out"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, OPTION);
    });
  }

  it("writer plain find still allows (no read-only leg lost)", () => {
    assertShellAllows("writer", "find . -name x");
  });

  it("seeker/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    assertShellDenies("seeker", "find . -fprint out", UNCLASSIFIABLE);
    assertShellDenies("dispatcher", "find . -fprint out", TYPED_ONLY);
  });
});

describe("dispatch-em4 ALLOWS: preserved writer flows stay green", () => {
  it("writer git metadata forms still allow", () => {
    for (const command of [
      "git status --short",
      "git log --oneline",
      "git diff",
    ]) {
      assertShellAllows("writer", command);
    }
  });

  it("writer test-runner allowance still allows", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bunx tsc --noEmit");
  });

  it("writer deliberate-deletion rm flows still allow", () => {
    assertShellAllows("writer", "rm file.txt");
    assertShellAllows("writer", "rm -rf node_modules");
  });
});
