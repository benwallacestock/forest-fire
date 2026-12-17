import { describe, it, expect } from "vitest";
import { setDayOff, toggleDayOff, type DateRange } from "./ranges";

describe("toggleDayOff", () => {
  it("adds a whole day off", () => {
    expect(toggleDayOff([], "2026-12-22")).toEqual([{ start: "2026-12-22", end: "2026-12-22" }]);
  });

  it("joins a day onto the range beside it", () => {
    const ranges: DateRange[] = [{ start: "2026-12-22", end: "2026-12-23" }];
    expect(toggleDayOff(ranges, "2026-12-24")).toEqual([{ start: "2026-12-22", end: "2026-12-24" }]);
  });

  it("splits a range when a day in the middle goes back to work", () => {
    const ranges: DateRange[] = [{ start: "2026-12-21", end: "2026-12-24" }];
    expect(toggleDayOff(ranges, "2026-12-22")).toEqual([
      { start: "2026-12-21", end: "2026-12-21" },
      { start: "2026-12-23", end: "2026-12-24" },
    ]);
  });

  it("removes a single day, including a half day", () => {
    expect(toggleDayOff([{ start: "2026-12-22", end: "2026-12-22", endPart: "am" }], "2026-12-22")).toEqual([]);
  });

  it("keeps half days elsewhere as they were", () => {
    const ranges: DateRange[] = [
      { start: "2026-12-14", end: "2026-12-14", endPart: "am" },
      { start: "2026-12-17", end: "2026-12-18", startPart: "pm" },
    ];
    expect(toggleDayOff(ranges, "2026-12-22")).toEqual([...ranges, { start: "2026-12-22", end: "2026-12-22" }]);
  });

  it("doesn't join a day onto a morning-only day before it", () => {
    const ranges: DateRange[] = [{ start: "2026-12-21", end: "2026-12-21", endPart: "am" }];
    expect(toggleDayOff(ranges, "2026-12-22")).toEqual([
      { start: "2026-12-21", end: "2026-12-21", endPart: "am" },
      { start: "2026-12-22", end: "2026-12-22" },
    ]);
  });
});

describe("setDayOff", () => {
  it("sets a morning or an afternoon off", () => {
    expect(setDayOff([], "2026-12-22", { am: true, pm: false })).toEqual([{ start: "2026-12-22", end: "2026-12-22", endPart: "am" }]);
    expect(setDayOff([], "2026-12-22", { am: false, pm: true })).toEqual([{ start: "2026-12-22", end: "2026-12-22", startPart: "pm" }]);
  });

  it("turns a day inside a range into a half day", () => {
    const ranges: DateRange[] = [{ start: "2026-12-21", end: "2026-12-23" }];
    // The afternoon of the 22nd joins the 23rd; the 21st is left on its own.
    expect(setDayOff(ranges, "2026-12-22", { am: false, pm: true })).toEqual([
      { start: "2026-12-21", end: "2026-12-21" },
      { start: "2026-12-22", end: "2026-12-23", startPart: "pm" },
    ]);
  });

  it("clears a day", () => {
    expect(setDayOff([{ start: "2026-12-22", end: "2026-12-22" }], "2026-12-22", null)).toEqual([]);
  });
});
