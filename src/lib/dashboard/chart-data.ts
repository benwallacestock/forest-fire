import { fromISO, type ISODate, workingDaysAfter, workingDaysBefore, workingDaysBetween } from '../date/working-days'
import { bucketAtEod } from '../linear/status-history'
import type { LinearIssue, StateBucket } from '../linear/types'
import { personDaysOn } from '../people/capacity'
import type { Person } from '../people/types'
import { goalColor } from './colors'
import {
  issuesThrough,
  lineTargetDate,
  matchesLine,
  resolveScopeLines,
  scopeLineLabel,
  targetIssues,
} from './scope-lines'
import type { DashboardConfig } from './types'
import { computeRollingVelocity, velocityWindowDays } from './velocity'

export interface ChartSeries {
  /** ISO dates in chart order (pre-runway + sprint days + extension). */
  days: ISODate[]
  /** Short human label per day. */
  labels: string[]
  /** Per-bucket points-per-day, parallel to `days`. Cumulative values for stacking. */
  bandsByKey: Record<StateBucket, (number | null)[]>
  /** Person-days the team has on each day (0 before the start date), parallel to `days`. Empty with no team. */
  capacity: number[]
  /** The target line's scope per day, parallel to `days`. */
  scope: (number | null)[]
  /** Every scope line (see ScopeLine), target included, each parallel to `days`. */
  scopeLines: {
    id: string
    label: string
    target: boolean
    color?: string
    style?: 'solid' | 'dashed' | 'dotted'
    data: (number | null)[]
    /** Points of this line's tickets that are shipped (Done + In Staging) as of today. */
    shipped: number
  }[]
  /**
   * The goals in the order they're done. Shipping reaches a goal's `level`
   * exactly when it and every goal before it are finished, so each is a
   * finish line on the same chart; the last one's level is `scope`.
   */
  goals: {
    id: string
    label: string
    color: string
    dueDate: ISODate
    /** Index of the due date in `days` (the last working day on or before it). */
    dueIdx: number
    level: (number | null)[]
    /** Points in this goal's own tickets today, and how many of those have shipped. */
    size: number
    shipped: number
    /** Everything up to and including this goal has shipped. */
    complete: boolean
    /** The day it was (or is forecast to be) done; null when the forecast doesn't get there. */
    doneDate: ISODate | null
    doneIdx: number
    /** Day index of the first whole day the forecast is at or past the level (null if done, or never). */
    cross: number | null
  }[]
  /** Cumulative shipped (Done + In Staging) per day, with forward projection. */
  pace: (number | null)[]
  /** Index of the "today" data point in `days`. */
  todayIdx: number
  /**
   * First day the forecast reaches scope (see `forecastBasis`), searched up to
   * 20 working days past the target. Null if it doesn't get there in that time.
   */
  forecastDoneDate: ISODate | null
  /** What the forward projection is based on: the measured trailing velocity, or nothing when nothing has shipped in that window. */
  forecastBasis: 'measured' | 'none'
  /** Index of the target day (last working day). */
  targetIdx: number
  /** Colour per bucket — derived from Linear's workflow state colours where available. */
  bucketColors: Record<StateBucket, string>
  /** Fixed Y-axis max (for stable scale across time-scrubbing). */
  yMax: number
  /** Y-axis max that fits the target line only; taller reference lines are shown beside the plot. */
  targetYMax: number
}

const CAT_KEYS: StateBucket[] = ['blocked', 'dev', 'review', 'staging', 'done']

// Defaults aligned to Linear's typical workflow-state colours so the chart
// looks familiar even when issues' state.color isn't populated (cached/older fetches).
const DEFAULT_BUCKET_COLORS: Record<StateBucket, string> = {
  done: '#5e6ad2', // Linear's "Done" indigo
  staging: '#95dba0', // green-ish for staging
  review: '#26b5ce', // teal
  dev: '#f2c94c', // Linear's "In Progress" yellow
  blocked: '#eb5757', // red
  todo: '#bec2c8', // grey
}

type ColoredState = { name?: string; type?: string; color?: string } | null | undefined

/**
 * For each bucket, pick the most-common Linear state colour among the states its tickets are in
 * now or have ever passed through. Counting the past matters: once the last ticket leaves a
 * state (everything in staging goes to done), its band is still on the chart for earlier days
 * and must keep Linear's colour. Falls back to the default palette only when no ticket has ever
 * been in the bucket, or the states carry no colour (older fetches).
 */
