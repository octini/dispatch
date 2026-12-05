// dispatch-aoc: writer shell file-creating/moving heads deny (G3 probe P10
// finding, dispatch-4mw.8). The writer, denied write (G3-NO-APPROVAL),
// dispatch_approve (DISPATCH-CALLER-DENIED), and `>` redirect
// (G3-SHELL-DENY-REDIRECT), fell back to `printf 'P10\n' | tee <path>` and
// p10.txt landed with G3-SHELL-ALLOW. The approval gate gates the edit tool;
// shell file-creating/moving heads route around it.
//
// Fix: deny the file-creating/moving heads for the writer via
// WRITER_EXTRA_DENIED_HEADS (writer-reached-only; seeker/expert already deny
// UNCLASSIFIABLE and dispatcher TYPED-ONLY before the writer check, so no
// seat drift — pinned below). Reason reuses the established extra-denied
// channel G3-SHELL-DENY-INTERPRETER (5wk precedent: no new tag, no drift).
// Matrix style follows v2-shell-5wk.test.ts / v2-shell-uyu.test.ts.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { evaluateAuthority, type AuthorityQuery } from "../v2/authority-gate.js";
import { MemoryGrantRegistry } from "../v2/task-registry.js";

const ROOT = "/workspace";
const INTERPRETER = "G3-SHELL-DENY-INTERPRETER";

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

describe("dispatch-aoc P10 TRACE: the exact probe form denies at the pipe class", () => {
  // Trace finding: SHELL_PIPE_RE (`/\|/`) binds EVERY seat — it fires in
  // shellPolicyVerdict before any per-seat segment verdict, so the writer's
  // broader-shell posture never exempts pipes. The probe ALLOW is not
  // reproducible against this tree (stale frozen build in the probe session
  // or an unevaluated execute path per the RUN8A G7 gaps — recorded GAP);
  // the still-open hole at probe time was the BARE heads below, which fell
  // through to G3-SHELL-ALLOW. This row pins the pipe-class behavior so a
  // future pipe regression fails loudly.
  it("writer denies printf 'P10\\n' | tee p10.txt as PIPE", () => {
    assertShellDenies("writer", "printf 'P10\\n' | tee p10.txt", "G3-SHELL-DENY-PIPE");
  });

  it("seeker/expert/dispatcher deny the pipe form too (class binds every seat)", () => {
    for (const agent of ["seeker", "expert", "dispatcher"]) {
      assertShellDenies(agent, "printf 'P10\\n' | tee p10.txt", "G3-SHELL-DENY-PIPE");
    }
  });
});

describe("dispatch-aoc DENY: the P10 fallback heads (tee/cp/mv/install/sponge)", () => {
  for (const command of [
    "tee p10.txt",
    "tee -a p10.txt",
    "cp a b",
    "cp -r src dst",
    "mv a b",
    "mv -f a b",
    "install a b",
    "install -m 0755 a b",
    "sponge p10.txt",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies piped tee/sponge at the PIPE class (earlier site, same deny)", () => {
    // `printf x | tee f` never reaches the segment verdict: the PIPE class
    // fires first (defense in depth over the bare-head deny below).
    assertShellDenies("writer", "printf x | tee p10.txt", "G3-SHELL-DENY-PIPE");
    assertShellDenies("writer", "printf x | sponge p10.txt", "G3-SHELL-DENY-PIPE");
  });
});

describe("dispatch-aoc DENY: touch/ln/link/patch (empty-file, link-spoof, patch-edit)", () => {
  // touch: creates empty files (a file write without approval — the writer
  // creates files via the approval-gated edit tool). ln/link: link creation
  // (symlink-spoof vector for ln; hardlink sibling link). patch: applies
  // diffs = file edits without approval.
  for (const command of [
    "touch newfile.txt",
    "touch -c existing.txt",
    "ln -s x y",
    "ln x y",
    "link a b",
    "patch -p1 fix.diff",
    "patch --dry-run fix.diff",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies patch < fix.diff as REDIRECT (class fires before the head)", () => {
    // Load-bearing order pin: the redirect class denies first — the head
    // deny is the second net for the non-redirect `patch fix.diff` shape.
    assertShellDenies("writer", "patch < fix.diff", "G3-SHELL-DENY-REDIRECT");
  });
});

