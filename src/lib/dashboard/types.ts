import type { ISODate } from '../date/working-days'
import type { BucketMapping } from '../linear/types'

/**
 * How a single person is involved in a project.
 *  - If `periods` is empty/undefined: person works their full default schedule
 *    across the whole project window.
 *  - Otherwise: person only counts toward capacity during these periods,
 *    optionally with a schedule that overrides their default for that window
 *    (e.g. "joins 3 days/week from May 15 to May 30").
 */
export interface PersonPeriod {
  start: ISODate
  end: ISODate
  /** Days of week (0=Sun … 6=Sat) worked this period. If omitted, uses the person's default. */
  weeklySchedule?: number[]
}

export interface PersonAssignment {
  personId: string
  periods?: PersonPeriod[]
}

export type LinearScope =
  | { mode: 'milestone'; milestoneId: string; projectId: string; teamId?: string }
  | { mode: 'project'; projectId: string; teamId?: string }
  | { mode: 'cycle'; cycleId: string; teamId?: string }
  /** Raw Linear GraphQL IssueFilter — full power for advanced users. */
  | { mode: 'filter'; filter: Record<string, unknown>; label?: string }

export type ScopeField = 'priority' | 'label' | 'assignee' | 'status' | 'project' | 'milestone' | 'cycle' | 'parent'

/** One condition on a scope line: the ticket's `field` is (or, with `exclude`, is not) any of `values`. */
export interface ScopeFilter {
  field: ScopeField
  /** Display names as shown in the picker ("High", "Bug", "Unassigned"). Empty = filter ignored. */
  values: string[]
  exclude?: boolean
}

/**
 * An extra scope line on the burnup: the points of just the tickets that pass
 * every filter. Lines are independent of each other, so they can overlap or
 * split scope however you like.
 */
export interface ScopeLine {
  id: string
  /** Shown in the legend. Empty = named after the filters. */
  label?: string
  /**
   * The line the dashboard is measured against: progress, status, velocity and
   * the forecast count only its tickets. Exactly one line is the target; the
   * rest are drawn for reference (stretch goals, the full backlog).
   */
  target?: boolean
  /** This line's own date to hit. Unset = the dashboard's target date. */
  targetDate?: ISODate
  /** Line colour (hex). Unset = the same ink as total scope. */
  color?: string
  /** Stroke pattern. Unset = solid. */
  style?: 'solid' | 'dashed' | 'dotted'
  filters?: ScopeFilter[]
  /** Older shape: Linear priority numbers. Read as a priority filter. */
  priorities?: number[]
}

/** Read each ticket's estimate out of its text instead of Linear's estimate field. */
export interface EstimateFromText {
  /**
   * Regular expression run (case-insensitive, multi-line) over the title and
   * description. The first capture group is the number; with no group, the
   * whole match is.
   */
  pattern: string
  /** Use Linear's estimate for tickets the pattern doesn't match, instead of leaving them unestimated. */
  fallbackToLinear?: boolean
}

export interface DashboardConfig {
  /** Stable id (uuid). */
  id: string
  /** Display name — e.g. "Checkout · Beta launch". */
  name: string
  /** Where the issues come from. */
  scope: LinearScope
  /** Project window. */
  startDate: ISODate
  /** Target date — last working day we expect work to land. */
  targetDate: ISODate
  /** Per-person involvement on this project (replaces the old peopleIds flat list). */
  peopleAssignments: PersonAssignment[]
  /** Optional custom state-name → bucket mapping. */
  bucketMapping?: BucketMapping
  /** Hex colour for the snapshot background gradient. */
  /** No longer used: dashboards once had a colour of their own. Still present on ones saved back then. */
  brandColor?: string
  /** No longer used: there was once a Christmas theme. Still present on dashboards saved with it. */
  theme?: string
  /** How many days the team worked velocity is averaged over. 0 is the whole project; unset is ten. */
  velocityDays?: number
  /** No longer written: the window in days of seven to a week. Read when `velocityDays` is unset. */
  velocityWindowDays?: number
  /**
   * The chart's scope lines. Read through resolveScopeLines(): unset means one
   * "Total scope" line that is the target.
   */
  scopeLines?: ScopeLine[]
  /** When set, estimates come from ticket text rather than Linear's estimate field. */
  estimateFromText?: EstimateFromText
}

/** A rag-coloured status flag. */
export type Rag = 'green' | 'amber' | 'red'

export interface DashboardSnapshot {
  /** The "today" date this snapshot was computed for. */
  asOf: ISODate
  /** Working days elapsed up to and including asOf, capped at total. */
  elapsedDays: number
  /** Total project working days. */
  totalDays: number
  /** Working days remaining after asOf. */
  remainingDays: number
  /** Person-day capacity already used up to asOf. */
  capacityUsed: number
  /** Total person-day capacity across the whole window. */
  capacityTotal: number
  /** capacityUsed / capacityTotal — used as "expected progress %". */
  capacityRatio: number

  totalPts: number
  shippedPts: number
  reviewPts: number
  devPts: number
  inFlightPts: number
  notStartedPts: number

  doneCount: number
  stagingCount: number
  reviewCount: number
  devCount: number
  blockedCount: number

  actualPct: number
  expectedPct: number
  inFlightPct: number
  actualVelocity: number // pts/person-day
  requiredVelocity: number // pts/person-day remaining

  rag: Rag
}
