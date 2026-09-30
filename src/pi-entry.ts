// Dispatch Pi 0.99 host entry — ExtensionAPI registration bridge.
//
// Pi >=0.99 calls the default export with ExtensionAPI; the extension registers
// capabilities via pi.on()/pi.registerTool(). The pre-0.99 shape (a factory
// returning a {name, hooks} object, kept in index.ts for the Slice-1 suite)
// registers nothing under this host, so a session shows zero Dispatch presence.
// Enforcement delegates to PermissionGate; this file only translates host
// events into gate calls. It starts no processes, sockets, watchers, or timers.
import type {
  ExtensionAPI,
  ExtensionContext,
  ToolCallEvent,
  ToolResultEvent,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import type { PolicyConfig } from "./config.js";
import { PermissionGate } from "./permission-gate.js";

/** Bridge policy: the gate's built-in deny floor applies; no scoped exceptions. */
const PI_BRIDGE_POLICY: PolicyConfig = {
  revision: "pi-0.99-bridge",
  protectedPaths: [],
  scopedExceptions: [],
};

/**
 * Pi has no seat identity; every host tool call executes, so it is audited as
 * the writer seat. The deny floor is seat-independent; the seat only labels
 * audit entries and (unused here) tool narrowing.
 */
const PI_SEAT = "writer" as const;

/** Lazily attached on session_start; every handler fails closed without it. */
let gate: PermissionGate | undefined;

function attachedGate(): PermissionGate {
  if (gate === undefined) {
    throw new Error("dispatch refused (fail-closed): gate not attached — session_start did not run");
  }
  return gate;
}

function onSessionStart(): void {
  gate = new PermissionGate(PI_BRIDGE_POLICY);
}

function onToolCall(event: ToolCallEvent, ctx: ExtensionContext): { block: boolean; reason: string } | undefined {
  const decision = attachedGate().decide({
    seat: PI_SEAT,
    tool: event.toolName,
    operation: "call",
    args: { ...(event.input as unknown as Record<string, unknown>) },
    cwd: ctx.cwd,
    taskId: event.toolCallId,
    scopePaths: [],
  });
  if (decision.outcome === "allow") return undefined;
  return { block: true, reason: `${decision.outcome}: ${decision.reason}` };
}

function onToolResult(event: ToolResultEvent): void {
  attachedGate().logResult(
    event.toolCallId,
    PI_SEAT,
    event.toolName,
    event.isError ? "deny-and-log" : "allow",
    `pi tool_result isError=${String(event.isError)}`,
  );
}

/** Pi 0.99 extension factory. Registers hooks + a status probe; starts nothing. */
export default function registerDispatchExtension(pi: ExtensionAPI): void {
  pi.on("session_start", onSessionStart);
  pi.on("tool_call", onToolCall);
  pi.on("tool_result", onToolResult);
  pi.registerTool({
    name: "dispatch_status",
    label: "Dispatch status",
    description: "Report whether the Dispatch permission gate is attached to this session.",
    parameters: Type.Object({}),
    annotations: { readOnlyHint: true },
    execute: (_toolCallId, _params, _signal, _onUpdate, _ctx) => {
      const attached = gate !== undefined;
      return Promise.resolve({
        content: [{ type: "text", text: attached ? "dispatch gate attached" : "dispatch gate NOT attached" }],
        details: undefined,
      });
    },
  });
}
