import { describe, it, expect } from "vitest";
import {
  isPersonWorking,
  isPersonWorkingOnProject,
  personDaysOn,
  totalCapacity,
  capacityUsage,
  personFractionOn,
  workingDaysOff,
} from "./capacity";
import { fractionOff, formatRange, rangeDays } from "../date/ranges";
import type { Person } from "./types";
import type { PersonAssignment } from "../dashboard/types";
import { workingDaysBetween } from "../date/working-days";

const fulltime = (id: string, name: string, holidayDates: string[] = []): Person => ({
  id,
  name,
  weeklySchedule: [1, 2, 3, 4, 5],
  holidays: holidayDates.map((d) => ({ start: d, end: d })),
});

const fourDay = (id: string, name: string, offDay: number): Person => ({
  id,
  name,
  weeklySchedule: [1, 2, 3, 4, 5].filter((d) => d !== offDay),
  holidays: [],
});

describe("isPersonWorking (default schedule)", () => {
  it("Mon–Fri are working", () => {
    expect(isPersonWorking(fulltime("p", "P"), "2026-05-18")).toBe(true);
    expect(isPersonWorking(fulltime("p", "P"), "2026-05-22")).toBe(true);
  });
  it("weekends are not", () => {
    expect(isPersonWorking(fulltime("p", "P"), "2026-05-23")).toBe(false);
  });
  it("personal holiday range applies", () => {
    const p: Person = {
      id: "p", name: "P", weeklySchedule: [1, 2, 3, 4, 5],
      holidays: [{ start: "2026-05-18", end: "2026-05-22" }],
    };
    expect(isPersonWorking(p, "2026-05-20")).toBe(false);
    expect(isPersonWorking(p, "2026-05-25")).toBe(true);
  });
});

describe("isPersonWorkingOnProject (assignment-aware)", () => {
  const alice = fulltime("a", "Alice");

  it("falls back to default schedule when no assignment", () => {
    expect(isPersonWorkingOnProject(alice, undefined, "2026-05-18")).toBe(true);
    expect(isPersonWorkingOnProject(alice, undefined, "2026-05-23")).toBe(false);
  });

  it("falls back to default schedule when assignment has no periods", () => {
    const a: PersonAssignment = { personId: "a" };
    expect(isPersonWorkingOnProject(alice, a, "2026-05-18")).toBe(true);
  });

  it("respects period bounds — only contributes inside the period", () => {
    const a: PersonAssignment = {
      personId: "a",
      periods: [{ start: "2026-05-25", end: "2026-05-29" }],
    };
    expect(isPersonWorkingOnProject(alice, a, "2026-05-18")).toBe(false); // before
    expect(isPersonWorkingOnProject(alice, a, "2026-05-25")).toBe(true);  // Mon in period
    expect(isPersonWorkingOnProject(alice, a, "2026-05-29")).toBe(true);  // Fri in period
    expect(isPersonWorkingOnProject(alice, a, "2026-06-01")).toBe(false); // after
  });

  it("supports a per-period schedule override (e.g. 3 days/week for 2 weeks)", () => {
    const a: PersonAssignment = {
      personId: "a",
      periods: [{
        start: "2026-05-18",
        end: "2026-05-29",
        weeklySchedule: [2, 3, 4], // Tue/Wed/Thu only
      }],
    };
    expect(isPersonWorkingOnProject(alice, a, "2026-05-18")).toBe(false); // Mon — not in 3-day schedule
    expect(isPersonWorkingOnProject(alice, a, "2026-05-19")).toBe(true);  // Tue
    expect(isPersonWorkingOnProject(alice, a, "2026-05-21")).toBe(true);  // Thu
    expect(isPersonWorkingOnProject(alice, a, "2026-05-22")).toBe(false); // Fri excluded
  });

  it("supports multiple non-overlapping periods", () => {
    const a: PersonAssignment = {
      personId: "a",
      periods: [
        { start: "2026-05-18", end: "2026-05-22" },
        { start: "2026-06-01", end: "2026-06-05" },
      ],
    };
    expect(isPersonWorkingOnProject(alice, a, "2026-05-18")).toBe(true);
    expect(isPersonWorkingOnProject(alice, a, "2026-05-26")).toBe(false); // gap
    expect(isPersonWorkingOnProject(alice, a, "2026-06-02")).toBe(true);
  });
});

