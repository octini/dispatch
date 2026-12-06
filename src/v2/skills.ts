// Phase-3 scaffold: the skills layer (F8 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: skills) +
// docs/features/prose-skills.md F8-PS-01 … F8-PS-13 +
// docs/DECISIONS.md F8 digest. G8–G12 are the exit obligation; Pi-era src/
// is untouched.
//
// Pure in-memory kernel over injected records: this module performs no I/O,
// fetches no license, loads no file, and never invents skill bodies. Only
// roster NAMES live here (F8-PS-01); bodies stay on the disclosed exposure
// budget behind on-demand loads. Order is load-bearing throughout: license
// gate, then seat filter, then budget check, then trim in priority order.

import type { SeatId } from "./seats.js";
import { classifyAttribution, looksLikeClaim, splitSentences } from "./claims-detector.js";

// ------------------------------------------------------- ROSTER (F8-PS-01) --

// V1 seat skill roster table — NAMES only, no procedural bodies (F8-PS-01).
export const DISPATCHER_SKILLS = [
  "grilling",
  "to-tickets",
  "to-questionnaire",
  "wayfinder",
  "verification-planning",
] as const;

export const WRITER_SKILLS = [
  "tdd",
  "diagnosing-bugs",
  "receiving-code-review",
  "api-and-interface-design",
  "security-and-hardening",
  "code-simplification",
  "finishing-a-development-branch",
  "bmad-build-auto",
] as const;

export const SEEKER_SKILLS = ["source-grounding", "deep-recon", "web-retrieval"] as const;

export const EXPERT_SKILLS = ["code-review", "doubt-driven-development"] as const;

/** Any seat may load this skill (F8-PS-01). */
export const ANY_SEAT_SKILLS = ["verify-before-claim"] as const;

/** Human-only steps: never loads for a seat (F8-PS-01). */
export const HUMAN_ONLY_STEPS = ["wizard"] as const;

export type RosterSeat = SeatId | "any" | "human-only";

export function rosterFor(seat: SeatId): readonly string[] {
  if (seat === "dispatcher") return DISPATCHER_SKILLS;
  if (seat === "writer") return WRITER_SKILLS;
  if (seat === "seeker") return SEEKER_SKILLS;
  return EXPERT_SKILLS;
}

/** Every roster name, reserved against user-skill collisions (F8-PS-07). */
export const RESERVED_ROSTER_NAMES: readonly string[] = [
  ...DISPATCHER_SKILLS,
  ...WRITER_SKILLS,
  ...SEEKER_SKILLS,
  ...EXPERT_SKILLS,
  ...ANY_SEAT_SKILLS,
  ...HUMAN_ONLY_STEPS,
];

/** Name-equivalence record: deep-recon is CANONICAL; "bmad-deep-recon" is
 * the source-family label for the same skill — one skill, not two. */
export function canonicalSkillName(name: string): string {
  if (name === "bmad-deep-recon") return "deep-recon";
  return name;
}

// ------------------------------------------------- LICENSE GATE (F8-PS-01) --

// The mattpocock family ships ONLY on a passed F6Q4 fetch; otherwise each
// item ships rewritten from scratch as an idea-level adaptation with no
// copied text. Rewrites KEEP roster seats and required designations: the
// designation binds the WORKFLOW, not the source text.
export const LICENSE_GATED_FAMILY = [
  "grilling",
  "wizard",
  "to-tickets",
  "wayfinder",
  "to-questionnaire",
  "verification-planning",
] as const;

/** Unconditional named verified exceptions (F8-PS-01). */
export const LICENSE_EXCEPTIONS = [
  "obra/superpowers",
  "addyosmani/agent-skills@0.6.8",
] as const;

export type LicenseVerdict = "pass" | "fail" | "pending";

export interface AdmissionDecision {
  readonly admitted: boolean;
  /** "original" ships the sourced text; "rewrite" ships from scratch. */
  readonly mode: "original" | "rewrite" | "exception";
  readonly disclosure: string;
}

export function admitRosterSkill(skill: string, verdict: LicenseVerdict): AdmissionDecision {
  const name = canonicalSkillName(skill);
  if (!(LICENSE_GATED_FAMILY as readonly string[]).includes(name)) {
    return { admitted: true, mode: "original", disclosure: `${name} admitted: outside the license-gated family (F8-PS-01)` };
  }
  if (verdict === "pass") {
    return { admitted: true, mode: "original", disclosure: `${name} ships with the F6Q4 license verdict recorded (F8-PS-01)` };
  }
  return {
    admitted: true,
    mode: "rewrite",
    disclosure: `${name} ships ONLY as a rewrite from scratch with no copied text: F6Q4 fetch ${verdict} (F8-PS-01)`,
  };
}

// ------------------------------------------- BUDGETS (F8-PS-02 / F8-PS-09) --

