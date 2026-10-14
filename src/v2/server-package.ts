// Phase-2 scaffold: the Dispatch V2 server/CLI package descriptor skeleton.
//
// Authority: PLAN section 8, Phase 2 (host foundation: Server/CLI package)
// + PLAN section 4 ("Use a stable-ID V2 server plugin and a CLI UI entry in
// the same package. Preserve host-neutral modules behind explicit adapters.
// Agent creation uses supported configuration/agent files unless a verified
// API supplies creation").
//
// This module owns no behavior beyond describing and validating the package
// shape: one stable plugin ID, a server plugin entry and a CLI UI entry in
// the same package, and an explicit adapter boundary keeping the host-neutral
// modules (seats, authority-gate, task-registry, scheduler) behind declared
// host capabilities. The real host binding happens at build. Pi-era src/ is
// untouched; the port is additive.

/** Stable V2 plugin ID; renames break installed references, never change. */
export const DISPATCH_PLUGIN_ID = "dispatch";

/** Host capabilities the package's adapters require from the V2 host. */
export const REQUIRED_HOST_CAPABILITIES: readonly string[] = [
  "shell.hook:create.before",
  "permission.evaluate",
  "tool.execute.before",
];

/** Agent creation posture: supported config/agent files unless a verified
 * API supplies creation (documented `ctx.agent.transform` edits only). */
export type AgentProvisioning = "config-files" | "verified-api";

export interface PackageEntry {
  /** Package-relative entry path (e.g. "dist/v2/plugin.js"). */
  readonly entry: string;
  /** How agents are provisioned for this entry. */
  readonly agentProvisioning: AgentProvisioning;
}

export interface DispatchPackageDescriptor {
  readonly pluginId: string;
  /** Server plugin entry (stable ID owner). */
  readonly server: PackageEntry;
  /** CLI UI entry; must ship in the same package as the server entry. */
  readonly cli: PackageEntry;
  /** Host capabilities the adapters bind; must cover the required set. */
  readonly hostCapabilities: readonly string[];
}

/** The Dispatch V2 package shape: server + CLI entries, config-file agent
 * provisioning (no verified creation API on record). */
export function describeDispatchPackage(): DispatchPackageDescriptor {
  return {
    pluginId: DISPATCH_PLUGIN_ID,
    server: { entry: "dist/v2/plugin.js", agentProvisioning: "config-files" },
    cli: { entry: "dist/v2/cli.js", agentProvisioning: "config-files" },
    hostCapabilities: [...REQUIRED_HOST_CAPABILITIES],
  };
}

/**
 * Validate a package descriptor. Returns machine-readable error tags;
 * empty = valid. Pure function, no I/O.
 */
export function validatePackageDescriptor(d: DispatchPackageDescriptor): string[] {
  const errors: string[] = [];
  if (d.pluginId !== DISPATCH_PLUGIN_ID) errors.push("PKG-ID-UNSTABLE");
  if (d.server.entry.length === 0) errors.push("PKG-NO-SERVER-ENTRY");
  if (d.cli.entry.length === 0) errors.push("PKG-NO-CLI-ENTRY");
  for (const cap of REQUIRED_HOST_CAPABILITIES) {
    if (!d.hostCapabilities.includes(cap)) errors.push(`PKG-MISSING-CAPABILITY:${cap}`);
  }
  return errors;
}
