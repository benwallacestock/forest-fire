import { describe, it, expect } from "vitest";
import { stateAtEod, bucketOf } from "./status-history";
import type { LinearIssue, LinearState } from "./types";

const todoState: LinearState = { id: "s_todo", name: "Todo", type: "unstarted" };
const inProgState: LinearState = { id: "s_ip", name: "In progress", type: "started" };
const reviewState: LinearState = { id: "s_rv", name: "In review", type: "started" };
const stagingState: LinearState = { id: "s_st", name: "In Staging", type: "started" };
const doneState: LinearState = { id: "s_done", name: "Done", type: "completed" };

function makeIssue(overrides: Partial<LinearIssue>): LinearIssue {
  return {
    id: "i1",
    identifier: "ABC-1",
    title: "Test",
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

describe("stateAtEod", () => {
  it("returns null for dates before the issue exists", () => {
    const i = makeIssue({ createdAt: "2026-05-18T09:00:00.000Z" });
    expect(stateAtEod(i, "2026-05-15")).toBeNull();
  });

  it("falls back to the issue's current state when no history exists", () => {
    const i = makeIssue({ state: inProgState });
    const s = stateAtEod(i, "2026-05-20");
    expect(s?.name).toBe("In progress");
  });

  it("uses the first event's fromState as the initial state before any events fire", () => {
    const i = makeIssue({
      createdAt: "2026-05-12T09:00:00.000Z",
      state: doneState,
      history: [
        { createdAt: "2026-05-19T10:00:00.000Z", fromState: todoState, toState: inProgState },
        { createdAt: "2026-05-20T15:00:00.000Z", fromState: inProgState, toState: doneState },
      ],
    });
    // On day before any events fired, should be the initial Todo state
    expect(stateAtEod(i, "2026-05-15")?.name).toBe("Todo");
  });

  it("walks events to find the state at a given date", () => {
    const i = makeIssue({
      createdAt: "2026-05-12T09:00:00.000Z",
      state: doneState,
      history: [
        { createdAt: "2026-05-18T10:00:00.000Z", fromState: todoState, toState: inProgState },
        { createdAt: "2026-05-19T14:00:00.000Z", fromState: inProgState, toState: reviewState },
        { createdAt: "2026-05-20T09:00:00.000Z", fromState: reviewState, toState: stagingState },
        { createdAt: "2026-05-21T11:00:00.000Z", fromState: stagingState, toState: doneState },
      ],
    });
    expect(stateAtEod(i, "2026-05-17")?.name).toBe("Todo");
    expect(stateAtEod(i, "2026-05-18")?.name).toBe("In progress");
    expect(stateAtEod(i, "2026-05-19")?.name).toBe("In review");
    expect(stateAtEod(i, "2026-05-20")?.name).toBe("In Staging");
    expect(stateAtEod(i, "2026-05-21")?.name).toBe("Done");
  });

  it("returns synthetic Cancelled state on/after cancellation date", () => {
    const i = makeIssue({
      canceledAt: "2026-05-20T11:00:00.000Z",
      state: { id: "x", name: "Cancelled", type: "canceled" },
    });
    expect(stateAtEod(i, "2026-05-19")?.name).toBe("Todo"); // before cancellation, initial state
    expect(stateAtEod(i, "2026-05-20")?.name).toBe("Cancelled");
    expect(stateAtEod(i, "2026-05-22")?.name).toBe("Cancelled");
  });

  it("treats archived issues as out of scope on/after archive date", () => {
    const i = makeIssue({ archivedAt: "2026-05-20T11:00:00.000Z" });
    expect(stateAtEod(i, "2026-05-21")).toBeNull();
  });
});

describe("bucketOf", () => {
  it("maps known state names to their buckets", () => {
    expect(bucketOf(doneState)).toBe("done");
    expect(bucketOf(stagingState)).toBe("staging");
    expect(bucketOf(reviewState)).toBe("review");
    expect(bucketOf(inProgState)).toBe("dev");
    expect(bucketOf({ id: "b", name: "Blocked", type: "started" })).toBe("blocked");
  });

  it("falls back by state type for unknown names", () => {
    expect(bucketOf({ id: "x", name: "Some Custom Done", type: "completed" })).toBe("done");
    expect(bucketOf({ id: "x", name: "Some Custom Working", type: "started" })).toBe("dev");
    expect(bucketOf({ id: "x", name: "Some Custom Pending", type: "unstarted" })).toBe("todo");
  });

  it("respects a custom name → bucket mapping", () => {
    const bucket = bucketOf(
      { id: "x", name: "QA", type: "started" },
      { byName: { QA: "review" } },
    );
    expect(bucket).toBe("review");
  });

  it("treats null/undefined as todo", () => {
    expect(bucketOf(null)).toBe("todo");
    expect(bucketOf(undefined)).toBe("todo");
  });
});
