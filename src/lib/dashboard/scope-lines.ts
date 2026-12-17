import type { LinearIssue } from '../linear/types'
import type { DashboardConfig, ScopeField, ScopeFilter, ScopeLine } from './types'

export const SCOPE_FIELDS: { field: ScopeField; label: string }[] = [
  { field: 'priority', label: 'Priority' },
  { field: 'label', label: 'Label' },
  { field: 'assignee', label: 'Assignee' },
  { field: 'status', label: 'Status' },
  { field: 'project', label: 'Project' },
  { field: 'milestone', label: 'Milestone' },
  { field: 'cycle', label: 'Cycle' },
  { field: 'parent', label: 'Parent issue' },
]

const PRIORITY_NAMES = ['No priority', 'Urgent', 'High', 'Medium', 'Low']
/** Priority options in the order people think of them, most important first. */
const PRIORITY_ORDER = ['Urgent', 'High', 'Medium', 'Low', 'No priority']

/** What stands in for "this ticket has nothing in that field", so it can be picked too. */
const EMPTY: Record<ScopeField, string> = {
  priority: 'No priority',
  label: 'No label',
  assignee: 'Unassigned',
  status: 'No status',
  project: 'No project',
  milestone: 'No milestone',
  cycle: 'No cycle',
  parent: 'No parent',
}

/** The value(s) an issue has for a field, as the names shown in the picker. Never empty. */
export function fieldValues(issue: LinearIssue, field: ScopeField): string[] {
  const one = (v: string | null | undefined) => [v || EMPTY[field]]
  switch (field) {
    case 'priority':
      return [PRIORITY_NAMES[issue.priority ?? 0] ?? EMPTY.priority]
    case 'label': {
      const names = issue.labels?.nodes.map((l) => l.name) ?? []
      return names.length ? names : [EMPTY.label]
    }
    case 'assignee':
      return one(issue.assignee?.displayName || issue.assignee?.name)
    case 'status':
      return one(issue.state?.name)
    case 'project':
      return one(issue.project?.name)
    case 'milestone':
      return one(issue.projectMilestone?.name)
    case 'cycle':
      return one(issue.cycle ? issue.cycle.name || `Cycle ${issue.cycle.number}` : null)
    case 'parent':
      return one(issue.parent?.identifier)
  }
}

/** Every value of `field` seen across `issues`, for the picker. */
export function fieldOptions(issues: LinearIssue[], field: ScopeField): string[] {
  const seen = new Set<string>()
  for (const iss of issues) for (const v of fieldValues(iss, field)) seen.add(v)
  if (field === 'priority') return PRIORITY_ORDER
  return [...seen].sort(
    (a, b) =>
      // "Unassigned" and friends go last.
      Number(a === EMPTY[field]) - Number(b === EMPTY[field]) || a.localeCompare(b),
  )
}

/** A line's filters, including lines saved when a line was just a list of priorities. */
export function lineFilters(line: ScopeLine): ScopeFilter[] {
  if (line.filters) return line.filters
  if (line.priorities?.length) {
    return [{ field: 'priority', values: line.priorities.map((p) => PRIORITY_NAMES[p] ?? EMPTY.priority) }]
  }
  return []
}

/**
 * True when the issue passes every filter on the line. A filter with no values
 * picked is ignored, so a line with no filters is the same as total scope.
 */
export function matchesLine(issue: LinearIssue, line: ScopeLine): boolean {
  return lineFilters(line).every((f) => {
    if (f.values.length === 0) return true
    const hit = fieldValues(issue, f.field).some((v) => f.values.includes(v))
    return f.exclude ? !hit : hit
  })
}

/** Legend name for a line: its own label, else a summary of its filters ("Urgent + High · not Bug"). */
export function scopeLineLabel(line: ScopeLine): string {
  if (line.label?.trim()) return line.label.trim()
  const parts = lineFilters(line)
    .filter((f) => f.values.length > 0)
    .map((f) => `${f.exclude ? 'not ' : ''}${f.values.join(' + ')}`)
  return parts.length ? parts.join(' · ') : 'All tickets'
}

/** True when these issues were cached before labels, assignees etc. were fetched. */
export function missingScopeFields(issues: LinearIssue[]): boolean {
  return issues.some((i) => i.labels === undefined)
}

/** Every ticket, as the target: what a dashboard starts with. */
export const TOTAL_SCOPE_LINE: ScopeLine = { id: 'total', label: 'Total scope', filters: [], target: true }

/**
 * The dashboard's scope lines with exactly one target. A dashboard with no
 * lines gets the total-scope line; lines saved before targets existed sat
 * beside an always-drawn total, so that total is put back as their target.
 */
export function resolveScopeLines(config: Pick<DashboardConfig, 'scopeLines'>): ScopeLine[] {
  const lines = config.scopeLines ?? []
  if (lines.length === 0) return [TOTAL_SCOPE_LINE]
  const targetIdx = lines.findIndex((l) => l.target)
  if (targetIdx < 0) return [TOTAL_SCOPE_LINE, ...lines]
  return lines.map((l, i) => ({ ...l, target: i === targetIdx }))
}

/** The date a goal is due: its own, or the dashboard's when it has none (or one before the start). */
export function lineTargetDate(config: Pick<DashboardConfig, 'startDate' | 'targetDate'>, line: ScopeLine): string {
  return line.targetDate && line.targetDate >= config.startDate ? line.targetDate : config.targetDate
}

/**
 * The dashboard as its goals describe it. Goals are worked through in order,
 * so the last one is the finish: it is marked as the target, and its date is
 * the dashboard's target date.
 */
export function mainConfig<T extends Pick<DashboardConfig, 'scopeLines' | 'startDate' | 'targetDate'>>(config: T): T {
  const lines = resolveScopeLines(config)
  const last = lines.length - 1
  return {
    ...config,
    targetDate: lineTargetDate(config, lines[last]),
    scopeLines: lines.map((l, i) => ({ ...l, target: i === last })),
  }
}

/**
 * The tickets that must ship for goal `idx` to be done: its own and those of
 * every goal before it, since goals are done in order.
 */
export function issuesThrough(lines: ScopeLine[], idx: number, issues: LinearIssue[]): LinearIssue[] {
  const upTo = lines.slice(0, idx + 1)
  // A goal with no filters is every ticket.
  if (upTo.some((l) => !lineFilters(l).some((f) => f.values.length > 0))) return issues
  return issues.filter((iss) => upTo.some((l) => matchesLine(iss, l)))
}

/** Every ticket up to and including the target goal — what progress, velocity and the forecast are measured on. */
export function targetIssues(config: Pick<DashboardConfig, 'scopeLines'>, issues: LinearIssue[]): LinearIssue[] {
  const lines = resolveScopeLines(config)
  const idx = lines.findIndex((l) => l.target)
  return issuesThrough(lines, idx < 0 ? lines.length - 1 : idx, issues)
}
