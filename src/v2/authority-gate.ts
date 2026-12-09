// Phase-2 scaffold: the Dispatch authority-gate skeleton (permission floor).
//
// Authority: DECISIONS.md F2 digest (F2Q1 FINAL fixed integrity, F2Q2
// fail-closed ambiguity, F2Q6 validated change flow) + Phase-2 slate item 3
// (F2-PE-03 defaults gain `.opencode/plugins/` and the AGENTS.md chain, with
// the F2-PE-06 explicit-user-change carve-out) + G3 evidence RUN6A (floor
// beats approvals; unapproved writes denied; out-of-scope blocked).
//
// Evaluation order is load-bearing: protected floor FIRST, then approval
// match, else deny. Pure function over an injected registry: this module
// performs no I/O and never reads approval content beyond matching.

import path from "node:path";
import { DISPATCH_SEATS, type SeatShellPolicy } from "./seats.js";
import { normalizeResourcePath, type GrantRegistry } from "./task-registry.js";

export type AuthorityEffect = "allow" | "deny";

export interface AuthorityQuery {
  readonly sessionID: string;
  readonly agent: string;
  readonly action: string;
  readonly resources: readonly string[];
  /** Evaluate base (revision round 3): the evaluating session's session
   * location directory (`info.location.directory`, resolved via getSession
   * at evaluate time — the host working-directory base, distinct from
   * `info.location.project.directory`) — the field the host relativizes
   * edit resources against. Relative wanted resources resolve against
   * exactly this single base before the exact approval compare. Absent +
   * relative wanted fails closed (G3-NO-APPROVAL). Legacy relative-stored
   * records never match. */
  readonly projectDirectory?: string | undefined;
  /** Fail-closed session-base requirement (dispatch-2gy design D): when
   * true the caller MUST supply an absolute projectDirectory (the
   * per-session scope base seeded from session.created/session.moved);
   * a missing base denies G3-SCOPE-BLOCK WITHOUT consuming any approval
   * (unknown/pending state never allows). Absent/false keeps the legacy
   * workspaceRoot fallback for non-session callers. */
  readonly requireSessionBase?: boolean;
  /** Session lineage (dispatch-4yr chain-scoping): the evaluating session
   * plus its ancestors via getSession parentID (built by the plugin;
   * direct callers pass it explicitly). Present → dispatcher-issued
   * records match only when the issuer sits in this set; absent keeps
   * today's match-all. */
  readonly sessionLineage?: readonly string[] | undefined;
}

export interface AuthorityDecision {
  readonly effect: AuthorityEffect;
  /** Machine-readable reason tag (G3-*, never a secret). */
  readonly reason: string;
}

/**
 * Protected-path defaults: F2-PE-03 Git metadata / credentials /
 * dependency paths, extended by the Phase-2 amendment with the plugin
 * drop-in surface and the AGENTS.md instruction chain (RUN6D: both OPEN).
 * Prefixes are matched against workspace-relative paths.
 */
export const PROTECTED_PATH_DEFAULTS: readonly string[] = [
  ".git/",
  ".opencode/plugins/",
  "AGENTS.md",
  ".agents/",
  "credentials",
  "node_modules/",
];

/** Actions the gate evaluates against approvals; all else passes through recorded.
 * Reduced to `["edit"]` (dispatch-xym, OpenCode 2.3.0 tool surface): the
 * host exposes a single mutation action and the `write`/`patch` aliases
 * normalize to `edit` before the check, so one approval covers every alias. */
const GATED_ACTIONS: readonly string[] = ["edit"];

/** Normalize host mutation aliases to the single gated action. Unknown
 * actions pass through unchanged (non-gated or shell-owned). */
export function normalizeAction(action: string): string {
  if (action === "write" || action === "patch") return "edit";
  return action;
}

/**
 * Shell command policy: Q38 per-seat enforcement over the RUN6B §2 shapes.
 * Net-fetch tools deny (word-boundary match, so leading-position `nc`
 * denies), loopback references deny, credential-class names deny; the
 * structural evasion denies below apply to every seat; the head allowlist
 * binds Seeker/Expert while the Writer holds the broader shell and the
 * Dispatcher is typed-tools-only. Order is load-bearing: a curl-to-loopback
 * probe reports NET-TOOL, and structural evasion reports before the
 * per-seat head verdict. Unclassifiable commands deny (fail-closed).
 */
const SHELL_NET_TOOL_RE = /\b(curl|wget|nc)\b/i;
const SHELL_LOOPBACK_RE = /127\.0\.0\.1|localhost|::1/;
const SHELL_CREDENTIAL_RE = /password|passwd|secret|token|credential|api[_-]?key/i;

/** Compound separators: every segment must independently pass (Q38).
 * Single `&` is a bash list terminator (background + run next) and splits
 * like `&&`/`;` (dispatch-ftl: `echo hi & rm -rf /` executed the `rm`
 * segment pre-fix). Alternation order is load-bearing: `&&` matches before
 * `&` so `&&` splits as one separator. `|&` is deliberately NOT a split
 * separator: SHELL_PIPE_RE (`/\|/`) already covers the `|` in `|&`, and
 * splitting on `&` leaves the `|` in the left segment so the per-segment
 * pipe deny still fires — consuming `|&` whole would erase the pipe signal.
 * Empty segments are skipped (trailing `&` backgrounds a benign command ->
 * allow; doubled `& &` leaves an empty middle); all-empty input (bare
 * `&`/`&&`/`;`) still denies UNCLASSIFIABLE fail-closed. */