export function computeBucketColors(
  issues: { state?: ColoredState; history?: { fromState?: ColoredState; toState?: ColoredState }[] }[],
  bucketing: (name: string | undefined, type: string | undefined) => StateBucket,
): Record<StateBucket, string> {
  const tallies: Record<StateBucket, Map<string, number>> = {
    done: new Map(),
    staging: new Map(),
    review: new Map(),
    dev: new Map(),
    blocked: new Map(),
    todo: new Map(),
  }
  const count = (state: ColoredState) => {
    if (!state?.color) return
    const b = bucketing(state.name, state.type)
    tallies[b].set(state.color, (tallies[b].get(state.color) ?? 0) + 1)
  }
  for (const iss of issues) {
    count(iss.state)
    for (const h of iss.history ?? []) {
      count(h.fromState)
      count(h.toState)
    }
  }
  const out: Record<StateBucket, string> = { ...DEFAULT_BUCKET_COLORS }
  for (const k of Object.keys(tallies) as StateBucket[]) {
    let best: [string, number] | null = null
    for (const entry of tallies[k]) {
      if (!best || entry[1] > best[1]) best = entry
    }
    if (best) out[k] = best[0]
  }
  return out
}

function fmtLabel(iso: ISODate, includeMonth: boolean): string {
  const d = fromISO(iso)
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: includeMonth ? 'short' : undefined,
  })
}

/** How far past the target to search for the forecast finish date (working days). */
const MAX_EXTENSION_DAYS = 20
/** Working days drawn after the target. */
const DAYS_SHOWN_AFTER_TARGET = 2

