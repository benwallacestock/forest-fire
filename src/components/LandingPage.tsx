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
import { Button, buttonClass, cx, Icon } from './ui'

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
    body: 'One click copies the whole dashboard as an image, ready to paste into a chat or a weekly update.',
  },
]

/** The flame in its ember square: the app's mark, in the top bar and above the landing page's headline. */
export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span
      className={cx(
        'grid shrink-0 place-items-center bg-[linear-gradient(145deg,#f97316,#c2410c)] text-white shadow-[inset_0_-1px_0_rgba(0,0,0,0.12)]',
        size === 'sm' ? 'size-6 rounded-[7px]' : 'size-7 rounded-sm',
      )}
    >
      <Icon name="flame" size={size === 'sm' ? 14 : 16} />
    </span>
  )
}

const HOW_STEP = 'relative min-h-9 pt-0.5 pl-[52px] text-lg leading-[1.55] text-soft'

/** The number in a filled circle before each set-up step. */
function StepNumber({ n }: { n: number }) {
  return (
    <span
      className="absolute top-0 left-0 grid size-[34px] place-items-center rounded-full bg-text text-base font-bold text-white"
      aria-hidden="true"
    >
      {n}
    </span>
  )
}

const SECTION_TITLE = 'text-center text-3xl font-bold tracking-tight'
const CTA_ROW = 'mt-8 flex flex-wrap justify-center gap-3'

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
      <Link to={hasDashboards ? '/' : '/dashboards/new'} className={buttonClass('primary', 'lg')}>
        {hasDashboards ? 'Open your dashboards' : 'Create a dashboard'}
      </Link>
    ) : (
      <Button size="lg" onClick={connectLinear}>
        Connect Linear
      </Button>
    )

  return (
    <main className="mx-auto max-w-[1120px] px-6 pt-18 pb-24 max-[560px]:pt-12">
      <section className="mx-auto max-w-[780px] text-center">
        <p className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-soft">
          <BrandMark size="sm" /> Burnup dashboards for Linear
        </p>
        <h1 className="text-hero leading-[1.06] font-bold tracking-[-0.035em] text-balance">
          Know if you'll hit the date while there's still time to do something about it.
        </h1>
        <p className="mx-auto mt-6 max-w-[620px] text-xl leading-[1.55] text-pretty text-soft max-[560px]:text-lg">
          Forest Fire turns a Linear project, milestone or cycle into a burnup that forecasts when each goal lands,
          measured against the days your team really has.
        </p>
        <div className={CTA_ROW}>
          {start}
          <a className={buttonClass('secondary', 'lg')} href={REPO_URL} target="_blank" rel="noreferrer">
            View on GitHub
          </a>
        </div>
        <p className="mt-4 text-sm text-muted">Free and open source. No account, no server: it runs in your browser.</p>
      </section>

      <section className="mt-16" aria-label="A sample dashboard">
        <p className="mb-3 text-center text-sm text-muted">A live sample with made-up tickets. Hover the chart.</p>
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

      <section className="mt-20 grid grid-cols-4 gap-x-6 gap-y-8 max-[900px]:grid-cols-2 max-[560px]:grid-cols-1">
        {POINTS.map((p) => (
          <div key={p.title}>
            <span className="inline-grid size-9 place-items-center rounded-[10px] bg-accent-soft text-accent">
              <Icon name={p.icon} size={18} />
            </span>
            <h3 className="mt-3 mb-2 text-lg font-bold tracking-tight">{p.title}</h3>
            <p className="leading-[1.55] text-soft">{p.body}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-[88px] max-w-[720px]">
        <h2 className={SECTION_TITLE}>Set up in a couple of minutes</h2>
        <ol className="mt-8 grid gap-4">
          <li className={HOW_STEP}>
            <StepNumber n={1} />
            <b className="text-text">Connect Linear.</b> Sign in, or paste a read-only API key of your own. Forest Fire
            never writes to Linear.
          </li>
          <li className={HOW_STEP}>
            <StepNumber n={2} />
            <b className="text-text">Pick what to track.</b> A project, a milestone, a cycle, or any filter, split into
            goals with dates.
          </li>
          <li className={HOW_STEP}>
            <StepNumber n={3} />
            <b className="text-text">Add the team.</b> Who's on it, their working week and their time off.
          </li>
        </ol>
      </section>

      <section className="mx-auto mt-16 flex max-w-[720px] gap-4 rounded-lg border border-border bg-surface p-6">
        <span className="mt-0.5 shrink-0 text-accent">
          <Icon name="lock" size={18} />
        </span>
        <div>
          <h3 className="mb-1 text-lg font-bold">Your data stays with you</h3>
          <p className="leading-[1.55] text-soft">
            There is no Forest Fire server. Your Linear connection, dashboards and team are kept in this browser, and
            the only place anything is sent is Linear. The code is{' '}
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="link">
              open on GitHub
            </a>
            .
          </p>
        </div>
      </section>

      <section className="mt-[88px] text-center">
        <h2 className={SECTION_TITLE}>See where your project is heading</h2>
        <div className={CTA_ROW}>{start}</div>
      </section>
    </main>
  )
}
