import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { buildChartSeries } from '../lib/dashboard/chart-data'
import { computeSnapshot } from '../lib/dashboard/compute'
import { applyEstimateSource } from '../lib/dashboard/estimates'
import { planGoals } from '../lib/dashboard/goal-plan'
import { mainConfig, targetIssues } from '../lib/dashboard/scope-lines'
import type { DashboardConfig } from '../lib/dashboard/types'
import { DEFAULT_VELOCITY_DAYS, velocityDays, velocityWindowPhrase } from '../lib/dashboard/velocity'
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
import {
  AvatarStack,
  BackLink,
  Banner,
  Button,
  buttonClass,
  Chip,
  ConfirmButton,
  Container,
  cx,
  EmptyState,
  fmtDay,
  Icon,
  personColors,
  Spinner,
} from './ui'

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

const MAX_VELOCITY_DAYS = 250

/** How far back velocity is averaged: a number of days the team worked, or the whole project (0). */
function VelocityWindow({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  const whole = days <= 0
  // What's typed, which may be empty or out of range for a moment; only a usable number is saved.
  const [text, setText] = useState(String(whole ? DEFAULT_VELOCITY_DAYS : days))
  const usable = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_VELOCITY_DAYS
  const typed = usable(Number(text)) ? Number(text) : DEFAULT_VELOCITY_DAYS
  function set(n: number) {
    const next = Math.min(MAX_VELOCITY_DAYS, Math.max(1, n))
    setText(String(next))
    onChange(next)
  }
  const segment =
    'inline-flex h-[26px] items-center rounded-[6px] border-0 px-2.5 text-xs font-semibold whitespace-nowrap transition-colors duration-100'
  const on = 'bg-surface text-text shadow-[0_1px_2px_rgba(28,25,23,0.05),0_0_0_1px_var(--color-border)]'
  const off = 'bg-transparent text-muted hover:text-text'
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted">
      Velocity over
      {/* Drawn like a Segmented, but its first option holds the number of days, typed in place. */}
      <fieldset
        aria-label="How far back velocity is averaged"
        className="m-0 inline-flex min-w-0 shrink-0 gap-0.5 rounded-sm border border-border bg-sunken p-0.5"
      >
        <label
          className={cx(segment, 'cursor-pointer gap-1', whole ? off : on)}
          title="Average velocity over the last days the team worked"
        >
          Last
          <input
            type="text"
            inputMode="numeric"
            aria-label="Working days to average velocity over"
            className="rounded-xs border-0 bg-sunken px-1 py-px text-center font-semibold text-inherit tabular-nums outline-none focus:bg-accent-soft focus:text-text"
            style={{ width: `calc(${Math.max(text.length, 1)}ch + 10px)` }}
            value={text}
            onFocus={(e) => {
              e.target.select()
              if (whole) onChange(typed)
            }}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 3)
              setText(digits)
              if (usable(Number(digits))) onChange(Number(digits))
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                set(typed + (e.key === 'ArrowUp' ? 1 : -1))
              } else if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={() => setText(String(whole ? typed : days))}
          />
          working days
        </label>
        <button
          type="button"
          aria-pressed={whole}
          className={cx(segment, whole ? on : off)}
          title="Average velocity since the project started"
          onClick={() => onChange(0)}
        >
          Whole project
        </button>
      </fieldset>
    </span>
  )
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
  const colors = useMemo(() => personColors(allPeople), [allPeople])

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
      <Container narrow>
        <EmptyState icon="alert" title="Dashboard not found">
          <div>It may have been deleted, or the link is wrong.</div>
          <Link to="/" className={cx(buttonClass('secondary'), 'mt-3')}>
            <Icon name="arrowLeft" /> All dashboards
          </Link>
        </EmptyState>
      </Container>
    )
  }

  const isAuthed = !!loadLinearAuth()

  return (
    <Container>
      <BackLink to="/">Dashboards</BackLink>
      <div className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 className="min-w-0 flex-[1_1_320px] text-3xl leading-tight font-bold tracking-tight">
            {config.name || 'Untitled dashboard'}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/dashboards/${id}/edit`} className={buttonClass('secondary', 'sm')}>
              <Icon name="edit" /> Edit
            </Link>
            <ConfirmButton
              size="sm"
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
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
          <Chip>{SCOPE_LABEL[config.scope.mode]}</Chip>
          <span className="tabular-nums">
            {fmtDay(config.startDate)} –{' '}
            {fmtDay((measuredConfig ?? config).targetDate, { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
          {dashboardPeople.length > 0 && (
            <>
              <span className="text-faint">·</span>
              <AvatarStack people={dashboardPeople.map((p) => ({ name: p.name, color: colors[p.id] }))} />
              <span>
                {dashboardPeople.length} {dashboardPeople.length === 1 ? 'person' : 'people'}
              </span>
            </>
          )}
          <span className="text-faint">·</span>
          {/* How fresh the tickets are; clicking fetches them again. */}
          <button
            type="button"
            className="-mx-2 inline-flex h-6 items-center gap-1.5 rounded-[6px] px-2 tabular-nums not-disabled:hover:bg-sunken not-disabled:hover:text-text disabled:cursor-default"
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
            <span className={cx('inline-flex', loading && 'animate-spin')}>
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
            // A Chip that is a button.
            <button
              type="button"
              className="inline-flex h-6 items-center gap-1.5 rounded-full border border-transparent bg-sunken px-2.5 text-xs font-semibold whitespace-nowrap text-soft tabular-nums hover:border-border-strong"
              title="See the tickets the estimate pattern didn't match"
              onClick={() => setShowUnmatched(true)}
            >
              Estimates from ticket text · {estimates.matched} of {estimates.total} matched
              {estimates.unmatched.length > 0 && (
                <b className="font-semibold text-accent"> · see {estimates.unmatched.length} unmatched</b>
              )}
            </button>
          )}
        </div>
      </div>

      {error && (
        <Banner
          tone="error"
          icon="alert"
          action={
            loadLinearAuth() ? (
              <Button variant="secondary" size="sm" onClick={() => refresh()}>
                Try again
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={connectLinear}>
                Connect Linear
              </Button>
            )
          }
        >
          Couldn't refresh from Linear: {error}
        </Banner>
      )}

      {estimates?.error && (
        <Banner
          tone="warn"
          icon="alert"
          action={
            <Link to={`/dashboards/${id}/edit`} className={buttonClass('secondary', 'sm')}>
              Fix pattern
            </Link>
          }
        >
          <strong>The estimate pattern isn't valid</strong>, so this is using Linear's estimates. {estimates.error}
        </Banner>
      )}
      {estimates?.active && estimates.missingText && (
        <Banner
          tone="warn"
          icon="alert"
          action={
            <Button variant="secondary" size="sm" onClick={() => refresh()} disabled={loading || !isAuthed}>
              Refresh
            </Button>
          }
        >
          <strong>Ticket descriptions aren't loaded yet.</strong> This data was fetched before estimates were read from
          ticket text — refresh to pick them up.
        </Banner>
      )}

      {dashboardPeople.length === 0 && (
        <Banner
          tone="warn"
          icon="users"
          action={
            <Link to={`/dashboards/${id}/edit`} className={buttonClass('secondary', 'sm')}>
              Add people
            </Link>
          }
        >
          <strong>No one is assigned to this dashboard.</strong> Without a team there's no capacity, so "expected by
          now" stays at 0%.
        </Banner>
      )}

      {snapshot && chart && measuredConfig && (
        <>
          {/* The strip above the card: what the card shows on the left, export on the right. */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
            <VelocityWindow
              key={config.id}
              days={velocityDays(config)}
              onChange={(days) => {
                const next = { ...config, velocityDays: days }
                upsertDashboard(next)
                setConfig(next)
              }}
            />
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

          <div className="mt-8">
            <CapacityPanel
              people={dashboardPeople}
              assignments={config.peopleAssignments}
              colors={colors}
              targetDate={measuredConfig.targetDate}
              days={chart.days.filter((d) => d >= config.startDate)}
              labels={chart.labels.filter((_, i) => chart.days[i] >= config.startDate)}
            />
          </div>
        </>
      )}

      {estimates && (
        <UnmatchedTicketsModal
          open={showUnmatched}
          issues={estimates.unmatched}
          total={estimates.total}
          fallbackToLinear={config.estimateFromText?.fallbackToLinear}
          onClose={() => setShowUnmatched(false)}
        />
      )}

      {!snapshot && loading && (
        // EmptyState's box, with a spinner where its icon would be.
        <div className="flex flex-col items-center gap-2 rounded-md border-[1.5px] border-dashed border-border-strong bg-surface px-6 py-12 text-center text-muted">
          <Spinner />
          <strong className="text-md text-text">Loading issues from Linear…</strong>
          <div className="tabular-nums">
            {progress
              ? `Reading history ${progress.done} of ${progress.total} (${progress.ident})`
              : 'This can take a moment the first time.'}
          </div>
        </div>
      )}

      {!snapshot && !loading && !error && (
        <EmptyState icon="chart" title="No data yet">
          {isAuthed ? (
            <>
              <div>Fetch this dashboard's issues from Linear to draw the burnup.</div>
              <Button className="mt-3" onClick={() => refresh()}>
                <Icon name="refresh" /> Load from Linear
              </Button>
            </>
          ) : (
            <>
              <div>Connect Linear so this dashboard can load its issues.</div>
              <Button className="mt-3" onClick={connectLinear}>
                Connect Linear
              </Button>
            </>
          )}
        </EmptyState>
      )}
    </Container>
  )
}