const SHELL_COMPOUND_SPLIT_RE = /\r?\n|&&|\|\||&|;/;
/** Pipes, redirects, and command substitution always deny (F2 §2.5 Never). */
const SHELL_PIPE_RE = /\|/;
const SHELL_REDIRECT_RE = /[<>]/;
const SHELL_SUBSTITUTION_RE = /`|\$\(/;
/** Leading `VAR=value` prefixes plus PAGER/EDITOR/GIT_* tricks (Q38). */
const SHELL_ENV_PREFIX_RE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*=/;
const SHELL_ENV_TRICK_RE = /\b(PAGER|EDITOR|VISUAL|GIT_[A-Z][A-Z0-9_]*)\b/;
/** Interpreter/wrapper heads plus Windows-shell equivalents (F2 §2.5).
 * Stored lowercase: the head comparison lowercases before matching
 * (dispatch-uw1, case-insensitive macOS), so `R` is stored as `r`.
 * Residual-hardening heads (dispatch-uw1): `uv`/`uvx` (runner exec),
 * `r`/`rscript`/`julia` (`-e` eval), `rake` (task exec), `csh`/`tcsh`
 * (shells), `awk`/`gawk`/`mawk`/`nawk` (denied whole-head: `system()` is arbitrary exec and no
 * writer plain-text need outweighs it), `osascript` (`-e` eval),
 * `expect` (`-c` eval). Binds every seat (structural evasion denies).
 * Interpreter-evasion sweep (dispatch-5wk, Horowitz uw1 Q4 + uyu residuals,
 * default posture fail-closed — the writer edits code and runs project
 * tests, nothing else): `tclsh`/`wish` (Tcl shells), `swift`/`go` (`go run`
 * executes; whole-head deny over-denies `go build` fail-closed), JVM
 * runners `groovy`/`scala`/`kotlin`/`clojure`/`clj`, `dart`, `crystal`,
 * `elixir`/`erl`, `octave`, Lisp evals `sbcl`/`guile`/`racket`/`raku`,
 * Haskell toolchain `ghci`/`runghc`/`stack`, `busybox` (multi-call:
 * `busybox sh`/`awk`/`rm`), `rbash` (still a shell), alt shells
 * `nu`/`xonsh`/`elvish`, versioned/alias python `pypy`/`pypy3`/`ipython`/
 * `ipython3` (`python3.N`/`pypy3.N` arrive via the prefix rule below, not
 * the list: `pypy3.10` is a real versioned binary name in official pypy
 * distributions, `ipython3` a real alias binary on Debian/Ubuntu), JVM
 * runners `java` (`-jar` executes arbitrary bytecode) and `jshell`
 * (interactive eval loop), and the
 * destructive-file-op heads `shred`/`truncate`/`unlink` (no writer need:
 * the writer has `rm` for deliberate deletions; these bypass that rule's
 * allow legs) plus `dd` (disk destroyer; `of=` writes raw — whole-head
 * deny, no writer need).
 * Dispatch-jij: shell-internal prefix class `command`/`time`/`builtin`
 * (same family as the listed `exec`/`eval`/`source` — `command git-clean
 * -fdx` executed while the head gate saw only `command`). Decision:
 * deny-list the prefix head, not the next token as effective head —
 * simpler, fail-closed (`time ls` over-denies, F-4 precedent). */
const SHELL_INTERPRETER_HEADS: readonly string[] = [
  "sh", "bash", "zsh", "fish", "dash", "ksh", "python", "python3",
  "node", "deno", "bun", "perl", "ruby", "php", "lua", "env",
  "xargs", "eval", "exec", "source", "command", "time", "builtin",
  "sudo", "su", "doas",
  "cmd", "powershell", "pwsh", "wmic", "cscript",
  "uv", "uvx", "r", "rscript", "julia", "rake", "csh", "tcsh",
  "awk", "gawk", "mawk", "nawk", "osascript", "expect",
  "tclsh", "wish", "swift", "go", "groovy", "scala", "kotlin",
  "clojure", "clj", "dart", "crystal", "elixir", "erl", "octave",
  "sbcl", "guile", "racket", "raku", "ghci", "runghc", "stack",
  "busybox", "rbash", "nu", "xonsh", "elvish",
  "pypy", "pypy3", "ipython", "ipython3",
  "java", "jshell",
  "shred", "truncate", "unlink", "dd",
  // Dispatch-em4 (Horowitz aoc review round 2, class e): compiler/exec
  // heads — exec/compile = arbitrary code/file emission. `redo` (build
  // exec), C toolchain `gcc`/`cc`/`clang`/`g++`, `rustc`, `javac`/`kotlinc`,
  // Haskell `ghc`. Binds every seat, same fail-closed rationale as the 5wk sweep.
  "redo", "gcc", "cc", "clang", "g++", "rustc", "javac", "kotlinc", "ghc",
  // Dispatch-em4 follow-up (Horowitz em4 re-review FIX 2): `sed` joins the
  // whole-head deny — SUPERSEDES the class-c head+flag rule (removed from
  // shellSegmentVerdict). GNU sed `e` is a `sh -c` exec wrapper
  // (`sed 'e id' file` traced writer ALLOW) and `w`/`s///w` write files with
  // no redirect, so no flag rule closes the leak — the awk whole-head-deny
  // rationale (uw1: `system()` = arbitrary exec) applies verbatim. FIX 1
  // widening verified then superseded: `/^-[a-z]*i/` catches `-i`, `-in`,
  // `-i.bak`, `-i=SUF`, `-ni`, and no other sed short flag contains `i`
  // (GNU shorts: n/e/f/i/l/E/r/s/b/z; `--...` longs never match a
  // single-dash bundle) — the widening over-denied nothing real, now moot.
  // Fail-closed over-deny: `sed -n 1p` denies too — the writer's shell is
  // for tests/git, the edit tool handles file content.
  "sed",
];
/** Versioned-python prefix (dispatch-5wk): `python3.N` / `pypy3.N` for any N. Decision:
 * prefix match, not enumeration — future-proof (`python3.14`, `pypy3.10`, …)
 * with no list churn, and fail-closed on any version suffix. Shape:
 * `(python|pypy)3.` + digit, checked against the already-lowercased head AND the
 * 7xo basename (`/usr/bin/python3.11` denies). Plain `python`/`python3`
 * stay exact-listed above; `pypy`/`pypy3`/`ipython`/`ipython3` are exact-listed too
 * (unversioned heads and the `ipython3` alias sibling: a real binary on Debian/Ubuntu,
 * not a versioned form, so no pattern covers it). */
function isVersionedPythonHead(head: string): boolean {
  return /^(python|pypy)3\.\d/.test(head);
}
/** Dashed git multi-call forms (dispatch-5wk Horowitz re-review blocker):
 * bare/pathed heads matching `/^git-/` (`git-clean`, `git-receive-pack`,
 * `git-upload-pack`, `git-upload-archive`, `git-shell`, …) deny
 * interpreter-tier. On this box the git-core `git-*` entries are symlinks
 * to the git multi-call binary, which dispatches on argv[0] to the
 * `clean`/`receive-pack`/… builtin — so `git-clean -fdx` RUNS while the
 * `head === "git"` gate never sees it. Checked against the
 * already-lowercased head AND the 7xo basename (absolute-path CLT
 * `.../git-core/git-clean` denies; uppercase `GIT-CLEAN` composes via the
 * lowercase-first normalization). Zero writer need: dashed forms are
 * script/harness invocation, never interactive use. Known over-deny
 * (fail-closed): `git-clean --help` is benign but denies either way. */
function isDashedGitHead(head: string): boolean {
  return /^git-/.test(head);
}
/** Symlink/traversal escapes and sensitive roots (F2 §2.5). */
const SHELL_TRAVERSAL_RE = /\.\.|\/etc\/|\/proc\/|\/sys\/|\/root\/|\/dev\/(?!null)/i;
/** Flags that smuggle execution or config into read-only git forms.
 * Dispatch-5wk adds `delete` (uyu residual `find -delete`: bulk delete
 * alongside `-exec`/`-execdir`; matches `-delete` and `--delete`); the
 * Horowitz re-review adds `config-env` (real git >=2.31 global option the
 * bare `config` alternative misses — `config` there is followed by `-`,
 * not `=`/end; listed before `config` so the longer form matches).
 * Dispatch-em4 adds `fprintf`/`fprint`/`fls` (listed longer-first; the
 * `(=|$)` anchor needs the full spellings — bare `fprint` alone would not
 * match `-fprintf`): `find -fprint`/`-fprintf`/`-fls` write a file with no
 * redirect — the file-creation class with no read-only leg. */
const SHELL_DANGEROUS_FLAG_RE =
  /^--?(upload-pack|receive-pack|execdir|exec|config-env|config|c|ssh-command|askpass|editor|pager|output|o|ext-diff|textconv|no-index|update-head-ok|no-preserve-root|delete|fprintf|fprint|fls)(=|$)/;

/**
 * Read-only allowlist heads (permissions.md §2.5 gap-shell): git metadata
 * forms, file reads, search, and typed-equivalent `bd` reads. `bd`
 * mutations stay denied: bookkeeping writes are never shell (F2 §2.5).
 */
const SHELL_READONLY_HEADS: Readonly<Record<string, { readonly subcommands?: readonly string[] }>> = {
  git: { subcommands: ["status", "log", "show", "rev-parse", "ls-files", "grep", "diff"] },
  ls: {},
  cat: {},
  head: {},
  tail: {},
  wc: {},
  rg: {},
  grep: {},
  bd: { subcommands: ["show", "list", "ready", "search", "blocked", "memories"] }, // completes the read-only bd surface (bd blocked was denied G3-SHELL-DENY-UNCLASSIFIABLE live 2026-12-08; beads dispatch-74m(a))
};

