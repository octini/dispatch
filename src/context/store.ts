// F12 archive store (F12-WC-02/05/09; F11 boundary).
//
// taskArchive's key fn wired to a real file store: one JSON file per task
// id under a runtime-resolved root (resolveArchiveRoot — cwd-anchored,
// never pinned; the archive location is a downstream shape, not a spec
// value). Entries: {title, timestamp(host clock), body, sources}.
// Archives are RECALL-ONLY sources: this module holds NO promotion path —
// durable promotion happens ONLY through F11 staged admission or user direct
// writes (gateArchivePromotion refuses "automatic"; F12-WC-04). Retention:
// no auto-deletion EVER; purge is explicit USER-ONLY (purgeArchives,
// F12-WC-09) — the store deletes only under that disposition.
//
// Path-(a) pin (PIN-RECORD SCHED-05 user word 2026-09-28: disable-historian
// + native compaction): the bridge applies ONLY the pin — Magic writes are
// confined to this own store (ownership confinement per the path-(a) bar),
// never the working set or transcript; the historian stays disabled by
// never starting one here; native compaction stays host-owned (this module
// never summarizes). PATH_A_DISCLOSURE records the application. No
// unilateral config writes beyond the pin — nothing here touches host or
// Magic configuration.
//
// Per-seat surfaces (F12-WC-05, mirroring F10): Seeker full; Writer
// task-scoped (keyed by task id, follows the TASK ID across F5 rollover and
// reuse, WC-05); Dispatcher/Expert LIST-ONLY (titles + timestamps + BOUNDED
// snippets per the F10-Q10 discipline — DEFAULT_SNIPPET_BOUND, single
// source in the adapter). Zero sidecars in non-interactive invocations
// (F12-WC-06): archive writes from headless children are refused —
// isHeadlessWrite defaults to the DISPATCH_HEADLESS env signal; tests inject.
//
// F2-PE-13 mapping: capability=ctx_archive_read/ctx_archive_write,
// operation=read/append, arguments={taskId[, title, body, sources]},
// resolved-targets=the task archive file under the root (traversal-escaped
// task ids refuse; reads/writes never escape the root).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { DEFAULT_SNIPPET_BOUND } from "../adapter/donsetch-adapter.js";
import { archiveScope, gateArchivePromotion, purgeArchives, taskArchive } from "./working.js";

export function isArchiveTool(tool: string): boolean {
  return tool === "ctx_archive_read" || tool === "ctx_archive_write";
}

/** F2-PE-13 operation mapping for the gate (unknown tools read "call" and
 * the gate parks them). */
export function archiveOperationFor(tool: string): "read" | "append" | "call" {
  if (tool === "ctx_archive_read") return "read";
  if (tool === "ctx_archive_write") return "append";
  return "call";
}

/** Path-(a) application disclosure (PIN-RECORD SCHED-05 user word
 * 2026-09-28): recorded wherever the store applies the pin. */
export const PATH_A_DISCLOSURE =
  "path-(a) applied per the SCHED-05 user word 2026-09-28 (disable-historian + native compaction): archives confined to this own store, never the working set or transcript; no historian started here; compaction host-owned; no config writes beyond the pin" as const;

/** Archive location: runtime-resolved under the session cwd (never pinned —
 * the location is a downstream shape, not a spec value). */
export function resolveArchiveRoot(cwd: string): string {
  return join(cwd, ".dispatch", "archive");
}

export interface ArchiveEntry {
  title: string;
  timestamp: string;
  body: string;
  sources: string[];
}

export interface ArchiveStore {
  root: string;
  disclosure: string;
}

const TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function checkTaskId(taskId: unknown): string {
  if (typeof taskId !== "string" || !TASK_ID_PATTERN.test(taskId)) {
    throw new Error("archive refused: taskId must be a bounded token (letters/digits/._-, up to 128 chars, no traversal)");
  }
  return taskId;
}

function fileFor(root: string, taskId: string): string {
  return join(root, `${checkTaskId(taskId)}.json`);
}

