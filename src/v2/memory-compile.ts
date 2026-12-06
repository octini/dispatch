// STAGE-C vault maintenance: the wiki compile job (F11-DM-06), the
// structural supersedes-chain lint (F11-DM-04), and the migration/recovery
// skeleton with the export surface (F11-DM-09).
//
// Authority: F11-DM-04/06/09 + the digest at .tgo/dispatch-f11/digest.md.
// The compile is DETERMINISTIC (no model call): raw entries render into
// wiki/ pages by scope+tag; the semantic contradictions across the chain
// stay the Stage-B verifier pass's lint — this module's chain lint is
// STRUCTURAL only (links exist, in-vault, forward/back intact, log line
// present). The verifier's wiki caps (50 promoted entries, 200 chars per
// snippet — memory-admission.ts) bound the prompt context; the compile
// applies the same numerals consistently as size bounds (50 pages per vault,
// 200 entries per page) with disclose + park overflow (never silent
// truncation, per the F12-WC-02 pattern).

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import {
  compileWiki,
  migrationDryRun,
  type CompileTrigger,
  type VaultKind,
} from "./memory-context.js";
import {
  VERIFIER_WIKI_CONTEXT_ENTRIES,
  type CompileRequest,
} from "./memory-admission.js";
import {
  commitVaultWrite,
  ensureVaultLayout,
  findIndexEntry,
  listEntries,
  readEntry,
  readLog,
  resolveVaultRoot,
  type VaultLogLine,
  type VaultPaths,
} from "./memory-vault.js";

// ------------------------------------------------------------------ version --

/** Vault format version (F11-DM-09): v1 is the only version. Written into
 * index/version.json (never overwritten); absent means pre-versioned content
 * (v0-shaped files detect as 0, otherwise v1). */
export const VAULT_VERSION = 1;

function versionFile(root: string): string {
  return join(root, "index", "version.json");
}

export function readVaultVersion(root: string): number | undefined {
  const file = versionFile(root);
  if (!existsSync(file)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf-8")) as unknown;
  } catch {
    throw new Error(`MEMORY-VAULT-VERSION-MALFORMED: index/version.json at ${root} is not JSON — refusing fail-closed`);
  }
  const version = (parsed as { version?: unknown }).version;
  if (typeof version !== "number") {
    throw new Error(`MEMORY-VAULT-VERSION-MALFORMED: index/version.json at ${root} carries no numeric version — refusing fail-closed`);
  }
  return version;
}

/** Fail-closed gate for the maintenance entry points (compile, export,
 * migrate): a future-version vault refuses with a disclosure. */
export function requireVaultVersion(root: string): number {
  const current = readVaultVersion(root);
  if (current === undefined) return VAULT_VERSION;
  if (current !== VAULT_VERSION) {
    throw new Error(
      `MEMORY-VAULT-FUTURE-VERSION: vault at ${root} is version ${current} (this build reads v${VAULT_VERSION}) — refusing fail-closed`,
    );
  }
  return current;
}

/** Self-healing variant for writers: absent version files are stamped v1
 * (never overwrites an existing stamp; future versions still refuse). */
export function ensureVaultVersion(root: string, at: string): number {
  const stamped = readVaultVersion(root);
  if (stamped !== undefined) return requireVaultVersion(root);
  // FIX 1 (review round 1): detect-before-stamp — a v0-shaped vault (raw
  // entries without scopeStamp, exactly what detectVaultFormatVersion exists
  // to detect) must migrate BEFORE maintenance; stamping it v1 would label
  // v0 content as v1 and strand the migration path forever. Refuse with the
  // migration direction instead.
  if (detectVaultFormatVersion(root) !== VAULT_VERSION) {
    throw new Error(
      `MEMORY-VAULT-NEEDS-MIGRATION: vault at ${root} is v0-shaped — run the v0→v1 migration before maintenance; refusing fail-closed`,
    );
  }
  ensureVaultLayout(root);
  writeFileSync(versionFile(root), `${JSON.stringify({ version: VAULT_VERSION, at })}\n`, "utf-8");
  return VAULT_VERSION;
}

