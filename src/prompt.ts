// Prompt assembly. Authority: F8-Q7 (prompt core + budgets), F12-Q3 (three-item
// re-injection set), F12-Q7 (skill bodies on exposure budget), F14 (style core
// sandwich), F15-RD-03 (claim rule, once, one home), F8-Q9 (trim order).
//
// F8-Q7 prompt core = seat instructions + thin always-on layer +
// the F12-Q3 three-item re-injection set. Skill bodies ride the disclosed
// exposure budget (F12-Q7). Joint required-content overage = build refusal,
// never a silent trim (PS-SEAM-09).
//
// CAP SCOPE (PS-INV-05 alignment): the PROMPT_CORE_HARD_CAP binds the
// authored prompt core — seat instructions + thin always-on layer +
// re-injection set + TOP style copy + claim rule + always-on skill metadata
// (+ caller-kept evidence trims). The BOTTOM style copy counts in the
// EXPOSURE ledger with lazy skill bodies (STYLE-Q5 split); it never counts
// toward the 1000 prompt-core cap. Record: PS-INV-05 settles the split;
// the FIND-2 assembled-string note is superseded and not enforced.
//
// EXPOSURE BOUND (band re-check, unanimous) PINNED (user-worded 2026-09-28): The exposure budget (the lazy skill bodies + tool schemas + injected policy + handoff material per F8-PS-09) is a CONFIGURABLE BOUND — the default is 2000 tokens (DEFAULT_EXPOSURE_BOUND); warnings at 75%; the breach path is enforced now: the F8-Q9 trim order (evidence, then skill-meta) then park/escalate — never unbounded, never silent.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PresetPath, SeatId } from "./config.js";
import {
  PROMPT_HARD_CAP_TOKENS,
  PROMPT_TARGET_TOKENS,
  SKILLS_DIR_NAME,
  admitRosterSkillByFamily,
  admitUserSkill,
  assertInsideArtifact,
  assertNoAutoFetch,
  assertPathInsideArtifact,
  assertPermissionsInvariant,
  assertRequiredLoaded,
  assertUserSkillSeat,
  canonicalSkillName,
  gateSkillTextAdmission,
  parseSkillFrontMatter,
  resolveSkillBodyPath,
  userSkillsForSeat,
  type LicenseVerdict,
} from "./v2/skills.js";
import { FRESH_FACT_CATEGORIES } from "./tool-surface.js";
import { seatIdentityLine } from "./seat-models.js";
import * as dispatcher from "./seats/dispatcher.js";
import * as writer from "./seats/writer.js";
import * as seeker from "./seats/seeker.js";
import * as expert from "./seats/expert.js";

// Single invariant (dispatch-3yd): the assembly cap derives from the
// F8-PS-02 authoritative pair in v2/skills.ts — one literal home, no drift.
// The exposure ledger bound below stays strictly above this cap (asserted in
// dispatch-3yd-cap-invariant.test.ts): core-fitting prompts never park on exposure.
export const PROMPT_CORE_TARGET: 500 = PROMPT_TARGET_TOKENS;
export const PROMPT_CORE_HARD_CAP: 1000 = PROMPT_HARD_CAP_TOKENS;
/** Slice-4 exposure ledger bound PINNED (user-worded 2026-09-28): default 2000 tokens, configurable; warnings at 75%; breach = the F8-Q9 trim/park path. */
export const DEFAULT_EXPOSURE_BOUND = 2000 as const;
export const EXPOSURE_WARN_FRACTION = 0.75 as const;
export const EXPOSURE_BOUND_PIN = "PINNED 2000 tokens (user-worded 2026-09-28; warnings at 75%; breach F8-Q9 trim/park)" as const;

type SeatModule = typeof dispatcher | typeof writer | typeof seeker | typeof expert;

const SEATS: Record<SeatId, SeatModule> = { dispatcher, writer, seeker, expert };

/**
 * F14-WS-01 shared core. EXACT approved core text from
 * docs/features/writing-style.md section 2.1 — never edited, never trimmed.
 */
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

/**
 * F15-RD-03 claim rule. Draft text from docs/features/retrieval-discipline.md
 * section 2.6. Exactly one home: the F8-Q7 prompt core, inside the F12-Q3
 * re-injection set. Counted ONCE.
 */
