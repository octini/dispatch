// F12-WC-01 Stage-A posture assertion config reader (dispatch-u2c).
//
// Authority: the Magic dist's config-LOCATION migration (user target
// `~/.config/cortexkit/magic-context.jsonc`) + the schema predicates
// (`compaction?.enabled !== false` default ON; `historian?.disable !== true`
// default runnable) + the schema keys (`compaction.enabled`,
// `historian.disable`). Resolves the base the same way the Magic dist does
// (`cortexKitUserConfigBasePath()` = `$XDG_CONFIG_HOME/cortexkit/magic-context`;
// the wrapper sets XDG_CONFIG_HOME to the live config dir), tries `.jsonc`
// then `.json` (the detectConfigFile shape), and derives the posture
// evidence through the dist predicates — never invented keys.
//
// This module owns the file I/O (the `resolveConfigPath`/`loadAgentsEntry`
// precedent in `./config-install.js`); the pure assertion lives in
// `./memory-context.js`. Pi-era src/ is untouched.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PostureConfigEvidence } from "./memory-context.js";

/** Environment subset consulted for the Magic user config base (injectable for tests). */
export interface MagicConfigEnv {
  readonly XDG_CONFIG_HOME?: string;
  readonly HOME?: string;
}

/**
 * The Magic user config base from `XDG_CONFIG_HOME`/`HOME`:
 * `<base>/cortexkit/magic-context` (no extension — the dist's
 * `cortexKitUserConfigBasePath()` shape; candidates try `.jsonc` then
 * `.json`). An empty `XDG_CONFIG_HOME` falls through to `HOME/.config`;
 * with neither set, the OS home directory applies.
 */
export function resolveMagicUserConfigBase(env?: MagicConfigEnv): string {
  const xdg = env?.XDG_CONFIG_HOME;
  const home = env?.HOME;
  const base =
    xdg !== undefined && xdg !== ""
      ? xdg
      : home !== undefined && home !== ""
        ? join(home, ".config")
        : join(homedir(), ".config");
  return join(base, "cortexkit", "magic-context");
}

/** Read outcome for the Magic user config: missing file, unparseable
 * content (never clobbered — the reader refuses the evidence and the setup
 * asserts fail-safe), or parsed content ready for evidence derivation. A
 * non-ENOENT read error reads as unparseable (disclose and stand down,
 * never crash setup). */
export type MagicConfigLoad =
  | { readonly status: "absent"; readonly searched: readonly string[] }
  | { readonly status: "unparseable"; readonly reason: string }
  | { readonly status: "parsed"; readonly parsed: unknown; readonly path: string };

/** Minimal JSONC tolerance: strip `//` and `/* *\/` comments outside strings
 * so user-edited `.jsonc` files (comments allowed) still parse. */
export function stripJsoncComments(raw: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i] as string;
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "/") {
      while (i < raw.length && raw[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function parseLenient(raw: string): { parsed: unknown } | null {
  try {
    return { parsed: JSON.parse(raw) as unknown };
  } catch {
    try {
      return { parsed: JSON.parse(stripJsoncComments(raw)) as unknown };
    } catch {
      return null;
    }
  }
}

export function loadMagicUserConfig(base: string): MagicConfigLoad {
  const candidates = [`${base}.jsonc`, `${base}.json`];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    let raw: string;
    try {
      raw = readFileSync(candidate, "utf8");
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "ENOENT") continue;
      return {
        status: "unparseable",
        reason: `Magic user config unreadable (${code ?? "read error"}): posture-A asserted fail-safe; user content never modified (F12-WC-01)`,
      };
    }
    const parsed = parseLenient(raw);
    if (parsed === null) {
      return {
        status: "unparseable",
        reason: `Magic user config unparseable (${candidate}): posture-A asserted fail-safe; user content never modified (F12-WC-01)`,
      };
    }
    return { status: "parsed", parsed: parsed.parsed, path: candidate };
  }
  return { status: "absent", searched: candidates };
}

/** Derive the posture evidence through the dist predicates: compaction
 * defaults ON (`enabled !== false`), historian defaults runnable
 * (`disable !== true`). Non-object configs read as schema defaults. */
export function postureEvidenceFromConfig(parsed: unknown): PostureConfigEvidence {
  const record =
    typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const compaction =
    typeof record["compaction"] === "object" && record["compaction"] !== null
      ? (record["compaction"] as Record<string, unknown>)
      : {};
  const historian =
    typeof record["historian"] === "object" && record["historian"] !== null
      ? (record["historian"] as Record<string, unknown>)
      : {};
  return {
    compactionEnabled: compaction["enabled"] !== false,
    historianDisabled: historian["disable"] === true,
  };
}
