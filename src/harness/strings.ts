// Dispatch STAGE B — F13-VH-11 full-register string match (dispatch-47k).
// Spec authority: docs/features/validation-harness.md section 2.11 (VH-11) +
// docs/v2-migration/STRINGS.md (the register) + PILOT-RUNBOOK.md sections 6/8
// (full-294 coverage is pre-pilot gate work; RUN15A covered 8/8 sampled only).
//
// Signed scope: 294 entries across 16 categories — every `- ` bullet under a
// `## ` section EXCEPT the STEP4-AGENTS / CONFIG-INSTALL delta section (its
// header marks those bullets pending user sign-off 2026-11-17: unsigned
// deltas are not signed-off text) and RETIRED rows (dead strings the code no
// longer emits). 317 bullets minus 22 delta minus 1 retired = 294. The REVIEW
// POINTS section holds numbered items, never bullets. Count pinned by test.
//
// Match semantics (recorded): the primary mode is verbatim — every literal
// span in the entry appears verbatim in the pinned file. Three documented
// fallback rungs, each reported separately in the result (rung used per
// entry lands in inventoryIds / normalizedIds; never silent):
// - inventory (rung I): the register slash-joins policy inventories
//   (SHELL-POLICY allowlist heads, SKILLS roster names, DENY-FLOOR protected
//   prefixes, the dangerous-flag alternation). A span absent verbatim still
//   matches when every token (split on whitespace, `/`, and the ellipsis
//   mark; leading dashes stripped; length >= 2) appears in the pinned file.
//   Gated: rows whose prose names the inventory, or spans joining items with
//   `/` AND truncating with the ellipsis (unambiguously a compressed list).
//   Sentence strings never take this path.
// - elision (rung E): spans carrying the register's ellipsis mark match when
//   every non-empty ellipsis-separated part appears verbatim in the raw or
//   the backslash-stripped source (the register elides interpolations and
//   regex escapes the code must spell out).
// - regex-source (rung U): the span (or the span minus one trailing slash)
//   appears in the backslash-stripped source — the code stores regex-escaped
//   forms, the register records the literal meaning.
// - code-only: rows registering code-only behavior ("emits no strings")
//   carry no literals and pass vacuously (counted separately, never matched).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const STRINGS_REGISTER_PATH = "docs/v2-migration/STRINGS.md";
export const STRINGS_SIGNED_COUNT = 294;
export const STRINGS_SIGNED_SECTIONS = 16;
export const STRINGS_DELTA_SECTION_PREFIX = "STEP4-AGENTS";

export interface StringsEntry {
  id: string;
  section: string;
  /** Repo-relative pinned file (e.g. src/v2/plugin.ts), or null when the row pins none. */
  file: string | null;
  pin: string | null;
  literals: string[];
  codeOnly: boolean;
  retired: boolean;
  raw: string;
}

const HEADING_RE = /^##\s+(.*)\s*$/;
const PIN_RE = /src\/v2\/[^\s`):,;]+:\d[\d,\-]*/;
const FILE_RE = /(src\/v2\/[^\s`):,;]+):\d[\d,\-]*/;
const DOUBLE_BT_RE = /`` `([^`]*)` ``/g;
const SINGLE_BT_RE = /`([^`\n]+)`/g;
/** Rows whose prose names a policy inventory (register language). */
const INVENTORY_ROW_RE = /allowlist|safe allows|prefixes|roster|names only/;
/** Relative line pins are pins, not strings — same class as absolute pins. */
const REL_PIN_RE = /^:\d/;

function spans(text: string): string[] {
  const out: string[] = [];
  const masked = text.replace(DOUBLE_BT_RE, (_m: string, inner: string) => {
    out.push("`" + inner + "`");
    return "MASKEDSPAN";
  });
  SINGLE_BT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SINGLE_BT_RE.exec(masked)) !== null) {
    out.push(m[1] ?? "");
  }
  return out;
}

/**
 * Parse the register into entries. Continuation lines (indented text after a
 * bullet, e.g. the deny-floor prefix list) belong to the bullet above them.
 */
export function parseStringsRegister(md: string): StringsEntry[] {
  const entries: StringsEntry[] = [];
  let section = "";
  let current: StringsEntry | null = null;
  let n = 0;
  const flush = () => {
    if (current !== null) {
      entries.push(current);
      current = null;
    }
  };
  for (const line of md.split("\n")) {
    const h = HEADING_RE.exec(line);
    if (h !== null) {
      flush();
      section = (h[1] ?? "").trim();
      continue;
    }
    if (line.startsWith("- ") && section !== "") {
      flush();
      n += 1;
      current = {
        id: "STRINGS [" + section + "] #" + n,
        section,
        file: null,
        pin: null,
        literals: [],
        codeOnly: false,
        retired: false,
        raw: line,
      };
      continue;
    }
    if (current !== null && line.trim() !== "" && !line.startsWith("- ") && !line.startsWith("#")) {
      current.raw += "\n" + line;
    }
  }
  flush();
  for (const e of entries) {
    const pin = PIN_RE.exec(e.raw);
    e.pin = pin !== null ? (pin[0] ?? null) : null;
    const f = FILE_RE.exec(e.raw);
    e.file = f !== null ? (f[1] ?? null) : null;
    e.retired = /RETIRED/.test(e.raw);
    e.literals = spans(e.raw).filter((s) => !s.startsWith("src/v2/") && !s.startsWith("src/") && !REL_PIN_RE.test(s));
  }
  return entries;
}

