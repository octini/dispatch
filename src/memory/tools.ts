// Live Pi memory tools (F11-DM-10/DM-02; F12-WC-05 archive reads).
//
// memory_recall / memory_read registered on the host behind the F2 gate.
// Backend = the file-index recall floor (RECALL_BACKEND_SELECTION): vault
// raw/*.md entries searched by substring, every hit carrying its stored
// source links alongside the content at use time (F11-DM-10). No implicit
// promotion: these tools READ ONLY — durable promotion happens ONLY through
// F11 staged admission or user direct writes (F12-WC-04/F11-DM-08); this
// module holds no promotion path.
//
// F2-PE-13 mapping: capability=memory_recall/memory_read,
// operation=recall/read, arguments={query|id}, resolved-targets=the vault
// file paths the provider searched (reported in the result, never trusted
// from the caller).
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { RECALL_BACKEND_SELECTION, searchRecall, type MemoryEntry } from "./recall.js";

export function isMemoryTool(tool: string): boolean {
  return tool === "memory_recall" || tool === "memory_read";
}

/** F2-PE-13 operation mapping for the gate (unknown tools read "call" and
 * the gate parks them). */
export function memoryOperationFor(tool: string): "recall" | "read" | "call" {
  if (tool === "memory_recall") return "recall";
  if (tool === "memory_read") return "read";
  return "call";
}

/** Bounded tool-result surface: recall bodies stay usable without flooding context. */
export const MEMORY_OUTPUT_BOUND = 8000 as const;

function bound(text: string): string {
  return text.length > MEMORY_OUTPUT_BOUND ? `${text.slice(0, MEMORY_OUTPUT_BOUND)}…[truncated]` : text;
}

function textResult(text: string): { content: Array<{ type: "text"; text: string }>; details: undefined } {
  return { content: [{ type: "text", text }], details: undefined };
}

/** Entry provider: pi-entry wires a cwd-scoped file-index load; tests inject fakes. */
export type EntryProvider = (cwd: string) => MemoryEntry[];

/** Build the two live memory tools over a cwd-scoped entry provider. */
export function buildMemoryTools(provide: EntryProvider): ToolDefinition[] {
  return [
    {
      name: "memory_recall",
      label: "Memory recall",
      description: "Recall durable memory by query over the file-index floor (vault raw/*.md; every hit carries its source links, F11-DM-10). Read-only; no promotion path. Seat-config grants apply.",
      parameters: Type.Object({
        query: Type.String(),
      }),
      annotations: { readOnlyHint: true },
      execute: (toolCallId, params, _signal, _onUpdate, ctx) => {
        void toolCallId;
        const p = ((params ?? {}) as Record<string, unknown>);
        const query = typeof p["query"] === "string" ? p["query"] : "";
        if (query.trim().length === 0 || query.length > 512) {
          return Promise.resolve(textResult("refused: memory_recall query must be a non-empty string up to 512 chars"));
        }
        const c = ctx as { cwd: string };
        let entries: MemoryEntry[];
        try {
          entries = provide(c.cwd);
        } catch (err) {
          return Promise.resolve(textResult(`refused (fail-closed): recall provider failed: ${err instanceof Error ? err.message : "unknown"}`));
        }
        const hits = searchRecall(entries, query);
        if (hits.length === 0) {
          return Promise.resolve(
            textResult(`recall: no hits for ${JSON.stringify(query.slice(0, 80))} over ${entries.length} file-index entries (${RECALL_SELECTION_LINE})`),
          );
        }
        const lines = hits.map((h) => `- ${h.id}: ${h.content.slice(0, 500)}${h.sources.length > 0 ? ` [sources: ${h.sources.join(", ")}]` : " [no stored sources]"}`);
        return Promise.resolve(textResult(`recall: ${hits.length} sourced hit(s) over ${entries.length} file-index entries (${RECALL_SELECTION_LINE})\n${bound(lines.join("\n"))}`));
      },
    },
    {
      name: "memory_read",
      label: "Memory read",
      description: "Read one durable-memory entry by id over the file-index floor (content + stored source links, F11-DM-10). Read-only; no promotion path. Seat-config grants apply.",
      parameters: Type.Object({
        id: Type.String(),
      }),
      annotations: { readOnlyHint: true },
      execute: (toolCallId, params, _signal, _onUpdate, ctx) => {
        void toolCallId;
        const p = ((params ?? {}) as Record<string, unknown>);
        const id = typeof p["id"] === "string" ? p["id"] : "";
        if (id.trim().length === 0 || id.length > 256 || id.includes("..") || id.startsWith("/")) {
          return Promise.resolve(textResult("refused: memory_read id must be a relative entry name without traversal"));
        }
        const c = ctx as { cwd: string };
        let entries: MemoryEntry[];
        try {
          entries = provide(c.cwd);
        } catch (err) {
          return Promise.resolve(textResult(`refused (fail-closed): recall provider failed: ${err instanceof Error ? err.message : "unknown"}`));
        }
        const found = entries.find((e) => e.id === id);
        if (found === undefined) {
          return Promise.resolve(textResult(`recall: no entry ${JSON.stringify(id.slice(0, 80))} in ${entries.length} file-index entries`));
        }
        const sources = found.sources.length > 0 ? found.sources.join(", ") : "(no stored sources)";
        return Promise.resolve(textResult(`recall: ${found.id}\n${bound(found.content)}\n[sources: ${sources}]`));
      },
    },
  ];
}

const RECALL_SELECTION_LINE = RECALL_BACKEND_SELECTION;
