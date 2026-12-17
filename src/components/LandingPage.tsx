import { useMemo } from 'react'
import { Link } from 'react-router'
import { buildChartSeries } from '../lib/dashboard/chart-data'
import { computeSnapshot } from '../lib/dashboard/compute'
import { planGoals } from '../lib/dashboard/goal-plan'
import { mainConfig, targetIssues } from '../lib/dashboard/scope-lines'
import { velocityWindowPhrase } from '../lib/dashboard/velocity'
import { toISO } from '../lib/date/working-days'
import { buildSample } from '../lib/sample/sample'
import { loadDashboards, loadLinearAuth } from '../lib/storage/local-storage'
import { connectLinear } from './AuthButton'
import { GoalsPanel } from './GoalsPanel'
import { SnapshotCard } from './SnapshotCard'
import { Icon } from './ui'

export const REPO_URL = 'https://github.com/benwallacestock/forest-fire'

const POINTS: { icon: Parameters<typeof Icon>[0]['name']; title: string; body: string }[] = [
  {
    icon: 'chart',
    title: 'A forecast, not just a line',
    body: "The team's recent pace is carried forward to a date for every goal, so you can see a miss coming weeks out and how many days it is.",
  },
  {
    icon: 'users',
    title: "Knows who's actually in",
    body: 'Part-time weeks, holidays and half days all count. The plan flattens over Christmas and steepens when everyone is back.',
  },
  {
    icon: 'target',
    title: 'Several goals, one chart',
    body: 'Beta, then launch, then the stretch. Each goal has its own date and scope, and each gets its own verdict and the pace it needs.',
  },
  {
    icon: 'copy',
    title: 'Made to be shared',
    body: 'One click copies the whole dashboard as an image, ready to paste into Slack or a weekly update.',
  },
]

/** What Forest Fire is, shown to anyone who hasn't set it up yet. The dashboard on it is the real thing, fed made-up tickets. */
export function LandingPage() {
  const connected = !!loadLinearAuth()
  const hasDashboards = loadDashboards().length > 0

  const sample = useMemo(() => {
    const { config, people, issues } = buildSample()
    const today = toISO(new Date())
    const measured = mainConfig(config)
    const chart = buildChartSeries(measured, people, issues, today)
    const snapshot = computeSnapshot(measured, people, targetIssues(measured, issues), today)
    const needs = planGoals(config, people, issues, null, today).goals
    return { config, measured, chart, snapshot, needs }
  }, [])

  const start =
    hasDashboards || connected ? (
      <Link to={hasDashboards ? '/' : '/dashboards/new'} className="btn lg">
        {hasDashboards ? 'Open your dashboards' : 'Create a dashboard'}
      </Link>
    ) : (
      <button type="button" className="btn lg" onClick={connectLinear}>
        Connect Linear
      </button>
    )

  return (
    <main className="landing">
      <section className="landing-hero">
        <p className="landing-eyebrow">
          <span className="brand-mark">
            <Icon name="flame" size={14} />
          </span>{' '}
          Burnup dashboards for Linear
        </p>
        <h1>Know if you'll hit the date while there's still time to do something about it.</h1>
        <p className="landing-lede">
          Forest Fire turns a Linear project, milestone or cycle into a burnup that forecasts when each goal lands,
          measured against the days your team really has.
        </p>
        <div className="landing-cta">
          {start}
          <a className="btn secondary lg" href={REPO_URL} target="_blank" rel="noreferrer">
            View on GitHub
          </a>
        </div>
        <p className="landing-small">Free and open source. No account, no server: it runs in your browser.</p>
      </section>

      <section className="landing-demo" aria-label="A sample dashboard">
        <p className="landing-demo-note">A live sample with made-up tickets. Hover the chart.</p>
        <SnapshotCard
          title={sample.config.name}
          snapshot={sample.snapshot}
          chart={sample.chart}
          targetISO={sample.measured.targetDate}
          goals={
            <GoalsPanel
              series={sample.chart}
              needs={sample.needs}
              velocity={sample.snapshot.actualVelocity > 0 ? sample.snapshot.actualVelocity : null}
            />
          }
          velocityOver={velocityWindowPhrase(sample.config)}
        />
      </section>

      <section className="landing-points">
        {POINTS.map((p) => (
          <div key={p.title} className="landing-point">
            <span className="landing-point-icon">
              <Icon name={p.icon} size={18} />
            </span>
            <h3>{p.title}</h3>
            <p>{p.body}</p>
          </div>
        ))}
      </section>

      <section className="landing-how">
        <h2>Set up in a couple of minutes</h2>
        <ol>
          <li>
            <b>Connect Linear.</b> Sign in, or paste a read-only API key of your own. Forest Fire never writes to
            Linear.
          </li>
          <li>
            <b>Pick what to track.</b> A project, a milestone, a cycle, or any filter, split into goals with dates.
          </li>
          <li>
            <b>Add the team.</b> Who's on it, their working week and their time off.
          </li>
        </ol>
      </section>

      <section className="landing-private">
        <Icon name="lock" size={18} />
        <div>
          <h3>Your data stays with you</h3>
          <p>
            There is no Forest Fire server. Your Linear connection, dashboards and team are kept in this browser, and
            the only place anything is sent is Linear. The code is{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              open on GitHub
            </a>
            .
          </p>
        </div>
      </section>

      <section className="landing-end">
        <h2>See where your project is heading</h2>
        <div className="landing-cta">{start}</div>
      </section>
    </main>
  )
}