function loadEntries(file: string): ArchiveEntry[] {
  if (!existsSync(file)) return [];
  try {
    const raw = JSON.parse(readFileSync(file, "utf8") ?? "null") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (e): e is ArchiveEntry =>
        typeof e === "object" &&
        e !== null &&
        typeof (e as ArchiveEntry).title === "string" &&
        typeof (e as ArchiveEntry).timestamp === "string" &&
        typeof (e as ArchiveEntry).body === "string" &&
        Array.isArray((e as ArchiveEntry).sources),
    );
  } catch {
    return [];
  }
}

/** Append one entry to a task's archive (atomic pass: bound breach discards
 * cleanly — oversize bodies refuse, nothing partial persists; F12-WC-02). */
export function appendArchive(
  store: ArchiveStore,
  taskId: string,
  entry: { title: string; body: string; sources: string[] },
  now: () => string,
): { appended: boolean; key: string } {
  const key = taskArchive(taskId).key;
  if (entry.title.trim().length === 0 || entry.title.length > 256) {
    throw new Error("archive refused: title must be non-empty up to 256 chars (atomic pass — nothing partial persists)");
  }
  if (entry.body.trim().length === 0 || entry.body.length > 32000) {
    throw new Error("archive refused: body must be non-empty up to 32000 chars (atomic pass — bound breach discards cleanly, parks for retry)");
  }
  const file = fileFor(store.root, taskId);
  mkdirSync(store.root, { recursive: true });
  const entries = loadEntries(file);
  entries.push({ title: entry.title, timestamp: now(), body: entry.body, sources: [...entry.sources] });
  writeFileSync(file, JSON.stringify(entries, null, 2), "utf8");
  return { appended: true, key };
}

/** Read a task's archive through a seat surface (F12-WC-05): seeker-full,
// writer-task-scoped, dispatcher/expert list-only (titles + timestamps +
// bounded snippets). Recall-only: promotion rides F11 admission or the user
// (gateArchivePromotion never "automatic"). */
export function readArchive(
  store: ArchiveStore,
  taskId: string,
  seat: "seeker" | "writer" | "dispatcher" | "expert",
): { scope: string; entries: ArchiveEntry[]; projected: boolean; disclosure: string } {
  const scope = archiveScope(seat);
  const key = taskArchive(taskId).key;
  const entries = loadEntries(fileFor(store.root, taskId));
  gateArchivePromotion("user-direct");
  if (scope === "list-only") {
    const projected = entries.map((e) => ({
      title: e.title,
      timestamp: e.timestamp,
      body: e.body.slice(0, DEFAULT_SNIPPET_BOUND),
      sources: [...e.sources],
    }));
    return {
      scope,
      entries: projected,
      projected: true,
      disclosure: `list-only surface with disclosed snippet bound ${DEFAULT_SNIPPET_BOUND} (F10-Q10); recall-only sources, never promoted (F12-WC-04); key=${key}`,
    };
  }
  return {
    scope,
    entries: entries.map((e) => ({ ...e, sources: [...e.sources] })),
    projected: false,
    disclosure: `recall-only sources, never promoted without F11 admission or a user direct write (F12-WC-04); key=${key}`,
  };
}

/** User-only purge wiring (F12-WC-09): non-user dispositions refuse here. */
export function purgeTaskArchive(store: ArchiveStore, taskId: string, userDirected: boolean): { purged: boolean } {
  void store;
  void taskId;
  return purgeArchives({ userDirected });
}

/** Create (or open) the file store at root. Discloses the path-(a) pin. */
export function createArchiveStore(root: string): ArchiveStore {
  mkdirSync(root, { recursive: true });
  return { root, disclosure: PATH_A_DISCLOSURE };
}

/** List archived task ids present in the store (recall aid, not promotion). */
export function listArchives(store: ArchiveStore): string[] {
  try {
    return readdirSync(store.root)
      .filter((n) => n.endsWith(".json"))
      .map((n) => n.slice(0, -".json".length))
      .sort();
  } catch {
    return [];
  }
}

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

const ARCHIVE_BODY_BOUND = 8000 as const;

function bound(text: string): string {
  return text.length > ARCHIVE_BODY_BOUND ? `${text.slice(0, ARCHIVE_BODY_BOUND)}…[truncated]` : text;
}