/** F10-WR-14 surface priming (Stage B): the fresh-fact marker. Fresh-fact
 * categories (the F15 detector six) require retrieval before assertion. The
 * host controls the visible tool order (no transform hook in
 * DispatchHostContext), so the priming degrades to this prompt marker —
 * recorded, not silent. Counted in the prompt-core budget (F8-Q7). */
export const RETRIEVAL_REQUIRED_MARKER = `Fresh-fact categories (${FRESH_FACT_CATEGORIES.join(", ")}) require retrieval before assertion.`;

export const CLAIM_RULE =
  "Cite or fetch each outside fact. Each claim carries a source link, a file:line note, or user-instruction attribution. Drop a claim with no source. Disclose the gap aloud.";

/** F12-Q3 item 1: the thin always-on layer (the F9-Q2 AGENTS.md block). */
export const THIN_ALWAYS_ON_LAYER =
  "Dispatch seats act in scoped roles. Retrieve before asserting outside facts. Disclose gaps aloud. Never act past authority.";

/** Skill index: seat-filtered METADATA only. Bodies lazy-load onto the
 * exposure budget (F8-PS-05). Roster names per F8-PS-01; bodies are
 * downstream (inside-artifact shipment, F8-PS-08). */
export interface SkillMeta {
  name: string;
  seats: SeatId[];
  required: boolean;
}

export const SKILL_INDEX: SkillMeta[] = [
  { name: "grilling", seats: ["dispatcher"], required: false },
  { name: "to-tickets", seats: ["dispatcher"], required: false },
  { name: "to-questionnaire", seats: ["dispatcher"], required: false },
  { name: "wayfinder", seats: ["dispatcher"], required: false },
  { name: "verification-planning", seats: ["dispatcher"], required: false },
  { name: "tdd", seats: ["writer"], required: false },
  { name: "diagnosing-bugs", seats: ["writer"], required: false },
  { name: "receiving-code-review", seats: ["writer"], required: false },
  { name: "api-and-interface-design", seats: ["writer"], required: false },
  { name: "security-and-hardening", seats: ["writer"], required: false },
  { name: "code-simplification", seats: ["writer"], required: false },
  { name: "finishing-a-development-branch", seats: ["writer"], required: false },
  { name: "bmad-build-auto", seats: ["writer"], required: false },
  { name: "source-grounding", seats: ["seeker"], required: false },
  { name: "deep-recon", seats: ["seeker"], required: false },
  { name: "web-retrieval", seats: ["seeker"], required: false },
  { name: "code-review", seats: ["expert"], required: false },
  { name: "doubt-driven-development", seats: ["expert"], required: false },
  { name: "verify-before-claim", seats: ["dispatcher", "writer", "seeker", "expert"], required: false },
];

/** Seat-filtered skill metadata for one seat. */
export function skillIndexFor(seat: SeatId): SkillMeta[] {
  return SKILL_INDEX.filter((s) => s.seats.includes(seat));
}

/**
 * Real body loader (F8-PS-05/08, Stage B): reads the artifact's skills/
 * tree — the deployed layout keeps bodies at <artifactRoot>/skills/<name>/
 * SKILL.md, resolved from the artifact root, never the dist dir. Lazy
 * semantics hold: bodies load on demand; the exposure accounting lands at
 * load (tokens). The delivery channel must be the plugin artifact; the
 * resolved path must stay inside the artifact root; an unknown license
 * family refuses fail-closed.
 */
export interface LoadSkillBodyOptions {
  /** Explicit artifact root (tests, deploy fixtures). Absent the loader
   * discovers the root by walking up from its own module. */
  readonly artifactRoot?: string | undefined;
  /** Delivery channel (F8-PS-08): anything but the plugin artifact refuses. */
  readonly channel?: "plugin-artifact" | "separate-channel" | undefined;
  /** Per-family license-verdict override (plugin option). Absent the table stands. */
  readonly licenseOverrides?: Readonly<Record<string, LicenseVerdict>> | undefined;
}

