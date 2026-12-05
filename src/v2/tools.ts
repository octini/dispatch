// Dispatch V2 host tools (OpenCode 2.3.0): the six callable tools under
// the `dispatch` namespace, backed by the existing kernels.
//
// Authority: dispatch-xym (production-gap audit: the port registered no
// host tools and its delegation registry had no live lifecycle).
// `ctx.tool.transform((editor) => { editor.add({ name, description, input,
// options, execute }) })` with `options: { namespace: "dispatch", codemode:
// false }` yields the effective id `dispatch_<name>`. `execute(input,
// context)` returns `{ content, output?, metadata? }`; context carries
// `sessionID` (the parent session for delegate), `agent`, `messageID`,
// `signal`, `progress`.
//
// Handlers return `{ content: JSON.stringify(...) }`; domain refusals are
// content, never throws. Pi-era src/ is untouched; the port is additive.

import {
  validateEnvelope,
  type DelegationEnvelope,
  type DelegationRegistry,
} from "./delegation.js";
import {
  issueApproval,
  normalizeResourcePath,
  type MemoryGrantRegistry,
} from "./task-registry.js";
import {
  authorizeMutation,
  type BeadOperationLedger,
  type MutationRequest,
} from "./beads.js";
import {
  decideTrigger,
  type CouncilRegistry,
} from "./review.js";
import path from "node:path";
import { normalizeAction } from "./authority-gate.js";
import { DISPATCH_SEATS, type SeatId } from "./seats.js";

/** Tool namespace: every registered tool executes as `dispatch_<name>`. */
export const DISPATCH_TOOL_NAMESPACE = "dispatch" as const;

export const DISPATCH_TOOL_NAMES = [
  "delegate",
  "status",
  "complete",
  "approve",
  "bead",
  "review",
] as const;

export type DispatchToolName = (typeof DISPATCH_TOOL_NAMES)[number];

/** Effective host tool id for a Dispatch tool name. */
export function dispatchToolId(name: DispatchToolName): string {
  return `${DISPATCH_TOOL_NAMESPACE}_${name}`;
}

/** Minimal structural tool context (no host import): the fields the
 * 2.3.0 `execute(input, context)` contract guarantees. */
export interface DispatchToolExecuteContext {
  readonly sessionID: string;
  readonly agent: string;
  readonly messageID?: string;
  readonly signal?: unknown;
  readonly progress?: unknown;
}

export interface DispatchToolResult {
  readonly content: string;
  readonly output?: unknown;
  readonly metadata?: Record<string, unknown>;
}

/** Minimal structural tool definition mirroring the host `editor.add`. */
export interface DispatchToolDefinition {
  readonly name: DispatchToolName;
  readonly description: string;
  /** JSON Schema for the tool input. */
  readonly input: Record<string, unknown>;
  readonly options: { readonly namespace: "dispatch"; readonly codemode: false };
  readonly execute: (
    input: Record<string, unknown>,
    context: DispatchToolExecuteContext,
  ) => DispatchToolResult | Promise<DispatchToolResult>;
}

/** Minimal structural editor: the `editor` in `transform((editor) => …)`. */
export interface DispatchToolEditor {
  add(def: DispatchToolDefinition): void | Promise<void>;
}

/** Kernels backing the tools. All optional so registration always yields
 * the full surface; handlers refuse (as content) when their kernel is
 * unbound. */
export interface DispatchToolServices {
  readonly delegation?: DelegationRegistry | undefined;
  readonly grants?: MemoryGrantRegistry | undefined;
  readonly beads?: BeadOperationLedger | undefined;
  readonly council?: CouncilRegistry | undefined;
}

/** Minimal structural after-hook event for tool results. */
export interface ToolExecuteAfterEvent {
  readonly tool: string;
  readonly input: Record<string, unknown>;
  readonly result: unknown;
  readonly sessionID?: string | undefined;
  readonly agent?: string | undefined;
}

