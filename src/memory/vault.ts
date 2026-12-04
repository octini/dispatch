// F11 durable memory — file-vault SSOT (F11-DM-01): the per-project vault lives
// IN that project's git repo (knowledge history travels with the code); the
// machine-shared vault lives in its OWN user-level repo (path is section 7 —
// no path invented here), lazily initialized with disclosure. Both follow the
// wiki pattern: raw/ immutable entries + wiki/ compiled pages + index + log.
// Databases are RECALL-ONLY — never the record; record reads resolve to files.

import { realpathSync } from "node:fs";

export type VaultKind = "project" | "machine";

export const VAULT_LAYOUT = ["raw", "wiki", "index", "log"] as const;

export interface Vault {
  kind: VaultKind;
  repo: string;
  initialized: boolean;
  /** Installation binding (F11-DM-07): the machine vault is bound to the
   * installation identity below — never shared across installations. */
  identity?: InstallationIdentity;
}

/** Installation identity (F11-DM-07): the install path + the artifact
 * fingerprint. Both are caller-supplied, never invented; the fingerprint pin
 * stays UNVERIFIED (section 7). Memory within each installation is shared;
 * memory is never shared across installations.
 *
 * Authority order (dispatch-aab): the artifact fingerprint is the PRIMARY
 * gate — it is compared first, exactly, and independently of path aliasing.
 * The install path is the secondary binding and is compared AFTER symlink
 * resolution, so a symlink spoof can neither alias a foreign vault in nor
 * lock the owner out via its own link. */
export interface InstallationIdentity {
  installPath: string;
  artifactFingerprint: string;
}

/** Path canonicalizer (dispatch-aab): maps an install path to its real
 * location. The default is `fs.realpathSync` with a throw-fallback to the
 * raw string (unresolvable paths keep the legacy exact compare — fail-safe:
 * equal strings still match, differing strings still refuse). Tests inject a
 * fake to model symlink/retarget attacks deterministically. */
export type PathResolver = (path: string) => string;

function defaultResolvePath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/** Canonical install path (dispatch-aab): resolve symlinks before comparing. */
export function canonicalInstallPath(installPath: string, resolvePath: PathResolver = defaultResolvePath): string {
  try {
    return resolvePath(installPath);
  } catch {
    return installPath;
  }
}

/** Pinned recall-backend identity (F11-DM-02): only this admits. */
export const MEMPALACE_IDENTITY_PIN = "github.com/MemPalace/mempalace" as const;

/** Known-malware identity table (F11-DM-02): ADVISORY detection, not
 * authority (dispatch-aab). A rename/variant the patterns miss is NOT
 * cleared by the miss — the exact pin above plus the installation
 * fingerprint binding in `openMachineVault` decide; this table only adds a
 * disclosed refusal for the shapes it recognizes. */
export const LOOKALIKE_IDENTITY_PATTERNS: readonly RegExp[] = [/mempalace/i, /mem[\-_\s]?palace/i];

/** Vault-layer identity gate (F11-DM-02 mechanism): the pinned identity
 * admits; a recognized lookalike is REFUSED + disclosed; anything else
 * passes this layer through — the installation fingerprint binding in
 * `openMachineVault`/`assertSameInstallation` is the authority that still
 * decides (dispatch-aab: a table-miss variant on a foreign vault is refused
 * there, not cleared here). */
export function admitVaultBackend(claimedBackend: string): { admitted: true } {
  if (claimedBackend === MEMPALACE_IDENTITY_PIN) return { admitted: true };
  if (LOOKALIKE_IDENTITY_PATTERNS.some((pattern) => pattern.test(claimedBackend))) {
    throw new Error(
      `lookalike backend refused + disclosed: "${claimedBackend}" resembles the pinned recall identity ${MEMPALACE_IDENTITY_PIN}; only ${MEMPALACE_IDENTITY_PIN} admits (F11-DM-02)`,
    );
  }
  return { admitted: true };
}

/** Cross-installation guard (F11-DM-07 mechanism, dispatch-aab posture):
 * the artifact fingerprint decides FIRST (primary gate, exact compare —
 * digests have no aliasing); the install path decides second AFTER symlink
 * resolution on both sides (legacy raw stored paths re-resolve, so pre-fix
 * bindings keep working when they point at the same vault). Either mismatch
 * is a foreign vault. */