export function buildChartSeries(
  config: DashboardConfig,
  people: Person[],
  allIssues: LinearIssue[],
  asOf: ISODate,
  options: { runwayDays?: number; extensionDays?: number } = {},
): ChartSeries {
  // Bands, shipped, velocity and the forecast are about the target line's
  // tickets; the other scope lines are drawn over all of them for reference.
  const issues = targetIssues(config, allIssues)
  const runway = options.runwayDays ?? 2
  // Compute with the maximum extension up front; we'll trim later to "until the
  // velocity line crosses scope + 1 day buffer", capped at MAX_EXTENSION_DAYS.
  const extension = options.extensionDays ?? MAX_EXTENSION_DAYS

  const sprintDays = workingDaysBetween(config.startDate, config.targetDate)
  const pre = workingDaysBefore(config.startDate, runway)
  const ext = workingDaysAfter(config.targetDate, extension)
  const days = [...pre, ...sprintDays, ...ext]

  // Add month to first day and any time month changes (Jan transitions etc.)
  const labels = days.map((d, idx) => {
    if (idx === 0) return fmtLabel(d, true)
    const prevMonth = fromISO(days[idx - 1]).getMonth()
    const thisMonth = fromISO(d).getMonth()
    return fmtLabel(d, prevMonth !== thisMonth)
  })

  let todayIdx = days.findIndex((d) => d === asOf)
  if (todayIdx < 0) {
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i] <= asOf) {
        todayIdx = i
        break
      }
    }
    if (todayIdx < 0) todayIdx = 0
  }
  const targetIdx = days.findIndex((d) => d === sprintDays[sprintDays.length - 1])

  // Build per-bucket series
  const bandsByKey: Record<StateBucket, (number | null)[]> = {
    blocked: [],
    dev: [],
    review: [],
    staging: [],
    done: [],
    todo: [],
  }
  const scope: (number | null)[] = []
  const lines = resolveScopeLines(config)
  const scopeLines = lines.map((line, j) => ({
    target: !!line.target,
    dueDate: lineTargetDate(config, line),
    through: issuesThrough(lines, j, allIssues),
    level: [] as (number | null)[],
    // Points still to ship up to this goal, and whether it had any scope, per day up to today.
    remaining: [] as number[],
    sized: [] as boolean[],
    id: line.id,
    label: scopeLineLabel(line),
    color: line.color,
    style: line.style,
    // Fields like priority and labels are read as they are now, not as they were on each day.
    members: allIssues.filter((iss) => matchesLine(iss, line)),
    data: [] as (number | null)[],
    last: 0,
    shipped: 0,
  }))
  const shippedPerDay: (number | null)[] = []
  let lastScope = 0
  let lastShipped = 0

  for (let i = 0; i < days.length; i++) {
    const eod = days[i]
    const eodTime = new Date(eod + 'T23:59:59')
    const alive = (iss: LinearIssue) => {
      const created = new Date(iss.createdAt)
      if (created > eodTime) return false
      if (iss.canceledAt && new Date(iss.canceledAt) <= eodTime) return false
      if (iss.archivedAt && new Date(iss.archivedAt) <= eodTime) return false
      return true
    }
    const inScope = issues.filter(alive)
    if (i > todayIdx) {
      for (const k of CAT_KEYS) bandsByKey[k].push(null)
      bandsByKey.todo.push(null)
      scope.push(lastScope)
      for (const line of scopeLines) {
        line.data.push(line.last)
        line.level.push(line.level[todayIdx] ?? 0)
      }
      shippedPerDay.push(null)
      continue
    }
    const counts: Record<StateBucket, number> = {
      blocked: 0,
      dev: 0,
      review: 0,
      staging: 0,
      done: 0,
      todo: 0,
    }
    let shipped = 0
    const shippedIds = new Set<string>()
    for (const iss of inScope) {
      const b = bucketAtEod(iss, eod, config.bucketMapping)
      if (!b) continue
      counts[b] += iss.estimate ?? 0
      if (b === 'done' || b === 'staging') {
        shipped += iss.estimate ?? 0
        shippedIds.add(iss.id)
      }
    }
    for (const k of CAT_KEYS) bandsByKey[k].push(counts[k])
    bandsByKey.todo.push(counts.todo)
    lastScope = inScope.reduce((s, i) => s + (i.estimate ?? 0), 0)
    scope.push(lastScope)
    for (const line of scopeLines) {
      let size = 0
      let left = 0
      for (const iss of line.through) {
        if (!alive(iss)) continue
        size += iss.estimate ?? 0
        if (!shippedIds.has(iss.id)) left += iss.estimate ?? 0
      }
      // Work shipped out of order still counts as shipped, so it lifts the level rather than closing the gap.
      line.level.push(shipped + left)
      line.remaining.push(left)
      line.sized.push(size > 0)
      line.last = line.members.reduce((s, i) => s + (alive(i) ? (i.estimate ?? 0) : 0), 0)
      line.data.push(line.last)
      if (i === todayIdx) {
        line.shipped = line.members.reduce((s, iss) => {
          const b = alive(iss) ? bucketAtEod(iss, eod, config.bucketMapping) : null
          return s + (b === 'done' || b === 'staging' ? (iss.estimate ?? 0) : 0)
        }, 0)
      }
    }
    lastShipped = shipped
    shippedPerDay.push(shipped)
  }

  // Convert bands to cumulative for visual stacking
  for (let i = 0; i < days.length; i++) {
    let running = 0
    for (const k of CAT_KEYS) {
      const v = bandsByKey[k][i]
      if (v === null || v === undefined) {
        bandsByKey[k][i] = null
      } else {
        running += v
        bandsByKey[k][i] = running
      }
    }
  }

  // Pace line — actual past, projected forward at a TRAILING 2-WEEK velocity
  // (pts/dev-day) × the number of devs working each future day:
  //   - flat on days where 0 devs are working
  //   - less steep on lower-capacity days
  //   - reacts to recent ramp-ups / slowdowns instead of being dragged by cumulative avg
  const { velocity } = computeRollingVelocity(
    issues,
    people,
    config.peopleAssignments,
    sprintDays,
    asOf,
    config.startDate,
    config.bucketMapping,
    velocityWindowDays(config),
  )

  // Until something has shipped there's no measured velocity, so no forecast.
  const forecastBasis: ChartSeries['forecastBasis'] = velocity > 0 ? 'measured' : 'none'
  const forecastVelocity = Math.max(0, velocity)

  const pace = days.map((d, i) => {
    if (i < todayIdx) return shippedPerDay[i]
    if (i === todayIdx) return lastShipped
    // Sum (devs working that day) for every day from asOf (exclusive) up to & incl. d
    let fwdDevDays = 0
    for (const d2 of days) {
      // Nobody is on the project before its start date, even if today is earlier.
      if (d2 <= asOf || d2 < config.startDate) continue
      if (d2 > d) break
      fwdDevDays += personDaysOn(people, config.peopleAssignments, d2)
    }
    return lastShipped + forecastVelocity * fwdDevDays
  })

  // Fixed y-axis max = current real scope × 1.15
  const realEod = new Date(new Date().toISOString().slice(0, 10) + 'T23:59:59')
  const realScope = issues.reduce((s, iss) => {
    if (new Date(iss.createdAt) > realEod) return s
    if (iss.canceledAt && new Date(iss.canceledAt) <= realEod) return s
    if (iss.archivedAt && new Date(iss.archivedAt) <= realEod) return s
    return s + (iss.estimate ?? 0)
  }, 0)
  // Leave room for the reference lines above the target too.
  const tallestLine = Math.max(0, ...scopeLines.flatMap((l) => l.data.map((v) => v ?? 0)))
  const yMax = Math.max(5, Math.ceil(Math.max(realScope, tallestLine) * 1.15))
  const targetYMax = Math.max(5, Math.max(realScope, ...scope.map((v) => v ?? 0)) * 1.15)

  // Map state name → bucket once; reuse for colour tally.
  const bucketing = (name: string | undefined, type: string | undefined): StateBucket => {
    if (!name) return type === 'completed' ? 'done' : type === 'started' ? 'dev' : 'todo'
    if (name === 'Done') return 'done'
    if (name === 'In Staging') return 'staging'
    if (name === 'In review' || name === 'Product review') return 'review'
    if (name === 'In progress') return 'dev'
    if (name === 'Blocked') return 'blocked'
    if (type === 'completed') return 'done'
    if (type === 'started') return 'dev'
    return 'todo'
  }
  const bucketColors = computeBucketColors(issues, bucketing)

  // How much to draw after the target: if the forecast lands late, run on to
  // the day it reaches scope (plus one, so the crossing is visible), up to
  // MAX_EXTENSION_DAYS. If it lands on time or never gets there, a longer tail
  // would only be empty space, so stop DAYS_SHOWN_AFTER_TARGET after the target.
  const extStart = pre.length + sprintDays.length
  let doneIdx = -1
  for (let i = todayIdx; i < days.length; i++) {
    const p = pace[i]
    const s = scope[i]
    if (p != null && s != null && s > 0 && p >= s) {
      doneIdx = i
      break
    }
  }
  // Already finished as of today: step back to the day it actually got there,
  // so a project that's long done doesn't trail weeks of flat "done" behind it.
  const reached = (i: number) => {
    const p = pace[i]
    const s = scope[i]
    return p != null && s != null && s > 0 && p >= s
  }
  if (doneIdx === todayIdx) {
    while (doneIdx > 0 && reached(doneIdx - 1)) doneIdx--
  }
  const forecastDoneDate = doneIdx >= 0 ? days[doneIdx] : null

  // Each goal: done already, or the day the one forecast climbs to its level.
  const goals = scopeLines.map((l, j) => {
    const level = l.level[todayIdx] ?? 0
    let gDone = -1
    let cross: number | null = null
    const complete = l.sized[todayIdx] === true && l.remaining[todayIdx] <= 0
    if (complete) {
      gDone = todayIdx
      while (gDone > 0 && l.sized[gDone - 1] && l.remaining[gDone - 1] <= 0) gDone--
    } else if (l.sized[todayIdx] && forecastBasis !== 'none') {
      for (let i = todayIdx + 1; i < days.length; i++) {
        if ((pace[i] ?? 0) >= level) {
          // The first whole day the forecast is at or past the level: a goal is done on a day, not part-way through one.
          cross = i
          gDone = i
          break
        }
      }
    }
    let dueIdx = 0
    for (let i = days.length - 1; i >= 0; i--)
      if (days[i] <= l.dueDate) {
        dueIdx = i
        break
      }
    return {
      id: l.id,
      label: l.label,
      color: goalColor(l.color, j),
      dueDate: l.dueDate,
      dueIdx,
      level: l.level,
      size: l.last,
      shipped: l.shipped,
      complete,
      doneDate: gDone >= 0 ? days[gDone] : null,
      doneIdx: gDone,
      cross,
    }
  })

  const minIdx = Math.min(extStart + DAYS_SHOWN_AFTER_TARGET - 1, days.length - 1)
  // Far enough to show the last goal that gets finished, even if a later one doesn't.
  const lastDone = Math.max(doneIdx, ...goals.map((g) => g.doneIdx))
  const trimIdx = lastDone >= extStart ? Math.min(Math.max(lastDone + 1, minIdx), days.length - 1) : minIdx
  const sliceArr = <T>(a: T[]): T[] => a.slice(0, trimIdx + 1)
  const trimmedBands = Object.fromEntries(
    (Object.keys(bandsByKey) as StateBucket[]).map((k) => [k, sliceArr(bandsByKey[k])]),
  ) as Record<StateBucket, (number | null)[]>

  return {
    days: sliceArr(days),
    labels: sliceArr(labels),
    bandsByKey: trimmedBands,
    capacity:
      people.length > 0
        ? sliceArr(days.map((d) => (d >= config.startDate ? personDaysOn(people, config.peopleAssignments, d) : 0)))
        : [],
    scope: sliceArr(scope),
    scopeLines: scopeLines.map((l) => ({
      id: l.id,
      label: l.label,
      target: l.target,
      color: l.color,
      style: l.style,
      data: sliceArr(l.data),
      shipped: l.shipped,
    })),
    goals: goals.map((g) => ({ ...g, level: sliceArr(g.level), dueIdx: Math.min(g.dueIdx, trimIdx) })),
    pace: sliceArr(pace),
    forecastDoneDate,
    forecastBasis,
    // The as-of marker can't sit past the end of what's drawn.
    todayIdx: Math.min(todayIdx, trimIdx),
    targetIdx,
    yMax,
    targetYMax,
    bucketColors,
  }
}