/** Delegation token carried in the subagent prompt; the plugin's
 * before-hook parses it to enforce seat identity fail-closed. */
export const DELEGATION_TOKEN_PREFIX = "DISPATCH-DELEGATION";

const DELEGATION_TOKEN_RE = /DISPATCH-DELEGATION\s+([A-Za-z0-9_-]+)/;

/** Parse the delegation token from a subagent prompt; undefined when absent.
 * No-authority extractor (dispatch-aim): parsing never authorizes. The token
 * is a fast-fail pre-check input to `DelegationRegistry.authorizeSubagentLaunch`
 * (the single envelope gate), which re-validates the stored envelope, seat,
 * terminal state, and parent binding on every launch. */
export function parseDelegationToken(prompt: unknown): string | undefined {
  if (typeof prompt !== "string") return undefined;
  const match = DELEGATION_TOKEN_RE.exec(prompt);
  const token = match?.[1];
  return token === undefined || token.length === 0 ? undefined : token;
}

/** Prompt prefix the delegate tool returns for a fresh delegation: the
 * fail-closed delegation token plus one concise seat/role line — the
 * identity carrier on the subagent path (the host does not apply agent
 * config prompts there). The token stays first so `parseDelegationToken`
 * and the before-hook enforcement match unchanged. Role text reuses the
 * seat's configured role (seats.ts), never a duplicated prompt. */
export function delegationPromptPrefix(delegationId: string, seat?: SeatId): string {
  if (seat === undefined) return `${DELEGATION_TOKEN_PREFIX} ${delegationId}`;
  const role = DISPATCH_SEATS.find((s) => s.id === seat)?.role ?? seat;
  return `${DELEGATION_TOKEN_PREFIX} ${delegationId}\nSeat: ${seat} \u2014 ${role}`;
}

function result(payload: unknown): DispatchToolResult {
  return { content: JSON.stringify(payload) };
}

/** Caller authority: every mutating Dispatch tool is dispatcher-only.
 * A specialist (or absent/unknown) caller is refused as content — never
 * thrown — so a compromised child cannot self-mint approvals, mutate
 * Beads, or forge a council verdict. `status` stays read-only for all. */
function callerRefused(context: DispatchToolExecuteContext): DispatchToolResult | undefined {
  if (context.agent === "dispatcher") return undefined;
  return result({
    refused: true,
    reason: "DISPATCH-CALLER-DENIED",
    agent: typeof context.agent === "string" ? context.agent : typeof context.agent,
  });
}

function isSeatId(value: unknown): value is SeatId {
  return typeof value === "string" && DISPATCH_SEATS.some((s) => s.id === value);
}

function stringField(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  return typeof value === "string" ? value : "";
}