// Lean prompt budget: <=500-token per-agent-prompt target, 1000 hard cap on
// the PROMPT CORE ONLY (seat instructions + thin always-on layer + F12
// three-item re-injection set). Skill bodies sit on the separate DISCLOSED
// EXPOSURE BUDGET where the F8-Q9 trim order applies.
//
// AUTHORITATIVE SOURCE (dispatch-3yd): this pair is the single literal home
// of the 500/1000 prompt-core cap. The assembly copy in src/prompt.ts
// (PROMPT_CORE_TARGET / PROMPT_CORE_HARD_CAP) derives from these — never the
// reverse — so the two count sites cannot drift.
export const PROMPT_TARGET_TOKENS = 500 as const;
export const PROMPT_HARD_CAP_TOKENS = 1000 as const;

export type BudgetStatus = "within-target" | "over-target" | "refused";

export function checkPromptCoreBudget(tokens: number): { status: BudgetStatus; disclosure: string | null } {
  if (tokens > PROMPT_HARD_CAP_TOKENS) {
    return {
      status: "refused",
      disclosure: `build refused: prompt core ${tokens} tokens exceeds the ${PROMPT_HARD_CAP_TOKENS} hard cap; over-cap cores never assemble (F8-PS-02)`,
    };
  }
  if (tokens > PROMPT_TARGET_TOKENS) {
    return {
      status: "over-target",
      disclosure: `prompt core ${tokens} tokens exceeds the ${PROMPT_TARGET_TOKENS}-token target, inside the hard cap (F8-PS-02)`,
    };
  }
  return { status: "within-target", disclosure: null };
}

/** Build-schema enforcement: over-cap prompt cores never assemble. */
export function assertPromptCoreBudget(tokens: number): void {
  const checked = checkPromptCoreBudget(tokens);
  if (checked.status === "refused") throw new Error(checked.disclosure as string);
}

// ------------------------------------ BREACH + REQUIRED (F8-PS-03 / F8-PS-04) --

export type TrimmableKind = "non-required-body" | "optional-evidence" | "required-body";

export interface TrimmableItem {
  readonly id: string;
  readonly kind: TrimmableKind;
  readonly tokens: number;
}

export interface TrimResult {
  readonly kept: readonly TrimmableItem[];
  /** Trimmed in priority order: NON-required bodies first, evidence second. */
  readonly trimmed: readonly TrimmableItem[];
  readonly disclosure: string;
}

/** Runtime trim-and-disclose in priority order. Required-workflow bodies are
 * EXEMPT from trim ("never drops a required one" wins). Never silent. */
export function trimToCap(coreTokens: number, items: readonly TrimmableItem[]): TrimResult {
  const required = items.filter((i) => i.kind === "required-body");
  const ordered: TrimmableItem[] = [
    ...items.filter((i) => i.kind === "non-required-body"),
    ...items.filter((i) => i.kind === "optional-evidence"),
  ];
  let total = coreTokens + required.reduce((n, i) => n + i.tokens, 0) + ordered.reduce((n, i) => n + i.tokens, 0);
  const trimmed: TrimmableItem[] = [];
  for (const item of ordered) {
    if (total <= PROMPT_HARD_CAP_TOKENS) break;
    total -= item.tokens;
    trimmed.push(item);
  }
  const kept = [...required, ...ordered.filter((i) => !trimmed.includes(i))];
  const names = trimmed.map((i) => i.id).join(", ") || "none";
  return {
    kept,
    trimmed,
    disclosure: `trim-and-disclose in priority order (non-required bodies first, then optional evidence; required exempt): trimmed [${names}] (F8-PS-03)`,
  };
}

/** Post-trim outcome: escalate to the user; when no user is present the
 * affected branch PARKS under F3-SD-04a. Never a silent trim. */
export function resolveStillOver(attended: boolean): { action: "escalate" | "park-f3-sd-04a"; disclosure: string } {
  if (!attended) {
    return {
      action: "park-f3-sd-04a",
      disclosure: "still over cap after trim with no user present: affected branch parks under F3-SD-04a with disclosure (F8-PS-03)",
    };
  }
  return {
    action: "escalate",
    disclosure: "still over cap after trim: escalated to the user, never a silent trim (F8-PS-03)",
  };
}

/** Required-workflow designation: design-time declaration; the Dispatcher
 * may load ADDITIONAL skills on demand but never drops a required one. */
export function assertRequiredLoaded(required: readonly string[], loaded: readonly string[]): void {
  for (const name of required) {
    if (!loaded.map(canonicalSkillName).includes(canonicalSkillName(name))) {
      throw new Error(`required workflow "${name}" refused to drop: deterministic loading, never dropped (F8-PS-04)`);
    }
  }
}

// ------------------------------------------ LAZY LOADING + PROSE (F8-PS-05/06) --

