// dispatch-5wk: interpreter-evasion taxonomy sweep (Horowitz uw1 review Q4 +
// the uyu residuals). Default posture fail-closed: every candidate head
// decided + denied, no concrete writer need found (the writer edits code and
// runs project tests, nothing else).
//
// Part 1 — head sweep: exec-capable interpreters join SHELL_INTERPRETER_HEADS
// (binds every seat); wrappers/transport/package-runners join
// WRITER_EXTRA_DENIED_HEADS (writer-scoped; seeker/expert already
// UNCLASSIFIABLE, dispatcher TYPED-ONLY — posture pinned, no drift).
// Versioned python (`python3.N`) arrives via a prefix rule, not enumeration.
// Part 2 — destructive patterns: `find -delete` via the dangerous-flag RE,
// `git clean` (any flags) via a writer-reached head+subcommand check,
// `dd` whole-head (disk destroyer).
// Matrix style follows v2-shell-uw1.test.ts / v2-shell-uyu.test.ts.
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

/** One representative denied form per new interpreter-list head. */
const NEW_INTERPRETER_COMMANDS: Readonly<Record<string, string>> = {
  tclsh: "tclsh foo.tcl",
  wish: "wish foo.tcl",
  swift: "swift -e 1",
  go: "go run x.go",
  groovy: "groovy foo.groovy",
  scala: "scala foo.scala",
  kotlin: "kotlin foo.jar",
  clojure: "clojure -e 1",
  clj: "clj -e 1",
  dart: "dart run foo.dart",
  crystal: "crystal foo.cr",
  elixir: "elixir foo.exs",
  erl: "erl -eval 1",
  octave: "octave --eval 1",
  sbcl: "sbcl --eval 1",
  guile: "guile -c 1",
  racket: "racket foo.rkt",
  raku: "raku -e 1",
  ghci: "ghci foo.hs",
  runghc: "runghc foo.hs",
  stack: "stack run",
  busybox: "busybox sh -c ls",
  rbash: "rbash -c ls",
  nu: "nu -c ls",
  xonsh: "xonsh -c ls",
  elvish: "elvish -c ls",
  pypy: "pypy foo.py",
  pypy3: "pypy3 foo.py",
  ipython: "ipython foo.py",
  shred: "shred file.txt",
  truncate: "truncate -s 0 file.txt",
  unlink: "unlink file.txt",
  dd: "dd if=x of=y",
  java: "java -jar evil.jar",
  jshell: "jshell -q",
};

/** One representative denied form per new extra-denied head (writer tag is
 * the same G3-SHELL-DENY-INTERPRETER family — see authority-gate.ts). */
const NEW_EXTRA_COMMANDS: Readonly<Record<string, string>> = {
  nohup: "nohup sleep 1",
  timeout: "timeout 10 foo",
  nice: "nice foo",
  setsid: "setsid foo",
  stdbuf: "stdbuf -o0 foo",
  screen: "screen -dm foo",
  tmux: "tmux new -d foo",
  script: "script -c ls",
  ssh: "ssh example.com",
  scp: "scp a b",
  sftp: "sftp example.com",
  rsync: "rsync -e ssh a b",
  telnet: "telnet example.com",
  docker: "docker run foo",
  podman: "podman run foo",
  kubectl: "kubectl get pods",
  nerdctl: "nerdctl run foo",
  launchctl: "launchctl list",
  open: "open foo.app",
  brew: "brew install foo",
  gem: "gem install foo",
  pip: "pip install foo",
  pip3: "pip3 install foo",
  cargo: "cargo run",
};

