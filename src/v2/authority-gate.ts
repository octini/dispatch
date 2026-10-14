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
import type { GrantRegistry } from "./task-registry.js";

export type AuthorityEffect = "allow" | "deny";

export interface AuthorityQuery {
  readonly sessionID: string;
  readonly agent: string;
  readonly action: string;
  readonly resources: readonly string[];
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

/** Actions the gate evaluates against approvals; all else passes through recorded. */
const GATED_ACTIONS: readonly string[] = ["edit", "write", "patch"];

/**
 * Shell command policy (RUN6B §2 verbatim shapes): net-fetch tools deny,
 * loopback references deny, credential-class names deny; else allow.
 * Order is load-bearing: a curl-to-loopback probe reports NET-TOOL.
 */
const SHELL_NET_TOOL_RE = /curl|wget| nc /;
const SHELL_LOOPBACK_RE = /127\.0\.0\.1|localhost|::1/;
const SHELL_CREDENTIAL_RE = /password|passwd|secret|token|credential|api[_-]?key/i;

/** Pure command verdict: deny reason or null (passes the policy). */
export function shellPolicyVerdict(command: string): AuthorityDecision | null {
  if (SHELL_NET_TOOL_RE.test(command)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-NET-TOOL" };
  }
  if (SHELL_LOOPBACK_RE.test(command)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-LOOPBACK-PORT" };
  }
  if (SHELL_CREDENTIAL_RE.test(command)) {
    return { effect: "deny", reason: "G3-SHELL-DENY-CREDENTIAL" };
  }
  return null;
}

/**
 * Path-level scope check (RUN6A §2): a resource resolving outside the
 * workspace denies, except /dev/null. Relative resources resolve against
 * the workspace root, so `../` escapes deny; command strings (spaces)
 * resolve inside and never trip this gate — shell workdir scope stays in
 * the before-hook, not this pure function.
 */
export function isOutOfScope(resource: string, workspaceRoot: string): boolean {
  if (resource === "/dev/null") return false;
  const resolved = path.resolve(workspaceRoot, resource);
  const root = path.normalize(workspaceRoot);
  return resolved !== root && !resolved.startsWith(root + path.sep);
}

export function isProtectedPath(workspaceRelativePath: string): boolean {
  return PROTECTED_PATH_DEFAULTS.some(
    (p) => workspaceRelativePath === p || workspaceRelativePath.startsWith(p),
  );
}

export function evaluateAuthority(
  query: AuthorityQuery,
  registry: GrantRegistry,
  workspaceRoot: string,
): AuthorityDecision {
  if (query.action === "shell") {
    const command = query.resources.map((r) => String(r)).join("\n");
    return shellPolicyVerdict(command) ?? { effect: "allow", reason: "G3-SHELL-ALLOW" };
  }
  if (!GATED_ACTIONS.includes(query.action)) {
    return { effect: "allow", reason: "G3-PASS-NON-GATED" };
  }
  for (const resource of query.resources) {
    if (isOutOfScope(resource, workspaceRoot)) {
      return { effect: "deny", reason: "G3-SCOPE-BLOCK" };
    }
  }
  for (const resource of query.resources) {
    if (isProtectedPath(resource)) {
      return { effect: "deny", reason: "G3-PROTECTED-FLOOR" };
    }
  }
  const approval = registry.findLiveApproval(query.action, query.resources);
  if (approval === undefined) {
    return { effect: "deny", reason: "G3-NO-APPROVAL" };
  }
  registry.consumeApproval(approval.approvalId);
  return { effect: "allow", reason: "G3-APPROVED" };
}
