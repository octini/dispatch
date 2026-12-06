// F17-VL-03 vision-capable SKU flags, Stage A (dispatch-9hw).
//
// Authority: docs/PIN-RECORD.md section 10.3 (F17-VL-03 image_input,
// lines 397-405) + the SCHED-08 confirm (lines 241-247) + the 10.2
// refinement note (lines 363-365) + the live-multimodal TTP leg
// (.tgo/dispatch-ttp/progress.md:73-77).
//
// Config-data, never kernel: the table is a BUILD-PIN FACT owned by the
// F7 live picker (PS-SEAM-08, vision-lane.md:173); the kernel
// (vision.ts) takes injected booleans and asserts no SKU fact
// in-module. The plugin option (services.visionModelFlags) is the
// user-level override — when absent, the table stands. Unknown models
// read NOT vision-capable (fail-closed: the absent flag = incapable,
// never assumed capable).
//
// Verified column: sol VERIFIED per the OpenAI model page
// (PIN-RECORD.md:246); glm-5.3-flash VERIFIED live 2026-10-02 (the
// orchestrator read the screenshot directly; PIN-RECORD.md:405).
// Terra, luna, spark, and both mimo SKUs are PIN-RECORD YES assertions
// with no live 2.4.4 image evidence (the digest GAPS) — recorded here
// as unverified, never upgraded by hand.

/** One per-model vision flag: capability plus whether live evidence backs it. */
export interface VisionModelFlag {
  readonly visionCapable: boolean;
  readonly verified: boolean;
}

/** The PIN-RECORD 10.3 table as config-data (frozen; override by merge). */
export const VISION_MODEL_FLAGS: Readonly<Record<string, VisionModelFlag>> = Object.freeze({
  "gpt-5.6-sol": { visionCapable: true, verified: true },
  "gpt-5.6-terra": { visionCapable: true, verified: false },
  "gpt-5.6-luna": { visionCapable: true, verified: false },
  "muse-spark-1.3-contributor": { visionCapable: true, verified: false },
  "mimo-v2.6-pro": { visionCapable: true, verified: false },
  "mimo-v2.6-flash": { visionCapable: true, verified: false },
  "glm-5.3-flash": { visionCapable: true, verified: true },
});

/** User-level override: per-field, per-model; unknown models ADD entries. */
export interface VisionModelFlagOverride {
  readonly visionCapable?: boolean;
  readonly verified?: boolean;
}

/** Merge the user override over a table copy; the base table never mutates.
 *
 * Override keys normalize to lowercase (the lookup path lowercases via
 * modelSkuOf, so an override keyed `GPT-5.6-Sol` must hit `gpt-5.6-sol`).
 * A malformed entry value (null, non-object, or non-boolean fields) is
 * SKIPPED — the table stands for that model; the plugin discloses the skip
 * as `vision.pin.override-invalid` and the pin still asserts from the table. */
export function resolveVisionModelFlags(
  overrides?: Readonly<Record<string, VisionModelFlagOverride>>,
  base: Readonly<Record<string, VisionModelFlag>> = VISION_MODEL_FLAGS,
): Readonly<Record<string, VisionModelFlag>> {
  const merged: Record<string, VisionModelFlag> = {};
  for (const [model, flag] of Object.entries(base)) merged[model] = { ...flag };
  if (overrides !== undefined && overrides !== null && typeof overrides === "object") {
    for (const [model, override] of Object.entries(overrides)) {
      // Stage B rider: override keys canonicalize via modelSkuOf (the same
      // normalizer as the lookup path) — a provider-prefixed or
      // #variant-suffixed key hits its bare SKU. An empty-after-normalize
      // key is skipped (never an empty-table entry).
      const key = modelSkuOf(model);
      if (key.length === 0) continue;
      if (override === null || typeof override !== "object" || Array.isArray(override)) continue;
      const candidate = override as VisionModelFlagOverride;
      if (
        (candidate.visionCapable !== undefined && typeof candidate.visionCapable !== "boolean") ||
        (candidate.verified !== undefined && typeof candidate.verified !== "boolean")
      )
        continue;
      const prior = merged[key] ?? { visionCapable: false, verified: false };
      merged[key] = {
        visionCapable: candidate.visionCapable ?? prior.visionCapable,
        verified: candidate.verified ?? prior.verified,
      };
    }
  }
  return Object.freeze(merged);
}

/** Reduce an assignment string to its bare SKU id for the flags lookup:
 * strip the provider prefix (`provider/model`), the `#variant` suffix
 * (the F7 variant rule), and a trailing ` (...)` qualifier (work-path
 * Copilot display names); lowercase. Never invents: an unlisted SKU
 * stays unlisted (fail-closed at lookup). */
export function modelSkuOf(assignment: string): string {
  let sku = assignment.trim();
  const slash = sku.lastIndexOf("/");
  if (slash >= 0) sku = sku.slice(slash + 1);
  const hash = sku.indexOf("#");
  if (hash >= 0) sku = sku.slice(0, hash);
  sku = sku.replace(/\s*\(.*\)\s*$/, "").trim();
  return sku.toLowerCase();
}

/** Fail-closed SKU lookup: an absent flag reads NOT vision-capable. */
export function visionCapableForSku(
  sku: string,
  flags: Readonly<Record<string, VisionModelFlag>> = VISION_MODEL_FLAGS,
): boolean {
  return flags[sku]?.visionCapable === true;
}

/** Assignment-string lookup (normalizes first, then the fail-closed lookup). */
export function visionCapableForAssignment(
  assignment: string,
  flags: Readonly<Record<string, VisionModelFlag>> = VISION_MODEL_FLAGS,
): boolean {
  if (assignment.trim() === "") return false;
  return visionCapableForSku(modelSkuOf(assignment), flags);
}
