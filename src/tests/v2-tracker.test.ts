// Phase-3 battery: the visual tracker (F18 port).
//
// Authority: PLAN section 8, Phase 3 (tracker) + F18-VT-01 … F18-VT-10.
// Pi-era src/ is untouched. No `bd` subprocess, no TUI, no polling: the
// selection, contents, cadence, and error rules over injected records.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_STORE_TEXT,
  SESSION_REFRESH_HOOKS,
  assertProjectScope,
  attemptPanelAction,
  attemptSeatPanelMutation,
  attemptWidening,
  buildBoard,
  buildStatusline,
  decidePlacement,
  decideTrackerRetry,
  emptyStoreText,
  expandDeps,
  fallbackDisclosure,
  manualRefreshAvailable,
  outsideEventRefresh,
  pickNextReady,
  refreshesOnEvent,
  renderTrackerError,
  type TrackerIssue,
} from "../v2/tracker.js";

const A: TrackerIssue = { id: "a", title: "old", status: "ready", assignee: "u", priority: 1, readyRank: 0, ageDays: 9 };
const B: TrackerIssue = { id: "b", title: "new", status: "ready", assignee: "u", priority: 1, readyRank: 0, ageDays: 1 };
const C: TrackerIssue = { id: "c", title: "later", status: "ready", assignee: "u", priority: 2, readyRank: 1, ageDays: 30 };

describe("SCOPE F18-VT-06: current-project store only", () => {
  it("same project passes; cross-project view is refused", () => {
    assert.doesNotThrow(() => assertProjectScope("dispatch", "dispatch"));
    assert.throws(() => assertProjectScope("dispatch", "other"), /cross-project/);
  });
});

describe("READ-ONLY F18-VT-03/04: panel shows without touching", () => {
  it("panel claim/close/defer are refused to the F4-Q3 prose path", () => {
    for (const action of ["claim", "close", "defer"] as const) {
      assert.throws(() => attemptPanelAction(action), /read-only in v1/);
    }
  });

  it("no seat ever mutates through the panel", () => {
    assert.throws(() => attemptSeatPanelMutation("writer", "claim"), /never mutate/);
    assert.throws(() => attemptSeatPanelMutation("dispatcher", "close"), /typed-tools-only/i);
  });
});

describe("STATUSLINE F18-VT-01: open count plus bd-ready-order next ready", () => {
  it("open count covers non-closed; next ready follows bd ready order", () => {
    const line = buildStatusline([A, B, C, { id: "z", title: "done", status: "closed", assignee: "u", priority: 0 }], "t0");
    assert.equal(line.openCount, 3);
    assert.equal(line.nextReady?.id, "a");
  });

  it("equal rank breaks by disclosed age tie-break, oldest first", () => {
    assert.equal(pickNextReady([B, A])?.id, "a");
  });

  it("empty ready list yields no next-ready, not an error", () => {
    assert.equal(pickNextReady([]), null);
    const line = buildStatusline([], "t0");
    assert.equal(line.openCount, 0);
    assert.equal(line.nextReady, null);
  });

  it("statusline carries the last-refreshed indicator", () => {
    assert.equal(buildStatusline([A], "2026-10-14T00:00:00Z").lastRefreshed, "2026-10-14T00:00:00Z");
  });
});

describe("BOARD F18-VT-02: lean lists, current highlight, bounded deps, edge states", () => {
  const issues: TrackerIssue[] = [
    { id: "o", title: "open", status: "open", assignee: "u", priority: 2 },
    A,
    { id: "x", title: "blocked", status: "blocked", assignee: "u", priority: 3 },
  ];

  it("open/ready/blocked lists render with the board indicator", () => {
    const board = buildBoard(issues, null, null, "t1");
    assert.deepEqual(board.open.map((i) => i.id), ["o"]);
    assert.deepEqual(board.ready.map((i) => i.id), ["a"]);
    assert.deepEqual(board.blocked.map((i) => i.id), ["x"]);
    assert.equal(board.lastRefreshed, "t1");
  });

  it("current task highlights with its progress-file path", () => {
    const board = buildBoard(issues, "a", ".tgo/a/progress.md", "t1");
    assert.equal(board.current?.issue.id, "a");
    assert.equal(board.current?.progressFile, ".tgo/a/progress.md");
  });

  it("zero current renders no highlight; missing progress file renders absent", () => {
    assert.equal(buildBoard(issues, null, null, "t1").current, null);
    assert.equal(buildBoard(issues, "a", null, "t1").current?.progressFile, null);
  });

  it("empty store renders its disclosed state", () => {
    assert.equal(emptyStoreText(), "no issues");
    assert.equal(EMPTY_STORE_TEXT, "no issues");
  });

  it("dep chain expands issue to deps; no deps is an empty chain", () => {
    const expanded = expandDeps("a", { a: ["b"], b: ["c"], c: [] }, 5);
    assert.deepEqual([...expanded.chain], ["b", "c"]);
    assert.equal(expanded.truncated, false);
    assert.deepEqual([...expandDeps("solo", {}, 5).chain], []);
  });

  it("deep graphs truncate at the disclosed bound; cycles never loop", () => {
    const deep = expandDeps("a", { a: ["b"], b: ["c"], c: ["d"], d: [] }, 1);
    assert.equal(deep.truncated, true);
    const cyclic = expandDeps("a", { a: ["b"], b: ["a"] }, 5);
    assert.deepEqual([...cyclic.chain], ["b"]);
    assert.equal(cyclic.truncated, true);
  });

  it("charts and history are refused: the lean contract holds", () => {
    assert.throws(() => attemptWidening("charts"), /lean v1 contract/);
    assert.throws(() => attemptWidening("history"), /lean v1 contract/);
  });
});

describe("CADENCE F18-VT-05: session events plus manual, no polling", () => {
  it("documented session hooks refresh; outside hooks wait", () => {
    assert.deepEqual([...SESSION_REFRESH_HOOKS], ["session_start", "tool_call", "tool_result"]);
    for (const hook of SESSION_REFRESH_HOOKS) assert.equal(refreshesOnEvent(hook), true);
    assert.equal(refreshesOnEvent("idle_poll"), false);
  });

  it("outside-event changes wait for manual or the next event", () => {
    assert.equal(outsideEventRefresh(), "wait-manual-or-next-event");
  });

  it("manual refresh always works, independent of the retry cap", () => {
    assert.equal(manualRefreshAvailable(false), true);
    assert.equal(manualRefreshAvailable(true), true);
  });
});

describe("GATE F18-VT-08: prototype decides placement; fallback disclosed", () => {
  it("passing visible prototype adopts the panel; anything else falls back", () => {
    assert.equal(decidePlacement(true, true), "panel");
    assert.equal(decidePlacement(false, true), "rendered-fallback");
    assert.equal(decidePlacement(true, false), "rendered-fallback");
  });

  it("fallback disclosure is never a silent downgrade", () => {
    assert.match(fallbackDisclosure(), /disclosed/);
  });
});

describe("ERROR F18-VT-09: explicit state with bounded backoff retry", () => {
  it("unreadable store renders an explicit error state, never blank", () => {
    const state = renderTrackerError("beads store unreadable", 0, 3);
    assert.equal(state.error, true);
    assert.equal(state.message, "beads store unreadable");
    assert.throws(() => renderTrackerError("  ", 0, 3), /blank error state/);
  });

  it("backoff retry stops at the build-pinned cap", () => {
    assert.equal(decideTrackerRetry(0, 3), "retry");
    assert.equal(decideTrackerRetry(2, 3), "retry");
    assert.equal(decideTrackerRetry(3, 3), "exhausted");
  });
});
