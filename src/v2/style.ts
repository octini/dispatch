// Phase-3 scaffold: the writing-style layer (F14 port).
//
// Authority: PLAN section 8, Phase 3 (workflow and services: style) +
// docs/features/writing-style.md F14-WS-01 … F14-WS-09 +
// docs/DECISIONS.md F14 digest. G8–G12 are the exit obligation; Pi-era
// src/ is untouched.
//
// Pure in-memory kernel over injected prose: this module performs no I/O,
// rewrites no output, and never invents thresholds or final lists. The
// core below is draft wording user-approvable at spec review (F14
// section 7); the string pin keeps it verbatim. Order is load-bearing
// throughout: carve-out exemption, then lint, then promotion gate, then
// review-gate check.

import type { SeatId } from "./seats.js";

// --------------------------------------------------- CORE (F14-WS-01) --

// Shared always-on core: 8 rules, 159 whitespace tokens (prose-only 151),
// inside the 150–250 band. The band binds the core TEXT (one copy), not its
// instances. Wording status: draft — user-approvable at spec review.
export const STYLE_CORE =
  "1. Lead with the result or action. Outcome first, then reason. " +
  "2. Use active voice and simple tenses. Name the actor every sentence. " +
  "3. Prefer simple verbs and keep one word to one meaning. Never use pompous verbs: utilize, leverage, facilitate, commence, delve, or similar wording. " +
  "4. Keep instructions under 20 words and explanations under 25. Put one instruction in each sentence. " +
  "5. Write no preamble, recap, closer, em-dash, \"not X, it's Y\" contrast, rule-of-three list, or throat-clearing. " +
  "6. Cover one topic per paragraph of at most 6 sentences. Cap every list at 5 items. " +
  "7. In conversational output only, restate the current state each turn and end with one concrete next step. " +
  "8. Quote code, paths, errors, and user words verbatim. Accuracy beats brevity every time. " +
  "Escape hatch (Orwell rule 6): break any rule above sooner than say anything outright barbarous. Disclose the break. " +
  "Never compress to save space. Validation, error handling, auth, secrets, and deletes stay complete.";

export const STYLE_CORE_WORDS = 159 as const;
export const STYLE_CORE_BAND: readonly [number, number] = [150, 250];

export function countWords(text: string): number {
  const tokens = text.trim().split(/\s+/).filter((t) => t.length > 0);
  return text.trim().length === 0 ? 0 : tokens.length;
}

// Sandwich placement: TOP of the system prompt AND repeated at the BOTTOM,
// as required content inside the F12-Q3 re-injection set — never trimmed,
// including under budget pressure. TOP counts in the F8-Q7 authored-prompt
// budget; BOTTOM counts in the whole-prompt exposure budget.
export interface SandwichPrompt {
  readonly top: string;
  readonly body: string;
  readonly bottom: string;
}

export function sandwichPrompt(body: string): SandwichPrompt {
  return { top: STYLE_CORE, body, bottom: STYLE_CORE };
}

/** Sandwich check: core present at TOP and BOTTOM verbatim. */
export function assertSandwich(prompt: SandwichPrompt): void {
  if (prompt.top !== STYLE_CORE || prompt.bottom !== STYLE_CORE) {
    throw new Error("style sandwich refused: core must ride verbatim at TOP and BOTTOM (F14-WS-01)");
  }
}

/** The core is required content: no trim path removes it (F12-Q3 set). */
export function assertCoreNeverTrimmed(trimmed: readonly string[]): void {
  if (trimmed.includes(STYLE_CORE)) {
    throw new Error("style core refused to trim: required content, never trimmed (F14-WS-01)");
  }
}

// --------------------------------------------- OVERLAYS (F14-WS-02) --

// Per-seat thin overlays: shared core PLUS one overlay each (drafts,
// user-approvable at spec review). Disclosed bound: each overlay holds at
// most 30 WORDS (F14 section 7).
export const SEAT_OVERLAYS: Readonly<Record<SeatId, string>> = {
  dispatcher:
    "Restate assignment state at each turn boundary and end with one concrete next step; no status without an owner and a next action.",
  writer:
    "Hold file:line discipline on every touched file; one thought per paragraph; headings as statements that the paragraph proves; diffs stay surgical.",
  seeker:
    "Source-first: every claim carries its source; snippets stay bounded under the shared bound; never present an unverified source as verified.",
  expert:
    "Citation-first: findings cite the artifact line or requirement ID they judge; cold-read every review for style adherence alongside correctness.",
};

export const OVERLAY_WORD_BOUND = 30 as const;

export function seatOverlay(seat: SeatId): string {
  return SEAT_OVERLAYS[seat];
}

// ----------------------------------------- LINT LADDER (F14-WS-03) --

// Deterministic lint: MECHANICAL rules only. Semantic rules (voice,
// clarity, judgment) are NEVER lint-only; they judge through the
// review-gate cold read. Carved-out spans never trigger findings.
export const INSTRUCTION_WORD_CAP = 20 as const;
export const EXPLANATION_WORD_CAP = 25 as const;
export const LIST_ITEM_CAP = 5 as const;

export const BANNED_POMPOUS_VERBS: readonly string[] = [
  "utilize",
  "leverage",
  "facilitate",
  "commence",
  "delve",
];

export const BANNED_PHRASES: readonly string[] = [
  "Here's the thing",
  "Great question",
  "Let me be clear",
  "It's worth noting",
  "delve",
  "leverage",
  "utilize",
  "seamless",
  "robust",
];