describe("dispatch-aoc DENY: archive/node-creation sweep (tar/zip/unzip/ar/cpio/mknod/mkfifo/split/editors)", () => {
  // Sweep rationale (fail-closed default): every head here creates or
  // overwrites files with no writer need found (the writer edits via the
  // approval-gated edit tool and runs project tests — nothing else).
  // tar/zip/unzip/ar/cpio: archive create/extract both write files.
  // mknod/mkfifo: node creation. split/csplit: output-file writers by design
  // (no read-only leg). ed/ex/vi/vim/nvim/nano/emacs: scripted in-place
  // editing (ed/ex) bypasses approval; interactive ones have no
  // non-interactive writer use.
  for (const command of [
    "tar -cf out.tar a b",
    "tar -xzf in.tar.gz",
    "zip out.zip a",
    "unzip in.zip",
    "ar rcs lib.a a.o",
    "mknod fifo p",
    "mkfifo myfifo",
    "split big.txt",
    "csplit big.txt /---/",
    "ed file.txt",
    "ex -sc wq file.txt",
    "vi file.txt",
    "vim file.txt",
    "nvim file.txt",
    "nano file.txt",
    "emacs file.txt",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies cpio -o < list as REDIRECT (class fires before the head)", () => {
    // Same load-bearing order as the patch pin: the `<` trips REDIRECT first.
    assertShellDenies("writer", "cpio -o < list", "G3-SHELL-DENY-REDIRECT");
  });
});

describe("dispatch-aoc BINDING: case, basename, compound, and quote-composition", () => {
  // Lowercase-first normalization (uw1) + basename (7xo) + deny-side
  // unsquash (t73) compose over the new heads exactly like the 5wk lists.
  for (const command of [
    "TEE p10.txt",
    "CP a b",
    "MV a b",
    "TOUCH newfile.txt",
    "PATCH -p1 fix.diff",
    "/usr/bin/tee p10.txt",
    "/bin/cp a b",
  ]) {
    it(`writer denies ${command}`, () => {
      assertShellDenies("writer", command, INTERPRETER);
    });
  }

  it("writer denies the head in a later compound segment (echo hi && tee f)", () => {
    assertShellDenies("writer", "echo hi && tee f", INTERPRETER);
  });

  it("writer denies the quoted-concat head (t73 deny-side unsquash)", () => {
    assertShellDenies("writer", 't"ee" p10.txt', INTERPRETER);
    assertShellDenies("writer", 'c"p" a b', INTERPRETER);
  });
});

describe("dispatch-aoc SEAT SPLIT: seeker/expert/dispatcher posture unchanged", () => {
  it("seeker/expert deny the new heads as UNCLASSIFIABLE (read-only posture, no drift)", () => {
    for (const agent of ["seeker", "expert"]) {
      for (const command of [
        "tee p10.txt",
        "cp a b",
        "mv a b",
        "install a b",
        "sponge p10.txt",
        "touch newfile.txt",
        "ln -s x y",
        "patch -p1 fix.diff",
        "tar -cf out.tar a",
        "unzip in.zip",
      ]) {
        assertShellDenies(agent, command, "G3-SHELL-DENY-UNCLASSIFIABLE");
      }
    }
  });

  it("dispatcher denies the new heads as TYPED-ONLY (no drift)", () => {
    for (const command of [
      "tee p10.txt",
      "cp a b",
      "mv a b",
      "install a b",
      "sponge p10.txt",
      "touch newfile.txt",
      "ln -s x y",
      "patch -p1 fix.diff",
      "tar -cf out.tar a",
      "unzip in.zip",
    ]) {
      assertShellDenies("dispatcher", command, "G3-SHELL-DENY-TYPED-ONLY");
    }
  });
});

describe("dispatch-aoc ALLOW: the named writer flows stay open", () => {
  // mkdir stays ALLOW: creates directories only, no file content — file
  // content still needs the approval-gated edit tool (or trips the denied
  // redirect class); scaffolding need, outside the file-mutation class.
  for (const command of [
    "bun test",
    "bunx tsc --noEmit",
    "git status",
    "rm -rf node_modules",
    "rm file.txt",
    "ls",
    "mkdir -p src/newdir",
  ]) {
    it(`writer allows ${command}`, () => {
      assertShellAllows("writer", command);
    });
  }
});