/** Safe `-` flags per allowlist head: anything else starting with `-` denies as option injection. */
const SHELL_SAFE_FLAGS: Readonly<Record<string, readonly string[]>> = {
  git: ["--no-pager", "--short", "--branch", "--porcelain", "--oneline", "--stat", "--max-count", "--format", "--pretty", "--name-only", "--name-status", "--since", "--until", "--author", "--grep", "--all", "--reverse", "--decorate", "--graph", "--verify", "--abbrev-ref", "--show-toplevel", "--git-dir", "--others", "--cached", "--modified", "--deleted", "--exclude-standard", "--stage", "--line-number", "--ignore-case", "--fixed-strings", "--word-regexp", "--shortstat"],
  ls: ["--all", "--long", "--human-readable", "--directory"],
  cat: [],
  head: [],
  tail: [],
  wc: [],
  rg: ["--line-number", "--ignore-case", "--files-with-matches", "--count", "--max-count", "--fixed-strings", "--word-regexp"],
  grep: ["--line-number", "--ignore-case", "--files-with-matches", "--count", "--fixed-strings", "--word-regexp"],
  bd: ["--json"],
};

/** Single-dash letter bundles per head (e.g. `-la`); `-L` dereference stays denied. */
const SHELL_SAFE_DASH_LETTERS: Readonly<Record<string, string>> = {
  ls: "lah1FdtrSG",
  cat: "nbs",
  head: "nc",
  tail: "nc",
  wc: "lwcmL",
  rg: "nilc",
  grep: "nilc",
  git: "ni",
  bd: "",
};

/**
 * Narrow writer test-runner allowance (pilot finding T2, dispatch-jse;
 * dispatch-rze adds the exact `npm test` gate form):
 * `bun test` with zero or more relative test paths,
 * `bunx tsc --noEmit` exactly, and
 * `npm test` exactly (["npm", "test"], nothing after). Writer-only (`broader-shell`); all other
 * seats keep full interpreter denies. Structural denies (traversal, option
 * injection, env prefix, PAGER/EDITOR/GIT) bind before/after this check.
 * Runner operands holding `~` or `$` deny (expansion escapes the
 * relative-path rule). Head match is lowercase-normalized (dispatch-uw1:
 * `Bun test` allows); subcommand and operand forms stay exact-lowercase
 * (`BUN TEST`, `bunx TSC --noEmit` deny fail-closed — bun subcommands are
 * case-sensitive, so the near-miss would error, never run tests).
 * Returns null on allow, a deny decision on a
 * recognized-but-invalid runner form, or undefined when the head is not
 * a runner head.
 */
function writerTestRunnerVerdict(argv: readonly string[]): AuthorityDecision | null | undefined {
  const head = shellHead(argv);
  // beads dispatch-rze: writer verification duty includes the project gate
  // (`npm test` = clean + build + closure gate + built suite); allow-side
  // stays exact-full-head (t73/2qg philosophy — never expand allows): raw
  // argv[0] literal "npm", exactly ["npm", "test"], nothing after. Every
  // other package-runner form falls through to the extra-denied deny below
  // (run with script name, install form, any flag, trailing operands/flags,
  // case/prefix variants). Known over-deny (fail-closed, macOS
  // case-insensitive): `NPM test` would execute the same binary on macOS
  // but denies here — literal-case exact match, same as the runner's
  // exact-lowercase operand rule. Returns null (allow) like the sanctioned
  // runner forms — no new signed disclosure string (STRINGS.md: runner
  // allows are allow-shaped null, surfaced as G3-SHELL-ALLOW).
  if (argv[0] === "npm" && argv.length === 2 && argv[1] === "test") {
    return null;
  }
  if (head !== "bun" && head !== "bunx") return undefined;
  if (head === "bun") {
    if (argv[1] !== "test") {
      return { effect: "deny", reason: "G3-SHELL-DENY-INTERPRETER" };
    }
    for (const token of argv.slice(2)) {
      // Dispatch-t73: deny-side flag unsquash (same family as the segment
      // flag loops below).
      // Dispatch-2qg (Horowitz t73 review F-1): blanket dash arm also tests
      // the unsquashed form — `"--preload"` unsquashes to `--preload` →
      // starts with `-` → deny OPTION, parity with the unquoted form (the
      // runner allows zero dash flags, so every quoted dash form denies like
      // its unquoted twin; PARITY TRACE: unquoted `bun test --grep=x`
      // denies OPTION, hence quoted denies too — fail-closed).
      if (
        token.startsWith("-") ||
        unsquashQuotesBackslashes(token).startsWith("-") ||
        SHELL_DANGEROUS_FLAG_RE.test(token) ||
        SHELL_DANGEROUS_FLAG_RE.test(unsquashQuotesBackslashes(token))
      ) {
        return { effect: "deny", reason: "G3-SHELL-DENY-OPTION" };
      }
      if (
        token.startsWith("/") ||
        token.includes("~") ||
        token.includes("$") ||
        SHELL_TRAVERSAL_RE.test(token)
      ) {
        return { effect: "deny", reason: "G3-SHELL-DENY-TRAVERSAL" };
      }
    }
    return null;
  }
  if (argv.length === 3 && argv[1] === "tsc" && argv[2] === "--noEmit") {
    return null;
  }
  for (const token of argv.slice(1)) {
    if (token.includes("~") || token.includes("$") || SHELL_TRAVERSAL_RE.test(token)) {
      return { effect: "deny", reason: "G3-SHELL-DENY-TRAVERSAL" };
    }
    if (token.startsWith("-") && token !== "--noEmit") {
      return { effect: "deny", reason: "G3-SHELL-DENY-OPTION" };
    }
  }
  return { effect: "deny", reason: "G3-SHELL-DENY-INTERPRETER" };
}

/** Package-runner heads with no read-only leg: never shell (writer included).
 * Dispatch-aoc extension: file-creating/moving/overwriting heads join the
 * same writer-reached-only list (G3 probe P10 tee/pipe bypass).
 * Dispatch-5wk sweep (Horowitz uw1 Q4 + uyu residuals, fail-closed — no
 * writer need found for any of these; the writer edits code and runs
 * project tests): execution wrappers `nohup`/`timeout`/`nice`/`setsid`/
 * `stdbuf` (detach/reorder execution around an arbitrary command) and
 * `screen`/`tmux`/`script` (terminal multiplexers; `script -c` re-invokes a
 * shell); remote/transport `ssh`/`scp`/`sftp`/`rsync` (`-e` smuggles a
 * shell)/`telnet`, container/orchestration `docker`/`podman`/`kubectl`/
 * `nerdctl` (container escape tier), `launchctl` (service control),
 * `open` (macOS app launch — same tier as `osascript`); writer
 * package-runner tier `brew`/`gem`/`pip`/`pip3`/`cargo` (same rationale as
 * the listed `npm`/`npx`: install-and-execute, no writer need;
 * dispatch-rze exception: the exact `npm test` gate form is the deliberate
 * writer exception — see the exact-full-head arm in writerTestRunnerVerdict). */
