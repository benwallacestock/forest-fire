import { addDays, format, isWeekend, parseISO } from "date-fns";

/** ISO date string in YYYY-MM-DD form. */
export type ISODate = string;

export interface WorkingDayOptions {
  /** Extra dates (e.g. bank holidays) to exclude even if they're weekdays. */
  holidays?: ISODate[];
  /** Days of week considered "working". Defaults to Mon–Fri (1–5). */
  workingDaysOfWeek?: number[];
}

const DEFAULT_WORKING_DOW = [1, 2, 3, 4, 5]; // Mon–Fri

export function toISO(date: Date): ISODate {
  return format(date, "yyyy-MM-dd");
}

export function fromISO(iso: ISODate): Date {
  return parseISO(iso);
}

/** True if the given ISO date is a working day (not weekend, not on the holiday list). */
export function isWorkingDay(
  iso: ISODate,
  opts: WorkingDayOptions = {},
): boolean {
  const { holidays = [], workingDaysOfWeek = DEFAULT_WORKING_DOW } = opts;
  if (holidays.includes(iso)) return false;
  const d = fromISO(iso);
  const dow = d.getDay();
  return workingDaysOfWeek.includes(dow);
}

/**
 * All working ISO dates from `start` to `end` inclusive, in chronological order.
 * Excludes weekends and any `holidays`. Customisable workingDaysOfWeek if needed.
 */
export function workingDaysBetween(
  start: ISODate,
  end: ISODate,
  opts: WorkingDayOptions = {},
): ISODate[] {
  const result: ISODate[] = [];
  let cursor = fromISO(start);
  const endDate = fromISO(end);
  while (cursor <= endDate) {
    const iso = toISO(cursor);
    if (isWorkingDay(iso, opts)) result.push(iso);
    cursor = addDays(cursor, 1);
  }
  return result;
}

/**
 * `n` working days BEFORE `from` (exclusive), in chronological order.
 * Used to give the chart a "runway" before the project starts so progress
 * visibly grows from zero.
 */
export function workingDaysBefore(
  from: ISODate,
  n: number,
  opts: WorkingDayOptions = {},
): ISODate[] {
  const result: ISODate[] = [];
  let cursor = fromISO(from);
  while (result.length < n) {
    cursor = addDays(cursor, -1);
    const iso = toISO(cursor);
    if (isWorkingDay(iso, opts)) result.unshift(iso);
  }
  return result;
}

/** `n` working days AFTER `from` (exclusive), in chronological order. */
export function workingDaysAfter(
  from: ISODate,
  n: number,
  opts: WorkingDayOptions = {},
): ISODate[] {
  const result: ISODate[] = [];
  let cursor = fromISO(from);
  while (result.length < n) {
    cursor = addDays(cursor, 1);
    const iso = toISO(cursor);
    if (isWorkingDay(iso, opts)) result.push(iso);
  }
  return result;
}

/** Re-export so callers don't need to know about date-fns directly. */
export { isWeekend };