export interface LoadedSkillBody {
  readonly name: string;
  /** Prose body (front-matter stripped): the prompt-ready text. */
  readonly body: string;
  readonly budget: "exposure";
  /** Whole-prose-body tokens on the exposure ledger, counted at load (F8-PS-09). */
  readonly tokens: number;
  /** Upstream family from front-matter, or null for Dispatch-fresh bodies. */
  readonly family: string | null;
  readonly disclosure: string;
}

/** Artifact-root discovery (F8-PS-08): the nearest ancestor of this module
 * carrying the identifiable skills/ tree (skills/README.md present — a bare
 * skills/ dir alone does not qualify). Covers the repo layout
 * (dist/prompt.js → repo root), the deployed layout (deps/prompt.js →
 * deps/), and the dispatch-dist copy
 * (deps/dispatch-dist/v2/skills.js → deps/). */
export function discoverArtifactRoot(fromUrl: string = import.meta.url): string {
  let dir = dirname(fileURLToPath(fromUrl));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, SKILLS_DIR_NAME, "README.md"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error("skill artifact root not found: no skills/ sibling up the tree (F8-PS-08)");
}

export function loadSkillBody(name: string, opts?: LoadSkillBodyOptions): LoadedSkillBody {
  const canonical = canonicalSkillName(name);
  const meta = SKILL_INDEX.find((s) => s.name === canonical);
  if (meta === undefined) throw new Error(`unknown skill: ${name}`);
  assertInsideArtifact(opts?.channel ?? "plugin-artifact");
  const root = opts?.artifactRoot ?? discoverArtifactRoot();
  const path = resolveSkillBodyPath(root, meta.name);
  assertPathInsideArtifact(root, path);
  let raw: string;
  try {
    raw = readFileSync(path, "utf-8");
  } catch {
    throw new Error(`skill body for "${meta.name}" missing at the artifact path (F8-PS-08)`);
  }
  const parsed = parseSkillFrontMatter(raw);
  const declared = parsed.meta["family"] ?? "";
  const family = declared.trim() === "" ? null : declared.trim();
  const decision = admitRosterSkillByFamily(meta.name, family, opts?.licenseOverrides);
  const tokens = estimateTokens_UNVERIFIED(parsed.body);
  return {
    name: meta.name,
    body: parsed.body,
    budget: "exposure",
    tokens,
    family,
    disclosure: decision.disclosure,
  };
}

/** Design-time required rows for one seat (F8-PS-04). The spec declares
 * none required: every row ships required:false and this returns []. */
export function requiredSkillsFor(seat: SeatId): SkillMeta[] {
  return SKILL_INDEX.filter((s) => s.seats.includes(seat) && s.required);
}

/** Deterministic required load (F8-PS-04): required bodies load at
 * assembly — never lazy. The Dispatcher may add (extra exposureBodies),
 * never drops: the loaded set is superset-checked before return. */
export function loadRequiredSkillBodies(seat: SeatId, opts?: LoadSkillBodyOptions): LoadedSkillBody[] {
  const required = requiredSkillsFor(seat);
  const loaded = required.map((row) => loadSkillBody(row.name, opts));
  assertRequiredLoaded(
    required.map((row) => row.name),
    loaded.map((body) => body.name),
  );
  return loaded;
}

export interface AdmittedUserSkill {
  readonly name: string;
  readonly seat: string;
  readonly body: string;
  /** Whole-body tokens counted at admission (F8-PS-09 caps). */
  readonly tokens: number;
  readonly disclosure: string;
}

export interface UserSkillDirResult {
  readonly enabled: boolean;
  readonly admitted: AdmittedUserSkill[];
  readonly refused: { readonly name: string; readonly reason: string }[];
  readonly disclosures: string[];
}

export interface AdmitUserSkillDirOptions {
  /** Exposure-bound cap applied per body at admission. Absent the pinned default. */
  readonly exposureBound?: number | undefined;
  /** Pre-filter admissions to one seat (roster rule: match or any-seat). */
  readonly seat?: SeatId | undefined;
}

/** User-dir admission (F8-PS-07, Stage B): reads <dir>/<name>/SKILL.md —
 * the roster layout mirrored. Same filtering (seat match or any-seat) and
 * caps (claim gate + exposure accounting) as roster skills; roster-name
 * collisions REFUSE with disclosure; user skills are USER-LICENSED (the
 * roster license gate never runs on user text — no verification here);
 * the loader never fetches (assertNoAutoFetch runs live on the no-fetch
 * shape); skill text never grants (the permission invariant runs live
 * around every admission, and the record carries no authority surface).
 * Absent dir the user skills are DISABLED. */