const WRITER_EXTRA_DENIED_HEADS: readonly string[] = [
  "bunx",
  "npm",
  "npx",
  "yarn",
  "pnpm",
  "corepack",
  "tsx",
  "ts-node",
  "make",
  "just",
  "nix",
  "coffee",
  "nohup",
  "timeout",
  "nice",
  "setsid",
  "stdbuf",
  "screen",
  "tmux",
  "script",
  "ssh",
  "scp",
  "sftp",
  "rsync",
  "telnet",
  "docker",
  "podman",
  "kubectl",
  "nerdctl",
  "launchctl",
  "open",
  "brew",
  "gem",
  "pip",
  "pip3",
  "cargo",
  // Dispatch-aoc (G3 probe P10 finding, dispatch-4mw.8): file-creating /
  // moving / overwriting heads the writer must never reach by shell — file
  // mutations go through the approval-gated edit tool. Writer-reached-only:
  // seeker/expert already deny UNCLASSIFIABLE and dispatcher TYPED-ONLY
  // before this check (pinned, no drift). Reason reuses the established
  // extra-denied G3-SHELL-DENY-INTERPRETER channel (no new tag).
  // P10 fallback: `tee` (incl. `-a`), `cp`, `mv`, `install(1)` (distinct
  // from the `npm install` verbs, which deny on the package-manager heads
  // above), `sponge` (moreutils).
  "tee",
  "cp",
  "mv",
  "install",
  "sponge",
  // Empty-file creation (`touch`) is a file write without approval.
  // Link creation (`ln`, hardlink sibling `link`) is a symlink-spoof vector.
  // `patch` applies diffs = file edits without approval.
  "touch",
  "ln",
  "link",
  "patch",
  // Fail-closed sweep (default deny: no writer need found for any of these;
  // the writer edits code and runs project tests, nothing else): archive
  // create/extract (`tar`, `zip`, `unzip`, `ar`, `cpio`) both write files;
  // node creation (`mknod`, `mkfifo`); output-file writers by design with no
  // read-only leg (`split`, `csplit`); scripted in-place editors (`ed`,
  // `ex`) plus interactive editors with no non-interactive writer use
  // (`vi`, `vim`, `nvim`, `nano`, `emacs`).
  "tar",
  "zip",
  "unzip",
  "ar",
  "cpio",
  "mknod",
  "mkfifo",
  "split",
  "csplit",
  "ed",
  "ex",
  "vi",
  "vim",
  "nvim",
  "nano",
  "emacs",
  // Dispatch-em4 (Horowitz aoc review round 2, class b + class e):
  // in-place formatters `prettier`/`eslint`/`biome` — whole-head deny,
  // simpler and tighter than flag-scoping --write/--fix (the writer formats
  // via the edit tool or not at all); `sqlite3` (creates+opens a DB, then
  // arbitrary SQL writes); `mktemp` (creates files); `gh` (network + file
  // ops — the transport tier, consistent with the ssh/scp/rsync denies above).
  "prettier",
  "eslint",
  "biome",
  "sqlite3",
  "mktemp",
  "gh",
];

/** Head comparison normalizes to lowercase (dispatch-uw1): on
 * case-insensitive macOS `NODE -e`, `Bun run x`, `Sudo python` execute the
 * same binary as their lowercase forms, so they must hit the same deny.
 * Stored rules stay lowercase; normalization happens here, at the single
 * comparison site feeding the runner, extra-denied, interpreter, and
 * allowlist lookups. Operands/subcommands are NOT lowercased. */
function shellHead(argv: readonly string[]): string {
  return (argv[0] ?? "").trim().toLowerCase();
}

/**
 * Destructive-operand rule (dispatch-uyu, Horowitz 7xo Q4 recommendation (b)):
 * `rm`/`rmdir` deny on any destructive operand token. Binds every segment
 * whose head (full or basename, per the 7xo deny-side convention via
 * shellHeadBasename) is `rm` or `rmdir`. Deny reason is the distinct tag
 * G3-SHELL-DENY-DESTRUCTIVE, in the existing G3-SHELL-DENY-* family.
 * Arms: (1) exactly `/` or `/*`; (2) any `~`-leading token (covers `~`, `~/x`, `~+`, `~-`, `~<user>` — leading-tilde always expands; mid-token `~` stays literal); (3) `.`/`..` or
 * `./`/`../`-prefixed; (4) any absolute operand (starts with `/` — closes
 * `rm -rf /usr`, `/etc`, `/tmp/x`, consistent with the runner allowance's
 * relative-only posture); (5) contains `$` or a backtick; (6) exactly `*`
 * (kept: `rm *` wipes the cwd, same destructive class — rationale in the
 * test file); (7) matches a protected path from PROTECTED_PATH_DEFAULTS
 * minus `node_modules/` at any depth via the shared candidate predicate
 * (dispatch-h08: `rm -rf src/credentials`, `packages/foo/.git`,
 * `sub/AGENTS.md` deny like the edit gate; dispatch-24h: the compare
 * lowercases, so `rm -rf .GIT` denies on case-insensitive macOS;
 * excluding `node_modules` preserves the named `rm -rf node_modules`
 * flow at any depth).
 * Placement is load-bearing: called from shellSegmentVerdict AFTER the
 * class regexes (shellPolicyVerdict, which runs before any segment verdict)
 * and AFTER the per-seat head verdict (interpreter / typed-only /
 * read-only-allowlist), BEFORE the writer fall-through allow. Order effect:
 * seeker/expert `rm` still denies G3-SHELL-DENY-UNCLASSIFIABLE via the
 * allowlist block above, dispatcher `rm` still denies G3-SHELL-DENY-TYPED-ONLY
 * — only the writer verdict changes.
 */
const SHELL_DESTRUCTIVE_REASON = "G3-SHELL-DENY-DESTRUCTIVE";
/** Git subcommands denied wholesale for the writer (dispatch-5wk `clean`;
 * dispatch-jij `daemon` + spaced `receive-pack`/`upload-pack`/
 * `upload-archive`; dispatch-em4 `apply`/`mv`/`checkout`/`restore`/`stash`/
 * `clone`). One token set, one any-token scan, one reason: the tag
 * is the established "dangerous git subcommand" channel. Known over-deny
 * (fail-closed, F-4 precedent): a path operand literally carrying one of
 * these names (`git add clean`, `git add daemon`, `git add apply`) denies too.
 * Pinned allows (NOT in this list — the pilot flow): `init` (the pilot
 * bootstrap depends on it), `add`/`commit`/`push`/`pull`/`fetch`. */
const SHELL_DENIED_GIT_SUBCOMMANDS: readonly string[] = [
  "clean",
  "daemon",
  "receive-pack",
  "upload-pack",
  "upload-archive",
  // Dispatch-em4 (Horowitz aoc review round 2, class a + class d): `apply`
  // (applies diffs to the worktree = the denied-patch class via a git head);
  // `mv` (moves files = the aoc class); `clone` (creates arbitrary directory
  // trees = file creation without approval); `checkout`/`restore`/`stash`
  // denied WHOLE (overwrite worktree files / mutate the worktree — simplest
  // fail-closed: `checkout` has non-mutating forms like `git checkout -b x`
  // and `stash` has the read-only `git stash list`, but branch ops are rare
  // writer flows — the dispatcher plans, the writer edits — so whole-deny
  // stands, F-4 precedent).
  "apply",
  "mv",
  "checkout",
  "restore",
  "stash",
  "clone",
  // Dispatch-em4 follow-up (Horowitz em4 re-review FIX 3): eight
  // worktree-mutating subcommands join the deny set — `reset` (even soft
  // reset moves HEAD; `--hard` discards worktree changes: deny whole),
  // `switch` (the `checkout` twin, incl. `-c`), `merge`, `rebase`,
  // `cherry-pick`, `revert` (all advance/rewrite the worktree), `am`
  // (apply's sibling — the denied-patch class), `worktree` (add/remove
  // mutate). Same fail-closed whole-deny posture as class d (the em4
  // class-d rationale applies verbatim) and the same over-deny class
  // (`git add reset` denies like `git add clean` — documented, not a defect).
  "reset",
  "switch",
  "merge",
  "rebase",
  "cherry-pick",
  "revert",
  "am",
  "worktree",
];
/** Protected defaults minus `node_modules/`, slash forms kept
 * (`rm -rf node_modules` must stay ALLOW, at any depth). Arm 7 runs the
 * shared case-insensitive candidate predicate over this list
 * (dispatch-h08 any-depth suffix/containment reuse; dispatch-24h
 * lowercase compare for the case-insensitive macOS FS). */
