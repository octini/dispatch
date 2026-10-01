// Pi bridge typed git wrappers (tgo-88fa shell-hurdle clearance).
//
// Five read-only typed tools, available to ALL seats (read-class):
// dispatch_git_log / dispatch_git_show / dispatch_git_status /
// dispatch_git_rev_parse / dispatch_git_ls_files. They cover the Seeker matrix's git-metadata row
// (docs/features/permissions.md 2.5) so unclassifiable shell stays denied.
//
// Read-only by construction (never by name trust, F2-PE-13): each tool maps
// to ONE fixed git subcommand via a fixed argument array — no shell string
// interpolation (spawnSync argv, never shell: true), no caller-controlled
// flags. NEVER git subcommands that write (commit/push/checkout/config/...)
// — none is reachable here. NEVER raw .git edits — these tools are
// read-class in the gate, so the raw-.git guard denies .git targets on them
// like any other read.
//
// HONEST LIMITS (v1): arg validation is syntactic (fixed shapes); it does
// not sandbox git's own behavior (external helpers, pagers, git config
// side effects). The OS-sandbox containment (sandbox-exec/bwrap) is the
// NAMED ENHANCEMENT, not v1; the v1 compensating control is supervision
// (the pilot is user-watched) + the full redacted audit.
import { spawnSync } from "node:child_process";
import type { ExtensionContext, ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { seatForSession } from "./pi-seat.js";

/** Bounded tool-result surface: git output stays usable without flooding context. */
export const GIT_OUTPUT_BOUND = 8000 as const;

function bound(text: string): string {
  return text.length > GIT_OUTPUT_BOUND ? `${text.slice(0, GIT_OUTPUT_BOUND)}…[truncated]` : text;
}

const SAFE_PATH = /^[A-Za-z0-9._/-]+$/;
const SAFE_REV = /^[A-Za-z0-9._/~^-]+$/;
const MAX_PATH_LEN = 512;
const MAX_REV_LEN = 128;

function checkPath(value: unknown, tool: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_PATH_LEN) {
    throw new Error(`${tool} refused: path must be a non-empty string up to ${MAX_PATH_LEN} chars`);
  }
  if (value.startsWith("-") || value.startsWith("/")) {
    throw new Error(`${tool} refused: path must be relative and flag-free (got ${JSON.stringify(value.slice(0, 40))})`);
  }
  if (!SAFE_PATH.test(value) || value.split("/").includes("..")) {
    throw new Error(`${tool} refused: path outside the fixed shape (got ${JSON.stringify(value.slice(0, 40))})`);
  }
  return value;
}

function checkRev(value: unknown, tool: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_REV_LEN) {
    throw new Error(`${tool} refused: rev must be a non-empty string up to ${MAX_REV_LEN} chars`);
  }
  if (value.startsWith("-")) {
    throw new Error(`${tool} refused: rev must be flag-free (got ${JSON.stringify(value.slice(0, 40))})`);
  }
  if (!SAFE_REV.test(value)) {
    throw new Error(`${tool} refused: rev outside the fixed shape (got ${JSON.stringify(value.slice(0, 40))})`);
  }
  return value;
}

/** Reject any key outside the tool's fixed shape (no arbitrary flags ride along). */
function checkKeys(p: Record<string, unknown>, allowed: readonly string[], tool: string): void {
  for (const k of Object.keys(p)) {
    if (!allowed.includes(k)) throw new Error(`${tool} refused: unknown argument ${JSON.stringify(k)}`);
  }
}

function checkFlag(value: unknown, key: string, tool: string): boolean {
  if (value === undefined) return false;
  if (typeof value !== "boolean") throw new Error(`${tool} refused: ${key} must be a boolean`);
  return value;
}

/** Fixed-shape arg builders. Throw on anything outside the shape; the
 * returned arrays are the complete argv (no caller-controlled flags). */
export function gitLogArgs(p: Record<string, unknown>): string[] {
  const tool = "dispatch_git_log";
  checkKeys(p, ["oneline", "n", "path"], tool);
  const args = ["log"];
  if (checkFlag(p["oneline"], "oneline", tool)) args.push("--oneline");
  const n = p["n"];
  if (n !== undefined) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 100) {
      throw new Error(`${tool} refused: n must be an integer 1..100`);
    }
    args.push("-n", String(n));
  }
  const path = p["path"];
  if (path !== undefined) args.push("--", checkPath(path, tool));
  return args;
}