export function admitUserSkillDir(
  userSkillsDir: string | undefined,
  opts?: AdmitUserSkillDirOptions,
): UserSkillDirResult {
  if ((userSkillsDir ?? "").trim() === "") {
    return {
      enabled: false,
      admitted: [],
      refused: [],
      disclosures: ["user skills DISABLED: no userSkillsDir configured (F8-PS-07)"],
    };
  }
  assertNoAutoFetch({ fetch: false, store: false });
  const dir = (userSkillsDir as string).trim();
  const bound = opts?.exposureBound ?? DEFAULT_EXPOSURE_BOUND;
  const admitted: AdmittedUserSkill[] = [];
  const refused: { name: string; reason: string }[] = [];
  const disclosures: string[] = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return {
      enabled: true,
      admitted: [],
      refused: [],
      disclosures: [`user skills dir unreadable: ${dir} (F8-PS-07)`],
    };
  }
  const grantsBefore = { grants: "none" };
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const name = entry.name;
    const path = join(dir, name, "SKILL.md");
    try {
      assertPathInsideArtifact(dir, path);
    } catch {
      refused.push({ name, reason: `user skill "${name}" refused: path escapes the user skills dir (F8-PS-07)` });
      continue;
    }
    try {
      admitUserSkill(name);
      let raw: string;
      try {
        raw = readFileSync(path, "utf-8");
      } catch {
        throw new Error(`user skill "${name}" refused: SKILL.md missing (F8-PS-07)`);
      }
      const parsed = parseSkillFrontMatter(raw);
      const seat = assertUserSkillSeat(parsed.meta["seat"] ?? "", name);
      const gate = gateSkillTextAdmission(parsed.body);
      if (!gate.admitted) {
        throw new Error(gate.disclosure ?? `user skill "${name}" refused: unsourced claims (F8-PS-07)`);
      }
      const tokens = estimateTokens_UNVERIFIED(parsed.body);
      if (tokens > bound) {
        throw new Error(
          `user skill "${name}" refused: body ${tokens} tokens exceeds the exposure bound ${bound} (F8-PS-07)`,
        );
      }
      assertPermissionsInvariant(grantsBefore, { grants: "none" });
      admitted.push({
        name,
        seat,
        body: parsed.body,
        tokens,
        disclosure: `user skill "${name}" admitted user-managed under the same seat filtering and cap accounting (F8-PS-07)`,
      });
    } catch (error) {
      refused.push({ name, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  disclosures.push(
    `user skills admission: ${admitted.length} admitted, ${refused.length} refused from ${dir} (F8-PS-07)`,
  );
  const visible = opts?.seat === undefined ? admitted : userSkillsForSeat(opts.seat, admitted);
  return { enabled: true, admitted: visible, refused, disclosures };
}

/**
 * Measurement-tooling decision (F8-PS-09, Stage B record): NO tooling is
 * chosen — the whitespace estimate stays the unit for BOTH the build-time
 * check and the runtime accounting, WITH the UNVERIFIED caveat below. The
 * assigned-model tokenizer is the section-7 downstream contract. No new
 * dependency.
 *
 * Token estimate. The TOKEN UNIT is UNVERIFIED overall (PIN-RECORD 10.1; PS-SEAM-15:
 * budget certification REFUSED without the pin record). Retrieval-recorded 2026-09-29:
 * the work-path unit (the three gpt-5.6 SKUs) is o200k_base; Go-path seats stay
 * UNVERIFIED. Whitespace-separated tokens are the declared placeholder only.
 */
export function estimateTokens_UNVERIFIED(text: string): number {
  const tokens = text.split(/\s+/).filter((t) => t.length > 0);
  return tokens.length;
}

export function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  return haystack.split(needle).length - 1;
}

export interface PromptCoreInput {
  seat: SeatId;
  /** Caller-supplied living-spec pointer (F12-Q3 item 3); revision supplied, never invented. */
  livingSpecPointer: string;
  /** Active preset for the seat identity line (host-side, never caller
   * authority). Absent = the live default (personal). */
  preset?: PresetPath;
  /** Optional evidence trims FIRST under pressure (F8-Q9 order). */
  optionalEvidence?: string[];
  /** Non-required skill metadata lines trims SECOND. Required content never trims. */
  extraSkillMeta?: string[];
  /** Lazy skill bodies charged to the exposure budget (F8-PS-09). Absent by
   * default; supplied by the caller when bodies load for a turn. */
  exposureBodies?: string[];
  /** Test-configured exposure bound. Absent = the pinned default
   * DEFAULT_EXPOSURE_BOUND (2000, user-worded 2026-09-28). */
  exposureBoundForTest?: number;
  /** PS-GATE-08 migration guard (UNVERIFIED): a pinned-tokenizer count for the
   * required text, when known. The budget assert refuses on the HIGHER of the
   * placeholder and pinned counts — an undercount never silently trims. */
  pinnedTokens_UNVERIFIED?: number;
}

export interface PromptCoreResult {
  /** Assembled prompt: style core TOP + seat + re-injection set + claim-once + style BOTTOM. */
  prompt: string;
  /** F8-Q7 authored-prompt figure: seat + thin layer + re-injection set + style TOP + claim. */
  coreTokens: number;
  /** Exposure figure: skill bodies + style BOTTOM copy. */
  exposureTokens: number;
  warnings: string[];
  /** True only when REQUIRED content jointly exceeds the hard cap (F8-Q9). */
  refused: boolean;
  claimCount: number;
  /** F12-WC-03 per-item cost attribution (P12-30): placeholder-token cost of
   * each re-injection item in order [always-on layer, seat hard-rule
   * summaries, living-spec pointer] — proves F8-Q7 prompt-core compliance
   * per item. Present on refused builds too (attribution, not assembly). */
  reinjectionCosts: readonly [number, number, number];
}

/** F12-WC-03 per-item cost attribution (P12-30): placeholder-token cost
 * of each re-injection item in order. A short input pads with zero, never
 * throws (the set is exactly three upstream). */
export function reinjectionItemCosts(items: readonly string[]): readonly [number, number, number] {
  const [first = "", second = "", third = ""] = items;
  return [estimateTokens_UNVERIFIED(first), estimateTokens_UNVERIFIED(second), estimateTokens_UNVERIFIED(third)];
}

/** F12-Q3 three-item re-injection set, assembled for one seat. Never trimmed. */
export function buildReinjectionSet(seat: SeatId, livingSpecPointer: string): string[] {
  const summaries = (Object.keys(SEATS) as SeatId[]).map((id) => SEATS[id].hardRuleSummary);
  return [
    `Always-on layer: ${THIN_ALWAYS_ON_LAYER}`,
    `Seat hard rules: ${summaries.join(" | ")}`,
    `Living spec: ${livingSpecPointer}`,
  ];
}

export function buildPromptCore(input: PromptCoreInput): PromptCoreResult {
  const seat = SEATS[input.seat];
  const warnings: string[] = [];
  const reinjectionItems = buildReinjectionSet(input.seat, input.livingSpecPointer);
  const reinjectionCosts = reinjectionItemCosts(reinjectionItems);

  const requiredParts = [
    `Style core (top): ${STYLE_CORE}`,
    `Seat ${seat.id} (${seatIdentityLine(input.seat, input.preset ?? "personal")}): ${seat.instructions}`,
    `Retrieval priming: ${RETRIEVAL_REQUIRED_MARKER}`,
    // F3-SD-05: the Dispatcher's session carries the FULL classification
    // guide (seats/dispatcher.ts), not the one-line mention alone — the
    // Dispatcher classifies every task before dispatching.
    ...(input.seat === "dispatcher" ? [`Classification guide: ${dispatcher.classificationGuide}`] : []),
    `Seat style: ${seat.styleOverlay}`,
    ...reinjectionItems.map((item) => `Re-inject: ${item}`),
    `Claim rule: ${CLAIM_RULE}`,
  ];
  const requiredText = requiredParts.join("\n");
  const requiredTokens = estimateTokens_UNVERIFIED(requiredText);
  // PS-GATE-08 migration guard: the pinned count, when supplied, joins the
  // assert — refusal on the higher count, never a silent trim on an undercount.
  const effectiveRequired = Math.max(requiredTokens, input.pinnedTokens_UNVERIFIED ?? requiredTokens);

  // F8-Q9: required-content joint overage = build refusal, never silent trim.
  if (effectiveRequired > PROMPT_CORE_HARD_CAP) {
    return {
      prompt: "",
      coreTokens: requiredTokens,
      exposureTokens: estimateTokens_UNVERIFIED(STYLE_CORE),
      warnings: [`REFUSED: required prompt core ${effectiveRequired} exceeds hard cap ${PROMPT_CORE_HARD_CAP}`],
      refused: true,
      claimCount: 1,
      reinjectionCosts,
    };
  }

  // Trimmable, in F8-Q9 order: optional evidence first, then non-required skill meta.
  let trimmable = [...(input.optionalEvidence ?? []), ...(input.extraSkillMeta ?? [])];
  let evidenceNote = "";
  if (trimmable.length > 0) {
    const fullText = `${requiredText}\n${trimmable.join("\n")}`;
    if (estimateTokens_UNVERIFIED(fullText) > PROMPT_CORE_HARD_CAP) {
      const droppedEvidence = (input.optionalEvidence ?? []).length;
      if (droppedEvidence > 0) warnings.push(`trimmed ${droppedEvidence} optional evidence item(s)`);
      trimmable = [...(input.extraSkillMeta ?? [])];
      const retry = `${requiredText}\n${trimmable.join("\n")}`;
      if (trimmable.length > 0 && estimateTokens_UNVERIFIED(retry) > PROMPT_CORE_HARD_CAP) {
        warnings.push(`trimmed ${trimmable.length} non-required skill item(s)`);
        trimmable = [];
      }
    }
    if (trimmable.length > 0) evidenceNote = `\n${trimmable.join("\n")}`;
  }

  // Sandwich (STYLE-Q5 / PS-INV-05 alignment): TOP counts authored (in
  // requiredText above); BOTTOM counts exposure only — never the core cap.
  const prompt = `${requiredText}${evidenceNote}\nStyle core (bottom): ${STYLE_CORE}`;
  const coreTokens = estimateTokens_UNVERIFIED(`${requiredText}${evidenceNote}`);
  const bodiesTokens =
    (input.exposureBodies ?? []).length > 0 ? estimateTokens_UNVERIFIED((input.exposureBodies ?? []).join("\n")) : 0;
  const exposureTokens = estimateTokens_UNVERIFIED(STYLE_CORE) + bodiesTokens;
  // EXPOSURE BOUND enforcement PINNED (user-worded 2026-09-28): the F8-Q9 trim order (evidence, then
  // skill-meta) already ran above against the core cap; an exposure-ledger
  // breach past the bound parks/escalates here — never unbounded, never silent.
  // The bound is configurable per call; the default is DEFAULT_EXPOSURE_BOUND (2000).
  const exposureBound = input.exposureBoundForTest ?? DEFAULT_EXPOSURE_BOUND;
  if (exposureTokens > exposureBound) {
    return {
      prompt: "",
      coreTokens,
      exposureTokens,
      warnings: [
        ...warnings,
        `PARKED: exposure ${exposureTokens} exceeds bound ${exposureBound}: F8-Q9 trim/park path — lazy bodies never run unbounded`,
      ],
      refused: true,
      claimCount: 1,
      reinjectionCosts,
    };
  }
  if (exposureTokens > exposureBound * EXPOSURE_WARN_FRACTION) {
    warnings.push(`exposure ${exposureTokens} exceeds 75% of bound ${exposureBound} (warn threshold ${exposureBound * EXPOSURE_WARN_FRACTION})`);
  }
  if (coreTokens > PROMPT_CORE_TARGET) {
    warnings.push(`core ${coreTokens} exceeds ${PROMPT_CORE_TARGET} target (hard cap ${PROMPT_CORE_HARD_CAP})`);
  }

  return {
    prompt,
    coreTokens,
    exposureTokens,
    warnings,
    refused: false,
    claimCount: countOccurrences(prompt, CLAIM_RULE),
    reinjectionCosts,
  };
}