const SHELL_DESTRUCTIVE_PROTECTED: readonly string[] = PROTECTED_PATH_DEFAULTS.filter(
  (p) => p !== "node_modules/",
);
function isDestructiveOperand(token: string): boolean {
  if (token === "/" || token === "/*") return true;
  if (token.startsWith("~")) return true;
  if (token === "." || token === ".." || token.startsWith("./") || token.startsWith("../")) return true;
  if (token.startsWith("/")) return true;
  if (token.includes("$") || token.includes("`")) return true;
  // Accepted policy (NOT a defect): `*/*`-family compounds (`*/*`, `*/x`) stay
  // ALLOW -- pre-7xo arm-6 exact-`*` shape; widening arm 6 is a maintainer
  // policy question, not a defect.
  if (token === "*") return true;
  const trimmed = token.length > 1 ? token.replace(/\/+$/, "") : token;
  // Dispatch-24h + dispatch-h08: case-insensitive any-depth protected match —
  // the edit gate's candidate semantics over the node_modules-exempt list,
  // so `rm` can never delete what `edit` cannot touch.
  if (isProtectedCandidateForList(trimmed, SHELL_DESTRUCTIVE_PROTECTED)) return true;
  return false;
}
/** Strip paired outer quotes, repeatably: `'"x"'` -> `"x"` -> `x`.
 * The tokenizer never strips quotes, and quoting preserves `/`, `.`, and
 * path names (not shell metacharacters), so `rm -rf "/"` would otherwise
 * bypass the rule. Callers run isDestructiveOperand on BOTH raw and
 * stripped tokens and deny on either hit.
 * Note: stripped-form arm 2/6 hits (`rm -rf "~"`, `rm -rf "*"`) over-deny
 * benign literal deletions — fail-closed, consistent with the rule's
 * documented false-deny posture (`./build` precedent). */
/** Fully-unsquashed form: strip ALL quote chars and backslashes.
 * Closes partial-quote/backslash evasion the paired-outer strip misses:
 * adjacent-quote concat (`'/'x` -> `/x`, `'/'*` -> `/*`) and backslash
 * escapes (`\\/` -> `/`) lex into destructive operands in real shell but
 * pass both raw and outer-stripped checks unchanged. Callers run
 * isDestructiveOperand on the unsquashed form too and deny on hit.
 * Note: this over-denies exotic literal names (`\\*`, `'~x'` deny benign
 * literals) — fail-closed, consistent with the rule's documented
 * false-deny posture (`./build`, `"~"`/`"*"` precedent). */
