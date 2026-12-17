import type { ChartSeries } from '../lib/dashboard/chart-data'
import { cx, fmtDay, fmtNum } from './ui'

type Goal = ChartSeries['goals'][number]
export type GoalTone = 'good' | 'bad' | 'neutral'

const DAY: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }
const TONE_TEXT: Record<GoalTone, string> = { good: 'text-green', bad: 'text-red', neutral: 'text-text' }

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** When a goal lands against its own date, in words. Shared by the cards and the chart. */
export function readGoalOutcome(
  goal: Goal,
  series: ChartSeries,
): { tone: GoalTone; headline: string; when: string | null } {
  const diff = goal.doneIdx - goal.dueIdx
  const size = goal.level[series.todayIdx] ?? 0
  if (size <= 0) return { tone: 'neutral', headline: 'Nothing estimated yet', when: null }
  if (goal.complete) {
    return {
      tone: diff <= 0 ? 'good' : 'bad',
      headline:
        diff < 0
          ? `Done, ${plural(-diff, 'day')} early`
          : diff > 0
            ? `Done, ${plural(diff, 'day')} late`
            : 'Done on the day',
      when: goal.doneDate ? `Finished ${fmtDay(goal.doneDate, DAY)}` : null,
    }
  }
  if (series.forecastBasis === 'none') return { tone: 'neutral', headline: 'No forecast yet', when: null }
  if (!goal.doneDate)
    return { tone: 'bad', headline: 'More than 4 weeks late', when: 'No finish in sight at this pace' }
  return {
    tone: diff <= 0 ? 'good' : 'bad',
    headline:
      diff > 0
        ? `${plural(diff, 'working day')} late`
        : diff < 0
          ? `${plural(-diff, 'day')} to spare`
          : 'Lands on the day',
    when: `Forecast ${fmtDay(goal.doneDate, DAY)}`,
  }
}

/**
 * One card per goal, in the order they're done: how much of it has shipped and
 * when the forecast gets to it. The same goals are the finish lines on the chart.
 */
export function GoalsPanel({
  series,
  needs,
  velocity,
}: {
  series: ChartSeries
  /** For each goal, in order: the pace its date asks for from here (null = no working time left before it). */
  needs?: { needed: number | null; remaining: number }[]
  /** The team's measured pace, or null when nothing has shipped lately. */
  velocity?: number | null
}) {
  return (
    <ol
      className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3"
      aria-label="Goals, in the order they are done"
    >
      {series.goals.map((goal, i) => {
        const { tone, headline, when } = readGoalOutcome(goal, series)
        const pct = goal.size > 0 ? Math.round((goal.shipped / goal.size) * 100) : 0
        const need = needs?.[i]
        const paced = velocity !== null && velocity !== undefined
        return (
          <li
            key={goal.id}
            className="flex min-w-0 flex-col gap-[3px] rounded-sm border border-border bg-surface-2 px-4 py-3"
          >
            <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-soft">
              <span
                className="grid size-[18px] shrink-0 place-items-center rounded-full text-2xs font-bold text-white tabular-nums"
                style={{ background: goal.color }}
              >
                {i + 1}
              </span>
              <span className="truncate">{goal.label}</span>
            </div>
            <strong className={cx('mt-1 text-lg font-bold tracking-tight', TONE_TEXT[tone])}>{headline}</strong>
            <div className="text-xs text-muted">
              {when ? `${when} · ` : ''}due {fmtDay(goal.dueDate, DAY)}
            </div>
            {need && need.remaining > 0 && (
              <div className="mt-0.5 text-xs text-muted tabular-nums">
                {need.needed === null ? (
                  'No working time left before its date'
                ) : (
                  <>
                    Needs{' '}
                    <b
                      className={cx(
                        'font-semibold',
                        !paced ? 'text-text' : velocity < need.needed ? 'text-red' : 'text-green',
                      )}
                    >
                      {fmtNum(need.needed)}
                    </b>{' '}
                    pts / person-day{paced && <> · team is at {fmtNum(velocity)}</>}
                  </>
                )}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-2 text-xs whitespace-nowrap text-muted">
              <span className="h-1.5 max-w-[120px] flex-[1_1_56px] overflow-hidden rounded-full bg-border">
                <i className="block h-full rounded-full bg-text" style={{ width: `${Math.min(100, pct)}%` }} />
              </span>
              <span className="tabular-nums">
                <b className="font-semibold text-text">{fmtNum(goal.shipped)}</b> of {fmtNum(goal.size)} pts · {pct}%
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
