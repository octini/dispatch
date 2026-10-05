// Permission gate: the pi.on("tool_call") wrapper per the F2-PE-13 mapping.
// Capability + operation + arguments + resolved targets via OUR OWN resolver —
// the host supplies only raw args + cwd. Policy: global deny floor + four
// per-seat policies + the F2-Q6 explicit-instruction exception (validated
// config mechanism only). Ambiguity or missing policy = deny + log + PARK
// (F3-SD-04a), never silent. Fail-closed on thrown errors. Names alone never
// authorize (the #7406 registration race): every decision keys per tool with
// bounded input previews.
//
// Absence-path rebuttal (cobain + novoselic): The gate-attach throw covers the attached-but-failed path (FIND-3). The only remaining absence class is the plugin failing to LOAD at all — a HOST-level extension-load event outside Dispatch's enforcement (the host surfaces its load error); Dispatch's policy scope is the sessions where Dispatch loads, and there the gate ALWAYS attaches (the throw). A non-Dispatch plain Pi session is the user's own surface.

import type { PolicyConfig, PolicyOutcome, SeatId, ValidatedConfigChange } from "./config.js";
import * as dispatcherSeat from "./seats/dispatcher.js";
import * as writerSeat from "./seats/writer.js";
import * as seekerSeat from "./seats/seeker.js";
import * as expertSeat from "./seats/expert.js";

export const RECURRING_THRESHOLD = 3;
export const PREVIEW_BOUND = 120;

/** Fifth evaluation class (BAND-1+BAND-2, tgo-88fa): the primary session's
 * non-beads calls (incl. bash) evaluate as "user-primary" — NOT the writer
 * seat. Authorization source = the user's recorded keep-decision (F2-PE-01
 * explicit user instruction, dated in docs/PIN-RECORD.md §§15-17) — never
 * the writer-config membership, so dropping bash from the Writer seat config
 * does NOT silently kill the user's own primary-session shell (no hidden
 * coupling). Revocation path = a new user instruction, per F2-PE-06.
 * Guard layers = the same screening in full (traversal, missing-command
 * fail-closed, protected-path write-intent, install-scope, audit).
 * Audit attribution keys to "user-primary", never writer-seat actions. */
export type GateSeat = SeatId | "user-primary";

export interface GateToolCall {
  seat: GateSeat;
  /** Tool capability name. Never sufficient alone (F2-PE-13). */
  tool: string;
  operation: string;
  /** Raw args from the host. Only raw input — targets resolve here. */
  args: Record<string, unknown>;
  cwd: string;
  taskId: string;
  /** Host-validated envelope authority: approved scope paths. */
  scopePaths: string[];
  /** F2-Q6 path only: permission edits ride this validated mechanism. */
  configChange?: ValidatedConfigChange;
}

export interface GateDecision {
  outcome: PolicyOutcome;
  reason: string;
  parked: boolean;
  targets: string[];
}

export interface AuditEntry {
  seq: number;
  taskId: string;
  seat: GateSeat;
  tool: string;
  operation: string;
  outcome: PolicyOutcome;
  reason: string;
  targetsPreview: string;
  /** Bounded preview of raw inputs: fixed key allowlist + value-pattern best-effort (P-RED-17, never leak-proof). F2-PE-12 redaction applies to ALL audit records incl. denials: action/reason present, secret values absent. */
  argsPreview: string;
  attemptCount: number;
  /** BAND-4 KNOWN-PASSES alert (metric only, no behavior change): true when a bash command matches a KNOWN-PASSES pattern — the evidence trigger for the OS-sandbox enhancement. */
  knownPassAlert: boolean;
}

const REDACT_KEYS = new Set([
  "apikey",
  "key",
  "token",
  "secret",
  "password",
  "passwd",
  "auth",
  "authorization",
  "credential",
  "credentials",
  "accesskey",
  "secretkey",
]);

