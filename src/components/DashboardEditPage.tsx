import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { goalColor } from '../lib/dashboard/colors'
import {
  allEstimateMatches,
  applyEstimateSource,
  compileEstimatePattern,
  extractEstimate,
} from '../lib/dashboard/estimates'
import { planGoals } from '../lib/dashboard/goal-plan'
import {
  fieldOptions,
  lineFilters,
  lineTargetDate,
  matchesLine,
  missingScopeFields,
  resolveScopeLines,
  SCOPE_FIELDS,
  scopeLineLabel,
} from '../lib/dashboard/scope-lines'
import type { DashboardConfig, LinearScope, ScopeFilter, ScopeLine } from '../lib/dashboard/types'
import { velocityWindowPhrase } from '../lib/dashboard/velocity'
import { workingDaysBetween } from '../lib/date/working-days'
import type { LinearIssue } from '../lib/linear/types'
import { useScopeIssues } from '../lib/linear/use-linear'
import { useProjectMilestones, useTeamScope, useTeams } from '../lib/linear/use-linear-meta'
import type { Person } from '../lib/people/types'
import {
  loadDashboards,
  loadIssuesCache,
  loadLinearAuth,
  loadPeople,
  upsertDashboard,
} from '../lib/storage/local-storage'
import { connectLinear } from './AuthButton'
import { Combobox } from './Combobox'
import { UnmatchedTicketsModal } from './UnmatchedTicketsModal'
import {
  Avatar,
  ColorPicker,
  DateRangeInput,
  fmtDay,
  fmtNum,
  Icon,
  personColor,
  SaveState,
  Segmented,
  WeekDots,
  WeekdayPicker,
} from './ui'

const SCOPE_CHOICES: { mode: LinearScope['mode']; title: string; sub: string }[] = [
  { mode: 'milestone', title: 'Milestone', sub: 'One milestone in a project' },
  { mode: 'project', title: 'Project', sub: 'Everything in a project' },
  { mode: 'cycle', title: 'Cycle', sub: "A team's sprint" },
  { mode: 'filter', title: 'Custom filter', sub: 'Advanced — raw Linear filter' },
]

const FILTER_PRESETS: { label: string; filter: Record<string, unknown> }[] = [
  {
    label: 'Issues with label “urgent” in this team',
    filter: { labels: { name: { containsAny: ['urgent'] } } },
  },
  {
    label: 'Issues assigned to me',
    filter: { assignee: { isMe: { eq: true } } },
  },
  {
    label: 'High-priority not yet shipped',
    filter: {
      and: [{ priority: { lte: 2 } }, { state: { type: { in: ['unstarted', 'started'] } } }],
    },
  },
  {
    label: 'Created in the last 30 days',
    filter: { createdAt: { gte: '-P30D' } },
  },
]

