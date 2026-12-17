import { beforeEach, describe, it, expect } from "vitest";
import {
  loadDashboards,
  saveDashboards,
  upsertDashboard,
  deleteDashboard,
  loadPeople,
  upsertPerson,
  deletePerson,
  loadLinearAuth,
  saveLinearAuth,
} from "./local-storage";
import type { DashboardConfig } from "../dashboard/types";
import type { Person } from "../people/types";

const cfg = (id: string, name = "Test"): DashboardConfig => ({
  id,
  name,
  scope: { mode: "milestone", projectId: "p", milestoneId: "m" },
  startDate: "2026-05-18",
  targetDate: "2026-05-22",
  peopleAssignments: [],
  brandColor: "#103930",
});

const person = (id: string, name = "Person"): Person => ({
  id, name, weeklySchedule: [1, 2, 3, 4, 5], holidays: [],
});

describe("dashboards storage", () => {
  beforeEach(() => localStorage.clear());

  it("returns [] when empty", () => {
    expect(loadDashboards()).toEqual([]);
  });

  it("upsert inserts new and updates existing", () => {
    upsertDashboard(cfg("a", "Original"));
    expect(loadDashboards()).toHaveLength(1);
    upsertDashboard(cfg("a", "Updated"));
    expect(loadDashboards()[0].name).toBe("Updated");
    upsertDashboard(cfg("b"));
    expect(loadDashboards()).toHaveLength(2);
  });

  it("deleteDashboard removes by id", () => {
    saveDashboards([cfg("a"), cfg("b")]);
    deleteDashboard("a");
    expect(loadDashboards().map((d) => d.id)).toEqual(["b"]);
  });

  it("recovers gracefully from corrupt JSON", () => {
    localStorage.setItem("forestfire.dashboards.v1", "{not json");
    expect(loadDashboards()).toEqual([]);
  });
});

describe("people storage", () => {
  beforeEach(() => localStorage.clear());

  it("upserts and deletes people", () => {
    upsertPerson(person("p1", "Alice"));
    upsertPerson(person("p2", "Bob"));
    expect(loadPeople()).toHaveLength(2);
    upsertPerson({ ...person("p1"), name: "Alice Renamed" });
    expect(loadPeople().find((p) => p.id === "p1")?.name).toBe("Alice Renamed");
    deletePerson("p2");
    expect(loadPeople().map((p) => p.id)).toEqual(["p1"]);
  });
});

describe("Linear connection storage", () => {
  beforeEach(() => localStorage.clear());

  it("save + load round-trip", () => {
    saveLinearAuth({ kind: "apiKey", token: "lin_api_abc" });
    expect(loadLinearAuth()).toEqual({ kind: "apiKey", token: "lin_api_abc" });
  });

  it("null clears the stored connection", () => {
    saveLinearAuth({ kind: "oauth", token: "abc", refreshToken: "def" });
    saveLinearAuth(null);
    expect(loadLinearAuth()).toBeNull();
  });

  it("forgets a sign-in kept in the old shape", () => {
    localStorage.setItem("forestfire.linear.oauth.v1", JSON.stringify({ accessToken: "abc" }));
    expect(loadLinearAuth()).toBeNull();
    expect(localStorage.getItem("forestfire.linear.oauth.v1")).toBeNull();
  });
});
