import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { computeSnapshot } from '../lib/dashboard/compute'
import { applyEstimateSource } from '../lib/dashboard/estimates'
import { mainConfig, targetIssues } from '../lib/dashboard/scope-lines'
import type { DashboardConfig, DashboardSnapshot } from '../lib/dashboard/types'
import { toISO } from '../lib/date/working-days'
import type { LinearIssue } from '../lib/linear/types'
import type { Person } from '../lib/people/types'
import { loadDashboards, loadIssuesCache, loadPeople } from '../lib/storage/local-storage'
import { ShareButton } from './Share'
import {
  AvatarStack,
  buttonClass,
  Container,
  cx,
  EmptyState,
  fmtDay,
  Icon,
  PageHead,
  ProgressBar,
  personColor,
  RagBadge,
} from './ui'

const SCOPE_LABEL: Record<DashboardConfig['scope']['mode'], string> = {
  milestone: 'Milestone',
  project: 'Project',
  cycle: 'Cycle',
  filter: 'Custom filter',
}

/** Snapshot from the last-fetched issues, so the card shows status without a network call. */
function cachedSnapshot(config: DashboardConfig, people: Person[], today: string): DashboardSnapshot | null {
  // Measured to the last goal: every goal's tickets, by its date.
  const d = mainConfig(config)
  const cached = loadIssuesCache(d.scope)
  if (!cached) return null
  try {
    const team = people.filter((p) => d.peopleAssignments.some((a) => a.personId === p.id))
    const { issues } = applyEstimateSource(cached.issues as LinearIssue[], d.estimateFromText)
    return computeSnapshot(d, team, targetIssues(d, issues), today)
  } catch {
    return null
  }
}

function timeLeft(s: DashboardSnapshot | null, d: DashboardConfig, today: string): string {
  if (today < d.startDate) return `Starts ${fmtDay(d.startDate)}`
  if (today > d.targetDate) return 'Past target'
  if (!s) return `Target ${fmtDay(d.targetDate)}`
  return s.remainingDays === 0
    ? 'Target is today'
    : `${s.remainingDays} working day${s.remainingDays === 1 ? '' : 's'} left`
}

const CARD_SUB = 'mt-0.5 text-xs text-muted'

function DashboardCard({ d, people, today }: { d: DashboardConfig; people: Person[]; today: string }) {
  const snap = useMemo(() => cachedSnapshot(d, people, today), [d, people, today])
  const main = useMemo(() => mainConfig(d), [d])
  const team = d.peopleAssignments
    .map((a) => {
      const idx = people.findIndex((p) => p.id === a.personId)
      return idx >= 0 ? { name: people[idx].name, color: personColor(idx) } : null
    })
    .filter((p): p is { name: string; color: string } => p !== null)

  return (
    <Link
      to={`/dashboards/${d.id}`}
      className="relative flex flex-col gap-4 overflow-hidden rounded-md border border-border bg-surface p-6 shadow-sm transition-[box-shadow,translate,border-color] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-lg leading-[1.3] font-semibold tracking-tight">{d.name || 'Untitled dashboard'}</div>
          <div className={CARD_SUB}>
            {SCOPE_LABEL[d.scope.mode]} · {fmtDay(d.startDate)} – {fmtDay(main.targetDate)}
          </div>
        </div>
        <RagBadge rag={snap ? snap.rag : null} />
      </div>

      {snap ? (
        <div>
          <div className="mb-2 flex items-baseline justify-between text-xs text-muted tabular-nums">
            <span>
              <strong className="mr-1 text-2xl font-bold tracking-tight text-text">
                {Math.round(snap.actualPct)}%
              </strong>
              shipped
            </span>
            <span>{Math.round(snap.expectedPct)}% expected by now</span>
          </div>
          <ProgressBar
            actualPct={snap.actualPct}
            expectedPct={snap.expectedPct}
            inFlightPct={snap.inFlightPct}
            rag={snap.rag}
          />
        </div>
      ) : (
        <div className={CARD_SUB}>Open it with Linear connected to load progress.</div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted">
        <span>{timeLeft(snap, main, today)}</span>
        {team.length > 0 ? <AvatarStack people={team} /> : <span>No team yet</span>}
      </div>
    </Link>
  )
}

export function DashboardListPage() {
  const [dashboards, setDashboards] = useState<DashboardConfig[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const today = toISO(new Date())

  useEffect(() => {
    setDashboards(loadDashboards())
    setPeople(loadPeople())
  }, [])

  return (
    <Container>
      <PageHead
        title="Dashboards"
        lede="Burnups for your Linear projects, milestones and cycles — measured against the capacity your team actually has."
      >
        {dashboards.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <ShareButton />
            <Link to="/dashboards/new" className={buttonClass()}>
              <Icon name="plus" /> New dashboard
            </Link>
          </div>
        )}
      </PageHead>

      {dashboards.length === 0 ? (
        <EmptyState icon="chart" title="No dashboards yet">
          <div>Pick a Linear project, milestone or cycle and see whether it's on track.</div>
          <Link to="/dashboards/new" className={cx(buttonClass(), 'mt-3')}>
            <Icon name="plus" /> New dashboard
          </Link>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {dashboards.map((d) => (
            <DashboardCard key={d.id} d={d} people={people} today={today} />
          ))}
          <Link
            to="/dashboards/new"
            className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-md border-[1.5px] border-dashed border-border-strong font-semibold text-muted transition-colors duration-150 hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            <Icon name="plus" size={20} />
            New dashboard
          </Link>
        </div>
      )}
    </Container>
  )
}