/** The signed-off set: delta-section and retired rows excluded, never silently. */
export function signedStringsEntries(all: StringsEntry[]): StringsEntry[] {
  return all.filter((e) => !e.retired && !e.section.startsWith(STRINGS_DELTA_SECTION_PREFIX));
}

/** Sections holding signed bullets (delta + review-points excluded by shape). */
export function signedSections(all: StringsEntry[]): string[] {
  return [...new Set(signedStringsEntries(all).map((e) => e.section))];
}

export interface StringsMismatch {
  id: string;
  file: string | null;
  literal: string;
}

export interface NormalizedHit {
  id: string;
  rung: "I" | "E" | "U";
}

export interface StringsMatchResult {
  pass: boolean;
  matched: number;
  inventory: number;
  normalized: number;
  codeOnly: number;
  inventoryIds: string[];
  normalizedIds: NormalizedHit[];
  mismatches: StringsMismatch[];
}

function inventoryTokens(span: string): string[] {
  return span
    .split(/[\s/…]+/)
    .map((t) => t.replace(/^-+/, ""))
    .filter((t) => t.length >= 2 && t !== "…");
}

/** Rung I: compressed-list spans resolve token-by-token (gated by the caller). */
function inventoryMatch(span: string, fileText: string): boolean {
  const tokens = inventoryTokens(span);
  if (tokens.length < 2) return false;
  return tokens.every((t) => fileText.includes(t));
}

function unescaped(text: string): string {
  return text.replace(/\\/g, "");
}

/** Rung E: every non-empty ellipsis-separated part appears (raw or unescaped source). */
function elisionMatch(span: string, raw: string, plain: string): boolean {
  const parts = span.split("…").map((pt) => pt.trim()).filter((pt) => pt.length > 0);
  if (parts.length === 0) return false;
  return parts.every((pt) => raw.includes(pt) || plain.includes(pt));
}

/**
 * Match every signed entry against its pinned file (whole-tree text when the
 * row pins none). `files` maps repo-relative paths to source text.
 */
export function checkStringsMatch(entries: StringsEntry[], files: Map<string, string>): StringsMatchResult {
  const treeText = [...files.values()].join("\n");
  let matched = 0;
  let inventory = 0;
  let normalized = 0;
  let codeOnly = 0;
  const inventoryIds: string[] = [];
  const normalizedIds: NormalizedHit[] = [];
  const mismatches: StringsMismatch[] = [];
  for (const e of entries) {
    if (e.literals.length === 0) {
      codeOnly += 1;
      continue;
    }
    const text = e.file !== null ? (files.get(e.file) ?? null) : treeText;
    if (text === null) {
      mismatches.push({ id: e.id, file: e.file, literal: "(pinned file missing: " + e.file + ")" });
      continue;
    }
    const plain = unescaped(text);
    const allowInventory = INVENTORY_ROW_RE.test(e.raw);
    const rungs = new Set<"I" | "E" | "U">();
    let ok = true;
    for (const lit of e.literals) {
      if (text.includes(lit)) continue;
      const listShape = lit.includes("/") && lit.includes("…");
      if (lit.includes("/") && (allowInventory || listShape) && inventoryMatch(lit, text)) {
        rungs.add("I");
        continue;
      }
      if (lit.includes("…") && elisionMatch(lit, text, plain)) {
        rungs.add("E");
        continue;
      }
      const trimmed = lit.endsWith("/") ? lit.slice(0, -1) : lit;
      if (plain.includes(lit) || (trimmed !== lit && plain.includes(trimmed))) {
        rungs.add("U");
        continue;
      }
      mismatches.push({ id: e.id, file: e.file, literal: lit });
      ok = false;
    }
    if (ok) {
      if (rungs.has("I")) {
        inventory += 1;
        inventoryIds.push(e.id);
      } else if (rungs.size > 0) {
        normalized += 1;
        const rung = rungs.has("E") ? "E" : "U";
        normalizedIds.push({ id: e.id, rung });
      } else {
        matched += 1;
      }
    }
  }
  return { pass: mismatches.length === 0, matched, inventory, normalized, codeOnly, inventoryIds, normalizedIds, mismatches };
}

/** Read every .ts file under srcRoot into a repo-relative map (scripts + tests share this). */
export function loadSources(srcRoot: string, repoRoot: string): Map<string, string> {
  const out = new Map<string, string>();
  const base = resolve(repoRoot);
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else if (name.endsWith(".ts")) {
        out.set(relative(base, resolve(full)), readFileSync(full, "utf8"));
      }
    }
  };
  walk(srcRoot);
  return out;
}
