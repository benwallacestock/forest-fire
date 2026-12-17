import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { buildChartSeries } from '../lib/dashboard/chart-data'
import { computeSnapshot } from '../lib/dashboard/compute'
import { applyEstimateSource } from '../lib/dashboard/estimates'
import { planGoals } from '../lib/dashboard/goal-plan'
import { mainConfig, targetIssues } from '../lib/dashboard/scope-lines'
import type { DashboardConfig } from '../lib/dashboard/types'
import { ROLLING_WINDOW_DAYS, VELOCITY_WINDOWS, velocityWindowPhrase } from '../lib/dashboard/velocity'
import { useNow } from '../lib/hooks/useNow'
import { useScopeIssues } from '../lib/linear/use-linear'
import {
  deleteDashboard,
  loadDashboards,
  loadLinearAuth,
  loadPeople,
  upsertDashboard,
} from '../lib/storage/local-storage'
import { connectLinear } from './AuthButton'
import { CapacityPanel } from './CapacityPanel'
import { GoalsPanel } from './GoalsPanel'
import { SnapshotActions } from './SnapshotActions'
import { SnapshotCard } from './SnapshotCard'
import { TimeScrubber } from './TimeScrubber'
import { UnmatchedTicketsModal } from './UnmatchedTicketsModal'
import { AvatarStack, ConfirmButton, fmtDay, Icon, personColor, Segmented } from './ui'

