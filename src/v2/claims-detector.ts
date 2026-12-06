// F15 retrieval discipline v1: the claim detector, the promotion ladder, and
// the review-path cold-read wiring (pure kernel, no I/O).
//
// Authority: docs/features/retrieval-discipline.md F15-RD-01 … F15-RD-09
// (user-approved) + docs/DECISIONS.md F15 digest (DECISIONS.md:1213-1263).
// V2 port of the Pi-era src/claims/detector.ts logic (adapted to the V2
// module conventions) + the ladder kernel from src/claims/review-gate.ts.
// Pi-era src/ is untouched.
//
// NAMED LIMITATION (F15-RD-04): the mechanical check is English-first
// (mirrors STYLE-Q10) — principles hold in any language, the patterns cover
// English. Semantic judgment rides the review-gate cold read (F15-RD-05):
// the Expert judges all languages cold, the detector only flags.
//
// Report-only until promotion (F15-RD-04/06): detectClaims FLAGS
// unattributed claims; blocking needs a blocking-level rule in the
// ClaimRuleRegistry (the registry consult) — a proposed rule never blocks.
//
// Failure behavior is disclose-or-drop (F15-RD-07): an unsourced claim is
// disclosed ("no source found", pinned per PIN-RECORD.md:457) or dropped,
// never asserted silently.
//
// DEFERRED (recorded, no code): RD-03 claim-core composition in the F12
// 3-item re-injection set (lands with F12); RD-08/WR-14 surface priming
// (lands with F10).

import type { EvidenceStamp } from "./retrieval.js";

/** Detector release tag carried on every packet section (F15-RD-05). */
export const CLAIM_DETECTOR_VERSION = "claims-detector-v1" as const;

/** Mechanical-check scope: English first (named limitation, F15-RD-04). */
export const DETECTOR_LANGUAGE_SCOPE =
  "English-first (mirrors STYLE-Q10); the Expert cold read judges all languages" as const;

/** Unattributed-claim disclosure (F15-RD-07, pinned per PIN-RECORD.md:457). */
export const NO_SOURCE_FOUND_DISCLOSURE = "no source found" as const;

/** Fresh-fact categories: always external (F15-RD-01). */
export const FRESH_FACT_CATEGORIES = [
  "versions",
  "prices",
  "apis",
  "library-behavior",
  "standards",
  "release-dates",
] as const;
export type FreshFactCategory = (typeof FRESH_FACT_CATEGORIES)[number];

const CATEGORY_PATTERNS: { category: FreshFactCategory; pattern: RegExp }[] = [
  { category: "versions", pattern: /\bv\d+\.\d+|\bversion\s+\d|\b\d+\.\d+\.\d+/i },
  { category: "prices", pattern: /\$\s?\d|\bUSD\b|\bUSDC\b|\bcredits?\s*\/\s*mo\b|\bper\s+1M\b/i },
  // TUNED (Stage A revision; record: .tgo/dispatch-vml/progress.md): shouted
  // HTTP verbs count on their own; lowercase procedure verbs ("put
  // decisions", "post the answer", "delete the") count only with a
  // path-like token (slash-led or digit-led) after them. "GET /api/users"
  // still flags; "delete the branch" does not.
  { category: "apis", pattern: /\bapi\b|\bendpoint\b|\brequest\b.*\bresponse\b/i },
  { category: "apis", pattern: /\b(GET|POST|PUT|DELETE)\b/ },
  { category: "apis", pattern: /\b(get|post|put|delete)\b\s*(?:\/\S|\d)/i },
  // TUNED (Stage A revision; record: .tgo/dispatch-vml/progress.md): throws,
  // defaults-to, and behaves count as before; returns/costs/supports here
  // carry the same fact-object bar as the claim-verb lane, so procedure
  // prose ("returns nothing usable", "supports it") stays free while
  // "returns 429" and "supports retries" still count as library behavior.
  { category: "library-behavior", pattern: /\bthrows?\b|\bdefaults?\s+to\b|\bbehaves?\b/i },
  { category: "library-behavior", pattern: /\breturns?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\b(?:status|errors?|responses?|payload|versions?|limits?|tokens?|keys?|urls?)\b))/i },
  { category: "library-behavior", pattern: /\bcosts?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\$\s?\d|\bUSD\b|\bUSDC\b|\bper\s+1M\b))/i },
  { category: "library-behavior", pattern: /\bsupports?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\b(?:changelog|docs?|documentation|spec|sources?|api|endpoint|releases?|versions?|price|pricing|limits?|retries|modes?|features?)\b))/i },
  { category: "standards", pattern: /\bRFC\s*\d+|\bISO\b|\bW3C\b|\bspec\s+(says|requires|states)\b/i },
  { category: "release-dates", pattern: /\brelease[sd]?\b|\b20\d\d-\d\d-\d\d|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}/i },
];

