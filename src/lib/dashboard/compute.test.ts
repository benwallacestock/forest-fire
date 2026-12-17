import { describe, it, expect } from "vitest";
import { computeSnapshot, ragFromPercents } from "./compute";
import type { DashboardConfig } from "./types";
import type { Person } from "../people/types";
import type { LinearIssue, LinearState } from "../linear/types";

const todoState: LinearState = { id: "s_todo", name: "Todo", type: "unstarted" };
const doneState: LinearState = { id: "s_done", name: "Done", type: "completed" };

function issue(overrides: Partial<LinearIssue>): LinearIssue {
  return {
    id: "i1",
    identifier: "ABC-1",
    title: "",
    url: "",
    estimate: 1,
    priority: 0,
    priorityLabel: null,
    createdAt: "2026-05-12T09:00:00.000Z",
    startedAt: null,
    completedAt: null,
    archivedAt: null,
    canceledAt: null,
    state: todoState,
    parent: null,
    history: [],
    ...overrides,
  };
}

const alice: Person = { id: "p1", name: "Alice", weeklySchedule: [1, 2, 3, 4, 5], holidays: [] };
const bob: Person = { id: "p2", name: "Bob", weeklySchedule: [1, 2, 3, 4, 5], holidays: [] };

const baseConfig: DashboardConfig = {
  id: "d1",
  name: "Test Dashboard",
  scope: { mode: "milestone", projectId: "p1", milestoneId: "m1" },
  startDate: "2026-05-18",
  targetDate: "2026-05-22",
  peopleAssignments: [{ personId: "p1" }, { personId: "p2" }],
  brandColor: "#103930",
};

describe("ragFromPercents", () => {
  it("returns green when actual is within 5pp of expected", () => {
    expect(ragFromPercents(45, 50)).toBe("green");
    expect(ragFromPercents(60, 50)).toBe("green");
  });
  it("returns amber when behind 5–20pp", () => {
    expect(ragFromPercents(35, 50)).toBe("amber");
    expect(ragFromPercents(31, 50)).toBe("amber");
  });
  it("returns red when behind more than 20pp", () => {
    expect(ragFromPercents(20, 50)).toBe("red");
  });
});

describe("computeSnapshot", () => {
  it("zero shipped, full backlog at start of project", () => {
    const issues = [
      issue({ id: "a", estimate: 2, state: todoState }),
      issue({ id: "b", estimate: 3, state: todoState }),
    ];
    const snap = computeSnapshot(baseConfig, [alice, bob], issues, "2026-05-18");
    expect(snap.totalPts).toBe(5);
    expect(snap.shippedPts).toBe(0);
    expect(snap.actualPct).toBe(0);
    expect(snap.expectedPct).toBe(20);
    expect(snap.rag).toBe("red");
  });

  it("on pace = green", () => {
    const issues = [
      issue({
        id: "a",
        estimate: 2,
        state: doneState,
        history: [{ createdAt: "2026-05-18T10:00:00Z", fromState: todoState, toState: doneState }],
      }),
      issue({
        id: "b",
        estimate: 1,
        state: doneState,
        history: [{ createdAt: "2026-05-19T10:00:00Z", fromState: todoState, toState: doneState }],
      }),
      issue({ id: "c", estimate: 2, state: todoState }),
    ];
    const snap = computeSnapshot(baseConfig, [alice, bob], issues, "2026-05-20");
    expect(snap.shippedPts).toBe(3);
    expect(snap.totalPts).toBe(5);
    expect(snap.actualPct).toBe(60);
    expect(snap.expectedPct).toBe(60);
    expect(snap.rag).toBe("green");
  });

  it("accounts for part-time team members via capacity", () => {
    const issues = [
      issue({
        id: "a", estimate: 2, state: doneState,
        history: [{ createdAt: "2026-05-18T10:00:00Z", fromState: todoState, toState: doneState }],
      }),
      issue({
        id: "b", estimate: 1, state: doneState,
        history: [{ createdAt: "2026-05-19T10:00:00Z", fromState: todoState, toState: doneState }],
      }),
      issue({ id: "c", estimate: 2, state: todoState }),
    ];
    const cfg = { ...baseConfig, peopleAssignments: [{ personId: "p1" }] };
    const snap = computeSnapshot(cfg, [alice], issues, "2026-05-20");
    expect(snap.expectedPct).toBe(60);
    expect(snap.actualPct).toBe(60);
    expect(snap.rag).toBe("green");
  });

  it("excludes issues created after asOf from scope", () => {
    const issues = [
      issue({ id: "a", estimate: 2, createdAt: "2026-05-18T10:00:00Z" }),
      issue({ id: "b", estimate: 3, createdAt: "2026-05-20T10:00:00Z" }),
    ];
    const snap = computeSnapshot(baseConfig, [alice, bob], issues, "2026-05-18");
    expect(snap.totalPts).toBe(2);
  });

  it("excludes cancelled/archived issues on/after their action date", () => {
    const issues = [
      issue({ id: "a", estimate: 2, canceledAt: "2026-05-19T10:00:00Z" }),
      issue({ id: "b", estimate: 3 }),
    ];
    const snap = computeSnapshot(baseConfig, [alice, bob], issues, "2026-05-20");
    expect(snap.totalPts).toBe(3);
  });

  it("uses capacityRatio for expected (capacity, not raw day count)", () => {
    // Bob is off Wednesday — capacity dips for that day.
    const bobWithHoliday = { ...bob, holidays: [{ start: "2026-05-20", end: "2026-05-20" }] };
    const issues = [issue({ id: "a", estimate: 5 })];
    const snap = computeSnapshot(baseConfig, [alice, bobWithHoliday], issues, "2026-05-20");
    // 5 working days × 2 people - 1 (Bob Wed off) = 9 total
    // By EOD Wed: Mon(2) + Tue(2) + Wed(1) = 5 used
    expect(snap.totalDays).toBe(5);
    expect(snap.capacityTotal).toBe(9);
    expect(snap.capacityUsed).toBe(5);
  });
});