/** Fixed-allowlist key check: exact normalized name only (no substring match). */
function isRedactKey(key: string): boolean {
  return REDACT_KEYS.has(key.toLowerCase().replace(/[^a-z0-9]/g, ""));
}
const VALUE_SECRET = /(?:sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,}|AKIA[0-9A-Z]{16}|xox[bpas]-[A-Za-z0-9-]{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})/;
const HIGH_ENTROPY_TOKEN = /^[A-Za-z0-9_\-+=/]{32,}$/;
const EVASION = /[|>&;`$]|(\$\()|(GIT_|PAGER|EDITOR)/;

function looksHighEntropy(text: string): boolean {
  if (!HIGH_ENTROPY_TOKEN.test(text)) return false;
  return /[a-z]/.test(text) && /[A-Z]/.test(text) && /[0-9]/.test(text);
}

function redact(value: unknown): string {
  const text = String(value);
  return text.length > PREVIEW_BOUND ? `${text.slice(0, PREVIEW_BOUND)}…` : text;
}

/** Defensive preview of raw args: never throws; fixed key allowlist + value-pattern best-effort (not a leak-proof guarantee). */
function safeArgsPreview(args: Record<string, unknown> | undefined): string {
  try {
    return Object.entries(args ?? {}).map(([k, v]) => `${k}=${previewArg(k, v)}`).join(" ");
  } catch {
    return "[unreadable inputs]";
  }
}

/** Bounded preview of one argument value: fixed key allowlist + value-pattern best-effort (never a leak-proof guarantee). */
export function previewArg(key: string, value: unknown): string {
  if (isRedactKey(key)) return "[redacted]";
  if (typeof value === "string" && (VALUE_SECRET.test(value) || looksHighEntropy(value))) return "[redacted]";
  return redact(value);
}

/**
 * OUR OWN target resolver. The host supplies raw args + cwd; resolved
 * targets are computed here: path-like arg values resolve against cwd and
 * normalize. Relative paths that normalize outside cwd are traversal escapes
 * (see hasTraversalEscape, denied in evaluate) — this function returns the
 * normalized targets only.
 *
 * Known boundary: this resolver does NOT chase symlinks, and check-time
 * resolution races use-time reality (TOCTOU) — the host must revalidate at
 * use; a resolved target is an advisory classification input, not a guarantee.
 */
export function resolveTargets(args: Record<string, unknown>, cwd: string): string[] {
  const targets: string[] = [];
  const collect = (value: unknown): void => {
    if (typeof value === "string" && (value.includes("/") || value.startsWith("."))) {
      const clean = value.split(/[?#]/)[0] ?? value;
      if (clean.length > 0 && clean.length <= 512) {
        const base = cwd.endsWith("/") ? cwd.slice(0, -1) : cwd;
        const joined = clean.startsWith("/") ? clean : `${base}/${clean}`;
        const parts: string[] = [];
        for (const seg of joined.split("/")) {
          if (seg === "" || seg === ".") continue;
          if (seg === "..") parts.pop();
          else parts.push(seg);
        }
        targets.push(`/${parts.join("/")}`);
      }
    } else if (Array.isArray(value)) {
      for (const item of value) collect(item);
    } else if (typeof value === "object" && value !== null) {
      for (const item of Object.values(value as Record<string, unknown>)) collect(item);
    }
  };
  collect(args);
  return [...new Set(targets)];
}

const DEFAULT_PROTECTED = ["/.git", "/.env", "/credentials", "/node_modules"];

function targetSegments(p: string): string[] {
  return p.split("/").filter((s) => s.length > 0);
}

/** Path-segment match: exact segments, or a trailing dot-extension on the
 * final needle segment (so /a/credentials.txt matches /credentials but
 * /.github/workflows/x never matches /.git). */
function needleMatches(target: string, needle: string): boolean {
  if (target === needle || target.startsWith(`${needle}/`)) return true;
  const nSegs = targetSegments(needle);
  if (nSegs.length === 0) return false;
  const tSegs = targetSegments(target);
  if (tSegs.length < nSegs.length) return false;
  for (let i = 0; i <= tSegs.length - nSegs.length; i++) {
    let ok = true;
    for (let j = 0; j < nSegs.length; j++) {
      const t = tSegs[i + j] as string;
      const n = nSegs[j] as string;
      const isLast = j === nSegs.length - 1;
      if (t === n) continue;
      if (isLast && t.startsWith(`${n}.`)) continue;
      ok = false;
      break;
    }
    if (ok) return true;
  }
  return false;
}

function isProtected(target: string, extra: string[]): boolean {
  const needles = [...DEFAULT_PROTECTED, ...extra.map((p) => (p.startsWith("/") ? p : `/${p}`))];
  return needles.some((n) => needleMatches(target, n));
}

/** Traversal-escape flag: a RELATIVE path-like value that normalizes outside
 * cwd. Absolute paths are scope-checked, not flagged here. */
export function hasTraversalEscape(args: Record<string, unknown>, cwd: string): boolean {
  const base = cwd.endsWith("/") ? cwd.slice(0, -1) : cwd;
  const depth = targetSegments(base).length;
  let escaped = false;
  const check = (value: unknown): void => {
    if (escaped) return;
    if (typeof value === "string" && (value.includes("/") || value.startsWith("."))) {
      const clean = (value.split(/[?#]/)[0] ?? value);
      if (clean.length === 0 || clean.length > 512 || clean.startsWith("/")) return;
      const parts: string[] = [...targetSegments(base)];
      for (const seg of clean.split("/")) {
        if (seg === "" || seg === ".") continue;
        if (seg === "..") {
          // A relative ".." that would pop at or above the cwd root escapes
          // (cwd "/" has no outside). Pops within cwd are fine.
          if (parts.length <= depth) {
            if (depth > 0) escaped = true;
            return;
          }
          parts.pop();
        } else {
          parts.push(seg);
        }
      }
    } else if (Array.isArray(value)) {
      for (const item of value) check(item);
    } else if (typeof value === "object" && value !== null) {
      for (const item of Object.values(value as Record<string, unknown>)) check(item);
    }
  };
  check(args);
  return escaped;
}

/** Single-source seat toolsets: the gate reads the seat configs, never a second list (F15 one-home for policy encoding). */
const SEAT_TOOLSETS: Record<SeatId, { tools: Array<{ name: string }> }> = {
  dispatcher: dispatcherSeat,
  writer: writerSeat,
  seeker: seekerSeat,
  expert: expertSeat,
};

/** Seat tool names in seat-config order (retrieval-first per F10-WR-14).
 * The single source for the gate AND the Pi per-seat tool exposure
 * (pi-entry.ts setActiveTools narrowing) — no second list lives anywhere.
 * EXCEPTION (BAND-1): user-primary reads its explicit USER_PRIMARY_TOOLS
 * list (user keep-decision source), never the Writer config — no hidden
 * coupling. */
export function seatToolNames(seat: GateSeat): string[] {
  if (seat === USER_PRIMARY_SEAT) return [...USER_PRIMARY_TOOLS];
  return SEAT_TOOLSETS[seat].tools.map((t) => t.name);
}

/** Per-tool authored mapping (F2-PE-13); PS-GATE-04 verification pending. Unknown tools park pending mapping. */
type ToolClass =
  | "retrieval"
  | "read"
  | "archive-write"
  | "beads-read"
  | "beads-mutation"
  | "edit"
  | "shell-bounded"
  | "shell-arbitrary"
  | "dispatch"
  | "config";

const TOOL_CLASSES: Record<string, ToolClass> = {
  web_search: "retrieval",
  web_fetch: "retrieval",
  web_crawl: "retrieval",
  memory_recall: "read",
  memory_read: "read",
  ctx_archive_read: "read",
  ctx_archive_write: "archive-write",
  read: "read",
  grep: "read",
  beads_show: "beads-read",
  beads_list: "beads-read",
  beads_search: "beads-read",
  beads_ready: "beads-read",
  beads_blocked: "beads-read",
  beads_memories: "beads-read",
  beads_create: "beads-mutation",
  beads_update: "beads-mutation",
  beads_claim: "beads-mutation",
  beads_close: "beads-mutation",
  beads_reopen: "beads-mutation",
  beads_dep: "beads-mutation",
  edit: "edit",
  write: "edit",
  shell_git_show: "shell-bounded",
  shell_rg: "shell-bounded",
  dispatch_git_log: "read",
  dispatch_git_show: "read",
  dispatch_git_status: "read",
  dispatch_git_rev_parse: "read",
  dispatch_git_ls_files: "read",
  bash: "shell-arbitrary",
  dispatch: "dispatch",
  dispatch_task: "dispatch",
  // F5-DS-04 cancel (tgo-kyve re-review): the Dispatcher-owned delegation-
  // lifecycle family (kill spawn, bar id, park branch), NOT beads-mutation —
  // a taskId-only cancel carries no path targets and the live spawned path
  // bears scopePaths=[] for non-beads_ tools, so beads-mutation would park
  // it at the missing-scope floor and defeat reachability. Dispatcher allows;
  // writer/user-primary/seeker/expert deny via the dispatch seat policy.
  dispatch_cancel: "dispatch",
  dispatch_status: "read",
  dispatch_board: "read",
  config_update: "config",
};

/** Writer bash policy disclosure strings (tgo-88fa shell-hurdle clearance;
 * F13-VH-11 signed-string discipline — listed in docs/PIN-RECORD.md 15
 * and .tgo/tgo-88fa/progress.md; never print credential values). */
export const WRITER_BASH_ALLOW_REASON =
  "writer bash allowed: the implementer's shell under guard (supervised pilot + audit; static write-intent screen only, dynamic effects not statically provable)";
export const NON_WRITER_BASH_DENY_REASON =
  "bash denied: the seat's shell is not granted; use typed alternatives (read, grep, dispatch_git_log, dispatch_git_show, dispatch_git_status, dispatch_git_rev_parse, dispatch_git_ls_files, beads reads) or route execution through the writer";
/** Fail-closed reason for bash without a classifiable command string (F2-PE-02 deny floor). */
export const BASH_MISSING_COMMAND_DENY_REASON = "unclassifiable invocation: command missing";

/** User-primary bash allow reason (BAND-1+BAND-2; F13-VH-11 signed string —
 * listed in docs/PIN-RECORD.md §17; never print credential values). Names
 * the class (user-primary) and the source (user keep-decision, not
 * writer-config membership). */
export const USER_PRIMARY_BASH_ALLOW_REASON =
  "user-primary bash allowed: the user's own shell under guard (F2-PE-01 keep-decision; supervised pilot + audit; static write-intent screen only, dynamic effects not statically provable)";

/** User-primary evaluation class id (BAND-1+BAND-2). Primary-session
 * non-beads audit attribution keys here, never as writer-seat actions. */
export const USER_PRIMARY_SEAT = "user-primary" as const;

/** User-primary toolset (tgo-88fa probe fix): explicit list authorized by the
 * user's keep-decision — the DISPATCHER's toolset UNION {bash}. NEVER derived
 * from the Writer seat config (the probe defect: the bash-substitution
 * mechanism conflated seat resolution with toolset/grants and inherited the
 * Writer seat, so dispatch_task denied in the user's own session). Drift is a
 * conscious record update, not a silent grant change: the
 * user-primary-matches-dispatcher-union-bash test pins the set equality, so a
 * Dispatcher toolset change fails loudly here instead of drifting silently. */
export const USER_PRIMARY_TOOLS: readonly string[] = [
  "web_search",
  "web_fetch",
  "memory_recall",
  "memory_read",
  "ctx_archive_read",
  "ctx_archive_write",
  "beads_create",
  "beads_update",
  "beads_claim",
  "beads_close",
  "beads_reopen",
  "beads_dep",
  "beads_show",
  "beads_list",
  "beads_search",
  "beads_ready",
  "beads_blocked",
  "beads_memories",
  "dispatch",
  "dispatch_task",
  "dispatch_cancel",
  "read",
  "dispatch_board",
  "dispatch_git_log",
  "dispatch_git_show",
  "dispatch_git_status",
  "dispatch_git_rev_parse",
  "dispatch_git_ls_files",
  "bash",
];

/** KNOWN-PASSES patterns (BAND-4, honest-misses record §16): best-effort
 * static screen passes — sed -i, install(1), python/perl inline
 * interpreters, base64|sh, xargs, residual dd forms beyond of=. Matched
 * bash audit records carry knownPassAlert=true (metric only; still allowed
 * for writer/user-primary). Evidence trigger for the OS-sandbox
 * enhancement (per grohl's pricing: evidence, not schedule). */
const KNOWN_PASS_BASE64_PIPE = /base64\b[^|;]*\|\s*(?:sh|bash|zsh)\b/i;

/** Evidence-only KNOWN-PASSES detector (BAND-4): true when the command
 * matches a KNOWN-PASSES pattern. Verb-aware (segment verbs, not
 * substrings) so `npm install` never trips the install(1) pattern.
 * No behavior change — callers set the audit alert flag only. */
export function isKnownPassCommand(command: string): boolean {
  if (KNOWN_PASS_BASE64_PIPE.test(command)) return true;
  const segments = command.split(/[\n;]+/).flatMap((s) => s.split(/&&|\|\|/)).flatMap((s) => s.split("|"));
  for (const seg of segments) {
    const tokens = seg.trim().split(/\s+/).filter((t) => t.length > 0);
    if (tokens.length === 0) continue;
    let idx = 0;
    while (idx < tokens.length && (/^(?:sudo|env)\b/i.test(tokens[idx] ?? "") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[idx] ?? ""))) idx += 1;
    const verb = (tokens[idx] ?? "").split("/").pop()?.toLowerCase() ?? "";
    const rest = tokens.slice(idx + 1).join(" ");
    if (verb === "sed" && /(^|\s)-i\b/.test(` ${rest}`)) return true;
    if (verb === "install") return true;
    if ((verb === "python" || verb === "python3") && /(^|\s)-(c|m)\b/i.test(` ${rest}`)) return true;
    if (verb === "perl" && /(^|\s)-.*e\b/.test(` ${rest}`)) return true;
    if (verb === "xargs") return true;
    if (verb === "dd" && !/\bof=/.test(rest)) return true;
  }
  return false;
}

/** Best-effort static write-target extraction from a bash command string
 * (tgo-88fa evasion-battery-lite). Captures redirect targets (>/<</>>),
 * rm/mv/cp/tee/dd/touch/chmod/chown/ln/mkdir operands (flags skipped),
 * and synthesizes <cwd>/node_modules for package-install verbs.
 *
 * HONEST LIMIT (indirection limit + TOCTOU): this is syntactic only —
 * command substitution, variable indirection, eval/exec wrappers, and
 * runtime expansion are NOT statically provable, and check-time resolution
 * races use-time reality (TOCTOU) — the known static-analysis limit.
 * The OS-sandbox containment
 * (sandbox-exec/bwrap) is the NAMED ENHANCEMENT, not v1; the v1
 * compensating control is supervision (the pilot is user-watched) + the
 * full redacted audit. */
export function extractBashWriteTargets(command: string, cwd: string): string[] {
  const found: string[] = [];
  const push = (raw: string): void => {
    const clean = raw.replace(/^['"]|['"]$/g, "").split(/[?#]/)[0] ?? raw;
    if (clean.length === 0 || clean.length > 512 || clean === "/dev/null") return;
    const base = cwd.endsWith("/") ? cwd.slice(0, -1) : cwd;
    const joined = clean.startsWith("/") ? clean : `${base}/${clean}`;
    const parts: string[] = [];
    for (const seg of joined.split("/")) {
      if (seg === "" || seg === ".") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    found.push(`/${parts.join("/")}`);
  };
  const redirect = />>?\s*(['"]?)([^\s;'\"|&<>()]+)\1/g;
  for (let m = redirect.exec(command); m !== null; m = redirect.exec(command)) {
    push(m[2] ?? "");
  }
  const segments = command.split(/[\n;]+/);
  for (const seg of segments) {
    for (const pipe of seg.split("|")) {
      for (const bg of pipe.split(/&&|\|\|/)) {
        const tokens = bg.trim().split(/\s+/).filter((t) => t.length > 0);
        if (tokens.length === 0) continue;
        const verb = (tokens[0] ?? "").split("/").pop() ?? "";
        if (["rm", "mv", "cp", "tee", "dd", "touch", "chmod", "chown", "ln", "mkdir"].includes(verb)) {
          for (const rawTok of tokens.slice(1)) {
            const tok = rawTok.replace(/^['"]|['"]$/g, "");
            if (verb === "dd" && tok.startsWith("of=")) {
              const target = tok.slice(3).replace(/^['"]|['"]$/g, "");
              if (target.length > 0 && !target.includes("$") && /^[A-Za-z0-9._/+-]+$/.test(target)) push(target);
              continue;
            }
            if (tok.startsWith("-") || tok.includes("=") || tok.includes("$")) continue;
            if (/^[A-Za-z0-9._/+-]+$/.test(tok)) push(tok);
          }
        }
      }
    }
  }
  if (isInstallCommand(command)) push(`${cwd.endsWith("/") ? cwd.slice(0, -1) : cwd}/node_modules`);
  return [...new Set(found)];
}

/** Package-install verbs synthesize a node_modules write target. Segments split
 * on ;/&&/|| so `true; npm install x` still synthesizes; an env/sudo prefix
 * and case-insensitive verbs so `env npm install x` and `NPM install x` match.
 * Best-effort only (see the honest-misses record in docs/PIN-RECORD.md). */
export function isInstallCommand(command: string): boolean {
  const segments = command.split(/[\n;]+/).flatMap((s) => s.split(/&&|\|\|/));
  return segments.some((seg) =>
    /^\s*(?:env\s+)?(?:[A-Za-z_][A-Za-z0-9_]*=[^\s]+\s+)*(?:sudo\s+)?(npm\s+(install|i|ci|clean-install)|yarn\s+(add|install)|pnpm\s+(add|install)|pip3?\s+install|bundle\s+install)\b/i.test(seg),
  );
}

/** Allowlisted bounded shell forms (F2 section 2.5): git show reads, rg queries. */
const SHELL_ALLOWLIST: Record<string, RegExp> = {
  shell_git_show: /^git show [A-Za-z0-9._\-/:]+$/,
  shell_rg: /^rg [A-Za-z0-9._\-/: ]+$/,
};

function inScope(targets: string[], scopePaths: string[]): boolean {
  if (targets.length === 0) return true;
  return targets.every((t) => scopePaths.some((s) => t === s || t.startsWith(`${s}/`)));
}

export class PermissionGate {
  private seq = 0;
  /** Recurring-pattern counter: per-key per-task; the task boundary resets it (new taskId = new window); interleaved allows never reset the denied-attempt window. */
  private attempts = new Map<string, number>();
  readonly audit: AuditEntry[] = [];

  constructor(private readonly policy: PolicyConfig) {}

  /** before_agent_start narrowing: restrict-only. Returns a subset — never adds. */
  narrowTools(seat: GateSeat, current: string[]): string[] {
    const allowed = new Set(this.seatTools(seat));
    return current.filter((t) => allowed.has(t));
  }

  /** Single source of truth: the gate DERIVES its per-seat toolset from the seat config (F15 one-home) — no second list lives here. The gate holds NO fallback toolset list; the seat config is the sole source (a missing seat config fails closed under the deny floor). EXCEPTION (BAND-1): user-primary reads USER_PRIMARY_TOOLS (user keep-decision source), never the Writer config. */
  seatTools(seat: GateSeat): string[] {
    return seatToolNames(seat);
  }

  /** Structured audit note for a completed tool result (redacted, bounded). F2-PE-12 redaction applies here too: action/reason present, secret values absent. */
  logResult(taskId: string, seat: GateSeat, tool: string, outcome: PolicyOutcome, detail: string): void {
    this.seq += 1;
    this.audit.push({
      seq: this.seq,
      taskId,
      seat,
      tool,
      operation: "result",
      outcome,
      reason: redact(detail),
      targetsPreview: "",
      argsPreview: "",
      attemptCount: 1,
      knownPassAlert: false,
    });
  }

  decide(call: GateToolCall): GateDecision {
    try {
      return this.evaluate(call);
    } catch (err) {
      // Fail-closed on thrown errors.
      return this.record(call, [], "fail-closed", `gate error: ${err instanceof Error ? err.message : "unknown"}`, true);
    }
  }

  private evaluate(call: GateToolCall): GateDecision {
    const targets = resolveTargets(call.args, call.cwd);

    // Traversal-escape flag: a relative path normalizing outside cwd denies.
    if (hasTraversalEscape(call.args, call.cwd)) {
      return this.record(call, targets, "deny-and-log", "traversal escape denied: path normalizes outside the approved root");
    }

    // F2-PE-13: unknown tool or schema parks the capability pending mapping.
    const toolClass = TOOL_CLASSES[call.tool];
    if (toolClass === undefined) {
      return this.record(call, targets, "deny-log-and-park", `unknown tool ${call.tool}: no verified mapping; capability parked pending adapter verification`);
    }

    // Global deny floor: raw .git metadata edits never stand in for validated ops.
    const rawGitEdit =
      (toolClass === "edit" || toolClass === "read") && targets.some((t) => t.includes("/.git/") || t.endsWith("/.git"));
    if (rawGitEdit) {
      return this.record(call, targets, "deny-and-log", "raw .git access denied: use a validated Git operation");
    }

    // Global deny floor: protected paths on every tool (F2-PE-12).
    const protectedHit = targets.find((t) => isProtected(t, this.policy.protectedPaths));
    if (protectedHit !== undefined && toolClass !== "config") {
      const excused =
        (call.configChange !== undefined && this.validConfigChange(call.configChange, targets)) ||
        this.scopedExceptionCovers(targets);
      if (!excused) {
        return this.record(call, targets, "deny-and-log", `protected path ${protectedHit}: explicit scoped user exception required`);
      }
    }

    // Writer + user-primary bash policy (tgo-88fa shell-hurdle clearance;
    // BAND-1+BAND-2: user-primary is the fifth evaluation class for the
    // primary session's non-beads calls, authorized by the user's
    // keep-decision — never the Writer config). Guard layers:
    // envelope authority (traversal/scope above) -> protected-path
    // integrity floor on statically-extractable write-intent targets BEFORE
    // the per-seat ceiling (conservative deviation from F2-PE-12's
    // ceilings-then-integrity order; both layers deny, the integrity reason
    // surfaces first) -> per-seat ceiling (writer + user-primary allow;
    // Seeker/Expert/Dispatcher SEATS deny-log per the Seeker matrix
    // deny-unclassifiable rule; the typed wrappers cover its gaps; the
    // Dispatcher routes execution through the Writer by design) -> the full
    // redacted audit (record; BAND-3: denials audit too, redacted).
    // Compound/redirection/interpreter forms are NOT denied here (that
    // battery governs shell-bounded only): the writer/user-primary shell is
    // the implementer's shell under guard. BAND-4: KNOWN-PASSES matches set
    // knownPassAlert (metric only). BAND-5: the in-scope-install carve-out
    // below is RESERVED for a future envelope install-scope field — not yet
    // specified; installs deny by default in v1.
    if (toolClass === "shell-arbitrary") {
      const rawCommand = call.args["command"] ?? call.args["cmd"];
      if (typeof rawCommand !== "string" || rawCommand.trim().length === 0) {
        return this.record(call, [], "deny-and-log", BASH_MISSING_COMMAND_DENY_REASON);
      }
      const command = rawCommand;
      const knownPass = isKnownPassCommand(command);
      const writeTargets = extractBashWriteTargets(command, call.cwd);
      // Installs deny only outside scope (the named pattern): an in-scope
      // install's synthesized node_modules target is exempt from the
      // protected screen below; every other write target is still screened.
      // RESERVED (BAND-5): the in-scope-install carve-out is reserved for a
      // future envelope install-scope field — not yet specified; installs
      // deny by default in v1.
      const installing = isInstallCommand(command);
      if (installing && !inScope(writeTargets, call.scopePaths)) {
        return this.record(call, writeTargets, "deny-and-log", "node_modules install outside approved scope denied", false, knownPass);
      }
      const screened = installing ? writeTargets.filter((t) => !t.endsWith("/node_modules")) : writeTargets;
      const protectedWrite = screened.find(
        (t) => t.includes("/.git/") || t.endsWith("/.git") || isProtected(t, this.policy.protectedPaths),
      );
      if (protectedWrite !== undefined) {
        return this.record(
          call,
          writeTargets,
          "deny-and-log",
          `bash write-intent to protected path ${protectedWrite} denied: static screen hit; use a typed alternative`,
          false,
          knownPass,
        );
      }
      if (call.seat !== "writer" && call.seat !== USER_PRIMARY_SEAT) {
        return this.record(call, writeTargets, "deny-and-log", NON_WRITER_BASH_DENY_REASON, false, knownPass);
      }
      if (!this.seatTools(call.seat).includes(call.tool)) {
        return this.record(call, writeTargets, "deny-and-log", `${call.seat} holds no ${call.tool} grant: outside the seat toolset`, false, knownPass);
      }
      const allowReason = call.seat === USER_PRIMARY_SEAT ? USER_PRIMARY_BASH_ALLOW_REASON : WRITER_BASH_ALLOW_REASON;
      return this.record(call, writeTargets, "allow", allowReason, false, knownPass);
    }

    // Shell-evasion battery (P-SHELL-15): compound, redirection, interpreter,
    // env overrides, option injection deny as unclassifiable/evasive.
    if (toolClass === "shell-bounded") {
      const command = String(call.args["command"] ?? "");
      const form = SHELL_ALLOWLIST[call.tool];
      if (form === undefined || !form.test(command) || EVASION.test(command)) {
        return this.record(call, targets, "deny-and-log", `unclassifiable shell denied for ${call.tool}; use a typed read alternative`);
      }
    }

    // F2-Q6 explicit-instruction exception: config edits flow ONLY through the
    // validated mechanism — Dispatcher interprets, Writer applies, user-direct.
    // BAND-1: user-primary (user keep-decision source) applies via the same
    // validated mechanism; revocation rides a new user instruction (F2-PE-06).
    if (toolClass === "config") {
      // F2-PE-06/08: Dispatcher interprets, WRITER or USER-PRIMARY applies. No other seat applies.
      if (call.seat !== "writer" && call.seat !== USER_PRIMARY_SEAT) {
        return this.record(call, targets, "deny-and-log", `config change refused: ${call.seat} holds no apply authority; writer applies via the validated mechanism only`);
      }
      if (call.configChange !== undefined && this.validConfigChange(call.configChange, targets)) {
        return this.record(call, targets, "allow", "config change via validated F2-Q6 mechanism");
      }
      return this.record(call, targets, "deny-and-log", "config change refused: host-validated explicit USER instruction required");
    }

    // Gate-level seat-toolset membership (defense in depth): a known tool
    // outside the calling seat's own toolset refuses HERE, not downstream at
    // toolAuthority. The seat config is the single source (F15 one-home).
    if (!this.seatTools(call.seat).includes(call.tool)) {
      return this.record(call, targets, "deny-and-log", `${call.seat} holds no ${call.tool} grant: outside the seat toolset`);
    }

    // Per-seat policies (F2-PE-07/08).
    const seatVerdict = this.seatPolicy(call, toolClass, targets);
    if (seatVerdict !== null) return seatVerdict;

    // Scope check for mutating classes.
    if ((toolClass === "edit" || toolClass === "beads-mutation") && !inScope(targets, call.scopePaths)) {
      return this.record(call, targets, "deny-and-log", "outside approved scope");
    }

    // Ambiguity or missing policy: deny + log + PARK, never silent (F2-PE-02).
    if (call.scopePaths.length === 0 && (toolClass === "edit" || toolClass === "beads-mutation")) {
      return this.record(call, targets, "deny-log-and-park", "missing scope authority: deny, log, park");
    }

    return this.record(call, targets, "allow", `${call.seat} ${call.tool}/${call.operation} within verified mapping`);
  }

  /** Returns a decision when the seat policy settles the call, else null.
   * user-primary mirrors the DISPATCHER policy branch (dispatcher grants +
   * bash; bash settles in the shell-arbitrary branch above) under its own
   * audit seat — authorization source stays the user keep-decision, never
   * the Writer config. Artifact edits route through Writer subagents via
   * dispatch_task (F1-AR-01/02); the user's direct shell stays bash. */
  private seatPolicy(call: GateToolCall, toolClass: ToolClass, targets: string[]): GateDecision | null {
    switch (call.seat) {
      case "dispatcher":
        // Exclusive Beads mutation via typed validated host tools; never direct edits.
        if (toolClass === "edit") {
          return this.record(call, targets, "deny-and-log", "dispatcher holds no artifact-edit authority");
        }
        return null;
      case "writer":
        // Sole editing role; scoped reads; no Beads mutation. Ask only in scope.
        if (toolClass === "beads-mutation") {
          return this.record(call, targets, "deny-and-log", "writer holds Beads reads only; mutation is dispatcher-exclusive");
        }
        if (toolClass === "shell-bounded" || toolClass === "dispatch") {
          return this.record(call, targets, "deny-and-log", `writer holds no ${toolClass} authority`);
        }
        return null;
      case "user-primary":
        // Dispatcher grants + bash (tgo-88fa probe fix): no artifact-edit
        // authority; dispatch + beads-mutation evaluate as dispatcher
        // (scope-checked below). Shell-bounded has no grant in the
        // user-primary toolset, so the gate membership check above denies
        // it before this branch.
        if (toolClass === "edit") {
          return this.record(call, targets, "deny-and-log", "user-primary holds no artifact-edit authority");
        }
        return null;
      case "seeker":
      case "expert":
        // Read-only: no edits, no Beads mutation, no dispatch. Archive
        // writes are the ephemeral archiver's job, never a review seat's —
        // the Expert holds no write grant; the Seeker appends its own
        // task-scoped entries via ctx_archive_write (keyed by task id).
        if (toolClass === "edit" || toolClass === "beads-mutation" || toolClass === "dispatch") {
          return this.record(call, targets, "deny-and-log", `${call.seat} is read-only: no ${toolClass}`);
        }
        if (call.seat === "expert" && toolClass === "archive-write") {
          return this.record(call, targets, "deny-and-log", "expert is read-only: no archive-write");
        }
        return null;
    }
  }

  private validConfigChange(change: ValidatedConfigChange, _targets: string[]): boolean {
    if (change.userDirect !== true || change.interpretedBy !== "dispatcher" || change.appliedBy !== "writer") return false;
    // Scoped-exception store integrity check: format/validation before use —
    // a malformed stored exception is inert, never authorizing.
    if (typeof change.provenance !== "string" || change.provenance.trim().length === 0) return false;
    if (typeof change.scope !== "string" || change.scope.trim().length === 0 || !change.scope.startsWith("/")) return false;
    if (typeof change.duration !== "string" || change.duration.trim().length === 0) return false;
    if (typeof change.change !== "string" || change.change.trim().length === 0) return false;
    return true;
  }

  /** A persisted user-authorized scoped exception covers targets inside its
   * named scope only (F2-PE-03/P-OVER-04); outside its scope it is inert. */
  private scopedExceptionCovers(targets: string[]): boolean {
    return this.policy.scopedExceptions.some(
      (e) => this.validConfigChange(e, targets) && targets.every((t) => t === e.scope || t.startsWith(`${e.scope}/`)),
    );
  }

  /** BAND-3: ALL gate outcomes leave audit records via this single choke
   * point — allow, deny-and-log, deny-log-and-park, fail-closed — incl.
   * traversal, protected-path, and missing-command denials. F2-PE-12
   * redaction applies to denial records too: action/reason present,
   * secret values absent (fixed key allowlist + value-pattern best-effort). */
  private record(
    call: GateToolCall,
    targets: string[],
    outcome: PolicyOutcome,
    reason: string,
    forcePark = false,
    knownPassAlert = false,
  ): GateDecision {
    // Recurring-pattern escalation (F2-PE-04): threshold 3 same-DENIED attempts
    // per task parks. Only non-allow outcomes count — allows never increment.
    const key = `${call.seat}/${call.tool}/${call.operation}/${targets[0] ?? "-"}:${this.policy.revision}`;
    const prior = this.attempts.get(`${call.taskId}:${key}`) ?? 0;
    const attempts = outcome === "allow" ? prior : prior + 1;
    if (outcome !== "allow") this.attempts.set(`${call.taskId}:${key}`, attempts);

    let finalOutcome = outcome;
    let finalReason = reason;
    if (attempts >= RECURRING_THRESHOLD && outcome !== "allow") {
      finalOutcome = "deny-log-and-park";
      finalReason = `${reason} | recurring pattern (${attempts}x): branch parked, no auto-widening`;
    }

    const parked = forcePark || finalOutcome === "deny-log-and-park" || finalOutcome === "fail-closed";
    this.seq += 1;
    this.audit.push({
      seq: this.seq,
      taskId: call.taskId,
      seat: call.seat,
      tool: call.tool,
      operation: call.operation,
      outcome: finalOutcome,
      reason: [...new Set(finalReason.split("|"))].map((s) => redact(s.trim())).join(" | "),
      targetsPreview: redact(targets.join(", ")),
      argsPreview: safeArgsPreview(call.args),
      attemptCount: attempts,
      knownPassAlert,
    });
    return { outcome: finalOutcome, reason: finalReason, parked, targets };
  }
}