function stringArrayField(input: Record<string, unknown>, key: string): string[] {
  const value = input[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function delegationEnvelopeFromInput(input: Record<string, unknown>): DelegationEnvelope {
  return {
    delegationId: stringField(input, "delegationId"),
    lineageId: stringField(input, "lineageId"),
    taskId: stringField(input, "taskId"),
    seat: (isSeatId(input["seat"]) ? input["seat"] : "writer") as SeatId,
    issuedBy: input["issuedBy"] as DelegationEnvelope["issuedBy"],
    taskContent: stringField(input, "taskContent"),
    requirements: stringArrayField(input, "requirements"),
    prohibitions: stringArrayField(input, "prohibitions"),
    artifacts: stringArrayField(input, "artifacts"),
    omissions: stringArrayField(input, "omissions"),
    specRevision: stringField(input, "specRevision"),
    returnContract: stringField(input, "returnContract"),
    issuedAt: stringField(input, "issuedAt"),
  };
}

const ENVELOPE_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: [
    "delegationId",
    "lineageId",
    "taskId",
    "seat",
    "issuedBy",
    "taskContent",
    "requirements",
    "prohibitions",
    "artifacts",
    "specRevision",
    "returnContract",
    "issuedAt",
  ],
  properties: {
    delegationId: { type: "string" },
    lineageId: { type: "string" },
    taskId: { type: "string" },
    seat: { type: "string", enum: ["dispatcher", "writer", "seeker", "expert"] },
    issuedBy: { type: "string", const: "dispatcher" },
    taskContent: { type: "string" },
    requirements: { type: "array", items: { type: "string" } },
    prohibitions: { type: "array", items: { type: "string" } },
    artifacts: { type: "array", items: { type: "string" } },
    // dispatch-90x: optional with a [] default — the dispatcher model
    // omits it on the first call and a schema rejection stalls the run.
    // Absence already coerces to [] in delegationEnvelopeFromInput.
    omissions: { type: "array", items: { type: "string" }, default: [] },
    specRevision: { type: "string" },
    returnContract: { type: "string" },
    issuedAt: { type: "string" },
  },
};

function delegateTool(delegation: DelegationRegistry | undefined): DispatchToolDefinition {
  return {
    name: "delegate",
    description: "Delegate a task envelope to a Dispatch seat. Delegation is two-step: call dispatch_delegate FIRST; it returns promptPrefix. Start the child subagent prompt with that exact prefix verbatim; a subagent call without the delegation token is refused (DELEG-NO-IDENTITY).",
    input: ENVELOPE_SCHEMA,
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const envelope = delegationEnvelopeFromInput(input);
      const errors = validateEnvelope(envelope);
      if (errors.length > 0) {
        return result({ registered: false, reason: "DELEG-BAD-ENVELOPE", errors });
      }
      if (!isSeatId(input["seat"])) {
        return result({ registered: false, reason: "DELEG-BAD-SEAT" });
      }
      if (delegation === undefined) {
        return result({ registered: false, reason: "DELEG-UNBOUND" });
      }
      const stored = delegation.registerIntent(envelope, context.sessionID);
      if (!stored.registered) {
        return result({
          registered: false,
          reason: stored.reason,
          delegationId: envelope.delegationId,
        });
      }
      return result({
        registered: true,
        reason: stored.reason,
        delegationId: envelope.delegationId,
        promptPrefix: delegationPromptPrefix(envelope.delegationId, envelope.seat),
        seat: envelope.seat,
      });
    },
  };
}

function statusTool(delegation: DelegationRegistry | undefined): DispatchToolDefinition {
  return {
    name: "status",
    description: "Report a delegation intent: lifecycle state, linked child, and round count.",
    input: {
      type: "object",
      required: ["delegationId"],
      properties: { delegationId: { type: "string" } },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input) => {
      const delegationId = stringField(input, "delegationId");
      if (delegation === undefined) {
        return result({ found: false, reason: "DELEG-UNBOUND", delegationId });
      }
      const intent = delegation.getIntent(delegationId);
      if (intent === undefined) {
        return result({ found: false, reason: "DELEG-NO-RECORD", delegationId });
      }
      return result({
        found: true,
        delegationId: intent.delegationId,
        state: intent.state,
        seat: intent.seat,
        parentSessionID: intent.parentSessionID ?? null,
        childSessionID: intent.childSessionID ?? null,
        rounds: intent.rounds,
        // Advisory only: the last host-reported outcome, never a completion signal.
        outcome: intent.lastOutcome ?? null,
      });
    },
  };
}

/** Explicit dispatcher checkpoint: the only path that completes an
 * intent. Pending/active become completed; terminal and unknown ids
 * refuse. Never inferred from a host outcome. */