export function gitShowArgs(p: Record<string, unknown>): string[] {
  const tool = "dispatch_git_show";
  checkKeys(p, ["rev", "path"], tool);
  const rev = checkRev(p["rev"], tool);
  const path = p["path"];
  if (path === undefined) return ["show", rev];
  return ["show", `${rev}:${checkPath(path, tool)}`];
}

export function gitStatusArgs(p: Record<string, unknown>): string[] {
  const tool = "dispatch_git_status";
  checkKeys(p, ["short"], tool);
  const args = ["status"];
  if (checkFlag(p["short"], "short", tool)) args.push("--short");
  return args;
}

export function gitRevParseArgs(p: Record<string, unknown>): string[] {
  const tool = "dispatch_git_rev_parse";
  checkKeys(p, ["ref"], tool);
  return ["rev-parse", checkRev(p["ref"], tool)];
}

export function gitLsFilesArgs(p: Record<string, unknown>): string[] {
  const tool = "dispatch_git_ls_files";
  checkKeys(p, ["path"], tool);
  const path = p["path"];
  if (path === undefined) return ["ls-files"];
  return ["ls-files", "--", checkPath(path, tool)];
}

/** Execute git with a fixed argv (no shell). Default cwd = the session cwd. */
export function runGit(argv: string[], cwd: string): string {
  try {
    const r = spawnSync("git", argv, { cwd, encoding: "utf-8", timeout: 15000 });
    const out = `${String(r.stdout ?? "")}${r.stderr !== null && r.stderr !== undefined && String(r.stderr).length > 0 ? `\n${String(r.stderr)}` : ""}`.trim();
    if (r.status !== 0) return `error: git ${argv[0] ?? ""} failed: ${out === "" ? "no output" : bound(out)}`;
    return out === "" ? "ok (git returned no output)" : bound(out);
  } catch {
    return "error: git execution failed";
  }
}

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

function gitExecute(tool: string, argsOf: (p: Record<string, unknown>) => string[]) {
  return (_toolCallId: string, params: unknown, _signal: unknown, _onUpdate: unknown, ctx: unknown) => {
    const c = ctx as { cwd: string };
    const seatCtx = c as unknown as ExtensionContext;
    void seatForSession(seatCtx);
    const p = (params ?? {}) as Record<string, unknown>;
    let argv: string[];
    try {
      argv = argsOf(p);
    } catch (err) {
      return Promise.resolve(textResult(`refused: ${err instanceof Error ? err.message : "invalid arguments"}`));
    }
    return Promise.resolve(textResult(runGit(argv, c.cwd)));
  };
}

/** The five typed git tools: read-only, all seats, explicit direct exposure. */
export function buildGitTools(): ToolDefinition[] {
  return [
    {
      name: "dispatch_git_log",
      label: "Git log",
      description: "Read-only git log (typed; --oneline flag, -n count, optional path; seat-config grants apply).",
      parameters: Type.Object({
        oneline: Type.Optional(Type.Boolean()),
        n: Type.Optional(Type.Number()),
        path: Type.Optional(Type.String()),
      }),
      annotations: { readOnlyHint: true },
      execute: gitExecute("dispatch_git_log", gitLogArgs),
    },
    {
      name: "dispatch_git_show",
      label: "Git show",
      description: "Read-only git show of <rev> or <rev>:<path> (typed; seat-config grants apply).",
      parameters: Type.Object({
        rev: Type.String(),
        path: Type.Optional(Type.String()),
      }),
      annotations: { readOnlyHint: true },
      execute: gitExecute("dispatch_git_show", gitShowArgs),
    },
    {
      name: "dispatch_git_status",
      label: "Git status",
      description: "Read-only git status (typed; --short flag; seat-config grants apply).",
      parameters: Type.Object({
        short: Type.Optional(Type.Boolean()),
      }),
      annotations: { readOnlyHint: true },
      execute: gitExecute("dispatch_git_status", gitStatusArgs),
    },
    {
      name: "dispatch_git_rev_parse",
      label: "Git rev-parse",
      description: "Read-only git rev-parse of <ref> (typed; seat-config grants apply).",
      parameters: Type.Object({
        ref: Type.String(),
      }),
      annotations: { readOnlyHint: true },
      execute: gitExecute("dispatch_git_rev_parse", gitRevParseArgs),
    },
    {
      name: "dispatch_git_ls_files",
      label: "Git ls-files",
      description: "Read-only git ls-files (typed; optional path; seat-config grants apply).",
      parameters: Type.Object({
        path: Type.Optional(Type.String()),
      }),
      annotations: { readOnlyHint: true },
      execute: gitExecute("dispatch_git_ls_files", gitLsFilesArgs),
    },
  ];
}