const SCOPE_LABEL: Record<DashboardConfig['scope']['mode'], string> = {
  milestone: 'Milestone',
  project: 'Project',
  cycle: 'Cycle',
  filter: 'Custom filter',
}

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatRelative(ms: number, now: number): string {
  const diff = Math.floor((now - ms) / 1000)
  if (diff < 30) return 'just now'
  if (diff < 60) return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export function DashboardDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [config, setConfig] = useState<DashboardConfig | null>(null)
  const [asOf, setAsOf] = useState<string>(todayISO())
  const now = useNow(5_000) // tick every 5s so "Updated 2m ago" stays fresh
  const [showUnmatched, setShowUnmatched] = useState(false)

  useEffect(() => {
    const read = () =>
      setConfig((prev) => {
        const next = loadDashboards().find((d) => d.id === id) ?? null
        // Same settings: keep the object, so nothing downstream recomputes.
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      })
    read()
    // Edited in another tab: pick the change up without a reload.
    window.addEventListener('storage', read)
    window.addEventListener('focus', read)
    return () => {
      window.removeEventListener('storage', read)
      window.removeEventListener('focus', read)
    }
  }, [id])

  const { issues, loading, progress, error, fetchedAt, refresh } = useScopeIssues(config?.scope ?? null)

  const [allPeople, setAllPeople] = useState(() => loadPeople())
  useEffect(() => {
    const onStorage = () => setAllPeople(loadPeople())
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const dashboardPeople = useMemo(
    () => allPeople.filter((p) => config?.peopleAssignments.some((a) => a.personId === p.id)),
    [config?.peopleAssignments, allPeople],
  )
  const personColors = useMemo(() => Object.fromEntries(allPeople.map((p, i) => [p.id, personColor(i)])), [allPeople])

  const deferredAsOf = useDeferredValue(asOf)

  // Estimates may come from ticket text rather than Linear's field; everything below reads the result.
  const estimates = useMemo(
    () => (issues ? applyEstimateSource(issues, config?.estimateFromText) : null),
    [issues, config?.estimateFromText],
  )
  const calcIssues = estimates?.issues ?? null
  // Goals are done in order, so the dashboard is measured to the last one: its date, and every goal's tickets.
  const measuredConfig = useMemo(() => (config ? mainConfig(config) : null), [config])

  // The pace each goal's own date asks for from here, to set beside the measured velocity.
  const goalNeeds = useMemo(
    () => (config && calcIssues ? planGoals(config, dashboardPeople, calcIssues, null, deferredAsOf).goals : []),
    [config, dashboardPeople, calcIssues, deferredAsOf],
  )

  const snapshot = useMemo(() => {
    if (!measuredConfig || !calcIssues) return null
    return computeSnapshot(measuredConfig, dashboardPeople, targetIssues(measuredConfig, calcIssues), deferredAsOf)
  }, [measuredConfig, dashboardPeople, calcIssues, deferredAsOf])

  const chart = useMemo(() => {
    if (!measuredConfig || !calcIssues) return null
    return buildChartSeries(measuredConfig, dashboardPeople, calcIssues, deferredAsOf)
  }, [measuredConfig, dashboardPeople, calcIssues, deferredAsOf])

  if (!config) {
    return (
      <main className="container narrow">
        <div className="empty">
          <span className="empty-icon">
            <Icon name="alert" size={20} />
          </span>
          <strong>Dashboard not found</strong>
          <div>It may have been deleted, or the link is wrong.</div>
          <Link to="/" className="btn secondary">
            <Icon name="arrowLeft" /> All dashboards
          </Link>
        </div>
      </main>
    )
  }

  const isAuthed = !!loadLinearAuth()

  return (
    <main className="container">
      <Link to="/" className="back-link">
        <Icon name="arrowLeft" size={14} /> Dashboards
      </Link>
      <div className="dash-head">
        <div className="dash-title">
          <h1>{config.name || 'Untitled dashboard'}</h1>
          <div className="btn-row">
            <Link to={`/dashboards/${id}/edit`} className="btn secondary sm">
              <Icon name="edit" /> Edit
            </Link>
            <ConfirmButton
              className="btn danger sm"
              confirmLabel="Click again to delete"
              onConfirm={() => {
                deleteDashboard(id)
                navigate('/')
              }}
            >
              <Icon name="trash" /> Delete
            </ConfirmButton>
          </div>
        </div>
        <div className="meta-row">
          <span className="chip">{SCOPE_LABEL[config.scope.mode]}</span>
          <span className="num">
            {fmtDay(config.startDate)} –{' '}
            {fmtDay((measuredConfig ?? config).targetDate, { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
          {dashboardPeople.length > 0 && (
            <>
              <span className="dot-sep">·</span>
              <AvatarStack people={dashboardPeople.map((p) => ({ name: p.name, color: personColors[p.id] }))} />
              <span>
                {dashboardPeople.length} {dashboardPeople.length === 1 ? 'person' : 'people'}
              </span>
            </>
          )}
          <span className="dot-sep">·</span>
          {/* How fresh the tickets are; clicking fetches them again. */}
          <button
            type="button"
            className="refresh-link num"
            onClick={() => refresh()}
            disabled={loading || !isAuthed}
            title={
              !isAuthed
                ? 'Connect Linear to refresh'
                : fetchedAt
                  ? `Fetched ${new Date(fetchedAt).toLocaleString()}. Click to fetch the latest from Linear`
                  : 'Fetch the latest from Linear'
            }
          >
            <span className={loading ? 'spinning' : ''} style={{ display: 'inline-flex' }}>
              <Icon name="refresh" size={14} />
            </span>
            {loading
              ? progress
                ? `Reading history ${progress.done} of ${progress.total}`
                : 'Refreshing…'
              : fetchedAt
                ? `Updated ${formatRelative(fetchedAt, now)}`
                : 'Refresh'}
          </button>
          {estimates?.active && (
            <button
              type="button"
              className="chip num clickable"
              title="See the tickets the estimate pattern didn't match"
              onClick={() => setShowUnmatched(true)}
            >
              Estimates from ticket text · {estimates.matched} of {estimates.total} matched
              {estimates.unmatched.length > 0 && <b> · see {estimates.unmatched.length} unmatched</b>}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="banner error" role="alert">
          <Icon name="alert" />
          <div className="banner-body">Couldn't refresh from Linear: {error}</div>
          {loadLinearAuth() ? (
            <button className="btn secondary sm" onClick={() => refresh()}>
              Try again
            </button>
          ) : (
            <button className="btn secondary sm" onClick={connectLinear}>
              Connect Linear
            </button>
          )}
        </div>
      )}

      {estimates?.error && (
        <div className="banner warn">
          <Icon name="alert" />
          <div className="banner-body">
            <strong>The estimate pattern isn't valid</strong>, so this is using Linear's estimates. {estimates.error}
          </div>
          <Link to={`/dashboards/${id}/edit`} className="btn secondary sm" style={{ textDecoration: 'none' }}>
            Fix pattern
          </Link>
        </div>
      )}
      {estimates?.active && estimates.missingText && (
        <div className="banner warn">
          <Icon name="alert" />
          <div className="banner-body">
            <strong>Ticket descriptions aren't loaded yet.</strong> This data was fetched before estimates were read
            from ticket text — refresh to pick them up.
          </div>
          <button className="btn secondary sm" onClick={() => refresh()} disabled={loading || !isAuthed}>
            Refresh
          </button>
        </div>
      )}

      {dashboardPeople.length === 0 && (
        <div className="banner warn">
          <Icon name="users" />
          <div className="banner-body">
            <strong>No one is assigned to this dashboard.</strong> Without a team there's no capacity, so "expected by
            now" stays at 0%.
          </div>
          <Link to={`/dashboards/${id}/edit`} className="btn secondary sm" style={{ textDecoration: 'none' }}>
            Add people
          </Link>
        </div>
      )}

      {snapshot && chart && measuredConfig && (
        <>
          <div className="dash-bar">
            <span className="seg-labelled">
              Velocity over
              <Segmented
                label="How far back velocity is averaged"
                value={String(config.velocityWindowDays ?? ROLLING_WINDOW_DAYS)}
                options={VELOCITY_WINDOWS.map((w) => ({
                  value: String(w.days),
                  label: w.short,
                  title: `Average velocity over the ${w.phrase}`,
                }))}
                onChange={(days) => {
                  const next = { ...config, velocityWindowDays: Number(days) }
                  upsertDashboard(next)
                  setConfig(next)
                }}
              />
            </span>
            <SnapshotActions filename={`forest-fire-${config.id.slice(0, 8)}-${todayISO()}`} />
          </div>

          <SnapshotCard
            title={config.name}
            snapshot={snapshot}
            chart={chart}
            targetISO={measuredConfig.targetDate}
            goals={
              chart.goals.length > 1 && (
                <GoalsPanel
                  series={chart}
                  needs={goalNeeds}
                  velocity={snapshot.actualVelocity > 0 ? snapshot.actualVelocity : null}
                />
              )
            }
            velocityOver={velocityWindowPhrase(config)}
          />

          <TimeScrubber days={chart.days} value={asOf} onChange={setAsOf} resetTo={todayISO()} />

          <div className="section-gap">
            <CapacityPanel
              people={dashboardPeople}
              assignments={config.peopleAssignments}
              colors={personColors}
              targetDate={measuredConfig.targetDate}
              days={chart.days.filter((d) => d >= config.startDate)}
              labels={chart.labels.filter((_, i) => chart.days[i] >= config.startDate)}
            />
          </div>
        </>
      )}

      {showUnmatched && estimates && (
        <UnmatchedTicketsModal
          issues={estimates.unmatched}
          total={estimates.total}
          fallbackToLinear={config.estimateFromText?.fallbackToLinear}
          onClose={() => setShowUnmatched(false)}
        />
      )}

      {!snapshot && loading && (
        <div className="empty">
          <span className="spinner" />
          <strong>Loading issues from Linear…</strong>
          <div className="num">
            {progress
              ? `Reading history ${progress.done} of ${progress.total} (${progress.ident})`
              : 'This can take a moment the first time.'}
          </div>
        </div>
      )}

      {!snapshot && !loading && !error && (
        <div className="empty">
          <span className="empty-icon">
            <Icon name="chart" size={20} />
          </span>
          <strong>No data yet</strong>
          {isAuthed ? (
            <>
              <div>Fetch this dashboard's issues from Linear to draw the burnup.</div>
              <button className="btn" onClick={() => refresh()}>
                <Icon name="refresh" /> Load from Linear
              </button>
            </>
          ) : (
            <>
              <div>Connect Linear so this dashboard can load its issues.</div>
              <button className="btn" onClick={connectLinear}>
                Connect Linear
              </button>
            </>
          )}
        </div>
      )}
    </main>
  )
}
