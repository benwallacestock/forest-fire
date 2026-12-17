import type { DashboardConfig } from '../dashboard/types'
import { type ISODate, toISO } from '../date/working-days'
import type { LinearIssue, LinearState } from '../linear/types'
import type { Person } from '../people/types'

/** A made-up project, dated around today, so the landing page can show a real dashboard without Linear. */
export interface Sample {
  config: DashboardConfig
  people: Person[]
  issues: LinearIssue[]
}

const STATES = {
  todo: { id: 's-todo', name: 'Todo', type: 'unstarted' },
  dev: { id: 's-dev', name: 'In progress', type: 'started' },
  review: { id: 's-review', name: 'In review', type: 'started' },
  staging: { id: 's-staging', name: 'In Staging', type: 'started' },
  done: { id: 's-done', name: 'Done', type: 'completed' },
} satisfies Record<string, LinearState>

/** The date `n` days from `from`. */
function shift(from: Date, n: number): Date {
  const d = new Date(from)
  d.setDate(d.getDate() + n)
  return d
}

/** The Monday of the week `weeks` away from the one holding `from`. */
function monday(from: Date, weeks: number): Date {
  const d = shift(from, weeks * 7)
  return shift(d, -((d.getDay() + 6) % 7))
}

/** The `n`th working day (Mon to Fri) on or after `from`, counting from 0. */
function workday(from: Date, n: number): Date {
  let d = new Date(from)
  while (d.getDay() === 0 || d.getDay() === 6) d = shift(d, 1)
  for (let left = n; left > 0; ) {
    d = shift(d, 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) left--
  }
  return d
}

// Each ticket: points, which goal it belongs to, and when it was picked up, as a share of the time since
// the start (0 is day one, 1 is today). Tickets not yet picked up have none.
const TICKETS: [title: string, points: number, goal: 'Beta' | 'Launch', picked: number | null][] = [
  ['Set up project and CI', 2, 'Beta', 0.0],
  ['Account sign-up', 3, 'Beta', 0.0],
  ['Import from spreadsheet', 5, 'Beta', 0.05],
  ['Quote builder: line items', 5, 'Beta', 0.11],
  ['Quote builder: totals and tax', 3, 'Beta', 0.22],
  ['Email a quote', 3, 'Beta', 0.27],
  ['Customer list', 2, 'Beta', 0.32],
  ['Search customers', 2, 'Beta', 0.38],
  ['Quote PDF', 5, 'Beta', 0.43],
  ['Accept a quote online', 5, 'Beta', 0.54],
  ['Roles and permissions', 3, 'Beta', 0.59],
  ['Audit log', 2, 'Beta', 0.65],
  ['Empty states', 1, 'Beta', 0.7],
  ['Error reporting', 2, 'Beta', 0.7],
  ['Beta feedback form', 2, 'Beta', 0.76],
  ['Onboarding checklist', 3, 'Beta', 0.81],
  ['Fix quote rounding', 1, 'Beta', 0.86],
  ['Performance pass on quote list', 3, 'Beta', 0.92],
  ['Invite teammates', 3, 'Beta', null],
  ['Beta release notes', 1, 'Beta', null],
  ['Billing: plans', 5, 'Launch', 0.93],
  ['Billing: card payments', 5, 'Launch', 0.99],
  ['Billing: invoices', 3, 'Launch', null],
  ['Templates for quotes', 8, 'Launch', null],
  ['Reporting dashboard', 8, 'Launch', null],
  ['Quotes in other currencies', 5, 'Launch', null],
  ['Export to accounting', 3, 'Launch', null],
  ['Public pricing page', 2, 'Launch', null],
  ['Help centre articles', 3, 'Launch', null],
  ['Accessibility review', 3, 'Launch', null],
  ['Load testing', 2, 'Launch', null],
  ['Launch checklist', 1, 'Launch', null],
]

/** Build the sample around `today`: started four weeks ago, Beta due next week, Launch three weeks after. */
export function buildSample(today: Date = new Date()): Sample {
  const start = monday(today, -4)
  const elapsed = (() => {
    let n = 0
    for (let d = new Date(start); toISO(d) < toISO(today); d = shift(d, 1))
      if (d.getDay() !== 0 && d.getDay() !== 6) n++
    return n
  })()
  const beta: ISODate = toISO(shift(monday(today, 1), 3))
  const launch: ISODate = toISO(shift(monday(today, 4), 4))

  const people: Person[] = [
    { id: 'sample-1', name: 'Amara Okoye', weeklySchedule: [1, 2, 3, 4, 5], holidays: [] },
    {
      id: 'sample-2',
      name: 'Jonas Weber',
      weeklySchedule: [1, 2, 3, 4, 5],
      holidays: [{ start: toISO(workday(start, 6)), end: toISO(workday(start, 8)) }],
    },
    {
      id: 'sample-3',
      name: 'Mei Tanaka',
      weeklySchedule: [1, 2, 3, 4],
      holidays: [{ start: toISO(shift(monday(today, 2), 0)), end: toISO(shift(monday(today, 2), 4)) }],
    },
  ]

  const at = (d: Date, hour: number) => `${toISO(d)}T${String(hour).padStart(2, '0')}:00:00`
  const created = at(shift(start, -30), 9)
  const issues: LinearIssue[] = TICKETS.map(([title, points, goal, picked], i) => {
    const history: LinearIssue['history'] = []
    let state: LinearState = STATES.todo
    let completedAt: string | null = null
    const move = (to: LinearState, day: number, hour: number) => {
      if (day > elapsed) return
      history.push({ createdAt: at(workday(start, day), hour), fromState: state, toState: to })
      state = to
      if (to === STATES.done) completedAt = at(workday(start, day), hour)
    }
    if (picked !== null) {
      // Bigger tickets take longer: a day or two of work, then review, staging and done a day apart.
      const day = Math.round(picked * elapsed)
      const work = points >= 5 ? 2 : 1
      move(STATES.dev, day, 10)
      move(STATES.review, day + work, 15)
      move(STATES.staging, day + work + 1, 11)
      move(STATES.done, day + work + 2, 16)
    }
    return {
      id: `sample-issue-${i}`,
      identifier: `QTE-${101 + i}`,
      title,
      url: '#',
      estimate: points,
      priority: null,
      priorityLabel: null,
      createdAt: created,
      startedAt: history[0]?.createdAt ?? null,
      completedAt,
      archivedAt: null,
      canceledAt: null,
      state,
      parent: null,
      labels: { nodes: [] },
      assignee: null,
      project: { name: 'Quotes' },
      projectMilestone: { name: goal },
      cycle: null,
      history,
    }
  })

  const config: DashboardConfig = {
    id: 'sample',
    name: 'Quotes · Beta and launch',
    scope: { mode: 'project', projectId: 'sample' },
    startDate: toISO(start),
    targetDate: launch,
    peopleAssignments: people.map((p) => ({ personId: p.id })),
    scopeLines: [
      { id: 'sample-beta', label: 'Beta', targetDate: beta, filters: [{ field: 'milestone', values: ['Beta'] }] },
      // Goals are done in order, so Launch counts Beta's tickets too.
      {
        id: 'sample-launch',
        label: 'Launch',
        targetDate: launch,
        target: true,
        filters: [{ field: 'milestone', values: ['Launch'] }],
      },
    ],
  }
  return { config, people, issues }
}