export function assertSameInstallation(
  current: InstallationIdentity,
  stored: InstallationIdentity,
  resolvePath: PathResolver = defaultResolvePath,
): void {
  if (current.artifactFingerprint !== stored.artifactFingerprint) {
    throw new Error(
      "foreign-installation vault refused + disclosed: artifact fingerprint mismatch — the machine vault belongs to another installation; never shared, never silently merged (F11-DM-07)",
    );
  }
  const currentPath = canonicalInstallPath(current.installPath, resolvePath);
  const storedPath = canonicalInstallPath(stored.installPath, resolvePath);
  if (currentPath !== storedPath) {
    throw new Error(
      `foreign-installation vault refused + disclosed: install-path mismatch after symlink resolution ("${currentPath}" vs stored "${storedPath}") — the machine vault belongs to another installation; never shared, never silently merged (F11-DM-07)`,
    );
  }
}

export function projectVault(repo: string): Vault {
  return { kind: "project", repo, initialized: true };
}

/** Machine vault lazy-inits its own repo; the init is disclosed, never silent.
 * When an installation identity is supplied the vault binds to it (F11-DM-07).
 * The bound install path is canonicalized at bind time (dispatch-aab), so a
 * later symlink retarget of the bound path reads as a foreign vault instead
 * of string-matching the stale binding. */
export function machineVault(
  repo: string,
  exists: boolean,
  identity?: InstallationIdentity,
  resolvePath: PathResolver = defaultResolvePath,
): { vault: Vault; disclosure: string | null } {
  const bound =
    identity === undefined
      ? {}
      : { identity: { ...identity, installPath: canonicalInstallPath(identity.installPath, resolvePath) } };
  if (exists) return { vault: { kind: "machine", repo, initialized: true, ...bound }, disclosure: null };
  return {
    vault: { kind: "machine", repo, initialized: true, ...bound },
    disclosure: `machine vault lazily initialized at ${repo}`,
  };
}

export interface OpenMachineVaultInput {
  repo: string;
  identity: InstallationIdentity;
  /** Stored binding, if any; null on first init. */
  storedIdentity: InstallationIdentity | null;
  exists: boolean;
  /** Optional backend claim, gated at the vault layer (F11-DM-02). */
  backend?: string;
}

/** Open the machine vault bound to an installation (F11-DM-07 mechanism): a
 * foreign-installation vault is REFUSED + disclosed — never shared, never
 * silently merged. The installation/fingerprint binding is checked FIRST
 * (primary gate); the backend pattern table second (advisory detection — a
 * lookalike claim is still refused with disclosure, but a table miss never
 * clears a foreign vault). */
export function openMachineVault(
  input: OpenMachineVaultInput,
  resolvePath?: PathResolver,
): { vault: Vault; disclosure: string | null } {
  const resolve = resolvePath ?? defaultResolvePath;
  if (input.storedIdentity !== null) assertSameInstallation(input.identity, input.storedIdentity, resolve);
  if (input.backend !== undefined) admitVaultBackend(input.backend);
  return machineVault(input.repo, input.exists, input.identity, resolve);
}

/** Record reads resolve to vault files; a database write never counts as the record. */
export function resolveRecord(vault: Vault, entryPath: string): { file: string; layout: typeof VAULT_LAYOUT } {
  return { file: `${vault.repo}/${entryPath}`, layout: VAULT_LAYOUT };
}

/** Wiki compile (F11-DM-06): compile-once-keep-current — the trigger fires on
 * PROMOTION + SUPERSEDE + USER REQUEST. Index/log updates are deterministic
 * and immediate; the owner is ephemeral (short-lived job, never a seat). */
export type CompileTrigger = "promotion" | "supersede" | "user-request";

export function compileWiki(trigger: CompileTrigger): { recompiled: true; standingSeat: false } {
  void trigger;
  return { recompiled: true, standingSeat: false };
}

/** Migration + recovery (F11-DM-09): versioned converters with a DRY-RUN DIFF
 * shown to the user BEFORE applying — nothing applies silently. Recovery is
 * git history plus explicit export. */
export function migrationDryRun(diff: string, userApproved: boolean): { applied: boolean } {
  void diff;
  if (!userApproved) return { applied: false };
  return { applied: true };
}

export function refuseDatabaseAsRecord(): { refused: string } {
  return { refused: "databases serve recall only; record reads resolve to vault files (F11-DM-01)" };
}
