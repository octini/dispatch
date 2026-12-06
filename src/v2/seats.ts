// Phase-2 scaffold: the four Dispatch seat configs for the V2 port.
//
// Authority: docs/DECISIONS.md latest-decision amendment A (product/seat
// names), amendment D (Beads + artifact authority), amendment B (Expert two
// modes), F1Q9 ceilings (3 Writers, 3 Seekers, 2 Experts; machine-wide cap 8).
// Model pins are intentionally absent: F7 Pi-era pins do not transfer to V2;
// exact SKUs re-pin via the live picker at build (REQUIREMENTS-F10-F18 A5).

import { visionCapableForAssignment, type VisionModelFlag } from "./vision-flags.js";

export type SeatId = "dispatcher" | "writer" | "seeker" | "expert";

/**
 * Shell surface per seat (Q38 + F2-PE-07/F2-PE-12 + permissions.md §2.5):
 * the Dispatcher is typed-tools-only (exclusive Beads mutation via typed
 * validated host tools, never shell); Seeker/Expert hold the read-only
 * allowlist for useful gaps; the Writer holds the broader shell.
 */
export type SeatShellPolicy = "typed-tools-only" | "read-only-allowlist" | "broader-shell";

export interface SeatConfig {
  readonly id: SeatId;
  /** What the seat plans, finds, applies, or reviews. */
  readonly role: string;
  /** Shell surface for this seat (Q38 per-seat policy). */
  readonly shellPolicy: SeatShellPolicy;
  /** Whether the seat may edit project artifacts (Writer only).
   * Descriptive source of truth (dispatch-npj Part 2): this flag enforces
   * nothing by itself. Enforcement lives in agents.ts `SEAT_PERMISSIONS`
   * (the edit deny derives from this flag via `editDenyFor`) and in the
   * plugin `permission.evaluate` gate (authority-gate.ts shell policy via
   * `shellPolicyForAgent`, which reads the same seat table). */
  readonly editsProjectArtifacts: boolean;
  /** Beads lifecycle mutation authority (Dispatcher only, typed tools). */
  readonly beadsLifecycleMutation: boolean;
  /** Scoped Beads reads permitted. */
  readonly beadsRead: boolean;
}

export const DISPATCH_SEATS: readonly SeatConfig[] = [
  {
    id: "dispatcher",
    role: "Plans and orchestrates; holds Beads lifecycle authority; single conversation entry.",
    shellPolicy: "typed-tools-only",
    editsProjectArtifacts: false,
    beadsLifecycleMutation: true,
    beadsRead: true,
  },
  {
    id: "writer",
    role: "Sole agent editing project artifacts; applies Dispatcher-authored specs unchanged.",
    shellPolicy: "broader-shell",
    editsProjectArtifacts: true,
    beadsLifecycleMutation: false,
    beadsRead: true,
  },
  {
    id: "seeker",
    role: "Research and documentation drafts; read-only on project artifacts.",
    shellPolicy: "read-only-allowlist",
    editsProjectArtifacts: false,
    beadsLifecycleMutation: false,
    beadsRead: true,
  },
  {
    id: "expert",
    role: "Independent review and complex-problem consultation; read-only; proactive consult plus blocked-work escalation, never nested delegation.",
    shellPolicy: "read-only-allowlist",
    editsProjectArtifacts: false,
    beadsLifecycleMutation: false,
    beadsRead: true,
  },
];

export function seatConfig(id: SeatId): SeatConfig {
  const found = DISPATCH_SEATS.find((s) => s.id === id);
  if (found === undefined) throw new Error(`unknown seat: ${id}`);
  return found;
}

/** F17-VL-03 Stage A (dispatch-9hw): derive a seat's vision capability
 * from its model assignment (the F7 hmq per-agent model fields) through
 * the flags table. Config-driven: when the seat's model changes, the
 * capability re-derives. Fail-closed: an absent or unknown model reads
 * NOT vision-capable (the absent flag = incapable). */
export function seatVisionCapable(
  seat: SeatId,
  modelAssignments: Readonly<Record<SeatId, string>>,
  flags?: Readonly<Record<string, VisionModelFlag>>,
): boolean {
  const assignment = modelAssignments[seat];
  if (typeof assignment !== "string" || assignment.length === 0) return false;
  return visionCapableForAssignment(assignment, flags);
}
