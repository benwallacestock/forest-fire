import { fromISO, type ISODate, toISO } from '../date/working-days'
import { bucketAtEod } from '../linear/status-history'
import type { BucketMapping, LinearIssue } from '../linear/types'
import { personDaysOn } from '../people/capacity'
import type { Person } from '../people/types'
import type { PersonAssignment } from './types'

/** Default rolling-velocity window: two weeks, counted as ten days the team worked. */
export const ROLLING_WINDOW_DAYS = 14

/** The windows a dashboard can average its velocity over. 0 means since the project started. */
export const VELOCITY_WINDOWS = [
  { days: 7, short: '5 days', phrase: 'last 5 working days' },
  { days: 14, short: '10 days', phrase: 'last 10 working days' },
  { days: 28, short: '20 days', phrase: 'last 20 working days' },
  { days: 0, short: 'All', phrase: 'whole project' },
] as const

/** The window a dashboard asks for, in days of seven to a week; each week is five days the team worked. */
export function velocityWindowDays(config: { velocityWindowDays?: number }): number {
  const days = config.velocityWindowDays ?? ROLLING_WINDOW_DAYS
  // "Whole project": further back than any start date, so the window opens at the start.
  return days > 0 ? days : 36500
}

/** How to say a dashboard's window: "last 10 working days", "whole project". */
export function velocityWindowPhrase(config: { velocityWindowDays?: number }): string {
  const days = config.velocityWindowDays ?? ROLLING_WINDOW_DAYS
  return VELOCITY_WINDOWS.find((w) => w.days === days)?.phrase ?? `last ${days} days`
}

function shiftDays(iso: ISODate, deltaDays: number): ISODate {
  const d = fromISO(iso)
  d.setDate(d.getDate() + deltaDays)
  return toISO(d)
}

/** Total pts that were in a shipped bucket (Done or In Staging) at EOD of `date`. */
export function shippedPtsAt(issues: LinearIssue[], date: ISODate, bucketMapping?: BucketMapping): number {
  return issues.reduce((s, iss) => {
    const b = bucketAtEod(iss, date, bucketMapping)
    if (b === 'done' || b === 'staging') return s + (iss.estimate ?? 0)
    return s
  }, 0)
}

export interface RollingVelocity {
  /** Points per dev-day, averaged across the rolling window. */
  velocity: number
  /** Points shipped within the window. */
  recentShipped: number
  /** Person-days consumed within the window. */
  recentCapacity: number
  /** The day before the window opens (never earlier than the day before project start). */
  windowStart: ISODate
  /** Number of working days the window actually covered. */
  windowDays: number
}

/**
 * Velocity over a trailing N-day window — responds to recent changes faster
 * than a cumulative-since-start average. If the project hasn't been running
 * long enough, the window collapses to "everything we have".
 */
export function computeRollingVelocity(
  issues: LinearIssue[],
  people: Person[],
  assignments: PersonAssignment[],
  workingDays: ISODate[],
  asOf: ISODate,
  projectStart: ISODate,
  bucketMapping?: BucketMapping,
  calendarWindowDays: number = ROLLING_WINDOW_DAYS,
): RollingVelocity {
  // The window is measured in days the team actually worked, five to a week, not in
  // calendar days: over a break it stays put, so the pace doesn't drift (and then
  // vanish) while nobody is in to change it.
  const workedDaysBack = Math.round((calendarWindowDays * 5) / 7)
  const worked = workingDays.filter((d) => d <= asOf && personDaysOn(people, assignments, d) > 0)
  // The window is (windowStart, asOf]: it opens on the worked day before its first, so
  // anything shipped in a gap is counted with the days after it. Early in a project, open
  // it the day before the start so day one's shipped work and capacity are both counted.
  const dayBeforeStart = shiftDays(projectStart, -1)
  let windowStart = worked[worked.length - workedDaysBack - 1] ?? dayBeforeStart
  if (windowStart < dayBeforeStart) windowStart = dayBeforeStart

  const startShipped = shippedPtsAt(issues, windowStart, bucketMapping)
  const nowShipped = shippedPtsAt(issues, asOf, bucketMapping)
  const recentShipped = Math.max(0, nowShipped - startShipped)

  const recentDays = workingDays.filter((d) => d > windowStart && d <= asOf)
  const recentCapacity = recentDays.reduce((s, d) => s + personDaysOn(people, assignments, d), 0)

  const velocity = recentCapacity > 0 ? recentShipped / recentCapacity : 0
  return {
    velocity,
    recentShipped,
    recentCapacity,
    windowStart,
    windowDays: recentDays.length,
  }
}
