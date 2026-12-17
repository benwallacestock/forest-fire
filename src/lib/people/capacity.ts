import { fromISO, type ISODate } from "../date/working-days";
import { expandRange, fractionOff, type DateRange } from "../date/ranges";
import type { Person } from "./types";
import type { PersonAssignment } from "../dashboard/types";

/**
 * True if `person` is working at least part of `date` according to their
 * default schedule, ignoring any project-specific assignment.
 */
export function isPersonWorking(person: Person, date: ISODate): boolean {
  return personFractionOn(person, undefined, date) > 0;
}

/**
 * How much of `date` the person contributes to a project: 1 for a full day,
 * 0.5 when half the day is booked off, 0 when they're off or not scheduled.
 *
 * Logic:
 *  1. Personal time off always trumps everything (whole or half day).
 *  2. If no periods → person is on the project whenever their default schedule says so.
 *  3. If periods exist → person must be inside a covering period AND working
 *     according to that period's schedule (or their default if none specified).
 */
export function personFractionOn(
  person: Person,
  assignment: PersonAssignment | undefined,
  date: ISODate,
): number {
  const available = 1 - fractionOff(person.holidays, date);
  if (available <= 0) return 0;

  const dow = fromISO(date).getDay();
  const periods = assignment?.periods;
  if (!periods || periods.length === 0) {
    return person.weeklySchedule.includes(dow) ? available : 0;
  }
  for (const p of periods) {
    if (date >= p.start && date <= p.end) {
      const sched = p.weeklySchedule ?? person.weeklySchedule;
      return sched.includes(dow) ? available : 0;
    }
  }
  return 0;
}

/** True if `person` contributes any part of `date` to a project, given their assignment. */
export function isPersonWorkingOnProject(
  person: Person,
  assignment: PersonAssignment | undefined,
  date: ISODate,
): boolean {
  return personFractionOn(person, assignment, date) > 0;
}

/**
 * Person-days the team contributes on a single date — sum across each person's
 * assignment-aware availability.
 */
export function personDaysOn(
  people: Person[],
  assignments: PersonAssignment[],
  date: ISODate,
): number {
  let total = 0;
  for (const p of people) {
    const a = assignments.find((x) => x.personId === p.id);
    total += personFractionOn(p, a, date);
  }
  return total;
}

/** Total person-days across a list of project dates. */
export function totalCapacity(
  people: Person[],
  assignments: PersonAssignment[],
  dates: ISODate[],
): number {
  return dates.reduce((s, d) => s + personDaysOn(people, assignments, d), 0);
}

/** Capacity used (up to `date`) and total capacity across all `dates`. */
export function capacityUsage(
  people: Person[],
  assignments: PersonAssignment[],
  dates: ISODate[],
  date: ISODate,
): { used: number; total: number; ratio: number } {
  const total = totalCapacity(people, assignments, dates);
  let used = 0;
  for (const d of dates) {
    if (d > date) break;
    used += personDaysOn(people, assignments, d);
  }
  return { used, total, ratio: total > 0 ? used / total : 0 };
}

/**
 * Working days a stretch of time off actually costs this person — only days in
 * their usual week count, and half days count as 0.5.
 */
export function workingDaysOff(person: Person, range: DateRange): number {
  return expandRange(range).reduce(
    (s, d) => s + (person.weeklySchedule.includes(fromISO(d).getDay()) ? fractionOff([range], d) : 0),
    0,
  );
}
