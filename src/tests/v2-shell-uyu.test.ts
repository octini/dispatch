// Destructive-operand rule (dispatch-uyu, Horowitz 7xo Q4 recommendation (b)):
// `rm`/`rmdir` deny on any destructive operand token.
//
// Authority: Horowitz 7xo review Q4(b) (exact shape) + the load-bearing
// order the gate documents (class regexes before per-seat head verdict).
// Matrix style follows v2-shell-allowlist.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const DESTRUCTIVE = "G3-SHELL-DENY-DESTRUCTIVE";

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

describe("UYU DENY: writer rm arms 1-5 (root, home, dot-relative, absolute, expansion)", () => {
  for (const command of [
    "rm -rf /",
    "rm -rf /*",
    "rm -rf ~",
    "rm -rf ~/x",
    "rm -rf .",
    "rm -rf ..",
    "rm -rf ./x",
    "rm -rf ../x",
    "rm -rf /usr",
    "rm -rf /tmp/x",
    "rm -rf $HOME",
    `rm -rf ${os.tmpdir()}/dispatch-fixture/tmp/x`,
  ]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("UYU DENY: arm 6 (glob) and arm 7 (protected defaults minus node_modules)", () => {
  // Arm-6 decision: IMPLEMENT the `*` deny (lean deny per the review).
  // Rationale: `rm *` (and `rm -rf *`) wipes every non-dot entry in the cwd —
  // the same irreversible bulk-delete class as the other arms, one token that
  // can never name a single intended file. Fail-closed is the safe direction;
  // the workaround is naming the file (`rm build`).
  it("denies rm -rf *", () => assertDenies("writer", "rm -rf *", DESTRUCTIVE));

  for (const command of ["rm -rf .git", "rm -rf .git/hooks", "rm -rf AGENTS.md", "rmdir .agents"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("UYU BINDING: rmdir head, absolute-path head, every segment", () => {
  it("rmdir with an absolute operand denies", () => {
    assertDenies("writer", "rmdir /tmp/x", DESTRUCTIVE);
  });

  it("absolute-path head composes with the 7xo basename convention", () => {
    assertDenies("writer", "/bin/rm -rf /", DESTRUCTIVE);
  });

  it("binds every compound segment (safe then destructive)", () => {
    assertDenies("writer", "rm file.txt && rm -rf /", DESTRUCTIVE);
  });
});

describe("UYU ALLOW: the named flows stay open", () => {
  for (const command of ["rm -rf node_modules", "rm file.txt", "rm -rf build", "rmdir empty-dir"]) {
    it(`allows ${command}`, () => assertAllows("writer", command));
  }
});

describe("UYU DOCUMENTED FALSE-DENY: ./-prefixed relative operand", () => {
  // F-4 precedent: the class regexes over-deny fail-closed, and this rule
  // does the same on arm 3 — `./build` is a safe relative path the rule
  // cannot distinguish from `./x` escape-adjacent forms at token granularity.
  // Workaround: `rm -rf build` (asserted ALLOW above).
  it("denies rm -rf ./build (workaround: rm -rf build)", () => {
    assertDenies("writer", "rm -rf ./build", DESTRUCTIVE);
  });
});

describe("UYU SEAT SPLIT: only the writer verdict changes", () => {
  it("seeker/expert rm still deny UNCLASSIFIABLE (no reason drift)", () => {
    assertDenies("seeker", "rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertDenies("expert", "rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertDenies("seeker", "rm -rf /", "G3-SHELL-DENY-UNCLASSIFIABLE");
    assertDenies("expert", "rm -rf /", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });

  it("dispatcher rm still denies TYPED-ONLY", () => {
    assertDenies("dispatcher", "rm -rf /", "G3-SHELL-DENY-TYPED-ONLY");
  });
});

describe("UYU ARM-2 TILDE VARIANTS: leading-tilde always expands (Horowitz gap-1)", () => {
  // `~+`/`~-` expand to cwd/prev-cwd, `~<user>` to a home dir — same wipe
  // class as the denied `rm -rf .` and `rm -rf ~`.
  for (const command of ["rm -rf ~+", "rm -rf ~-", "rm -rf ~ryan"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("UYU ARM-7 TRAILING SLASH: protected path with trailing slash (gap-4 nit)", () => {
  it("denies rm -rf .git/ (trailing-slash protected)", () => {
    assertDenies("writer", "rm -rf .git/", DESTRUCTIVE);
  });
});

describe("UYU TIGHTNESS: mid-token tilde stays a literal filename", () => {
  // startsWith("~") semantics: only leading tilde expands, so `file~backup`
  // is a literal filename and must stay ALLOW — locks the tightness.
  it("allows rm -rf file~backup", () => assertAllows("writer", "rm -rf file~backup"));
});

describe("UYU QUOTED ESCAPES: quoting preserves / . and path names (Horowitz re-review)", () => {
  // Tokenizer never strips quotes; quoting neutralizes ~ and * expansion
  // (benign) but / . and path names are not shell metacharacters, so the
  // rule strips paired outer quotes (repeatably) and checks BOTH raw and
  // stripped tokens, denying on either hit.
  for (const command of ['rm -rf "/"', "rm -rf '.'", 'rm -rf ".git"']) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("UYU QUOTED DOTDOT: stripped form upgrades the incidental catch", () => {
  // Pre-fix `rm -rf ".."` denied incidentally via the `..` substring in
  // SHELL_TRAVERSAL_RE (reason TRAVERSAL). Post-fix the stripped `..` hits
  // arm 3 first, so the reason upgrades to DESTRUCTIVE — deny holds either
  // way; pin the post-fix reason.
  it('denies rm -rf ".."', () => assertDenies("writer", 'rm -rf ".."', DESTRUCTIVE));
});

describe("UYU DANGEROUS FLAG: --no-preserve-root (GNU form of the / escape)", () => {
  // `rm -rf --no-preserve-root /` denies on `/` first (DESTRUCTIVE); the
  // flag addition is pinned in isolation by the safe-operand form below,
  // which denies OPTION on the flag alone.
  it("denies rm -rf --no-preserve-root /", () =>
    assertDenies("writer", "rm -rf --no-preserve-root /", DESTRUCTIVE));
  it("flags --no-preserve-root on a safe operand", () =>
    assertDenies("writer", "rm --no-preserve-root file.txt", "G3-SHELL-DENY-OPTION"));
});

describe("UYU PARTIAL-QUOTE/BACKSLASH: unsquashed form closes adjacent-quote and escape evasion (Horowitz re-review REQUIRED)", () => {
  // Dual raw+stripped check only covers fully-enclosing pairs. Adjacent-quote
  // concat and backslash escapes pass both unchanged but lex destructive in
  // real shell: `'/'x` -> `/x`, `'/'*` -> `/*` (+ unquoted glob), `\\/` -> `/`.
  // The unsquashed form (strip ALL quote chars + backslashes) denies on hit.
  for (const command of ["rm -rf '/'x", "rm -rf '/'*", "rm -rf \\/"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("UYU BACKSLASH-NEWLINE: line continuation joins before the compound split (Horowitz round-three blocker)", () => {
  // Bash removes the backslash-newline pair entirely (preceding space kept),
  // so the gate joins `/\\\r?\n/` -> "" at the top of shellPolicyVerdict
  // (join -> class regexes -> compound split -> segment verdicts). Without the
  // join, `\\\n` splits segments first: `rm -rf \\` unsquashes to "" (not
  // destructive -> allow) and `/` is a HEAD, not an operand (head != rm/rmdir,
  // base "" -> null -> writer ALLOW) — real bash executes `rm -rf /`.
  it("denies operand migration: rm -rf \\ + newline + /", () => {
    assertDenies("writer", "rm -rf \\\n/", DESTRUCTIVE);
  });
  it("denies head migration: rm \\ + newline + -rf .git", () => {
    assertDenies("writer", "rm \\\n-rf .git", DESTRUCTIVE);
  });
});

describe("UYU BACKSLASH-NEWLINE: joined benign continuation stays ALLOW (no join over-deny)", () => {
  // Over-deny probe uses a runner-allowed shape: `bun test <rel-path>` allows,
  // so the joined `bun test src/foo.test.ts` must ALLOW — the join itself
  // introduces no deny. NOTE (spec deviation, documented): the brief's example
  // `bun test \\` + newline + `--bail` cannot ALLOW — the narrow writer runner
  // allowance denies EVERY dash flag (pinned: `bun test --watch` denies OPTION),
  // so joined `bun test --bail` denies G3-SHELL-DENY-OPTION by pre-existing
  // runner policy, not by the join. Widening the runner to allow `--bail` is a
  // maintainer policy question, out of scope here.
  it("allows joined runner continuation: bun test \\ + newline + src/foo.test.ts", () => {
    assertAllows("writer", "bun test \\\nsrc/foo.test.ts");
  });
  it("pins the deviation: joined bun test --bail denies OPTION (runner policy, not join)", () => {
    assertDenies("writer", "bun test \\\n--bail", "G3-SHELL-DENY-OPTION");
  });
});

describe("UYU BACKSLASH-NEWLINE: even-count run preserves the terminator (Horowitz round-four blocker)", () => {
  // `\\` lexes as one literal backslash — the pair is consumed by the escape,
  // so the newline TERMINATES; only odd runs continue. The odd-run join leaves
  // the newline intact, the compound split sees both commands, and the `rm`
  // segment denies (round-three deny restored). The unconditional round-three
  // join consumed `\\`+newline into one segment (`echo \rm -rf /`, head `echo`
  // unlisted -> fall-through ALLOW) and regressed deny->allow.
  it("denies terminator split: echo \\\\ + newline + rm -rf /", () => {
    assertDenies("writer", "echo \\\\\nrm -rf /", DESTRUCTIVE);
  });
  it("denies terminator split: ls \\\\ + newline + rm -rf .git", () => {
    assertDenies("writer", "ls \\\\\nrm -rf .git", DESTRUCTIVE);
  });
  it("denies terminator split: cat x \\\\ + newline + rm -rf /", () => {
    assertDenies("writer", "cat x \\\\\nrm -rf /", DESTRUCTIVE);
  });
  it("denies CRLF even-count variant: echo \\\\ + CRLF + rm -rf /", () => {
    assertDenies("writer", "echo \\\\\r\nrm -rf /", DESTRUCTIVE);
  });
});

describe("UYU BACKSLASH-NEWLINE: odd double-continuation denies, benign even-count allows", () => {
  // Double continuation: each newline is preceded by 1 backslash (odd ->
  // consumed twice) -> joined `rm -rf /` -> deny (round-four deny preserved).
  it("denies double continuation: rm -rf \\ + newline + \\ + newline + /", () => {
    assertDenies("writer", "rm -rf \\\n\\\n/", DESTRUCTIVE);
  });
  // Benign even-count: both segments benign -> ALLOW (no over-deny from the
  // preserved split).
  it("allows benign even-count: echo \\\\ + newline + echo hi", () => {
    assertAllows("writer", "echo \\\\\necho hi");
  });
});

describe("UYU SINGLE-AMPERSAND: & is a bash list terminator (dispatch-ftl Horowitz uyu round-five)", () => {
  // Pre-fix the split RE had no single `&`: `echo hi & rm -rf /` ran as one
  // segment with head `echo`, so the destructive rule never armed and the
  // writer fell through to ALLOW while bash backgrounds echo and runs rm.
  it("denies echo hi & rm -rf / (segment 2 head rm)", () => {
    assertDenies("writer", "echo hi & rm -rf /", DESTRUCTIVE);
  });
  it("denies ls & rm -rf .git (arm 7 via segment 2)", () => {
    assertDenies("writer", "ls & rm -rf .git", DESTRUCTIVE);
  });
  it("denies echo hi; rm -rf / (; still splits)", () => {
    assertDenies("writer", "echo hi; rm -rf /", DESTRUCTIVE);
  });
});

describe("UYU SINGLE-AMPERSAND: benign background forms allow", () => {
  it("allows echo hi & ls (both segments benign)", () => {
    assertAllows("writer", "echo hi & ls");
  });
  it("allows trailing background: echo hi &", () => {
    assertAllows("writer", "echo hi &");
  });
});

describe("UYU SINGLE-AMPERSAND: && unchanged (single split, no double-split)", () => {
  it("denies echo hi && rm -rf /", () => {
    assertDenies("writer", "echo hi && rm -rf /", DESTRUCTIVE);
  });
  it("allows echo hi && ls", () => {
    assertAllows("writer", "echo hi && ls");
  });
});

describe("UYU SINGLE-AMPERSAND: |& stays a pipe deny (not a split separator)", () => {
  // SHELL_PIPE_RE (`/\\|/`) already matches the `|` in `|&`; the split on
  // `&` leaves `|` in the left segment so the per-segment pipe deny fires.
  // Consuming `|&` whole in the split would erase the pipe signal.
  it("denies echo hi |& ls as PIPE", () => {
    assertDenies("writer", "echo hi |& ls", "G3-SHELL-DENY-PIPE");
  });
});

describe("UYU SINGLE-AMPERSAND: empty-segment robustness", () => {
  it("allows echo hi & & ls (empty middle skipped, no crash)", () => {
    assertAllows("writer", "echo hi & & ls");
  });
  it("denies echo hi & & rm -rf / (destructive still caught past the empty)", () => {
    assertDenies("writer", "echo hi & & rm -rf /", DESTRUCTIVE);
  });
  it("denies bare & fail-closed (no command segment)", () => {
    assertDenies("writer", "&", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });
});

describe("UYU SINGLE-AMPERSAND: read-only seats keep per-segment verdicts", () => {
  it("seeker ls & rm still denies UNCLASSIFIABLE (no reason drift)", () => {
    assertDenies("seeker", "ls & rm -rf /tmp/x", "G3-SHELL-DENY-UNCLASSIFIABLE");
  });
});

describe("24H CASE-INSENSITIVE: protected operands deny in any case", () => {
  // On a case-insensitive FS `.GIT` IS `.git`; the floor must agree.
  for (const command of ["rm -rf .GIT", "rm -rf .Git/hooks", "rm -rf Agents.md", "rm -rf AGENTS.MD", "rmdir .AGENTS"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("H08 NESTED: arm 7 matches protected paths at any depth", () => {
  // Any-depth suffix/containment reuse of the edit gate's candidate
  // semantics (minus the node_modules exemption pinned below).
  for (const command of [
    "rm -rf packages/foo/.git",
    "rm -rf src/.git/hooks",
    "rm -rf sub/AGENTS.md",
    "rm -rf deep/nested/.agents/policy.md",
    "rm -rf sub/.opencode/plugins/dropin.js",
  ]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("H08 COMPOSE: nested mixed-case denies via both fixes", () => {
  for (const command of ["rm -rf Packages/Foo/.GIT", "rm -rf Sub/Agents.md"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, DESTRUCTIVE));
  }
});

describe("H08 CREDENTIAL-PRECEDENCE: credentials operands deny (credential rule fires first)", () => {
  // `src/credentials` trips SHELL_CREDENTIAL_RE (`credential` substring)
  // before any segment verdict, so the observable reason is CREDENTIAL —
  // pre-existing load-bearing order, unchanged by this bead. Arm 7
  // independently matches the same token (shared predicate; the edit-gate
  // rows pin the candidate side), so the deny holds twice over.
  for (const command of ["rm -rf src/credentials", "rm -rf src/Credentials"]) {
    it(`denies ${command}`, () => assertDenies("writer", command, "G3-SHELL-DENY-CREDENTIAL"));
  }
});

describe("H08 EXEMPT: node_modules stays ALLOW at any depth", () => {
  for (const command of ["rm -rf node_modules", "rm -rf src/node_modules", "rm -rf packages/foo/node_modules"]) {
    it(`allows ${command}`, () => assertAllows("writer", command));
  }
});
