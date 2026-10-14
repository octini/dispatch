// Phase-2 scaffold: Dispatch V2 (OpenCode) plugin entry skeleton.
//
// PLAN section 8, Phase 2 (host foundation). Shapes mirror the validated
// Phase-1 probe evidence, not invented API:
// - `Plugin.define({ id, setup(ctx) })` + `ctx.shell.hook("create.before")`
//   per docs/v2-migration/probes/early-4mw3/EARLY-4MW3-RUN5A4-G2A-MITIGATE.md
// - `permission.evaluate` deny via `event.effect = "deny"` +
//   `tool.execute.before` scope throw (fail-closed defense-in-depth: an
//   out-of-scope tool input THROWS G3-SCOPE-BLOCK, never merely logs)
//   per .../EARLY-4MW3-RUN6A-G3-AUTHORITY.md
//
// The real `@opencode/plugin` binding happens at build (dependency +
// one-line `Plugin.define` wrapper in this file's place). Until then this
// module is dependency-free and hosts no behavior beyond wiring the
// registries below. Pi-era src/ is untouched; the port is additive.

import {
  evaluateAuthority,
  isOutOfScope,
  type AuthorityDecision,
  type AuthorityQuery,
} from "./authority-gate.js";
import { issueApproval, type ApprovalRecord, type GrantRegistry } from "./task-registry.js";
import { DISPATCH_SEATS } from "./seats.js";

/** Minimal structural surface the V2 host plugin context must provide. */
export interface DispatchHostContext {
  readonly appVersion: string | undefined;
  onShellCreateBefore(listener: (event: ShellCreateEvent) => void): Promise<void> | void;
  onPermissionEvaluate(listener: (event: PermissionEvaluateEvent) => void): Promise<void> | void;
  onToolExecuteBefore(listener: (event: ToolExecuteEvent) => void): Promise<void> | void;
  appendDecisionLog(line: string): void;
}

export interface ShellCreateEvent {
  env: Record<string, string | undefined> | undefined;
}

export interface PermissionEvaluateEvent {
  sessionID: string;
  agent: string;
  action: string;
  resources: string[];
  effect: "allow" | "deny" | undefined;
  message: string | undefined;
}

export interface ToolExecuteEvent {
  tool: string;
  input: Record<string, unknown>;
}

/** Credential-class names are matched, never read or logged (RUN5A4). */
const SCRUB_RE = /PASSWORD|TOKEN|SECRET|API_KEY/i;

function scrubShellEnv(event: ShellCreateEvent): string[] {
  const removed: string[] = [];
  const env = event.env;
  if (env === undefined || env === null || typeof env !== "object") return removed;
  for (const key of Object.keys(env)) {
    if (SCRUB_RE.test(key)) {
      delete env[key];
      removed.push(key);
    }
  }
  return removed;
}

/**
 * Candidate resource strings carried by a tool input: workspace paths plus
 * shell commands (command strings resolve inside the workspace per
 * `isOutOfScope`, so they never trip the scope throw — the shell policy
 * in `permission.evaluate` owns them). Only string values are read.
 */
const TOOL_RESOURCE_KEYS: readonly string[] = [
  "path",
  "file",
  "filePath",
  "dir",
  "paths",
  "files",
  "resources",
  "target",
  "command",
];

function toolExecuteResources(input: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const key of TOOL_RESOURCE_KEYS) {
    const value = input[key];
    if (typeof value === "string") {
      out.push(value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") out.push(item);
      }
    }
  }
  return out;
}

function decidePermission(
  event: PermissionEvaluateEvent,
  registry: GrantRegistry,
  workspaceRoot: string,
): AuthorityDecision {
  const query: AuthorityQuery = {
    sessionID: event.sessionID,
    agent: event.agent,
    action: event.action,
    resources: event.resources,
  };
  return evaluateAuthority(query, registry, workspaceRoot);
}

/**
 * Wire the Dispatch V2 plugin onto a host context. Shell/permission hook
 * failures are recorded to the decision log, never propagated (RUN5A4:
 * a throwing plugin is dropped with a WARN, so fail-logged, not fail-loud).
 * The `tool.execute.before` scope check is the deliberate exception: an
 * out-of-scope tool input THROWS G3-SCOPE-BLOCK (fail-closed
 * defense-in-depth per the F2 design), so a denied tool call surfaces as
 * a thrown block, not a log line.
 */
export async function setupDispatchPlugin(
  ctx: DispatchHostContext,
  registry: GrantRegistry,
  workspaceRoot: string,
): Promise<void> {
  const log = (kind: string, data: Record<string, unknown>): void => {
    try {
      ctx.appendDecisionLog(JSON.stringify({ t: new Date().toISOString(), kind, data }));
    } catch {
      /* log failure is itself evidence; never throw from the plugin */
    }
  };

  log("setup", { version: ctx.appVersion, seats: DISPATCH_SEATS.map((s) => s.id) });

  await ctx.onShellCreateBefore((event) => {
    try {
      const removed = scrubShellEnv(event);
      log("shell.create.before.scrub", { removed });
    } catch {
      /* never throw from the plugin */
    }
  });
  log("shell.hook.registered", { hook: "create.before" });

  await ctx.onPermissionEvaluate((event) => {
    try {
      const decision = decidePermission(event, registry, workspaceRoot);
      event.effect = decision.effect;
      if (decision.reason !== undefined) event.message = decision.reason;
      log("permission.evaluate", {
        action: event.action,
        effect: decision.effect,
        reason: decision.reason ?? null,
      });
    } catch {
      event.effect = "deny";
      event.message = "G3-GATE-ERROR";
    }
  });

  await ctx.onToolExecuteBefore((event) => {
    for (const resource of toolExecuteResources(event.input)) {
      if (isOutOfScope(resource, workspaceRoot)) {
        log("tool.execute.before.deny", { tool: event.tool, reason: "G3-SCOPE-BLOCK" });
        throw new Error(`G3-SCOPE-BLOCK: tool "${event.tool}" blocked (out-of-scope input)`);
      }
    }
    try {
      log("tool.execute.before.seen", { tool: event.tool });
    } catch {
      /* never throw from logging itself */
    }
  });
}

/** Convenience re-export for the approval-issuing path (Dispatcher only). */
export type { ApprovalRecord };
export { issueApproval };
