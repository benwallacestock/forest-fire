import { addDays } from "date-fns";
import { fromISO, toISO, type ISODate } from "./working-days";

export type DayPart = "am" | "pm";

/**
 * An inclusive ISO date range. `start === end` represents a single day.
 * Stored & edited as ranges; expanded to individual ISO dates where downstream
 * code (working-days, capacity) wants the day-by-day list.
 *
 * Half days: `startPart: "pm"` means the range begins at midday on `start`;
 * `endPart: "am"` means it finishes at midday on `end`. Left out, the range
 * covers both days whole — so a morning off is `{ start: d, end: d, endPart: "am" }`.
 */
export interface DateRange {
  start: ISODate;
  end: ISODate;
  startPart?: DayPart;
  endPart?: DayPart;
}

/** Which halves of `date` this range covers. */
function halvesCovered(range: DateRange, date: ISODate): { am: boolean; pm: boolean } {
  if (date < range.start || date > range.end) return { am: false, pm: false };
  return {
    am: !(date === range.start && range.startPart === "pm"),
    pm: !(date === range.end && range.endPart === "am"),
  };
}

/** How much of `date` these ranges take up: 0, 0.5 or 1. Overlaps don't double-count. */
export function fractionOff(ranges: DateRange[], date: ISODate): number {
  let am = false, pm = false;
  for (const r of ranges) {
    const h = halvesCovered(r, date);
    am = am || h.am;
    pm = pm || h.pm;
    if (am && pm) return 1;
  }
  return (am ? 0.5 : 0) + (pm ? 0.5 : 0);
}

/** Which halves of `date` are off across all of these ranges. */
export function halvesOff(ranges: DateRange[], date: ISODate): { am: boolean; pm: boolean } {
  let am = false, pm = false;
  for (const r of ranges) {
    const h = halvesCovered(r, date);
    am = am || h.am;
    pm = pm || h.pm;
  }
  return { am, pm };
}

/**
 * Set how much of one day is off (`null` = a working day again), leaving every
 * other day as it was. The result is rebuilt as the fewest ranges that say the
 * same thing, so neighbouring days join into one range.
 */
export function setDayOff(ranges: DateRange[], date: ISODate, halves: { am: boolean; pm: boolean } | null): DateRange[] {
  const days = new Map<ISODate, { am: boolean; pm: boolean }>();
  for (const d of expandRanges(ranges)) days.set(d, halvesOff(ranges, d));
  if (halves && (halves.am || halves.pm)) days.set(date, halves);
  else days.delete(date);

  const out: DateRange[] = [];
  // `open` = the run's last day is off to the end of the day, so the next day could join it.
  type Run = DateRange & { open: boolean };
  let run = null as Run | null;
  const close = () => {
    if (!run) return;
    const { open, ...range } = run;
    out.push(open ? range : { ...range, endPart: "am" });
    run = null;
  };
  for (const d of [...days.keys()].sort()) {
    const h = days.get(d)!;
    if (!h.am && !h.pm) continue;
    // A run carries on only if yesterday ran to the end of the day and today starts in the morning.
    const joins: boolean = run !== null && run.open && h.am && toISO(addDays(fromISO(run.end), 1)) === d;
    if (run !== null && joins) run = { ...(run as Run), end: d, open: h.pm };
    else {
      close();
      run = { start: d, end: d, ...(h.am ? {} : { startPart: "pm" as const }), open: h.pm };
    }
  }
  close();
  return out;
}

/** Calendar days a range spans, counting half days as 0.5. */
export function rangeDays(range: DateRange): number {
  return expandRange(range).reduce((s, d) => s + fractionOff([range], d), 0);
}

/** Expand one range to a list of every ISO date it covers (inclusive). */
export function expandRange(range: DateRange): ISODate[] {
  const out: ISODate[] = [];
  let cursor = fromISO(range.start);
  const end = fromISO(range.end);
  // Guard against inverted ranges
  if (cursor > end) return [];
  while (cursor <= end) {
    out.push(toISO(cursor));
    cursor = addDays(cursor, 1);
  }
  return out;
}

/** Expand a list of ranges, deduplicated and sorted. */
export function expandRanges(ranges: DateRange[]): ISODate[] {
  const set = new Set<ISODate>();
  for (const r of ranges) for (const d of expandRange(r)) set.add(d);
  return [...set].sort();
}

/**
 * Migration helper: legacy storage used `string[]` for holidays.
 * Normalises either shape to `DateRange[]`.
 */
export function normaliseToRanges(
  input: ISODate[] | DateRange[] | undefined | null,
): DateRange[] {
  if (!input || input.length === 0) return [];
  if (typeof input[0] === "string") {
    return (input as ISODate[]).map((d) => ({ start: d, end: d }));
  }
  return input as DateRange[];
}

/** Format a range as a short human label for collapsed/summary views. */
export function formatRange(range: DateRange): string {
  const s = fromISO(range.start);
  const e = fromISO(range.end);
  const dayMonth = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (range.start === range.end) {
    const part = range.endPart === "am" ? ", morning" : range.startPart === "pm" ? ", afternoon" : "";
    return dayMonth(s) + part;
  }
  const from = range.startPart === "pm" ? " (from midday)" : "";
  const until = range.endPart === "am" ? " (until midday)" : "";
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
  if (sameMonth) {
    return `${s.getDate()}${from}–${dayMonth(e)}${until}`;
  }
  return `${dayMonth(s)}${from} – ${dayMonth(e)}${until}`;
}

/** Flip one day: a day with any time off becomes a working day, a working day a whole day off. */
export function toggleDayOff(ranges: DateRange[], date: ISODate): DateRange[] {
  const now = halvesOff(ranges, date);
  return setDayOff(ranges, date, now.am || now.pm ? null : { am: true, pm: true });
}
