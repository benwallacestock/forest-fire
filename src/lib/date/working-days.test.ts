import { describe, it, expect } from "vitest";
import {
  isWorkingDay,
  workingDaysBetween,
  workingDaysBefore,
  workingDaysAfter,
} from "./working-days";

describe("isWorkingDay", () => {
  it("treats Mon–Fri as working days", () => {
    expect(isWorkingDay("2026-05-18")).toBe(true); // Monday
    expect(isWorkingDay("2026-05-22")).toBe(true); // Friday
  });

  it("treats Sat/Sun as non-working", () => {
    expect(isWorkingDay("2026-05-23")).toBe(false); // Saturday
    expect(isWorkingDay("2026-05-24")).toBe(false); // Sunday
  });

  it("excludes specified holiday dates", () => {
    expect(isWorkingDay("2026-05-25", { holidays: ["2026-05-25"] })).toBe(
      false,
    );
  });

  it("supports a custom working-week (e.g. Tue–Sat)", () => {
    expect(isWorkingDay("2026-05-23", { workingDaysOfWeek: [2, 3, 4, 5, 6] }))
      .toBe(true); // Saturday counts
    expect(isWorkingDay("2026-05-18", { workingDaysOfWeek: [2, 3, 4, 5, 6] }))
      .toBe(false); // Monday excluded
  });
});

describe("workingDaysBetween", () => {
  it("returns Mon–Fri days inclusive of start and end", () => {
    const days = workingDaysBetween("2026-05-18", "2026-05-22");
    expect(days).toEqual([
      "2026-05-18",
      "2026-05-19",
      "2026-05-20",
      "2026-05-21",
      "2026-05-22",
    ]);
  });

  it("skips weekends across a multi-week range", () => {
    const days = workingDaysBetween("2026-05-18", "2026-05-29");
    expect(days).toHaveLength(10);
    expect(days).not.toContain("2026-05-23");
    expect(days).not.toContain("2026-05-24");
  });

  it("excludes provided holidays from the result", () => {
    const days = workingDaysBetween("2026-05-18", "2026-05-29", {
      holidays: ["2026-05-25"],
    });
    expect(days).toHaveLength(9);
    expect(days).not.toContain("2026-05-25");
  });
});

describe("workingDaysBefore", () => {
  it("returns N working days before the start, chronologically", () => {
    const days = workingDaysBefore("2026-05-18", 2);
    expect(days).toEqual(["2026-05-14", "2026-05-15"]);
  });

  it("skips weekends when walking backwards", () => {
    // Start Monday May 18; 3 days back should land on Wed-Thu-Fri the previous week
    const days = workingDaysBefore("2026-05-18", 3);
    expect(days).toEqual(["2026-05-13", "2026-05-14", "2026-05-15"]);
  });
});

describe("workingDaysAfter", () => {
  it("returns N working days after the end, chronologically", () => {
    const days = workingDaysAfter("2026-05-29", 2);
    expect(days).toEqual(["2026-06-01", "2026-06-02"]);
  });
});
