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
import { AvatarStack, fmtDay, Icon, ProgressBar, personColor, RagBadge } from './ui'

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
    <Link to={`/dashboards/${d.id}`} className="dash-card">
      <div className="dash-card-top">
        <div>
          <div className="dash-card-title">{d.name || 'Untitled dashboard'}</div>
          <div className="dash-card-sub">
            {SCOPE_LABEL[d.scope.mode]} · {fmtDay(d.startDate)} – {fmtDay(main.targetDate)}
          </div>
        </div>
        <RagBadge rag={snap ? snap.rag : null} />
      </div>

      {snap ? (
        <div>
          <div className="dash-card-nums num">
            <span>
              <strong>{Math.round(snap.actualPct)}%</strong>shipped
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
        <div className="dash-card-sub">Open it with Linear connected to load progress.</div>
      )}

      <div className="dash-card-foot">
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
    <main className="container">
      <div className="page-head">
        <div>
          <h1>Dashboards</h1>
          <div className="lede">
            Burnups for your Linear projects, milestones and cycles — measured against the capacity your team actually
            has.
          </div>
        </div>
        {dashboards.length > 0 && (
          <Link to="/dashboards/new" className="btn">
            <Icon name="plus" /> New dashboard
          </Link>
        )}
      </div>

      {dashboards.length === 0 ? (
        <div className="empty">
          <span className="empty-icon">
            <Icon name="chart" size={20} />
          </span>
          <strong>No dashboards yet</strong>
          <div>Pick a Linear project, milestone or cycle and see whether it's on track.</div>
          <Link to="/dashboards/new" className="btn">
            <Icon name="plus" /> New dashboard
          </Link>
        </div>
      ) : (
        <div className="card-grid">
          {dashboards.map((d) => (
            <DashboardCard key={d.id} d={d} people={people} today={today} />
          ))}
          <Link to="/dashboards/new" className="dash-card-new">
            <Icon name="plus" size={20} />
            New dashboard
          </Link>
        </div>
      )}
    </main>
  )
}