function FilterField({
  scope,
  onChange,
}: {
  scope: { mode: 'filter'; filter: Record<string, unknown>; label?: string }
  onChange: (filter: Record<string, unknown>, label?: string) => void
}) {
  const [text, setText] = useState(() => JSON.stringify(scope.filter, null, 2))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Sync external scope changes back into the textarea
    setText(JSON.stringify(scope.filter, null, 2))
    setError(null)
  }, [scope.filter])

  function commit(next: string) {
    setText(next)
    try {
      const parsed = JSON.parse(next)
      if (typeof parsed !== 'object' || parsed == null) throw new Error('Filter must be a JSON object.')
      setError(null)
      onChange(parsed, scope.label)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <label className="field">
        <span className="field-label">
          Filter label <span className="opt">optional</span>
        </span>
        <input
          className="input"
          value={scope.label ?? ''}
          onChange={(e) => onChange(scope.filter, e.target.value)}
          placeholder="e.g. Backend urgent items"
        />
      </label>
      <div className="field">
        <label className="field-label" htmlFor="filter-json">
          Linear issue filter (JSON)
        </label>
        <textarea
          id="filter-json"
          className="textarea mono"
          rows={10}
          value={text}
          onChange={(e) => commit(e.target.value)}
          spellCheck={false}
          aria-invalid={!!error}
        />
        {error && <div className="helper error">This isn't valid JSON yet: {error}</div>}
        <div className="helper">
          Uses Linear's <code>IssueFilter</code> syntax — <code>and</code>/<code>or</code>, <code>team</code>,{' '}
          <code>project</code>, <code>cycle</code>, <code>state</code>, <code>labels</code>, <code>assignee</code>,{' '}
          <code>priority</code>, dates.{' '}
          <a
            href="https://developers.linear.app/docs/graphql/working-with-the-graphql-api"
            target="_blank"
            rel="noopener"
          >
            Linear's docs
          </a>
        </div>
      </div>
      <div className="field">
        <span className="field-label">Start from an example</span>
        <div className="btn-row">
          {FILTER_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="btn secondary sm"
              onClick={() => commit(JSON.stringify(p.filter, null, 2))}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}

function AssignmentEditor({
  person,
  color,
  assignment,
  onChange,
}: {
  person: import('../lib/people/types').Person
  color: string
  assignment: import('../lib/dashboard/types').PersonAssignment
  onChange: (next: Partial<import('../lib/dashboard/types').PersonAssignment>) => void
}) {
  const [open, setOpen] = useState(false)
  const periods = assignment.periods ?? []

  function addPeriod() {
    const t = new Date().toISOString().slice(0, 10)
    onChange({ periods: [...periods, { start: t, end: t, weeklySchedule: person.weeklySchedule }] })
  }
  function updatePeriod(i: number, next: Partial<import('../lib/dashboard/types').PersonPeriod>) {
    const list = [...periods]
    list[i] = { ...list[i], ...next }
    onChange({ periods: list })
  }
  function removePeriod(i: number) {
    onChange({ periods: periods.filter((_, idx) => idx !== i) })
  }
  function clearPeriods() {
    onChange({ periods: [] })
  }

  return (
    <div className={`acc flat ${open ? 'open' : ''}`}>
      <button type="button" className="acc-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Avatar name={person.name} color={color} />
        <span className="acc-main">
          <span className="acc-title" style={{ display: 'block' }}>
            {person.name || 'Unnamed'}
          </span>
          <span className="acc-sub">
            {periods.length === 0
              ? 'Whole project, usual week'
              : `${periods.length} custom period${periods.length === 1 ? '' : 's'}`}
          </span>
        </span>
        <span className="acc-chev">
          <Icon name="chevronDown" />
        </span>
      </button>

      {open && (
        <div className="acc-body">
          {periods.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>
              On the project for the whole window, working their usual week. Add a period if they join late, leave
              early, or work different days for a stretch.
            </p>
          ) : (
            <div className="row-list">
              {periods.map((p, i) => (
                <div className="row-item" key={i}>
                  <DateRangeInput size="sm" start={p.start} end={p.end} onChange={(r) => updatePeriod(i, r)} />
                  <WeekdayPicker
                    size="sm"
                    value={p.weeklySchedule ?? person.weeklySchedule}
                    onChange={(next) => updatePeriod(i, { weeklySchedule: next })}
                  />
                  <span className="grow" />
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => removePeriod(i)}
                    aria-label="Remove period"
                    title="Remove period"
                  >
                    <Icon name="x" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="btn-row">
            <button type="button" className="btn secondary sm" onClick={addPeriod}>
              <Icon name="plus" /> Add period
            </button>
            {periods.length > 0 && (
              <button type="button" className="btn ghost sm" onClick={clearPeriods}>
                Reset to whole project
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const ESTIMATE_EXAMPLES: { label: string; pattern: string }[] = [
  { label: 'Estimate: 3 days', pattern: 'estimate:\\W*(\\d+(?:[.,]\\d+)?)' },
  { label: '[3d] in the title', pattern: '\\[(\\d+(?:[.,]\\d+)?)\\s*d\\]' },
  { label: '3 days anywhere', pattern: '(\\d+(?:[.,]\\d+)?)\\s*days?\\b' },
]

/**
 * A date input that only reports finished dates. Typing a year digit by digit
 * makes browsers report "0002-12-22" and the like on the way; acting on those
 * would reject the date and snap the field back mid-typing.
 */
function DateField({
  value,
  min,
  onCommit,
  ...rest
}: {
  value: string
  min?: string
  onCommit: (next: string) => void
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'min' | 'onChange' | 'type'>) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <input
      {...rest}
      type="date"
      className="input"
      value={draft}
      min={min}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        if (/^20\d\d-\d\d-\d\d$/.test(v) && (!min || v >= min)) onCommit(v)
      }}
      onBlur={() => setDraft(value)}
    />
  )
}

/** The editor's own fetch of the scope's tickets, which the pickers and previews read from the cache. */
interface TicketLoad {
  /** A scope is chosen, so there is something to fetch. */
  ready: boolean
  signedIn: boolean
  loading: boolean
  error: string | null
  /** The scope's tickets, once known: last time's cached copy first, then the fresh fetch. */
  issues: LinearIssue[] | null
  /** The same tickets with their status history, which measuring the team's pace needs. Slower to arrive. */
  history: LinearIssue[] | null
  historyLoading: boolean
}

/** One condition on a scope line: field, is / is not, and the values picked. */
function ScopeFilterRow({
  filter,
  issues,
  loading,
  onChange,
  onRemove,
}: {
  filter: ScopeFilter
  issues: LinearIssue[]
  loading: boolean
  onChange: (next: ScopeFilter) => void
  onRemove: () => void
}) {
  const fieldLabelId = useId()
  const valueLabelId = useId()
  const fieldName = SCOPE_FIELDS.find((f) => f.field === filter.field)?.label ?? filter.field
  const options = useMemo(() => fieldOptions(issues, filter.field), [issues, filter.field])
  const remaining = options.filter((o) => !filter.values.includes(o))
  return (
    <div className="filter-row">
      <span id={fieldLabelId} className="sr-only">
        Field
      </span>
      <span id={valueLabelId} className="sr-only">
        Add a {fieldName.toLowerCase()}
      </span>
      <div className="filter-field">
        <Combobox
          labelId={fieldLabelId}
          options={SCOPE_FIELDS.map((f) => ({ value: f.field, label: f.label }))}
          value={filter.field}
          onChange={(v) => onChange({ field: v as ScopeFilter['field'], values: [], exclude: filter.exclude })}
          placeholder="Field"
          searchPlaceholder="Search fields…"
        />
      </div>
      <Segmented
        label={`${fieldName} is or is not`}
        value={filter.exclude ? 'not' : 'is'}
        options={[
          { value: 'is', label: 'is' },
          { value: 'not', label: 'is not' },
        ]}
        onChange={(v) => onChange({ ...filter, exclude: v === 'not' || undefined })}
      />
      <div className="filter-values">
        {filter.values.map((v) => (
          <span className="chip removable" key={v}>
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange({ ...filter, values: filter.values.filter((x) => x !== v) })}
            >
              <Icon name="x" size={10} />
            </button>
          </span>
        ))}
        <div className="filter-add">
          <Combobox
            labelId={valueLabelId}
            options={remaining.map((o) => ({ value: o, label: o }))}
            value=""
            onChange={(v) => onChange({ ...filter, values: [...filter.values, v] })}
            placeholder={
              remaining.length === 0 && options.length === 0
                ? loading
                  ? 'Loading tickets…'
                  : 'No tickets loaded'
                : filter.values.length
                  ? 'or…'
                  : `Pick ${fieldName.toLowerCase()}…`
            }
            searchPlaceholder={`Search ${fieldName.toLowerCase()}…`}
            disabled={remaining.length === 0}
          />
        </div>
      </div>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Remove ${fieldName} filter`}
        title="Remove filter"
        onClick={onRemove}
      >
        <Icon name="x" />
      </button>
    </div>
  )
}

/** Extra scope lines for the burnup, each a stack of filters on Linear fields. */
function ScopeLinesField({
  cfg,
  tickets,
  people,
  onChange,
}: {
  cfg: DashboardConfig
  tickets: TicketLoad
  people: Person[]
  /** The goals, and the dashboard's target date: the last goal's. */
  onChange: (next: ScopeLine[] | undefined, targetDate: string) => void
}) {
  const lines = resolveScopeLines(cfg)
  // Picker values and the live totals come from the scope's tickets, which the editor loads itself.
  const cached = useMemo(
    // With the same estimates the dashboard uses, so the points here match it.
    () => applyEstimateSource(tickets.issues ?? [], cfg.estimateFromText).issues,
    [tickets.issues, cfg.estimateFromText],
  )
  const pts = (list: LinearIssue[]) => fmtNum(list.reduce((s, i) => s + (i.estimate ?? 0), 0))
  // What each date asks of the team, against the pace it has actually had.
  const withHistory = useMemo(
    () => (tickets.history ? applyEstimateSource(tickets.history, cfg.estimateFromText).issues : null),
    [tickets.history, cfg.estimateFromText],
  )
  const plan = useMemo(
    () => planGoals(cfg, people, cached, withHistory, todayISO()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      cfg.scopeLines,
      cfg.startDate,
      cfg.targetDate,
      cfg.peopleAssignments,
      cfg.bucketMapping,
      cfg.velocityWindowDays,
      people,
      cached,
      withHistory,
    ],
  )
  const hasTeam = cfg.peopleAssignments.length > 0

  // Every goal carries its own date, and the last goal's date is the dashboard's.
  const commit = (next: ScopeLine[]) => {
    const dated = next.map((l, i) => ({ ...l, targetDate: lineTargetDate(cfg, l), target: i === next.length - 1 }))
    onChange(dated, dated[dated.length - 1].targetDate)
  }
  const setLine = (id: string, patch: Partial<ScopeLine>) =>
    commit(lines.map((l) => (l.id === id ? { ...l, ...patch, priorities: undefined } : l)))
  const move = (from: number, to: number) => {
    const next = [...lines]
    next.splice(to, 0, ...next.splice(from, 1))
    commit(next)
  }
  const remove = (id: string) => {
    const next = lines.filter((l) => l.id !== id)
    // Removing the last goal goes back to the default: everything, by the same date.
    if (next.length) commit(next)
    else onChange(undefined, cfg.targetDate)
  }
  const add = (filters: ScopeFilter[]) => commit([...lines, { id: crypto.randomUUID(), filters }])
  return (
    <div className="field">
      <span className="field-label">Goals</span>
      <div className="helper" style={{ marginTop: 0, marginBottom: 'var(--s-3)' }}>
        A goal is a set of tickets and a date to hit them by. Pick the tickets by stacking filters on any Linear field —
        a goal with no filters is every ticket. Goals are done <strong>in order</strong>: the team finishes the first,
        then moves on to the next. The forecast runs the team's pace through them in turn, so the dashboard shows when
        each one lands.
      </div>
      {cached.length === 0 && (
        <div className={`helper ${tickets.error ? 'error' : ''}`} style={{ marginBottom: 'var(--s-3)' }}>
          {tickets.loading
            ? 'Loading tickets from Linear…'
            : tickets.error
              ? `Couldn't load tickets: ${tickets.error}`
              : !tickets.signedIn
                ? 'Connect Linear to load the tickets — the pickers list the milestones, labels, people and statuses found on them.'
                : tickets.ready
                  ? "No tickets found here yet, so there's nothing to pick from."
                  : 'Choose what to track above — the pickers list the milestones, labels, people and statuses found on its tickets.'}
        </div>
      )}
      {cached.length > 0 && missingScopeFields(cached) && (
        <div className="helper error" style={{ marginBottom: 'var(--s-3)' }}>
          Labels, assignees, projects and cycles aren't loaded yet — refresh the dashboard, then come back.
        </div>
      )}

      {lines.map((line, idx) => {
        const filters = lineFilters(line)
        const matched = cached.filter((iss) => matchesLine(iss, line))
        return (
          <div className="sub-panel scope-line" key={line.id}>
            <div className="scope-line-head">
              <span
                className="goal-num"
                style={{ background: goalColor(line.color, idx) }}
                title={`Done ${idx === 0 ? 'first' : `after goal ${idx}`}`}
              >
                {idx + 1}
              </span>
              <input
                className="input"
                value={line.label ?? ''}
                placeholder={scopeLineLabel(line)}
                aria-label="Goal name"
                onChange={(e) => setLine(line.id, { label: e.target.value || undefined, filters })}
              />
              <ColorPicker
                value={goalColor(line.color, idx)}
                onChange={(color) => setLine(line.id, { color, filters })}
                label={`Colour for ${scopeLineLabel(line)} on the chart`}
              />
              <label className="goal-due">
                <span>Due</span>
                <DateField
                  value={lineTargetDate(cfg, line)}
                  min={cfg.startDate}
                  onCommit={(v) => setLine(line.id, { targetDate: v, filters })}
                />
              </label>
              {lines.length > 1 && (
                <span className="goal-move">
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === 0}
                    aria-label={`Move ${scopeLineLabel(line)} earlier`}
                    title="Do this goal earlier"
                    onClick={() => move(idx, idx - 1)}
                  >
                    <span className="flip">
                      <Icon name="chevronDown" />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={idx === lines.length - 1}
                    aria-label={`Move ${scopeLineLabel(line)} later`}
                    title="Do this goal later"
                    onClick={() => move(idx, idx + 1)}
                  >
                    <Icon name="chevronDown" />
                  </button>
                </span>
              )}
              <button
                type="button"
                className="icon-btn danger"
                aria-label={`Remove goal ${scopeLineLabel(line)}`}
                title="Remove goal"
                onClick={() => remove(line.id)}
              >
                <Icon name="trash" />
              </button>
            </div>
            {idx > 0 && lineTargetDate(cfg, line) < lineTargetDate(cfg, lines[idx - 1]) && (
              <div className="helper error" style={{ marginTop: 0, marginBottom: 'var(--s-3)' }}>
                This is due before the goal above it, but goals are done in order. Move it up, or change a date.
              </div>
            )}
            {filters.map((f, i) => (
              <ScopeFilterRow
                key={i}
                filter={f}
                issues={cached}
                loading={tickets.loading}
                onChange={(next) => setLine(line.id, { filters: filters.map((x, j) => (j === i ? next : x)) })}
                onRemove={() => setLine(line.id, { filters: filters.filter((_, j) => j !== i) })}
              />
            ))}
            <div className="scope-line-foot">
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  const unused =
                    SCOPE_FIELDS.find((sf) => !filters.some((f) => f.field === sf.field)) ?? SCOPE_FIELDS[0]
                  setLine(line.id, { filters: [...filters, { field: unused.field, values: [] }] })
                }}
              >
                <Icon name="plus" /> {filters.length ? 'And…' : 'Add filter'}
              </button>
              {cached.length > 0 && (
                <span className="muted num scope-line-count">
                  {matched.length} ticket{matched.length === 1 ? '' : 's'} · {pts(matched)} pts
                </span>
              )}
            </div>
            <GoalPace
              plan={plan.goals[idx]}
              recentPace={plan.recentPace}
              over={velocityWindowPhrase(cfg)}
              due={lineTargetDate(cfg, line)}
              hasTeam={hasTeam}
              hasTickets={cached.length > 0}
              measuring={withHistory === null && tickets.historyLoading}
              onUse={(date) => setLine(line.id, { targetDate: date })}
            />
          </div>
        )
      })}

      <div className="btn-row" style={{ marginTop: lines.length ? 'var(--s-3)' : 0 }}>
        <button type="button" className="btn secondary sm" onClick={() => add([{ field: 'priority', values: [] }])}>
          <Icon name="plus" /> Add goal
        </button>
      </div>
    </div>
  )
}

const PACE_DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }
const daysApart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

/**
 * Under a goal: the pace its date needs drawn against the pace the team has
 * had, and where that pace lands on a line from today to the goal's date.
 */
function GoalPace({
  plan,
  recentPace,
  over,
  due,
  hasTeam,
  hasTickets,
  measuring,
  onUse,
}: {
  /** What the team's pace is averaged over: "last 2 wks". */
  over: string
  plan: ReturnType<typeof planGoals>['goals'][number] | undefined
  recentPace: number | null
  due: string
  hasTeam: boolean
  hasTickets: boolean
  /** The ticket history the team's pace is measured from is still loading. */
  measuring: boolean
  onUse: (date: string) => void
}) {
  if (!plan || !hasTickets) return null
  if (plan.remaining <= 0) return <div className="goal-pace note">Everything in this goal has shipped.</div>
  if (!hasTeam) return <div className="goal-pace note">Pick the team below to see the pace this date needs.</div>

  const tight = plan.needed === null || (recentPace !== null && plan.needed > recentPace)
  const tone = tight ? 'bad' : recentPace !== null ? 'good' : ''
  const scale = Math.max(plan.needed ?? 0, recentPace ?? 0) || 1
  const width = (v: number) => `${Math.max(2, (v / scale) * 100)}%`

  // The date line runs from today to whichever is later, the goal's date or where the pace lands.
  const today = todayISO()
  const end = plan.realistic && plan.realistic > due ? plan.realistic : due
  const span = Math.max(1, daysApart(today, end))
  const at = (iso: string) => `${Math.min(100, Math.max(0, (daysApart(today, iso) / span) * 100))}%`
  const late = plan.lateBy !== null && plan.lateBy > 0
  const gapFrom = plan.realistic && plan.realistic < due ? plan.realistic : due
  const gapTo = plan.realistic && plan.realistic > due ? plan.realistic : due
  const days = (n: number) => `${n} working day${n === 1 ? '' : 's'}`

  return (
    <div className={`goal-pace ${tone}`}>
      <div
        className="pace-bars"
        role="img"
        aria-label={`Pace needed ${plan.needed === null ? "can't be met" : fmtNum(plan.needed)} points per person-day; the team over the ${over} ${recentPace === null ? 'not measured' : fmtNum(recentPace)}`}
      >
        <span className="pace-label">Pace this date needs</span>
        <span className="pace-track">
          <i className="need" style={{ width: plan.needed === null ? '100%' : width(plan.needed) }} />
        </span>
        <span className="pace-value num">
          {plan.needed === null ? (
            'no working time left'
          ) : (
            <>
              <b>{fmtNum(plan.needed)}</b> pts / person-day
            </>
          )}
        </span>
        <span className="pace-label">Team, {over}</span>
        <span className="pace-track">
          {recentPace !== null && <i className="had" style={{ width: width(recentPace) }} />}
        </span>
        <span className="pace-value num">
          {recentPace !== null ? (
            <>
              <b>{fmtNum(recentPace)}</b> pts / person-day
            </>
          ) : measuring ? (
            'measuring…'
          ) : (
            'nothing shipped yet'
          )}
        </span>
      </div>
      <div className="pace-sub num">
        {fmtNum(plan.remaining)} pts left · {fmtNum(plan.personDays)} person-days before the date
      </div>

      {plan.realistic && (
        <div className="pace-dates">
          <div className="pace-line" aria-hidden="true">
            <i className="gap" style={{ left: at(gapFrom), width: `calc(${at(gapTo)} - ${at(gapFrom)})` }} />
            <i className="mark due" style={{ left: at(due) }} />
            <i className="mark lands" style={{ left: at(plan.realistic) }} />
          </div>
          <div className="pace-key">
            <span>Today</span>
            <span>
              <i className="mark due" /> Due {fmtDay(due, PACE_DAY)}
            </span>
            <span>
              <i className="mark lands" /> At the team's pace: <b>{fmtDay(plan.realistic, PACE_DAY)}</b>
              {plan.lateBy !== null && plan.lateBy !== 0 && (
                <>
                  {' '}
                  · {days(Math.abs(plan.lateBy))} {late ? 'late' : 'to spare'}
                </>
              )}
            </span>
            {late && (
              <button type="button" className="btn ghost sm" onClick={() => onUse(plan.realistic as string)}>
                Use {fmtDay(plan.realistic, PACE_DAY)}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Where estimates come from: Linear's field, or a number pulled out of each ticket's text. */
function EstimateSourceField({
  cfg,
  tickets,
  onChange,
}: {
  cfg: DashboardConfig
  tickets: TicketLoad
  onChange: (next: DashboardConfig['estimateFromText']) => void
}) {
  const source = cfg.estimateFromText
  // Try the pattern on whatever was last fetched for this scope.
  const cached = useMemo(() => tickets.issues, [tickets.issues])
  const compiled = source ? compileEstimatePattern(source.pattern) : null
  const preview = useMemo(() => {
    if (!cached || !compiled?.ok) return null
    const rows = cached.map((iss) => {
      const all = allEstimateMatches(iss, compiled.re)
      // Only a problem when the candidates disagree.
      const others = all.slice(1).filter((m) => m.value !== all[0].value)
      return { iss, found: extractEstimate(iss, compiled.re), from: all[0]?.line, others }
    })
    return {
      rows,
      ambiguous: rows.filter((r) => r.others.length > 0).length,
      matched: rows.filter((r) => r.found !== null).length,
      missingText: cached.some((i) => i.description === undefined),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cached, source?.pattern])
  const [showUnmatched, setShowUnmatched] = useState(false)
  const unmatched = preview ? preview.rows.filter((r) => r.found === null).map((r) => r.iss) : []
  // Show what needs fixing first: tickets with no match, then ones with two different answers.
  const sample = preview
    ? [
        ...preview.rows.filter((r) => r.found === null).slice(0, 3),
        ...preview.rows.filter((r) => r.found !== null && r.others.length > 0).slice(0, 3),
        ...preview.rows.filter((r) => r.found !== null && r.others.length === 0).slice(0, 4),
      ]
    : []

  return (
    <div className="field">
      <span className="field-label">Estimates</span>
      <Segmented
        label="Where estimates come from"
        value={source ? 'text' : 'linear'}
        options={[
          { value: 'linear', label: "Linear's estimate field" },
          { value: 'text', label: 'Read from ticket text' },
        ]}
        onChange={(v) => onChange(v === 'text' ? { pattern: ESTIMATE_EXAMPLES[0].pattern } : undefined)}
      />

      {source && (
        <div className="sub-panel">
          <label className="field">
            <span className="field-label">
              Pattern <span className="opt">regular expression</span>
            </span>
            <input
              className="input mono"
              value={source.pattern}
              onChange={(e) => onChange({ ...source, pattern: e.target.value })}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-invalid={compiled ? !compiled.ok : undefined}
              placeholder="estimate:\s*(\d+)"
            />
            {compiled && !compiled.ok ? (
              <div className="helper error">Not a valid pattern: {compiled.error}</div>
            ) : (
              <div className="helper">
                Searched in each ticket's title and description, ignoring case. The number in the first
                <code>( )</code> group becomes the estimate.
              </div>
            )}
          </label>

          <div className="field">
            <span className="field-label">Start from an example</span>
            <div className="btn-row">
              {ESTIMATE_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  className="btn secondary sm"
                  onClick={() => onChange({ ...source, pattern: ex.pattern })}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={!!source.fallbackToLinear}
              onChange={(e) => onChange({ ...source, fallbackToLinear: e.target.checked || undefined })}
            />
            <span>
              Use Linear's estimate when a ticket has no match
              <span className="helper" style={{ display: 'block', marginTop: 2 }}>
                Off: unmatched tickets count as unestimated, so the two scales never mix.
              </span>
            </span>
          </label>

          {compiled?.ok && (
            <div className="preview">
              {!preview ? (
                <div className="muted">
                  Open the dashboard once to load its tickets, then come back to test the pattern here.
                </div>
              ) : (
                <>
                  <div className="preview-head">
                    <strong className="num">
                      {preview.matched} of {preview.rows.length}
                    </strong>{' '}
                    tickets match
                    {preview.missingText && (
                      <span className="helper error" style={{ margin: 0 }}>
                        {' '}
                        · descriptions not loaded yet — refresh the dashboard
                      </span>
                    )}
                  </div>
                  {preview.ambiguous > 0 && (
                    <div className="helper error">
                      {preview.ambiguous} ticket{preview.ambiguous === 1 ? ' has' : 's have'} more than one match with
                      different numbers. The first one in the ticket is used. To pick a particular one, put its label in
                      the pattern, e.g. <code>sheet estimate:\W*(\d+(?:[.,]\d+)?)</code>.
                    </div>
                  )}
                  <table className="preview-table">
                    <thead>
                      <tr>
                        <th>Ticket</th>
                        <th className="r">From text</th>
                        <th className="r">Linear</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sample.map(({ iss, found, from, others }) => (
                        <tr key={iss.id}>
                          <td>
                            <span className="muted num">{iss.identifier}</span> {iss.title}
                            {from && <div className="preview-from">Used: “{from}”</div>}
                            {others.map((o, i) => (
                              <div key={i} className="preview-from miss">
                                Ignored: “{o.line}”
                              </div>
                            ))}
                          </td>
                          <td className={`r num ${found === null ? 'miss' : ''}`}>
                            {found === null ? 'no match' : found}
                          </td>
                          <td className="r num muted">{iss.estimate ?? '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.rows.length > sample.length && (
                    <div className="helper">
                      Showing {sample.length} of {preview.rows.length}, problems first.
                      {unmatched.length > 0 && (
                        <>
                          {' '}
                          <button type="button" className="link-btn" onClick={() => setShowUnmatched(true)}>
                            See all {unmatched.length} unmatched
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  {showUnmatched && (
                    <UnmatchedTicketsModal
                      issues={unmatched}
                      total={preview.rows.length}
                      fallbackToLinear={source?.fallbackToLinear}
                      onClose={() => setShowUnmatched(false)}
                    />
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const todayISO = () => new Date().toISOString().slice(0, 10)
const addDaysISO = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

function makeEmpty(): DashboardConfig {
  const start = todayISO()
  return {
    id: crypto.randomUUID(),
    name: '',
    scope: { mode: 'milestone', projectId: '', milestoneId: '' },
    startDate: start,
    targetDate: addDaysISO(start, 14),
    peopleAssignments: [],
  }
}

export function DashboardEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  // Read the dashboard being edited straight away, so there is never a blank one in hand under its id.
  const [cfg, setCfg] = useState<DashboardConfig>(
    () => (id && loadDashboards().find((d) => d.id === id)) || makeEmpty(),
  )
  // What's in storage (or, for a new dashboard, the untouched blank): only a difference from this is saved.
  const savedJSON = useRef(JSON.stringify(cfg))
  const people = loadPeople()
  const isAuthed = !!loadLinearAuth()

  useEffect(() => {
    if (!id) return
    const existing = loadDashboards().find((d) => d.id === id)
    if (existing) {
      savedJSON.current = JSON.stringify(existing)
      setCfg(existing)
    }
  }, [id])

  // Autosave on change (debounced). Editing without an explicit Save button.
  const [savedFlash, setSavedFlash] = useState(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    // Don't save an empty new record before user adds a name.
    if (!cfg.name && !id) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    // Nothing edited: nothing to save, now or on the way out.
    if (JSON.stringify(cfg) === savedJSON.current) {
      unsaved.current = null
      return
    }
    unsaved.current = cfg
    saveTimer.current = setTimeout(() => {
      upsertDashboard(cfg)
      savedJSON.current = JSON.stringify(cfg)
      unsaved.current = null
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1200)
    }, 350)
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [cfg, id])
  // Leaving within the debounce would otherwise drop the last edit.
  const unsaved = useRef<DashboardConfig | null>(null)
  useEffect(() => {
    const flush = () => {
      if (unsaved.current) {
        upsertDashboard(unsaved.current)
        savedJSON.current = JSON.stringify(unsaved.current)
      }
      unsaved.current = null
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  const { teams, error: teamsError } = useTeams()
  const teamId = 'teamId' in cfg.scope ? (cfg.scope.teamId ?? null) : null
  const { projects, cycles, loading: scopeLoading } = useTeamScope(teamId)
  const projId =
    cfg.scope.mode === 'project' || cfg.scope.mode === 'milestone'
      ? ((cfg.scope as { projectId?: string }).projectId ?? null)
      : null
  const { milestones, loading: msLoading } = useProjectMilestones(projId)

  function setScope(s: LinearScope) {
    setCfg({ ...cfg, scope: s })
  }

  function pickTeam(newTeamId: string) {
    const scope: LinearScope =
      cfg.scope.mode === 'milestone'
        ? { mode: 'milestone', teamId: newTeamId, projectId: '', milestoneId: '' }
        : cfg.scope.mode === 'project'
          ? { mode: 'project', teamId: newTeamId, projectId: '' }
          : { mode: 'cycle', teamId: newTeamId, cycleId: '' }
    setScope(scope)
  }

  function pickProject(newProjectId: string) {
    if (cfg.scope.mode === 'milestone') {
      setScope({ mode: 'milestone', teamId: cfg.scope.teamId, projectId: newProjectId, milestoneId: '' })
    } else if (cfg.scope.mode === 'project') {
      setScope({ mode: 'project', teamId: cfg.scope.teamId, projectId: newProjectId })
    }
    const proj = projects.find((p) => p.id === newProjectId)
    setCfg((c) => ({
      ...c,
      name: c.name || proj?.name || '',
      startDate: proj?.startDate || c.startDate,
      ...endingOn(c, proj?.targetDate),
    }))
  }

  /** A target date read from Linear: it becomes the last goal's date too, once goals carry their own. */
  function endingOn(
    c: DashboardConfig,
    date: string | null | undefined,
  ): Pick<DashboardConfig, 'targetDate' | 'scopeLines'> {
    if (!date) return { targetDate: c.targetDate, scopeLines: c.scopeLines }
    const lines = c.scopeLines
    return {
      targetDate: date,
      scopeLines: lines?.map((l, i) => (i === lines.length - 1 && l.targetDate ? { ...l, targetDate: date } : l)),
    }
  }

  function pickMilestone(newMilestoneId: string) {
    if (cfg.scope.mode !== 'milestone') return
    setScope({ ...cfg.scope, milestoneId: newMilestoneId })
    const ms = milestones.find((m) => m.id === newMilestoneId)
    const proj = projects.find((p) => p.id === (cfg.scope as { projectId: string }).projectId)
    setCfg((c) => ({
      ...c,
      name: c.name || `${proj?.name ?? ''} · ${ms?.name ?? ''}`.replace(/^ · | · $/, ''),
      ...endingOn(c, ms?.targetDate),
    }))
  }

  function pickCycle(newCycleId: string) {
    if (cfg.scope.mode !== 'cycle') return
    setScope({ ...cfg.scope, cycleId: newCycleId })
    const cyc = cycles.find((c) => c.id === newCycleId)
    setCfg((c) => ({
      ...c,
      name: c.name || (cyc ? (cyc.name ?? `Cycle ${cyc.number}`) : ''),
      startDate: cyc?.startsAt?.slice(0, 10) || c.startDate,
      ...endingOn(c, cyc?.endsAt?.slice(0, 10)),
    }))
  }

  function togglePerson(personId: string) {
    const has = cfg.peopleAssignments.some((a) => a.personId === personId)
    setCfg({
      ...cfg,
      peopleAssignments: has
        ? cfg.peopleAssignments.filter((a) => a.personId !== personId)
        : [...cfg.peopleAssignments, { personId }],
    })
  }

  function updateAssignment(personId: string, next: Partial<import('../lib/dashboard/types').PersonAssignment>) {
    setCfg({
      ...cfg,
      peopleAssignments: cfg.peopleAssignments.map((a) => (a.personId === personId ? { ...a, ...next } : a)),
    })
  }

  const scopeId = useMemo(() => {
    if (cfg.scope.mode === 'milestone') return cfg.scope.milestoneId
    if (cfg.scope.mode === 'project') return cfg.scope.projectId
    if (cfg.scope.mode === 'cycle') return cfg.scope.cycleId
    // "filter" mode is always "set" as long as the JSON parsed; use a sentinel.
    return Object.keys(cfg.scope.filter).length > 0 ? 'filter' : ''
  }, [cfg.scope])

  // Load the tickets here too, so the pickers below work before the dashboard has ever been opened.
  // A custom filter is edited as text, so it is only fetched from the dashboard itself.
  const fetchable = scopeId !== '' && cfg.scope.mode !== 'filter'
  const scopeIssues = useScopeIssues(fetchable ? cfg.scope : null, { light: true })
  // The full fetch, with each ticket's status history: slower, but it's what the pace figure is measured
  // from, and it leaves the dashboard's own copy fresh.
  const fullIssues = useScopeIssues(fetchable ? cfg.scope : null)
  const filterCached = useMemo(
    () => (fetchable ? null : ((loadIssuesCache(cfg.scope)?.issues as LinearIssue[] | undefined) ?? null)),
    [fetchable, cfg.scope],
  )
  const tickets: TicketLoad = {
    ready: fetchable,
    signedIn: isAuthed,
    loading: scopeIssues.loading,
    error: scopeIssues.error,
    // A custom filter isn't fetched here, but the dashboard may have left a copy.
    issues: fetchable ? (scopeIssues.issues ?? fullIssues.issues) : filterCached,
    history: fetchable ? fullIssues.issues : filterCached,
    historyLoading: fetchable && fullIssues.loading,
  }

  const workingDayCount = useMemo(
    () => (cfg.startDate && cfg.targetDate ? workingDaysBetween(cfg.startDate, cfg.targetDate).length : 0),
    [cfg.startDate, cfg.targetDate],
  )
  const isSelected = (personId: string) => cfg.peopleAssignments.some((a) => a.personId === personId)

  function pickMode(mode: LinearScope['mode']) {
    if (mode === cfg.scope.mode) return
    const teamId = 'teamId' in cfg.scope ? cfg.scope.teamId : undefined
    setScope(
      mode === 'milestone'
        ? { mode, teamId, projectId: '', milestoneId: '' }
        : mode === 'project'
          ? { mode, teamId, projectId: '' }
          : mode === 'cycle'
            ? { mode, teamId, cycleId: '' }
            : { mode: 'filter', filter: { state: { type: { in: ['unstarted', 'started', 'completed'] } } } },
    )
  }

  // A new dashboard isn't saved until it has a name, so there's nothing to open before then.
  const canOpen = cfg.name.trim().length > 0 && !!scopeId
  const openButton = (
    <button
      className="btn"
      onClick={() => navigate(`/dashboards/${cfg.id}`)}
      disabled={!canOpen}
      title={canOpen ? undefined : !scopeId ? 'Choose what to track first' : 'Give it a title first'}
    >
      View dashboard <Icon name="arrowRight" />
    </button>
  )

  return (
    <main className="container narrow">
      <Link to={id ? `/dashboards/${id}` : '/'} className="back-link">
        <Icon name="arrowLeft" size={14} /> {id ? 'Back to dashboard' : 'Dashboards'}
      </Link>
      <div className="page-head">
        <div>
          <h1>{id ? 'Edit dashboard' : 'New dashboard'}</h1>
          <div className="lede">
            <SaveState flash={savedFlash} />
          </div>
        </div>
        {openButton}
      </div>

      {!isAuthed && (
        <div className="banner warn">
          <Icon name="alert" />
          <div className="banner-body">
            <strong>Linear isn't connected.</strong> Teams, projects and milestones can't load until it is.
          </div>
          <button type="button" className="btn secondary sm" onClick={connectLinear}>
            Connect Linear
          </button>
        </div>
      )}
      {teamsError && (
        <div className="banner error" role="alert">
          <Icon name="alert" />
          <div className="banner-body">Couldn't load teams: {teamsError}</div>
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div className="head-main">
            <span className="step-num">1</span>
            <div>
              <h2>What to track</h2>
              <p>Choose where the issues come from in Linear.</p>
            </div>
          </div>
        </div>

        <div className="field">
          <div className="choice-grid" role="radiogroup" aria-label="Scope type">
            {SCOPE_CHOICES.map((c) => (
              <button
                key={c.mode}
                type="button"
                role="radio"
                aria-checked={cfg.scope.mode === c.mode}
                className="choice"
                onClick={() => pickMode(c.mode)}
              >
                <span className="choice-title">{c.title}</span>
                <span className="choice-sub">{c.sub}</span>
              </button>
            ))}
          </div>
        </div>

        {cfg.scope.mode === 'filter' && (
          <FilterField scope={cfg.scope} onChange={(filter, label) => setScope({ mode: 'filter', filter, label })} />
        )}

        {cfg.scope.mode !== 'filter' && (
          <div className="field-grid" style={{ marginBottom: 0 }}>
            <div className="field">
              <span className="field-label" id="scope-team">
                Team
              </span>
              <Combobox
                labelId="scope-team"
                options={(teams ?? []).map((t) => ({ value: t.id, label: t.name, hint: t.key }))}
                value={teamId ?? ''}
                onChange={pickTeam}
                disabled={!teams}
                loading={isAuthed && !teams && !teamsError}
                placeholder={teams ? 'Choose a team…' : isAuthed ? 'Loading teams…' : 'Connect Linear to load teams'}
                searchPlaceholder="Search teams…"
              />
            </div>

            {(cfg.scope.mode === 'milestone' || cfg.scope.mode === 'project') && (
              <div className="field">
                <span className="field-label" id="scope-project">
                  Project
                </span>
                <Combobox
                  labelId="scope-project"
                  options={projects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    hint: p.targetDate ? `due ${fmtDay(p.targetDate)}` : undefined,
                  }))}
                  value={(cfg.scope as { projectId?: string }).projectId ?? ''}
                  onChange={pickProject}
                  disabled={!teamId || scopeLoading}
                  loading={scopeLoading}
                  placeholder={
                    scopeLoading ? 'Loading projects…' : teamId ? 'Choose a project…' : 'Choose a team first'
                  }
                  searchPlaceholder="Search projects…"
                />
              </div>
            )}

            {cfg.scope.mode === 'milestone' && (
              <div className="field">
                <span className="field-label" id="scope-milestone">
                  Milestone
                </span>
                <Combobox
                  labelId="scope-milestone"
                  options={milestones.map((m) => ({
                    value: m.id,
                    label: m.name,
                    hint: m.targetDate ? `due ${fmtDay(m.targetDate)}` : undefined,
                  }))}
                  value={cfg.scope.milestoneId}
                  onChange={pickMilestone}
                  disabled={!projId || msLoading}
                  loading={msLoading}
                  placeholder={
                    msLoading ? 'Loading milestones…' : projId ? 'Choose a milestone…' : 'Choose a project first'
                  }
                  searchPlaceholder="Search milestones…"
                />
              </div>
            )}

            {cfg.scope.mode === 'cycle' && (
              <div className="field">
                <span className="field-label" id="scope-cycle">
                  Cycle
                </span>
                <Combobox
                  labelId="scope-cycle"
                  options={cycles.map((c) => ({
                    value: c.id,
                    label: c.name ?? `Cycle ${c.number}`,
                    hint: `${fmtDay(c.startsAt.slice(0, 10))} – ${fmtDay(c.endsAt.slice(0, 10))}`,
                  }))}
                  value={cfg.scope.cycleId}
                  onChange={pickCycle}
                  disabled={!teamId || scopeLoading}
                  loading={scopeLoading}
                  placeholder={scopeLoading ? 'Loading cycles…' : teamId ? 'Choose a cycle…' : 'Choose a team first'}
                  searchPlaceholder="Search cycles…"
                />
              </div>
            )}
          </div>
        )}

        <hr className="divider" />
        <EstimateSourceField
          cfg={cfg}
          tickets={tickets}
          onChange={(next) => setCfg({ ...cfg, estimateFromText: next })}
        />

        <hr className="divider" />
        <ScopeLinesField
          cfg={cfg}
          tickets={tickets}
          people={people}
          onChange={(next, targetDate) => setCfg({ ...cfg, scopeLines: next, targetDate })}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <div className="head-main">
            <span className="step-num">2</span>
            <div>
              <h2>Name, start date and theme</h2>
              <p>Filled in from Linear when you pick a scope — change anything you like.</p>
            </div>
          </div>
        </div>

        <label className="field">
          <span className="field-label">Title</span>
          <input
            className="input lg"
            value={cfg.name}
            onChange={(e) => setCfg({ ...cfg, name: e.target.value })}
            placeholder="e.g. Checkout · Beta launch"
          />
        </label>

        <div className="field">
          <span className="field-label" id="start-date-label">
            Start date
          </span>
          <div className="inline-row">
            <DateField
              style={{ width: 170 }}
              aria-labelledby="start-date-label"
              value={cfg.startDate}
              onCommit={(v) => setCfg({ ...cfg, startDate: v })}
            />
            <span className="chip num">
              <Icon name="calendar" size={13} />
              {workingDayCount} working day{workingDayCount === 1 ? '' : 's'} to {fmtDay(cfg.targetDate)}
            </span>
          </div>
          <div className="helper">
            When work begins. The dates to hit are set on the goals above; the last goal's date ends the dashboard.
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div className="head-main">
            <span className="step-num">3</span>
            <div>
              <h2>Team</h2>
              <p>Who's working on this. Their schedules and time off set the expected pace.</p>
            </div>
          </div>
          <Link to="/people" className="btn ghost sm">
            Manage people <Icon name="arrowRight" size={14} />
          </Link>
        </div>

        {people.length === 0 ? (
          <div className="empty compact">
            <span className="empty-icon">
              <Icon name="users" size={20} />
            </span>
            <strong>No people yet</strong>
            <div>Add your team once on the People page, then pick them here.</div>
            <Link to="/people" className="btn secondary">
              Go to People
            </Link>
          </div>
        ) : (
          <>
            <div className="people-checklist">
              {people.map((p, i) => (
                <label key={p.id} className={`people-check ${isSelected(p.id) ? 'checked' : ''}`}>
                  <input type="checkbox" checked={isSelected(p.id)} onChange={() => togglePerson(p.id)} />
                  <Avatar name={p.name} color={personColor(i)} />
                  <span className="who">
                    <span className="name" style={{ display: 'block' }}>
                      {p.name || 'Unnamed'}
                    </span>
                    <span className="sub">
                      <WeekDots value={p.weeklySchedule} /> {p.weeklySchedule.length} days
                    </span>
                  </span>
                  <span className="tick">
                    <Icon name="check" size={12} />
                  </span>
                </label>
              ))}
            </div>

            {cfg.peopleAssignments.length > 0 && (
              <>
                <hr className="divider" />
                <div style={{ marginBottom: 'var(--s-3)' }}>
                  <h3>Involvement</h3>
                  <p className="muted" style={{ fontSize: 13, margin: '2px 0 0' }}>
                    Everyone counts for the whole project by default. Open a person to limit when they're on it.
                  </p>
                </div>
                {cfg.peopleAssignments.map((a) => {
                  const idx = people.findIndex((p) => p.id === a.personId)
                  if (idx < 0) return null
                  return (
                    <AssignmentEditor
                      key={a.personId}
                      person={people[idx]}
                      color={personColor(idx)}
                      assignment={a}
                      onChange={(next) => updateAssignment(a.personId, next)}
                    />
                  )
                })}
              </>
            )}
          </>
        )}
      </section>

      <div className="page-head" style={{ marginTop: 'var(--s-5)', marginBottom: 0, alignItems: 'center' }}>
        <SaveState flash={savedFlash} />
        {openButton}
      </div>
    </main>
  )
}