// Thin always-on hard rules + seat-filtered skill metadata + on-demand skill
// bodies + deterministic loading for required workflows. Permissions live
// OUTSIDE skills: loading or skipping a skill never changes permissions.
export interface SkillMetadata {
  readonly name: string;
  readonly seat: SeatId;
}

/** Seat-filtered metadata: the always-on index carries per-seat names only. */
export function seatSkillMetadata(seat: SeatId): readonly SkillMetadata[] {
  return [...rosterFor(seat), ...ANY_SEAT_SKILLS].map((name) => ({ name, seat }));
}

/** On-demand body load: permission snapshot before and after must match. */
export function permissionsAfterSkillLoad<T>(before: T, _bodyLoaded: boolean): T {
  return before;
}

export function assertPermissionsInvariant(before: unknown, after: unknown): void {
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    throw new Error("blocked: loading or skipping a skill never changes permissions (F8-PS-05)");
  }
}

/** Prose-driven invocation: ambiguity resolves by explicit selection or
 * asking the user — never a silent pick. */
export function resolveProseInvocation(matches: readonly string[]): { selected: string | null; askUser: boolean } {
  if (matches.length === 1) return { selected: matches[0], askUser: false };
  return { selected: null, askUser: true };
}

// --------------------------------- USER SKILLS + LIFECYCLE (F8-PS-07 / F8-PS-08) --

// Local user-managed directory: skill text never grants permissions;
// user additions are user-licensed; no auto-fetch and no skill store in v1.
// Roster names are RESERVED — collisions REFUSE to load with disclosure.
export function admitUserSkill(name: string): { admitted: boolean; disclosure: string } {
  if (RESERVED_ROSTER_NAMES.map(canonicalSkillName).includes(canonicalSkillName(name))) {
    throw new Error(`user skill "${name}" refused to load with disclosure: roster names reserved (F8-PS-07)`);
  }
  return { admitted: true, disclosure: `user skill "${name}" admitted user-managed under the same seat filtering and cap accounting (F8-PS-07)` };
}

export function assertNoAutoFetch(proposed: { fetch: boolean; store: boolean }): void {
  if (proposed.fetch || proposed.store) {
    throw new Error("refused: no auto-fetch and no skill store in v1 (F8-PS-07)");
  }
}

/** Skills ship INSIDE the plugin artifact and ride the F6-PD-04 self-update
 * path; no separate skill channel in v1. */
export function assertInsideArtifact(channel: "plugin-artifact" | "separate-channel"): void {
  if (channel !== "plugin-artifact") {
    throw new Error("refused: skills ship INSIDE the plugin artifact via F6-PD-04; no separate skill channel in v1 (F8-PS-08)");
  }
}

// ----------------------------------------------- CLAIM DISCIPLINE (F8-PS-13) --

// F15-RD-02 build-time twin: the skill-admission build check. Procedures
// pass as static text; claim-bearing skill text must carry a RETRIEVED
// SOURCE LINK — unsourced skill text REFUSES at build time (preventive
// surface), while the runtime stays detective-first (report-only until
// promotion). DECISION (review round 1): the build bar is the F10-WR-09
// stamp class (a retrieved source), not any attribution — a claim sourced
// only by file:line or user attribution REFUSES here (the same refusal
// class as unattributed), matching the source-link-only reference checks
// (Pi-era checkSkillText; checkSkillClaims below). A code reference is not
// a retrieved source. The skill bodies are placeholders until F8; this gate
// exists now so F8 consumes it at admission (no second implementation).
export function gateSkillTextAdmission(skillText: string): {
  readonly admitted: boolean;
  readonly violations: readonly string[];
  readonly disclosure: string | null;
} {
  const violations: string[] = [];
  for (const sentence of splitSentences(skillText)) {
    if (looksLikeClaim(sentence) && classifyAttribution(sentence) !== "source-link") {
      violations.push(`unsourced claim: ${sentence}`);
    }
  }
  if (violations.length === 0) return { admitted: true, violations: [], disclosure: null };
  return {
    admitted: false,
    violations,
    disclosure: `build check refuses skill text asserting unsourced external facts: ${violations.length} finding(s) (F15-RD-02; F8-PS-13)`,
  };
}


// Skill text asserting external facts carries source links; a build check
// flags unsourced claim-bearing text. Procedure-only text passes. The
// normative claim rule lives in retrieval-discipline (F15-RD-02).
export function checkSkillClaims(input: {
  readonly assertsExternalFact: boolean;
  readonly sourceLinks: readonly string[];
}): { passed: boolean; disclosure: string | null } {
  if (!input.assertsExternalFact) return { passed: true, disclosure: null };
  if (input.sourceLinks.length === 0) {
    return { passed: false, disclosure: "build check flags skill asserting unsourced external facts (F8-PS-13)" };
  }
  return { passed: true, disclosure: null };
}
