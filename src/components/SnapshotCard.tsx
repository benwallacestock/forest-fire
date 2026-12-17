import type { ChartSeries } from '../lib/dashboard/chart-data'
import type { DashboardSnapshot } from '../lib/dashboard/types'
import { BurnupChart, readGoal } from './BurnupChart'
import { fmtDay, fmtNum, ProgressBar, RagBadge } from './ui'

interface Props {
  title: string
  snapshot: DashboardSnapshot
  chart: ChartSeries
  targetISO: string
  /** What the velocity is averaged over: "last 2 wks". */
  velocityOver: string
  /** The goal cards, when the dashboard has more than one goal. */
  goals?: React.ReactNode
}

function pct(n: number) {
  return Math.round(n)
}
const fmt = fmtNum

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
    <div id="snapshot-area" className="snap-frame">
      <div className="snap-card">
        <div className={`snap-verdict ${goal.tone}`}>
          <strong>{goal.title}</strong>
          <span>{goal.detail}</span>
        </div>

        {goals}

        <div className="snap-strip num">
          <div className="snap-stat">
            <div className="l">
              Shipped <RagBadge rag={snapshot.rag} />
            </div>
            <div className="v">
              {pct(snapshot.actualPct)}%
              <span>
                {fmt(snapshot.shippedPts)} of {fmt(snapshot.totalPts)} pts {inScope}
              </span>
            </div>
            <ProgressBar
              actualPct={snapshot.actualPct}
              expectedPct={snapshot.expectedPct}
              inFlightPct={snapshot.inFlightPct}
              rag={snapshot.rag}
            />
            <div className="x">
              Expected by now {pct(snapshot.expectedPct)}% · with in-flight {pct(snapshot.inFlightPct)}%
            </div>
          </div>
          <div className="snap-stat">
            <div className="l">Velocity · {velocityOver}</div>
            <div className="v">
              {unmeasured ? (
                <>
                  –<span>nothing shipped yet</span>
                </>
              ) : (
                <>
                  {fmt(snapshot.actualVelocity)}
                  <span>pts / person-day</span>
                </>
              )}
            </div>
            <div className={`x ${perGoal ? '' : velocityNote.tone}`}>
              {perGoal ? 'Needed pace is on each goal' : velocityNote.text}
            </div>
          </div>
          <div className="snap-stat">
            <div className="l">Time left</div>
            <div className="v">
              {snapshot.remainingDays}
              <span>working day{snapshot.remainingDays === 1 ? '' : 's'}</span>
            </div>
            <div className="x">
              Day {snapshot.elapsedDays} of {snapshot.totalDays}
            </div>
          </div>
        </div>

        <div className="snap-chart-wrap">
          <BurnupChart series={chart} />
        </div>

        <div className="snap-foot">
          <span>
            {fmt(snapshot.totalPts)} pts {inScope} · target {niceTarget}
          </span>
          <span className="brand-line">
            {title}
            <span className="when">End of day · {niceDate}</span>
          </span>
        </div>
      </div>
    </div>
  )
}