// --------------------------------------------------------------- chain lint --

export interface ChainIssue {
  readonly vault: VaultKind;
  readonly id: string;
  readonly link: string;
  readonly reason: string;
}

export interface ChainLintResult {
  readonly ok: boolean;
  readonly checked: number;
  readonly broken: readonly ChainIssue[];
}

/** Structural supersedes-chain validation (F11-DM-04, structural half):
 * every supersedes link resolves in-vault with the forward/back pair intact
 * and the supersede log line present. Semantic contradictions are the
 * verifier pass's lint (Stage B) — never this function. */
export function lintSupersedeChain(
  paths: VaultPaths,
  kinds: readonly VaultKind[] = ["project", "machine"],
): ChainLintResult {
  const broken: ChainIssue[] = [];
  let checked = 0;
  for (const kind of kinds) {
    const root = resolveVaultRoot(paths, kind);
    const logLines = readLog(root);
    const byId = new Map(listEntries(paths, kind).map((entry) => [entry.id, entry]));
    for (const entry of byId.values()) {
      if (entry.supersedes === undefined) continue;
      checked += 1;
      const link = entry.supersedes;
      const target = byId.get(link);
      if (target === undefined) {
        const otherKind: VaultKind = kind === "project" ? "machine" : "project";
        const elsewhere = findIndexEntry(paths, otherKind, link);
        broken.push({
          vault: kind,
          id: entry.id,
          link,
          reason:
            elsewhere === undefined
              ? "dangling supersedes link (target missing in-vault)"
              : "cross-vault supersedes link (one-home rule)",
        });
        continue;
      }
      if (target.tombstone !== undefined) {
        broken.push({ vault: kind, id: entry.id, link, reason: "supersedes target is tombstoned (content gone)" });
        continue;
      }
      if (target.supersededBy !== entry.id) {
        broken.push({
          vault: kind,
          id: entry.id,
          link,
          reason: `forward/back mismatch (target supersededBy is ${target.supersededBy ?? "unset"})`,
        });
      }
      const logged = logLines.some(
        (line) => line.op === "supersede" && line.id === link && (line.detail ?? "").includes(entry.id),
      );
      if (!logged) {
        broken.push({
          vault: kind,
          id: entry.id,
          link,
          reason: "supersede-log-missing (Stage-A gap-9: link without the supersede log line)",
        });
      }
    }
  }
  return { ok: broken.length === 0, checked, broken };
}

// ------------------------------------------------------------------ compile --

/** Page cap from the Stage-B verifier wiki caps, applied consistently: at
 * most VERIFIER_WIKI_CONTEXT_ENTRIES (50) pages per vault per compile. */
export const WIKI_MAX_PAGES_PER_VAULT = VERIFIER_WIKI_CONTEXT_ENTRIES;

/** Entry cap per page: the Stage-B 200-char shaping numeral applied as the
 * entry-count bound (the wiki keeps full entry content — snippets are a
 * prompt-context shaping). Overflow parks to overflow pages + disclosure,
 * never silent truncation. */
export const WIKI_MAX_ENTRIES_PER_PAGE = 200;

export interface WikiPageEntry {
  readonly vault: VaultKind;
  readonly id: string;
  readonly content: string;
  readonly sourceLink: string;
  readonly status: string;
  readonly supersedes?: string;
}

export interface WikiCompileResult {
  readonly compiled: boolean;
  readonly triggers: CompileTrigger[];
  readonly pages: string[];
  readonly entries: number;
  readonly excluded: Array<{ vault: VaultKind; id: string; reason: string }>;
  readonly parked: Array<{ page: string; count: number }>;
  readonly standingSeat: false;
  readonly nothingToDo?: boolean;
}