describe("personDaysOn / totalCapacity / capacityUsage", () => {
  it("sums per-person availability with assignments", () => {
    const alice = fulltime("a", "Alice");
    const bob = fulltime("b", "Bob");
    const assignments: PersonAssignment[] = [
      { personId: "a" },                                              // Alice full project
      { personId: "b", periods: [{ start: "2026-05-20", end: "2026-05-22" }] }, // Bob Wed–Fri only
    ];
    const days = workingDaysBetween("2026-05-18", "2026-05-22"); // 5 days
    // Mon: only Alice. Tue: only Alice. Wed–Fri: both. = 2 + 3*2 = 8
    expect(totalCapacity([alice, bob], assignments, days)).toBe(8);
    expect(personDaysOn([alice, bob], assignments, "2026-05-18")).toBe(1);
    expect(personDaysOn([alice, bob], assignments, "2026-05-20")).toBe(2);
  });

  it("ratio reflects partial team availability", () => {
    const alice = fulltime("a", "Alice");
    const days = workingDaysBetween("2026-05-18", "2026-05-22");
    const u = capacityUsage([alice], [{ personId: "a" }], days, "2026-05-19");
    expect(u.used).toBe(2);
    expect(u.total).toBe(5);
  });

  it("part-time schedules still work end-to-end", () => {
    const team = [fulltime("a", "Alice"), fourDay("b", "Bob", 5)];
    const days = workingDaysBetween("2026-05-18", "2026-05-22");
    const assignments: PersonAssignment[] = [{ personId: "a" }, { personId: "b" }];
    expect(totalCapacity(team, assignments, days)).toBe(9); // 5 + 4
  });
});

describe("half-day time off", () => {
  const withOff = (holidays: Person["holidays"]): Person => ({
    id: "p", name: "P", weeklySchedule: [1, 2, 3, 4, 5], holidays,
  });

  it("a morning or an afternoon off counts as half a day", () => {
    const am = withOff([{ start: "2026-05-20", end: "2026-05-20", endPart: "am" }]);
    const pm = withOff([{ start: "2026-05-20", end: "2026-05-20", startPart: "pm" }]);
    expect(personFractionOn(am, undefined, "2026-05-20")).toBe(0.5);
    expect(personFractionOn(pm, undefined, "2026-05-20")).toBe(0.5);
    expect(personFractionOn(am, undefined, "2026-05-21")).toBe(1);
    // Still "working" that day — just not all of it.
    expect(isPersonWorking(am, "2026-05-20")).toBe(true);
    expect(isPersonWorkingOnProject(am, undefined, "2026-05-20")).toBe(true);
  });

  it("a range can start at midday and end at midday", () => {
    // Off from Tue afternoon to Thu morning.
    const p = withOff([{ start: "2026-05-19", end: "2026-05-21", startPart: "pm", endPart: "am" }]);
    expect(personFractionOn(p, undefined, "2026-05-19")).toBe(0.5);
    expect(personFractionOn(p, undefined, "2026-05-20")).toBe(0);
    expect(personFractionOn(p, undefined, "2026-05-21")).toBe(0.5);
    expect(rangeDays(p.holidays[0])).toBe(2);
  });

  it("separate morning and afternoon entries on one day add up to the whole day", () => {
    const ranges = [
      { start: "2026-05-20", end: "2026-05-20", endPart: "am" as const },
      { start: "2026-05-20", end: "2026-05-20", startPart: "pm" as const },
    ];
    expect(fractionOff(ranges, "2026-05-20")).toBe(1);
    // The same half booked twice is still only half.
    expect(fractionOff([ranges[0], ranges[0]], "2026-05-20")).toBe(0.5);
  });

  it("half days never add capacity on a non-working day", () => {
    const p = withOff([{ start: "2026-05-23", end: "2026-05-23", endPart: "am" }]); // Saturday
    expect(personFractionOn(p, undefined, "2026-05-23")).toBe(0);
  });

  it("team capacity sums the fractions", () => {
    const alice = withOff([{ start: "2026-05-20", end: "2026-05-20", startPart: "pm" }]);
    const days = workingDaysBetween("2026-05-18", "2026-05-22");
    expect(totalCapacity([alice], [{ personId: "p" }], days)).toBe(4.5);
    expect(personDaysOn([alice], [{ personId: "p" }], "2026-05-20")).toBe(0.5);
  });

  it("time off only costs the days the person would have worked", () => {
    // Fri afternoon through the following Tue morning, Mon–Fri worker: 0.5 + Mon + 0.5.
    const p = withOff([]);
    expect(workingDaysOff(p, { start: "2026-05-22", end: "2026-05-26", startPart: "pm", endPart: "am" })).toBe(2);
    // The weekend alone costs nothing.
    expect(workingDaysOff(p, { start: "2026-05-23", end: "2026-05-24" })).toBe(0);
  });

  it("labels say which half", () => {
    expect(formatRange({ start: "2026-05-20", end: "2026-05-20", endPart: "am" })).toBe("20 May, morning");
    expect(formatRange({ start: "2026-05-20", end: "2026-05-20", startPart: "pm" })).toBe("20 May, afternoon");
    expect(formatRange({ start: "2026-05-19", end: "2026-05-21", startPart: "pm" })).toBe("19 (from midday)–21 May");
  });
});
