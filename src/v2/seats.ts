// Phase-2 scaffold: the four Dispatch seat configs for the V2 port.
//
// Authority: docs/DECISIONS.md latest-decision amendment A (product/seat
// names), amendment D (Beads + artifact authority), amendment B (Expert two
// modes), F1Q9 ceilings (3 Writers, 3 Seekers, 2 Experts; machine-wide cap 8).
// Model pins are intentionally absent: F7 Pi-era pins do not transfer to V2;
// exact SKUs re-pin via the live picker at build (REQUIREMENTS-F10-F18 A5).

export type SeatId = "dispatcher" | "writer" | "seeker" | "expert";

export interface SeatConfig {
  readonly id: SeatId;
  /** What the seat plans, finds, applies, or reviews. */
  readonly role: string;
  /** Whether the seat may edit project artifacts (Writer only). */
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
    editsProjectArtifacts: false,
    beadsLifecycleMutation: true,
    beadsRead: true,
  },
  {
    id: "writer",
    role: "Sole agent editing project artifacts; applies Dispatcher-authored specs unchanged.",
    editsProjectArtifacts: true,
    beadsLifecycleMutation: false,
    beadsRead: true,
  },
  {
    id: "seeker",
    role: "Research and documentation drafts; read-only on project artifacts.",
    editsProjectArtifacts: false,
    beadsLifecycleMutation: false,
    beadsRead: true,
  },
  {
    id: "expert",
    role: "Independent review and complex-problem consultation; read-only; proactive consult plus blocked-work escalation, never nested delegation.",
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