/** Page key from the auto-stamp: one page per scope+task combination
 * (legacy/unstamped entries share the `unstamped` page). */
export function wikiPageKey(scopeStamp: string | undefined): string {
  if (scopeStamp === undefined || scopeStamp.length === 0) return "unstamped";
  const scope = /scope=(\S+)/.exec(scopeStamp)?.[1];
  const task = /task=(\S+)/.exec(scopeStamp)?.[1];
  if (scope === undefined || task === undefined || scope.length === 0 || task.length === 0) return "unstamped";
  const key = `scope-${scope}--task-${task}`.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 100);
  return key.length > 0 ? key : "unstamped";
}

function renderPage(key: string, at: string, triggers: string, entries: readonly WikiPageEntry[]): string {
  const lines = [`# Wiki: ${key}`, "", `_compiled ${at} via ${triggers} — ${entries.length} entries_`, ""];
  for (const entry of entries) {
    lines.push(`## ${entry.id} — ${entry.status}`);
    lines.push(
      `sources: ${entry.sourceLink}${entry.supersedes === undefined ? "" : ` · supersedes:${entry.supersedes}`}`,
    );
    lines.push("");
    lines.push(entry.content);
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Deterministic wiki compile (F11-DM-06): consumes the queued requests for
 * the compiled kinds plus the uncompiled log triggers (promotion, supersede,
 * user-direct-write since the last compile line), chain-lints first (broken
 * entries excluded + disclosed, never silently omitted), writes wiki/ pages +
 * index/wiki-pages.json + the transitions compile line. Ephemeral: no timers,
 * no standing seat (the kernel compileWiki shape). Throws on hard failure
 * (future version, fs errors) — the caller discloses and keeps the queue. */
export function runWikiCompile(args: {
  readonly paths: VaultPaths;
  readonly kinds?: readonly VaultKind[];
  readonly disclose?: ((line: string) => void) | undefined;
  readonly at: string;
  readonly queued: readonly CompileRequest[];
}): { result: WikiCompileResult; unconsumed: CompileRequest[] } {
  const kinds = args.kinds ?? (["project", "machine"] as const);
  const inScope = (vault: VaultKind | undefined): boolean =>
    vault === undefined || (kinds as readonly string[]).includes(vault);
  const relevant = args.queued.filter((q) => inScope(q.vault));
  const unconsumed = args.queued.filter((q) => !inScope(q.vault));
  const triggerKinds = new Map<CompileTrigger, Set<VaultKind>>();
  const useTrigger = (trigger: CompileTrigger, vault: VaultKind): void => {
    const set = triggerKinds.get(trigger);
    if (set === undefined) triggerKinds.set(trigger, new Set([vault]));
    else set.add(vault);
  };
  // FIX 4 (review round 1): the compile-line cursor. The handler `at`
  // predates the vault writes it triggers (handler-start vs write time), so
  // stamping the compile line with args.at would predate the mutation lines
  // it consumed and re-fire them on every later compile. The cursor is the
  // max consumed timestamp (queued requests + consumed log lines, floored at
  // args.at); the skip uses the cursor, and the compile line carries it.
  const perKind: Array<{ kind: VaultKind; root: string; cursor: string }> = [];
  for (const kind of kinds) {
    const root = resolveVaultRoot(args.paths, kind);
    ensureVaultLayout(root);
    ensureVaultVersion(root, args.at);
    let cursor = args.at;
    for (const q of relevant) {
      if (q.vault === undefined || q.vault === kind) {
        useTrigger(q.trigger, kind);
        if (q.at > cursor) cursor = q.at;
      }
    }
    const lines = readLog(root);
    let lastCompile = "";
    for (const line of lines) {
      if (line.op === "compile" && line.at > lastCompile) lastCompile = line.at;
    }
    for (const line of lines) {
      if (line.at <= lastCompile) continue;
      if (line.op === "promote") {
        useTrigger("promotion", kind);
        if (line.at > cursor) cursor = line.at;
      } else if (line.op === "supersede") {
        useTrigger("supersede", kind);
        if (line.at > cursor) cursor = line.at;
      } else if (line.op === "user-direct-write") {
        useTrigger("user-request", kind);
        if (line.at > cursor) cursor = line.at;
      }
    }
    perKind.push({ kind, root, cursor });
  }
  const triggers = [...triggerKinds.keys()].sort();
  if (triggers.length === 0) {
    return {
      result: {
        compiled: false,
        triggers: [],
        pages: [],
        entries: 0,
        excluded: [],
        parked: [],
        standingSeat: false,
        nothingToDo: true,
      },
      unconsumed: [...args.queued],
    };
  }
  for (const trigger of triggers) void compileWiki(trigger);
  const chain = lintSupersedeChain(args.paths, kinds);
  const brokenByKey = new Map(chain.broken.map((b) => [`${b.vault}:${b.id}`, b]));
  for (const b of chain.broken) {
    args.disclose?.(`memory.chain.broken ${b.vault}:${b.id} -> ${b.link} :: ${b.reason}`);
  }
  const pages = new Map<string, WikiPageEntry[]>();
  const excluded: Array<{ vault: VaultKind; id: string; reason: string }> = [];
  let skippedStaged = 0;
  for (const { kind } of perKind) {
    for (const entry of listEntries(args.paths, kind)) {
      if (entry.tombstone !== undefined) continue;
      if (entry.status === "staged") {
        skippedStaged += 1;
        continue;
      }
      const broken = brokenByKey.get(`${kind}:${entry.id}`);
      if (broken !== undefined) {
        excluded.push({ vault: kind, id: entry.id, reason: broken.reason });
        continue;
      }
      let raw: { content: string; scopeStamp?: string };
      try {
        raw = readEntry(args.paths, kind, entry.id).raw;
      } catch {
        const reason = "raw missing for indexed entry";
        excluded.push({ vault: kind, id: entry.id, reason });
        args.disclose?.(`memory.chain.broken ${kind}:${entry.id} :: ${reason}`);
        continue;
      }
      const key = wikiPageKey(raw.scopeStamp);
      const group = pages.get(key);
      const shaped: WikiPageEntry = {
        vault: kind,
        id: entry.id,
        content: raw.content,
        sourceLink: entry.sourceLink,
        status: entry.status,
        ...(entry.supersedes === undefined ? {} : { supersedes: entry.supersedes }),
      };
      if (group === undefined) pages.set(key, [shaped]);
      else group.push(shaped);
    }
  }
  void skippedStaged;
  // Per-vault page groups (wiki/ dirs are per-vault; one scope+task key may
  // exist in both vaults and compiles separately in each).
  const groups = new Map<string, { vault: VaultKind; key: string; entries: WikiPageEntry[] }>();
  for (const [key, group] of pages) {
    const byVault = new Map<VaultKind, WikiPageEntry[]>();
    for (const entry of group) {
      const list = byVault.get(entry.vault);
      if (list === undefined) byVault.set(entry.vault, [entry]);
      else list.push(entry);
    }
    for (const [vault, entries] of byVault) {
      entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      groups.set(`${vault}:${key}`, { vault, key, entries });
    }
  }
  const sortedGroups = [...groups.values()].sort((a, b) =>
    a.vault < b.vault ? -1 : a.vault > b.vault ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
  const keptCount = new Map<VaultKind, number>();
  const written: Array<{ vault: VaultKind; file: string; ids: string[] }> = [];
  const parked: Array<{ page: string; count: number }> = [];
  let entryCount = 0;
  const triggerLabel = triggers.join(",");
  for (const group of sortedGroups) {
    const kept = keptCount.get(group.vault) ?? 0;
    const root = resolveVaultRoot(args.paths, group.vault);
    const chunks: WikiPageEntry[][] = [];
    for (let n = 0; n * WIKI_MAX_ENTRIES_PER_PAGE < group.entries.length; n += 1) {
      chunks.push(group.entries.slice(n * WIKI_MAX_ENTRIES_PER_PAGE, (n + 1) * WIKI_MAX_ENTRIES_PER_PAGE));
    }
    if (kept >= WIKI_MAX_PAGES_PER_VAULT) {
      for (let n = 0; n < chunks.length; n += 1) {
        const chunk = chunks[n] ?? [];
        const overflow = `_overflow-${group.key}-${n + 1}.md`;
        writeFileSync(
          join(root, "wiki", overflow),
          renderPage(`${group.key} (overflow ${n + 1})`, args.at, triggerLabel, chunk),
          "utf-8",
        );
        written.push({ vault: group.vault, file: overflow, ids: chunk.map((e) => e.id) });
        parked.push({ page: overflow, count: chunk.length });
        entryCount += chunk.length;
      }
      args.disclose?.(
        `memory.compile.parked ${group.vault}:${group.key} :: page cap ${WIKI_MAX_PAGES_PER_VAULT} reached; ` +
          `${group.entries.length} entries parked to overflow, nothing dropped`,
      );
      continue;
    }
    keptCount.set(group.vault, kept + 1);
    const head = chunks[0] ?? [];
    const rest = chunks.slice(1);
    const file = `${group.key}.md`;
    writeFileSync(join(root, "wiki", file), renderPage(group.key, args.at, triggerLabel, head), "utf-8");
    written.push({ vault: group.vault, file, ids: head.map((e) => e.id) });
    entryCount += head.length;
    rest.forEach((chunk, n) => {
      const overflow = `_overflow-${group.key}-${n + 1}.md`;
      writeFileSync(
        join(root, "wiki", overflow),
        renderPage(`${group.key} (overflow ${n + 1})`, args.at, triggerLabel, chunk),
        "utf-8",
      );
      written.push({ vault: group.vault, file: overflow, ids: chunk.map((e) => e.id) });
      parked.push({ page: overflow, count: chunk.length });
      entryCount += chunk.length;
      args.disclose?.(
        `memory.compile.parked ${group.vault}:${overflow} :: page ${group.key} holds ${group.entries.length} ` +
          `entries (cap ${WIKI_MAX_ENTRIES_PER_PAGE}); ${chunk.length} parked to overflow, nothing dropped`,
      );
    });
  }
  const commitDeps = args.disclose === undefined ? {} : { disclose: args.disclose };
  for (const { kind, root, cursor } of perKind) {
    const mine = written
      .filter((w) => w.vault === kind)
      .sort((a, b) => (a.file < b.file ? -1 : 1));
    const pageMap: Record<string, string[]> = {};
    const entryMap: Record<string, string> = {};
    for (const w of mine) {
      pageMap[w.file] = w.ids;
      for (const id of w.ids) entryMap[id] = w.file;
    }
    writeFileSync(
      join(root, "index", "wiki-pages.json"),
      `${JSON.stringify({ version: 1, at: args.at, pages: pageMap, entries: entryMap }, null, 2)}\n`,
      "utf-8",
    );
    const line: VaultLogLine = {
      at: cursor,
      op: "compile",
      id: "wiki",
      vault: kind,
      detail:
        `triggers=[${triggers.join(",")}] pages=[${mine.map((w) => w.file).join(",")}] ` +
        `entries=${mine.reduce((n, w) => n + w.ids.length, 0)} excluded=${excluded.length} parked=${parked.length}`,
    };
    appendFileSync(join(root, "log", "transitions.jsonl"), `${JSON.stringify(line)}\n`, "utf-8");
    if (kind === "machine") commitVaultWrite(root, `memory: compile ${triggerLabel}`, commitDeps);
  }
  return {
    result: {
      compiled: true,
      triggers,
      pages: written.map((w) => `${w.vault}:${w.file}`).sort(),
      entries: entryCount,
      excluded,
      parked,
      standingSeat: false,
    },
    unconsumed,
  };
}

// ---------------------------------------------------------------- migration --

/** Detect the on-disk format version: version.json wins; otherwise
 * raw entries without scopeStamp mark the synthetic v0 shape; anything
 * else reads as the current v1. */
export function detectVaultFormatVersion(root: string): number {
  const stamped = readVaultVersion(root);
  if (stamped !== undefined) return stamped;
  const rawDir = join(root, "raw");
  if (!existsSync(rawDir)) return VAULT_VERSION;
  for (const file of readdirSync(rawDir)) {
    if (!file.endsWith(".json")) continue;
    try {
      const parsed = JSON.parse(readFileSync(join(rawDir, file), "utf-8")) as { scopeStamp?: unknown };
      if (parsed.scopeStamp === undefined) return 0;
    } catch {
      continue;
    }
  }
  return VAULT_VERSION;
}

export interface MigrationPlan {
  readonly currentVersion: number;
  readonly targetVersion: number;
  readonly diff: readonly string[];
}

/** Plan the migration (F11-DM-09): v1 knows one step (v0→v1); any other
 * target refuses (converters land with a second version — recorded scope:
 * this skeleton proves the dry-run → approval → apply mechanism). */
export function planMigration(paths: VaultPaths, vault: VaultKind, targetVersion: number): MigrationPlan {
  if (targetVersion !== VAULT_VERSION) {
    throw new Error(
      `MEMORY-MIGRATION-UNKNOWN-TARGET: no converter to v${targetVersion} (this build knows v${VAULT_VERSION})`,
    );
  }
  const root = resolveVaultRoot(paths, vault);
  const current = detectVaultFormatVersion(root);
  if (current > targetVersion) {
    throw new Error(`MEMORY-MIGRATION-DOWNGRADE-REFUSED: vault is v${current}, target v${targetVersion}`);
  }
  if (current === targetVersion) {
    return { currentVersion: current, targetVersion, diff: [`already v${targetVersion}: no-op`] };
  }
  const diff: string[] = [];
  const rawDir = join(root, "raw");
  if (existsSync(rawDir)) {
    for (const file of readdirSync(rawDir).sort()) {
      if (!file.endsWith(".json")) continue;
      const id = file.replace(/\.json$/, "");
      diff.push(`raw/${id}.json: +scopeStamp +status +stagedAt (v0→v1)`);
      diff.push(`index/${id}.json: +vault +sourceLink +scopeStamp +stagedAt +updatedAt (v0→v1)`);
    }
  }
  diff.push("+ index/version.json (v1)");
  return { currentVersion: current, targetVersion, diff };
}

/** Apply the migration behind the kernel approval gate
 * (migrationDryRun(diff, userApproved)): unapproved shows the diff and writes
 * nothing; approved converts v0 entries (defaultScopeStamp required) and
 * stamps the version with a transitions migrate line. */
export function applyMigration(
  paths: VaultPaths,
  vault: VaultKind,
  plan: MigrationPlan,
  userApproved: boolean,
  opts?: { defaultScopeStamp?: string; at?: string; disclose?: ((line: string) => void) | undefined },
): { applied: boolean } {
  const root = resolveVaultRoot(paths, vault);
  // FIX 2 (review round 1): the version gate runs at ENTRY — a stale/forged
  // plan against a future-version vault refuses BEFORE any file write. The
  // absent stamp reads as v1, so the legit v0 apply is unaffected.
  requireVaultVersion(root);
  const gate = migrationDryRun(plan.diff.join("\n"), userApproved);
  if (!gate.applied) return { applied: false };
  const at = opts?.at ?? new Date().toISOString();
  if (plan.currentVersion === plan.targetVersion) {
    ensureVaultVersion(root, at);
    return { applied: true };
  }
  const stamp = opts?.defaultScopeStamp;
  if (typeof stamp !== "string" || stamp.length === 0) {
    throw new Error("MEMORY-BAD-REQUEST: v0→v1 apply needs defaultScopeStamp");
  }
  const rawDir = join(root, "raw");
  let converted = 0;
  if (existsSync(rawDir)) {
    for (const file of readdirSync(rawDir).sort()) {
      if (!file.endsWith(".json")) continue;
      const id = file.replace(/\.json$/, "");
      let old: { content?: unknown; sourceLink?: unknown };
      try {
        old = JSON.parse(readFileSync(join(rawDir, file), "utf-8")) as { content?: unknown; sourceLink?: unknown };
      } catch {
        continue;
      }
      const content = typeof old.content === "string" ? old.content : "";
      const sourceLink = typeof old.sourceLink === "string" ? old.sourceLink : "";
      writeFileSync(
        join(rawDir, file),
        `${JSON.stringify({ id, content, sourceLink, scopeStamp: stamp, status: "staged", stagedAt: at }, null, 2)}\n`,
        "utf-8",
      );
      writeFileSync(
        join(root, "index", `${id}.json`),
        `${JSON.stringify({ id, vault, status: "staged", sourceLink, scopeStamp: stamp, stagedAt: at, updatedAt: at }, null, 2)}\n`,
        "utf-8",
      );
      converted += 1;
    }
  }
  ensureVaultLayout(root);
  ensureVaultVersion(root, at);
  const line: VaultLogLine = {
    at,
    op: "migrate",
    id: `v${plan.currentVersion}-to-v${plan.targetVersion}`,
    vault,
    detail: `${converted} entries converted (v0→v1)`,
  };
  appendFileSync(join(root, "log", "transitions.jsonl"), `${JSON.stringify(line)}\n`, "utf-8");
  if (vault === "machine") {
    const commitDeps = opts?.disclose === undefined ? {} : { disclose: opts.disclose };
    commitVaultWrite(root, `memory: migrate v${plan.currentVersion}-to-v${plan.targetVersion}`, commitDeps);
  }
  return { applied: true };
}

// ------------------------------------------------------------------- export --

export interface VaultExportPayload {
  readonly version: number;
  readonly exportedAt: string;
  readonly vault: VaultKind;
  readonly raw: ReadonlyArray<Record<string, unknown>>;
  readonly index: ReadonlyArray<Record<string, unknown>>;
  readonly log: ReadonlyArray<VaultLogLine>;
}

/** Explicit export (F11-DM-09 recovery surface): the full vault as one JSON
 * dump with provenance (source links) intact. USER-DIRECTED only (the tool
 * op enforces the F2-Q6 evidence); the target must be absolute. */
export function exportVault(
  paths: VaultPaths,
  vault: VaultKind,
  targetPath: string,
  opts?: { at?: string },
): { file: string; entries: number; version: number } {
  if (!isAbsolute(targetPath)) {
    throw new Error("MEMORY-BAD-REQUEST: export target must be an absolute path");
  }
  const root = resolveVaultRoot(paths, vault);
  const version = ensureVaultVersion(root, opts?.at ?? new Date().toISOString());
  const raw: Array<Record<string, unknown>> = [];
  const rawDir = join(root, "raw");
  if (existsSync(rawDir)) {
    for (const file of readdirSync(rawDir).sort()) {
      if (!file.endsWith(".json")) continue;
      try {
        raw.push(JSON.parse(readFileSync(join(rawDir, file), "utf-8")) as Record<string, unknown>);
      } catch {
        continue;
      }
    }
  }
  const index = listEntries(paths, vault).map((e) => ({ ...(e as unknown as Record<string, unknown>) }));
  const payload: VaultExportPayload = {
    version,
    exportedAt: opts?.at ?? new Date().toISOString(),
    vault,
    raw,
    index,
    log: readLog(root),
  };
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, `${JSON.stringify(payload, null, 2)}\n`, "utf-8");
  return { file: targetPath, entries: raw.length, version };
}
