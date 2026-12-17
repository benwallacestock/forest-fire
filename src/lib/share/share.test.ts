import { describe, expect, it } from 'vitest'
import type { DashboardConfig } from '../dashboard/types'
import type { Person } from '../people/types'
import { applyImport, buildPayload, decodeShare, encodeShare } from './share'

const person = (id: string, name: string, extra: Partial<Person> = {}): Person => ({
  id,
  name,
  weeklySchedule: [1, 2, 3, 4, 5],
  holidays: [],
  ...extra,
})
const dashboard = (id: string, team: string[]): DashboardConfig =>
  ({
    id,
    name: `Dashboard ${id}`,
    scope: { mode: 'project', projectId: 'p1' },
    startDate: '2026-11-02',
    targetDate: '2026-12-18',
    peopleAssignments: team.map((personId) => ({ personId })),
  }) as DashboardConfig

describe('buildPayload', () => {
  it("brings a picked dashboard's team along, and only the people asked for otherwise", () => {
    const all = {
      dashboards: [dashboard('d1', ['a', 'b']), dashboard('d2', ['c'])],
      people: [person('a', 'Ann'), person('b', 'Bo'), person('c', 'Cy'), person('d', 'Di')],
    }
    const payload = buildPayload(['d1'], ['d'], all)
    expect(payload.dashboards.map((d) => d.id)).toEqual(['d1'])
    expect(payload.people.map((p) => p.id)).toEqual(['a', 'b', 'd'])
  })
})

describe('encodeShare / decodeShare', () => {
  it('round-trips a payload through text that is safe in a link', async () => {
    const payload = buildPayload(['d1'], [], {
      dashboards: [dashboard('d1', ['a'])],
      people: [person('a', 'Zoë Ødegård', { holidays: [{ start: '2026-12-24', end: '2026-12-31' }] as never })],
    })
    const text = await encodeShare(payload)
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(await decodeShare(text)).toEqual(payload)
  })

  it('refuses text that is cut short or not a share link', async () => {
    const text = await encodeShare({ v: 1, dashboards: [], people: [person('a', 'Ann')] })
    await expect(decodeShare(text.slice(0, 10))).rejects.toThrow(/can't be read/)
    await expect(decodeShare('not a link')).rejects.toThrow(/can't be read/)
  })
})

describe('applyImport', () => {
  const payload = {
    v: 1 as const,
    dashboards: [dashboard('d1', ['a', 'b', 'c'])],
    people: [person('a', 'Ann', { weeklySchedule: [1, 2] }), person('b', 'Bo'), person('c', 'Cy')],
  }

  it('replaces a person with the same name, keeping the id used here, and points the dashboard at it', () => {
    const local = { dashboards: [dashboard('mine', ['local-ann'])], people: [person('local-ann', 'ann ')] }
    const out = applyImport(payload, { dashboardIds: ['d1'], personIds: ['a', 'b', 'c'] }, local)
    expect(out.people.map((p) => p.id)).toEqual(['local-ann', 'b', 'c'])
    expect(out.people[0].weeklySchedule).toEqual([1, 2])
    expect(out.dashboards.map((d) => d.id)).toEqual(['mine', 'd1'])
    expect(out.dashboards[1].peopleAssignments.map((a) => a.personId)).toEqual(['local-ann', 'b', 'c'])
  })

  it('leaves an unpicked person off the team unless they are here already, and leaves them unchanged', () => {
    const local = { dashboards: [], people: [person('local-ann', 'Ann')] }
    const out = applyImport(payload, { dashboardIds: ['d1'], personIds: ['b'] }, local)
    expect(out.people.map((p) => p.id)).toEqual(['local-ann', 'b'])
    expect(out.people[0].weeklySchedule).toEqual([1, 2, 3, 4, 5])
    expect(out.dashboards[0].peopleAssignments.map((a) => a.personId)).toEqual(['local-ann', 'b'])
  })

  it('replaces a dashboard that was shared before, and skips ones not picked', () => {
    const local = { dashboards: [{ ...dashboard('d1', []), name: 'Old' }], people: [] }
    const again = applyImport(payload, { dashboardIds: ['d1'], personIds: ['a', 'b', 'c'] }, local)
    expect(again.dashboards).toHaveLength(1)
    expect(again.dashboards[0].name).toBe('Dashboard d1')
    const none = applyImport(payload, { dashboardIds: [], personIds: ['a'] }, local)
    expect(none.dashboards[0].name).toBe('Old')
    expect(none.people.map((p) => p.id)).toEqual(['a'])
  })
})