describe("dispatch-5wk PART 1: writer denies every new interpreter-list head", () => {
  for (const [head, command] of Object.entries(NEW_INTERPRETER_COMMANDS)) {
    it(`writer denies ${head} (${command})`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }
});

describe("dispatch-5wk PART 1: writer denies every new extra-denied head", () => {
  for (const [head, command] of Object.entries(NEW_EXTRA_COMMANDS)) {
    it(`writer denies ${head} (${command})`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }
});

describe("dispatch-5wk PART 1: uppercase variants deny for the writer", () => {
  for (const command of [
    "TCLSH foo.tcl",
    "GO run x.go",
    "RAKU -e 1",
    "BUSYBOX sh",
    "SSH example.com",
    "DOCKER run foo",
    "BREW install foo",
    "PIP3 install foo",
    "TIMEOUT 10 foo",
    "DD if=x of=y",
    "Kubectl get pods",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }
});

describe("dispatch-5wk PART 1: versioned python prefix (not enumeration)", () => {
  for (const command of ["python3.9 -c 1", "python3.11 foo.py", "python3.13 -c 1"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies absolute-path versioned python via the basename leg", () => {
    assertShellDenies("writer", "/usr/bin/python3.11 foo.py", INTERPRETER);
  });

  it("writer denies uppercase versioned python (lowercase-then-prefix)", () => {
    assertShellDenies("writer", "PYTHON3.11 foo.py", INTERPRETER);
  });

  it("writer denies pypy3.N versioned forms via the extended prefix", () => {
    assertShellDenies("writer", "pypy3.10 x.py", INTERPRETER);
  });

  it("writer denies the ipython3 alias sibling", () => {
    assertShellDenies("writer", 'ipython3 -c "import os"', INTERPRETER);
  });

  it("writer denies uppercase versioned/alias python siblings", () => {
    assertShellDenies("writer", "PYPY3.10 x.py", INTERPRETER);
    assertShellDenies("writer", "IPYTHON3 foo.py", INTERPRETER);
  });

  it("tightness: the prefix needs dot+digit (python3foo is not a version)", () => {
    assertShellAllows("writer", "python3foo bar");
    assertShellAllows("writer", "python3.foo bar");
  });
});

describe("dispatch-5wk PART 1 SEAT SCOPE: interpreter-list denies bind every seat", () => {
  for (const agent of ["seeker", "expert", "dispatcher"]) {
    it(`${agent} denies the interpreter sample as INTERPRETER`, () => {
      for (const command of [
        "tclsh foo.tcl",
        "go run x.go",
        "busybox sh -c ls",
        "raku -e 1",
        "python3.11 foo.py",
        "shred file.txt",
        "dd if=x of=y",
      ]) {
        assertShellDenies(agent, command, INTERPRETER);
      }
    });
  }
});

describe("dispatch-5wk PART 1 SEAT SCOPE: extra-denied posture unchanged", () => {
  it("seeker/expert deny the wrapper/transport/runner sample as UNCLASSIFIABLE", () => {
    for (const agent of ["seeker", "expert"]) {
      for (const command of ["ssh example.com", "docker run foo", "brew install foo", "cargo run"]) {
        assertShellDenies(agent, command, "G3-SHELL-DENY-UNCLASSIFIABLE");
      }
    }
  });

  it("dispatcher denies the wrapper/transport/runner sample as TYPED-ONLY", () => {
    for (const command of ["ssh example.com", "docker run foo", "brew install foo", "cargo run"]) {
      assertShellDenies("dispatcher", command, "G3-SHELL-DENY-TYPED-ONLY");
    }
  });
});

describe("dispatch-5wk PART 2: find -delete denies as OPTION", () => {
  it("writer denies find . -name x -delete", () => {
    assertShellDenies("writer", "find . -name x -delete", "G3-SHELL-DENY-OPTION");
  });

  it("writer denies the --delete spelling too", () => {
    assertShellDenies("writer", "find . --delete", "G3-SHELL-DENY-OPTION");
  });

  it("seeker/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    assertShellDenies("seeker", "find . -name x -delete", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertShellDenies("dispatcher", "find . -name x -delete", "G3-SHELL-DENY-TYPED-ONLY");
  });

  it("pre-existing -exec/-execdir denies still hold", () => {
    assertShellDenies("writer", "find . -name x -exec rm {} +", "G3-SHELL-DENY-OPTION");
    assertShellDenies("writer", "find . -name x -execdir rm {} +", "G3-SHELL-DENY-OPTION");
  });
});

describe("dispatch-5wk PART 2: git clean denies wholesale for the writer", () => {
  for (const command of ["git clean -fdx", "git clean -f", "git clean -fd", "git clean"]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, DESTRUCTIVE);
    });
  }

  it("writer denies global-option-prefixed clean (git -C . clean -fdx)", () => {
    assertShellDenies("writer", "git -C . clean -fdx", DESTRUCTIVE);
  });

  it("writer denies --no-pager-prefixed clean (git --no-pager clean -fdx)", () => {
    assertShellDenies("writer", "git --no-pager clean -fdx", DESTRUCTIVE);
  });

  it("writer denies quoted-subcommand clean (git \"clean\" -fdx)", () => {
    assertShellDenies("writer", 'git "clean" -fdx', DESTRUCTIVE);
  });

  it("over-deny (fail-closed, documented): a path operand named clean denies too", () => {
    assertShellDenies("writer", "git add clean", DESTRUCTIVE);
  });

  it("writer denies absolute-path git clean via the basename leg", () => {
    assertShellDenies("writer", "/usr/bin/git clean -fdx", DESTRUCTIVE);
  });

  it("seeker/dispatcher posture unchanged (UNCLASSIFIABLE / TYPED-ONLY)", () => {
    assertShellDenies("seeker", "git clean -fdx", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertShellDenies("expert", "git clean -fdx", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertShellDenies("dispatcher", "git clean -fdx", "G3-SHELL-DENY-TYPED-ONLY");
  });
});

describe("dispatch-5wk PART 2: dd denies whole-head (disk destroyer)", () => {
  it("writer denies the named dd of= residual", () => {
    assertShellDenies("writer", "dd if=x of=/dev/sda", INTERPRETER);
  });

  it("writer denies dd without of= too (whole-head, not flag-scoped)", () => {
    assertShellDenies("writer", "dd if=/dev/zero of=out.img bs=1M", INTERPRETER);
  });
});

describe("dispatch-5wk ALLOWS: pre-existing writer flows stay green", () => {
  it("writer git metadata forms still allow", () => {
    for (const command of [
      "git status --short",
      "git log --oneline",
      "git diff",
      "git show HEAD:README.md",
      "git rev-parse HEAD",
      "git ls-files",
      "git grep -n TODO",
    ]) {
      assertShellAllows("writer", command);
    }
  });

  it("writer plain find still allows", () => {
    assertShellAllows("writer", "find . -name x");
  });

  it("writer test-runner allowance still allows", () => {
    assertShellAllows("writer", "bun test");
    assertShellAllows("writer", "bunx tsc --noEmit");
  });

  it("writer pilot git flow stays allowed (add/commit/push)", () => {
    for (const command of [
      "git add -A .",
      "git commit -m x",
      "git push",
    ]) {
      assertShellAllows("writer", command);
    }
  });

  it("writer deliberate-deletion rm flows still allow", () => {
    assertShellAllows("writer", "rm file.txt");
    assertShellAllows("writer", "rm -rf node_modules");
  });
});

describe("dispatch-5wk BLOCKER (Horowitz re-review): dashed git multi-call forms deny interpreter-tier", () => {
  it("writer denies the absolute-path CLT git-clean (argv[0] dispatch hole)", () => {
    assertShellDenies(
      "writer",
      "/Library/Developer/CommandLineTools/usr/libexec/git-core/git-clean -fdx",
      INTERPRETER,
    );
  });

  it("writer denies bare git-receive-pack (transport the --receive-pack flag exists to block)", () => {
    assertShellDenies("writer", "git-receive-pack", INTERPRETER);
  });

  it("writer denies git-shell re-invoking a transport", () => {
    // Concrete repo path: the `<path>` placeholder form would deny REDIRECT
    // on the angle brackets first (defense in depth); the real-path form
    // pins the head rule itself.
    assertShellDenies("writer", 'git-shell -c "git-upload-pack /srv/repo.git"', INTERPRETER);
  });

  it("writer denies git-upload-archive", () => {
    assertShellDenies("writer", "git-upload-archive x", INTERPRETER);
  });

  it("writer denies uppercase GIT-CLEAN (lowercase-first composes)", () => {
    assertShellDenies("writer", "GIT-CLEAN -fdx", INTERPRETER);
  });

  it("over-deny (fail-closed, documented): benign git-clean --help denies either way", () => {
    assertShellDenies("writer", "git-clean --help", INTERPRETER);
  });

  for (const agent of ["seeker", "expert", "dispatcher"]) {
    it(`${agent} denies the dashed forms too (interpreter-tier binds every seat)`, () => {
      for (const command of [
        "git-clean -fdx",
        "git-receive-pack",
        'git-shell -c "git-upload-pack /srv/repo.git"',
        "git-upload-archive x",
      ]) {
        assertShellDenies(agent, command, INTERPRETER);
      }
    });
  }

  it("writer denies --config-env as OPTION (flag isolation)", () => {
    assertShellDenies("writer", "git --config-env=alias.bar=EV bar", "G3-SHELL-DENY-OPTION");
  });
});