/** Headless signal (F12-WC-06 zero-sidecar rule): headless children never
 * write archive sidecars — the delegation-envelope evidence return is the
 * sole channel. Default reads DISPATCH_HEADLESS; tests inject. */
export type HeadlessProbe = () => boolean;

const defaultHeadlessProbe: HeadlessProbe = () => process.env["DISPATCH_HEADLESS"] === "1";

/** Build the two archive tools over a cwd-scoped store provider. */
export function buildArchiveTools(
  provide: (cwd: string) => ArchiveStore,
  deps?: { now?: () => string; headless?: HeadlessProbe },
): ToolDefinition[] {
  const now = deps?.now ?? (() => new Date().toISOString());
  const headless = deps?.headless ?? defaultHeadlessProbe;
  return [
    {
      name: "ctx_archive_read",
      label: "Archive read",
      description: "Read a task's session archive through the seat surface (Seeker full; Writer task-scoped; Dispatcher/Expert list-only bounded snippets). Recall-only sources, never promoted. Seat-config grants apply.",
      parameters: Type.Object({
        taskId: Type.String(),
      }),
      annotations: { readOnlyHint: true },
      execute: (_toolCallId, params, _signal, _onUpdate, ctx) => {
        const p = ((params ?? {}) as Record<string, unknown>);
        let taskId: string;
        try {
          taskId = checkTaskId(p["taskId"]);
        } catch (err) {
          return Promise.resolve(textResult(`refused: ${err instanceof Error ? err.message : "invalid taskId"}`));
        }
        const c = ctx as { cwd: string; seat?: string };
        const seat = (typeof c.seat === "string" ? c.seat : "dispatcher") as "seeker" | "writer" | "dispatcher" | "expert";
        let out: ReturnType<typeof readArchive>;
        try {
          out = readArchive(provide(c.cwd), taskId, seat);
        } catch (err) {
          return Promise.resolve(textResult(`refused (fail-closed): ${err instanceof Error ? err.message : "archive read failed"}`));
        }
        if (out.entries.length === 0) return Promise.resolve(textResult(`archive: no entries for task ${taskId} (${out.scope})`));
        const lines = out.entries.map((e) => `- ${e.title} @${e.timestamp}: ${e.body.slice(0, 500)}${e.sources.length > 0 ? ` [sources: ${e.sources.join(", ")}]` : ""}`);
        return Promise.resolve(textResult(`archive: ${out.entries.length} entr(ies) for task ${taskId} (${out.scope}${out.projected ? ", projected" : ""})\n${bound(lines.join("\n"))}\n${out.disclosure}`));
      },
    },
    {
      name: "ctx_archive_write",
      label: "Archive write",
      description: "Append one entry to a task's session archive (atomic pass; recall-only, never promoted without F11 admission). Headless writes refused (zero-sidecar rule). Expert read-only: no write grant.",
      parameters: Type.Object({
        taskId: Type.String(),
        title: Type.String(),
        body: Type.String(),
        sources: Type.Optional(Type.Array(Type.String())),
      }),
      execute: (_toolCallId, params, _signal, _onUpdate, ctx) => {
        if (headless()) {
          return Promise.resolve(
            textResult("refused: zero sidecars in non-interactive invocations (F12-WC-06) — headless work returns via the delegation-envelope evidence return, the declared sole channel"),
          );
        }
        const p = ((params ?? {}) as Record<string, unknown>);
        const sources = Array.isArray(p["sources"]) && p["sources"].every((s) => typeof s === "string") ? (p["sources"] as string[]) : [];
        const c = ctx as { cwd: string };
        try {
          const store = provide(c.cwd);
          const title = typeof p["title"] === "string" ? p["title"] : "";
          const body = typeof p["body"] === "string" ? p["body"] : "";
          const { key } = appendArchive(store, checkTaskId(p["taskId"]), { title, body, sources }, now);
          return Promise.resolve(textResult(`archive: appended under ${key} (${store.disclosure})`));
        } catch (err) {
          return Promise.resolve(textResult(`refused: ${err instanceof Error ? err.message : "archive write failed"}`));
        }
      },
    },
  ];
}
