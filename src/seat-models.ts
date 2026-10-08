// Seat-model bindings for spawns + seat self-knowledge. Authority: F7-MP-01/02
// (fixed assignments), F7-MP-03 (variant rule), PIN-RECORD 10.2 (variant
// floors/caps), PIN-RECORD SCHED-08 mimo map. Pure: no Pi imports, no IO.
//
// Provider bindings are LIVE-EVIDENCED only, never invented:
// - personal: opencode-go. Every personal-path primary resolves under it in
//   the live catalog cache (~/.pi/agent/models-store.json, read 2026-10-08,
//   ids only), and the dispatcher provider is live-observed opencode-go (the
//   probe session file model_change). Grade support per 10.2 + catalog maps.
// - work: NO provider string is evidenced in-repo (F7 names Copilot Business;
//   its Pi provider id is unpinned, F7-MP-10). Unqualified, never guessed.
import type { PresetPath, SeatId } from "./config.js";
import * as dispatcher from "./seats/dispatcher.js";
import * as writer from "./seats/writer.js";
import * as seeker from "./seats/seeker.js";
import * as expert from "./seats/expert.js";

const SEATS = { dispatcher, writer, seeker, expert } as const;

/** Personal-path provider, live-evidenced (see header). */
export const PERSONAL_PROVIDER = "opencode-go" as const;

/** Provider for a preset, or null when unpinned (F7-MP-10: never invented). */
export function providerForPreset(preset: PresetPath): string | null {
  return preset === "personal" ? PERSONAL_PROVIDER : null;
}

/** Preset for the orchestrator's provider (host-side, never caller-supplied).
 * opencode-go is the personal path (F7 + live session); the presets are a
 * closed union (config.ts), so any other provider means work. Absent provider
 * reads as the live default (personal) — production sessions always carry one. */
export function presetForOrchestratorProvider(provider: string | undefined): PresetPath {
  if (provider === undefined) return "personal";
  return provider === PERSONAL_PROVIDER ? "personal" : "work";
}

/** Mimo SKUs take no graded effort (PIN-RECORD 10.2; the ModelPin variant
 * note in config.ts): thinking.type enabled/disabled only, low/medium/high
 * accepted no-op, xhigh/max unsupported. No --thinking suffix ever. */
const MIMO_NO_GRADED_EFFORT = ["mimo-v2.6-pro", "mimo-v2.6-flash"] as const;

const VALID_THINKING = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export interface SeatSpawnTarget {
  provider: string;
  skuId: string;
  /** Graded variant where supported; absent = model default (mimo
   * enabled-state; never an invalid string — an invalid level would clamp to
   * off downstream, so ungraded variants stay omitted, never passed). */
  thinking?: string;
}

/** Qualified spawn target from the seat config, or null when the preset has
 * no evidenced provider binding (work today): the spawn falls back to the
 * orchestrator's model WITH DISCLOSURE, never silent. */
export function seatSpawnTarget(seat: SeatId, preset: PresetPath): SeatSpawnTarget | null {
  const provider = providerForPreset(preset);
  if (provider === null) return null;
  const pin = SEATS[seat].models[preset].primary;
  if ((MIMO_NO_GRADED_EFFORT as readonly string[]).includes(pin.skuId)) {
    return { provider, skuId: pin.skuId };
  }
  const thinking = (VALID_THINKING as readonly string[]).includes(pin.variant) ? pin.variant : undefined;
  return thinking === undefined ? { provider, skuId: pin.skuId } : { provider, skuId: pin.skuId, thinking };
}

/** Fallback disclosure (never silent): names the seat, preset, and the
 * configured SKU the spawn could not qualify. */
export function seatFallbackDisclosure(seat: SeatId, preset: PresetPath): string {
  const pin = SEATS[seat].models[preset].primary;
  return `${seat} seat model unqualified for ${preset} (model ${pin.skuId} has no evidenced provider binding, F7-MP-10): spawned on the orchestrator model instead — disclosed, never silent`;
}

/** Identity line for the seat prompt: states the seat's model + provider from
 * the seat config, so every seat self-reports WITHOUT env access (the
 * envelope stays unchanged; the prompt is the vehicle). */
export function seatIdentityLine(seat: SeatId, preset: PresetPath): string {
  const pin = SEATS[seat].models[preset].primary;
  const provider = providerForPreset(preset);
  return provider !== null
    ? `model: ${pin.skuId}, provider: ${provider}`
    : `model: ${pin.skuId} (unqualified — running orchestrator default), provider: undisclosed`;
}
