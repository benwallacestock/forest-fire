import type { DateRange } from "../date/ranges";

/**
 * Days of the week a person normally works.
 * 0 = Sunday … 6 = Saturday (matches JS `Date.getDay()`).
 */
export type WeeklySchedule = number[];

export interface Person {
  id: string;
  name: string;
  weeklySchedule: WeeklySchedule;
  /** Time-off ranges. Single day = start === end. */
  holidays: DateRange[];
  linearUserId?: string;
}
