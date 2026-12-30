import type { ChartSeries } from '../lib/dashboard/chart-data'
import type { DashboardSnapshot } from '../lib/dashboard/types'
import { BurnupChart, readGoal } from './BurnupChart'
import { cx, fmtDay, fmtNum, ProgressBar, RagBadge } from './ui'

interface Props {
  title: string
  snapshot: DashboardSnapshot
  chart: ChartSeries
  targetISO: string
  /** What the velocity is averaged over: "last 10 working days". */
  velocityOver: string
  /** The goal cards, when the dashboard has more than one goal. */
  goals?: React.ReactNode
}

function pct(n: number) {
  return Math.round(n)
}
const fmt = fmtNum

/* The three figures under the verdict: a column each, with a rule between them; stacked on a narrow screen. */
const STAT =
  'flex min-w-0 flex-col gap-1.5 border-l border-border px-6 first:border-l-0 first:pl-0 last:pr-0 max-[760px]:border-l-0 max-[760px]:px-0'
/* Every label row is the same height, badge or not, so the three columns line up. */
const STAT_LABEL =
  'flex min-h-[26px] items-center justify-between gap-1.5 text-xs font-semibold whitespace-nowrap text-muted'
const STAT_VALUE = 'flex items-baseline gap-1.5 text-2xl leading-[1.15] font-bold tracking-tight whitespace-nowrap'
const STAT_UNIT = 'text-xs font-medium tracking-normal text-muted'
/* The note under a figure wraps instead of being cut off mid-word. */
const STAT_NOTE = 'text-xs text-muted'
const NOTE_TONES: Record<string, string> = { good: 'font-semibold text-green!', bad: 'font-semibold text-red!' }
const VERDICT_TONES: Record<string, string> = { good: 'border-green', bad: 'border-red' }

export function SnapshotCard({ title, snapshot, chart, targetISO, goals, velocityOver }: Props) {
  const niceDate = fmtDay(snapshot.asOf, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const niceTarget = fmtDay(targetISO, { weekday: 'short', day: 'numeric', month: 'short' })
  const remainingPts = snapshot.totalPts - snapshot.shippedPts
  const inScope = chart.goals.length > 1 ? `across all ${chart.goals.length} goals` : 'in scope'
  const needText = `Need ${fmt(snapshot.requiredVelocity)} to hit ${niceTarget}`
  // Nothing shipped in the window yet: there's no velocity to judge, only what the target asks for.
  const unmeasured = chart.forecastBasis === 'none' && remainingPts > 0
  const velocityNote =
    snapshot.totalPts <= 0
      ? { text: 'No estimated issues yet', tone: '' }
      : remainingPts <= 0
        ? { text: 'Everything shipped', tone: 'good' }
        : snapshot.requiredVelocity <= 0
          ? { text: 'No capacity left', tone: 'bad' }
          : unmeasured
            ? { text: needText, tone: '' }
            : { text: needText, tone: snapshot.actualVelocity >= snapshot.requiredVelocity ? 'good' : 'bad' }
  // With several goals "the target" is ambiguous: each goal card says what its own date asks for.
  const perGoal = chart.goals.length > 1 && remainingPts > 0 && snapshot.totalPts > 0

  const goal = readGoal(chart)

  return (
    // The card sits in a warm neutral frame, the app's own tone a shade deeper than the page. It is part of
    // the exported image.
    <div id="snapshot-area" className="rounded-lg bg-[linear-gradient(135deg,#ece7df,#e4ddd2)] p-3 shadow-sm">
      <div className="rounded-[10px] bg-white px-8 pt-7 pb-4 max-sm:p-4">
        <div
          className={cx(
            'flex flex-col gap-0.5 border-l-[3px] pl-3',
            VERDICT_TONES[goal.tone] ?? 'border-border-strong',
          )}
        >
          <strong className="text-2xl leading-tight font-bold tracking-tight">{goal.title}</strong>
          <span className="max-w-[78ch] text-sm text-muted">{goal.detail}</span>
        </div>

        {goals}

        <div className="mt-6 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] border-y border-border py-4 tabular-nums max-[760px]:grid-cols-1 max-[760px]:gap-4">
          <div className={STAT}>
            <div className={STAT_LABEL}>
              Shipped <RagBadge rag={snapshot.rag} />
            </div>
            <div className={STAT_VALUE}>
              {pct(snapshot.actualPct)}%
              <span className={STAT_UNIT}>
                {fmt(snapshot.shippedPts)} of {fmt(snapshot.totalPts)} pts {inScope}
              </span>
            </div>
            <ProgressBar
              className="my-0.5"
              actualPct={snapshot.actualPct}
              expectedPct={snapshot.expectedPct}
              inFlightPct={snapshot.inFlightPct}
              rag={snapshot.rag}
            />
            <div className={STAT_NOTE}>
              Expected by now {pct(snapshot.expectedPct)}% · with in-flight {pct(snapshot.inFlightPct)}%
            </div>
          </div>
          <div className={STAT}>
            <div className={STAT_LABEL}>Velocity · {velocityOver}</div>
            <div className={STAT_VALUE}>
              {unmeasured ? (
                <>
                  –<span className={STAT_UNIT}>nothing shipped yet</span>
                </>
              ) : (
                <>
                  {fmt(snapshot.actualVelocity)}
                  <span className={STAT_UNIT}>pts / person-day</span>
                </>
              )}
            </div>
            <div className={cx(STAT_NOTE, !perGoal && NOTE_TONES[velocityNote.tone])}>
              {perGoal ? 'Needed pace is on each goal' : velocityNote.text}
            </div>
          </div>
          <div className={STAT}>
            <div className={STAT_LABEL}>Time left</div>
            <div className={STAT_VALUE}>
              {snapshot.remainingDays}
              <span className={STAT_UNIT}>working day{snapshot.remainingDays === 1 ? '' : 's'}</span>
            </div>
            <div className={STAT_NOTE}>
              Day {snapshot.elapsedDays} of {snapshot.totalDays}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <BurnupChart series={chart} />
        </div>

        {/* The same space above the text as the card leaves below it. */}
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4 text-xs leading-[18px] text-muted">
          <span>
            {fmt(snapshot.totalPts)} pts {inScope} · target {niceTarget}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-soft">
            {title}
            <span className="font-normal text-muted">End of day · {niceDate}</span>
          </span>
        </div>
      </div>
    </div>
  )
}
