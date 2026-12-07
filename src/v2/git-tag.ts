// dispatch-sk9 STAGE A: git-tag resolution (F6-PD-01) + the update-source
// config shape.
//
// Authority: docs/features/platform-distribution.md (F6-PD-01 git-tag
// primary/only-required; npm permitted-later never required/blocker) via
// .tgo/dispatch-sk9/digest.md. The npm path has NO implementation
// (permitted-later only); the staging fetch (clone/archive) is F6-B's
// concern — Stage A resolves + records only. Pi-era src/ is untouched.
import { spawnSync } from "node:child_process";

/**
 * Update source config (plugin option / config updateSource?): the repo
 * URL plus the tag to resolve. When ABSENT, the manual deploy is the only
 * path (recorded posture, never an error).
 */
export interface UpdateSource {
  repoUrl: string;
  tag?: string;
}

/** Resolved tag: the tag name plus its FULL COMMIT SHA. */
export interface TagResolution {
  tag: string;
  sha: string;
}

/** Manual-deploy-only posture: no updateSource configured. */
export const MANUAL_DEPLOY_ONLY_REASON =
  "no updateSource configured: the manual deploy is the only path; the git-tag install activates when the source is configured (F6-PD-01)" as const;

/** Shell seam: tests inject fakes; production uses realGitRunner. */
export interface GitRunner {
  lsRemote(repoUrl: string, refPatterns: string[]): { ok: boolean; out: string; detail?: string };
}

/** Truncation bound for captured stderr in the refusal disclosure (bounded detail, never a log dump). */
const STDERR_DETAIL_LIMIT = 500;

/** Trim + single-line + truncate captured stderr for the disclosure. */
function truncateDetail(detail: string): string {
  const single = detail.trim().replace(/\s+/g, " ");
  return single.length > STDERR_DETAIL_LIMIT ? `${single.slice(0, STDERR_DETAIL_LIMIT)}...` : single;
}

/** Production runner (the session-bootstrap precedent: spawnSync git, fail-logged never throwing). */
export const realGitRunner: GitRunner = {
  lsRemote(repoUrl: string, refPatterns: string[]): { ok: boolean; out: string; detail?: string } {
    try {
      const r = spawnSync("git", ["ls-remote", repoUrl, ...refPatterns], { encoding: "utf-8", timeout: 30000 });
      if (r.status !== 0) return { ok: false, out: "", detail: truncateDetail(String(r.stderr ?? "")) };
      return { ok: true, out: String(r.stdout ?? "") };
    } catch {
      return { ok: false, out: "" };
    }
  },
};

const FULL_SHA_RE = /^[0-9a-f]{40}$/;

/**
 * Parse one ls-remote listing for the exact tag ref. An annotated tag
 * advertises TWO lines — the tag object (`refs/tags/<tag>`) and the
 * peeled commit (`refs/tags/<tag>^{}`); the COMMIT line wins because the
 * record carries the commit SHA (F6-PD-03), never the tag-object SHA. A
 * lightweight tag advertises one line, taken as-is. Returns the FULL
 * COMMIT SHA or null.
 */
export function parseLsRemoteTag(out: string, tag: string): string | null {
  const want = `refs/tags/${tag}`;
  let plain: string | null = null;
  for (const line of out.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const sha = line.slice(0, tab).trim();
    const ref = line.slice(tab + 1).trim();
    if (!FULL_SHA_RE.test(sha)) continue;
    if (ref === `${want}^{}`) return sha;
    if (ref === want && plain === null) plain = sha;
  }
  return plain;
}

export type TagResolveResult =
  | { status: "resolved"; resolution: TagResolution }
  | { status: "manual-deploy-only"; reason: string }
  | { status: "refused"; reason: string; disclosure: string };

/**
 * Resolve the tag to its FULL COMMIT SHA via git ls-remote (I/O-capable;
 * the resolution only — the staging fetch is F6-B). Absent source reads
 * as the manual-deploy-only posture; an unreachable repo or unknown tag
 * REFUSES with disclosure, never resolves loosely.
 */
export function resolveGitTag(
  source: UpdateSource | undefined,
  tag: string,
  runner: GitRunner = realGitRunner,
): TagResolveResult {
  if (source === undefined || typeof source.repoUrl !== "string" || source.repoUrl.length === 0) {
    return { status: "manual-deploy-only", reason: MANUAL_DEPLOY_ONLY_REASON };
  }
  const want = tag.length > 0 ? tag : (source.tag ?? "");
  if (want.length === 0) {
    const reason = "tag resolution refused: no tag given and the update source names none (F6-PD-01)";
    return { status: "refused", reason, disclosure: reason };
  }
  // Two exact patterns in one call: an exact-ref listing alone never
  // advertises the peeled commit line, so annotated tags would resolve to
  // the tag-object SHA instead of the commit SHA (F6-PD-03).
  const remote = runner.lsRemote(source.repoUrl, [`refs/tags/${want}`, `refs/tags/${want}^{}`]);
  if (!remote.ok) {
    const reason = `tag resolution refused: unreachable update source ${source.repoUrl} (F6-PD-01; channel-outage keeps-current warns)`;
    // Bound the disclosure detail at composition too: any runner's detail
    // (fakes included) surfaces truncated, never a log dump. Production
    // capture already truncates; this keeps the disclosure bound at the seam.
    const stderr = typeof remote.detail === "string" ? truncateDetail(remote.detail) : "";
    const detail = stderr.length > 0 ? ` — git stderr: ${stderr}` : "";
    return { status: "refused", reason, disclosure: `${reason}${detail}` };
  }
  const sha = parseLsRemoteTag(remote.out, want);
  if (sha === null) {
    const reason = `tag resolution refused: tag ${want} not found at ${source.repoUrl} (F6-PD-01)`;
    return { status: "refused", reason, disclosure: reason };
  }
  return { status: "resolved", resolution: { tag: want, sha } };
}