export interface LintSpan {
  readonly text: string;
  /** Carved-out spans (verbatim / never-compress) are exempt. */
  readonly carvedOut: boolean;
}

export interface LintFinding {
  readonly rule: string;
  readonly detail: string;
}

/** Mechanical lint over injected spans; carved-out spans exempt. */
export function lintProse(spans: readonly LintSpan[], listItems?: number): LintFinding[] {
  const findings: LintFinding[] = [];
  for (const span of spans) {
    if (span.carvedOut) continue;
    const words = countWords(span.text);
    if (words > EXPLANATION_WORD_CAP) {
      findings.push({ rule: "length-cap", detail: `span of ${words} words exceeds the 25-word explanation cap (F14-WS-03)` });
    }
    if (span.text.includes("—")) {
      findings.push({ rule: "em-dash", detail: "em-dash detected (F14-WS-03)" });
    }
    const lowered = span.text.toLowerCase();
    for (const phrase of BANNED_PHRASES) {
      if (lowered.includes(phrase.toLowerCase())) {
        findings.push({ rule: "banned-phrase", detail: `"${phrase}" detected (F14-WS-03)` });
      }
    }
  }
  if (listItems !== undefined && listItems > LIST_ITEM_CAP) {
    findings.push({ rule: "list-cap", detail: `list of ${listItems} items exceeds the cap of ${LIST_ITEM_CAP} (F14-WS-03)` });
  }
  return findings;
}

/** Promotion ladder (proposed → piloted → user-signed → blocking, per
 * rule). A rule promotes to BLOCKING only after F13 pilot evidence PLUS
 * explicit user sign-off — never sooner. Pre-promotion findings are
 * REPORT-ONLY at review (detective). */
export type LintStage = "proposed" | "piloted" | "user-signed" | "blocking";

export function promotionStage(input: {
  readonly pilotEvidence: boolean;
  readonly userSignoff: boolean;
}): LintStage {
  if (input.pilotEvidence && input.userSignoff) return "blocking";
  if (input.userSignoff) return "user-signed";
  if (input.pilotEvidence) return "piloted";
  return "proposed";
}

export function isBlocking(stage: LintStage): boolean {
  return stage === "blocking";
}

// Lint scope: natural-language prose in any language is in scope; the
// mechanical lint is ENGLISH-ONLY (named limitation); machine/structured
// formats (JSON, code, config) are out of style scope.
export type LintScope = "prose" | "machine-format";

export function lintInScope(scope: LintScope): boolean {
  return scope === "prose";
}

// --------------------------------- CARVE-OUTS + OVERRIDE (F14-WS-04/05/06) --

// Verbatim carve-out: code, paths, errors, quotes NEVER restyled.
// Never-compress carve-out: validation, error handling, auth, secrets,
// deletes NEVER compressed for brevity.
export const VERBATIM_KINDS = ["code", "path", "error", "quote"] as const;
export const NEVER_COMPRESS_KINDS = ["validation", "error-handling", "auth", "secrets", "deletes"] as const;

export function isCarvedOut(kind: string): boolean {
  return (VERBATIM_KINDS as readonly string[]).includes(kind) ||
    (NEVER_COMPRESS_KINDS as readonly string[]).includes(kind);
}

/** Explicit-instruction override + Orwell escape hatch: per-output ONLY,
 * WITH disclosure of the override or of which rule broke and why.
 * Undisclosed overrides and undisclosed breaks fail the review-gate check.
 * The override outranks a user-signed promoted blocking rule FOR THAT
 * OUTPUT; the lint finding still records. */
export function applyStyleOverride(input: {
  readonly disclosed: boolean;
  readonly note: string | null;
}): { applied: boolean; disclosure: string | null } {
  if (!input.disclosed) {
    throw new Error("style override refused: undisclosed overrides fail the review-gate check (F14-WS-06)");
  }
  return { applied: true, disclosure: input.note };
}

// --------------------------------- REVIEW GATE + PREFS (F14-WS-08 / WS-09) --

// Review-gate style check: the Expert reads cold (solo, or the F16 council
// at designated reviews) at every review; findings join the review report —
// non-blocking unless a promoted lint rule fires.
export function reviewStyleGate(input: {
  readonly findings: readonly LintFinding[];
  readonly stage: LintStage;
}): { verdict: "pass-with-notes" | "blocked"; report: string } {
  if (isBlocking(input.stage) && input.findings.length > 0) {
    return { verdict: "blocked", report: `review blocked on a promoted lint rule with ${input.findings.length} finding(s) (F14-WS-08)` };
  }
  return { verdict: "pass-with-notes", report: `style findings join the review report (${input.findings.length}), non-blocking (F14-WS-08)` };
}

// Standing vs one-off preferences: standing preferences live in
// user-managed config (only the user creates or changes them) and are
// disclosed ONCE at session start and on change — never per output.
// One-off overrides carry an in-output disclosure note.
export type StylePreferenceKind = "standing" | "one-off";

export function preferenceDisclosure(kind: StylePreferenceKind): "session-start" | "in-output" {
  return kind === "standing" ? "session-start" : "in-output";
}

export function assertStandingOwner(actor: "user" | "seat"): void {
  if (actor !== "user") {
    throw new Error("standing style preference refused: only the user creates or changes standing preferences (F14-WS-09)");
  }
}