/** Sentence patterns asserting external facts. */
// TUNED (Stage A revision; record: .tgo/dispatch-vml/progress.md): the
// procedure verbs costs/supports/returns count only with fact-object
// context later in the sentence (a number, a URL, or a source-like noun).
// "supports retries" and "returns 429" still flag; "supports it", "returns
// the diff to the reviewer", and "proportionate cost, safety, and effort"
// pass. throws/was-released/as-of/according-to are untouched.
const CLAIM_PATTERNS: RegExp[] = [
  /\bis\s+(version|priced|released|available)\b/i,
  /\bcosts?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\$\s?\d|\bUSD\b|\bUSDC\b|\bper\s+1M\b))/i,
  /\bwas\s+released\b/i,
  /\bas\s+of\b/i,
  /\bsupports?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\b(?:changelog|docs?|documentation|spec|sources?|api|endpoint|releases?|versions?|price|pricing|limits?|retries|modes?|features?)\b))/i,
  /\breturns?\b(?=[^.!?;\n]*(?:\d|https?:\/\/|\b(?:status|errors?|responses?|payload|versions?|limits?|tokens?|keys?|urls?)\b))/i,
  /\baccording\s+to\b/i,
];

export type AttributionKind = "source-link" | "file:line" | "user-instruction";

const SOURCE_LINK = /https?:\/\/\S+/;
const FILE_LINE = /(?:^|[\s(])([\w./-]+\.[A-Za-z0-9]+:\d+(?::\d+)?)/;
const USER_INSTRUCTION = /\bper\s+(the\s+)?user\b|\buser-directed\b|\buser\s+instruction\b|\bon\s+the\s+user'?s\s+word\b|\buser\s+approved\b/i;
const QUOTED = /["'`\u201e\u201c]/;

export function freshFactCategories(sentence: string): FreshFactCategory[] {
  const found: FreshFactCategory[] = [];
  for (const { category, pattern } of CATEGORY_PATTERNS) {
    if (pattern.test(sentence)) found.push(category);
  }
  return found;
}

export function looksLikeClaim(sentence: string): boolean {
  if (freshFactCategories(sentence).length > 0) return true;
  return CLAIM_PATTERNS.some((p) => p.test(sentence));
}

/** Attribution split (F15-RD-01): source link, workspace file:line, or
 * user-instruction attribution. Quoted text inherits the traveling citation
 * (the quote still needs its source carried — see quotedWithoutSource). */
export function classifyAttribution(sentence: string): AttributionKind | "none" {
  if (SOURCE_LINK.test(sentence)) return "source-link";
  if (FILE_LINE.test(sentence)) return "file:line";
  if (USER_INSTRUCTION.test(sentence)) return "user-instruction";
  return "none";
}

/** One unattributed claim as the detector reports it (F15-RD-04/07): the
 * claim text plus its sentence position, the classification (always "none"
 * here — attributed claims never become findings), the triggering
 * categories, and the aloud disclosure once disclose-or-drop runs. */
export interface ClaimFinding {
  readonly claim: string;
  /** Zero-based sentence index in split order (the finding's position). */
  readonly position: number;
  readonly classification: AttributionKind | "none";
  readonly categories: readonly FreshFactCategory[];
  /** True when a quote carries no traveling citation. */
  readonly quotedWithoutSource: boolean;
  /** Present once disclose-or-drop runs: the aloud gap text. */
  readonly disclosure?: string;
}

/** The detector's pass on the artifact under review (F15-RD-05): carried on
 * the LensPacket so the Expert verifies cold and the findings join the
 * report. Present even when empty — an absent section refuses. */
export interface ClaimFindingsSection {
  readonly findings: readonly ClaimFinding[];
  readonly detectorVersion: string;
}

/** Empty pass: procedures and internal reasoning flag nothing, but the
 * section still rides the packet (absent refuses, empty records). */
export function emptyClaimFindings(): ClaimFindingsSection {
  return { findings: [], detectorVersion: CLAIM_DETECTOR_VERSION };
}

/** Sentence seam shared by the detector and the build gate (F15-RD-02):
 * one implementation, no drift. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Detective claim check (F15-RD-04): heuristic, report-only until
 * promotion. Internal reasoning and procedures stay free; thoughts are not
 * claims. Only UNATTRIBUTED claims become findings — attributed claims
 * (link, file:line, or user attribution) pass. */
export function detectClaims(text: string): ClaimFinding[] {
  const findings: ClaimFinding[] = [];
  const sentences = splitSentences(text);
  for (let position = 0; position < sentences.length; position++) {
    const sentence = sentences[position] as string;
    if (!looksLikeClaim(sentence)) continue;
    const attribution = classifyAttribution(sentence);
    if (attribution !== "none") continue;
    findings.push({
      claim: sentence,
      position,
      classification: "none",
      categories: freshFactCategories(sentence),
      quotedWithoutSource: QUOTED.test(sentence),
    });
  }
  return findings;
}

/**
 * Shape validation for the packet's claim-findings section. Absent,
 * non-object, or malformed (findings not an array, empty detectorVersion)
 * refuses as MISSING; a malformed entry refuses as BAD.
 */
export function validateClaimFindingsSection(value: unknown): string[] {
  if (value === undefined || value === null || typeof value !== "object") {
    return ["CLAIM-FINDINGS-MISSING"];
  }
  const section = value as { findings?: unknown; detectorVersion?: unknown };
  if (!Array.isArray(section.findings)) return ["CLAIM-FINDINGS-MISSING"];
  if (typeof section.detectorVersion !== "string" || section.detectorVersion.length === 0) {
    return ["CLAIM-FINDINGS-MISSING"];
  }
  for (const entry of section.findings) {
    if (
      entry === undefined ||
      entry === null ||
      typeof entry !== "object" ||
      typeof (entry as { claim?: unknown }).claim !== "string" ||
      ((entry as { claim?: unknown }).claim as string).length === 0 ||
      typeof (entry as { position?: unknown }).position !== "number"
    ) {
      return ["CLAIM-FINDINGS-BAD"];
    }
    const classification = (entry as { classification?: unknown }).classification;
    if (
      classification !== "source-link" &&
      classification !== "file:line" &&
      classification !== "user-instruction" &&
      classification !== "none"
    ) {
      return ["CLAIM-FINDINGS-BAD"];
    }
    const categories = (entry as { categories?: unknown }).categories;
    if (
      !Array.isArray(categories) ||
      categories.some((c) => !(FRESH_FACT_CATEGORIES as readonly string[]).includes(c as string))
    ) {
      return ["CLAIM-FINDINGS-BAD"];
    }
  }
  return [];
}

/** Scan an artifact into the packet-ready section (F15-RD-05): every
 * unattributed finding carries its position plus the aloud disclosure, so
 * the cold reader and the report never assert silently. */
export function scanArtifactForReview(text: string): ClaimFindingsSection {
  return {
    findings: detectClaims(text).map((finding) => ({
      ...finding,
      disclosure: `${NO_SOURCE_FOUND_DISCLOSURE} for: ${finding.claim}`,
    })),
    detectorVersion: CLAIM_DETECTOR_VERSION,
  };
}

export type ClaimVerdict = "attributed" | "disclosed" | "dropped";

export interface ResolvedClaim {
  verdict: ClaimVerdict;
  /** Present only on disclose: the aloud gap text. */
  disclosure?: string;
}

/** Disclose-or-drop (F15-RD-07): never asserted silently. */
export function handleUnattributed(claim: string, mode: "disclose" | "drop"): ResolvedClaim {
  if (mode === "disclose") {
    return { verdict: "disclosed", disclosure: `${NO_SOURCE_FOUND_DISCLOSURE} for: ${claim}` };
  }
  return { verdict: "dropped" };
}

// --------------------------------------- EVIDENCE-STAMP COMPOSITION (F10) --

/**
 * Shape validation for an F10 evidence stamp composed onto a link-claim
 * (F15-RD-01 + F10-WR-09): URL + retrieval time + content hash/length
 * binding (the stampEvidence shape from src/v2/retrieval.ts). Validates the
 * stamp's shape WHEN PRESENT — an absent stamp is not a detector refusal
 * (the stamp binds where retrieval runs, not where detection flags).
 */
export function validateEvidenceStampShape(stamp: unknown): string[] {
  if (stamp === undefined || stamp === null || typeof stamp !== "object") {
    return ["CLAIM-STAMP-MISSING"];
  }
  const candidate = stamp as Record<string, unknown>;
  if (
    typeof candidate["url"] !== "string" ||
    (candidate["url"] as string).length === 0 ||
    typeof candidate["retrievedAt"] !== "string" ||
    (candidate["retrievedAt"] as string).length === 0 ||
    typeof candidate["sha256"] !== "string" ||
    (candidate["sha256"] as string).length === 0 ||
    typeof candidate["length"] !== "number"
  ) {
    return ["CLAIM-STAMP-BAD"];
  }
  return [];
}

/** Structural check that a value carries the EvidenceStamp shape (the F10
 * stampEvidence composition point for link-claims). */
export function isEvidenceStampShape(value: unknown): value is EvidenceStamp {
  return validateEvidenceStampShape(value).length === 0;
}

/**
 * Validate a link-claim's composed stamp when present: a claim carrying a
 * source link with a stamp validates the stamp's shape; a link-claim
 * without a stamp, or a non-link claim, passes here (stamp binding is the
 * retrieval surface's duty, F10-WR-09 — the detector only checks shape).
 */
export function validateClaimStamp(claim: string, stamp: unknown): string[] {
  if (!SOURCE_LINK.test(claim)) return [];
  if (stamp === undefined) return [];
  return validateEvidenceStampShape(stamp);
}

// -------------------------------------------- PROMOTION LADDER (F15-RD-06) --

/** Promotion ladder per rule: proposed to piloted to user-signed to blocking. */
export type ClaimPromotionLevel = "proposed" | "piloted" | "user-signed" | "blocking";

export interface ClaimPromotionEvidence {
  pilotEvidence: boolean;
  userSignoff: boolean;
}

/** A claim rule becomes blocking ONLY after pilot evidence plus explicit
 * user sign-off — never sooner. Semantic claim judgment is NEVER
 * check-only; it judges through the review-gate cold read. */
export function advanceClaimPromotion(
  state: ClaimPromotionLevel,
  evidence: ClaimPromotionEvidence,
): ClaimPromotionLevel {
  if (state === "proposed" && evidence.pilotEvidence) return "piloted";
  if (state === "piloted" && evidence.userSignoff) return "user-signed";
  if (state === "user-signed" && evidence.pilotEvidence && evidence.userSignoff) return "blocking";
  return state;
}

/** User sign-off provenance (F2-Q6 pattern): the verbatim instruction plus
 * its kind. Only the two user kinds count — never quote, tool-output, or
 * specialist provenance. */
export const CLAIM_SIGNOFF_KINDS = ["user-direct", "explicit-instruction"] as const;
export type ClaimSignoffKind = (typeof CLAIM_SIGNOFF_KINDS)[number];

export interface ClaimUserSignoff {
  readonly kind: ClaimSignoffKind;
  readonly instruction: string;
}

/**
 * Validate a sign-off candidate: a verbatim non-empty instruction plus a
 * user kind. Anything else — quote, tool-output, specialist, or malformed —
 * refuses as FORGED (never advances, never records).
 */
export function validateClaimSignoff(candidate: unknown): string[] {
  if (candidate === undefined || candidate === null || typeof candidate !== "object") {
    return ["CLAIM-SIGNOFF-FORGED"];
  }
  const signoff = candidate as { kind?: unknown; instruction?: unknown };
  if (
    (signoff.kind !== "user-direct" && signoff.kind !== "explicit-instruction") ||
    typeof signoff.instruction !== "string" ||
    signoff.instruction.length === 0
  ) {
    return ["CLAIM-SIGNOFF-FORGED"];
  }
  return [];
}

/** One claim rule under promotion: its scope (fresh-fact categories; an
 * empty scope is a catch-all over every unattributed finding) plus its
 * ladder level and the promotion evidence recorded so far. */
export interface ClaimRule {
  readonly id: string;
  readonly categories: readonly FreshFactCategory[];
  readonly level: ClaimPromotionLevel;
  readonly pilotRunRef?: string;
  readonly signoff?: ClaimUserSignoff;
  readonly promotedAt?: string;
}

export interface ClaimRuleSnapshot {
  readonly version: 1;
  readonly rules: readonly ClaimRule[];
}

/**
 * Promotion registry (F15-RD-06): the ladder per rule, pilot evidence (a
 * recorded pilot run reference) plus the explicit user sign-off, and the
 * blocking consult the detector's blocking behavior reads. Snapshot-ready
 * now (the adapter wiring is a follow-up).
 */
export class ClaimRuleRegistry {
  private readonly rules = new Map<string, ClaimRule>();

  registerRule(input: { id: string; categories: readonly FreshFactCategory[] }): {
    registered: boolean;
    reason: string;
  } {
    if (typeof input.id !== "string" || input.id.length === 0) {
      return { registered: false, reason: "CLAIM-RULE-BAD-REQUEST" };
    }
    if (
      !Array.isArray(input.categories) ||
      input.categories.some((c) => !(FRESH_FACT_CATEGORIES as readonly string[]).includes(c as string))
    ) {
      return { registered: false, reason: "CLAIM-RULE-BAD-REQUEST" };
    }
    if (this.rules.has(input.id)) return { registered: false, reason: "CLAIM-RULE-DUPLICATE" };
    this.rules.set(input.id, { id: input.id, categories: [...input.categories], level: "proposed" });
    return { registered: true, reason: "CLAIM-RULE-REGISTERED" };
  }

  rule(id: string): ClaimRule | undefined {
    return this.rules.get(id);
  }

  /** Advance one rung per call: proposed needs the pilot run reference;
   * piloted needs the explicit user sign-off; user-signed needs both held
   * to reach blocking. A forged sign-off refuses (never advances, never
   * records); wrong evidence for the rung refuses without state change. */
  promoteRule(
    id: string,
    evidence: { pilotRunRef?: string; signoff?: unknown },
    now?: string,
  ): { promoted: boolean; level: ClaimPromotionLevel | undefined; reason: string } {
    const current = this.rules.get(id);
    if (current === undefined) return { promoted: false, level: undefined, reason: "CLAIM-RULE-UNKNOWN" };
    if (current.level === "proposed") {
      if (typeof evidence.pilotRunRef !== "string" || evidence.pilotRunRef.length === 0) {
        return { promoted: false, level: current.level, reason: "CLAIM-PROMOTION-DENIED" };
      }
      const next: ClaimRule = { ...current, level: "piloted", pilotRunRef: evidence.pilotRunRef };
      this.rules.set(id, next);
      return { promoted: true, level: "piloted", reason: "CLAIM-RULE-PILOTED" };
    }
    if (current.level === "piloted") {
      if (validateClaimSignoff(evidence.signoff).length > 0) {
        const forged =
          evidence.signoff !== undefined &&
          typeof evidence.signoff === "object" &&
          evidence.signoff !== null;
        return {
          promoted: false,
          level: current.level,
          reason: forged ? "CLAIM-SIGNOFF-FORGED" : "CLAIM-PROMOTION-DENIED",
        };
      }
      const next: ClaimRule = {
        ...current,
        level: "user-signed",
        signoff: { ...(evidence.signoff as ClaimUserSignoff) },
      };
      this.rules.set(id, next);
      return { promoted: true, level: "user-signed", reason: "CLAIM-RULE-USER-SIGNED" };
    }
    if (current.level === "user-signed") {
      const pilotHeld =
        typeof current.pilotRunRef === "string" && current.pilotRunRef.length > 0;
      const signoffHeld = current.signoff !== undefined;
      const pilotSupplied =
        typeof evidence.pilotRunRef === "string" && evidence.pilotRunRef.length > 0;
      const signoffSupplied =
        evidence.signoff !== undefined && validateClaimSignoff(evidence.signoff).length === 0;
      if (evidence.signoff !== undefined && !signoffSupplied) {
        return { promoted: false, level: current.level, reason: "CLAIM-SIGNOFF-FORGED" };
      }
      if ((pilotHeld || pilotSupplied) && (signoffHeld || signoffSupplied)) {
        const next: ClaimRule = {
          ...current,
          level: "blocking",
          ...(pilotSupplied ? { pilotRunRef: evidence.pilotRunRef as string } : {}),
          ...(signoffSupplied ? { signoff: { ...(evidence.signoff as ClaimUserSignoff) } } : {}),
          promotedAt: now ?? new Date().toISOString(),
        };
        this.rules.set(id, next);
        return { promoted: true, level: "blocking", reason: "CLAIM-RULE-BLOCKING" };
      }
      return { promoted: false, level: current.level, reason: "CLAIM-PROMOTION-DENIED" };
    }
    return { promoted: false, level: current.level, reason: "CLAIM-PROMOTION-DENIED" };
  }

  blockingRules(): ClaimRule[] {
    return [...this.rules.values()].filter((rule) => rule.level === "blocking");
  }

  snapshot(): ClaimRuleSnapshot {
    return {
      version: 1,
      rules: [...this.rules.values()].map((rule) => ({
        ...rule,
        categories: [...rule.categories],
        ...(rule.signoff === undefined ? {} : { signoff: { ...rule.signoff } }),
      })),
    };
  }

  restore(snapshot: ClaimRuleSnapshot): void {
    if (snapshot.version !== 1) throw new Error("unsupported claim registry snapshot");
    const revived = new Map<string, ClaimRule>();
    for (const rule of snapshot.rules) {
      const shaped =
        rule !== undefined &&
        rule !== null &&
        typeof rule === "object" &&
        typeof (rule as { id?: unknown }).id === "string" &&
        ((rule as { id?: unknown }).id as string).length > 0 &&
        Array.isArray((rule as { categories?: unknown }).categories) &&
        ((rule as { categories?: unknown }).categories as unknown[]).every((c) =>
          (FRESH_FACT_CATEGORIES as readonly string[]).includes(c as string),
        ) &&
        ["proposed", "piloted", "user-signed", "blocking"].includes(
          (rule as { level?: unknown }).level as string,
        );
      if (!shaped) {
        this.rules.clear();
        throw new Error("malformed claim registry snapshot");
      }
      const typed = rule as ClaimRule;
      if (typed.signoff !== undefined && validateClaimSignoff(typed.signoff).length > 0) {
        this.rules.clear();
        throw new Error("malformed claim registry snapshot");
      }
      // Evidence invariant (F15-RD-06): the ladder earns blocking only via
      // pilot evidence plus the explicit user sign-off. A restored
      // blocking-level rule without both is malformed — fail-closed, never
      // loaded (a hand-crafted snapshot cannot mint blocking).
      if (typed.level === "blocking") {
        const pilotHeld =
          typeof typed.pilotRunRef === "string" && typed.pilotRunRef.length > 0;
        if (!pilotHeld || validateClaimSignoff(typed.signoff).length > 0) {
          this.rules.clear();
          throw new Error("malformed claim registry snapshot");
        }
      }
      if (revived.has(typed.id)) {
        this.rules.clear();
        throw new Error("malformed claim registry snapshot");
      }
      revived.set(typed.id, {
        ...typed,
        categories: [...typed.categories],
        ...(typed.signoff === undefined ? {} : { signoff: { ...typed.signoff } }),
      });
    }
    this.rules.clear();
    for (const [id, rule] of revived) this.rules.set(id, rule);
  }
}

/**
 * Registry consult (F15-RD-06): a blocking-level rule's findings block the
 * review; everything else is report-only. A rule matches a finding on a
 * shared category (an empty rule scope is a catch-all). No blocking rules,
 * or no findings, is report-only — never a block.
 */
export function claimsBlockReview(
  findings: readonly ClaimFinding[],
  registry: ClaimRuleRegistry,
): { blocking: boolean; reason: string; ruleIds: string[] } {
  const blocking = registry.blockingRules();
  if (findings.length === 0 || blocking.length === 0) {
    return { blocking: false, reason: "CLAIM-REPORT-ONLY", ruleIds: [] };
  }
  const fired = blocking.filter(
    (rule) =>
      rule.categories.length === 0 ||
      findings.some((finding) => finding.categories.some((c) => rule.categories.includes(c))),
  );
  if (fired.length === 0) return { blocking: false, reason: "CLAIM-REPORT-ONLY", ruleIds: [] };
  return {
    blocking: true,
    reason: "CLAIM-BLOCKING-RULE-FIRED",
    ruleIds: fired.map((rule) => rule.id),
  };
}

/** One claim finding as a review-report entry (F15-RD-05): the findings join
 * the report beside the lens findings (never trapped in one line). */
export interface ClaimReportEntry {
  readonly id: string;
  readonly severity: "concern";
  readonly text: string;
}

export function claimReportEntries(findings: readonly ClaimFinding[]): ClaimReportEntry[] {
  return findings.map((finding) => ({
    id: `claim-${finding.position}`,
    severity: "concern" as const,
    text: finding.disclosure ?? `${NO_SOURCE_FOUND_DISCLOSURE} for: ${finding.claim}`,
  }));
}
