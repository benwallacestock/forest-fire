import { fromISO, type ISODate, toISO, workingDaysBetween } from '../date/working-days'
import { bucketAtEod } from '../linear/status-history'
import type { LinearIssue } from '../linear/types'
import { personDaysOn } from '../people/capacity'
import type { Person } from '../people/types'
import { issuesThrough, lineTargetDate, mainConfig, resolveScopeLines, targetIssues } from './scope-lines'
import type { DashboardConfig } from './types'
import { computeRollingVelocity, velocityWindowDays } from './velocity'

/** How far ahead to look for the day a goal lands at the recent pace (calendar days). */
const MAX_LOOKAHEAD_DAYS = 730

export interface GoalPlan {
  /** Points not yet shipped in this goal and every goal before it. */
  remaining: number
  /** Person-days the team has between now (or the start date) and the goal's date. */
  personDays: number
  /** Points per person-day the date asks for. Null when the team has no time before it. */
  needed: number | null
  /** The day the goal lands at the team's recent pace. Null without a pace, or when nothing is left. */
  realistic: ISODate | null
  /** Working days from the goal's date to `realistic`: positive is late, negative early. */
  lateBy: number | null
}

function addDays(iso: ISODate, n: number): ISODate {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/**
 * What each goal's date asks of the team, for the editor: the pace it needs,
 * next to the pace the team has actually had, and the date that pace gets to.
 *
 * `issues` should carry the estimates the dashboard uses. `withHistory` is the
 * same tickets with their status history, which the recent pace needs (it is
 * the dashboard's own velocity figure); pass null while that's still loading.
 */
export function planGoals(
  config: DashboardConfig,
  people: Person[],
  issues: LinearIssue[],
  withHistory: LinearIssue[] | null,
  today: ISODate,
): { recentPace: number | null; goals: GoalPlan[] } {
  const team = people.filter((p) => config.peopleAssignments.some((a) => a.personId === p.id))
  const capacity = (days: ISODate[]) => days.reduce((s, d) => s + personDaysOn(team, config.peopleAssignments, d), 0)
  const shipped = (i: LinearIssue) => {
    const b = bucketAtEod(i, today, config.bucketMapping)
    return b === 'done' || b === 'staging'
  }
  // In scope today: created, and not cancelled or archived.
  const live = issues.filter((i) => bucketAtEod(i, today, config.bucketMapping) !== null && !i.canceledAt)
  const points = (list: LinearIssue[]) => list.reduce((s, i) => s + (i.estimate ?? 0), 0)

  // The recent pace is the dashboard's velocity, worked out the same way from the same tickets.
  let recentPace: number | null = null
  if (withHistory) {
    const measured = mainConfig(config)
    const { velocity } = computeRollingVelocity(
      targetIssues(measured, withHistory),
      team,
      config.peopleAssignments,
      workingDaysBetween(measured.startDate, measured.targetDate),
      today,
      config.startDate,
      config.bucketMapping,
      velocityWindowDays(config),
    )
    recentPace = velocity > 0 ? velocity : null
  }

  // Work left is done from tomorrow, or from the start date if that's still ahead.
  const from = [addDays(today, 1), config.startDate].sort()[1]
  const ahead = workingDaysBetween(from, addDays(from, MAX_LOOKAHEAD_DAYS))
  const lines = resolveScopeLines(config)
  const goals = lines.map((line, idx): GoalPlan => {
    const remaining = points(issuesThrough(lines, idx, live).filter((i) => !shipped(i)))
    const due = lineTargetDate(config, line)
    const personDays = capacity(ahead.filter((d) => d <= due))
    let realistic: ISODate | null = null
    if (recentPace !== null && remaining > 0) {
      let done = 0
      for (const d of ahead) {
        done += recentPace * personDaysOn(team, config.peopleAssignments, d)
        if (done >= remaining - 1e-9) {
          realistic = d
          break
        }
      }
    }
    const lateBy =
      realistic === null
        ? null
        : realistic > due
          ? ahead.filter((d) => d > due && d <= realistic).length
          : -ahead.filter((d) => d > realistic && d <= due).length
    return { remaining, personDays, needed: personDays > 0 ? remaining / personDays : null, realistic, lateBy }
  })
  return { recentPace, goals }
}