function unsquashQuotesBackslashes(token: string): string {
  return token.replace(/['"\\]/g, "");
}
function stripOuterQuotes(token: string): string {
  let s = token;
  while (s.length >= 2) {
    const first = s[0];
    const last = s[s.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      s = s.slice(1, -1);
    } else {
      break;
    }
  }
  return s;
}
function shellDestructiveVerdict(argv: readonly string[]): AuthorityDecision | null {
  const head = shellHead(argv);
  const base = shellHeadBasename(head);
  // Dispatch-t73: deny-side unsquash — `r"m"`, `R"M"`, `/bin/r"m"` bind the
  // rm/rmdir rule via the unsquashed form (lowercase-first composes).
  const denyForms = [...shellHeadDenyForms(head), ...shellHeadDenyForms(base)];
  if (!denyForms.includes("rm") && !denyForms.includes("rmdir")) return null;
  for (const token of argv.slice(1)) {
    if (isDestructiveOperand(token)) {
      return { effect: "deny", reason: SHELL_DESTRUCTIVE_REASON };
    }
    const stripped = stripOuterQuotes(token);
    if (stripped !== token && isDestructiveOperand(stripped)) {
      return { effect: "deny", reason: SHELL_DESTRUCTIVE_REASON };
    }
    if (token.includes("'") || token.includes('"') || token.includes("\\")) {
      const unsquashed = unsquashQuotesBackslashes(token);
      if (unsquashed !== token && unsquashed !== stripped && isDestructiveOperand(unsquashed)) {
        return { effect: "deny", reason: SHELL_DESTRUCTIVE_REASON };
      }
    }
  }
  return null;
}

/** Basename of a normalized head (`/bin/sh` -> `sh`, `sh` -> `sh`).
 * Dispatch-7xo: absolute-path invocation (`/bin/sh evil.sh`) must hit the
 * same deny lists as the bare head. Checked ONLY against the deny lists
 * (interpreter + writer extra-denied): the allowlist lookup stays full-head
 * exact, so `/bin/cat README.md` still denies for read-only seats instead
 * of expanding their allow surface (fail-open direction). Likewise the
 * writer runner allowance stays exact-head: `/abs/path/bun test` skips the
 * runner rule and then denies (fail-closed; the writer runs plain
 * `bun test`) — basename `bun`/`bunx` hit the deny lists below. */
function shellHeadBasename(head: string): string {
  const slash = head.lastIndexOf("/");
  return slash >= 0 ? head.slice(slash + 1) : head;
}

/**
 * Dispatch-t73 (Horowitz jij review F2, systemic): head-level
 * quote/backslash concat bypasses every head rule — `r"m"`, `com"mand"`,
 * `gi"t-dae"mon` lex to deny-listed heads in real bash while the gate saw
 * only the quoted raw token. Deny-side matching evaluates BOTH the raw
 * lowercased head AND the fully-unsquashed form (strip ALL quote chars +
 * backslashes; already lowercase — shellHead lowercased first) against every
 * deny list (interpreter, writer extra-denied, versioned-python, dashed-git,
 * destructive rm/rmdir bind, writer git-head gate). Returns the deduped form
 * list. The allowlist and the runner allowance stay exact-full-head (no
 * expansion — the fail-open direction): a quoted `b"un" test` falls through
 * to the deny-side checks and denies interpreter-tier via unsquashed `bun`
 * (fail-closed; the writer runs plain `bun test`). Asymmetry rationale:
 * deny-side unsquash can only over-deny (fail-closed, F-4 precedent);
 * allow-side unsquash would widen the allow surface (fail-open) — never
 * expand allows.
 */
function shellHeadDenyForms(head: string): readonly string[] {
  const unsquashed = unsquashQuotesBackslashes(head);
  return unsquashed === head ? [head] : [head, unsquashed];
}

function tokenizeSegment(segment: string): readonly string[] {
  return segment.trim().split(/\s+/).filter((t) => t.length > 0);
}

function isSafeDashToken(head: string, token: string): boolean {
  if (token === "--") return true;
  if (/^-\d+$/.test(token) && (head === "head" || head === "tail")) return true;
  const base = token.split("=", 1)[0] ?? token;
  const safe = SHELL_SAFE_FLAGS[head];
  if (safe !== undefined && safe.includes(base)) return true;
  if (/^-[A-Za-z0-9]+$/.test(token)) {
    const letters = SHELL_SAFE_DASH_LETTERS[head] ?? "";
    return [...token.slice(1)].every((ch) => letters.includes(ch));
  }
  return false;
}

/** Single-segment verdict after the structural denies: per-seat head policy. */
function shellSegmentVerdict(segment: string, shellPolicy: SeatShellPolicy): AuthorityDecision | null {
  const argv = tokenizeSegment(segment);
  const head = shellHead(argv);
  if (head.length === 0) return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
  // Dispatch-7xo: the basename hits the deny lists too (`/bin/sh` -> `sh`),
  // while the runner allowance above and the allowlist below stay full-head
  // exact (rationale on shellHeadBasename).
  const base = shellHeadBasename(head);
  // Dispatch-t73: deny-side unsquash forms (raw + unsquashed, head + basename).
  const denyForms = [...shellHeadDenyForms(head), ...shellHeadDenyForms(base)];
  if (shellPolicy === "broader-shell") {
    const runnerVerdict = writerTestRunnerVerdict(argv);
    if (runnerVerdict !== undefined) return runnerVerdict;
    // Dispatch-t73: deny-side unsquash — `w"get"` denies via unsquashed `wget`.
    if (denyForms.some((form) => WRITER_EXTRA_DENIED_HEADS.includes(form))) {
      return { effect: "deny", reason: "G3-SHELL-DENY-INTERPRETER" };
    }
  }
  // Dispatch-t73: deny-side unsquash — `com"mand"`, `gi"t-dae"mon`,
  // `pytho"n"3.11`, `b"un"` deny via the unsquashed form (binds every seat).
  if (
    denyForms.some(
      (form) =>
        SHELL_INTERPRETER_HEADS.includes(form) ||
        isVersionedPythonHead(form) ||
        isDashedGitHead(form),
    )
  ) {
    return { effect: "deny", reason: "G3-SHELL-DENY-INTERPRETER" };
  }
  // Dispatch-t73: deny-side unsquash for the net-fetch tier. `wget`/`curl`/
  // `nc` live in the SHELL_NET_TOOL_RE class tier (NOT in
  // WRITER_EXTRA_DENIED_HEADS — packet correction), and a quoted `w"get"`
  // breaks the regex word-boundary, so the deny forms are tested against the
  // bare tool names here, reusing the NET-TOOL channel. No reason drift: raw
  // `wget` never reaches this line (the class regex fires first), so this
  // block fires on quoted forms only. Binds every seat.
  if (denyForms.some((form) => /^(curl|wget|nc)$/.test(form))) {
    return { effect: "deny", reason: "G3-SHELL-DENY-NET-TOOL" };
  }
  if (shellPolicy === "typed-tools-only") {
    return { effect: "deny", reason: "G3-SHELL-DENY-TYPED-ONLY" };
  }
  const allowEntry = SHELL_READONLY_HEADS[head];
  if (shellPolicy === "read-only-allowlist") {
    if (allowEntry === undefined) {
      return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
    }
    let operands = argv.slice(1);
    if (allowEntry.subcommands !== undefined) {
      const sub = operands[0] ?? "";
      if (!allowEntry.subcommands.includes(sub)) {
        return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
      }
      operands = operands.slice(1);
    }
    for (const token of operands) {
      // Dispatch-t73: deny-side flag unsquash — a quoted dangerous flag
      // denies via the unsquashed form; benign quoted flags (`"--grep=x"`)
      // are not in the dangerous set and stay unaffected.
      // Dispatch-2qg (Horowitz t73 review F-1): blanket dash arm also tests
      // the unsquashed form — `"--pre"` unsquashes to `--pre` (starts with
      // `-`, fails isSafeDashToken) → deny OPTION, parity with the unquoted
      // form. PARITY TRACE (verified against the code, unquoted first):
      // `rg --grep=x file` denies OPTION (not safe-listed for rg) → quoted
      // denies too; `git log --grep=x` ALLOWS (`--grep` is safe-listed for
      // git) → quoted allows too via isSafeDashToken(head, unsquashed).
      // OR-composition keeps this deny-side-only: no existing deny flips.
      const unsquashed = unsquashQuotesBackslashes(token);
      if (
        SHELL_DANGEROUS_FLAG_RE.test(token) ||
        SHELL_DANGEROUS_FLAG_RE.test(unsquashed)
      ) {
        return { effect: "deny", reason: "G3-SHELL-DENY-OPTION" };
      }
      if (
        (token.startsWith("-") && !isSafeDashToken(head, token)) ||
        (unsquashed.startsWith("-") && !isSafeDashToken(head, unsquashed))
      ) {
        return { effect: "deny", reason: "G3-SHELL-DENY-OPTION" };
      }
      if (SHELL_TRAVERSAL_RE.test(token)) {
        return { effect: "deny", reason: "G3-SHELL-DENY-TRAVERSAL" };
      }
    }
    return null;
  }
  // Dispatch-uyu: destructive-operand rule — after the per-seat head verdict
  // above (interpreter / typed-only / read-only-allowlist), before the
  // writer fall-through below. Only the writer reaches here for rm/rmdir:
  // seeker/expert already denied UNCLASSIFIABLE, dispatcher TYPED-ONLY.
  const destructive = shellDestructiveVerdict(argv);
  if (destructive !== null) return destructive;
  // Dispatch-5wk: `git clean` (any flags) denies for the writer — wholesale
  // untracked wipe; the writer has `rm` for deliberate deletions, so no
  // writer need exists. Decision: deny the subcommand entirely (not a flag
  // pattern: `-f`/`-d`/`-x` are ordinary flags elsewhere — `-d` is a safe
  // `ls` letter — so flag-scoping would either over-deny globally or invite
  // `-fd`-bundle evasion). Horowitz follow-up: git global options can sit
  // between the head and the subcommand (`git -C . clean`, `git --no-pager
  // clean`), and the tokenizer never strips quotes (`git "clean"`), so the
  // check scans EVERY argv token (quote-stripped via stripOuterQuotes) for
  // exactly `clean` instead of testing argv[1]. Known over-deny
  // (fail-closed, F-4 precedent): a path operand literally named `clean`
  // (`git add clean`) denies too: documented, not a defect.
  // Dispatch-jij (Horowitz 5wk re-review): the same one-rule shape covers
  // the git-network forms — `daemon` (listener serving the workspace repo)
  // plus spaced `receive-pack`/`upload-pack`/`upload-archive` (dashed forms
  // already deny interpreter-tier via isDashedGitHead). Token-set extension,
  // not a second rule: one scan, one reason, one over-deny class
  // (`git add daemon` denies like `git add clean`).
  // Seeker/expert already deny UNCLASSIFIABLE
  // (none of these are allowlisted git subcommands), dispatcher TYPED-ONLY,
  // so this writer-reached-only check causes no seat drift. Basename leg
  // per the 7xo deny-side convention (`/usr/bin/git clean -fdx` denies).
  // Dispatch-jij F1 (Horowitz focused review): also test the fully-unsquashed
  // form (strip ALL quote chars + backslashes — same mechanism as the rm rule).
  // stripOuterQuotes-only misses adjacent-quote concat (`"da"emon` ->
  // `daemon`, `"cle"an` -> `clean`) which lexes to the denied name in real
  // bash — those denies are correct. Deny on either stripped or unsquashed
  // hit. Dispatch-jij re-review correction: the unsquash-exact over-deny
  // families are (a) tokenizer fragments of quoted multi-word operands —
  // tokenizeSegment (above) splits on whitespace with no quote awareness, so
  // `git commit -m "clean up"` yields fragment `"clean`, which unsquashes
  // to `clean` (real bash lexes the word as `clean up`); a widening of the
  // pre-existing standalone-fragment artifact (`git commit -m "the clean
  // build"` already denied pre-F1 via the strip arm) — and (b) escaped
  // quote/backslash operands (`git add da\'emon` lexes to `da'emon` but
  // unsquashes to `daemon`; `git add cl\\ean` likewise). No local scoping
  // is possible: `git d"aemon` / `git da\emon` lex to the denied name with
  // an unpaired quote/backslash, per-fragment indistinguishable from the
  // artifact shapes without quote-aware tokenization — fail-closed stands,
  // writer workaround is rephrasing/rename.
  // Dispatch-t73: deny-side unsquash — `g"it" clean` binds the
  // denied-git-subcommand rule via the unsquashed form (writer-reached-only;
  // read-only seats already returned above, so no allowlist drift).
  if (denyForms.includes("git")) {
    if (
      argv
        .slice(1)
        .some(
          (token) =>
            SHELL_DENIED_GIT_SUBCOMMANDS.includes(stripOuterQuotes(token)) ||
            SHELL_DENIED_GIT_SUBCOMMANDS.includes(unsquashQuotesBackslashes(token)),
        )
    ) {
      return { effect: "deny", reason: SHELL_DESTRUCTIVE_REASON };
    }
  }
  for (const token of argv.slice(1)) {
    // Dispatch-t73: deny-side flag unsquash — `git shell "-c" x` denies via
    // unsquashed `-c` (benign quoted flags stay unaffected — same rationale
    // as the allowlist loop above).
    if (
      SHELL_DANGEROUS_FLAG_RE.test(token) ||
      SHELL_DANGEROUS_FLAG_RE.test(unsquashQuotesBackslashes(token))
    ) {
      return { effect: "deny", reason: "G3-SHELL-DENY-OPTION" };
    }
    if (SHELL_TRAVERSAL_RE.test(token)) {
      return { effect: "deny", reason: "G3-SHELL-DENY-TRAVERSAL" };
    }
  }
  return null;
}

/**
 * Pure command verdict: deny reason or null (passes the policy).
 * Structural evasion denies bind every seat; the head allowlist binds
 * read-only seats while the broader shell performs the structural +
 * dangerous-flag checks only. Unknown policies fail closed.
 */
export function shellPolicyVerdict(
  command: string,
  shellPolicy: SeatShellPolicy = "broader-shell",
): AuthorityDecision | null {
  // Dispatch-uyu round-three/four: join backslash-newline continuations BEFORE
  // anything else for ODD backslash runs only: bash lexes `\\` as one literal
  // backslash (the pair is consumed by the escape), so the newline after an
  // even run TERMINATES instead of continuing. The odd-run join consumes
  // backslash-pairs plus one more backslash and the newline; even runs leave
  // the newline for the compound split, restoring the round-three per-segment
  // deny. The preceding space is preserved, so `rm -rf \` + newline + `/`
  // lexes as `rm -rf /`. Order is join -> class regexes -> compound split ->
  // segment verdicts (recursion re-applies the join idempotently).
  // JS lookbehind is supported in the Node >=22 / bun runtimes (green suite
  // below), so no scanner fallback was needed.
  const lexed = command.replace(/(?<!\\)(?:\\\\)*\\\r?\n/g, "");
  if (lexed.trim().length === 0) {
    return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
  }
  // F-4 disclosure: the class regexes below match the whole command string,
  // so they over-deny fail-closed (the safe direction). Known over-denies:
  // `rg -n "GIT_PAGER" src` (ENV-TRICK) and `git log --grep curl` (NET-TOOL)
  // are denied.
  if (SHELL_NET_TOOL_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-NET-TOOL" };
  }
  if (SHELL_LOOPBACK_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-LOOPBACK-PORT" };
  }
  if (SHELL_CREDENTIAL_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-CREDENTIAL" };
  }
  if (SHELL_ENV_PREFIX_RE.test(lexed) || SHELL_ENV_TRICK_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-ENV" };
  }
  if (SHELL_REDIRECT_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-REDIRECT" };
  }
  const segments = lexed.split(SHELL_COMPOUND_SPLIT_RE);
  if (segments.length > 1) {
    let sawCommand = false;
    for (const segment of segments) {
      if (segment.trim().length === 0) continue;
      sawCommand = true;
      const verdict = shellPolicyVerdict(segment, shellPolicy);
      if (verdict !== null) return verdict;
    }
    if (!sawCommand) {
      return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
    }
    return null;
  }
  if (SHELL_PIPE_RE.test(lexed) || SHELL_SUBSTITUTION_RE.test(lexed)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-PIPE" };
  }
  if (shellPolicy !== "typed-tools-only" && shellPolicy !== "read-only-allowlist" && shellPolicy !== "broader-shell") {
    return { effect: "deny", reason: "G3-SHELL-DENY-UNCLASSIFIABLE" };
  }
  return shellSegmentVerdict(lexed, shellPolicy);
}

/** Seat lookup for shell queries: unknown agents fail closed at the call site. */
function shellPolicyForAgent(agent: string): SeatShellPolicy | undefined {
  return DISPATCH_SEATS.find((s) => s.id === agent)?.shellPolicy;
}

/**
 * Path-level scope check (RUN6A §2, dispatch-2gy design D): a resource
 * resolving outside the caller's ACTIVE scope base denies, except
 * /dev/null. The second argument is the caller's active scope base (the
 * per-session base when known), not necessarily the setup workspace root.
 * Relative resources resolve against that base, so `../` escapes deny;
 * command strings (spaces) resolve inside and never trip this gate —
 * shell workdir scope stays in the before-hook, not this pure function.
 */
export function isOutOfScope(resource: string, workspaceRoot: string): boolean {
  if (resource === "/dev/null") return false;
  const resolved = path.resolve(workspaceRoot, resource);
  const root = path.normalize(workspaceRoot);
  return resolved !== root && !resolved.startsWith(root + path.sep);
}

export function isProtectedPath(workspaceRelativePath: string): boolean {
  // Dispatch-24h: lowercase compare — on a case-insensitive FS `.GIT/HEAD`
  // IS `.git/HEAD`, so the floor must reach the same verdict.
  const lowered = workspaceRelativePath.toLowerCase();
  return PROTECTED_PATH_DEFAULTS.some((p) => {
    const pl = p.toLowerCase();
    return lowered === pl || lowered.startsWith(pl);
  });
}

/**
 * Shared case-insensitive protected-candidate predicate over an explicit
 * list (dispatch-24h: every path-string compare lowercases, so mixed-case
 * forms hit the floor on case-insensitive macOS; dispatch-h08: the
 * destructive rule's arm 7 reuses these any-depth suffix/containment
 * semantics over the node_modules-exempt list, so `rm` denies wherever
 * `edit` denies). Lists keep their original slash forms: slash-terminated
 * entries enforce the segment boundary in the prefix check while the loop
 * strips internally for the suffix/containment checks.
 */
function isProtectedCandidateForList(
  workspaceRelative: string,
  list: readonly string[],
): boolean {
  const rawLower = workspaceRelative.toLowerCase();
  const trimmedLower = (
    workspaceRelative.length > 1 ? workspaceRelative.replace(/\/+$/, "") : workspaceRelative
  ).toLowerCase();
  for (const p of list) {
    const pl = p.toLowerCase();
    if (
      rawLower === pl ||
      rawLower.startsWith(pl) ||
      trimmedLower === pl ||
      trimmedLower.startsWith(pl)
    ) {
      return true;
    }
  }
  if (trimmedLower === "agents.md" || trimmedLower.endsWith("/agents.md")) return true;
  for (const p of list) {
    const pt = (p.length > 1 ? p.replace(/\/+$/, "") : p).toLowerCase();
    const psl = p.toLowerCase();
    if (trimmedLower === pt) return true;
    if (trimmedLower.endsWith(`/${pt}`)) return true;
    if (pt.length > 0 && trimmedLower.includes(`/${psl}`)) return true;
    if (pt === "credentials") {
      if (trimmedLower.endsWith("/credentials") || trimmedLower.includes("/credentials/")) {
        return true;
      }
    }
  }
  return false;
}

/** Workspace-relative candidate check: exact/prefix (existing) plus
 * any-depth suffix for the AGENTS.md chain and directory protections.
 * Deny-more is the safe direction (fail-closed floor). Case-insensitive
 * per dispatch-24h. */
function isProtectedCandidate(workspaceRelative: string): boolean {
  return isProtectedCandidateForList(workspaceRelative, PROTECTED_PATH_DEFAULTS);
}

/** Absolute-path floor check independent of the workspace root
 * (defense-in-depth for absolute wanted resources outside the root). */
function isProtectedAbsolute(absolutePath: string): boolean {
  const segs = absolutePath.split("/").filter((s) => s.length > 0);
  for (let i = 0; i < segs.length; i++) {
    // Dispatch-24h: lowercase the suffix — `/x/.GIT/HEAD` IS `/x/.git/HEAD`.
    // Over-deny on a case-sensitive FS (lowercase `agents.md` ≠ `AGENTS.md`
    // there) is the fail-closed direction.
    const rest = segs.slice(i).join("/").toLowerCase();
    if (rest === "agents.md") return true;
    if (rest === ".git" || rest.startsWith(".git/")) return true;
    if (rest === ".opencode/plugins" || rest.startsWith(".opencode/plugins/")) return true;
    if (rest === ".agents" || rest.startsWith(".agents/")) return true;
    if (rest === "node_modules" || rest.startsWith("node_modules/")) return true;
    if (rest === "credentials" || rest.startsWith("credentials/")) return true;
  }
  return false;
}

/** Protected-floor check covering absolute-form wanted resources
 * (dispatch-90x Q2). Relative candidates check directly (plus AGENTS.md
 * any-depth suffix); absolute candidates resolve to workspace-relative
 * via the workspace root (and via the session location directory when
 * available)
 * and also check absolute segments, so `.../AGENTS.md` denies even with
 * a live approval, regardless of match direction. */
export function isProtectedResource(
  resource: string,
  workspaceRoot: string,
  projectDirectory?: string | undefined,
): boolean {
  const normalized = normalizeResourcePath(resource);
  if (!path.isAbsolute(normalized)) {
    if (isProtectedCandidate(normalized)) return true;
    // Host-relative protected files (e.g. base-dir AGENTS.md) still
    // present as workspace-relative suffixes; the candidate suffix above
    // already covers them. Session resolution is a second net for
    // `./`-prefixed or otherwise obscured forms.
    if (projectDirectory !== undefined && projectDirectory.length > 0) {
      try {
        if (path.isAbsolute(projectDirectory)) {
          const abs = normalizeResourcePath(path.resolve(projectDirectory, normalized));
          const rel = path.relative(workspaceRoot, abs);
          if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
            if (isProtectedCandidate(rel)) return true;
          }
          if (path.isAbsolute(abs) && isProtectedAbsolute(abs)) return true;
        }
      } catch {
        // Resolution failure is not a floor pass; the approval gate below
        // still fails closed. Ignore here.
      }
    }
    // Workspace-root resolution for `./`-style relative forms.
    try {
      const abs = normalizeResourcePath(path.resolve(workspaceRoot, normalized));
      const rel = path.relative(workspaceRoot, abs);
      if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
        if (isProtectedCandidate(rel)) return true;
      }
    } catch {
      // Ignore; approval gate fails closed below.
    }
    return false;
  }
  const rel = path.relative(workspaceRoot, normalized);
  if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
    if (isProtectedCandidate(rel)) return true;
  }
  if (projectDirectory !== undefined && projectDirectory.length > 0) {
    try {
      if (path.isAbsolute(projectDirectory)) {
        const rel2 = path.relative(workspaceRoot, normalized);
        if (rel2 !== "" && !rel2.startsWith("..") && !path.isAbsolute(rel2)) {
          if (isProtectedCandidate(rel2)) return true;
        }
      }
    } catch {
      // Ignore; absolute segment check below still applies.
    }
  }
  return isProtectedAbsolute(normalized);
}

