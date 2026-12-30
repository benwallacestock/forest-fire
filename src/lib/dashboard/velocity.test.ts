import { describe, expect, it } from 'vitest'
import type { LinearIssue, LinearState } from '../linear/types'
import type { Person } from '../people/types'
import { computeRollingVelocity, velocityDays, velocityWindowPhrase } from './velocity'

const todoState: LinearState = { id: 's_todo', name: 'Todo', type: 'unstarted' }
const doneState: LinearState = { id: 's_done', name: 'Done', type: 'completed' }

/** A one-point ticket that moved to Done on `day`. */
function shippedOn(day: string): LinearIssue {
  return {
    id: day,
    identifier: `ABC-${day}`,
    title: '',
    url: '',
    estimate: 1,
    priority: 0,
    priorityLabel: null,
    createdAt: '2026-11-01T09:00:00.000Z',
    startedAt: null,
    completedAt: null,
    archivedAt: null,
    canceledAt: null,
    state: doneState,
    parent: null,
    history: [{ createdAt: `${day}T12:00:00`, fromState: todoState, toState: doneState }],
  } as LinearIssue
}

// Off from Thu 24 Dec to Fri 1 Jan.
const alice: Person = {
  id: 'p1',
  name: 'Alice',
  weeklySchedule: [1, 2, 3, 4, 5],
  holidays: [{ start: '2026-12-24', end: '2027-01-01' }],
}
const assignments = [{ personId: 'p1' }]

/** Weekdays from Mon 7 Dec 2026 to Fri 8 Jan 2027. */
const workingDays = Array.from({ length: 33 }, (_, i) => {
  const d = new Date(2026, 11, 7 + i)
  return {
    d,
    iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  }
})
  .filter(({ d }) => d.getDay() >= 1 && d.getDay() <= 5)
  .map(({ iso }) => iso)

const issues = [shippedOn('2026-12-10'), shippedOn('2026-12-17'), shippedOn('2026-12-22'), shippedOn('2026-12-23')]

function velocityOn(asOf: string, windowDays: number) {
  return computeRollingVelocity(issues, [alice], assignments, workingDays, asOf, '2026-12-07', undefined, windowDays)
}

describe('computeRollingVelocity', () => {
  it('averages over the last five days worked when asked for five days', () => {
    // Thu 17 to Wed 23 Dec: three points over five person-days.
    const v = velocityOn('2026-12-23', 5)
    expect(v.recentShipped).toBe(3)
    expect(v.recentCapacity).toBe(5)
    expect(v.velocity).toBeCloseTo(0.6)
  })

  it('holds steady through a break when nobody is in', () => {
    const before = velocityOn('2026-12-23', 5).velocity
    for (const day of ['2026-12-24', '2026-12-28', '2026-12-31', '2027-01-01']) {
      expect(velocityOn(day, 5).velocity).toBeCloseTo(before)
    }
  })

  it('moves on again once the team is back', () => {
    // Mon 4 Jan: the window is now Fri 18 Dec to Mon 4 Jan, four days before the break and one after.
    const v = velocityOn('2027-01-04', 5)
    expect(v.recentCapacity).toBe(5)
    expect(v.recentShipped).toBe(2)
  })

  it('opens at the project start when the project is younger than the window', () => {
    const v = velocityOn('2026-12-10', 20)
    expect(v.recentShipped).toBe(1)
    expect(v.recentCapacity).toBe(4)
  })
})

describe('velocityDays', () => {
  it('defaults to ten days', () => {
    expect(velocityDays({})).toBe(10)
  })

  it('reads a window saved in calendar days as five days to the week', () => {
    expect(velocityDays({ velocityWindowDays: 7 })).toBe(5)
    expect(velocityDays({ velocityWindowDays: 28 })).toBe(20)
    expect(velocityDays({ velocityWindowDays: 0 })).toBe(0)
  })

  it('prefers the number of days when both are saved', () => {
    expect(velocityDays({ velocityDays: 8, velocityWindowDays: 28 })).toBe(8)
  })

  it('says the window in words', () => {
    expect(velocityWindowPhrase({ velocityDays: 8 })).toBe('last 8 working days')
    expect(velocityWindowPhrase({ velocityDays: 0 })).toBe('whole project')
  })
})
