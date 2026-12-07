// dispatch-sk9 STAGE A: the install-record schema + the file location +
// the recordInstall wiring (F6-PD-03 SHA authority at install).
//
// Authority: docs/features/platform-distribution.md (F6-PD-01/02/03) via
// .tgo/dispatch-sk9/digest.md; src/v2/self-update.ts (the kernel — pure
// logic, never re-decided here). The kernel stays pure; this module owns
// the file I/O (the session-bootstrap precedent: node:fs here, spawnSync
// git in git-tag.ts). Pi-era src/ is untouched.
//
// Recorded Stage-A choices:
// - File location: <root>/data/dispatch-install.json (the live root's data
//   dir); override via the plugin option installRecordPath (recorded here,
//   consumed F6-B).
// - The file schema carries the kernel InstallRecord fields (tag/sha pin +
//   installed*) plus source + channel metadata; fromFileRecord strips the
//   metadata back to the kernel shape.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  recordInstall,
  verifySha,
  type InstallRecord,
  type UpdateOutcome,
} from "./self-update.js";

/** File name of the install record inside the live root's data dir. */
export const INSTALL_RECORD_FILENAME = "dispatch-install.json";

/** Data dir name under the live root holding the install record. */
export const INSTALL_RECORD_DIRNAME = "data";

/** Source marker for the manual cp deploy (no updateSource configured). */
export const MANUAL_SOURCE = "manual" as const;

/** Channel marker for the git-tag install path (F6-PD-01 primary). */
export const GIT_TAG_CHANNEL = "git-tag" as const;

/**
 * F6-B wiring point (recorded Stage A, not yet wired): the update flow
 * calls bumpPin after successful staging+activation; the pin advances
 * past installed and only activation reconciles installed to the pin.
 * Nothing in Stage A calls bumpPin outside tests.
 */
export const BUMP_WIRING_POINT =
  "F6-B update flow calls bumpPin after successful staging+activation (F6-PD-03 re-verify); recorded Stage A, wired F6-B" as const;

/**
 * File-persisted install record: the kernel InstallRecord fields plus
 * source + channel metadata. installedTag/installedSha/installedAt match
 * the kernel recordInstall shape; source names the origin (repo URL or
 * MANUAL_SOURCE); channel names the install path (GIT_TAG_CHANNEL).
 */
export interface InstallRecordFile extends InstallRecord {
  source: string;
  channel: string;
}

/**
 * Resolve the install-record file path: the explicit plugin option
 * installRecordPath wins; otherwise <root>/data/dispatch-install.json.
 * Pure (no fs): the caller owns root discovery.
 */
export function resolveInstallRecordPath(root: string, override?: string): string {
  if (typeof override === "string" && override.length > 0) return override;
  return join(root, INSTALL_RECORD_DIRNAME, INSTALL_RECORD_FILENAME);
}

/** Attach source + channel metadata to a kernel record for persistence. */
export function toFileRecord(record: InstallRecord, source: string, channel: string): InstallRecordFile {
  return { ...record, source, channel };
}

/** Strip the file metadata back to the kernel shape. */
export function fromFileRecord(file: InstallRecordFile): InstallRecord {
  const { source: _source, channel: _channel, ...record } = file;
  return record;
}

function isRecordShape(value: unknown): value is InstallRecordFile {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  for (const key of ["tag", "sha", "installedTag", "installedSha", "installedAt", "source", "channel"]) {
    if (typeof v[key] !== "string" || (v[key] as string).length === 0) return false;
  }
  if (typeof v["selfUpdateEnabled"] !== "boolean") return false;
  if (typeof v["parked"] !== "boolean") return false;
  if (typeof v["consecutiveFailures"] !== "number") return false;
  if (v["keptPrior"] !== null) {
    const kept = v["keptPrior"] as Record<string, unknown> | null;
    if (typeof kept !== "object" || kept === null) return false;
    if (typeof kept["tag"] !== "string" || typeof kept["sha"] !== "string") return false;
  }
  if (!Array.isArray(v["updateLog"])) return false;
  for (const entry of v["updateLog"] as unknown[]) {
    if (typeof entry !== "object" || entry === null) return false;
    const e = entry as Record<string, unknown>;
    for (const key of ["from", "to", "trigger", "at"]) {
      if (typeof e[key] !== "string") return false;
    }
  }
  return true;
}

export type InstallRecordRead =
  | { status: "ok"; record: InstallRecordFile }
  | { status: "missing"; path: string }
  | { status: "malformed"; reason: string; disclosure: string };

/** Read + schema-validate the install record: malformed refuses, never parsed loosely. */
export function readInstallRecordFile(path: string): InstallRecordRead {
  if (!existsSync(path)) {
    return { status: "missing", path };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
  } catch {
    const reason = `install record malformed: ${path} is not valid JSON (F6-PD-03)`;
    return { status: "malformed", reason, disclosure: reason };
  }
  if (!isRecordShape(parsed)) {
    const reason = `install record malformed: ${path} fails schema validation (F6-PD-03)`;
    return { status: "malformed", reason, disclosure: reason };
  }
  return { status: "ok", record: parsed };
}

/** Write the install record, creating the parent dir (the data dir). */
export function writeInstallRecordFile(path: string, record: InstallRecordFile): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
}

/**
 * Deploy verify step (F6-PD-03 wiring): the deployed BUILD-COMMIT must
 * equal the recorded SHA — the FULL COMMIT SHA is the SOLE authority.
 * Match proceeds; mismatch REFUSES, never mutates the record.
 */
export function verifyDeploySha(recordSha: string, buildCommit: string): UpdateOutcome {
  if (verifySha(recordSha, buildCommit)) {
    return {
      verdict: "no-op",
      reason: "deploy SHA verified: BUILD-COMMIT matches the recorded SHA (F6-PD-03)",
      disclosure: "",
    };
  }
  const reason = "deploy refused: BUILD-COMMIT does not match the recorded SHA (F6-PD-03 sole authority)";
  return { verdict: "refused", reason, disclosure: reason };
}

/**
 * Fresh-install record (the manual-deploy install step): the kernel
 * recordInstall with claimed == observed == the build commit always
 * verifies; source/channel attach the file metadata.
 */
export function freshInstallRecord(
  input: { tag: string; buildCommit: string; at: string; source: string; channel: string },
): InstallRecordFile {
  const installed = recordInstall({ tag: input.tag, claimedSha: input.buildCommit, observedSha: input.buildCommit, at: input.at });
  if ("verdict" in installed) {
    throw new Error(`fresh install refused unexpectedly: ${installed.reason} (F6-PD-03)`);
  }
  return toFileRecord(installed.record, input.source, input.channel);
}