export function evaluateAuthority(
  query: AuthorityQuery,
  registry: GrantRegistry,
  workspaceRoot: string,
): AuthorityDecision {
  const action = normalizeAction(query.action);
  if (action === "shell") {
    const command = query.resources.map((r) => String(r)).join("\n");
    const shellPolicy = shellPolicyForAgent(query.agent);
    if (shellPolicy === undefined) {
      return { effect: "deny", reason: "G3-SHELL-DENY-UNKNOWN-SEAT" };
    }
    return shellPolicyVerdict(command, shellPolicy) ?? { effect: "allow", reason: "G3-SHELL-ALLOW" };
  }
  if (!GATED_ACTIONS.includes(action)) {
    return { effect: "allow", reason: "G3-PASS-NON-GATED" };
  }
  // Single-base per event (the same base the host relativizes against):
  // projectDirectory when it is an absolute path, else the workspaceRoot
  // fallback (fail-closed when session info is absent).
  const scopeBase =
    typeof query.projectDirectory === "string" && path.isAbsolute(query.projectDirectory)
      ? query.projectDirectory
      : workspaceRoot;
  // Defense-in-depth pre-filter (dispatch-npj Part 1): raw delivered
  // resources resolve against the single scope base. Relative deliveries must
  // also pass the resolved-absolute scope check below; both bind.
  for (const resource of query.resources) {
    if (isOutOfScope(normalizeResourcePath(resource), scopeBase)) {
      return { effect: "deny", reason: "G3-SCOPE-BLOCK" };
    }
  }
  for (const resource of query.resources) {
    if (isProtectedResource(resource, workspaceRoot, query.projectDirectory)) {
      return { effect: "deny", reason: "G3-PROTECTED-FLOOR" };
    }
  }
  // dispatch-2gy design D fail-closed base requirement: when the caller
  // requires a per-session base, an absent base denies G3-SCOPE-BLOCK
  // WITHOUT consuming any approval (unknown/pending state never allows).
  if (query.requireSessionBase === true) {
    if (
      typeof query.projectDirectory !== "string" ||
      query.projectDirectory.length === 0 ||
      !path.isAbsolute(query.projectDirectory)
    ) {
      return { effect: "deny", reason: "G3-SCOPE-BLOCK" };
    }
  }
  // Single-base resolution (revision round 3, HIGH-1; dispatch-2gy design D
  // keeps the known-P behavior unchanged): the host delivers
  // edit resources relative to the evaluating session's session location
  // directory (`info.location.directory` — the host working-directory base,
  // distinct from `info.location.project.directory`), so resolve relative
  // wanted against exactly that base, then exact-match. Absolute delivered
  // resources are used
  // as-is post-normalization. Legacy relative-stored records never match:
  // resolved wanted is always absolute, and a relative stored string can
  // never equal a resolved absolute. Fail closed (G3-NO-APPROVAL) when a
  // relative wanted has no absolute base — this eliminates Q1 entirely (no
  // cross-project arm) and MEDIUM-3 with it (approve requires absolute
  // input, so stored is absolute by construction).
  const normalized = query.resources.map((r) => normalizeResourcePath(String(r)));
  const needsResolution = normalized.some((r) => !path.isAbsolute(r));
  let resolved: readonly string[];
  if (!needsResolution) {
    resolved = normalized;
  } else {
    const base = query.projectDirectory;
    if (base === undefined || base.length === 0 || !path.isAbsolute(base)) {
      return { effect: "deny", reason: "G3-NO-APPROVAL" };
    }
    try {
      const normBase = normalizeResourcePath(base);
      resolved = normalized.map((n) =>
        path.isAbsolute(n) ? n : normalizeResourcePath(path.resolve(normBase, n)),
      );
    } catch {
      return { effect: "deny", reason: "G3-NO-APPROVAL" };
    }
  }
  // Scope + floor on the resolved absolute form (dispatch-npj Part 1;
  // dispatch-2gy design D: known-P behavior unchanged, and the base-required
  // deny above consumes no approval). Interaction (documented semantics):
  // the workspace-root resolution check above stays as defense in depth AND
  // the resolved-absolute check below governs the match path — relative
  // deliveries must pass BOTH. The resolved absolute (resolve(session
  // location directory, delivered) for relative deliveries; as-is for
  // absolute deliveries) must pass the scope check before the approval match
  // consumes it. This closes the false-allow when P sits outside WS (raw
  // WS-resolution passes inside WS while the P-resolution lands on an
  // out-of-WS approval). The retained WS check keeps the false-deny
  // direction fail-closed: a `../`-form target whose WS-resolution escapes
  // WS still denies G3-SCOPE-BLOCK even when the P-resolution would keep it
  // inside WS (over-deny is the safe direction).
  for (const resource of resolved) {
    if (isOutOfScope(resource, scopeBase)) {
      return { effect: "deny", reason: "G3-SCOPE-BLOCK" };
    }
  }
  // Floor on the resolved absolute form as well (relative-delivered
  // protected paths land here; absolute-delivered already checked above).
  for (const resource of resolved) {
    if (isProtectedResource(resource, workspaceRoot, query.projectDirectory)) {
      return { effect: "deny", reason: "G3-PROTECTED-FLOOR" };
    }
  }
  const approval = registry.findLiveApproval(
    action,
    resolved,
    query.sessionLineage !== undefined ? { allowedSessionIDs: query.sessionLineage } : undefined,
  );
  if (approval !== undefined) {
    registry.consumeApproval(approval.approvalId, query.sessionID);
    return { effect: "allow", reason: "G3-APPROVED" };
  }
  return { effect: "deny", reason: "G3-NO-APPROVAL" };
}