function completeTool(delegation: DelegationRegistry | undefined): DispatchToolDefinition {
  return {
    name: "complete",
    description: "Mark a delegation intent completed after the final report (dispatcher checkpoint).",
    input: {
      type: "object",
      required: ["delegationId"],
      properties: { delegationId: { type: "string" } },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const delegationId = stringField(input, "delegationId");
      if (delegationId.length === 0) {
        return result({ completed: false, reason: "DELEG-BAD-REQUEST", delegationId });
      }
      if (delegation === undefined) {
        return result({ completed: false, reason: "DELEG-UNBOUND", delegationId });
      }
      const done = delegation.completeIntent(delegationId);
      return result({ ...done, delegationId });
    },
  };
}

function approveTool(grants: MemoryGrantRegistry | undefined): DispatchToolDefinition {
  return {
    name: "approve",
    description: "Issue a single-use path-bound approval through the Dispatch grant registry. Resources must be ABSOLUTE paths (normalized); relative paths are refused — the gate exact-matches against the evaluating session's session location directory, so only absolute stored paths can ever match.",
    input: {
      type: "object",
      required: ["action", "resources"],
      properties: {
        action: { type: "string" },
        resources: { type: "array", items: { type: "string" } },
        issuedBy: { type: "string", enum: ["dispatcher", "user"] },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const action = stringField(input, "action");
      const resources = stringArrayField(input, "resources");
      if (action.length === 0 || !Array.isArray(input["resources"])) {
        return result({ approved: false, reason: "APPROVAL-BAD-REQUEST" });
      }
      if (grants === undefined) {
        return result({ approved: false, reason: "APPROVAL-UNBOUND" });
      }
      // Approvals are stored under the normalized action so one approval
      // covers the write/patch aliases the gate normalizes to edit.
      // Identity is forced: the caller is the dispatcher (checked above),
      // so input issuedBy is ignored, never trusted.
      // Revision round 3 (MEDIUM-3): stored resources must be absolute
      // (normalized). The dispatcher passes absolutes in every live approval
      // to date; a relative resource could never match the gate's resolved
      // absolute and would silently never authorize, so refuse with
      // instruction. The absolute path is the binding; the issuing session
      // is audit hygiene only.
      const normalized = resources.map((r) => normalizeResourcePath(String(r)));
      const relative = resources.find((r) => !path.isAbsolute(normalizeResourcePath(String(r))));
      if (relative !== undefined) {
        return result({
          approved: false,
          reason: "APPROVAL-RELATIVE-RESOURCE",
          hint: "resources must be absolute paths (e.g. /abs/project/file); the gate resolves host-relative edit paths against the evaluating session's session location directory and exact-matches, so relative stored paths never authorize. Re-issue with absolute paths.",
        });
      }
      const record = issueApproval(
        grants,
        normalizeAction(action),
        normalized,
        "dispatcher",
        undefined,
        context.sessionID,
      );
      return result({ approved: true, record });
    },
  };
}

const BEAD_MUTATIONS = ["create", "claim", "close", "update", "dep", "reopen"] as const;

function beadTool(beads: BeadOperationLedger | undefined): DispatchToolDefinition {
  return {
    name: "bead",
    description: "Authorize a typed Beads lifecycle mutation and begin the operation.",
    input: {
      type: "object",
      required: ["mutation", "tracker"],
      properties: {
        mutation: { type: "string", enum: [...BEAD_MUTATIONS] },
        seat: { type: "string", enum: ["dispatcher", "writer", "seeker", "expert"] },
        issueKind: {
          type: "string",
          enum: ["planning", "research", "decision", "proposed-implementation", "implementation"],
        },
        approvalHeld: { type: "boolean" },
        tracker: { type: "string", enum: ["reachable", "outage"] },
        operationId: { type: "string" },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const mutation = input["mutation"];
      const tracker = input["tracker"];
      if (
        typeof mutation !== "string" ||
        !(BEAD_MUTATIONS as readonly string[]).includes(mutation) ||
        (tracker !== "reachable" && tracker !== "outage")
      ) {
        return result({ allowed: false, reason: "BEADS-BAD-REQUEST" });
      }
      // Identity is forced: the caller is the dispatcher (checked above),
      // so input seat is ignored, never trusted.
      const seat = "dispatcher" as const;
      const request: MutationRequest = {
        mutation: mutation as MutationRequest["mutation"],
        seat,
        tracker,
        ...(typeof input["issueKind"] === "string"
          ? { issueKind: input["issueKind"] as NonNullable<MutationRequest["issueKind"]> }
          : {}),
        ...(typeof input["approvalHeld"] === "boolean" ? { approvalHeld: input["approvalHeld"] } : {}),
      };
      const verdict = authorizeMutation(request);
      if (!verdict.allowed) return result({ ...verdict });
      const operationId = input["operationId"];
      if (typeof operationId !== "string" || operationId.length === 0) {
        return result({ ...verdict, operation: { recorded: false, reason: "BEADS-NO-OPERATION-ID" } });
      }
      if (beads === undefined) {
        return result({ ...verdict, operation: { recorded: false, reason: "BEADS-LEDGER-UNBOUND" } });
      }
      const operation = beads.begin(operationId);
      return result({ ...verdict, operation: { operationId, ...operation } });
    },
  };
}

/** Structural run-shape check before `recordRun`: the kernel dereferences
 * `run.verdict.verdict`, so a malformed run would throw. Malformed input
 * refuses as content, never throws. */
function isCouncilRunRecord(value: unknown): value is Parameters<CouncilRegistry["recordRun"]>[0] {
  if (typeof value !== "object" || value === null) return false;
  const run = value as Record<string, unknown>;
  if (typeof run["caseId"] !== "string" || typeof run["artifactRevision"] !== "string") return false;
  const trigger = run["trigger"];
  if (trigger !== "designated" && trigger !== "on-demand" && trigger !== "routine") return false;
  const packet = run["packet"];
  if (typeof packet !== "object" || packet === null) return false;
  const returns = run["returns"];
  if (!Array.isArray(returns)) return false;
  // Exactly-3 at the tool boundary (dispatch-607B): the schema's
  // min/maxItems is host-dependent, so the shape check re-pins it and
  // the registry re-checks it — a 2-lens run refuses as BAD-REQUEST here.
  if (returns.length !== 3) return false;
  const verdict = run["verdict"];
  if (typeof verdict !== "object" || verdict === null) return false;
  const outcome = (verdict as Record<string, unknown>)["verdict"];
  if (outcome !== "pass" && outcome !== "block" && outcome !== "no-verdict") return false;
  return true;
}

/** LensFinding item shape for the findings arrays (dispatch-607B):
 * the description already promises {id, severity, text} — the schema now
 * pins it instead of a bare {type:"array"}. Host-enforced where the host
 * enforces schemas; the registry deliberately does NOT re-police finding
 * content at record time (RECORD-NEVER-JUDGE carries findings verbatim). */
const LENS_FINDING_SCHEMA: Record<string, unknown> = {
  type: "object",
  required: ["id", "severity", "text"],
  properties: {
    id: { type: "string" },
    severity: { type: "string", enum: ["info", "concern", "safety"] },
    text: { type: "string" },
  },
};

function reviewTool(council: CouncilRegistry | undefined): DispatchToolDefinition {
  return {
    name: "review",
    description:
      "Decide a council trigger and/or record a council run through the review kernel. " +
      "trigger: {designatedClass:boolean, onDemandRequested:boolean}. " +
      "run: {caseId:string, artifactRevision:string, trigger:designated/on-demand/routine, " +
      "packet:{caseId:string, artifactRevision:string, frozen:true, hasRawTranscript:false, truncated:boolean}, " +
      "returns:[{lens:risk/quality/structure, vote:pass/block/insufficient-evidence, " +
      "dissent?:string, findings:[{id:string, severity:info/concern/safety, text:string}]}], " +
      "verdict:{verdict:pass/block/no-verdict, reason:string, dissent?:string, findings:[...]}} " +
      "(recordedBy is forced to dispatcher; omit it). Empty calls refuse COUNCIL-BAD-REQUEST.",
    input: {
      type: "object",
      properties: {
        trigger: {
          type: "object",
          required: ["designatedClass", "onDemandRequested"],
          properties: {
            designatedClass: { type: "boolean" },
            onDemandRequested: { type: "boolean" },
          },
        },
        run: {
          type: "object",
          required: ["caseId", "artifactRevision", "trigger", "packet", "returns", "verdict"],
          properties: {
            caseId: { type: "string" },
            artifactRevision: { type: "string" },
            trigger: { type: "string", enum: ["designated", "on-demand", "routine"] },
            packet: {
              type: "object",
              required: ["caseId", "artifactRevision", "frozen", "hasRawTranscript", "truncated"],
              properties: {
                caseId: { type: "string" },
                artifactRevision: { type: "string" },
                frozen: { type: "boolean", enum: [true] },
                hasRawTranscript: { type: "boolean", enum: [false] },
                truncated: { type: "boolean" },
              },
            },
            returns: {
              type: "array",
              minItems: 3,
              maxItems: 3,
              items: {
                type: "object",
                required: ["lens", "vote", "findings"],
                properties: {
                  lens: { type: "string", enum: ["risk", "quality", "structure"] },
                  vote: { type: "string", enum: ["pass", "block", "insufficient-evidence"] },
                  dissent: { type: "string" },
                  findings: { type: "array", items: LENS_FINDING_SCHEMA },
                },
              },
            },
            verdict: {
              type: "object",
              required: ["verdict", "reason"],
              properties: {
                verdict: { type: "string", enum: ["pass", "block", "no-verdict"] },
                reason: { type: "string" },
                dissent: { type: "string" },
                findings: { type: "array", items: LENS_FINDING_SCHEMA },
              },
            },
          },
        },
      },
    },
    options: { namespace: "dispatch", codemode: false },
    execute: (input, context) => {
      const denied = callerRefused(context);
      if (denied !== undefined) return denied;
      const trigger = input["trigger"] as
        | { designatedClass?: unknown; onDemandRequested?: unknown }
        | undefined;
      const run = input["run"];
      if (trigger === undefined && run === undefined) {
        return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
      }
      const payload: Record<string, unknown> = {};
      if (trigger !== undefined) {
        if (typeof trigger.designatedClass !== "boolean" || typeof trigger.onDemandRequested !== "boolean") {
          return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
        }
        payload["trigger"] = decideTrigger({
          designatedClass: trigger.designatedClass,
          onDemandRequested: trigger.onDemandRequested,
        });
      }
      if (run !== undefined) {
        if (!isCouncilRunRecord(run)) {
          return result({ convene: false, reason: "COUNCIL-BAD-REQUEST" });
        }
        if (council === undefined) {
          payload["recorded"] = { recorded: false, reason: "COUNCIL-UNBOUND" };
        } else {
          // Identity is forced: the caller is the dispatcher (checked
          // above), so the run is recorded as dispatcher whatever the
          // input claims.
          payload["recorded"] = council.recordRun({ ...run, recordedBy: "dispatcher" });
        }
      }
      return result(payload);
    },
  };
}

/** Register the six Dispatch tools on a host editor. Returns the effective
 * host ids (`dispatch_<name>`) in registration order. */
export function registerDispatchTools(
  editor: DispatchToolEditor,
  services?: DispatchToolServices,
): string[] {
  const defs: DispatchToolDefinition[] = [
    delegateTool(services?.delegation),
    statusTool(services?.delegation),
    completeTool(services?.delegation),
    approveTool(services?.grants),
    beadTool(services?.beads),
    reviewTool(services?.council),
  ];
  for (const def of defs) {
    editor.add(def);
  }
  return defs.map((def) => dispatchToolId(def.name));
}
